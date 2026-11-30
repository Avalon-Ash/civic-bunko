// 背後視角模式（試玩，ADR 0028）的畫法：引擎完全不變，只把每個東西的位置換成透視後的位置與縮放，
// 再呼叫俯視模式原本的畫法（drawMonster、drawProjectile…）。數值在 GAME_BEHIND。
import { GAME_DINO_LASER, GAME_EFFECT_COLORS, GAME_JUICE, GAME_LINE_COLOR, GAME_PLAYER, GAME_VIEW } from '../../core/constants/game';
import { GAME_BEHIND as B, GAME_BEHIND_BIOMES } from '../../core/constants/gameBehind';
import { getSquadPositions, isSquadLeader, type GameState } from '../../game/engine';
import type { GameBiomeId } from '../../core/types';
import { drawTopDownCat } from './catSprite';
import { biomeSpec, drawImpactStar, mixHex } from './renderer';
import {
  behindPropColors,
  drawBehindProp,
  hash01,
  paintBehindBackdrop,
  paintBehindCeiling,
  paintBehindSky,
  type BehindPropColors,
} from './sceneryBehind';
import { drawMonster, drawPickupSprite, drawProjectile } from './sprites';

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

export function groundShadow(ctx: CanvasRenderingContext2D, p: Proj, rx: number, ry: number): void {
  ctx.fillStyle = 'rgba(42, 32, 24, 0.18)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, rx * p.s, ry * p.s, 0, 0, Math.PI * 2);
  ctx.fill();
}

export type Drawable = { y: number; draw: () => void };

/** 背後視角的場景（射擊、跑酷共用畫法）：地貌、捲動、領隊左右位置（給剪影視差）、時間、跑道寬 */
export interface BehindScene {
  biome: GameBiomeId;
  scrollY: number;
  playerX: number;
  elapsedMs: number;
  lane: { readonly minX: number; readonly maxX: number };
}


/** 引擎 y 往鏡頭方向、每隔 spacing 一排（排號 k 跟著地面走，不跟著畫面），由遠到近 */
function forEachRow(scene: BehindScene, spacing: number, fn: (y: number, k: number) => void): void {
  const nearY = B.playerY + B.camBack - B.nearClip;
  const first = Math.ceil((B.farY - scene.scrollY) / spacing);
  const last = Math.floor((nearY - scene.scrollY) / spacing);
  for (let k = first; k <= last; k += 1) fn(k * spacing + scene.scrollY, k);
}

function quad(ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number): void {
  const a = projectBehind(x0, y0);
  const b = projectBehind(x1, y0);
  const c = projectBehind(x1, y1);
  const d = projectBehind(x0, y1);
  if (!a || !b || !c || !d) return;
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
}

