// 背後視角模式（試玩，ADR 0028）的畫法：引擎完全不變，只把每個東西的位置換成透視後的位置與縮放，
// 再呼叫俯視模式原本的畫法（drawMonster、drawProjectile…）。數值在 GAME_BEHIND。
import { GAME_EFFECT_COLORS, GAME_JUICE, GAME_LINE_COLOR, GAME_PLAYER, GAME_VIEW } from '../../core/constants/game';
import { GAME_BEHIND as B } from '../../core/constants/gameBehind';
import { getSquadPositions, isSquadLeader, type GameState } from '../../game/engine';
import { drawTopDownCat } from './catSprite';
import { biomeSpec, drawImpactStar, mixHex, propKindsForBiome } from './renderer';
import { drawBiomeSceneryProp, drawMonster, drawPickupSprite, drawProjectile } from './sprites';

interface Proj {
  x: number;
  y: number;
  s: number;
}

/** 引擎座標（x、y，離地 elev）→ 畫面座標與縮放；太靠近鏡頭回 null */
export function projectBehind(x: number, y: number, elev = 0): Proj | null {
  const z = B.camBack + (B.playerY - y);
  if (z < B.nearClip) return null;
  const s = B.camBack / z;
  return {
    x: GAME_VIEW.width / 2 + (x - GAME_VIEW.width / 2) * s,
    y: B.horizonY + (B.playerScreenY - B.horizonY) * s - elev * s,
    s,
  };
}

/** 在 (x,y) 用原本的畫法畫一個東西：先移到透視位置、縮放，再把原點挪回東西自己的座標 */
function drawAt(ctx: CanvasRenderingContext2D, p: Proj, x: number, y: number, liftPx: number, draw: () => void): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.s, p.s);
  ctx.translate(-x, -y - liftPx);
  draw();
  ctx.restore();
}

function groundShadow(ctx: CanvasRenderingContext2D, p: Proj, rx: number, ry: number): void {
  ctx.fillStyle = 'rgba(42, 32, 24, 0.18)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, rx * p.s, ry * p.s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function paintFloor(ctx: CanvasRenderingContext2D, state: GameState, dark: boolean): void {
  const spec = biomeSpec(state.stage.biome);
  const pal = dark ? spec.dark : spec.light;
  const W = GAME_VIEW.width;
  const H = GAME_VIEW.height;
  const [skyTop, skyBottom] = dark ? B.sky.dark : B.sky.light;

  const sky = ctx.createLinearGradient(0, 0, 0, B.horizonY);
  sky.addColorStop(0, skyTop);
  sky.addColorStop(1, skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, B.horizonY + 1);
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, B.horizonY, W, H - B.horizonY);

  // 棋盤格地板：跟著捲動往鏡頭靠近。同色的格子收進同一條路徑一次填
  const nearY = B.playerY + B.camBack - B.nearClip;
  const offset = ((state.scrollY % B.tile) + B.tile) % B.tile;
  ctx.fillStyle = mixHex(pal.bg, pal.tile, 0.45);
  ctx.beginPath();
  let row = 0;
  for (let y0 = B.farY + offset - B.tile; y0 < nearY; y0 += B.tile, row += 1) {
    const y1 = Math.min(y0 + B.tile, nearY);
    let col = 0;
    for (let x0 = B.floorMinX; x0 < B.floorMaxX; x0 += B.tile, col += 1) {
      if ((row + col + Math.floor((state.scrollY - offset) / B.tile)) % 2 !== 0) continue;
      const a = projectBehind(x0, y0);
      const b = projectBehind(x0 + B.tile, y0);
      const c = projectBehind(x0 + B.tile, y1);
      const d = projectBehind(x0, y1);
      if (!a || !b || !c || !d) continue;
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
    }
  }
  ctx.fill();

  // 中間跑道：從地平線收過來的梯形
  const l0 = projectBehind(B.lane.minX, B.farY);
  const r0 = projectBehind(B.lane.maxX, B.farY);
  const r1 = projectBehind(B.lane.maxX, nearY);
  const l1 = projectBehind(B.lane.minX, nearY);
  if (l0 && r0 && r1 && l1) {
    ctx.fillStyle = mixHex(pal.bg, pal.lane, 0.6);
    ctx.beginPath();
    ctx.moveTo(l0.x, l0.y);
    ctx.lineTo(r0.x, r0.y);
    ctx.lineTo(r1.x, r1.y);
    ctx.lineTo(l1.x, l1.y);
    ctx.closePath();
    ctx.fill();
  }

  // 地平線的霧：遠處慢慢淡進天空
  const fog = ctx.createLinearGradient(0, B.horizonY, 0, B.horizonY + B.fogPx);
  fog.addColorStop(0, skyBottom);
  fog.addColorStop(1, `${skyBottom}00`);
  ctx.fillStyle = fog;
  ctx.fillRect(0, B.horizonY, W, B.fogPx);
}

/** 路兩邊的景物：遠的先畫，跟著捲動靠近 */
function paintProps(ctx: CanvasRenderingContext2D, state: GameState, dark: boolean): void {
  const spec = biomeSpec(state.stage.biome);
  const pal = dark ? spec.dark : spec.light;
  const kinds = propKindsForBiome(state.stage.biome);
  const nearY = B.playerY + B.camBack - B.nearClip;
  const offset = ((state.scrollY % B.props.spacing) + B.props.spacing) % B.props.spacing;
  const base = Math.floor(state.scrollY / B.props.spacing);
  let i = 0;
  for (let y = B.farY + offset; y < nearY; y += B.props.spacing, i += 1) {
    B.props.sideX.forEach((x, side) => {
      const p = projectBehind(x, y);
      if (!p) return;
      const kind = kinds[(i - base + side + 1000) % kinds.length] ?? kinds[0];
      const big = { ...p, s: p.s * B.props.scale };
      groundShadow(ctx, big, 22, 7);
      drawAt(ctx, big, x, y, 0, () => drawBiomeSceneryProp(ctx, state.stage.biome, kind, x, y, pal.accent, pal.accent2));
    });
  }
}

