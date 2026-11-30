// SSOT：圖卡小遊戲「貓咪史萊姆奪回戰」的數值、場景色票、毛色表與套裝武器規格（ADR 0026）。
import type { GameBiomeId, GameSuitId, ItemId, Outfit } from '../types';

/** 邏輯戰場座標系（與實際螢幕寬高比無關，畫面依此等比縮放） */
export const GAME_VIEW = {
  width: 360,
  height: 560,
} as const;

/** 繪本貼紙風統一暖深棕描邊色 */
export const GAME_LINE_COLOR = '#4a3222';

export const GAME_PLAYER = {
  startX: 180,
  /** 起點：領隊加兩排跟隨（每排 +22）都要在底部任務卡上緣（≈ height − marginBottom）之上 */
  startY: 404,
  marginX: 34,
  marginTop: 84,
  /** 領隊最低能到哪：底部任務卡蓋住的高度；跟隨貓的預設隊形也不低於這條線 */
  marginBottom: 94,
  radius: 20,
  maxCats: 5,
  trailCapacity: 120,
  trailGap: 14,
  invulnMs: 1400,
  /** 觸控拖曳時小貓往手指上方偏一點，不會被大拇指蓋住 */
  touchLiftY: 44,
  keySpeed: 295,
  /** 頂視小貓在邏輯座標裡的繪製縮放比例（1＝約 56px 寬，占場寬約 16%） */
  leadScale: 1.08,
  /** 保留跟隨貓的套裝細節，以略放大領隊拉開尺寸差 */
  optionScale: 0.91,
} as const;

const ROLL_DURATION_MS = 360;
const ROLL_STAGGER_MS = 18;
const ROLL_FOLLOW_THROUGH_MS = ROLL_STAGGER_MS * (GAME_PLAYER.maxCats - 1);

export const GAME_ROLL = {
  durationMs: ROLL_DURATION_MS,
  staggerMs: ROLL_STAGGER_MS,
  followThroughMs: ROLL_FOLLOW_THROUGH_MS,
  sequenceMs: ROLL_DURATION_MS + ROLL_FOLLOW_THROUGH_MS,
  cooldownMs: 800,
  key: 'x',
  tapMaxMs: 220,
  doubleTapMs: 280,
  tapSlopPx: 9,
  doubleTapSlopPx: 34,
} as const;

export interface GameBiomePalette {
  bg: string;
  tile: string;
  lane: string;
  path: string;
  pathShade: string;
  border: string;
  borderHi: string;
  accent: string;
  accent2: string;
}

export interface GameBiomeSpec {
  id: GameBiomeId;
  name: string;
  light: GameBiomePalette;
  dark: GameBiomePalette;
}

