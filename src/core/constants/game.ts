// SSOT：圖卡小遊戲「貓咪史萊姆奪回戰」的數值、場景色票、毛色表與套裝武器規格（ADR 0026）。
import type { GameBiomeId, GamePlayId, GameSuitId, ItemId, Outfit } from '../types';

/** 邏輯戰場座標系（與實際螢幕寬高比無關，畫面依此等比縮放） */
export const GAME_VIEW = {
  width: 360,
  height: 560,
} as const;

/**
 * 玩法表（ADR 0030）：抽玩法的唯一入口 pickPlay（src/game/plays.ts）只讀這張表。
 * weight＝抽中比重（相對值）；這張卡玩不了的玩法（例如沒題目）不參加抽籤。
 * 加新玩法：GamePlayId 加一個值 → 這裡加一列 → tsc 會指出 plays.ts 的 PLAY_AVAILABLE 與 UI 的 PLAY_COMPONENTS 要補。
 */
export interface GamePlaySpec {
  name: string;
  weight: number;
}
export const GAME_PLAYS: Readonly<Record<GamePlayId, GamePlaySpec>> = {
  shooter: { name: '史萊姆射擊', weight: 2 },
  shooterBehind: { name: '背後視角射擊', weight: 1 },
  whack: { name: '打地鼠', weight: 2 },
  runner: { name: '跑酷選答案', weight: 2 },
};

/**
 * 打地鼠、跑酷的出題上限（src/game/quiz.ts）。題目只來自兩處：官方考古題（StudyCard.questions）
 * 與卡片原文機械產生（「這句是哪一層」「哪些詞屬於這一層」），不自己編錯誤敘述。
 */
export const GAME_QUIZ = {
  /** 官方題的題幹超過這個字數就不出（2026-11-30 量：中位數 25、九成 69、最長 301） */
  maxStemChars: 90,
  /** 一關跑酷最多幾道門（題） */
  runnerGates: 6,
  /** 跑酷至少要湊得到幾題才玩得了 */
  minRunnerGates: 3,
  /** 卡片題：一句話最多幾個字（太長的句子跳過） */
  maxLineChars: 46,
  /** 打地鼠：每回合最多幾個目標詞、幾個干擾詞；干擾詞不到 minDecoys 的那一層跳過 */
  whackTargets: 4,
  whackDecoys: 6,
  minDecoys: 2,
  /** 打地鼠至少要幾回合才玩得了 */
  minWhackRounds: 2,
} as const;

/** 打地鼠（src/game/whack.ts）：洞的排列、回合時間、冒出來的節奏。時間單位 ms */
export const GAME_WHACK = {
  cols: 3,
  rows: 3,
  /** 一回合最長多久；這層的詞都打到就提早結束 */
  roundMs: 26000,
  /** 多久冒一隻（同時最多 maxUp 隻） */
  spawnEveryMs: 650,
  maxUp: 3,
  /** 冒出來待多久：基本 baseUpMs，每個字多 perCharMs，上限 maxUpMs（字多要讀久一點） */
  baseUpMs: 1700,
  perCharMs: 110,
  maxUpMs: 3300,
  /** 冒出來時是「要打的」機率（還沒打到的詞優先） */
  targetChance: 0.55,
  /** 冒出、縮回動畫多久；被打到後停留多久再消失 */
  popMs: 180,
  hitShowMs: 520,
} as const;

