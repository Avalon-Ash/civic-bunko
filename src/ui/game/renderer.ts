// Canvas 2D 合成渲染器：預烤無縫 RPG 地貌長條圖（含小橋流水、雪人冰湖、礦軌晶窟、苔木陽光、遺跡符文）、快取常用貼圖並搭配動態環境光塵。
import {
  GAME_BIOMES,
  GAME_EFFECT_COLORS,
  GAME_JUICE,
  GAME_LINE_COLOR,
  GAME_PACING,
  GAME_PLAYER,
  GAME_SCENERY_ART,
  GAME_VIEW,
} from '../../core/constants/game';
import type { GameBiomeId } from '../../core/types';
import { getSquadPositions, type GameEnemy, type GamePickup, type GameState } from '../../game/engine';
import { drawTopDownCat } from './catSprite';
import { blitSurface, type CanvasSurface, type GameAssetCache } from './spriteCache';
import {
  drawBiomeLandmark,
  drawBiomeSceneryProp,
  drawCoinParticle,
  drawDinoLaserBeam,
  drawMonster,
  drawMonsterNameplate,
  drawPickupLabel,
  drawPickupSprite,
  drawProjectile,
  drawRoundedRect,
  drawTrailAccent,
  type SceneryKind,
} from './sprites';

/** 兩個 #rrggbb 依比例混色（k=0 回 a、k=1 回 b） */
function mixHex(a: string, b: string, k: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - k) + ((pb >> shift) & 255) * k);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

function biomeSpec(id: GameBiomeId) {
  return GAME_BIOMES.find((b) => b.id === id) ?? GAME_BIOMES[0]!;
}

function propKindsForBiome(biomeId: GameBiomeId): readonly [SceneryKind, SceneryKind, SceneryKind] {
  switch (biomeId) {
    case 'meadow':
      return ['tree', 'stump', 'flower'];
    case 'snow':
      return ['tree', 'crystal', 'flower'];
    case 'cavern':
      return ['crystal', 'brazier', 'flower'];
    case 'forest':
      return ['tree', 'mushroom', 'stump'];
    case 'ruins':
      return ['pillar', 'brazier', 'tuft'];
  }
}

