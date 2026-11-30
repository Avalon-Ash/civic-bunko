// 背後視角（ADR 0028）的背影小貓、透視投影與場景常數。俯視模式的小貓用 App 的 CatBody（GAME_SQUAD_ART，ADR 0027），
// 背後視角從後面看，要另外一套背影；畫法在 src/ui/game/catSprite.ts、投影在 src/ui/game/rendererBehind.ts。
import type { GameBehindBackdrop, GameBehindPropKind, GameBiomeId, GameSuitId } from '../types';
import { GAME_PLAYER } from './game';

export interface GameFurPalette {
  fur: string;
  patch: string;
  ear: string;
  lightFaceInk?: boolean;
}

/** 對照 src/theme.css 的小貓毛色，供 Canvas 頂視小貓使用 */
export const GAME_FUR_PALETTES: Readonly<Record<string, GameFurPalette>> = {
  default: { fur: '#fffdf9', patch: '#c9ad94', ear: '#f3c3c4' },
  'fur-orange': { fur: '#ffe2bf', patch: '#ef9f55', ear: '#f3c3c4' },
  'fur-gray': { fur: '#eceae8', patch: '#9d9894', ear: '#f3c3c4' },
  'fur-black': { fur: '#4b4249', patch: '#2e282d', ear: '#a96a7b', lightFaceInk: true },
  'fur-gold': { fur: '#ffe993', patch: '#f0b93c', ear: '#f3c3c4' },
  'fur-milktea': { fur: '#ebd7c1', patch: '#bc926b', ear: '#f3c3c4' },
  'fur-tabby': { fur: '#dfa973', patch: '#7d4c28', ear: '#f3c3c4' },
  'fur-silver': { fur: '#d7dde3', patch: '#555f6b', ear: '#f3c3c4' },
  'fur-tuxedo': { fur: '#4b4249', patch: '#fffdf9', ear: '#a96a7b', lightFaceInk: true },
  'fur-calico': { fur: '#fffdf9', patch: '#ef9f55', ear: '#f3c3c4' },
  'fur-siamese': { fur: '#f7ebd7', patch: '#6b4b3a', ear: '#c8968f' },
};

/**
 * 戰場上的俯視小貓（從斜後上方看、往畫面上方跑）：尺寸、線寬、步態都在這裡。
 * 規格在 docs/plans/game-art.md §3；座標以每隻貓的位置為原點、+y 朝下，再乘 GAME_PLAYER 的 lead／optionScale。
 */
export const GAME_CAT_ART = {
  lineOuter: 2.4,
  lineInner: 1.2,
  /** 深色模式在深色外線外再描一圈淺色護邊，暗色套裝才浮得出來 */
  darkRim: '#f4e9dc',
  darkRimExtra: 2,
  shadow: { x: 0, y: 19, rx: 19, ry: 5, color: 'rgba(42, 32, 24, 0.16)' },
  head: { x: 0, y: -9, rx: 20, ry: 15 },
  body: { x: 0, y: 6, rx: 17, ry: 13 },
  /** 只露兩隻後腳 */
  foot: { x: 11.5, y: 17, r: 5 },
  /** 耳朵三點（右邊；左邊鏡像）：耳根內、耳尖、耳根外 */
  ear: { inner: [9, -16], tip: [16, -27], outer: [21, -13] },
  tail: { from: [0, 14], ctrl: [3, 25], to: [10, 27], width: 6 },
  /** 跑姿：後腳一前一後交替（footPx）、往外踢（footOutPx），尾尖左右 */
  gait: { periodMs: 360, staggerMs: 60, footPx: 2.5, footOutPx: 1.5, tailPx: 3, bobPx: 1 },
  highlight: 'rgba(255, 255, 255, 0.6)',
  hurtRim: '#fff3d6',
  hurtRimWidth: 6,
  sweat: '#8ad4ff',
  /** 領隊前方兩側的實心翼標，避開隊員臉與套裝紋樣 */
  /**
   * 領隊的記號：脖子上的紅色小領巾（背面看得到結和兩條飄帶，正面是下巴下的結）。
   * 2026-11-30 使用者說翼標像蝙蝠、嚇人，改成領巾。
   */
  scarf: { color: '#e8576b', shade: '#c4405a', y: 5, halfWidth: 13, band: 3.6, tailLen: 7 },
  /** 正面（翻滾轉到正面時）：臉在頭的下半，臉的大小比背影上的舊版大一點才看得清 */
  face: {
    opening: { y: -6, rx: 14.5, ry: 10.8 },
    eye: { x: 6.4, y: -2.2, r: 2.2, shineR: 0.8, shineOffset: 0.6 },
    cheek: { x: 10.2, y: 1.8, rx: 3, ry: 1.9 },
    mouth: { halfWidth: 3.6, y: 1.6, depth: 3.1, lineWidth: 1.45 },
    inkOnDark: '#f7e6d5',
  },
  /** 正面的身體：下巴下露出兩隻前腳、肚子、尾巴繞到一側 */
  front: {
    body: { x: 0, y: 9, rx: 15, ry: 11 },
    belly: { x: 0, y: 11, rx: 8.5, ry: 7.5, color: '#fff7e6' },
    paw: { x: 6, y: 18, rx: 4.6, ry: 3.6 },
    tail: { from: [10, 14], ctrl: [22, 14], to: [20, 2] },
  },
  /**
   * 翻滾＝原地小跳一下、轉一圈：背影 → 側身（壓窄）→ 正面 → 側身 → 背影。
   * 寬度＝|cos(轉的角度)|，不低於 minWidth；cos<0 那半圈換畫正面（另外畫的，不是把臉貼在背影上）。
   */
  roll: {
    /** 側身最窄只壓到一半寬，不會變成一根細條 */
    minWidth: 0.5,
    /** 轉身的節奏：越大越快帶過側身、在背面與正面停留越久（0＝等速） */
    ease: 0.35,
    tiltRad: 0.1,
    liftPx: 8,
    swayPx: 2,
    flashMs: 110,
    flashWidth: 2.2,
    flashColor: '#f5ebd5',
  },
} as const;

