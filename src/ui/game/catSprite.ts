// 戰場上的俯視小貓：從斜後上方看一隻往畫面上方跑的貓（docs/plans/game-art.md §3）。
// 先讀到圓後腦和耳，再讀到連成一塊的小屁股、兩隻後腳和短彎尾；七套娃娃裝各有第一眼與第二眼的辨認點。
// 尺寸、線寬、步態在 GAME_CAT_ART，套裝顏色在 GAME_SUIT_BACK，這裡只有畫法。
// 正面（翻滾轉到正面那半圈）另外畫一套：臉、粉耳內、前腳、肚子、尾巴繞到旁邊——不把臉貼在背影的後腦上。
import {
  GAME_CAT_ART as A,
  GAME_FUR_PALETTES,
  GAME_LINE_COLOR as LINE,
  GAME_PLAYER,
  GAME_ROLL,
  GAME_SUIT_BACK,
} from "../../core/constants/game";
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
const FACE_OPENING = ellipsePath(0, 0, A.face.opening.rx, A.face.opening.ry);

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

function drawFace(
  ctx: CanvasRenderingContext2D,
  pal: (typeof GAME_FUR_PALETTES)[string],
  suited: boolean,
  width: number,
  offsetX: number,
): void {
  const { opening, eye, cheek, mouth, inkOnDark } = A.face;
  ctx.save();
  ctx.clip(HEAD);
  ctx.translate(offsetX, opening.y);
  ctx.scale(width, 1);
  const ink = pal.lightFaceInk ? inkOnDark : LINE;

  if (suited) {
    ctx.fillStyle = pal.fur;
    ctx.fill(FACE_OPENING);
    ctx.strokeStyle = LINE;
    ctx.lineWidth = A.lineInner;
    ctx.stroke(FACE_OPENING);
  }

  for (const side of [-1, 1]) {
    ctx.fillStyle = pal.ear;
    ctx.fill(ellipsePath(side * cheek.x, cheek.y, cheek.rx, cheek.ry));
    ctx.fillStyle = ink;
    ctx.fill(ellipsePath(side * eye.x, eye.y, eye.r, eye.r));
    if (!pal.lightFaceInk) {
      ctx.fillStyle = A.highlight;
      ctx.fill(ellipsePath(side * eye.x - eye.shineOffset, eye.y - eye.shineOffset, eye.shineR, eye.shineR));
    }
  }
  ctx.strokeStyle = ink;
  ctx.lineWidth = mouth.lineWidth;
  ctx.beginPath();
  ctx.moveTo(-mouth.halfWidth, mouth.y);
  ctx.quadraticCurveTo(-mouth.halfWidth / 2, mouth.y + mouth.depth, 0, mouth.y);
  ctx.quadraticCurveTo(mouth.halfWidth / 2, mouth.y + mouth.depth, mouth.halfWidth, mouth.y);
  ctx.stroke();
  ctx.restore();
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
  // 轉一圈：cos>0 看到背面、cos<0 看到正面；寬度跟著 |cos| 壓窄，側身那一下最窄
  const turn = rollsVisibly ? Math.cos(rollAngle) : 1;
  const front = turn < 0;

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
    ctx.rotate(sway * A.roll.tiltRad);
    ctx.scale(Math.max(A.roll.minWidth, Math.abs(turn)), 1);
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

  const frontFigure = (): void => {
    drawFrontFigure(ctx, suit, pal, main, sc, o);
    if (isLeader) drawScarf(ctx, true, 0);
  };
  const figure = front ? frontFigure : backFigure;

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

const FRONT_BODY = ellipsePath(A.front.body.x, A.front.body.y, A.front.body.rx, A.front.body.ry);

/**
 * 正面：從斜上方看一隻轉過來面對你的貓。順序：尾巴（繞到一側）→ 身體與肚子 → 前腳 → 耳朵 → 頭 → 臉。
 * 套裝時臉在頭套開口裡（drawFace 的 suited），頭套的耳朵沿用背面的畫法。
 */
function drawFrontFigure(
  ctx: CanvasRenderingContext2D,
  suit: GameSuitId | null,
  pal: (typeof GAME_FUR_PALETTES)[string],
  main: string,
  sc: (typeof GAME_SUIT_BACK)[GameSuitId] | null,
  o: TopDownCatOptions,
): void {
  const F = A.front;
  // 尾巴繞到右邊往上翹（青蛙、兔子沒有長尾）
  if (suit !== 'frog' && suit !== 'bunny') {
    const [fx, fy] = F.tail.from;
    const [cx, cy] = F.tail.ctrl;
    const [tx, ty] = F.tail.to;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(cx, cy, tx, ty);
    ctx.strokeStyle = rimPass ? A.darkRim : LINE;
    ctx.lineWidth = A.tail.width + A.lineOuter * 2 + (rimPass ? A.darkRimExtra * 2 : 0);
    ctx.stroke();
    if (!rimPass) {
      ctx.strokeStyle = sc ? main : pal.patch;
      ctx.lineWidth = A.tail.width;
      ctx.stroke();
    }
  }
  if (suit === 'penguin' && sc) {
    for (const side of [-1, 1]) {
      paint(ctx, ellipsePath(side * (F.body.rx + 1), F.body.y - 1, 4.5, 7.5, side * 0.5), sc.main, false);
    }
  }
  paint(ctx, FRONT_BODY, main, o.dark);
  if (!rimPass) {
    // 肚子：穿套裝是奶油色肚兜，沒穿就是毛色本身（側邊一塊花斑）
    ctx.save();
    ctx.clip(FRONT_BODY);
    if (sc) {
      ctx.fillStyle = F.belly.color;
      ctx.beginPath();
      ctx.ellipse(F.belly.x, F.belly.y, F.belly.rx, F.belly.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      if (suit === 'pajama') {
        ctx.fillStyle = sc.accent;
        ctx.beginPath();
        ctx.arc(0, F.belly.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = F.belly.color;
        ctx.beginPath();
        ctx.arc(1.8, F.belly.y - 1, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (suit === 'cow') {
        ctx.fillStyle = sc.accent;
        ctx.beginPath();
        ctx.ellipse(-11, 8, 5, 4, 0.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (suit === 'tiger') {
        ctx.strokeStyle = sc.accent;
        ctx.lineWidth = 2;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * 15, 6);
          ctx.lineTo(side * 10, 8);
          ctx.stroke();
        }
      }
    } else {
      ctx.fillStyle = pal.patch;
      ctx.beginPath();
      ctx.ellipse(11, 7, 7, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = A.lineOuter;
    ctx.stroke(FRONT_BODY);
  }
  // 前腳（企鵝是黃色腳丫）
  for (const side of [-1, 1]) {
    const color = suit === 'penguin' && sc ? sc.extra : sc ? main : pal.fur;
    paint(ctx, ellipsePath(side * F.paw.x, F.paw.y, F.paw.rx, F.paw.ry), color, o.dark);
  }
  if (suit === 'dino' && sc) {
    // 頭頂背鰭從頭後面探出來
    const fin = new Path2D();
    fin.moveTo(-5, -18);
    fin.quadraticCurveTo(-4, -29, 0, -32);
    fin.quadraticCurveTo(4, -29, 5, -18);
    fin.closePath();
    paint(ctx, fin, sc.accent, o.dark);
  }
  drawEars(ctx, suit, pal, main, sc, o, true);
  paint(ctx, HEAD, main, o.dark);
  if (!rimPass) {
    // 頭套額頭上的紋（老虎）、斑（乳牛）；沒穿套裝就是一側的花斑
    ctx.save();
    ctx.clip(HEAD);
    if (suit === 'tiger' && sc) {
      ctx.strokeStyle = sc.accent;
      ctx.lineWidth = 2.2;
      for (const x of [-5, 0, 5]) {
        ctx.beginPath();
        ctx.moveTo(x, -24);
        ctx.lineTo(x * 0.8, -19);
        ctx.stroke();
      }
    } else if (suit === 'cow' && sc) {
      ctx.fillStyle = sc.accent;
      ctx.beginPath();
      ctx.ellipse(-11, -18, 6, 4.5, -0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (!sc) {
      ctx.fillStyle = pal.patch;
      ctx.beginPath();
      ctx.ellipse(13, -14, 9, 8, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = A.lineOuter;
    ctx.stroke(HEAD);
  }
  if (suit === 'frog' && sc) {
    // 頭頂兩顆眼包，正面看得到黑眼珠
    for (const side of [-1, 1]) {
      paint(ctx, ellipsePath(side * 10, -22, 7.5, 6.5), sc.main, o.dark);
      if (!rimPass) {
        ctx.fillStyle = sc.accent;
        ctx.beginPath();
        ctx.ellipse(side * 10, -22, 4.4, 3.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = sc.extra;
        ctx.beginPath();
        ctx.arc(side * 10, -21.5, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (suit === 'pajama' && sc) {
    paint(ctx, ellipsePath(0, -25, 3.6, 3.6), sc.accent, o.dark);
  }
  if (!rimPass) drawFace(ctx, pal, sc !== null, 1, 0);
}