export const GAME_BIOMES: readonly GameBiomeSpec[] = [
  {
    id: 'meadow',
    name: '翠綠草原',
    light: {
      bg: '#9fe070',
      tile: '#8fd462',
      lane: '#b9eb8c',
      path: '#f3e0bb',
      pathShade: '#d8be90',
      border: '#5faf69',
      borderHi: '#80ce86',
      accent: '#ff96b2',
      accent2: '#ffe57a',
    },
    dark: {
      bg: '#2c5c3e',
      tile: '#244e34',
      lane: '#356d49',
      path: '#8c7856',
      pathShade: '#69583c',
      border: '#1c402a',
      borderHi: '#2a5a3c',
      accent: '#ff9eb8',
      accent2: '#ffe27a',
    },
  },
  {
    id: 'snow',
    name: '飄雪冰原',
    light: {
      bg: '#daf2ff',
      tile: '#c8e8fa',
      lane: '#eef9ff',
      path: '#ffffff',
      pathShade: '#b8d9ef',
      border: '#6aa9d4',
      borderHi: '#95caf0',
      accent: '#5caae6',
      accent2: '#ffd86b',
    },
    dark: {
      bg: '#234263',
      tile: '#1c3754',
      lane: '#2c5178',
      path: '#8db4d4',
      pathShade: '#658cad',
      border: '#172d47',
      borderHi: '#24446b',
      accent: '#8cd0ff',
      accent2: '#ffe38c',
    },
  },
  {
    id: 'cavern',
    name: '水晶洞窟',
    light: {
      bg: '#d9ccf6',
      tile: '#c9b8ec',
      lane: '#eae2fc',
      path: '#f6f1fd',
      pathShade: '#baa8e0',
      border: '#7d66b8',
      borderHi: '#9e88d9',
      accent: '#ff8fd8',
      accent2: '#7ce8ff',
    },
    dark: {
      bg: '#2d2552',
      tile: '#251e45',
      lane: '#393066',
      path: '#6b5da1',
      pathShade: '#50447d',
      border: '#1c1638',
      borderHi: '#2c2454',
      accent: '#ff9ee0',
      accent2: '#87e9ff',
    },
  },
  {
    id: 'forest',
    name: '迷霧密林',
    light: {
      bg: '#8dd896',
      tile: '#7ccb85',
      lane: '#aee6b2',
      path: '#efe0be',
      pathShade: '#cfb88a',
      border: '#4d9d6b',
      borderHi: '#6cbd88',
      accent: '#f06e63',
      accent2: '#ffe680',
    },
    dark: {
      bg: '#214d3b',
      tile: '#1b4031',
      lane: '#295e48',
      path: '#7d6e52',
      pathShade: '#5c503a',
      border: '#143326',
      borderHi: '#1f4a38',
      accent: '#ff877c',
      accent2: '#ffe88c',
    },
  },
  {
    id: 'ruins',
    name: '古老遺跡',
    light: {
      bg: '#f5e0b0',
      tile: '#ebd29b',
      lane: '#fbf0ce',
      path: '#fff8e6',
      pathShade: '#d8bd88',
      border: '#c79458',
      borderHi: '#e3b377',
      accent: '#54b4c9',
      accent2: '#ff9666',
    },
    dark: {
      bg: '#4e3c28',
      tile: '#413221',
      lane: '#5e4830',
      path: '#947c58',
      pathShade: '#705c3f',
      border: '#332619',
      borderHi: '#4a3724',
      accent: '#73d4e8',
      accent2: '#ffad85',
    },
  },
] as const;

export interface GameSuitSpec {
  id: GameSuitId;
  name: string;
  weaponName: string;
  badge: string;
  accent: string;
  outfit: Outfit;
  fireMs: number;
  bulletSpeed: number;
  damage: number;
}

export const GAME_SUITS: readonly GameSuitSpec[] = [
  {
    id: 'dino',
    name: '恐龍裝',
    weaponName: '烈焰雷射',
    badge: '🔥',
    accent: '#ef6345',
    outfit: { 'head-top': 'dino-hood', body: 'dino-suit', 'face-low': 'fire-breath' },
    fireMs: 245,
    bulletSpeed: 545,
    damage: 1.55,
  },
  {
    id: 'cow',
    name: '乳牛裝',
    weaponName: '迴旋大斧',
    badge: '🪓',
    accent: '#9a7456',
    outfit: { 'head-top': 'cow-hood', body: 'cow-suit', 'face-low': 'grass-stalk' },
    fireMs: 350,
    bulletSpeed: 395,
    damage: 2.35,
  },
  {
    id: 'tiger',
    name: '老虎裝',
    weaponName: '虎爪散彈',
    badge: '⚡',
    accent: '#f59f3d',
    outfit: { 'head-top': 'tiger-hood', body: 'tiger-suit', 'face-low': 'tiger-fang' },
    fireMs: 265,
    bulletSpeed: 505,
    damage: 1.0,
  },
  {
    id: 'frog',
    name: '青蛙裝',
    weaponName: '追蹤泡泡',
    badge: '🫧',
    accent: '#59bf7d',
    outfit: { 'head-top': 'frog-hood', body: 'frog-suit', 'face-low': 'frog-bubble' },
    fireMs: 300,
    bulletSpeed: 345,
    damage: 1.35,
  },
  {
    id: 'penguin',
    name: '企鵝裝',
    weaponName: '冷凍冰錐',
    badge: '❄️',
    accent: '#5bb2eb',
    outfit: { 'head-top': 'penguin-hood', body: 'penguin-suit', 'face-low': 'popsicle' },
    fireMs: 220,
    bulletSpeed: 560,
    damage: 1.1,
  },
  {
    id: 'bunny',
    name: '兔子裝',
    weaponName: '巨型紅蘿蔔',
    badge: '🥕',
    accent: '#f58442',
    outfit: { 'head-top': 'bunny-hood', body: 'bunny-suit', 'face-low': 'carrot' },
    fireMs: 200,
    bulletSpeed: 570,
    damage: 1.25,
  },
  {
    id: 'pajama',
    name: '連身睡衣',
    weaponName: 'Zzz 波動環',
    badge: '💫',
    accent: '#9882de',
    outfit: { 'head-top': 'pajama-hood', body: 'pajama-suit', 'face-low': 'pacifier' },
    fireMs: 330,
    bulletSpeed: 385,
    damage: 1.4,
  },
] as const;

