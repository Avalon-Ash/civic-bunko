// 打地鼠玩法（GAME_PLAYS.whack，ADR 0030）：史萊姆舉著關鍵詞從洞裡冒出來，只打「這一層」的詞。
// 規則在 src/game/whack.ts（純函式），題目在 src/game/quiz.ts；這裡只管畫面（DOM）、輸入與每格推進。
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { dispatch } from '../../core/commands';
import { GAME_BIOMES, GAME_DEFAULT_FURS, GAME_PACING, GAME_WHACK } from '../../core/constants/game';
import type { GameTrackId } from '../../core/constants/gameAudio';
import type { CatMood } from '../../core/types';
import { formatLawRef } from '../../data/laws';
import { buildGameStage } from '../../game/cardStage';
import {
  WHACK_HOLES,
  completeWhackReview,
  continueWhack,
  createWhackState,
  currentRound,
  hitWhack,
  openWhackReview,
  startWhack,
  stepWhack,
  type WhackMole,
  type WhackState,
} from '../../game/whack';
import { houseCats } from '../../selectors/house';
import { soundOn } from '../../selectors/sound';
import { CatBody } from '../kit/CatBody';
import { unlockSound } from '../sound';
import { useWorld } from '../useWorld';
import { BossClearOverlay, FragmentOverlay, GAME_EXIT_LABEL, IntroOverlay, PauseOverlay, VictoryOverlay } from './GameOverlays';
import { GameTopBar } from './GameTopBar';
import { readDarkTheme, readReducedMotion, useDialogShell, useGameAudioTrack } from './playShell';
import type { PlayComponentProps } from './playTypes';

/** 吉祥物小貓打對、打錯後的表情維持多久 */
const MASCOT_MOOD_MS = 700;

function moleStyle(m: WhackMole, reducedMotion: boolean): CSSProperties {
  // 冒出來（0→1）與縮回去（1→0）；被打到就停在原地
  const rise = m.hit ? 1 : Math.min(1, m.ageMs / GAME_WHACK.popMs, (m.lifeMs - m.ageMs) / GAME_WHACK.popMs);
  const r = Math.max(0, rise);
  return reducedMotion ? { opacity: r } : { transform: `translateY(${(1 - r) * 100}%)` };
}