type Drawable = { y: number; draw: () => void };

export function renderGameCanvasBehind(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  furs: readonly (string | undefined)[],
  dark: boolean,
  reducedMotion: boolean,
): void {
  ctx.save();
  if (!reducedMotion && state.shakeMs > 0 && state.shakeMag > 0) {
    ctx.translate(Math.sin(state.elapsedMs * 0.14) * state.shakeMag, Math.cos(state.elapsedMs * 0.19) * state.shakeMag);
  }
  paintFloor(ctx, state, dark);
  paintProps(ctx, state, dark);

  // 所有會動的東西依遠近排序：遠的（引擎 y 小）先畫
  const items: Drawable[] = [];
  for (const e of state.enemies) {
    const p = projectBehind(e.x, e.y);
    if (!p) continue;
    items.push({
      y: e.y,
      draw: () => {
        groundShadow(ctx, p, e.radius * 0.9, e.radius * 0.3);
        drawAt(ctx, p, e.x, e.y, e.radius * 0.8, () => drawMonster(ctx, e, state.elapsedMs, reducedMotion, false));
      },
    });
  }
  for (const pk of state.pickups) {
    const p = projectBehind(pk.x, pk.y, B.elevation.pickup);
    if (!p) continue;
    items.push({ y: pk.y, draw: () => drawAt(ctx, p, pk.x, pk.y, 0, () => drawPickupSprite(ctx, pk, state.elapsedMs)) });
  }
  for (const s of state.enemyShots) {
    const p = projectBehind(s.x, s.y, B.elevation.enemyShot);
    if (!p) continue;
    items.push({
      y: s.y,
      draw: () => {
        ctx.fillStyle = GAME_EFFECT_COLORS.enemyShotFill;
        ctx.strokeStyle = GAME_LINE_COLOR;
        ctx.lineWidth = 2.2 * p.s;
        ctx.beginPath();
        ctx.arc(p.x, p.y, s.radius * p.s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      },
    });
  }
  for (const b of state.bullets) {
    const p = projectBehind(b.x, b.y, B.elevation.bullet);
    if (!p) continue;
    items.push({ y: b.y, draw: () => drawAt(ctx, p, b.x, b.y, 0, () => drawProjectile(ctx, b)) });
  }
  for (const pt of state.particles) {
    const p = projectBehind(pt.x, pt.y, B.elevation.particle);
    if (!p) continue;
    items.push({
      y: pt.y,
      draw: () => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, pt.lifeMs / pt.maxLifeMs));
        if (pt.text) {
          ctx.font = `700 ${Math.round(13 * Math.max(0.7, p.s))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = GAME_LINE_COLOR;
          ctx.strokeText(pt.text, p.x, p.y);
          ctx.fillStyle = '#ffe985';
          ctx.fillText(pt.text, p.x, p.y);
        } else if (pt.kind === 'star') {
          drawImpactStar(ctx, p.x, p.y, pt.size * p.s, pt.color);
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1, pt.size * p.s), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      },
    });
  }

  // 小貓：跟隨的那幾隻只往鏡頭靠一點（不然會比領隊大、擋住領隊）
  const squad = getSquadPositions(state);
  const hurt = state.player.invulnMs > 0;
  const hurtRim = hurt ? Math.max(0, 1 - (GAME_PLAYER.invulnMs - state.player.invulnMs) / GAME_JUICE.hurtRimMs) : 0;
  const rollMs = state.player.rollMs || state.player.celebrationRollMs;
  squad.forEach((pos, i) => {
    const depthY = B.playerY + (pos.y - B.playerY) * B.followerDepthK;
    const p = projectBehind(pos.x, depthY);
    if (!p) return;
    items.push({
      y: depthY + 0.01 * (isSquadLeader(i) ? 1 : 0),
      draw: () => {
        groundShadow(ctx, p, 19, 5);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(p.s, p.s);
        drawTopDownCat(ctx, {
          x: 0,
          y: -16,
          furId: furs[i],
          suit: state.player.suit,
          elapsedMs: state.elapsedMs,
          index: i,
          rollMs,
          dark,
          reducedMotion,
          hurt,
          hurtRim,
        });
        ctx.restore();
        if (isSquadLeader(i) && state.player.muzzleMs > 0) {
          const k = state.player.muzzleMs / GAME_JUICE.muzzleMs;
          drawImpactStar(ctx, p.x, p.y - 44 * p.s, (4 + k * 5) * p.s, GAME_EFFECT_COLORS.muzzle);
        }
      },
    });
  });

  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
  ctx.restore();

  const flash = state.screenFlash;
  if (flash && flash.ms > 0) {
    ctx.save();
    ctx.globalAlpha = (flash.ms / flash.maxMs) * flash.alpha * (reducedMotion ? 0.5 : 1);
    ctx.fillStyle = flash.color;
    ctx.fillRect(0, 0, GAME_VIEW.width, GAME_VIEW.height);
    ctx.restore();
  }
}