export const GAME_SUIT_MAP: Readonly<Record<GameSuitId, GameSuitSpec>> = Object.fromEntries(
  GAME_SUITS.map((s) => [s.id, s]),
) as Record<GameSuitId, GameSuitSpec>;

export const GAME_BASIC_WEAPON = {
  name: '肉球彈',
  fireMs: 265,
  bulletSpeed: 495,
  damage: 1.0,
  maxLevel: 3,
} as const;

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

/** 場內特效與粒子語意色（由常數集中管理，不散落於引擎模擬函式） */
export const GAME_EFFECT_COLORS = {
  coin: '#ffd54a',
  bulletHit: '#ffe066',
  /** 開火口的小閃光 */
  muzzle: '#fffbe0',
  berryPop: '#ff96b8',
  slimePop: '#7be0ad',
  leaderClear: '#ffe07a',
  playerHit: '#ffc2cf',
  enemyShotFill: '#e6496b',
  enemyShotShine: '#ffbfd0',
  enemyShotDarkRim: '#ffd6e2',
} as const;

/**
 * 打擊與受擊手感（hit feedback）。依據：Vlambeer「The Art of Screenshake」、
 * Juice it or lose it；射擊遊戲子彈很密，所以小怪只閃白＋擠壓＋碎片，
 * 停頓（hitstop）與畫面閃光只留給打倒隊長、王與自己被打到。
 */
export const GAME_JUICE = {
  /** 打擊停頓：整個戰場凍住的毫秒數（太短看不出、太長像卡頓，常見 40～160） */
  hitstopMs: { eliteKill: 70, bossKill: 160, playerHit: 90 },
  /**
   * 被子彈打中往後退幾 px。隊長和王不退：牠們在定位高度以上只會往下走、不左右移，被連續打退會卡住。
   * 小怪在 knockbackMinY 以上也不退，免得被推回畫面上緣的淡入區（renderer 在 y≈72 以上把敵人畫淡）。
   */
  knockbackPx: { minion: 3, elite: 0, boss: 0 },
  knockbackMinY: 110,
  /** 被打中時橫向撐開、縱向壓扁的比例（跟著 GAME_PACING.flashMs 縮回） */
  hitSquash: 0.18,
  /** 子彈命中點的星形火花 */
  impactStar: { lifeMs: 130, size: 9 },
  impactSparks: 3,
  /** 史萊姆被打爆：火花、往下掉的黏液滴、擴散圈 */
  splat: {
    sparks: 8,
    drops: 5,
    dropGravity: 520,
    ringSize: 18,
    /** 隊長與王的碎片倍數 */
    eliteScale: 1.6,
    bossScale: 2.4,
  },
  /** 全畫面閃光（alpha 是最亮那一刻；reduced-motion 時減半） */
  screenFlash: {
    /** 被打到只紅四周（vignette），中間的貓和子彈保持看得清楚 */
    playerHit: { ms: 220, color: '#ff4f7b', alpha: 0.36, vignette: true },
    eliteKill: { ms: 140, color: '#fff6c8', alpha: 0.22, vignette: false },
    bossKill: { ms: 320, color: '#ffffff', alpha: 0.6, vignette: false },
  },
  /** 開火時貓頭上的小閃光 */
  muzzleMs: 70,
  /** 受傷一開始領隊外圈的奶油色護邊淡出毫秒數（無敵期間貓本體一律不透明，docs/plans/game-art.md §3） */
  hurtRimMs: 180,
} as const;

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

