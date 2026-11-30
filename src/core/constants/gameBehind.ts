// 背後視角模式（試玩，ADR 0028）的背影小貓與透視投影常數。俯視模式的小貓用 App 的 CatBody（GAME_SQUAD_ART，ADR 0027），
// 背後視角從後面看，要另外一套背影；畫法在 src/ui/game/catSprite.ts、投影在 src/ui/game/rendererBehind.ts。
import type { GameSuitId } from '../types';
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
  /** 路兩邊的景物：每隔多遠一棵（引擎單位）、放在哪幾條 x 上、畫多大（俯視的景物本來就小，背後視角要放大才像路樹） */
  props: { spacing: 90, sideX: [-150, -10, 370, 510] as const, scale: 2 },
  sky: { light: ['#bfe7ff', '#eaf7ff'], dark: ['#141c2e', '#2a3550'] },
  /** 地平線附近的霧：從地平線往下多高漸漸看清楚 */
  fogPx: 46,
} as const;