/** 繪製球面立體漸層的左右邊界樹叢／雪丘／岩壁（對 560px 高度完全無縫）。 */
function drawSphericalBorders(
  ctx: CanvasRenderingContext2D,
  biomeId: GameBiomeId,
  dark: boolean,
): void {
  const spec = biomeSpec(biomeId);
  const pal = dark ? spec.dark : spec.light;
  const W = GAME_VIEW.width;
  const H = GAME_VIEW.height;
  // 560 / 16 = 35px，偶數 16 格確保奇偶大小完全首尾相接
  const count = 16;
  const step = H / count;

  ctx.save();
  // 左右投射到草地的柔和陰影
  const leftGrad = ctx.createLinearGradient(0, 0, 32, 0);
  leftGrad.addColorStop(0, 'rgba(32, 42, 24, 0.22)');
  leftGrad.addColorStop(1, 'rgba(32, 42, 24, 0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, 32, H);

  const rightGrad = ctx.createLinearGradient(W - 32, 0, W, 0);
  rightGrad.addColorStop(0, 'rgba(32, 42, 24, 0)');
  rightGrad.addColorStop(1, 'rgba(32, 42, 24, 0.22)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(W - 32, 0, 32, H);

  const drawPuff = (cx: number, cy: number, r: number) => {
    const grad = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.28, r * 0.15, cx, cy, r);
    grad.addColorStop(0, pal.borderHi);
    grad.addColorStop(1, pal.border);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };

  for (let i = -1; i <= count; i += 1) {
    const cy = i * step;
    const alt = (i & 1) === 0;
    const r = alt ? 20 : 17;
    drawPuff(4, cy, r);
    drawPuff(W - 4, cy + step * 0.5, r);
  }
  ctx.restore();
}

/** 預烤單一地貌的 360×560 無縫循環長條地圖（只在地貌／日夜切換時執行一次）。 */
function paintBiomeStrip(ctx: CanvasRenderingContext2D, biomeId: GameBiomeId, dark: boolean): void {
  const spec = biomeSpec(biomeId);
  const pal = dark ? spec.dark : spec.light;
  const W = GAME_VIEW.width;
  const H = GAME_VIEW.height;

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);

  // 40×40 棋盤格：360/40=9 欄、560/40=14 列（偶數列首尾完全無縫）
  const tileSize = 40;
  ctx.fillStyle = mixHex(pal.bg, pal.tile, GAME_SCENERY_ART.tileMix);
  for (let row = 0; row < H / tileSize; row += 1) {
    for (let col = 0; col < W / tileSize; col += 1) {
      if ((row + col) % 2 === 0) {
        ctx.fillRect(col * tileSize, row * tileSize, tileSize, tileSize);
      }
    }
  }

  // 2π 完整週期蜿蜒冒險小徑（確保 y=0 與 y=560 切齊無縫）
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const traceRoad = () => {
    ctx.beginPath();
    for (let y = -16; y <= H + 16; y += 16) {
      const t = (y / H) * Math.PI * 2;
      const rx = W * 0.5 + Math.sin(t) * 28;
      if (y === -16) ctx.moveTo(rx, y);
      else ctx.lineTo(rx, y);
    }
  };

  traceRoad();
  ctx.strokeStyle = 'rgba(74, 50, 34, 0.08)';
  ctx.lineWidth = 104;
  ctx.stroke();

  traceRoad();
  ctx.strokeStyle = mixHex(pal.bg, pal.lane, GAME_SCENERY_ART.laneMix);
  ctx.lineWidth = 92;
  ctx.stroke();
  ctx.restore();

  // 各關卡中段特色地標（小橋流水、雪人冰池、礦車鐵軌、苔木陽光、遺跡符文廣場）
  drawBiomeLandmark(ctx, biomeId, W, H * 0.5, dark);

  // 4 塊立體踏石板均勻分佈於 560px 內（避開中段地標區）
  const stoneYs = [52, 148, 376, 468] as const;
  for (let i = 0; i < stoneYs.length; i += 1) {
    const py = stoneYs[i]!;
    const t = (py / H) * Math.PI * 2;
    const waveX = W * 0.5 + Math.sin(t) * 28 + (i % 2 === 0 ? -18 : 20);
    const sw = i % 2 === 0 ? 64 : 52;
    const sh = 38;

    ctx.save();
    ctx.globalAlpha = GAME_SCENERY_ART.stoneAlpha;
    ctx.fillStyle = pal.pathShade;
    drawRoundedRect(ctx, waveX - sw / 2, py + 3, sw, sh, 12);
    ctx.fill();
    ctx.fillStyle = pal.path;
    drawRoundedRect(ctx, waveX - sw / 2, py, sw, sh, 12);
    ctx.fill();
    ctx.restore();
  }

  // 邊緣手繪景物（樹、木樁、晶簇、石柱）與草地碎花／三葉草／小蘑菇（首尾邊緣自動雙重繪製保無縫）
  const [majorKind, secondaryKind, accentKind] = propKindsForBiome(biomeId);
  const propCount = 5;
  const propStep = H / propCount;
  const drawWrapped = (y: number, fn: (wy: number) => void) => {
    fn(y);
    if (y < 48) fn(y + H);
    if (y > H - 48) fn(y - H);
  };

  for (let i = 0; i < propCount; i += 1) {
    const baseY = i * propStep + 34;
    const leftX = 30 + (i % 2) * 8;
    const rightX = W - 30 - ((i + 1) % 2) * 8;

    drawWrapped(baseY, (wy) => {
      drawBiomeSceneryProp(
        ctx,
        biomeId,
        i % 2 === 0 ? majorKind : secondaryKind,
        leftX,
        wy,
        pal.accent,
        pal.accent2,
      );
      drawBiomeSceneryProp(
        ctx,
        biomeId,
        i % 2 === 0 ? secondaryKind : majorKind,
        rightX,
        wy + 46,
        pal.accent,
        pal.accent2,
      );

      // 中外草坪花草與幸運草點綴
      drawBiomeSceneryProp(ctx, biomeId, 'flower', 68 + (i % 3) * 14, wy + 22, pal.accent2, '#ffffff');
      drawBiomeSceneryProp(ctx, biomeId, 'tuft', W - 70 - (i % 3) * 12, wy + 18, pal.accent, pal.accent2);
      drawTrailAccent(ctx, biomeId, 82 + (i % 2) * 18, wy + 70, pal.accent);
      if (i !== 2) {
        drawBiomeSceneryProp(ctx, biomeId, accentKind, W - 64 - (i % 2) * 14, wy + 76, pal.accent, pal.accent2);
      }
    });
  }

  drawSphericalBorders(ctx, biomeId, dark);
}

