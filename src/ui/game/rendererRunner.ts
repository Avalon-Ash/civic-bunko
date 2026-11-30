// 跑酷選答案（ADR 0030）的畫布：場景共用背後視角（paintBehindStage），再加上門（每道一個字母牌）與跑步的小貓。
// 數值在 GAME_RUNNER；門的樣子只在這裡。
import { GAME_LINE_COLOR as LINE, GAME_RUNNER as R } from '../../core/constants/game';
import { GAME_BEHIND as B } from '../../core/constants/gameBehind';
import type { GameBiomeId } from '../../core/types';
import { RUNNER_PLAYER_Y, RUNNER_ROAD, laneCount, laneX, type RunnerState } from '../../game/runner';
import { drawTopDownCat } from './catSprite';
import { drawSorted, groundShadow, paintBehindStage, projectBehind, type BehindScene } from './rendererBehind';

/** 門的大小（引擎單位，畫在門的深度再縮放） */
const GATE = {
  /** 柱子高、招牌高（柱子要比小貓高，小貓從招牌下面跑過去才不會被擋住） */
  postH: 100,
  boardH: 26,
  /** 招牌寬佔跑道間距的比例 */
  boardWidthK: 0.86,
  postW: 6,
  /** 答對、答錯時招牌換的顏色 */
  rightFill: '#7fe0a6',
  wrongFill: '#ffb3b3',
} as const;

/** 跟在後面的小貓：左右錯開、往後排（引擎單位） */
const FOLLOW = { dx: 24, dy: 20 } as const;

function paintGate(ctx: CanvasRenderingContext2D, state: RunnerState, gateY: number): void {
  const item = state.items[state.index];
  if (!item) return;
  const n = laneCount(item);
  const half = (R.laneGap * GATE.boardWidthK) / 2;
  for (let i = 0; i < n; i += 1) {
    const x = laneX(i, n);
    const p = projectBehind(x, gateY);
    if (!p) continue;
    const fb = state.feedback;
    const fill = fb && item.answers.includes(i) ? GATE.rightFill : fb && fb.chosen === i ? GATE.wrongFill : R.laneColors[i]!;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.s, p.s);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2.4;
    // 兩根柱子
    ctx.fillStyle = '#fff6e6';
    for (const sx of [-half + GATE.postW / 2, half - GATE.postW / 2]) {
      ctx.beginPath();
      ctx.roundRect(sx - GATE.postW / 2, -GATE.postH, GATE.postW, GATE.postH, 2);
      ctx.fill();
      ctx.stroke();
    }
    // 招牌＋字母
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(-half, -GATE.postH - GATE.boardH / 2, half * 2, GATE.boardH, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = LINE;
    ctx.font = '900 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const mark = fb && item.answers.includes(i) ? '✓' : fb && fb.chosen === i ? '✗' : R.laneLetters[i]!;
    ctx.fillText(mark, 0, -GATE.postH + 1);
    ctx.restore();
  }
}

export function renderRunnerCanvas(
  ctx: CanvasRenderingContext2D,
  state: RunnerState,
  biome: GameBiomeId,
  furs: readonly (string | undefined)[],
  dark: boolean,
  reducedMotion: boolean,
): void {
  const scene: BehindScene = {
    biome,
    scrollY: state.scrollY,
    playerX: state.player.x,
    elapsedMs: state.elapsedMs,
    lane: RUNNER_ROAD,
  };
  const items = paintBehindStage(ctx, scene, dark, reducedMotion);

  if (state.gateY !== null) {
    const gateY = state.gateY;
    items.push({ y: gateY, draw: () => paintGate(ctx, state, gateY) });
  }

  for (let k = 0; k < state.catCount; k += 1) {
    const rank = Math.ceil(k / 2);
    const side = k === 0 ? 0 : k % 2 === 1 ? -1 : 1;
    const x = state.player.x + side * rank * FOLLOW.dx;
    // 後面的貓只往鏡頭靠一點（同背後視角射擊），不然會比領隊大
    const y = RUNNER_PLAYER_Y + rank * FOLLOW.dy * B.followerDepthK;
    const p = projectBehind(x, y);
    if (!p) continue;
    items.push({
      y: y + (k === 0 ? 0.01 : 0),
      draw: () => {
        groundShadow(ctx, p, 19, 5);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(p.s, p.s);
        drawTopDownCat(ctx, {
          x: 0,
          y: -16,
          furId: furs[k],
          suit: null,
          elapsedMs: state.elapsedMs + k * 90,
          index: k,
          rollMs: 0,
          dark,
          reducedMotion,
          hurt: false,
          hurtRim: 0,
        });
        ctx.restore();
      },
    });
  }
  drawSorted(items);
}
