// 跑酷選答案玩法（GAME_PLAYS.runner，ADR 0030）：題目與選項在上方面板，跑道上的門只標字母，
// 小貓跑進哪一道門就是選哪個。規則在 src/game/runner.ts，題目在 src/game/quiz.ts，畫布在 rendererRunner.ts。
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { dispatch } from '../../core/commands';
import { GAME_BIOMES, GAME_DEFAULT_FURS, GAME_PACING, GAME_RUNNER, GAME_VIEW } from '../../core/constants/game';
import type { GameTrackId } from '../../core/constants/gameAudio';
import { buildGameStage } from '../../game/cardStage';
import {
  completeRunnerReview,
  createRunnerState,
  laneCount,
  laneX,
  openRunnerReview,
  setRunnerLane,
  startRunner,
  stepRunner,
  type RunnerState,
} from '../../game/runner';
import { houseCats } from '../../selectors/house';
import { soundOn } from '../../selectors/sound';
import { unlockSound } from '../sound';
import { useWorld } from '../useWorld';
import { BossClearOverlay, GAME_EXIT_LABEL, IntroOverlay, PauseOverlay, VictoryOverlay } from './GameOverlays';
import { GameTopBar } from './GameTopBar';
import { readDarkTheme, readReducedMotion, useDialogShell, useGameAudioTrack } from './playShell';
import type { PlayComponentProps } from './playTypes';
import { renderRunnerCanvas } from './rendererRunner';
import { releaseSurface } from './spriteCache';

/** 題目的出處標籤 */
const SOURCE_LABEL = { official: '考古題', card: '這張卡的重點' } as const;

