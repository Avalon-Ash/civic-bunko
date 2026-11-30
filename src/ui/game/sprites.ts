// 手繪繪本風 Canvas 2D 精靈圖庫：頂視小貓（無套裝＋7 套娃娃裝）、RPG 地形物件、史萊姆與漿果怪、套裝武器、膠囊與金幣。
import { GAME_LINE_COLOR, GAME_MONSTER_ART, GAME_SUIT_MAP } from '../../core/constants/game';
import type { GameBiomeId, GameSuitId } from '../../core/types';
import type { GameBullet, GameEnemy, GamePickup } from '../../game/engine';

const LINE = GAME_LINE_COLOR;
const MON = GAME_MONSTER_ART;

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawSuitEmblem(ctx: CanvasRenderingContext2D, suit: GameSuitId): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (suit) {
    case 'dino': {
      ctx.fillStyle = '#ffe566';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.quadraticCurveTo(7, -1, 5, 6);
      ctx.quadraticCurveTo(0, 9, -5, 6);
      ctx.quadraticCurveTo(-7, -1, 0, -8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff6038';
      ctx.beginPath();
      ctx.arc(0, 2, 2.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cow': {
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2;
      ctx.fillStyle = '#d9e3ec';
      ctx.beginPath();
      ctx.moveTo(-2, -7);
      ctx.lineTo(-2, 7);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-2, -6);
      ctx.quadraticCurveTo(8, -6, 6, 1);
      ctx.lineTo(-2, -1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'tiger': {
      ctx.strokeStyle = '#fff5b8';
      ctx.lineWidth = 2.4;
      for (const ox of [-4.5, 0, 4.5]) {
        ctx.beginPath();
        ctx.moveTo(ox - 1, -6);
        ctx.lineTo(ox + 1, 6);
        ctx.stroke();
      }
      break;
    }
    case 'frog': {
      ctx.fillStyle = '#c9f8dc';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-2, -1, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(4.5, 4, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'penguin': {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      for (let a = 0; a < 3; a += 1) {
        const ang = (a / 3) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * -6.5, Math.sin(ang) * -6.5);
        ctx.lineTo(Math.cos(ang) * 6.5, Math.sin(ang) * 6.5);
        ctx.stroke();
      }
      break;
    }
    case 'bunny': {
      ctx.fillStyle = '#ff8a3d';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.lineTo(-4.5, -4);
      ctx.lineTo(4.5, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#6ad47d';
      ctx.fillRect(-3, -7, 6, 3);
      break;
    }
    case 'pajama': {
      ctx.fillStyle = '#ffe985';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(1, 0, 6.2, 0.4, Math.PI * 1.7);
      ctx.quadraticCurveTo(-2, 0, 1, 0);
      ctx.fill();
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}


export type SceneryKind = 'tree' | 'stump' | 'flower' | 'tuft' | 'mushroom' | 'crystal' | 'pillar' | 'brazier';

/** 手繪 RPG 地貌裝飾物件（附地面投影與貼紙描邊）。 */
export function drawBiomeSceneryProp(
  ctx: CanvasRenderingContext2D,
  biomeId: GameBiomeId,
  kind: SceneryKind,
  x: number,
  y: number,
  accent: string,
  accent2: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (kind) {
    case 'tree': {
      // 地面陰影
      ctx.fillStyle = 'rgba(34, 48, 28, 0.2)';
      ctx.beginPath();
      ctx.ellipse(2, 10, 17, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      if (biomeId === 'snow') {
        // 積雪松樹
        for (const [ty, r, col] of [
          [2, 15, '#4c8cb8'],
          [-5, 12, '#69aede'],
          [-11, 8, '#eef9ff'],
        ] as const) {
          ctx.fillStyle = col;
          ctx.strokeStyle = LINE;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, ty, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // 樹幹底端＋圓潤頂視綠樹冠＋樹杈小枝
        ctx.fillStyle = '#8f5936';
        ctx.strokeStyle = LINE;
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, -3.5, 8, 7, 9, 2.5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = biomeId === 'forest' ? '#3d9960' : '#58b868';
        ctx.strokeStyle = LINE;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = biomeId === 'forest' ? '#58bd7c' : '#7ae07c';
        ctx.beginPath();
        ctx.arc(-3, -3, 9.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#d48642';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 5);
        ctx.lineTo(0, -3);
        ctx.moveTo(0, -1);
        ctx.lineTo(-4, -5);
        ctx.moveTo(0, -1);
        ctx.lineTo(4, -4);
        ctx.stroke();
      }
      break;
    }
    case 'stump': {
      ctx.fillStyle = 'rgba(34, 48, 28, 0.16)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 9, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#9e6840';
      ctx.strokeStyle = 'rgba(74, 50, 34, 0.72)';
      ctx.lineWidth = 1.8;
      drawRoundedRect(ctx, -7.5, -2, 15, 7.5, 3.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f5dfb8';
      ctx.beginPath();
      ctx.ellipse(0, -2, 7.5, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#c9a675';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, -2, 3.8, 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'flower': {
      // 柔和無線條小花（退居背景層，不跟子彈搶焦點）
      const petals = biomeId === 'snow' ? 6 : 4;
      ctx.fillStyle = accent;
      for (let i = 0; i < petals; i += 1) {
        const ang = (i / petals) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 3.8, Math.sin(ang) * 3.8, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = accent2;
      ctx.beginPath();
      ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'tuft': {
      ctx.strokeStyle = 'rgba(54, 108, 48, 0.38)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-3.5, 2);
      ctx.lineTo(-1.8, -2.5);
      ctx.moveTo(0, 2);
      ctx.lineTo(0, -3.5);
      ctx.moveTo(3.5, 2);
      ctx.lineTo(1.8, -2.5);
      ctx.stroke();
      break;
    }
    case 'mushroom': {
      // 精緻縮小版無線條小蘑菇（僅靠邊緣點綴，不搶主體線條）
      ctx.fillStyle = '#fff4e0';
      ctx.fillRect(-2.2, 0, 4.4, 4.8);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(0, 0.5, 6, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-2.2, -2, 1.2, 0, Math.PI * 2);
      ctx.arc(2, -1.5, 1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'crystal': {
      ctx.fillStyle = 'rgba(40, 20, 70, 0.2)';
      ctx.beginPath();
      ctx.ellipse(0, 8, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(8, 2);
      ctx.lineTo(4, 9);
      ctx.lineTo(-5, 9);
      ctx.lineTo(-8, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(3, 0);
      ctx.lineTo(-2, 2);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'pillar': {
      ctx.fillStyle = 'rgba(60, 40, 20, 0.2)';
      ctx.beginPath();
      ctx.ellipse(2, 9, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5dfb8';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2.2;
      drawRoundedRect(ctx, -9, -8, 18, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffecc9';
      drawRoundedRect(ctx, -11, -10, 22, 6, 3);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'brazier': {
      ctx.fillStyle = '#d99a4e';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 1, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent2;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

/** 繪製波次菁英／史萊姆王膠囊名牌（供離屏快取或直接繪製使用）。 */
export function drawMonsterNameplate(ctx: CanvasRenderingContext2D, labelText: string, centerX: number, centerY: number): void {
  ctx.save();
  ctx.font = '700 12.5px sans-serif';
  const tw = ctx.measureText(labelText).width;
  const pw = tw + 14;
  const ph = 22;
  ctx.fillStyle = '#fffdf9';
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, centerX - pw / 2, centerY - ph / 2, pw, ph, 11);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = LINE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelText, centerX, centerY + 0.5);
  ctx.restore();
}

/** 繪製小怪（無雜亂文字框）、波次菁英與皇冠史萊姆王。 */
export function drawMonster(
  ctx: CanvasRenderingContext2D,
  enemy: GameEnemy,
  elapsedMs: number,
  reducedMotion = false,
  skipLabel = false,
): void {
  const r = enemy.radius;
  const wobble = reducedMotion ? 0 : Math.sin(elapsedMs * 0.0085 + enemy.phaseOffset) * 0.065;
  const sx = 1 + wobble;
  const sy = 1 - wobble;
  const isBerry = enemy.kind === 'minion' && enemy.variant === 'berry';

  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 地面陰影
  ctx.fillStyle = 'rgba(42, 32, 24, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.88, r * 0.84, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.scale(sx, sy);

  let fill =
    enemy.kind === 'boss'
      ? '#ef5c80'
      : enemy.kind === 'elite'
        ? '#f7a23b'
        : isBerry
          ? '#ff6b98'
          : '#68df9b';
  if (enemy.slowMs > 0) fill = '#75c4f5';
  if (enemy.flashMs > 0) fill = '#ffffff';

  ctx.fillStyle = fill;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = enemy.kind === 'boss' ? 3.2 : 2.6;
  ctx.beginPath();
  if (isBerry) {
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
  } else {
    ctx.moveTo(-r, r * 0.35);
    ctx.bezierCurveTo(-r, -r * 0.68, -r * 0.45, -r * 0.96, 0, -r * 0.96);
    ctx.bezierCurveTo(r * 0.45, -r * 0.96, r, -r * 0.68, r, r * 0.35);
    ctx.bezierCurveTo(r, r * 0.84, -r, r * 0.84, -r, r * 0.35);
  }
  ctx.closePath();
  ctx.fill();
  // 果凍底側色帶（裁在身體裡面），再描外線蓋住接縫
  ctx.save();
  ctx.clip();
  ctx.fillStyle = MON.bottomBand.color;
  ctx.fillRect(-r * 1.2, r * (0.84 - MON.bottomBand.heightK * 2), r * 2.4, r);
  ctx.restore();
  ctx.stroke();

  // 粉紅漿果怪頭頂三葉嫩芽
  if (isBerry) {
    ctx.fillStyle = '#53bd78';
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, -r * 0.82);
    ctx.lineTo(-4, -r * 1.24);
    ctx.lineTo(0, -r * 0.96);
    ctx.lineTo(4, -r * 1.26);
    ctx.lineTo(7, -r * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 菁英怪可愛小尖角
  if (enemy.kind === 'elite') {
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#ffe9b8';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(side * 10, -r * 0.72);
      ctx.lineTo(side * 16, -r * 1.12);
      ctx.lineTo(side * 4, -r * 0.86);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // 光澤反光點
  ctx.fillStyle = MON.highlight.color;
  ctx.beginPath();
  ctx.ellipse(r * MON.highlight.xK, r * MON.highlight.yK, r * MON.highlight.rxK, r * MON.highlight.ryK, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // 紅暈腮紅
  ctx.fillStyle = 'rgba(255, 145, 175, 0.72)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.45, r * 0.14, r * 0.16, r * 0.1, 0, 0, Math.PI * 2);
  ctx.ellipse(r * 0.45, r * 0.14, r * 0.16, r * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // 可愛豆豆眼與微笑
  ctx.fillStyle = LINE;
  const eyeY = -r * 0.06;
  const eyeDX = r * 0.28;
  const eyeR = enemy.kind === 'boss' ? 4 : 2.6;
  ctx.beginPath();
  ctx.arc(-eyeDX, eyeY, eyeR, 0, Math.PI * 2);
  ctx.arc(eyeDX, eyeY, eyeR, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (enemy.kind === 'boss') {
    ctx.arc(0, eyeY + 8, 6.5, 0.15 * Math.PI, 0.85 * Math.PI);
  } else {
    ctx.moveTo(-4, eyeY + 7);
    ctx.quadraticCurveTo(0, eyeY + 11, 4, eyeY + 7);
  }
  ctx.stroke();

  // 史萊姆王珠寶皇冠
  if (enemy.kind === 'boss') {
    // 三瓣鈍圓冠：先畫三顆圓球，再畫冠帶蓋住下半
    const lobe = r * MON.crown.lobeK;
    ctx.fillStyle = MON.crown.gold;
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2.6;
    for (const [lx, ly] of [
      [-r * 0.36, -r * 1.12],
      [0, -r * 1.26],
      [r * 0.36, -r * 1.12],
    ] as const) {
      ctx.beginPath();
      ctx.arc(lx, ly, lobe, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    drawRoundedRect(ctx, -r * 0.5, -r * 1.08, r, r * 0.26, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = MON.crown.gem;
    ctx.beginPath();
    ctx.arc(0, -r * 0.95, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 可愛貼紙風粉紅血條（一般小怪放頭頂、菁英與王放腳下）
  const bw = enemy.kind === 'boss' ? 92 : enemy.kind === 'elite' ? 60 : 34;
  const bh = enemy.kind === 'minion' ? 6 : 7.5;
  const by = enemy.kind === 'minion' ? -r - (isBerry ? 15 : 10) : r * 0.94;
  ctx.fillStyle = '#fffdf9';
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.8;
  drawRoundedRect(ctx, -bw / 2, by, bw, bh, 4);
  ctx.fill();
  ctx.stroke();

  const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
  ctx.fillStyle = enemy.kind === 'boss' ? '#e6496b' : enemy.kind === 'elite' ? '#ff7d45' : '#ff6b98';
  if (ratio > 0) {
    drawRoundedRect(ctx, -bw / 2 + 1.4, by + 1.4, (bw - 2.8) * ratio, bh - 2.8, 2.5);
    ctx.fill();
  }

  // 只給波次菁英／史萊姆王一個乾淨名牌（小怪身上不貼文字盒，維持畫面清爽）
  if (!skipLabel && enemy.kind !== 'minion') {
    const labelText = enemy.kind === 'boss' ? `👑 ${enemy.label}` : `⭐ ${enemy.label}`;
    const py = enemy.kind === 'boss' ? -r * 1.56 - 11 : -r * 1.18 - 13;
    drawMonsterNameplate(ctx, labelText, 0, py);
  }

  ctx.restore();
}

/** 恐龍裝 Lv.2 / Lv.3 貫穿頂端的全高雷射光柱。 */
export function drawDinoLaserBeam(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  level: 1 | 2 | 3,
  elapsedMs: number,
): void {
  if (level < 2) return;
  const pulse = Math.sin(elapsedMs * 0.03) * 1.5;
  const outerW = (level === 3 ? 13 : 10) + pulse;
  const midW = level === 3 ? 8 : 6;
  const coreW = level === 3 ? 4 : 3;
  const topY = -10;
  const startY = y - 18;
  if (startY <= topY) return;

  ctx.save();
  ctx.fillStyle = level === 3 ? 'rgba(56, 182, 255, 0.34)' : 'rgba(255, 118, 48, 0.36)';
  ctx.fillRect(x - outerW, topY, outerW * 2, startY - topY);

  ctx.fillStyle = level === 3 ? '#5ec8ff' : '#ff8c42';
  ctx.fillRect(x - midW, topY, midW * 2, startY - topY);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - coreW, topY, coreW * 2, startY - topY);

  // 噴口衝擊光環
  ctx.fillStyle = level === 3 ? 'rgba(180, 236, 255, 0.7)' : 'rgba(255, 224, 130, 0.7)';
  ctx.beginPath();
  ctx.ellipse(x, startY, outerW * 1.15, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 繪製卡通貼紙描邊彈幕。 */
export function drawProjectile(ctx: CanvasRenderingContext2D, b: GameBullet): void {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (b.kind) {
    case 'paw': {
      // 柔和拖尾光暈
      ctx.fillStyle = 'rgba(255, 140, 180, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 8, b.radius * 0.5, b.radius * 1.1, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ff7da8';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 1.5, b.radius * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff3f8';
      ctx.beginPath();
      ctx.arc(0, 1.5, b.radius * 0.34, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ff7da8';
      for (const [dx, dy] of [
        [-5.5, -b.radius * 0.68],
        [0, -b.radius * 0.92],
        [5.5, -b.radius * 0.68],
      ] as const) {
        ctx.beginPath();
        ctx.arc(dx, dy, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'flame': {
      // 粗深棕描邊的水滴火焰彈（珊瑚橘紅外層＋亮黃內焰）
      const rw = b.radius * 0.78;
      const rh = b.radius * 1.55;
      ctx.fillStyle = '#ff5a36';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -rh);
      ctx.bezierCurveTo(rw * 1.15, -rh * 0.15, rw, rh * 0.85, 0, rh);
      ctx.bezierCurveTo(-rw, rh * 0.85, -rw * 1.15, -rh * 0.15, 0, -rh);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffe966';
      ctx.beginPath();
      ctx.moveTo(0, -rh * 0.55);
      ctx.bezierCurveTo(rw * 0.6, 0, rw * 0.55, rh * 0.6, 0, rh * 0.68);
      ctx.bezierCurveTo(-rw * 0.55, rh * 0.6, -rw * 0.6, 0, 0, -rh * 0.55);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'axe': {
      ctx.rotate(b.spin);
      ctx.fillStyle = '#a8754d';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2.2;
      ctx.fillRect(-2.5, -b.radius, 5, b.radius * 2);
      ctx.strokeRect(-2.5, -b.radius, 5, b.radius * 2);
      ctx.fillStyle = '#e6eef5';
      ctx.beginPath();
      ctx.moveTo(0, -b.radius);
      ctx.quadraticCurveTo(b.radius * 1.2, -b.radius * 0.5, b.radius * 0.95, b.radius * 0.25);
      ctx.lineTo(0, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'claw': {
      ctx.beginPath();
      for (const ox of [-5, 0, 5]) {
        ctx.moveTo(ox, -b.radius);
        ctx.lineTo(ox * 0.5, b.radius * 0.85);
      }
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = '#ffbb47';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      break;
    }
    case 'bubble': {
      ctx.fillStyle = 'rgba(130, 232, 200, 0.82)';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-b.radius * 0.34, -b.radius * 0.34, b.radius * 0.28, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'ice': {
      ctx.fillStyle = 'rgba(90, 200, 255, 0.32)';
      ctx.beginPath();
      ctx.ellipse(0, 8, b.radius * 0.52, b.radius * 1.4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#4ec4ff';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -b.radius * 1.85);
      ctx.lineTo(b.radius * 0.92, 0);
      ctx.lineTo(0, b.radius * 1.55);
      ctx.lineTo(-b.radius * 0.92, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -b.radius * 1.15);
      ctx.lineTo(b.radius * 0.44, -1);
      ctx.lineTo(0, b.radius * 0.75);
      ctx.lineTo(-b.radius * 0.44, -1);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'carrot': {
      ctx.fillStyle = '#f58438';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -b.radius * 1.6);
      ctx.lineTo(b.radius * 0.72, b.radius * 0.9);
      ctx.lineTo(-b.radius * 0.72, b.radius * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#6ad47d';
      ctx.fillRect(-3.5, b.radius * 0.82, 7, 5);
      ctx.strokeRect(-3.5, b.radius * 0.82, 7, 5);
      break;
    }
    case 'ripple': {
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 5.2;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.strokeStyle = '#c5b0ff';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

/** 手繪套裝膠囊與知識卷軸掉落物（可選關閉靜態外暈，改由外部繪製脈動光環）。 */
export function drawPickupSprite(
  ctx: CanvasRenderingContext2D,
  p: GamePickup,
  elapsedMs: number,
  includeHalo = true,
): void {
  const bob = Math.sin(elapsedMs * 0.008 + p.id) * 3;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (p.kind === 'suit' && p.suit) {
    const suit = GAME_SUIT_MAP[p.suit];
    if (includeHalo) {
      ctx.fillStyle = 'rgba(255, 240, 150, 0.38)';
      ctx.beginPath();
      ctx.arc(0, 0, 24 + Math.sin(elapsedMs * 0.012) * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = suit.accent;
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2.6;
    drawRoundedRect(ctx, -19, -15, 38, 30, 13);
    ctx.fill();
    ctx.stroke();

    // 高光反光條
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    drawRoundedRect(ctx, -14, -12, 28, 6, 3);
    ctx.fill();

    drawSuitEmblem(ctx, p.suit);
  } else {
    // 知識碎片卷軸（手繪牛皮卷＋紅緞帶）
    if (includeHalo) {
      ctx.fillStyle = 'rgba(255, 227, 130, 0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, 28 + Math.sin(elapsedMs * 0.01) * 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#fff3cf';
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2.6;
    drawRoundedRect(ctx, -17, -12, 34, 24, 6);
    ctx.fill();
    ctx.stroke();

    // 左右木軸
    ctx.fillStyle = '#c2834c';
    drawRoundedRect(ctx, -21, -9, 5, 18, 2.5);
    ctx.fill();
    ctx.stroke();
    drawRoundedRect(ctx, 16, -9, 5, 18, 2.5);
    ctx.fill();
    ctx.stroke();

    // 紅緞帶蝴蝶結
    ctx.fillStyle = '#eb5d75';
    ctx.fillRect(-3.5, -12, 7, 24);
    ctx.strokeRect(-3.5, -12, 7, 24);
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/** 在小貓上層獨立繪製套裝膠囊名稱牌，避免被角色遮擋。 */
export function drawPickupLabel(ctx: CanvasRenderingContext2D, p: GamePickup, elapsedMs: number): void {
  if (p.kind !== 'suit' || !p.suit) return;
  const suit = GAME_SUIT_MAP[p.suit];
  const bob = Math.sin(elapsedMs * 0.008 + p.id) * 3;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.font = '700 10.5px sans-serif';
  const labelW = ctx.measureText(suit.name).width + 12;
  ctx.fillStyle = '#fffdf9';
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.8;
  drawRoundedRect(ctx, -labelW / 2, 16, labelW, 17, 8.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = LINE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(suit.name, 0, 25);
  ctx.restore();
}

/** 繪製打倒小怪噴出的閃亮金幣粒子。 */
export function drawCoinParticle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const r = Math.max(6, size);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#ffd54a';
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#b87616';
  ctx.font = `700 ${Math.round(r * 1.25)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', 0, 0.8);
  ctx.restore();
}

/** 繪製各 RPG 地貌專屬地標（小木橋與小溪、冰池雪人、礦車鐵軌、苔蘚倒木與陽光、遺跡符文磚）。 */
export function drawBiomeLandmark(
  ctx: CanvasRenderingContext2D,
  biomeId: GameBiomeId,
  width: number,
  y: number,
  dark: boolean,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (biomeId) {
    case 'meadow': {
      // 閃亮粉藍小溪橫越草地＋木板小橋
      const streamY = y;
      ctx.fillStyle = dark ? '#346d91' : '#8fd6f7';
      ctx.beginPath();
      ctx.moveTo(0, streamY - 12);
      ctx.bezierCurveTo(width * 0.3, streamY - 22, width * 0.7, streamY - 2, width, streamY - 14);
      ctx.lineTo(width, streamY + 14);
      ctx.bezierCurveTo(width * 0.7, streamY + 26, width * 0.3, streamY + 6, 0, streamY + 16);
      ctx.closePath();
      ctx.fill();

      // 水面反光波紋
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(46, streamY - 3);
      ctx.quadraticCurveTo(68, streamY - 7, 92, streamY - 2);
      ctx.moveTo(width - 96, streamY + 4);
      ctx.quadraticCurveTo(width - 72, streamY + 8, width - 52, streamY + 3);
      ctx.stroke();

      // 中央木板小橋
      const bx = width * 0.5;
      ctx.fillStyle = 'rgba(42,32,24,0.18)';
      drawRoundedRect(ctx, bx - 44, streamY - 18, 88, 42, 8);
      ctx.fill();

      ctx.fillStyle = '#d49a5c';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, bx - 42, streamY - 22, 84, 42, 6);
      ctx.fill();
      ctx.stroke();

      for (let px = -26; px <= 26; px += 13) {
        ctx.beginPath();
        ctx.moveTo(bx + px, streamY - 21);
        ctx.lineTo(bx + px, streamY + 19);
        ctx.stroke();
      }
      // 橋左右木扶手
      ctx.fillStyle = '#a8713e';
      drawRoundedRect(ctx, bx - 44, streamY - 24, 88, 6, 3);
      ctx.fill();
      ctx.stroke();
      drawRoundedRect(ctx, bx - 44, streamY + 16, 88, 6, 3);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'snow': {
      // 結冰小湖泊＋可愛圍巾雪人
      const px = width * 0.72;
      ctx.fillStyle = dark ? '#3e77a3' : '#a7e2fc';
      ctx.strokeStyle = 'rgba(74, 50, 34, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(px, y, 42, 22, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px - 20, y - 6);
      ctx.lineTo(px - 6, y - 2);
      ctx.lineTo(px - 12, y + 6);
      ctx.moveTo(px + 8, y - 8);
      ctx.lineTo(px + 20, y + 2);
      ctx.stroke();

      // 圍巾小雪人
      const sx = width * 0.22;
      ctx.fillStyle = 'rgba(30,50,80,0.18)';
      ctx.beginPath();
      ctx.ellipse(sx, y + 10, 14, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, y + 3, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, y - 7, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff6b7a';
      drawRoundedRect(ctx, sx - 6, y - 2, 12, 4, 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'cavern': {
      // 古老礦車枕木與閃亮地底水潭
      const tx = width * 0.27;
      ctx.fillStyle = '#75533a';
      ctx.strokeStyle = 'rgba(42,32,24,0.45)';
      ctx.lineWidth = 1.6;
      for (let k = -24; k <= 24; k += 12) {
        drawRoundedRect(ctx, tx - 14, y + k - 2, 28, 4.5, 1.5);
        ctx.fill();
        ctx.stroke();
      }
      ctx.strokeStyle = '#9aa6b5';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(tx - 9, y - 28);
      ctx.lineTo(tx - 9, y + 28);
      ctx.moveTo(tx + 9, y - 28);
      ctx.lineTo(tx + 9, y + 28);
      ctx.stroke();

      // 發光地底水窪
      const wx = width * 0.74;
      ctx.fillStyle = dark ? '#2a7b8c' : '#8ce3ec';
      ctx.beginPath();
      ctx.ellipse(wx, y, 28, 16, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(wx - 7, y - 4, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'forest': {
      // 暖陽樹林光斑＋長苔蘚的空心倒木
      // 光斑要淡到不像戰鬥效果圈（盲評 GA2）
      ctx.fillStyle = dark ? 'rgba(255, 238, 150, 0.05)' : 'rgba(255, 250, 195, 0.14)';
      ctx.beginPath();
      ctx.ellipse(width * 0.54, y - 4, 62, 34, 0.2, 0, Math.PI * 2);
      ctx.fill();

      const lx = width * 0.25;
      ctx.fillStyle = 'rgba(24,42,28,0.2)';
      drawRoundedRect(ctx, lx - 22, y - 5, 46, 15, 7);
      ctx.fill();
      ctx.fillStyle = '#94623d';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, lx - 22, y - 8, 44, 14, 7);
      ctx.fill();
      ctx.stroke();
      // 苔蘚綠斑
      ctx.fillStyle = '#6ad47d';
      ctx.beginPath();
      ctx.ellipse(lx - 6, y - 5, 9, 4, 0, 0, Math.PI * 2);
      ctx.ellipse(lx + 10, y - 3, 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'ruins': {
      // 古城符文石陣廣場＋攀爬常春藤
      const cx = width * 0.5;
      ctx.fillStyle = dark ? '#7d6846' : '#ffeec9';
      ctx.strokeStyle = 'rgba(130, 92, 46, 0.42)';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, cx - 38, y - 24, 76, 48, 10);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = dark ? '#ffd070' : '#d9933b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, y, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 10, y);
      ctx.lineTo(cx, y - 10);
      ctx.lineTo(cx + 10, y);
      ctx.lineTo(cx, y + 10);
      ctx.closePath();
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

/** 繪製草地三葉草與小路牌，增添繪本故事感。 */
export function drawTrailAccent(
  ctx: CanvasRenderingContext2D,
  biomeId: GameBiomeId,
  x: number,
  y: number,
  accent: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (biomeId === 'meadow' || biomeId === 'forest') {
    // 幸運草葉簇
    ctx.fillStyle = biomeId === 'meadow' ? 'rgba(72, 162, 82, 0.5)' : 'rgba(54, 134, 76, 0.55)';
    for (const [dx, dy] of [
      [-3.5, -2],
      [3.5, -2],
      [0, 3],
    ] as const) {
      ctx.beginPath();
      ctx.arc(dx, dy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // 晶亮小礫石／星塵
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(-3, 0, 2.5, 0, Math.PI * 2);
    ctx.arc(4, 2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