/**
 * 地貌降階（docs/plans/game-art.md §4）：背景退成襯底，貓、敵人、子彈先被看到。
 * 混色比例是「往 tile／lane 色走多少」，0＝跟底色一樣、1＝原色。
 */
export const GAME_SCENERY_ART = {
  tileMix: 0.2,
  laneMix: 0.55,
  /** 路上的踏石只留淡淡的形狀 */
  stoneAlpha: 0.5,
} as const;

/** 史萊姆的果凍感（docs/plans/game-art.md §4）：底側深一點的色帶、單枚大高光 */
export const GAME_MONSTER_ART = {
  bottomBand: { color: 'rgba(60, 30, 40, 0.18)', heightK: 0.32 },
  highlight: { color: 'rgba(255, 255, 255, 0.7)', xK: -0.36, yK: -0.42, rxK: 0.24, ryK: 0.13 },
  crown: { gold: '#ffd447', gem: '#ff5a7a', lobeK: 0.2 },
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

/** 援軍小貓（若家裡還沒領養滿 5 隻）預設毛色 */
export const GAME_DEFAULT_FURS: readonly (ItemId | undefined)[] = [
  undefined,
  'fur-orange',
  'fur-milktea',
  'fur-calico',
  'fur-gray',
];

export const GAME_PACING = {
  maxDtMs: 50,
  scrollSpeed: 54,
  fragmentGuardMs: 700,
  fragmentContinueInvulnMs: 900,
  playerHitRadiusFactor: 0.72,
  minionBaseHp: 2,
  minionWaveHpScale: 0.6,
  minionBaseCount: 5,
  minionPerWave: 1,
  minionSpawnMs: 740,
  minionMarginX: 26,
  minionBaseSpeed: 66,
  minionWaveSpeed: 5,
  minionRadius: 20,
  eliteRadius: 29,
  bossRadius: 44,
  eliteBaseHp: 14,
  elitePerWaveHp: 4,
  bossBaseHp: 38,
  bossPerWaveHp: 6,
  capsuleDropMinionChance: 0.34,
  /** 第一波前幾隻一定先掉一件套裝，讓玩家立刻體驗變身與切換武器 */
  firstWaveGuaranteedKill: 2,
  scrollMagnetDelayMs: 350,
  scrollMagnetSpeed: 420,
  scrollDropSpeed: 56,
  pickupRadius: 24,
  capsuleSpeed: 88,
  slowFactor: 0.45,
  slowDurationMs: 2200,
  flashMs: 95,
  hitShakeMs: 240,
  hitShakeMag: 5,
  eliteShakeMs: 200,
  eliteShakeMag: 4,
  bossShakeMs: 380,
  bossShakeMag: 7,
  bannerDurationMs: 2100,
} as const;

/** 實體上限、離屏圖塊快取容量與通關閱讀步驟時間（確保長時間遊玩不卡頓、不跳過完整圖卡閱讀） */
export const GAME_LIMITS = {
  maxBullets: 90,
  maxEnemyShots: 36,
  maxParticles: 70,
  maxPickups: 12,
  maxEnemies: 18,
  spriteCacheMaxEntries: 48,
  bossClearMs: 1100,
  victoryReadMinMs: 1200,
} as const;