/** 輕量動態環境微粒（花瓣、雪花、螢火蟲、水晶微光、金塵），純數學座標無陣列配置。 */
function drawAmbientMotes(ctx: CanvasRenderingContext2D, biomeId: GameBiomeId, elapsedMs: number): void {
  const W = GAME_VIEW.width;
  const H = GAME_VIEW.height;
  const t = elapsedMs * 0.001;
  ctx.save();
  for (let i = 0; i < 10; i += 1) {
    const seed = i * 1.37;
    const x = ((i * 39 + Math.sin(t * 1.1 + seed) * 26) % (W - 40)) + 20;
    const y = ((i * 61 + t * (biomeId === 'snow' ? 38 : 22)) % (H - 20)) + 10;
    const pulse = 0.35 + 0.35 * Math.sin(t * 3 + seed);
    ctx.globalAlpha = pulse;

    if (biomeId === 'snow') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (biomeId === 'forest' || biomeId === 'cavern') {
      ctx.fillStyle = biomeId === 'forest' ? '#fff394' : '#b8f3ff';
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = biomeId === 'meadow' ? '#ffeaf0' : '#ffe89e';
      ctx.beginPath();
      ctx.ellipse(x, y, 2.8, 1.6, t + seed, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCachedPickup(
  ctx: CanvasRenderingContext2D,
  cache: GameAssetCache | undefined,
  p: GamePickup,
  elapsedMs: number,
  dpr: number,
): void {
  if (!cache) {
    drawPickupSprite(ctx, p, elapsedMs);
    return;
  }
  const bob = Math.sin(elapsedMs * 0.008 + p.id) * 3;
  const key = p.kind === 'suit' && p.suit ? `pickup-suit-${p.suit}` : 'pickup-scroll';
  const stamp = cache.getSprite(key, 64, 64, dpr, (sctx) => {
    drawPickupSprite(sctx, { ...p, x: 32, y: 32 }, 0, false);
  });
  if (stamp) {
    // 背後補一個脈動光環增加生動感（離屏貼圖已關閉重複靜態光暈）
    ctx.save();
    ctx.fillStyle = p.kind === 'scroll' ? 'rgba(255, 227, 130, 0.4)' : 'rgba(255, 240, 150, 0.34)';
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, 24 + Math.sin(elapsedMs * 0.012) * 3, 0, Math.PI * 2);
    ctx.fill();
    blitSurface(ctx, stamp, p.x - 32, p.y + bob - 32, 64, 64);
    ctx.restore();
  } else {
    drawPickupSprite(ctx, p, elapsedMs);
  }
}

function drawCachedMonsterNameplate(
  ctx: CanvasRenderingContext2D,
  cache: GameAssetCache | undefined,
  enemy: GameEnemy,
  dpr: number,
): void {
  if (enemy.kind === 'minion') return;
  const labelText = enemy.kind === 'boss' ? `👑 ${enemy.label}` : `⭐ ${enemy.label}`;
  const centerX = Math.max(76, Math.min(GAME_VIEW.width - 76, enemy.x));
  const offsetY = enemy.kind === 'boss' ? -enemy.radius * 1.56 - 11 : -enemy.radius * 1.18 - 13;
  if (!cache) {
    drawMonsterNameplate(ctx, labelText, centerX, enemy.y + offsetY);
    return;
  }
  const stamp = cache.getSprite(`plate:${enemy.kind}:${enemy.label}`, 280, 32, dpr, (sctx) => {
    drawMonsterNameplate(sctx, labelText, 140, 16);
  });
  if (stamp) {
    blitSurface(ctx, stamp, centerX - 140, enemy.y + offsetY - 16, 280, 32);
  } else {
    drawMonsterNameplate(ctx, labelText, centerX, enemy.y + offsetY);
  }
}

function drawCachedCoin(
  ctx: CanvasRenderingContext2D,
  cache: GameAssetCache | undefined,
  x: number,
  y: number,
  size: number,
  dpr: number,
): void {
  if (!cache) {
    drawCoinParticle(ctx, x, y, size);
    return;
  }
  const stamp = cache.getSprite('particle-coin-8.5', 26, 26, dpr, (sctx) => {
    drawCoinParticle(sctx, 13, 13, 8.5);
  });
  if (stamp) {
    const drawSize = Math.max(16, size * 2.4);
    blitSurface(ctx, stamp, x - drawSize / 2, y - drawSize / 2, drawSize, drawSize);
  } else {
    drawCoinParticle(ctx, x, y, size);
  }
}

/** 將完整遊戲畫格繪製到邏輯座標 (360×560) 的 Canvas 上（優先從離屏快取 blit 地貌與貼圖）。 */
export function renderGameCanvas(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  baseFurs: readonly (string | undefined)[],
  dark: boolean,
  reducedMotion: boolean,
  cache?: GameAssetCache,
  dpr = 1,
): void {
  ctx.save();
  if (!reducedMotion && state.shakeMs > 0 && state.shakeMag > 0) {
    const dx = Math.sin(state.elapsedMs * 0.14) * state.shakeMag;
    const dy = Math.cos(state.elapsedMs * 0.19) * state.shakeMag;
    ctx.translate(dx, dy);
  }

  const W = GAME_VIEW.width;
  const H = GAME_VIEW.height;
  const scrollMod = ((state.scrollY % H) + H) % H;

  const strip: CanvasSurface | null = cache
    ? cache.getBiomeStrip(state.stage.biome, dark, dpr, (bctx) => {
        paintBiomeStrip(bctx, state.stage.biome, dark);
      })
    : null;

  if (strip) {
    blitSurface(ctx, strip, 0, scrollMod, W, H);
    if (scrollMod > 0) {
      blitSurface(ctx, strip, 0, scrollMod - H, W, H);
    }
  } else {
    ctx.save();
    ctx.translate(0, scrollMod);
    paintBiomeStrip(ctx, state.stage.biome, dark);
    if (scrollMod > 0) {
      ctx.translate(0, -H);
      paintBiomeStrip(ctx, state.stage.biome, dark);
    }
    ctx.restore();
  }

  if (!reducedMotion) {
    drawAmbientMotes(ctx, state.stage.biome, state.elapsedMs);
  }

  // 恐龍 Lv.2+ 全高貫穿雷射光柱
  const squad = getSquadPositions(state);
  if (state.phase === 'playing' && state.player.suit === 'dino' && state.player.weaponLevel >= 2) {
    for (const pos of squad) {
      drawDinoLaserBeam(ctx, pos.x, pos.y, state.player.weaponLevel, state.elapsedMs);
    }
  }

  for (const b of state.bullets) {
    drawProjectile(ctx, b);
  }

  for (const s of state.enemyShots) {
    if (dark) {
      ctx.strokeStyle = GAME_EFFECT_COLORS.enemyShotDarkRim;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = GAME_EFFECT_COLORS.enemyShotFill;
    ctx.strokeStyle = GAME_LINE_COLOR;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = GAME_EFFECT_COLORS.enemyShotShine;
    ctx.beginPath();
    ctx.arc(s.x - s.radius * 0.3, s.y - s.radius * 0.3, s.radius * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const e of state.enemies) {
    const entryAlpha = Math.max(0, Math.min(1, (e.y - 72) / 36));
    if (entryAlpha <= 0.02) continue;
    ctx.save();
    ctx.globalAlpha = entryAlpha;
    // 被打中：橫向撐開、縱向壓扁，跟著閃白一起縮回（以腳底為軸）
    if (!reducedMotion && e.flashMs > 0) {
      const k = (e.flashMs / GAME_PACING.flashMs) * GAME_JUICE.hitSquash;
      const footY = e.y + e.radius * 0.8;
      ctx.translate(e.x, footY);
      ctx.scale(1 + k, 1 - k);
      ctx.translate(-e.x, -footY);
    }
    drawMonster(ctx, e, state.elapsedMs, reducedMotion, true);
    drawCachedMonsterNameplate(ctx, cache, e, dpr);
    ctx.restore();
  }

  for (const pt of state.particles) {
    const alpha = Math.max(0, Math.min(1, pt.lifeMs / pt.maxLifeMs));
    ctx.save();
    ctx.globalAlpha = alpha;
    if (pt.text) {
      ctx.font = '700 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = GAME_LINE_COLOR;
      ctx.strokeText(pt.text, pt.x, pt.y);
      ctx.fillStyle = '#ffe985';
      ctx.fillText(pt.text, pt.x, pt.y);
    } else if (pt.kind === 'coin') {
      drawCachedCoin(ctx, cache, pt.x, pt.y, pt.size, dpr);
    } else if (pt.kind === 'star') {
      // 命中點的四角星：一出現最大，很快縮掉
      const k = pt.lifeMs / pt.maxLifeMs;
      drawImpactStar(ctx, pt.x, pt.y, pt.size * (0.5 + k * 0.7), pt.color);
    } else if (pt.kind === 'drop') {
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = GAME_LINE_COLOR;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, pt.size * 0.8, pt.size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (pt.kind === 'ring') {
      const progress = 1 - pt.lifeMs / pt.maxLifeMs;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.7 + progress * 1.4), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = GAME_LINE_COLOR;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 套裝膠囊與知識卷軸畫在粒子上層
  for (const p of state.pickups) {
    drawCachedPickup(ctx, cache, p, state.elapsedMs, dpr);
  }

  // 1..5 隻頂視動作小貓小隊
  const isHurt = state.player.invulnMs > 0;
  // 受傷剛開始那一下的護邊（無敵剛給滿時最亮）
  const hurtElapsed = GAME_PLAYER.invulnMs - state.player.invulnMs;
  const hurtRim = isHurt ? Math.max(0, 1 - hurtElapsed / GAME_JUICE.hurtRimMs) : 0;
  for (let i = squad.length - 1; i >= 0; i -= 1) {
    const pos = squad[i];
    if (!pos) continue;
    drawTopDownCat(ctx, {
      x: pos.x,
      y: pos.y,
      scale: i === 0 ? GAME_PLAYER.leadScale : GAME_PLAYER.optionScale,
      furId: baseFurs[i],
      suit: state.player.suit,
      elapsedMs: state.elapsedMs,
      index: i,
      dark,
      reducedMotion,
      hurt: isHurt && i === 0,
      hurtRim: i === 0 ? hurtRim : 0,
    });
  }

  // 開火的小閃光（貓頭上方、子彈出口）
  if (state.player.muzzleMs > 0 && state.phase === 'playing') {
    const k = state.player.muzzleMs / GAME_JUICE.muzzleMs;
    for (const pos of squad) {
      drawImpactStar(ctx, pos.x, pos.y - 24, 4 + k * 5, GAME_EFFECT_COLORS.muzzle);
    }
  }

  // 套裝名稱標籤畫在小貓上層
  for (const p of state.pickups) {
    drawPickupLabel(ctx, p, state.elapsedMs);
  }

  // 對戰時若無任何敵人，仍確保主角不會被蓋；此處完成單幀渲染
  ctx.restore();

  // 全畫面閃光不跟著震（畫在震動的座標外）；減少動態時只留一半亮度
  const flash = state.screenFlash;
  if (flash && flash.ms > 0) {
    ctx.save();
    ctx.globalAlpha = (flash.ms / flash.maxMs) * flash.alpha * (reducedMotion ? 0.5 : 1);
    if (flash.vignette) {
      const cx = GAME_VIEW.width / 2;
      const cy = GAME_VIEW.height / 2;
      const g = ctx.createRadialGradient(cx, cy, GAME_VIEW.width * 0.32, cx, cy, GAME_VIEW.height * 0.62);
      g.addColorStop(0, `${flash.color}00`); // 同色透明，漸層中段才不會發灰
      g.addColorStop(1, flash.color);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = flash.color;
    }
    ctx.fillRect(0, 0, GAME_VIEW.width, GAME_VIEW.height);
    ctx.restore();
  }
}

/** 四角星火花（命中點、開火口） */
function drawImpactStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  const inner = r * 0.32;
  ctx.fillStyle = color;
  ctx.strokeStyle = GAME_LINE_COLOR;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (Math.PI / 4) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : inner;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