function paintFloor(
  ctx: CanvasRenderingContext2D,
  scene: BehindScene,
  dark: boolean,
  reducedMotion: boolean,
  props: BehindPropColors,
): void {
  const spec = biomeSpec(scene.biome);
  const pal = dark ? spec.dark : spec.light;
  const art = GAME_BEHIND_BIOMES[scene.biome];
  const W = GAME_VIEW.width;
  const H = GAME_VIEW.height;
  const parallaxX = scene.playerX - W / 2;

  paintBehindSky(ctx, art, dark, scene.elapsedMs, reducedMotion);
  paintBehindBackdrop(ctx, art, dark, parallaxX);
  paintBehindCeiling(ctx, art, dark, parallaxX);

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, B.horizonY, W, H - B.horizonY);

  const nearY = B.playerY + B.camBack - B.nearClip;
  // 棋盤格地板：跟著捲動往鏡頭靠近。同色的格子收進同一條路徑一次填
  ctx.fillStyle = mixHex(pal.bg, pal.tile, 0.45);
  ctx.beginPath();
  forEachRow(scene, B.tile, (y0, k) => {
    let col = 0;
    for (let x0 = B.floorMinX; x0 < B.floorMaxX; x0 += B.tile, col += 1) {
      if ((k + col) % 2 !== 0) continue;
      quad(ctx, x0, x0 + B.tile, y0 - B.tile, Math.min(y0, nearY));
    }
  });
  ctx.fill();

  // 跑道：路面（一深一淺交錯）＋兩側路肩條紋，條紋跟著地面往鏡頭跑，看得出在往前衝
  const laneBase = mixHex(pal.lane, pal.path, 0.5);
  const laneDark = mixHex(laneBase, pal.pathShade, B.laneStripeMix);
  ctx.fillStyle = laneBase;
  ctx.beginPath();
  quad(ctx, scene.lane.minX, scene.lane.maxX, B.farY, nearY);
  ctx.fill();
  const stripes = (fill: string, parity: number, x0: number, x1: number): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    forEachRow(scene, B.stripeLen, (y0, k) => {
      if (((k % 2) + 2) % 2 !== parity) return;
      quad(ctx, x0, x1, Math.max(B.farY, y0 - B.stripeLen), Math.min(y0, nearY));
    });
    ctx.fill();
  };
  stripes(laneDark, 0, scene.lane.minX, scene.lane.maxX);
  const R = B.rumbleWidth;
  for (const [x0, x1] of [
    [scene.lane.minX - R, scene.lane.minX],
    [scene.lane.maxX, scene.lane.maxX + R],
  ] as const) {
    stripes(mixHex(pal.border, GAME_LINE_COLOR, B.rumble.darkMix), 0, x0, x1);
    stripes(mixHex(pal.path, '#ffffff', dark ? B.rumble.lightMixDark : B.rumble.lightMix), 1, x0, x1);
  }

  // 地平線的霧：遠處慢慢淡進天空
  const [, skyBottom] = dark ? art.sky.dark : art.sky.light;
  const haze = mixHex(skyBottom, pal.bg, B.fogMix);
  const fog = ctx.createLinearGradient(0, B.horizonY, 0, B.horizonY + B.fogPx);
  fog.addColorStop(0, haze);
  fog.addColorStop(1, `${haze}00`);
  ctx.fillStyle = fog;
  ctx.fillRect(0, B.horizonY, W, B.fogPx);

  // 地面小東西：草叢、小花、石子，避開跑道
  const SC = B.scatter;
  forEachRow(scene, SC.spacing, (y, k) => {
    for (let i = 0; i < SC.perRow; i += 1) {
      const u = hash01(k * 7 + i, 61);
      const left = hash01(k * 7 + i, 62) < 0.5;
      const x = left
        ? B.floorMinX + u * (scene.lane.minX - B.rumbleWidth - SC.laneGap - B.floorMinX)
        : scene.lane.maxX + B.rumbleWidth + SC.laneGap + u * (B.floorMaxX - scene.lane.maxX - B.rumbleWidth - SC.laneGap);
      const p = projectBehind(x, y);
      if (!p || p.s < SC.minScale || p.x < -20 || p.x > W + 20) continue;
      const kind = art.scatter[Math.floor(hash01(k * 7 + i, 63) * art.scatter.length)] ?? art.scatter[0]!;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(p.s * SC.size, p.s * SC.size);
      drawBehindProp(ctx, kind, props, hash01(k * 7 + i, 64), scene.elapsedMs);
      ctx.restore();
    }
  });
}

/** 路兩邊的景物（側面）：每排左右內外各一格、有機率放，位置與大小錯開；收進遠近排序跟史萊姆一起畫 */
function collectProps(scene: BehindScene, props: BehindPropColors, items: Drawable[], ctx: CanvasRenderingContext2D): void {
  const art = GAME_BEHIND_BIOMES[scene.biome];
  const P = B.props;
  forEachRow(scene, P.spacing, (y, k) => {
    P.bands.forEach(([x0, x1], band) => {
      const id = k * P.bands.length + band;
      if (hash01(id, 71) > P.presence) return;
      const x = x0 + hash01(id, 72) * (x1 - x0);
      // 跑道比較寬時（跑酷），落在路上或路肩的就不放
      if (x > scene.lane.minX - B.rumbleWidth - B.props.laneClear && x < scene.lane.maxX + B.rumbleWidth + B.props.laneClear) return;
      const py = y + (hash01(id, 76) - 0.5) * 2 * P.jitterY;
      const p = projectBehind(x, py);
      if (!p || p.x < -160 || p.x > GAME_VIEW.width + 160) return;
      const kind = art.props[Math.floor(hash01(id, 73) * art.props.length)] ?? art.props[0]!;
      const size = P.sizeRange[0] + hash01(id, 74) * (P.sizeRange[1] - P.sizeRange[0]);
      if (p.s * size > P.maxScale) return;
      const variant = hash01(id, 75);
      items.push({
        y: py,
        draw: () => {
          groundShadow(ctx, p, 18 * size, 5 * size);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(p.s * size, p.s * size);
          drawBehindProp(ctx, kind, props, variant, scene.elapsedMs);
          ctx.restore();
        },
      });
    });
  });
}

/**
 * 畫背後視角的地面、天空、剪影，回傳路邊景物（還沒畫，跟呼叫端的東西一起依遠近排序後再畫）。
 * 射擊（renderGameCanvasBehind）、跑酷（rendererRunner.ts）共用
 */