/** 套裝的背影配色：顏色照衣櫥 KIGURUMI（src/ui/kit/wardrobe/art.tsx）同一組 theme.css 色票 */
export interface GameSuitBackColors {
  main: string;
  shade: string;
  /** 第一眼辨認的特徵色（背鰭、斑、紋、月亮…） */
  accent: string;
  /** 第二特徵色（角、腳尖、絨尾…） */
  extra: string;
}

export const GAME_SUIT_BACK: Readonly<Record<GameSuitId, GameSuitBackColors>> = {
  dino: { main: '#8ccf86', shade: '#6cb468', accent: '#f6c94e', extra: '#c4ebd3' },
  cow: { main: '#fff7e6', shade: '#eadcc4', accent: '#3c3445', extra: '#f3dca0' },
  tiger: { main: '#f5a24b', shade: '#df8a33', accent: '#3c3445', extra: '#fff7e6' },
  frog: { main: '#c3e36e', shade: '#a6c955', accent: '#fffdf9', extra: '#3c3445' },
  penguin: { main: '#3b4a7a', shade: '#2e3b63', accent: '#fff7e6', extra: '#f6c94e' },
  bunny: { main: '#ffd0da', shade: '#f2b6c4', accent: '#fff7e6', extra: '#ffffff' },
  pajama: { main: '#cdb6ee', shade: '#b39ade', accent: '#f6c94e', extra: '#fff7e6' },
};

/**
 * 背後視角的透視投影：引擎照舊是 360×560 的平面（y 小＝前方遠處），畫的時候把「離玩家平面多遠」換成縮放與高度。
 * 縮放 s = camBack ÷ (camBack + 距離)；玩家那一排 s＝1、畫在 playerScreenY；越遠越小、越靠近地平線 horizonY。
 * 魂斗羅 FC 的基地關是預先畫好的透視走廊、敵人只站固定幾個點；這裡比較像《太空哈利》依遠近縮放（研究見 HANDOFF）。
 */
