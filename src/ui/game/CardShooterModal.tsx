// 貓咪史萊姆奪回戰整合殼：管理遊戲階段生命週期、按需 RAF 迴圈、鍵盤／多指觸控、焦點鎖定與顯式資源回收。
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { dispatch } from '../../core/commands';
import {
  GAME_BIOMES,
  GAME_DEFAULT_FURS,
  GAME_PACING,
  GAME_PLAYER,
  GAME_ROLL,
  GAME_SUIT_MAP,
  GAME_VIEW,
} from '../../core/constants/game';
import type { GamePhase, GameSuitId, Outfit } from '../../core/types';
import type { World } from '../../core/world';
import { formatLawRef } from '../../data/laws';
import { buildGameStage } from '../../game/cardStage';
import {
  canControlGame,
  claimFragmentAndContinue,
  completeVictoryReview,
  createGameState,
  disposeGameState,
  openVictoryReview,
  startGame,
  stepBossClear,
  stepGame,
  type GameInput,
  type GameState,
} from '../../game/engine';
import type { CardView } from '../../selectors/cards';
import { houseCats } from '../../selectors/house';
import { soundOn } from '../../selectors/sound';
import { unlockSound } from '../sound';
import type { GameTrackId } from '../../core/constants/gameAudio';
import { createGameAudio, type GameAudio } from './gameAudio';
import { useWorld } from '../useWorld';
import { GameHud, type MissionStage } from './GameHud';
import {
  BossClearOverlay,
  FragmentOverlay,
  IntroOverlay,
  PauseOverlay,
  VictoryOverlay,
  GAME_EXIT_LABEL,
  type GameNextAction,
} from './GameOverlays';
import { renderGameCanvas } from './renderer';
import { renderGameCanvasBehind } from './rendererBehind';
import { SquadLayer, createSquadFacing, updateSquadLayer } from './SquadLayer';
import { createGameAssetCache, releaseSurface, type GameAssetCache } from './spriteCache';

export interface CardShooterModalProps {
  world: World;
  card: CardView;
  open: boolean;
  onClose: () => void;
  /** 使用者明確看完完整圖卡後回報（外層可呼叫 markCardSeen） */
  onVictory: (cardId: string) => void;
  /** 從勝利畫面直接接續該卡的「配對」或「實戰」步驟 */
  onGoStep?: (step: 'match' | 'quiz') => void;
  hasMatchStep?: boolean;
  hasQuizStep?: boolean;
  /** 過關後接著玩的按鈕（有給才顯示；闖關＝下一張、自選＝再選一張） */
  nextAction?: GameNextAction | null;
  /** 離開按鈕的字；從關卡大廳開的遊戲離開是回大廳 */
  exitLabel?: string;
  /** 視角：俯視（預設）或背後視角（試玩，ADR 0028）；只影響畫法與能不能上下移動 */
  view?: GameView;
}

export type GameView = 'top' | 'behind';

interface HudSnapshot {
  phase: GamePhase;
  waveIndex: number;
  recoveredWaves: number[];
  missionStage: MissionStage;
  suit: GameSuitId | null;
  weaponLevel: 1 | 2 | 3;
  catCount: number;
  bannerText: string | null;
}

const MOVEMENT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D']);