export function RunnerGame({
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
  const items = content.runner;
  const sound = soundOn(world);
  const furs = useMemo(() => {
    const cats = houseCats(world);
    return Array.from({ length: GAME_RUNNER.maxCats }, (_, i) => cats[i]?.outfit.fur ?? GAME_DEFAULT_FURS[i]);
  }, [world]);

  const [state, setState] = useState<RunnerState>(() => createRunnerState(items));
  const stateRef = useRef(state);
  stateRef.current = state;
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);

  useDialogShell(dialogRef, onClose, () => {
    if (stateRef.current.phase === 'playing') setPaused(true);
  });

  const track: GameTrackId | null =
    state.phase === 'intro' ? 'intro' : state.phase === 'playing' ? (paused ? null : 'battle') : 'clear';
  const playSfx = useGameAudioTrack(sound, track);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(GAME_VIEW.width * dpr);
    const h = Math.round(GAME_VIEW.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderRunnerCanvas(ctx, stateRef.current, stage.biome, furs, readDarkTheme(), readReducedMotion());
  }, [stage.biome, furs]);

  const commit = useCallback(
    (next: RunnerState) => {
      const prev = stateRef.current;
      stateRef.current = next;
      playSfx(next.events);
      // 每一格都要重畫畫布，但 React 只在面板內容會變的時候才重畫
      if (
        next.phase !== prev.phase ||
        next.index !== prev.index ||
        next.player.lane !== prev.player.lane ||
        next.catCount !== prev.catCount ||
        (next.feedback === null) !== (prev.feedback === null)
      ) {
        setState(next);
      }
      draw();
    },
    [playSfx, draw],
  );

  // 收掉畫布的記憶體
  useEffect(() => {
    const canvas = canvasRef.current;
    draw();
    return () => {
      releaseSurface(canvas);
    };
  }, [draw]);

  useEffect(() => {
    if (state.phase !== 'playing' || paused) {
      draw();
      return;
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(now - last, GAME_PACING.maxDtMs);
      last = now;
      if (!pausedRef.current && document.visibilityState === 'visible') commit(stepRunner(stateRef.current, dt));
      if (stateRef.current.phase === 'playing' && !pausedRef.current) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state.phase, paused, commit, draw]);

  // 鍵盤：←→（或 A、D）換一道，1–5 直接選
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = stateRef.current;
      if (s.phase !== 'playing' || pausedRef.current) return;
      const k = e.key.toLowerCase();
      let lane: number | null = null;
      if (k === 'arrowleft' || k === 'a') lane = s.player.lane - 1;
      else if (k === 'arrowright' || k === 'd') lane = s.player.lane + 1;
      else if (/^[1-5]$/.test(k)) lane = Number(k) - 1;
      if (lane === null) return;
      e.preventDefault();
      commit(setRunnerLane(s, lane));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commit]);

  /** 點（或拖到）跑道上哪裡，就換到最近的那一道 */
  const laneAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = stageBoxRef.current;
    const s = stateRef.current;
    if (!box || s.phase !== 'playing' || pausedRef.current) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0) return;
    const lx = ((e.clientX - rect.left) / rect.width) * GAME_VIEW.width;
    const n = laneCount(s.items[s.index]);
    let best = 0;
    for (let i = 1; i < n; i += 1) if (Math.abs(laneX(i, n) - lx) < Math.abs(laneX(best, n) - lx)) best = i;
    commit(setRunnerLane(s, best));
  };

  const restart = () => {
    setPaused(false);
    const fresh = createRunnerState(items);
    stateRef.current = fresh;
    setState(fresh);
    draw();
  };

  const item = state.items[state.index];
  const fb = state.feedback;
  const overlayOpen =
    (paused && state.phase === 'playing') ||
    state.phase === 'intro' ||
    state.phase === 'victory_review' ||
    state.phase === 'victory_done';

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="cb-game-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`${card.title} 跑酷選答案`}
    >
      {state.phase === 'playing' && item ? (
        <section className="cb-runner-quiz" aria-live="polite" inert={overlayOpen}>
          <div className="cb-runner-quiz-head">
            <span className="cb-runner-source">
              {SOURCE_LABEL[item.source]}・第 {state.index + 1}/{state.items.length} 題
            </span>
            {fb ? (
              <strong className={fb.correct ? 'cb-runner-right' : 'cb-runner-wrong'}>{fb.correct ? '✓ 答對了！多一隻貓' : '✗ 這題不對，看一下正解'}</strong>
            ) : (
              <span className="cb-runner-hint">跑進答案的那道門</span>
            )}
          </div>
          <p className="cb-runner-prompt">{item.source === 'card' ? `「${item.prompt}」是哪一層的重點？` : item.prompt}</p>
          <ol
            className={`cb-runner-options ${item.options.every((o) => o.length <= GAME_RUNNER.shortOptionChars) ? 'is-grid' : ''}`.trim()}
          >
            {item.options.slice(0, GAME_RUNNER.maxLanes).map((opt, i) => {
              const right = fb && item.answers.includes(i);
              const wrong = fb && !right && fb.chosen === i;
              return (
                <li key={i}>
                  <button
                    type="button"
                    className={`cb-runner-option ${state.player.lane === i ? 'is-current' : ''} ${right ? 'is-right' : ''} ${wrong ? 'is-wrong' : ''}`.trim()}
                    onClick={() => commit(setRunnerLane(stateRef.current, i))}
                  >
                    <span className="cb-runner-letter" style={{ background: GAME_RUNNER.laneColors[i] }}>
                      {right ? '✓' : wrong ? '✗' : GAME_RUNNER.laneLetters[i]}
                    </span>
                    <span className="cb-runner-option-text">{opt}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      <div className="cb-game-stage-area" inert={overlayOpen} aria-hidden={overlayOpen}>
        <div
          ref={stageBoxRef}
          className="cb-game-stage"
          onPointerDown={(e) => {
            if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
            if (sound) unlockSound();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // 不支援 capture 就照樣用點的
            }
            laneAt(e);
          }}
          onPointerMove={(e) => {
            if (e.buttons & 1 || e.pointerType === 'touch') laneAt(e);
          }}
        >
          <canvas ref={canvasRef} className="cb-game-canvas" />
          <GameTopBar
            title={card.title}
            subtitle={`跑酷・${biome.name}`}
            badge={`🐱×${state.catCount}`}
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
          {state.phase === 'clear' ? (
            <BossClearOverlay
              cardTitle={card.title}
              chip={`🏁 跑完了！答對 ${state.good}/${state.items.length}`}
              onOpenReview={() => commit(openRunnerReview(stateRef.current))}
            />
          ) : null}
        </div>
      </div>

      {paused && state.phase === 'playing' ? (
        <PauseOverlay
          waveIndex={state.index}
          totalWaves={state.items.length}
          catCount={state.catCount}
          progress={`第 ${state.index + 1} / ${state.items.length} 題（答對 ${state.good} 題、${state.catCount} 隻小貓）`}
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
          totalWaves={items.length}
          heading="跑進答案的那道門！"
          rules={[
            '上面是題目和選項，跑道上的門標著 A、B、C、D',
            '點跑道（或按 ← →、數字鍵）換道，門跑到小貓腳下時站在哪一道就是選哪個',
            `答對多一隻貓跟著跑（最多 ${GAME_RUNNER.maxCats} 隻），答錯會顯示正解，不會失敗`,
          ]}
          ctaLabel={`起跑！（共 ${items.length} 題）▶`}
          onStart={() => {
            if (sound) unlockSound();
            commit(startRunner(stateRef.current));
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
          mascotOutfit={furs[0] ? { fur: furs[0] } : {}}
          hasMatchStep={hasMatchStep}
          hasQuizStep={hasQuizStep}
          nextAction={nextAction}
          onConfirmReviewed={() => {
            const next = completeRunnerReview(stateRef.current);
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