export function paintBehindStage(
  ctx: CanvasRenderingContext2D,
  scene: BehindScene,
  dark: boolean,
  reducedMotion: boolean,
): Drawable[] {
  const spec = biomeSpec(scene.biome);
  const pal = dark ? spec.dark : spec.light;
  const propColors = behindPropColors(GAME_BEHIND_BIOMES[scene.biome], dark, pal.accent, pal.accent2);
  paintFloor(ctx, scene, dark, reducedMotion, propColors);
  const items: Drawable[] = [];
  collectProps(scene, propColors, items, ctx);
  return items;
}

/** 由遠到近畫（遠的＝引擎 y 小先畫） */
export function drawSorted(items: Drawable[]): void {
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
}

/** 恐龍 Lv.2–3 的雷射：從嘴邊沿著地面上方一直射到地平線（越遠越細），亮節往遠方流 */
function paintLaser(ctx: CanvasRenderingContext2D, x: number, nearY: number, level: 1 | 2 | 3, elapsedMs: number): void {
  const L = GAME_DINO_LASER;
  const lv = level === 3 ? 3 : 2;
  const w = L.halfWidth[lv];
  const c = L.color[lv];
  const outer = w.outer + Math.sin(elapsedMs * L.pulseRate) * L.pulseAmp;
  const band = (hw: number, fill: string): void => {
    const a = projectBehind(x - hw, nearY, L.behindElev);
    const b = projectBehind(x + hw, nearY, L.behindElev);
    const cc = projectBehind(x + hw, B.farY, L.behindElev);
    const d = projectBehind(x - hw, B.farY, L.behindElev);
    if (!a || !b || !cc || !d) return;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(cc.x, cc.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
  };
  ctx.save();
  band(outer, c.glow);
  band(w.mid, c.mid);
  band(w.core, L.core);
  // 亮節：每隔 pulseSpacing 一顆，跟著時間往遠方跑，看得出光柱在「射出去」
  const span = nearY - B.farY;
  const shift = (elapsedMs * L.pulseSpeed) % L.pulseSpacing;
  ctx.fillStyle = c.ring;
  for (let d = shift; d < span; d += L.pulseSpacing) {
    const p = projectBehind(x, nearY - d, L.behindElev);
    if (!p) continue;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, outer * L.ringScale * p.s, L.ringRy * p.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}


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
  const scene: BehindScene = {
    biome: state.stage.biome,
    scrollY: state.scrollY,
    playerX: state.player.x,
    elapsedMs: state.elapsedMs,
    lane: B.lane,
  };
  // 所有會動的東西（加上路邊景物）依遠近排序：遠的（引擎 y 小）先畫
  const items = paintBehindStage(ctx, scene, dark, reducedMotion);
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
  const squadDepthY = (y: number): number => B.playerY + (y - B.playerY) * B.followerDepthK;
  const laserOn =
    state.phase === 'playing' && state.player.suit === 'dino' && state.player.weaponLevel >= GAME_DINO_LASER.minLevel;
  const hurt = state.player.invulnMs > 0;
  const hurtRim = hurt ? Math.max(0, 1 - (GAME_PLAYER.invulnMs - state.player.invulnMs) / GAME_JUICE.hurtRimMs) : 0;
  const rollMs = state.player.rollMs || state.player.celebrationRollMs;
  squad.forEach((pos, i) => {
    const depthY = squadDepthY(pos.y);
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
        if (laserOn) {
          // 噴口光環畫在貓前面（光柱本身在所有東西後面，被史萊姆擋住看起來才像打中）
          const L = GAME_DINO_LASER;
          const lv = state.player.weaponLevel === 3 ? 3 : 2;
          const m = projectBehind(pos.x, depthY, L.behindElev);
          if (m) {
            ctx.fillStyle = L.color[lv].ring;
            ctx.beginPath();
            ctx.ellipse(m.x, m.y, L.halfWidth[lv].outer * L.ringScale * m.s, L.ringRy * m.s, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        if (isSquadLeader(i) && state.player.muzzleMs > 0) {
          const k = state.player.muzzleMs / GAME_JUICE.muzzleMs;
          drawImpactStar(ctx, p.x, p.y - 44 * p.s, (4 + k * 5) * p.s, GAME_EFFECT_COLORS.muzzle);
        }
      },
    });
  });

  if (laserOn) {
    for (const pos of squad) paintLaser(ctx, pos.x, squadDepthY(pos.y), state.player.weaponLevel, state.elapsedMs);
  }
  drawSorted(items);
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
