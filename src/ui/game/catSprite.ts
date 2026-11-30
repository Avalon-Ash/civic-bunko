// 背後視角模式（試玩，ADR 0028）的背影小貓：從斜後上方看一隻往畫面深處跑的貓。
// 原本是俯視模式的小貓（docs/plans/game-art.md §3），俯視模式改用 App 的 CatBody 後（ADR 0027）留給背後視角用。
// 翻滾是整隻原地橫滾一圈（像星際火狐的桶滾），不換正面、不壓扁。
import { GAME_LINE_COLOR as LINE, GAME_PLAYER, GAME_ROLL } from "../../core/constants/game";
import { GAME_CAT_ART as A, GAME_FUR_PALETTES, GAME_SUIT_BACK } from "../../core/constants/gameBehind";
import type { GameSuitId } from "../../core/types";
import { isSquadLeader } from "../../game/engine";

export interface TopDownCatOptions {
  x: number;
  y: number;
  /** 看圖頁可放大，戰場採用隊形的原尺寸 */
  zoom?: number;
  furId: string | undefined;
  suit: GameSuitId | null;
  elapsedMs: number;
  /** 隊伍裡第幾隻（步態錯開） */
  index: number;
  rollMs?: number;
  dark: boolean;
  reducedMotion: boolean;
  /** 受傷無敵中（只有領隊畫汗滴與護邊；貓本體一律不透明） */
  hurt: boolean;
  /** 受傷剛開始的護邊強度 0..1 */
  hurtRim: number;
}

type Pt = readonly [number, number];

/**
 * 深色模式的護邊要只在整隻貓的最外圈：先用「護邊模式」把整隻貓畫一次（每個形狀都塗成護邊色、外擴一圈），
 * 再正常畫一次蓋上去。這樣頭和身體交界處不會出現淺色圈（各形狀各描一圈的舊做法會）。
 */
let rimPass = false;

/** 填色再描外線：所有構成剪影的形狀共用（護邊模式時改塗護邊色） */
function paint(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  fill: string,
  _dark: boolean,
  lw: number = A.lineOuter,
): void {
  if (rimPass) {
    ctx.strokeStyle = A.darkRim;
    ctx.lineWidth = lw + A.darkRimExtra * 2;
    ctx.stroke(path);
    ctx.fillStyle = A.darkRim;
    ctx.fill(path);
    return;
  }
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = lw;
  ctx.stroke(path);
}

function ellipsePath(
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot = 0,
): Path2D {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  return p;
}

/** 圓角三角形耳朵（右耳；side=-1 鏡像成左耳） */
function earPath(side: number, inner: Pt, tip: Pt, outer: Pt): Path2D {
  const p = new Path2D();
  p.moveTo(side * inner[0], inner[1]);
  p.quadraticCurveTo(side * (tip[0] - 2), tip[1] + 1, side * tip[0], tip[1]);
  p.quadraticCurveTo(
    side * (tip[0] + 2),
    tip[1] + 2,
    side * outer[0],
    outer[1],
  );
  p.closePath();
  return p;
}

const HEAD = ellipsePath(A.head.x, A.head.y, A.head.rx, A.head.ry);
const BODY = ellipsePath(A.body.x, A.body.y, A.body.rx, A.body.ry);

