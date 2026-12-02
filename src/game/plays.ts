// 抽玩法的唯一入口（ADR 0030）：每次開打依 GAME_PLAYS 的比重抽一種這張卡玩得了的玩法。
// 純函式、亂數由呼叫端注入（測試固定、App 用 Math.random）；不碰 DOM、不進存檔。
import { GAME_PLAYS, GAME_QUIZ } from '../core/constants/game';
import type { GamePlayId, OfficialQuestion, QuestionId, StudyCard } from '../core/types';
import { buildRunnerQuiz, buildWhackRounds, type GameQuizItem, type GameWhackRound } from './quiz';

/** 一張卡給各玩法用的內容（開打時算一次） */
export interface GamePlayContent {
  whack: readonly GameWhackRound[];
  runner: readonly GameQuizItem[];
}

export function buildPlayContent(
  card: Pick<StudyCard, 'id' | 'faces' | 'questions'>,
  lookup: (id: QuestionId) => OfficialQuestion | undefined,
  rng: () => number,
): GamePlayContent {
  return { whack: buildWhackRounds(card, rng), runner: buildRunnerQuiz(card, lookup, rng) };
}

/** 這張卡玩不玩得了某種玩法（題目夠不夠）。加新玩法時 tsc 會要求這裡補一列 */
const PLAY_AVAILABLE: Readonly<Record<GamePlayId, (c: GamePlayContent) => boolean>> = {
  shooter: () => true,
  shooterBehind: () => true,
  whack: (c) => c.whack.length >= GAME_QUIZ.minWhackRounds,
  runner: (c) => c.runner.length >= GAME_QUIZ.minRunnerGates,
};

export function playAvailable(id: GamePlayId, content: GamePlayContent): boolean {
  return PLAY_AVAILABLE[id](content);
}

/** 所有玩法（照 GAME_PLAYS 的順序） */
export const GAME_PLAY_IDS = Object.keys(GAME_PLAYS) as GamePlayId[];

/**
 * 依比重抽一種玩法；available 回 false 的（這張卡玩不了）不參加，wanted 回 false 的（她關掉的）不參加。
 * 開著的玩法這張卡都玩不了時，改從玩得了的抽；再沒有就退回第一種（射擊不需要題目，一定能玩）。
 */
export function pickPlay(
  rng: () => number,
  available: (id: GamePlayId) => boolean = () => true,
  wanted: (id: GamePlayId) => boolean = () => true,
): GamePlayId {
  const playable = GAME_PLAY_IDS.filter((id) => available(id) && GAME_PLAYS[id].weight > 0);
  const preferred = playable.filter(wanted);
  const pool = preferred.length > 0 ? preferred : playable;
  if (pool.length === 0) return GAME_PLAY_IDS[0]!;
  const total = pool.reduce((sum, id) => sum + GAME_PLAYS[id].weight, 0);
  let r = rng() * total;
  for (const id of pool) {
    r -= GAME_PLAYS[id].weight;
    if (r < 0) return id;
  }
  return pool[pool.length - 1]!;
}

/** 開發用：網址的 ?gamePlay=<id> 指定玩法（看圖頁、掛機工具用）；不認得的值當作沒指定 */
export function parsePlayOverride(raw: string | null | undefined): GamePlayId | null {
  return raw && (GAME_PLAY_IDS as string[]).includes(raw) ? (raw as GamePlayId) : null;
}
