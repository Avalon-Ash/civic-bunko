// 跑酷選答案玩法的純模擬（ADR 0030）：背後視角的跑道，門從地平線靠近，跑進哪一道門就是選哪個選項。
// 不會輸：答錯只是顯示正解；答對多一隻貓跟著跑。題目來自 src/game/quiz.ts。
// 不碰 DOM、不進存檔。數值在 GAME_RUNNER；透視投影共用背後視角的 GAME_BEHIND。
import { GAME_RUNNER as R } from '../core/constants/game';
import { GAME_BEHIND } from '../core/constants/gameBehind';
import type { GameSfxEvent } from './engine';
import type { GameQuizItem } from './quiz';

export type RunnerPhase = 'intro' | 'playing' | 'clear' | 'victory_review' | 'victory_done';

export interface RunnerFeedback {
  chosen: number;
  correct: boolean;
  /** 還要顯示多久 */
  leftMs: number;
}

export interface RunnerState {
  phase: RunnerPhase;
  items: readonly GameQuizItem[];
  index: number;
  /** 這一題的門在哪（引擎 y）；答完後門繼續往鏡頭跑 */
  gateY: number | null;
  /** 門靠近的速度（引擎單位／秒），每題依字數算 */
  speed: number;
  feedback: RunnerFeedback | null;
  player: { x: number; lane: number };
  catCount: number;
  good: number;
  scrollY: number;
  elapsedMs: number;
  events: GameSfxEvent[];
}

/** 玩家站的那一排（跟背後視角射擊同一個鏡頭） */
export const RUNNER_PLAYER_Y = GAME_BEHIND.playerY;
const CENTER_X = 180;

/** 第 i 道門（共 n 道）的中心 x */
export function laneX(i: number, n: number): number {
  return CENTER_X + (i - (n - 1) / 2) * R.laneGap;
}

/** 跑道左右邊界（照最多幾道門算，每題寬度一樣，畫面才不會一直變） */
export const RUNNER_ROAD = {
  minX: CENTER_X - ((R.maxLanes - 1) / 2) * R.laneGap - R.roadPad,
  maxX: CENTER_X + ((R.maxLanes - 1) / 2) * R.laneGap + R.roadPad,
} as const;

export function laneCount(item: GameQuizItem | undefined): number {
  return Math.min(R.maxLanes, item?.options.length ?? 1);
}

/** 這一題的門要花多久跑過來（字多就慢一點） */
export function readMs(item: GameQuizItem): number {
  const chars = item.prompt.length + item.options.reduce((s, o) => s + o.length, 0);
  return Math.max(R.minReadMs, Math.min(R.maxReadMs, R.baseReadMs + chars * R.perCharMs));
}

function spawnGate(state: RunnerState): RunnerState {
  const item = state.items[state.index];
  if (!item) return { ...state, phase: 'clear', gateY: null, events: [...state.events, 'boss'] };
  const n = laneCount(item);
  const lane = Math.min(state.player.lane, n - 1);
  return {
    ...state,
    gateY: RUNNER_PLAYER_Y - R.spawnDistance,
    speed: R.spawnDistance / (readMs(item) / 1000),
    player: { ...state.player, lane },
  };
}

export function createRunnerState(items: readonly GameQuizItem[]): RunnerState {
  const n = laneCount(items[0]);
  const lane = Math.floor((n - 1) / 2);
  return {
    phase: 'intro',
    items,
    index: 0,
    gateY: null,
    speed: R.cruiseSpeed,
    feedback: null,
    player: { x: laneX(lane, n), lane },
    catCount: 1,
    good: 0,
    scrollY: 0,
    elapsedMs: 0,
    events: [],
  };
}

export function startRunner(state: RunnerState): RunnerState {
  if (state.phase !== 'intro') return state;
  return spawnGate({ ...state, phase: 'playing', events: ['meow'] });
}

/** 換到第 lane 道（點跑道、鍵盤）；答完那段路也能動，但不影響已經答的題 */
export function setRunnerLane(state: RunnerState, lane: number): RunnerState {
  if (state.phase !== 'playing') return state;
  const n = laneCount(state.items[state.index]);
  const next = Math.max(0, Math.min(n - 1, lane));
  return next === state.player.lane ? state : { ...state, player: { ...state.player, lane: next } };
}

export function stepRunner(state: RunnerState, dtMs: number): RunnerState {
  if (state.phase !== 'playing') return state.events.length === 0 ? state : { ...state, events: [] };
  const dt = Math.max(0, dtMs) / 1000;
  const item = state.items[state.index];
  const n = laneCount(item);
  const speed = state.feedback ? R.cruiseSpeed : state.speed;
  // 小貓往選的那道門滑過去
  const tx = laneX(state.player.lane, n);
  const dx = tx - state.player.x;
  const move = R.moveSpeed * dt;
  const x = Math.abs(dx) <= move ? tx : state.player.x + Math.sign(dx) * move;
  let next: RunnerState = {
    ...state,
    elapsedMs: state.elapsedMs + dtMs,
    scrollY: state.scrollY + speed * dt,
    gateY: state.gateY === null ? null : state.gateY + speed * dt,
    player: { ...state.player, x },
    events: [],
  };
  // 門跑到小貓這一排：看小貓站在哪一道
  if (!next.feedback && item && next.gateY !== null && next.gateY >= RUNNER_PLAYER_Y) {
    let chosen = 0;
    for (let i = 1; i < n; i += 1) {
      if (Math.abs(laneX(i, n) - x) < Math.abs(laneX(chosen, n) - x)) chosen = i;
    }
    const correct = item.answers.includes(chosen);
    next = {
      ...next,
      feedback: { chosen, correct, leftMs: R.feedbackMs },
      good: next.good + (correct ? 1 : 0),
      catCount: correct ? Math.min(R.maxCats, next.catCount + 1) : next.catCount,
      events: [correct ? 'summon' : 'hit'],
    };
  }
  if (next.feedback) {
    const leftMs = next.feedback.leftMs - dtMs;
    if (leftMs > 0) return { ...next, feedback: { ...next.feedback, leftMs } };
    return spawnGate({ ...next, feedback: null, index: next.index + 1 });
  }
  return next;
}

export function openRunnerReview(state: RunnerState): RunnerState {
  return state.phase === 'clear' ? { ...state, phase: 'victory_review', events: [] } : state;
}

export function completeRunnerReview(state: RunnerState): RunnerState {
  return state.phase === 'victory_review' ? { ...state, phase: 'victory_done', events: [] } : state;
}