/** 領隊的紅領巾：背面是頸後一圈＋結＋兩條往一側飄的帶子；正面是下巴下的結 */
function drawScarf(ctx: CanvasRenderingContext2D, front: boolean, flutter: number): void {
  if (rimPass) return;
  const k = A.scarf;
  const y = k.y;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = A.lineInner;
  // 頸圈：沿頭的下緣一條弧
  const band = new Path2D();
  band.moveTo(-k.halfWidth, y - 3);
  band.quadraticCurveTo(0, y + 2.5, k.halfWidth, y - 3);
  band.lineTo(k.halfWidth, y - 3 + k.band);
  band.quadraticCurveTo(0, y + 2.5 + k.band, -k.halfWidth, y - 3 + k.band);
  band.closePath();
  ctx.fillStyle = k.color;
  ctx.fill(band);
  ctx.stroke(band);
  const kx = front ? 0 : 4;
  const ky = y + 1.5;
  if (!front) {
    // 兩條飄帶往一側飄（跟著步態輕輕擺）
    for (const [dx, len] of [
      [1, k.tailLen],
      [4, k.tailLen * 0.8],
    ] as const) {
      const tail = new Path2D();
      tail.moveTo(kx, ky);
      tail.lineTo(kx + dx + 4 + flutter, ky + len);
      tail.lineTo(kx + dx + 7 + flutter, ky + len - 3);
      tail.closePath();
      ctx.fillStyle = k.shade;
      ctx.fill(tail);
      ctx.stroke(tail);
    }
  } else {
    // 正面：結的兩邊各一片小三角
    for (const side of [-1, 1]) {
      const wing = new Path2D();
      wing.moveTo(kx, ky);
      wing.lineTo(kx + side * 5, ky + 4);
      wing.lineTo(kx + side * 1.5, ky + 5.5);
      wing.closePath();
      ctx.fillStyle = k.shade;
      ctx.fill(wing);
      ctx.stroke(wing);
    }
  }
  ctx.fillStyle = k.color;
  ctx.beginPath();
  ctx.arc(kx, ky, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/** 全隊共用時鐘，延遲依隊列計算。回傳這隻貓在翻滾裡經過的時間。 */
function catRollElapsed(rollMs: number, index: number): number {
  return GAME_ROLL.sequenceMs - rollMs - index * GAME_ROLL.staggerMs;
}

export function drawTopDownCat(
  ctx: CanvasRenderingContext2D,
  o: TopDownCatOptions,
): void {
  const pal =
    (o.furId ? GAME_FUR_PALETTES[o.furId] : undefined) ??
    GAME_FUR_PALETTES.default!;
  const suit = o.suit;
  const sc = suit ? GAME_SUIT_BACK[suit] : null;
  const main = sc ? sc.main : pal.fur;
  const shade = sc ? sc.shade : pal.patch;
  const isLeader = isSquadLeader(o.index);
  const scale = (isLeader ? GAME_PLAYER.leadScale : GAME_PLAYER.optionScale) * (o.zoom ?? 1);
  const rollElapsed = catRollElapsed(o.rollMs ?? 0, o.index);
  const rolling = rollElapsed >= 0 && rollElapsed < GAME_ROLL.durationMs;
  const rollsVisibly = rolling && !o.reducedMotion;
  const rollProgress = rollElapsed / GAME_ROLL.durationMs;
  // 等速轉會在側身停太久（像一根細條）；加一點節奏，讓側身一閃而過、背面與正面多停一下
  const evenAngle = rollProgress * Math.PI * 2;
  const rollAngle = evenAngle - A.roll.ease * Math.sin(evenAngle * 2);

  // 步態：後腳交替、尾尖左右、身體上下，每隻錯開一點
  const t = o.elapsedMs + o.index * A.gait.staggerMs;
  const ph = o.reducedMotion
    ? 0
    : Math.sin((t / A.gait.periodMs) * Math.PI * 2);
  const bob = o.reducedMotion
    ? 0
    : Math.sin((t / A.gait.periodMs) * Math.PI * 4) * A.gait.bobPx;
  const foot = ph * A.gait.footPx;
  const footOut = Math.abs(ph) * A.gait.footOutPx;
  const tailSwing = ph * A.gait.tailPx;

  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(scale, scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 接地影（跟著邏輯位置，不跟著上下晃）
  ctx.fillStyle = A.shadow.color;
  ctx.beginPath();
  ctx.ellipse(
    A.shadow.x,
    A.shadow.y,
    A.shadow.rx,
    A.shadow.ry,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  ctx.translate(0, bob);
  if (rollsVisibly) {
    const sway = Math.sin(rollAngle);
    // 原地小跳：中間最高；影子留在地上
    ctx.translate(sway * A.roll.swayPx, -Math.sin(rollProgress * Math.PI) * A.roll.liftPx);
    // 整隻旋轉一圈（大小不變）
    ctx.rotate(rollAngle);
  }

  const flash = o.reducedMotion && rolling ? Math.max(0, 1 - rollElapsed / A.roll.flashMs) : 0;
  if (flash > 0) {
    ctx.save();
    ctx.globalAlpha = flash;
    ctx.strokeStyle = A.roll.flashColor;
    ctx.lineWidth = A.lineOuter + A.roll.flashWidth * 2;
    ctx.stroke(HEAD);
    ctx.stroke(BODY);
    ctx.restore();
  }

  // 受傷：頭身外一圈奶油色護邊，一開始最亮、很快淡掉
  if (isLeader && o.hurtRim > 0) {
    ctx.save();
    ctx.globalAlpha = o.hurtRim;
    ctx.strokeStyle = A.hurtRim;
    ctx.lineWidth = A.lineOuter + A.hurtRimWidth * 2;
    ctx.stroke(HEAD);
    ctx.stroke(BODY);
    ctx.restore();
  }

  const backFigure = (): void => {
    drawTail(ctx, suit, pal.patch, main, sc, tailSwing, o.dark);
    drawFeet(ctx, suit, main, sc, foot, footOut, o.dark);

    // 身體（豆形，蓋住腳跟）
    paint(ctx, BODY, main, o.dark);
    // 屁股下緣一點陰影，讓頭跟屁股分開；外框在畫頭之前補一次
    ctx.save();
    ctx.clip(BODY);
    ctx.fillStyle = shade;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(
      0,
      A.body.y + A.body.ry * 0.9,
      A.body.rx,
      A.body.ry * 0.45,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
    drawBodyMarks(ctx, suit, pal.patch, sc);
    ctx.strokeStyle = LINE;
    ctx.lineWidth = A.lineOuter;
    ctx.stroke(BODY);

    drawEars(ctx, suit, pal, main, sc, o);

    // 頭（圓後腦），下緣一小段內弧暗示後頸
    paint(ctx, HEAD, main, o.dark);
    drawHeadMarks(ctx, suit, pal.patch, sc);

    // 左上一小段亮面，留出後腦的大色塊
    ctx.strokeStyle = A.highlight;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(
      A.head.x,
      A.head.y,
      A.head.rx - 5,
      A.head.ry - 4,
      0,
      Math.PI * 1.08,
      Math.PI * 1.36,
    );
    ctx.stroke();

    drawHeadTop(ctx, suit, sc, o.dark);
    if (isLeader) drawScarf(ctx, false, tailSwing * 0.5);
  };

  const figure = backFigure;

  if (o.dark) {
    rimPass = true;
    figure();
    rimPass = false;
  }
  figure();

  if (isLeader && o.hurt) {
    ctx.fillStyle = A.sweat;
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(25, -22);
    ctx.quadraticCurveTo(30, -15, 27, -12);
    ctx.quadraticCurveTo(22, -12, 25, -22);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawTail(
  ctx: CanvasRenderingContext2D,
  suit: GameSuitId | null,
  patch: string,
  main: string,
  sc: (typeof GAME_SUIT_BACK)[GameSuitId] | null,
  swing: number,
  dark: boolean,
): void {
  const [fx, fy] = A.tail.from;
  const [cx, cy] = A.tail.ctrl;
  const [tx, ty] = A.tail.to;
  if (suit === "frog" || suit === "bunny") return; // 青蛙沒尾巴；兔子的絨尾畫在身體上

  if (suit === "dino") {
    // 寬根尖尾：剪影往後收尖
    const p = new Path2D();
    p.moveTo(-7, 12);
    p.quadraticCurveTo(-4 + swing * 0.5, 26, 3 + swing, 31);
    p.quadraticCurveTo(7 + swing * 0.5, 24, 7, 12);
    p.closePath();
    paint(ctx, p, main, dark);
    return;
  }
  if (suit === "penguin") {
    // 短楔尾
    const p = new Path2D();
    p.moveTo(-6, 15);
    p.lineTo(swing * 0.4, 25);
    p.lineTo(6, 15);
    p.closePath();
    paint(ctx, p, main, dark);
    return;
  }

  const tip: Pt = [tx + swing, ty];
  const color = suit && sc ? (suit === "cow" ? sc.extra : main) : patch;
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.quadraticCurveTo(cx, cy, tip[0], tip[1]);
  if (rimPass) {
    ctx.strokeStyle = A.darkRim;
    ctx.lineWidth = A.tail.width + A.lineOuter * 2 + A.darkRimExtra * 2;
    ctx.stroke();
    return;
  }
  // 先粗描外線，再細填色
  ctx.strokeStyle = LINE;
  ctx.lineWidth = A.tail.width + A.lineOuter * 2;
  ctx.stroke();
  ctx.strokeStyle = suit === "cow" ? main : color;
  ctx.lineWidth = A.tail.width;
  ctx.stroke();

  if (suit === "tiger" && sc) {
    // 彎尾兩道環紋
    ctx.strokeStyle = sc.accent;
    ctx.lineWidth = 2;
    for (const k of [0.55, 0.8]) {
      const x = (1 - k) * (1 - k) * fx + 2 * (1 - k) * k * cx + k * k * tip[0];
      const y = (1 - k) * (1 - k) * fy + 2 * (1 - k) * k * cy + k * k * tip[1];
      ctx.beginPath();
      ctx.moveTo(x - 2.6, y - 1.2);
      ctx.lineTo(x + 2.6, y + 1.2);
      ctx.stroke();
    }
  }
  // 尾尖：一般貓用花斑色、乳牛一簇深色
  const tipColor =
    suit === "cow" && sc ? sc.accent : suit && sc ? sc.shade : patch;
  ctx.fillStyle = tipColor;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = A.lineInner;
  ctx.beginPath();
  ctx.arc(tip[0], tip[1], A.tail.width * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawFeet(
  ctx: CanvasRenderingContext2D,
  suit: GameSuitId | null,
  main: string,
  sc: (typeof GAME_SUIT_BACK)[GameSuitId] | null,
  foot: number,
  footOut: number,
  dark: boolean,
): void {
  for (const side of [-1, 1]) {
    // 往後蹬的那隻腳往下、往外踢一點，有跑步的感覺
    const back = side * foot > 0;
    const fy = A.foot.y + side * foot;
    const fx = side * (A.foot.x + (back ? footOut : 0));
    if (suit === "frog") {
      // 兩隻寬圓後腳
      paint(
        ctx,
        ellipsePath(side * (A.foot.x + 2), fy + 1, 7, 5, side * 0.3),
        main,
        dark,
      );
    } else if (suit === "penguin" && sc) {
      // 黃色腳尖
      const p = new Path2D();
      p.moveTo(fx - 4, fy - 1);
      p.lineTo(fx + 4, fy - 1);
      p.lineTo(fx + side * 1.5, fy + 6);
      p.closePath();
      paint(ctx, p, sc.extra, dark);
    } else {
      paint(ctx, ellipsePath(fx, fy, A.foot.r, A.foot.r), main, dark);
    }
  }
}

/** 背上與屁股的花色、衣裝特徵（裁在身體裡面） */
function drawBodyMarks(
  ctx: CanvasRenderingContext2D,
  suit: GameSuitId | null,
  patch: string,
  sc: (typeof GAME_SUIT_BACK)[GameSuitId] | null,
): void {
  ctx.save();
  ctx.clip(BODY);
  if (!suit || !sc) {
    // 臀斑：接著後腦那一側往下
    ctx.fillStyle = patch;
    ctx.beginPath();
    ctx.ellipse(-9, 12, 10, 7, 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (suit === "cow") {
    // 奶白背上兩塊不對稱深斑
    ctx.fillStyle = sc.accent;
    ctx.beginPath();
    ctx.ellipse(-7, 12, 9, 6.3, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(10, 14, 5.6, 4.8, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (suit === "tiger") {
    ctx.strokeStyle = sc.accent;
    ctx.lineWidth = 2.2;
    for (const [x, y, r] of [
      [-16, 10, 0.2],
      [16, 10, -0.2],
      [-13, 16, 0.35],
      [13, 16, -0.35],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x * 0.62, y + r * 6);
      ctx.stroke();
    }
  } else if (suit === "pajama") {
    // 背中央一枚大月牙＋臀側兩顆小星
    ctx.fillStyle = sc.accent;
    ctx.beginPath();
    ctx.arc(0, 12.5, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sc.main;
    ctx.beginPath();
    ctx.arc(2.6, 11, 4.7, 0, Math.PI * 2);
    ctx.fill();
    for (const [x, y] of [
      [-11, 14],
      [11, 13],
    ] as const) {
      ctx.fillStyle = sc.extra;
      ctx.beginPath();
      ctx.arc(x, y, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (suit === "penguin") {
    // 背後看得到兩側的白肚邊
    ctx.fillStyle = sc.accent;
    ctx.beginPath();
    ctx.ellipse(0, 16, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (suit === "dino" && sc) {
    // 脊線兩片小背鰭
    for (const [y, r] of [
      [9, 3.4],
      [15.5, 2.6],
    ] as const) {
      const p = new Path2D();
      p.moveTo(-r, y + r);
      p.quadraticCurveTo(0, y - r * 1.6, r, y + r);
      p.closePath();
      ctx.fillStyle = sc.accent;
      ctx.fill(p);
      ctx.strokeStyle = LINE;
      ctx.lineWidth = A.lineInner + 0.4;
      ctx.stroke(p);
    }
  } else if (suit === "penguin" && sc) {
    // 左右各露一片短鰭
    for (const side of [-1, 1]) {
      paint(
        ctx,
        ellipsePath(side * (A.body.rx + 1), 4, 4.5, 7.5, side * -0.5),
        sc.main,
        false,
      );
    }
  } else if (suit === "bunny" && sc) {
    // 臀後一顆白絨尾
    paint(
      ctx,
      ellipsePath(0, A.body.y + A.body.ry - 1, 6, 5.5),
      sc.extra,
      false,
    );
  }
}

function drawEars(
  ctx: CanvasRenderingContext2D,
  suit: GameSuitId | null,
  pal: { fur: string; ear: string },
  main: string,
  sc: (typeof GAME_SUIT_BACK)[GameSuitId] | null,
  o: TopDownCatOptions,
  front = false,
): void {
  const { inner, tip, outer } = A.ear;
  if (suit === "dino" || suit === "penguin" || suit === "frog") return; // 頭套蓋住耳朵

  if (suit === "bunny" && sc) {
    // 兩根圓端長耳，比貓耳再高一截
    const sway = o.reducedMotion
      ? 0
      : Math.sin(o.elapsedMs * 0.012 + o.index) * 0.06;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 8, -18);
      ctx.rotate(side * 0.18 + sway);
      paint(ctx, ellipsePath(0, -9, 7, 13), main, o.dark);
      ctx.fillStyle = sc.accent;
      ctx.beginPath();
      ctx.ellipse(0, -9, 3.4, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return;
  }
  if (suit === "cow" && sc) {
    // 左右往外的扁耳＋兩枚短角
    for (const side of [-1, 1]) {
      paint(
        ctx,
        ellipsePath(side * 22, -12, 6.5, 3.6, side * 0.35),
        main,
        o.dark,
      );
      const horn = new Path2D();
      horn.moveTo(side * 7, -20);
      horn.quadraticCurveTo(side * 11, -29, side * 13, -27);
      horn.quadraticCurveTo(side * 13, -22, side * 12, -19);
      horn.closePath();
      paint(ctx, horn, sc.extra, o.dark, A.lineOuter - 0.4);
    }
    return;
  }
  if (suit === "tiger") {
    for (const side of [-1, 1]) {
      paint(ctx, ellipsePath(side * 14, -21, 5.5, 5.5), main, o.dark);
      ctx.fillStyle = sc ? sc.accent : LINE;
      ctx.beginPath();
      ctx.arc(side * 14, -21.5, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // 貓耳（裸貓、睡衣頭套都是尖耳）
  for (const side of [-1, 1]) {
    paint(ctx, earPath(side, inner, tip, outer), main, o.dark);
    if (rimPass) continue;
    ctx.fillStyle = suit ? (sc ? sc.shade : pal.ear) : pal.ear;
    ctx.beginPath();
    if (front) {
      // 正面：整片粉色內耳
      ctx.moveTo(side * (inner[0] + 2.5), inner[1] - 1);
      ctx.lineTo(side * tip[0], tip[1] + 4.5);
      ctx.lineTo(side * (outer[0] - 3), outer[1] - 2);
    } else {
      // 背面：內耳只有靠外側的小三角
      ctx.moveTo(side * (tip[0] + 0.5), tip[1] + 4);
      ctx.lineTo(side * (outer[0] - 1.5), outer[1] - 2);
      ctx.lineTo(side * (tip[0] - 1), outer[1] - 1);
    }
    ctx.closePath();
    ctx.fill();
  }
}

/** 後腦的花斑與頭套紋路（裁在頭裡面） */
function drawHeadMarks(
  ctx: CanvasRenderingContext2D,
  suit: GameSuitId | null,
  patch: string,
  sc: (typeof GAME_SUIT_BACK)[GameSuitId] | null,
): void {
  ctx.save();
  ctx.clip(HEAD);
  if (!suit || !sc) {
    // 後腦毛斑貼著左側輪廓，往下接到臀斑
    ctx.fillStyle = patch;
    ctx.beginPath();
    ctx.ellipse(-14, -10, 11, 12, 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (suit === "tiger") {
    ctx.strokeStyle = sc.accent;
    ctx.lineWidth = 2.4;
    for (const [x, len] of [
      [-6, 7],
      [0, 9],
      [6, 7],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x, -24.5);
      ctx.lineTo(x * 0.8, -24.5 + len);
      ctx.stroke();
    }
  } else if (suit === "cow") {
    ctx.fillStyle = sc.accent;
    ctx.beginPath();
    ctx.ellipse(9, -14, 8.5, 6.5, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 頭頂最先被看到的特徵（畫在頭上面） */
function drawHeadTop(
  ctx: CanvasRenderingContext2D,
  suit: GameSuitId | null,
  sc: (typeof GAME_SUIT_BACK)[GameSuitId] | null,
  dark: boolean,
): void {
  if (!suit || !sc) return;
  if (suit === "dino") {
    // 綠頭套中央一片鈍角大背鰭
    const p = new Path2D();
    p.moveTo(-6, -10);
    p.quadraticCurveTo(-5, -26, 0, -30);
    p.quadraticCurveTo(5, -26, 6, -10);
    p.quadraticCurveTo(0, -13, -6, -10);
    p.closePath();
    paint(ctx, p, sc.accent, dark);
  } else if (suit === "frog") {
    // 左右兩顆圓頂眼包，中間留凹口
    for (const side of [-1, 1]) {
      paint(ctx, ellipsePath(side * 10, -21, 7.5, 6.5), sc.main, dark);
      ctx.fillStyle = sc.accent;
      ctx.beginPath();
      ctx.ellipse(side * 10, -22.5, 4, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (suit === "penguin") {
    // 深色蛋形頭頂一小點亮面
    ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
    ctx.beginPath();
    ctx.ellipse(-6, -16, 7, 4, -0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (suit === "pajama") {
    // 頭套頂上的小毛球
    paint(ctx, ellipsePath(0, -25, 3.6, 3.6), sc.accent, dark);
  }
}

