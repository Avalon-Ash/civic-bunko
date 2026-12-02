// 小遊戲的玩法開關（GAME_PLAYS）：畫面與抽籤只經這裡讀 settings.gamePlaysOff。
import { GAME_PLAYS } from '../core/constants/game';
import type { GamePlayId } from '../core/types';
import type { World } from '../core/world';

export interface GamePlayToggle {
  id: GamePlayId;
  name: string;
  on: boolean;
}

/** 這種玩法有沒有開著（沒設定＝全部開著） */
export function gamePlayOn(world: World, id: GamePlayId): boolean {
  return !(world.settings.gamePlaysOff ?? []).includes(id);
}

/** 大廳的玩法開關列表（照 GAME_PLAYS 的順序） */
export function gamePlayToggles(world: World): GamePlayToggle[] {
  return (Object.keys(GAME_PLAYS) as GamePlayId[]).map((id) => ({ id, name: GAME_PLAYS[id].name, on: gamePlayOn(world, id) }));
}
