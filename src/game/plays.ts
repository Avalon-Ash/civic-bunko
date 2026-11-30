// 抽玩法的唯一入口（ADR 0030）：每次開打依 GAME_PLAYS 的比重抽一種這張卡玩得了的玩法。
// 純函式、亂數由呼叫端注入（測試固定、App 用 Math.random）；不碰 DOM、不進存檔。
import { GAME_PLAYS } from '../core/constants/game';
import type { GamePlayId } from '../core/types';

/** 所有玩法（照 GAME_PLAYS 的順序） */
export const GAME_PLAY_IDS = Object.keys(GAME_PLAYS) as GamePlayId[];

/** 依比重抽一種玩法；available 回 false 的不參加。都不能玩時退回第一種（射擊不需要題目，一定能玩） */
export function pickPlay(rng: () => number, available: (id: GamePlayId) => boolean = () => true): GamePlayId {
  const pool = GAME_PLAY_IDS.filter((id) => available(id) && GAME_PLAYS[id].weight > 0);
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