function readDarkTheme(): boolean {
  if (typeof document === 'undefined') return false;
  const explicit = document.documentElement.getAttribute('data-theme');
  if (explicit === 'dark') return true;
  if (explicit === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

function readReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function buildCatOutfit(baseFur: string | undefined, suit: GameSuitId | null): Outfit {
  const suitOutfit = suit ? GAME_SUIT_MAP[suit].outfit : {};
  return {
    ...(baseFur ? { fur: baseFur } : {}),
    ...suitOutfit,
  };
}

function missionStageOf(state: GameState): MissionStage {
  if (state.scrollDropped) return 'scroll';
  if (state.enemies.some((e) => e.kind === 'boss')) return 'boss';
  if (state.enemies.some((e) => e.kind === 'elite')) return 'elite';
  return 'minions';
}

function snapshotHud(state: GameState): HudSnapshot {
  return {
    phase: state.phase,
    waveIndex: state.waveIndex,
    recoveredWaves: [...state.recoveredWaves],
    missionStage: missionStageOf(state),
    suit: state.player.suit,
    weaponLevel: state.player.weaponLevel,
    catCount: state.player.catCount,
    bannerText: state.banner ? state.banner.text : null,
  };
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('button, a, input, select, textarea, [role="button"]'));
}

export function CardShooterModal(props: CardShooterModalProps) {
  if (!props.open || typeof document === 'undefined') return null;
  // 掛到 document.body 避免被 .cb-main 捲動容器困住而遭底部功能列（.cb-tabs）遮擋
  return createPortal(<CardShooterSession key={props.card.id} {...props} />, document.body);
}

function CardShooterSession({
  world,
  card,
  onClose,
  onVictory,
  onGoStep,
  hasMatchStep = false,
  hasQuizStep = false,
  nextAction = null,
  exitLabel = GAME_EXIT_LABEL.toCards,
  view = 'top',
}: CardShooterModalProps) {
  useWorld(world);

  const cardRef = useRef(card);
  cardRef.current = card;
  const stage = useMemo(() => buildGameStage(cardRef.current), [card.id]);
  const biome = useMemo(
    () => GAME_BIOMES.find((b) => b.id === stage.biome) ?? GAME_BIOMES[0]!,
    [stage.biome],
  );
  const lawCaption = useMemo(() => {
    if (card.lawRefs.length === 0) return '';
    return card.lawRefs.slice(0, 2).map(formatLawRef).join('｜');
  }, [card.lawRefs]);

  const baseFurs = useMemo(() => {
    const cats = houseCats(world);
    return Array.from({ length: GAME_PLAYER.maxCats }, (_, i) => cats[i]?.outfit.fur ?? GAME_DEFAULT_FURS[i]);
  }, [world]);
  const baseFursRef = useRef(baseFurs);
  baseFursRef.current = baseFurs;
  const viewRef = useRef(view);
  viewRef.current = view;
  const squadElsRef = useRef<(HTMLDivElement | null)[]>([]);
  const squadFacingRef = useRef(createSquadFacing(GAME_PLAYER.startX));

  const isSoundEnabled = soundOn(world);
  const soundEnabledRef = useRef(isSoundEnabled);
  soundEnabledRef.current = isSoundEnabled;

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const stateRef = useRef<GameState>(createGameState(stage));
  const [hud, setHud] = useState<HudSnapshot>(() => snapshotHud(stateRef.current));
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const [fragmentReady, setFragmentReady] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const assetCacheRef = useRef<GameAssetCache | null>(null);
  const pointerTargetRef = useRef<{ x: number; y: number } | null>(null);
  const pointerRef = useRef<{ id: number; x: number; y: number; at: number; dragging: boolean; tapCanceled: boolean } | null>(null);
  const lastTapRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const rollRequestedRef = useRef(false);
  const keysRef = useRef<Set<string>>(new Set());
  const darkThemeRef = useRef(readDarkTheme());
  const reducedMotionRef = useRef(readReducedMotion());

  const clearInputs = useCallback(() => {
    keysRef.current.clear();
    pointerTargetRef.current = null;
    pointerRef.current = null;
    lastTapRef.current = null;
    rollRequestedRef.current = false;
  }, []);

  const syncUiFromState = useCallback((next: GameState) => {
    setHud(snapshotHud(next));
  }, []);

  const drawCurrentFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(GAME_VIEW.width * dpr);
    const targetH = Math.round(GAME_VIEW.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (viewRef.current === 'behind') {
      renderGameCanvasBehind(ctx, stateRef.current, baseFursRef.current, darkThemeRef.current, reducedMotionRef.current);
      return;
    }
    renderGameCanvas(
      ctx,
      stateRef.current,
      darkThemeRef.current,
      reducedMotionRef.current,
      assetCacheRef.current ?? undefined,
      dpr,
    );
    // 疊在畫布上的 App 小貓跟著同一格更新
    updateSquadLayer(stateRef.current, squadElsRef.current, squadFacingRef.current, reducedMotionRef.current);
  }, []);

  const resetStage = useCallback(() => {
    stateRef.current = disposeGameState(stateRef.current);
    const fresh = createGameState(stage);
    stateRef.current = fresh;
    clearInputs();
    setPaused(false);
    syncUiFromState(fresh);
    drawCurrentFrame();
  }, [stage, clearInputs, syncUiFromState, drawCurrentFrame]);

  // 掛載／卸載資源生命週期：於掛載時鎖定 canvas 實例，避免卸載 ref 歸 null 後 releaseSurface 失效
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!assetCacheRef.current) {
      assetCacheRef.current = createGameAssetCache();
    }
    drawCurrentFrame();

    return () => {
      assetCacheRef.current?.dispose();
      assetCacheRef.current = null;
      releaseSurface(canvas);
      stateRef.current = disposeGameState(stateRef.current);
      clearInputs();
    };
  }, [clearInputs, drawCurrentFrame]);

  // 監聽深淺模式與 reduced-motion（只在切換時更新 ref 並重繪，不在 RAF 每幀輪詢）
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const darkMq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const motionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const syncPrefs = () => {
      darkThemeRef.current = readDarkTheme();
      reducedMotionRef.current = readReducedMotion();
      drawCurrentFrame();
    };
    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => syncPrefs())
        : null;
    observer?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    darkMq?.addEventListener('change', syncPrefs);
    motionMq?.addEventListener('change', syncPrefs);
    window.addEventListener('resize', drawCurrentFrame);
    return () => {
      observer?.disconnect();
      darkMq?.removeEventListener('change', syncPrefs);
      motionMq?.removeEventListener('change', syncPrefs);
      window.removeEventListener('resize', drawCurrentFrame);
    };
  }, [drawCurrentFrame]);

  // 對話框無障礙焦點進入、還原與 Tab 循環鎖定
  useEffect(() => {
    const prevActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    dialog?.focus({ preventScroll: true });

    return () => {
      if (prevActive && prevActive.isConnected) {
        prevActive.focus({ preventScroll: true });
      }
    };
  }, []);

  // 波間碎片閱讀保護冷卻
  useEffect(() => {
    if (hud.phase !== 'fragment') {
      setFragmentReady(false);
      return;
    }
    clearInputs();
    const timer = window.setTimeout(() => setFragmentReady(true), GAME_PACING.fragmentGuardMs);
    return () => window.clearTimeout(timer);
  }, [hud.phase, hud.waveIndex, clearInputs]);

  // 進入暫停或離開遊玩狀態時清除輸入狀態
  useEffect(() => {
    if (paused || hud.phase !== 'playing') {
      clearInputs();
    }
  }, [paused, hud.phase, clearInputs]);

  // 鍵盤、Tab 焦點陷阱、失焦／切換分頁自動清鍵並暫停
  useEffect(() => {
    const keys = keysRef.current;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = [...dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        )].filter((el) => el.offsetParent !== null && !el.closest('[inert], [aria-hidden="true"]'));
        if (focusables.length > 0) {
          const first = focusables[0]!;
          const last = focusables[focusables.length - 1]!;
          if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }

      const activePlaying = canControlGame(stateRef.current.phase, pausedRef.current);
      if (e.key === ' ' && stateRef.current.phase === 'playing' && !isInteractiveTarget(e.target)) {
        e.preventDefault();
        clearInputs();
        setPaused((p) => !p);
        return;
      }
      if (activePlaying && e.key.toLowerCase() === GAME_ROLL.key && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (!e.repeat) rollRequestedRef.current = true;
        return;
      }
      if (activePlaying && MOVEMENT_KEYS.has(e.key)) {
        e.preventDefault();
        keys.add(e.key.toLowerCase());
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
    };
    const onBlur = () => {
      clearInputs();
      if (stateRef.current.phase === 'playing') {
        setPaused(true);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        clearInputs();
        if (stateRef.current.phase === 'playing') {
          setPaused(true);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      keys.clear();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [clearInputs]);

  // 遊戲音軌（配樂＋事件音效）：跟著這個彈窗建立與收掉
  const audioRef = useRef<GameAudio | null>(null);
  useEffect(() => {
    const audio = createGameAudio();
    audioRef.current = audio;
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  const flushEvents = useCallback((events: GameState['events']) => {
    if (!soundEnabledRef.current || events.length === 0) return;
    audioRef.current?.sfx(events);
  }, []);

  // 配樂跟著階段走：開場、遊玩、王戰（王真的出場後）、過關；暫停、讀碎片、關掉音效時停
  const isBossWave =
    (stage.waves[hud.waveIndex]?.isBoss ?? false) && (hud.missionStage === 'boss' || hud.missionStage === 'scroll');
  useEffect(() => {
    const track: GameTrackId | null = !isSoundEnabled
      ? null
      : hud.phase === 'intro'
        ? 'intro'
        : hud.phase === 'playing'
          ? paused
            ? null
            : isBossWave
              ? 'boss'
              : 'battle'
          : hud.phase === 'boss_clear' || hud.phase === 'victory_review' || hud.phase === 'victory_done'
            ? 'clear'
            : null;
    audioRef.current?.setTrack(track);
  }, [hud.phase, paused, isBossWave, isSoundEnabled]);

  // 按需 RAF 迴圈：只於遊玩中（非暫停）或 Boss 擊破過場持續推演重繪，靜態視窗零空轉
  useEffect(() => {
    drawCurrentFrame();
    const shouldAnimate = !paused && (hud.phase === 'playing' || hud.phase === 'boss_clear');
    if (!shouldAnimate) return;

    let rafId = 0;
    let lastTime = performance.now();
    let lastCheck = snapshotHud(stateRef.current);

    const tick = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;

      if (document.visibilityState === 'visible' && !pausedRef.current) {
        const cur = stateRef.current;
        let next = cur;
        if (canControlGame(cur.phase)) {
          const keys = keysRef.current;
          const moveX = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
          const moveY = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
          // 背後視角只左右移動：上下鎖在起點那一排
          const behind = viewRef.current === 'behind';
          const input: GameInput = {
            targetX: pointerTargetRef.current?.x ?? null,
            targetY: behind ? (pointerTargetRef.current ? cur.player.y : null) : (pointerTargetRef.current?.y ?? null),
            moveX,
            moveY: behind ? 0 : moveY,
            roll: rollRequestedRef.current,
          };
          // 停頓與零時間畫格不會讀取輸入，等到下一個模擬步才消耗請求。
          if (dt > 0 && cur.hitstopMs <= 0) rollRequestedRef.current = false;
          next = stepGame(cur, input, dt);
          flushEvents(next.events);
        } else if (cur.phase === 'boss_clear') {
          next = stepBossClear(cur, dt);
        }

        if (next !== cur) {
          stateRef.current = next;
          const nextSnap = snapshotHud(next);
          if (
            nextSnap.phase !== lastCheck.phase ||
            nextSnap.waveIndex !== lastCheck.waveIndex ||
            nextSnap.recoveredWaves.length !== lastCheck.recoveredWaves.length ||
            nextSnap.missionStage !== lastCheck.missionStage ||
            nextSnap.suit !== lastCheck.suit ||
            nextSnap.weaponLevel !== lastCheck.weaponLevel ||
            nextSnap.catCount !== lastCheck.catCount ||
            nextSnap.bannerText !== lastCheck.bannerText
          ) {
            lastCheck = nextSnap;
            setHud(nextSnap);
          }
        }
        drawCurrentFrame();
      }

      if (!pausedRef.current && (stateRef.current.phase === 'playing' || stateRef.current.phase === 'boss_clear')) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [paused, hud.phase, drawCurrentFrame, flushEvents]);

  const updatePointerTarget = (clientX: number, clientY: number, isTouch: boolean) => {
    const box = stageBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const lx = ((clientX - rect.left) / rect.width) * GAME_VIEW.width;
    const ly = ((clientY - rect.top) / rect.height) * GAME_VIEW.height - (isTouch ? GAME_PLAYER.touchLiftY : 0);
    pointerTargetRef.current = { x: lx, y: ly };
  };

  const finishPointer = (e: PointerEvent<HTMLDivElement>, canceled: boolean) => {
    const pointer = pointerRef.current;
    if (pointer?.id !== e.pointerId) return;
    pointerRef.current = null;
    pointerTargetRef.current = null;
    const { clientX: x, clientY: y, timeStamp: at } = e;
    if (
      canceled || pointer.dragging || pointer.tapCanceled ||
      !canControlGame(stateRef.current.phase, pausedRef.current) ||
      at - pointer.at > GAME_ROLL.tapMaxMs ||
      Math.hypot(x - pointer.x, y - pointer.y) > GAME_ROLL.tapSlopPx
    ) {
      lastTapRef.current = null;
      return;
    }

    const last = lastTapRef.current;
    if (last && at - last.at <= GAME_ROLL.doubleTapMs && Math.hypot(x - last.x, y - last.y) <= GAME_ROLL.doubleTapSlopPx) {
      lastTapRef.current = null;
      rollRequestedRef.current = true;
    } else {
      lastTapRef.current = { x, y, at };
    }
  };

  const handleStart = () => {
    if (soundEnabledRef.current) unlockSound();
    const next = startGame(stateRef.current);
    stateRef.current = next;
    flushEvents(next.events);
    syncUiFromState(next);
  };

  const handleClaimContinue = () => {
    if (!fragmentReady) return;
    if (soundEnabledRef.current) unlockSound();
    const next = claimFragmentAndContinue(stateRef.current);
    stateRef.current = next;
    flushEvents(next.events);
    syncUiFromState(next);
  };

  const handleOpenVictoryReview = () => {
    const next = openVictoryReview(stateRef.current);
    stateRef.current = next;
    syncUiFromState(next);
  };

  const handleConfirmReviewed = () => {
    const next = completeVictoryReview(stateRef.current);
    stateRef.current = next;
    syncUiFromState(next);
    if (next.phase === 'victory_done') {
      onVictory(card.id);
    }
  };

  const activeWave = stage.waves[hud.waveIndex] ?? stage.waves[0];
  const hasModalOverlay =
    (paused && hud.phase === 'playing') ||
    hud.phase === 'intro' ||
    hud.phase === 'fragment' ||
    hud.phase === 'victory_review' ||
    hud.phase === 'victory_done';

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="cb-game-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`${card.title} 史萊姆奪回戰`}
    >
      <div className="cb-game-stage-area" inert={hasModalOverlay} aria-hidden={hasModalOverlay}>
        <div
          ref={stageBoxRef}
          className="cb-game-stage"
          onPointerDown={(e) => {
            if (!canControlGame(stateRef.current.phase, pausedRef.current) || isInteractiveTarget(e.target) || e.button !== 0) return;
            if (!e.isPrimary || pointerRef.current) {
              if (pointerRef.current) pointerRef.current.tapCanceled = true;
              lastTapRef.current = null;
              return;
            }
            if (soundEnabledRef.current) unlockSound();
            const mouse = e.pointerType === 'mouse';
            pointerRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, dragging: mouse, tapCanceled: false };
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // 忽略不支援 capture 或元素狀態變化時例外
            }
            if (mouse) updatePointerTarget(e.clientX, e.clientY, false);
          }}
          onPointerMove={(e) => {
            const pointer = pointerRef.current;
            if (!canControlGame(stateRef.current.phase, pausedRef.current) || pointer?.id !== e.pointerId) return;
            if (!pointer.dragging && Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) <= GAME_ROLL.tapSlopPx) return;
            pointer.dragging = true;
            lastTapRef.current = null;
            updatePointerTarget(e.clientX, e.clientY, e.pointerType === 'touch');
          }}
          onPointerUp={(e) => finishPointer(e, false)}
          onPointerCancel={(e) => finishPointer(e, true)}
          onLostPointerCapture={(e) => finishPointer(e, true)}
        >
          <canvas ref={canvasRef} className="cb-game-canvas" />
          {view === 'top' ? (
            <SquadLayer
              furs={baseFurs}
              suit={hud.suit}
              setEl={(i, el) => {
                squadElsRef.current[i] = el;
              }}
            />
          ) : null}

          <GameHud
            title={card.title}
            biomeName={biome.name}
            phase={hud.phase}
            paused={paused}
            catCount={hud.catCount}
            suit={hud.suit}
            weaponLevel={hud.weaponLevel}
            bannerText={hud.bannerText}
            stage={stage}
            waveIndex={hud.waveIndex}
            recoveredWaves={hud.recoveredWaves}
            missionStage={hud.missionStage}
            soundEnabled={isSoundEnabled}
            onClose={onClose}
            onTogglePause={() => {
              clearInputs();
              setPaused((p) => !p);
            }}
            onToggleSound={() => {
              const next = !isSoundEnabled;
              if (next) unlockSound();
              dispatch(world, { type: 'setSound', on: next });
            }}
          />

          {hud.phase === 'boss_clear' ? (
            <BossClearOverlay cardTitle={card.title} onOpenReview={handleOpenVictoryReview} />
          ) : null}
        </div>
      </div>

      {/* 閱讀與暫停覆蓋層放在整個彈窗層（z-index: 8），避免被戰場容器裁切並支援 iPad 雙欄閱讀 */}
      {paused && hud.phase === 'playing' ? (
        <PauseOverlay
          waveIndex={hud.waveIndex}
          totalWaves={stage.waves.length}
          catCount={hud.catCount}
          onResume={() => setPaused(false)}
          onRestart={resetStage}
          onClose={onClose}
          exitLabel={exitLabel}
        />
      ) : null}

      {hud.phase === 'intro' ? (
        <IntroOverlay
          biomeName={biome.name}
          hook={card.hook}
          totalWaves={stage.waves.length}
          onStart={handleStart}
          onClose={onClose}
          exitLabel={exitLabel}
        />
      ) : null}

      {hud.phase === 'fragment' && activeWave ? (
        <FragmentOverlay
          waveIndex={hud.waveIndex}
          totalWaves={stage.waves.length}
          wave={activeWave}
          fallbackHook={card.hook}
          lawCaption={lawCaption}
          catCount={hud.catCount}
          ready={fragmentReady}
          onContinue={handleClaimContinue}
          onClose={onClose}
          exitLabel={exitLabel}
        />
      ) : null}

      {hud.phase === 'victory_review' || hud.phase === 'victory_done' ? (
        <VictoryOverlay
          card={card}
          stage={stage}
          phase={hud.phase}
          mascotOutfit={buildCatOutfit(baseFurs[0], hud.suit)}
          hasMatchStep={hasMatchStep}
          hasQuizStep={hasQuizStep}
          nextAction={nextAction}
          onConfirmReviewed={handleConfirmReviewed}
          onGoStep={onGoStep}
          onRestart={resetStage}
          onClose={onClose}
          exitLabel={exitLabel}
        />
      ) : null}
    </div>
  );
}