export function WhackGame({
  world,
  card,
  content,
  onClose,
  onVictory,
  onGoStep,
  hasMatchStep = false,
  hasQuizStep = false,
  nextAction = null,
  exitLabel = GAME_EXIT_LABEL.toCards,
}: PlayComponentProps) {
  useWorld(world);
  const stage = useMemo(() => buildGameStage(card), [card]);
  const biome = GAME_BIOMES.find((b) => b.id === stage.biome) ?? GAME_BIOMES[0]!;
  const rounds = content.whack;
  const lawCaption = card.lawRefs.slice(0, 2).map(formatLawRef).join('｜');
  const fur = houseCats(world)[0]?.outfit.fur ?? GAME_DEFAULT_FURS[0];
  const sound = soundOn(world);

  const [state, setState] = useState<WhackState>(() => createWhackState(rounds));
  const stateRef = useRef(state);
  stateRef.current = state;
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const [fragmentReady, setFragmentReady] = useState(false);
  const [mascot, setMascot] = useState<{ mood: CatMood; until: number }>({ mood: 'idle', until: 0 });
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = readReducedMotion();
  const dark = readDarkTheme();
  const pal = dark ? biome.dark : biome.light;

  useDialogShell(dialogRef, onClose, () => {
    if (stateRef.current.phase === 'playing') setPaused(true);
  });

  const track: GameTrackId | null =
    state.phase === 'intro'
      ? 'intro'
      : state.phase === 'playing'
        ? paused
          ? null
          : 'battle'
        : state.phase === 'fragment'
          ? null
          : 'clear';
  const playSfx = useGameAudioTrack(sound, track);

  const commit = useCallback(
    (next: WhackState) => {
      stateRef.current = next;
      setState(next);
      playSfx(next.events);
    },
    [playSfx],
  );

  // 每格推進（只在遊玩中、沒暫停時跑）
  useEffect(() => {
    if (state.phase !== 'playing' || paused) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(now - last, GAME_PACING.maxDtMs);
      last = now;
      if (!pausedRef.current && document.visibilityState === 'visible') commit(stepWhack(stateRef.current, dt));
      if (stateRef.current.phase === 'playing' && !pausedRef.current) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state.phase, paused, commit]);

  // 讀這一層的重點：先擋一下才能按繼續（跟射擊一樣）
  useEffect(() => {
    if (state.phase !== 'fragment') {
      setFragmentReady(false);
      return;
    }
    const t = window.setTimeout(() => setFragmentReady(true), GAME_PACING.fragmentGuardMs);
    return () => window.clearTimeout(t);
  }, [state.phase, state.roundIndex]);

  const hit = (hole: number) => {
    if (pausedRef.current) return;
    if (sound) unlockSound();
    const before = stateRef.current;
    const next = hitWhack(before, hole);
    if (next === before) return;
    commit(next);
    const good = next.good > before.good;
    setMascot({ mood: good ? 'yay' : 'oops', until: performance.now() + MASCOT_MOOD_MS });
  };

  const restart = () => {
    setPaused(false);
    commit(createWhackState(rounds));
  };

  const round = currentRound(state);
  const wave = round ? stage.waves[round.faceIndex] : undefined;
  const mascotMood = mascot.until > performance.now() ? mascot.mood : 'idle';
  const overlayOpen =
    (paused && state.phase === 'playing') ||
    state.phase === 'intro' ||
    state.phase === 'fragment' ||
    state.phase === 'victory_review' ||
    state.phase === 'victory_done';
  const molesByHole = new Map(state.moles.map((m) => [m.hole, m]));
  const isLastRound = state.roundIndex + 1 >= rounds.length;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="cb-game-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`${card.title} 打地鼠`}
    >
      <div className="cb-game-stage-area" inert={overlayOpen} aria-hidden={overlayOpen}>
        <div
          className="cb-game-stage cb-whack"
          style={{ '--whack-bg': pal.bg, '--whack-tile': pal.tile, '--whack-rim': pal.border } as CSSProperties}
        >
          <GameTopBar
            title={card.title}
            subtitle={`打地鼠・${biome.name}`}
            badge={`✓${state.good}`}
            canPause={state.phase === 'playing'}
            paused={paused}
            soundEnabled={sound}
            onClose={onClose}
            onTogglePause={() => setPaused((p) => !p)}
            onToggleSound={() => {
              if (!sound) unlockSound();
              dispatch(world, { type: 'setSound', on: !sound });
            }}
          />

          {state.phase === 'playing' && round ? (
            <div className="cb-whack-mission" role="status">
              <span className="cb-whack-mission-text">
                只打〈<strong>{round.heading}</strong>〉的詞
              </span>
              <span className="cb-whack-timer" aria-hidden="true">
                <span style={{ width: `${Math.max(0, state.leftMs / GAME_WHACK.roundMs) * 100}%` }} />
              </span>
            </div>
          ) : null}

          <div className="cb-whack-field">
            {Array.from({ length: WHACK_HOLES }, (_, hole) => {
              const m = molesByHole.get(hole);
              return (
                <button
                  key={hole}
                  type="button"
                  className={`cb-whack-hole ${m?.hit === 'good' ? 'is-good' : ''} ${m?.hit === 'bad' ? 'is-bad' : ''}`.trim()}
                  aria-label={m ? `打「${m.word}」` : '空的洞'}
                  disabled={state.phase !== 'playing'}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    hit(hole);
                  }}
                  onClick={(e) => {
                    // 鍵盤（Enter／空白鍵）也能打；指標已經在 pointerdown 打過了
                    if (e.detail === 0) hit(hole);
                  }}
                >
                  <span className="cb-whack-pit" aria-hidden="true" />
                  {m ? (
                    <span className="cb-whack-clip" aria-hidden="true">
                      <span className="cb-whack-mole" style={moleStyle(m, reducedMotion)}>
                        <span className="cb-whack-sign">{m.word}</span>
                        <span className="cb-whack-slime" />
                      </span>
                    </span>
                  ) : null}
                  {m?.hit ? (
                    <span className="cb-whack-pop" aria-hidden="true">
                      {m.hit === 'good' ? '+1' : '不是這層'}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {state.phase === 'playing' && round ? (
            <div className="cb-game-bottom-card cb-whack-bottom" aria-label="這一層的詞">
              <div className="cb-game-mission-row">
                <span className="cb-game-mission-text">
                  第 {state.roundIndex + 1}/{rounds.length} 層・打到 {state.found.length}/{round.targets.length}
                </span>
              </div>
              <div className="cb-whack-found">
                {round.targets.map((t) => (
                  <span key={t} className={`cb-whack-chip ${state.found.includes(t) ? 'is-found' : ''}`.trim()}>
                    {state.found.includes(t) ? `✓ ${t}` : '？'}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="cb-whack-mascot" aria-hidden="true">
            <CatBody pose="sit" outfit={fur ? { fur } : {}} mood={mascotMood} width={64} quiet />
          </div>

          {state.phase === 'clear' ? (
            <BossClearOverlay
              cardTitle={card.title}
              chip="🏆 每一層都打完了！"
              onOpenReview={() => commit(openWhackReview(stateRef.current))}
            />
          ) : null}
        </div>
      </div>

      {paused && state.phase === 'playing' ? (
        <PauseOverlay
          waveIndex={state.roundIndex}
          totalWaves={rounds.length}
          catCount={1}
          progress={`第 ${state.roundIndex + 1} / ${rounds.length} 層（打對 ${state.good} 次）`}
          onResume={() => setPaused(false)}
          onRestart={restart}
          onClose={onClose}
          exitLabel={exitLabel}
        />
      ) : null}

      {state.phase === 'intro' ? (
        <IntroOverlay
          biomeName={biome.name}
          hook={card.hook}
          totalWaves={rounds.length}
          heading="史萊姆舉著詞來搗亂！"
          rules={[
            <>
              史萊姆會舉著詞從洞裡冒出來：<strong>只打寫著「這一層」重點的</strong>
            </>,
            '打錯不扣分，小貓會冒冷汗；這層的詞都打到，或時間到，就換下一層',
            '每打完一層先看那一層的重點，全部打完再收下整張圖卡',
          ]}
          ctaLabel={`開始打！（共 ${rounds.length} 層）▶`}
          onStart={() => {
            if (sound) unlockSound();
            commit(startWhack(stateRef.current));
          }}
          onClose={onClose}
          exitLabel={exitLabel}
        />
      ) : null}

      {state.phase === 'fragment' && wave ? (
        <FragmentOverlay
          waveIndex={round!.faceIndex}
          totalWaves={stage.waves.length}
          wave={wave}
          fallbackHook={card.hook}
          lawCaption={lawCaption}
          catCount={1}
          ready={fragmentReady}
          chip="這一層的重點"
          continueLabel={isLastRound ? '✨ 記住了！收下圖卡 ▶' : '✨ 記住了！下一層 ▶'}
          onContinue={() => {
            if (!fragmentReady) return;
            commit(continueWhack(stateRef.current));
          }}
          onClose={onClose}
          exitLabel={exitLabel}
        />
      ) : null}

      {state.phase === 'victory_review' || state.phase === 'victory_done' ? (
        <VictoryOverlay
          card={card}
          stage={stage}
          phase={state.phase}
          mascotOutfit={fur ? { fur } : {}}
          hasMatchStep={hasMatchStep}
          hasQuizStep={hasQuizStep}
          nextAction={nextAction}
          onConfirmReviewed={() => {
            const next = completeWhackReview(stateRef.current);
            commit(next);
            if (next.phase === 'victory_done') onVictory(card.id);
          }}
          onGoStep={onGoStep}
          onRestart={restart}
          onClose={onClose}
          exitLabel={exitLabel}
        />
      ) : null}
    </div>
  );
}