export const GAME_BEHIND = {
  /** 玩家固定在哪一條（引擎 y）；背後視角只左右移動，就停在起點那一排 */
  playerY: GAME_PLAYER.startY,
  horizonY: 150,
  playerScreenY: 438,
  /** 鏡頭在玩家後面多遠（引擎單位）：越小透視越強 */
  camBack: 120,
  /** 比這更近鏡頭就不畫（引擎單位） */
  nearClip: 40,
  /** 地板最遠畫到哪（引擎 y），再遠就是霧 */
  farY: -640,
  tile: 40,
  /** 地板的左右範圍（引擎 x），近處比畫面寬 */
  floorMinX: -440,
  floorMaxX: 800,
  /** 中間跑道 */
  lane: { minX: 132, maxX: 228 },
  /** 子彈、膠囊、敵彈離地多高（引擎單位，畫的時候往上抬） */
  elevation: { bullet: 20, enemyShot: 16, pickup: 14, particle: 10 },
  /** 跟隨小貓在畫面上的深度壓縮：引擎裡排在領隊後面（y 大），畫的時候只往鏡頭靠一點，才不會蓋住領隊 */
  followerDepthK: 0.25,
  /**
   * 路兩邊的景物（側面畫法）：每隔 spacing 一排，每排左右各有內外兩格，
   * 每格有 presence 的機率放一個，x 在 bands 範圍內錯開，大小在 sizeRange 內變化
   */
  props: {
    spacing: 64,
    bands: [
      [-320, -150],
      [-90, 60],
      [300, 450],
      [510, 680],
    ] as const,
    presence: 0.82,
    /** 離跑道（含路肩）至少多遠才放景物（跑酷的跑道比較寬） */
    laneClear: 16,
    sizeRange: [0.7, 1.45] as const,
    /** 每格再往跑道方向或外側隨機挪多少（引擎單位），左右才不會對稱成兩列 */
    jitterY: 30,
    /** 太靠近鏡頭（縮放×大小超過 maxScale）就不畫，免得貼著畫面邊緣的大樹搶走視線 */
    maxScale: 2.1,
  },
  /** 地面小東西（草叢、小花、石子）：每隔 spacing 一排、每排幾個、畫多大；太遠（縮放小於 minScale）就不畫 */
  scatter: { spacing: 22, perRow: 5, size: 0.72, minScale: 0.2, laneGap: 14 },
  /** 跑道兩側一深一淺的路肩條紋（OutRun 那種），寬度（引擎單位） */
  rumbleWidth: 10,
  /** 路肩兩色：深的往描邊色混、淺的往白色混（夜裡少混一點），兩色才拉得開（盲評兩輪都說草原、森林、遺跡太淡） */
  rumble: { darkMix: 0.3, lightMix: 0.6, lightMixDark: 0.25 },
  /** 路面與路肩每一段條紋多長（引擎單位）；比地板格子短，近處才看得到好幾段在往前跑 */
  stripeLen: 20,
  /** 跑道路面：每格一深一淺交錯的混色量（往 pathShade 混） */
  laneStripeMix: 0.28,
  /** 地平線附近的霧：從地平線往下多高漸漸看清楚；霧色是天空底色往地面色混 fogMix（太白會像一條帶子） */
  fogPx: 40,
  fogMix: 0.45,
  /** 地平線剪影：遠、近兩層的最高高度（px）與跟著領隊左右移動的視差係數 */
  backdrop: { farPx: 54, nearPx: 34, farParallax: 0.06, nearParallax: 0.14, step: 4, rimPx: 1.6, rimMix: 0.5 },
  /** 天空：太陽、月亮位置，雲與星星的數量 */
  sky: {
    sun: { x: 286, y: 54, r: 17, glow: 40 },
    moon: { x: 290, y: 50, r: 13, bite: 0.55 },
    clouds: 4,
    cloudSpeed: 0.006,
    stars: 36,
    twinkleRate: 0.004,
  },
  /** 洞窟頂的岩層與鐘乳石（px） */
  ceiling: { basePx: 26, dripPx: 46, period: 22 },
} as const;

interface LightDark {
  light: string;
  dark: string;
}

/** 背後視角各地貌的天空、剪影、景物配色與種類。景物的花、果實用地貌色票的 accent／accent2 */
export interface GameBehindBiomeArt {
  sky: { light: readonly [string, string]; dark: readonly [string, string] };
  backdrop: GameBehindBackdrop;
  far: LightDark;
  near: LightDark;
  /** 山頂的雪、松樹頂的雪 */
  snow?: LightDark;
  /** 洞窟頂（有才畫，也不畫太陽與雲） */
  ceiling?: LightDark;
  foliage: LightDark;
  foliageHi: LightDark;
  stone: LightDark;
  stoneHi: LightDark;
  /** 路邊景物與地面小東西的種類；同一種寫越多次越常出現 */
  props: readonly GameBehindPropKind[];
  scatter: readonly GameBehindPropKind[];
}

