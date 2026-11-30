// 背後視角（ADR 0028）的場景畫法：天空、地平線剪影、洞窟頂、側面的路邊景物。
// 定標與評分錨點在 docs/plans/game-behind.md；數值與配色在 constants/gameBehind.ts（GAME_BEHIND、GAME_BEHIND_BIOMES）。
// 景物的原點是它落地的那一點，往上是負 y，單位是引擎單位（呼叫端已經移到透視位置、縮放好）。
import { GAME_LINE_COLOR as LINE, GAME_VIEW } from '../../core/constants/game';
import { GAME_BEHIND as B, GAME_BEHIND_TRUNK, type GameBehindBiomeArt } from '../../core/constants/gameBehind';
import type { GameBehindPropKind } from '../../core/types';
import { mixHex } from './renderer';

/** 整數 k（加鹽）→ 0..1 的穩定亂數：同一排、同一格每一格畫面都一樣 */
export function hash01(k: number, salt: number): number {
  let x = Math.imul(k ^ Math.imul(salt + 1, 0x9e3779b1), 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

const tone = (c: { light: string; dark: string }, dark: boolean): string => (dark ? c.dark : c.light);


// ── 天空 ─────────────────────────────────────────────

export function paintBehindSky(
  ctx: CanvasRenderingContext2D,
  art: GameBehindBiomeArt,
  dark: boolean,
  elapsedMs: number,
  reducedMotion: boolean,
): void {
  const W = GAME_VIEW.width;
  const [top, bottom] = dark ? art.sky.dark : art.sky.light;
  const g = ctx.createLinearGradient(0, 0, 0, B.horizonY);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, B.horizonY + 1);

  const S = B.sky;
  if (dark) {
    // 星星（洞窟裡是發光的小點）＋月亮
    for (let i = 0; i < S.stars; i += 1) {
      const x = hash01(i, 11) * W;
      const y = hash01(i, 12) * (B.horizonY - 34);
      const r = 0.6 + hash01(i, 13) * 1.1;
      const tw = reducedMotion ? 1 : 0.55 + 0.45 * Math.sin(elapsedMs * S.twinkleRate + i * 1.7);
      ctx.globalAlpha = tw;
      ctx.fillStyle = art.ceiling ? '#bfe9ff' : '#fff8dc';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!art.ceiling) {
      const m = S.moon;
      ctx.save();
      ctx.shadowColor = 'rgba(255, 246, 200, 0.55)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // 咬掉一口變成月牙：用天空頂端的顏色蓋上去
      ctx.fillStyle = top;
      ctx.beginPath();
      ctx.arc(m.x + m.r * m.bite, m.y - m.r * 0.25, m.r * 0.92, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if (art.ceiling) return;

  // 太陽（柔光）
  const sun = S.sun;
  const glow = ctx.createRadialGradient(sun.x, sun.y, sun.r * 0.6, sun.x, sun.y, sun.glow);
  glow.addColorStop(0, 'rgba(255, 246, 196, 0.85)');
  glow.addColorStop(1, 'rgba(255, 246, 196, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sun.x - sun.glow, sun.y - sun.glow, sun.glow * 2, sun.glow * 2);
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath();
  ctx.arc(sun.x, sun.y, sun.r, 0, Math.PI * 2);
  ctx.fill();

  // 雲：慢慢往左飄，三四顆圓疊成一朵
  const span = W + 140;
  for (let i = 0; i < S.clouds; i += 1) {
    const base = hash01(i, 21) * span;
    const drift = reducedMotion ? 0 : elapsedMs * S.cloudSpeed * (0.6 + hash01(i, 22));
    const x = ((((base - drift) % span) + span) % span) - 70;
    const y = 22 + hash01(i, 23) * (B.horizonY - 80);
    const k = 0.7 + hash01(i, 24) * 0.6;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.ellipse(x, y, 26 * k, 9 * k, 0, 0, Math.PI * 2);
    ctx.arc(x - 9 * k, y - 5 * k, 10 * k, 0, Math.PI * 2);
    ctx.arc(x + 7 * k, y - 8 * k, 13 * k, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ── 地平線剪影 ─────────────────────────────────────────

/** 剪影在畫面 x（已加視差位移 u）處的高度，0..1 */
function silhouette(shape: GameBehindBiomeArt['backdrop'], u: number, layer: 0 | 1): number {
  const salt = layer === 0 ? 31 : 37;
  switch (shape) {
    case 'hills':
      return 0.55 + 0.25 * Math.sin(u * (layer ? 0.031 : 0.019) + layer * 2) + 0.15 * Math.sin(u * 0.047 + 1 + layer);
    case 'peaks': {
      const P = layer ? 48 : 70;
      const seg = Math.floor(u / P);
      const local = u / P - seg;
      const tri = 1 - Math.abs(2 * local - 1);
      return (0.35 + 0.65 * hash01(seg, salt)) * tri;
    }
    case 'crystals': {
      const P = layer ? 26 : 34;
      const seg = Math.floor(u / P);
      const local = u / P - seg;
      const tri = 1 - Math.abs(2 * local - 1);
      return 0.2 + (0.25 + 0.75 * hash01(seg, salt)) * tri ** 2.2 * 0.8;
    }
    case 'treeline': {
      const P = layer ? 22 : 30;
      const seg = Math.floor(u / P);
      const local = 2 * (u / P - seg) - 1;
      const crown = layer ? 1 - Math.abs(local) : Math.sqrt(Math.max(0, 1 - local * local));
      return 0.35 + (0.4 + 0.25 * hash01(seg, salt)) * crown;
    }
    case 'mesa': {
      const P = layer ? 70 : 110;
      const seg = Math.floor(u / P);
      const local = u / P - seg;
      const here = 0.3 + 0.7 * hash01(seg, salt);
      const next = 0.3 + 0.7 * hash01(seg + 1, salt);
      // 平頂、邊緣斜下：最後 18% 的寬度過渡到下一塊
      const t = Math.max(0, (local - 0.82) / 0.18);
      return here + (next - here) * t;
    }
  }
}

/** 遠近兩層剪影；parallaxX 是領隊離畫面中線多遠（引擎單位） */
export function paintBehindBackdrop(
  ctx: CanvasRenderingContext2D,
  art: GameBehindBiomeArt,
  dark: boolean,
  parallaxX: number,
): void {
  const W = GAME_VIEW.width;
  const D = B.backdrop;
  const layers = [
    { h: D.farPx, k: D.farParallax, color: tone(art.far, dark), layer: 0 as const },
    { h: D.nearPx, k: D.nearParallax, color: tone(art.near, dark), layer: 1 as const },
  ];
  for (const L of layers) {
    const shift = parallaxX * L.k;
    ctx.beginPath();
    ctx.moveTo(-8, B.horizonY + 2);
    for (let x = -8; x <= W + 8; x += D.step) {
      ctx.lineTo(x, B.horizonY - silhouette(art.backdrop, x + shift + 1000, L.layer) * L.h);
    }
    ctx.lineTo(W + 8, B.horizonY + 2);
    ctx.closePath();
    ctx.fillStyle = L.color;
    ctx.fill();
    // 稜線的邊光（白天是陽光、晚上是月光）：剪影才不會融進地面或天空
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = mixHex(L.color, '#ffffff', D.rimMix);
    ctx.lineWidth = D.rimPx * 2;
    ctx.beginPath();
    for (let x = -8; x <= W + 8; x += D.step) {
      const y = B.horizonY - silhouette(art.backdrop, x + shift + 1000, L.layer) * L.h;
      if (x === -8) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    // 雪山：只有夠高的山頂積雪
    if (art.snow) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = tone(art.snow, dark);
      ctx.fillRect(0, 0, W, B.horizonY - L.h * 0.62);
      ctx.restore();
    }
    // 遺跡：近的那層插幾根斷掉的石柱剪影
    if (art.backdrop === 'mesa' && L.layer === 1) {
      ctx.fillStyle = L.color;
      for (let i = 0; i < 9; i += 1) {
        if (hash01(i, 41) < 0.45) continue;
        const x = ((i * 47 + 20 - shift) % (W + 40) + W + 40) % (W + 40) - 20;
        const h = L.h * (0.9 + hash01(i, 42) * 0.9);
        ctx.fillRect(x - 3, B.horizonY - h, 6, h);
        ctx.fillRect(x - 5, B.horizonY - h - 3, 10, 3);
      }
    }
  }
}

/** 洞窟頂：上方的岩層與往下垂的鐘乳石 */
export function paintBehindCeiling(ctx: CanvasRenderingContext2D, art: GameBehindBiomeArt, dark: boolean, parallaxX: number): void {
  if (!art.ceiling) return;
  const W = GAME_VIEW.width;
  const C = B.ceiling;
  const shift = parallaxX * B.backdrop.nearParallax;
  ctx.fillStyle = tone(art.ceiling, dark);
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  for (let x = -8; x <= W + 8; x += 2) {
    const u = x + shift + 1000;
    const seg = Math.floor(u / C.period);
    const local = u / C.period - seg;
    const tri = Math.max(0, 1 - Math.abs(2 * local - 1) * 1.6);
    ctx.lineTo(x, C.basePx + (0.25 + 0.75 * hash01(seg, 51)) * tri ** 1.6 * C.dripPx);
  }
  ctx.lineTo(W + 8, 0);
  ctx.closePath();
  ctx.fill();
}

// ── 路邊景物（側面） ─────────────────────────────────────

export interface BehindPropColors {
  foliage: string;
  foliageHi: string;
  trunk: string;
  stone: string;
  stoneHi: string;
  snow: string | null;
  accent: string;
  accent2: string;
}

export function behindPropColors(art: GameBehindBiomeArt, dark: boolean, accent: string, accent2: string): BehindPropColors {
  return {
    foliage: tone(art.foliage, dark),
    foliageHi: tone(art.foliageHi, dark),
    trunk: tone(GAME_BEHIND_TRUNK, dark),
    stone: tone(art.stone, dark),
    stoneHi: tone(art.stoneHi, dark),
    snow: art.snow ? tone(art.snow, dark) : null,
    accent,
    accent2,
  };
}

/** 貼紙描邊：先用粗線描整組形狀的外框，再填色，裡面就不會有線 */
function sticker(ctx: CanvasRenderingContext2D, paths: Path2D[], fill: string, line = 2.4): void {
  ctx.strokeStyle = LINE;
  ctx.lineWidth = line * 2;
  for (const p of paths) ctx.stroke(p);
  ctx.fillStyle = fill;
  for (const p of paths) ctx.fill(p);
}

function circle(x: number, y: number, r: number): Path2D {
  const p = new Path2D();
  p.arc(x, y, r, 0, Math.PI * 2);
  return p;
}

function poly(points: readonly (readonly [number, number])[]): Path2D {
  const p = new Path2D();
  points.forEach(([x, y], i) => (i === 0 ? p.moveTo(x, y) : p.lineTo(x, y)));
  p.closePath();
  return p;
}

function roundRect(x: number, y: number, w: number, h: number, r: number): Path2D {
  const p = new Path2D();
  p.roundRect(x, y, w, h, r);
  return p;
}

/** 畫一個側面景物；variant 是 0..1 的穩定亂數（決定小變化），elapsedMs 給火焰閃動 */
export function drawBehindProp(
  ctx: CanvasRenderingContext2D,
  kind: GameBehindPropKind,
  c: BehindPropColors,
  variant: number,
  elapsedMs: number,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (kind) {
    case 'tree': {
      sticker(ctx, [roundRect(-4.5, -30, 9, 30, 3)], c.trunk);
      const top = -44 - variant * 8;
      sticker(ctx, [circle(0, top, 19), circle(-13, top + 11, 13), circle(13, top + 11, 13)], c.foliage);
      ctx.fillStyle = c.foliageHi;
      ctx.beginPath();
      ctx.arc(-6, top - 6, 7, 0, Math.PI * 2);
      ctx.arc(6, top + 6, 4, 0, Math.PI * 2);
      ctx.fill();
      if (variant > 0.6) {
        // 結果子
        ctx.fillStyle = c.accent;
        for (const [x, y] of [[-9, top + 4], [8, top - 3], [2, top + 12]] as const) {
          ctx.beginPath();
          ctx.arc(x, y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'pine': {
      sticker(ctx, [roundRect(-4, -16, 8, 16, 2)], c.trunk);
      const h = 1 + variant * 0.25;
      const tiers = [
        [[-22, -14], [22, -14], [0, -46 * h]],
        [[-18, -30 * h], [18, -30 * h], [0, -60 * h]],
        [[-13, -46 * h], [13, -46 * h], [0, -74 * h]],
      ] as const;
      sticker(ctx, tiers.map((t) => poly(t)), c.foliage);
      ctx.fillStyle = c.foliageHi;
      for (const t of tiers) {
        ctx.beginPath();
        ctx.moveTo(t[2][0], t[2][1] + 4);
        ctx.lineTo(t[0][0] * 0.45, t[0][1] - 2);
        ctx.lineTo(t[2][0] - 1, t[0][1] - 2);
        ctx.closePath();
        ctx.fill();
      }
      if (c.snow) {
        ctx.fillStyle = c.snow;
        for (const t of tiers) {
          const [tx, ty] = t[2];
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx + 7, ty + 11);
          ctx.quadraticCurveTo(tx, ty + 8, tx - 7, ty + 11);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }
    case 'bush': {
      sticker(ctx, [circle(-10, -9, 10), circle(0, -14, 12), circle(11, -9, 9)], c.foliage);
      ctx.fillStyle = c.foliageHi;
      ctx.beginPath();
      ctx.arc(-3, -19, 5, 0, Math.PI * 2);
      ctx.fill();
      if (variant > 0.5) {
        ctx.fillStyle = c.accent;
        ctx.beginPath();
        ctx.arc(-9, -12, 2.4, 0, Math.PI * 2);
        ctx.arc(6, -15, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'stump': {
      sticker(ctx, [roundRect(-10, -15, 20, 15, 3)], c.trunk);
      ctx.fillStyle = c.stoneHi;
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -15, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'flower': {
      ctx.strokeStyle = c.foliage;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(2, -6, 0, -12);
      ctx.stroke();
      const petal = variant > 0.5 ? c.accent : c.accent2;
      const ring = [0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return circle(Math.cos(a) * 4, -14 + Math.sin(a) * 4, 3.2);
      });
      sticker(ctx, ring, petal, 1.6);
      ctx.fillStyle = variant > 0.5 ? c.accent2 : '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -14, 2.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'tuft': {
      const blades = [-7, -3.5, 0, 3.5, 7].map((x, i) =>
        poly([
          [x - 2.4, 0],
          [x + 2.4, 0],
          [x + (i - 2) * 2.2, -9 - ((i * 5 + variant * 7) % 6)],
        ]),
      );
      sticker(ctx, blades, c.foliage, 1.4);
      break;
    }
    case 'mushroom': {
      sticker(ctx, [roundRect(-4.5, -15, 9, 15, 3)], c.stoneHi);
      const cap = new Path2D();
      cap.ellipse(0, -15, 14, 11, 0, Math.PI, 0);
      cap.closePath();
      sticker(ctx, [cap], variant > 0.5 ? c.accent : c.accent2);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-6, -20, 2.6, 0, Math.PI * 2);
      ctx.arc(4, -23, 2, 0, Math.PI * 2);
      ctx.arc(8, -17, 1.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'crystal': {
      const main = variant > 0.5 ? c.accent2 : c.accent;
      const shards = [
        poly([[-14, 0], [-9, -20], [-5, -24], [-3, 0]]),
        poly([[10, 0], [9, -18], [13, -22], [17, 0]]),
        poly([[-6, 0], [-6, -34], [0, -42], [6, -34], [6, 0]]),
      ];
      sticker(ctx, shards, main);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.beginPath();
      ctx.moveTo(-3, -4);
      ctx.lineTo(-3, -33);
      ctx.lineTo(0, -37);
      ctx.lineTo(0, -4);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'stalagmite': {
      const h = 38 + variant * 16;
      sticker(ctx, [poly([[-12, 0], [-5, -h * 0.7], [-1, -h], [3, -h * 0.75], [12, 0]])], c.stone);
      ctx.fillStyle = c.stoneHi;
      ctx.beginPath();
      ctx.moveTo(-6, -2);
      ctx.lineTo(-3, -h * 0.66);
      ctx.lineTo(-1, -h * 0.9);
      ctx.lineTo(-1, -2);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'pillar':
    case 'brokenPillar': {
      const broken = kind === 'brokenPillar';
      const h = broken ? 30 + variant * 14 : 64 + variant * 10;
      sticker(ctx, [roundRect(-14, -8, 28, 8, 2)], c.stone);
      const shaft = broken
        ? poly([[-9, -8], [-9, -h], [-3, -h - 6], [2, -h + 2], [9, -h - 3], [9, -8]])
        : roundRect(-9, -h, 18, h - 8, 1);
      sticker(ctx, [shaft], c.stone);
      ctx.strokeStyle = c.stoneHi;
      ctx.lineWidth = 2;
      for (const x of [-4, 1, 6]) {
        ctx.beginPath();
        ctx.moveTo(x, -11);
        ctx.lineTo(x, -h + 4);
        ctx.stroke();
      }
      if (!broken) sticker(ctx, [roundRect(-14, -h - 8, 28, 8, 2)], c.stoneHi);
      break;
    }
    case 'brazier': {
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(0, -16);
      ctx.lineTo(8, 0);
      ctx.stroke();
      const bowl = new Path2D();
      bowl.ellipse(0, -18, 13, 9, 0, 0, Math.PI);
      bowl.closePath();
      sticker(ctx, [bowl], c.stone);
      const flick = Math.sin(elapsedMs * 0.012 + variant * 9) * 2;
      sticker(ctx, [poly([[-9, -18], [-4, -30 - flick], [0, -26], [3, -38 + flick], [9, -18]])], c.accent2, 1.8);
      ctx.fillStyle = '#fff4c2';
      ctx.beginPath();
      ctx.ellipse(0, -23, 3.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'rock': {
      const r = new Path2D();
      r.ellipse(0, -7, 12, 8, 0, Math.PI, 0);
      r.lineTo(12, 0);
      r.lineTo(-12, 0);
      r.closePath();
      sticker(ctx, [r], c.stone);
      ctx.fillStyle = c.snow ?? c.stoneHi;
      ctx.beginPath();
      ctx.ellipse(-3, -11, 6, 3, -0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}
