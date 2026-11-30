// 打地鼠玩法的純模擬（ADR 0030）：每一層一回合，冒出來的史萊姆舉著關鍵詞，
// 打「這一層的詞」、別打「別層的詞」。不會輸：時間到就換下一層，沒打到的詞在碎片頁一起看。
// 不碰 DOM、不進存檔；亂數由呼叫端注入。數值在 GAME_WHACK。
import { GAME_WHACK as W } from '../core/constants/game';
import type { GameSfxEvent } from './engine';
import type { GameWhackRound } from './quiz';

export type WhackPhase = 'intro' | 'playing' | 'fragment' | 'clear' | 'victory_review' | 'victory_done';

export interface WhackMole {
  id: number;
  hole: number;
  word: string;
  target: boolean;
  ageMs: number;
  lifeMs: number;
  /** 被打到：good＝打對、bad＝打錯；hitMs 是打到後過了多久 */
  hit: 'good' | 'bad' | null;
  hitMs: number;
}

export interface WhackState {
  phase: WhackPhase;
  rounds: readonly GameWhackRound[];
  roundIndex: number;
  /** 這回合剩多久 */
  leftMs: number;
  moles: WhackMole[];
  /** 這回合打到的目標詞 */
  found: string[];
  /** 全關累計：打對幾次、打錯幾次 */
  good: number;
  bad: number;
  spawnCdMs: number;
  nextId: number;
  elapsedMs: number;
  events: GameSfxEvent[];
}

export const WHACK_HOLES = W.cols * W.rows;

export function createWhackState(rounds: readonly GameWhackRound[]): WhackState {
  return {
    phase: 'intro',
    rounds,
    roundIndex: 0,
    leftMs: W.roundMs,
    moles: [],
    found: [],
    good: 0,
    bad: 0,
    spawnCdMs: 0,
    nextId: 1,
    elapsedMs: 0,
    events: [],
  };
}

export function startWhack(state: WhackState): WhackState {
  if (state.phase !== 'intro') return state;
  return { ...state, phase: 'playing', events: ['meow'] };
}

export function currentRound(state: WhackState): GameWhackRound | undefined {
  return state.rounds[state.roundIndex];
}

/** 這一個詞冒出來要待多久（字多讀久一點） */
export function moleLifeMs(word: string): number {
  return Math.min(W.maxUpMs, W.baseUpMs + word.length * W.perCharMs);
}

function spawn(state: WhackState, round: GameWhackRound, rng: () => number): WhackState {
  const busy = new Set(state.moles.map((m) => m.hole));
  const free = Array.from({ length: WHACK_HOLES }, (_, i) => i).filter((i) => !busy.has(i));
  if (free.length === 0) return state;
  const showing = new Set(state.moles.map((m) => m.word));
  const missing = round.targets.filter((t) => !state.found.includes(t) && !showing.has(t));
  const targets = missing.length > 0 ? missing : round.targets.filter((t) => !showing.has(t));
  const decoys = round.decoys.filter((d) => !showing.has(d));
  const wantTarget = rng() < W.targetChance;
  const pool = (wantTarget && targets.length > 0) || decoys.length === 0 ? targets : decoys;
  if (pool.length === 0) return state;
  const word = pool[Math.floor(rng() * pool.length)]!;
  const hole = free[Math.floor(rng() * free.length)]!;
  const mole: WhackMole = {
    id: state.nextId,
    hole,
    word,
    target: round.targets.includes(word),
    ageMs: 0,
    lifeMs: moleLifeMs(word),
    hit: null,
    hitMs: 0,
  };
  return { ...state, moles: [...state.moles, mole], nextId: state.nextId + 1 };
}

/** 回合結束：清掉場上的史萊姆，進碎片頁讀這一層 */
function endRound(state: WhackState, events: GameSfxEvent[]): WhackState {
  return { ...state, phase: 'fragment', moles: [], events: [...events, 'fragment'] };
}

export function stepWhack(state: WhackState, dtMs: number, rng: () => number = Math.random): WhackState {
  if (state.phase !== 'playing') return state.events.length === 0 ? state : { ...state, events: [] };
  const round = currentRound(state);
  if (!round) return { ...state, phase: 'clear', events: [] };
  const dt = Math.max(0, dtMs);
  let next: WhackState = {
    ...state,
    elapsedMs: state.elapsedMs + dt,
    leftMs: state.leftMs - dt,
    spawnCdMs: state.spawnCdMs - dt,
    events: [],
    moles: state.moles
      .map((m) => (m.hit ? { ...m, hitMs: m.hitMs + dt } : { ...m, ageMs: m.ageMs + dt }))
      .filter((m) => (m.hit ? m.hitMs < W.hitShowMs : m.ageMs < m.lifeMs)),
  };
  const allFound = round.targets.every((t) => next.found.includes(t));
  if (next.leftMs <= 0 || (allFound && next.moles.every((m) => m.hit))) return endRound(next, []);
  const up = next.moles.filter((m) => !m.hit).length;
  if (next.spawnCdMs <= 0 && up < W.maxUp && !allFound) {
    next = spawn(next, round, rng);
    next = { ...next, spawnCdMs: W.spawnEveryMs };
  }
  return next;
}

/** 點了某個洞；那裡沒有（或已經被打過）就什麼都不做 */
export function hitWhack(state: WhackState, hole: number): WhackState {
  if (state.phase !== 'playing') return state;
  const mole = state.moles.find((m) => m.hole === hole && !m.hit);
  if (!mole) return state;
  const good = mole.target;
  const moles = state.moles.map((m) => (m === mole ? { ...m, hit: good ? ('good' as const) : ('bad' as const), hitMs: 0 } : m));
  const found = good && !state.found.includes(mole.word) ? [...state.found, mole.word] : state.found;
  return {
    ...state,
    moles,
    found,
    good: state.good + (good ? 1 : 0),
    bad: state.bad + (good ? 0 : 1),
    events: [...state.events, good ? 'pop' : 'hit'],
  };
}

/** 讀完這一層：下一回合，或全部打完 */
export function continueWhack(state: WhackState): WhackState {
  if (state.phase !== 'fragment') return state;
  const nextIndex = state.roundIndex + 1;
  if (nextIndex >= state.rounds.length) return { ...state, phase: 'clear', events: ['boss'] };
  return { ...state, phase: 'playing', roundIndex: nextIndex, leftMs: W.roundMs, found: [], spawnCdMs: 0, events: ['summon'] };
}

export function openWhackReview(state: WhackState): WhackState {
  return state.phase === 'clear' ? { ...state, phase: 'victory_review', events: [] } : state;
}

export function completeWhackReview(state: WhackState): WhackState {
  return state.phase === 'victory_review' ? { ...state, phase: 'victory_done', events: [] } : state;
}
