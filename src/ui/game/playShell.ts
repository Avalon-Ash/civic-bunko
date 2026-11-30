// 各玩法共用的彈窗外殼掛鉤（ADR 0030）：焦點進出與 Tab 循環、Esc 離開、切走自動暫停、深淺色與減少動態、遊戲音軌。
// 射擊（CardShooterModal）有自己一套（考前不拆）；打地鼠、跑酷用這裡的。
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { GameTrackId } from '../../core/constants/gameAudio';
import type { GameSfxEvent } from '../../game/engine';
import { createGameAudio, type GameAudio } from './gameAudio';

export function readDarkTheme(): boolean {
  if (typeof document === 'undefined') return false;
  const explicit = document.documentElement.getAttribute('data-theme');
  if (explicit === 'dark') return true;
  if (explicit === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

export function readReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** 焦點進出、Tab 只在彈窗裡轉、Esc 離開、視窗失焦或切到背景時呼叫 onHide（拿來暫停） */
export function useDialogShell(dialogRef: RefObject<HTMLDivElement | null>, onClose: () => void, onHide: () => void): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const hideRef = useRef(onHide);
  hideRef.current = onHide;

  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const els = [...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.offsetParent !== null && !el.closest('[inert], [aria-hidden="true"]'),
      );
      if (els.length === 0) return;
      const first = els[0]!;
      const last = els[els.length - 1]!;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    const onBlur = () => hideRef.current();
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') hideRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      if (prev?.isConnected) prev.focus({ preventScroll: true });
    };
  }, [dialogRef]);
}

/** 遊戲音軌：跟著彈窗建立與收掉；回傳播事件音效的函式（音效關著就不播） */
export function useGameAudioTrack(soundOn: boolean, track: GameTrackId | null): (events: readonly GameSfxEvent[]) => void {
  const audioRef = useRef<GameAudio | null>(null);
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;
  useEffect(() => {
    const audio = createGameAudio();
    audioRef.current = audio;
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, []);
  useEffect(() => {
    audioRef.current?.setTrack(soundOn ? track : null);
  }, [soundOn, track]);
  return useCallback((events: readonly GameSfxEvent[]) => {
    if (soundRef.current && events.length > 0) audioRef.current?.sfx(events);
  }, []);
}