export const GAME_BEHIND_TRUNK: LightDark = { light: '#a8774f', dark: '#6e4c33' };

export const GAME_BEHIND_BIOMES: Readonly<Record<GameBiomeId, GameBehindBiomeArt>> = {
  meadow: {
    sky: { light: ['#8fd3ff', '#e2f5ff'], dark: ['#121b36', '#30426b'] },
    backdrop: 'hills',
    far: { light: '#b9e0a6', dark: '#38566a' },
    near: { light: '#86c96f', dark: '#1a3a28' },
    foliage: { light: '#5fbf6a', dark: '#2f7a4a' },
    foliageHi: { light: '#8fdc7f', dark: '#4a9a60' },
    stone: { light: '#d8d2c4', dark: '#6f6a60' },
    stoneHi: { light: '#f0ece2', dark: '#8d887c' },
    props: ['tree', 'tree', 'tree', 'bush', 'bush', 'stump'],
    scatter: ['flower', 'flower', 'tuft', 'tuft', 'rock'],
  },
  snow: {
    sky: { light: ['#a9d6f5', '#f2faff'], dark: ['#0f1730', '#2a3962'] },
    backdrop: 'peaks',
    far: { light: '#c3d7ec', dark: '#34486f' },
    near: { light: '#92b6d8', dark: '#283a5f' },
    snow: { light: '#ffffff', dark: '#d2e2f4' },
    foliage: { light: '#4f9f93', dark: '#2c5f63' },
    foliageHi: { light: '#7cc4b4', dark: '#467f80' },
    stone: { light: '#c6d4e2', dark: '#4f5f78' },
    stoneHi: { light: '#eef4fa', dark: '#6b7c96' },
    props: ['pine', 'pine', 'pine', 'crystal', 'rock'],
    scatter: ['rock', 'tuft', 'crystal'],
  },
  cavern: {
    sky: { light: ['#6f5caa', '#c7b8ee'], dark: ['#0f0b20', '#2a2150'] },
    backdrop: 'crystals',
    far: { light: '#c0b0ec', dark: '#463c86' },
    near: { light: '#9c86d8', dark: '#2f2762' },
    ceiling: { light: '#3a2d68', dark: '#0b0818' },
    foliage: { light: '#8e78cc', dark: '#4a3c86' },
    foliageHi: { light: '#b7a4ec', dark: '#6a5aaa' },
    stone: { light: '#a79cc8', dark: '#4b4275' },
    stoneHi: { light: '#cbc2e6', dark: '#655b94' },
    props: ['crystal', 'crystal', 'stalagmite', 'stalagmite', 'mushroom'],
    scatter: ['rock', 'mushroom', 'crystal'],
  },
  forest: {
    sky: { light: ['#9fd9c4', '#e8f8ee'], dark: ['#0e1d1a', '#264238'] },
    backdrop: 'treeline',
    far: { light: '#8cc99a', dark: '#2f5a50' },
    near: { light: '#549f6b', dark: '#122a20' },
    foliage: { light: '#3f9a5c', dark: '#1f5a3a' },
    foliageHi: { light: '#69bf7a', dark: '#2f7a50' },
    stone: { light: '#c9c4b0', dark: '#5b5a4c' },
    stoneHi: { light: '#e6e2d2', dark: '#77756a' },
    props: ['pine', 'pine', 'tree', 'tree', 'mushroom', 'stump'],
    scatter: ['tuft', 'tuft', 'mushroom', 'flower'],
  },
  ruins: {
    sky: { light: ['#ffcf9a', '#fff2da'], dark: ['#1b1530', '#4a3550'] },
    backdrop: 'mesa',
    far: { light: '#ecc99c', dark: '#5e4656' },
    near: { light: '#d6a979', dark: '#2a1f1a' },
    foliage: { light: '#9fbf5f', dark: '#5a6a35' },
    foliageHi: { light: '#c4dc80', dark: '#77894a' },
    stone: { light: '#ecd3a4', dark: '#7a6447' },
    stoneHi: { light: '#fbecc9', dark: '#957d5c' },
    props: ['pillar', 'pillar', 'brokenPillar', 'brazier', 'rock', 'tuft'],
    scatter: ['tuft', 'rock', 'rock'],
  },
};