/** 跑酷選答案（src/game/runner.ts）：背後視角的跑道上，門從地平線靠近，跑進哪一道門就是選哪個。單位：引擎座標、ms */
export const GAME_RUNNER = {
  /** 相鄰兩道門（跑道）的中心距離；最多 maxLanes 道 */
  laneGap: 62,
  maxLanes: 5,
  /** 跑道比最外側的門再寬多少 */
  roadPad: 20,
  /** 門從多遠出現（引擎單位，等於背後視角看得到的最遠處到玩家） */
  spawnDistance: 1040,
  /** 門靠近要花多久：基本 baseReadMs，題目加選項每個字多 perCharMs，夾在 min／max 之間 */
  baseReadMs: 5000,
  perCharMs: 110,
  minReadMs: 7000,
  maxReadMs: 17000,
  /** 答完到下一道門出現之間（顯示對錯、正解） */
  feedbackMs: 2200,
  /** 答完那段路跑多快（引擎單位／秒） */
  cruiseSpeed: 160,
  /** 小貓換跑道的速度（引擎單位／秒） */
  moveSpeed: 520,
  /** 答對加一隻貓跟著跑，最多 maxCats 隻 */
  maxCats: 5,
  /** 每道門的顏色（A、B、C、D、E），選項面板用同一組 */
  laneColors: ['#ff9eb5', '#8fd3ff', '#ffe17a', '#a8e6a1', '#d3b8ff'],
  laneLetters: ['A', 'B', 'C', 'D', 'E'],
  /** 選項都不超過這麼多字時，面板排成兩欄（矮一點，跑道才看得到） */
  shortOptionChars: 8,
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
  /** 領隊與子機畫多大（GAME_SQUAD_ART.baseWidth 的倍數） */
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

/** 恐龍裝 Lv.2–3 的雷射光柱（視覺特效；碰撞仍是引擎的貫穿火焰彈）。俯視與背後視角共用 */
export const GAME_DINO_LASER = {
  minLevel: 2,
  /** 半寬（邏輯 px）：外光暈、中層、白色核心；外光暈再加 ±pulseAmp 的脈動 */
  halfWidth: { 2: { outer: 10, mid: 6, core: 3 }, 3: { outer: 13, mid: 8, core: 4 } },
  pulseAmp: 1.5,
  pulseRate: 0.03,
  color: {
    2: { glow: 'rgba(255, 118, 48, 0.36)', mid: '#ff8c42', ring: 'rgba(255, 224, 130, 0.7)' },
    3: { glow: 'rgba(56, 182, 255, 0.34)', mid: '#5ec8ff', ring: 'rgba(180, 236, 255, 0.7)' },
  },
  core: '#ffffff',
  /** 俯視：光柱從貓頭上 startOffset 往上畫到 topY */
  startOffset: 18,
  topY: -10,
  /** 噴口光環的半高與相對外光暈的寬度倍數 */
  ringRy: 6,
  ringScale: 1.15,
  /** 背後視角：光柱離地高度（對齊嘴邊的開火光點）與往遠方流動的亮節 */
  behindElev: 44,
  pulseSpacing: 70,
  pulseSpeed: 0.5,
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

/**
 * 戰場上的小貓直接用 App 的小貓（CatBody，衣櫥同一套娃娃裝），疊在畫布上（ADR 0027）。
 * 2026-11-30 使用者看過對照圖選了 fly（披風飛行的姿勢），再說「臉朝上」：轉 90 度頭朝畫面上方往前飛（往左移動時鏡像）。
 * 寬度是邏輯座標（GAME_VIEW 360 寬），再乘 GAME_PLAYER 的 lead／optionScale。
 */
export const GAME_SQUAD_ART = {
  pose: 'fly',
  baseWidth: 62,
  /** fly 姿勢原本頭朝右，轉幾度讓頭朝上（往左時反過來轉） */
  tiltDeg: 90,
  /** CatBody 圖框裡貓身體中心大約在高度的幾 %，用來對齊邏輯座標 */
  anchorYPct: 62,
  /** 左右移動超過幾 px 才換方向（免得原地抖動一直翻面） */
  facingDeadPx: 0.6,
  /** 翻滾＝原地小跳、轉一圈（整隻旋轉，大小不變、不壓扁） */
  spinLiftPx: 12,
  /** 地上的影子：在貓下方多遠、多大 */
  shadow: { dy: 16, rx: 20, ry: 5.5, color: 'rgba(42, 32, 24, 0.18)' },
  /** 領隊披衣櫥的小披風（fly 本來就是披風飛行的姿勢），跟子機分得出來；領結會被頭擋住所以不用 */
  leaderBack: 'cape',
  /** 受傷無敵時的閃爍週期 */
  hurtBlinkMs: 90,
} as const;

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
