// 戰場上的小貓：直接用 App 的小貓（CatBody，衣櫥同一套娃娃裝），疊在畫布上（ADR 0027）。
// React 只在隊伍成員或套裝改變時重畫；每一格的位置、方向、翻滾由 updateSquadLayer 直接改 transform。
import { GAME_JUICE, GAME_PLAYER, GAME_ROLL, GAME_SQUAD_ART as S, GAME_SUIT_MAP, GAME_VIEW } from '../../core/constants/game';
import type { GameSuitId, ItemId, Outfit } from '../../core/types';
import { getSquadPositions, isSquadLeader, type GameState } from '../../game/engine';
import { CatBody } from '../kit/CatBody';

/** 邏輯座標 1 單位＝幾 cqw（戰場容器寬 100cqw ＝ GAME_VIEW.width） */
const CQW_PER_UNIT = 100 / GAME_VIEW.width;

export function squadCatWidth(index: number): number {
  return S.baseWidth * (isSquadLeader(index) ? GAME_PLAYER.leadScale : GAME_PLAYER.optionScale);
}

/** 這隻貓穿什麼：自己的毛色＋全隊的套裝；領隊多一件披風 */
export function squadOutfit(index: number, fur: ItemId | undefined, suit: GameSuitId | null): Outfit {
  return {
    ...(fur ? { fur } : {}),
    ...(suit ? GAME_SUIT_MAP[suit].outfit : {}),
    ...(isSquadLeader(index) ? { back: S.leaderBack } : {}),
  };
}

/** 跨格記住的面向：往左移動就整隊鏡像朝左 */
export interface SquadFacing {
  facing: 1 | -1;
  lastX: number;
}

export function createSquadFacing(x: number): SquadFacing {
  return { facing: 1, lastX: x };
}

/** 翻滾的進度 0..1（沒在翻就是 null）；子機依隊列錯開 */
export function spinProgress(state: GameState, index: number): number | null {
  const rollMs = state.player.rollMs || state.player.celebrationRollMs;
  if (rollMs <= 0) return null;
  const elapsed = GAME_ROLL.sequenceMs - rollMs - index * GAME_ROLL.staggerMs;
  if (elapsed < 0 || elapsed >= GAME_ROLL.durationMs) return null;
  return elapsed / GAME_ROLL.durationMs;
}

/** 前後慢、中間快的轉法 */
function easeInOut(p: number): number {
  return p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
}

/** 每一格更新疊在畫布上的小貓（只改 transform 與 class，不經過 React） */
export function updateSquadLayer(
  state: GameState,
  els: readonly (HTMLElement | null)[],
  face: SquadFacing,
  reducedMotion: boolean,
): void {
  const squad = getSquadPositions(state);
  const dx = state.player.x - face.lastX;
  if (Math.abs(dx) > S.facingDeadPx) face.facing = dx < 0 ? -1 : 1;
  face.lastX = state.player.x;
  const hurt = state.player.invulnMs > 0;
  const hurtStart = hurt && GAME_PLAYER.invulnMs - state.player.invulnMs < GAME_JUICE.hurtRimMs;
  const blink = hurt && Math.floor(state.elapsedMs / S.hurtBlinkMs) % 2 === 0;

  els.forEach((el, i) => {
    if (!el) return;
    const pos = squad[i];
    if (!pos) {
      el.style.visibility = 'hidden';
      return;
    }
    el.style.visibility = 'visible';
    const p = spinProgress(state, i);
    const spin = p !== null && !reducedMotion ? easeInOut(p) * 360 * face.facing : 0;
    const hop = p !== null && !reducedMotion ? Math.sin(p * Math.PI) * S.spinLiftPx : 0;
    const tilt = -S.tiltDeg * face.facing;
    el.style.transform =
      `translate(${pos.x * CQW_PER_UNIT}cqw, ${(pos.y - hop) * CQW_PER_UNIT}cqw) ` +
      `translate(-50%, -${S.anchorYPct}%) rotate(${tilt + spin}deg) scaleX(${face.facing})`;
    const leader = isSquadLeader(i);
    el.classList.toggle('is-hurt-start', leader && hurtStart);
    el.classList.toggle('is-blink', leader && blink && !hurtStart);
    // 減少動態：不轉圈，翻滾那一下只閃一下邊
    el.classList.toggle('is-flash', reducedMotion && p !== null && p < 0.3);
  });
}

export function SquadLayer({
  furs,
  suit,
  setEl,
}: {
  furs: readonly (ItemId | undefined)[];
  suit: GameSuitId | null;
  setEl: (index: number, el: HTMLDivElement | null) => void;
}) {
  return (
    <div className="cb-game-squad" aria-hidden="true">
      {Array.from({ length: GAME_PLAYER.maxCats }, (_, i) => (
        <div
          key={i}
          ref={(el) => setEl(i, el)}
          className="cb-game-squad-cat"
          style={{ width: `${squadCatWidth(i) * CQW_PER_UNIT}cqw`, visibility: 'hidden' }}
        >
          <CatBody pose={S.pose} outfit={squadOutfit(i, furs[i], suit)} quiet />
        </div>
      ))}
    </div>
  );
}
