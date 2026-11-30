// 純 TS 射擊遊戲引擎（無 DOM、可直接在 Node 跑單元測試）：
// 沙羅曼蛇式 1→5 隻小貓子機隊形、一開始無套裝、撿到套裝全員換裝並切換彈幕流派、同套裝升級 Lv.1→3。
import {
  GAME_BASIC_WEAPON,
  GAME_EFFECT_COLORS,
  GAME_JUICE,
  GAME_LIMITS,
  GAME_PACING,
  GAME_PLAYER,
  GAME_ROLL,
  GAME_SUITS,
  GAME_SUIT_MAP,
  GAME_VIEW,
} from '../core/constants/game';
import type { GamePhase, GameStage, GameSuitId, GameWaveBlueprint } from '../core/types';

export type GameBulletKind =
  | 'paw'
  | 'flame'
  | 'axe'
  | 'claw'
  | 'bubble'
  | 'ice'
  | 'carrot'
  | 'ripple';

export type GameEnemyKind = 'minion' | 'elite' | 'boss';
export type GameEnemyVariant = 'slime' | 'berry';

export interface GameEnemy {
  id: number;
  kind: GameEnemyKind;
  variant: GameEnemyVariant;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  label: string;
  slowMs: number;
  flashMs: number;
  fireTimerMs: number;
  phaseOffset: number;
  pattern: 'swoop' | 'march' | 'hover';
}

export interface GameBullet {
  id: number;
  kind: GameBulletKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  pierce: number;
  hitIds: number[];
  ageMs: number;
  maxAgeMs: number;
  level: 1 | 2 | 3;
  spin: number;
}

export interface GameEnemyShot {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface GamePickup {
  id: number;
  kind: 'suit' | 'scroll';
  suit?: GameSuitId;
  x: number;
  y: number;
  vy: number;
  ageMs: number;
}

export interface GameParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
  text?: string;
  kind?: 'spark' | 'coin' | 'ring' | 'star' | 'drop';
  /** 往下的重力（px/s²），黏液滴用 */
  gravity?: number;
}

/** 全畫面閃光（受傷、打倒隊長與王） */
export interface GameScreenFlash {
  ms: number;
  maxMs: number;
  color: string;
  alpha: number;
  /** 只亮四周 */
  vignette: boolean;
}

/**
 * 遊戲裡會出聲的事件（引擎只發資料，怎麼響在 src/ui/game/gameAudio.ts、音色在 GAME_SFX）。
 * shoot 開火、impact 打中沒打死、pop 打爆小怪或隊長、powerup 換套裝、levelup 同套升級、
 * roll 閃避、hit 自己被打、summon 小貓入隊、bossIn 王出場、boss 王倒下、clear 收下最後卷軸、fragment 收下一般卷軸、meow 開打
 */
export type GameSfxEvent =
  | 'shoot'
  | 'impact'
  | 'pop'
  | 'powerup'
  | 'levelup'
  | 'roll'
  | 'hit'
  | 'summon'
  | 'bossIn'
  | 'boss'
  | 'clear'
  | 'fragment'
  | 'meow';

export interface GameInput {
  /** 指標／觸控拖曳時的目標座標（有值時直接平滑跟隨） */
  targetX?: number | null;
  targetY?: number | null;
  /** 鍵盤方向輸入（-1..1） */
  moveX?: number;
  moveY?: number;
  /** 單次閃避請求 */
  roll?: boolean;
}

export interface GameState {
  stage: GameStage;
  phase: GamePhase;
  waveIndex: number;
  recoveredWaves: number[];
  elapsedMs: number;
  scrollY: number;
  shakeMs: number;
  shakeMag: number;
  /** 打擊停頓剩幾毫秒：大於 0 時戰場不推進（GAME_JUICE.hitstopMs） */
  hitstopMs: number;
  screenFlash: GameScreenFlash | null;
  nextEntityId: number;
  player: {
    x: number;
    y: number;
    suit: GameSuitId | null;
    weaponLevel: 1 | 2 | 3;
    catCount: number;
    invulnMs: number;
    /** 含子機依序收尾的全隊翻滾剩餘時間 */
    rollMs: number;
    rollCooldownMs: number;
    celebrationRollMs: number;
    fireCooldownMs: number;
    /** 剛開火的小閃光剩幾毫秒 */
    muzzleMs: number;
    trail: Array<{ x: number; y: number }>;
  };
  enemies: GameEnemy[];
  bullets: GameBullet[];
  enemyShots: GameEnemyShot[];
  pickups: GamePickup[];
  particles: GameParticle[];
  banner: { text: string; sub?: string; ttlMs: number } | null;
  waveSpawnedMinions: number;
  waveTargetMinions: number;
  waveSpawnTimerMs: number;
  eliteSpawned: boolean;
  scrollDropped: boolean;
  guaranteedSuitGiven: boolean;
  bossClearMs: number;
  events: GameSfxEvent[];
  stats: {
    defeated: number;
    hitsTaken: number;
    combo: number;
    maxCombo: number;
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function currentWave(state: GameState): GameWaveBlueprint {
  return (
    state.stage.waves[state.waveIndex] ??
    state.stage.waves[0] ?? {
      index: 0,
      heading: state.stage.title,
      lines: [state.stage.hook],
      keywords: [state.stage.title],
      isBoss: true,
    }
  );
}

function waveTargetCount(wave: GameWaveBlueprint): number {
  return GAME_PACING.minionBaseCount + wave.index * GAME_PACING.minionPerWave;
}

/** 建立新關卡狀態：從「無套裝＋1 隻小貓」開始。 */
export function createGameState(stage: GameStage): GameState {
  const firstWave = stage.waves[0];
  return {
    stage,
    phase: 'intro',
    waveIndex: 0,
    recoveredWaves: [],
    elapsedMs: 0,
    scrollY: 0,
    shakeMs: 0,
    shakeMag: 0,
    hitstopMs: 0,
    screenFlash: null,
    nextEntityId: 1,
    player: {
      x: GAME_PLAYER.startX,
      y: GAME_PLAYER.startY,
      suit: null,
      weaponLevel: 1,
      catCount: 1,
      invulnMs: 0,
      rollMs: 0,
      rollCooldownMs: 0,
      celebrationRollMs: 0,
      fireCooldownMs: 0,
      muzzleMs: 0,
      trail: [{ x: GAME_PLAYER.startX, y: GAME_PLAYER.startY }],
    },
    enemies: [],
    bullets: [],
    enemyShots: [],
    pickups: [],
    particles: [],
    banner: null,
    waveSpawnedMinions: 0,
    waveTargetMinions: firstWave ? waveTargetCount(firstWave) : GAME_PACING.minionBaseCount,
    waveSpawnTimerMs: 250,
    eliteSpawned: false,
    scrollDropped: false,
    guaranteedSuitGiven: false,
    bossClearMs: 0,
    events: [],
    stats: {
      defeated: 0,
      hitsTaken: 0,
      combo: 0,
      maxCombo: 0,
    },
  };
}

/** 按下「出發奪回」開始第 1 波。 */
export function startGame(state: GameState): GameState {
  if (state.phase !== 'intro') return state;
  const wave = currentWave(state);
  return {
    ...state,
    phase: 'playing',
    waveSpawnTimerMs: 120,
    banner: {
      text: wave.isBoss ? `最終戰：${wave.heading}` : `第 1 波：${wave.heading}`,
      sub: '吃套裝變身！打倒史萊姆奪回圖卡',
      ttlMs: GAME_PACING.bannerDurationMs,
    },
    events: ['meow'],
  };
}

export function canControlGame(phase: GamePhase, paused = false): boolean {
  return phase === 'playing' && !paused;
}

export function isSquadLeader(index: number): boolean {
  return index === 0;
}

/** 計算隊伍裡 1..N 隻小貓的位置：子機沿領隊軌跡跟隨，靜止時維持柔和 V 字隊形避免重疊。 */
export function getSquadPositions(state: GameState): Array<{ x: number; y: number }> {
  const { x, y, catCount, trail } = state.player;
  const positions: Array<{ x: number; y: number }> = [{ x, y }];

  for (let i = 1; i < catCount; i += 1) {
    const sampleIdx = i * GAME_PLAYER.trailGap;
    const trailPt = trail[sampleIdx];
    const side = i % 2 === 1 ? -1 : 1;
    const rank = Math.ceil(i / 2);
    const defaultX = clamp(x + side * rank * 28, GAME_PLAYER.marginX, GAME_VIEW.width - GAME_PLAYER.marginX);
    // 不低於領隊能到的最低線，免得被底部任務卡蓋住（五隻貓時第二排會掉到卡片後面）
    const defaultY = clamp(y + rank * 22, GAME_PLAYER.marginTop, GAME_VIEW.height - GAME_PLAYER.marginBottom);

    if (trailPt) {
      const dist = Math.hypot(trailPt.x - x, trailPt.y - y);
      if (dist >= i * 34) {
        positions.push({ x: trailPt.x, y: trailPt.y });
        continue;
      }
    }
    positions.push({ x: defaultX, y: defaultY });
  }

  return positions;
}

function nextId(state: GameState): number {
  const id = state.nextEntityId;
  state.nextEntityId += 1;
  return id;
}

function spawnBullet(
  state: GameState,
  kind: GameBulletKind,
  x: number,
  y: number,
  vx: number,
  vy: number,
  radius: number,
  damage: number,
  pierce: number,
  maxAgeMs: number,
  level: 1 | 2 | 3,
): void {
  state.bullets.push({
    id: nextId(state),
    kind,
    x,
    y,
    vx,
    vy,
    radius,
    damage,
    pierce,
    hitIds: [],
    ageMs: 0,
    maxAgeMs,
    level,
    spin: 0,
  });
}

function spawnSymmetricPair(
  state: GameState,
  kind: GameBulletKind,
  bx: number,
  by: number,
  offsetX: number,
  vxSpread: number,
  vy: number,
  radius: number,
  damage: number,
  pierce: number,
  maxAgeMs: number,
  level: 1 | 2 | 3,
): void {
  for (const side of [-1, 1] as const) {
    spawnBullet(state, kind, bx + side * offsetX, by, side * vxSpread, vy, radius, damage, pierce, maxAgeMs, level);
  }
}

function fireSquadWeapons(state: GameState): void {
  const positions = getSquadPositions(state);
  const suit = state.player.suit;
  const lvl = state.player.weaponLevel;
  const suitSpec = suit ? GAME_SUIT_MAP[suit] : null;
  const baseSpeed = suitSpec ? suitSpec.bulletSpeed : GAME_BASIC_WEAPON.bulletSpeed;
  const baseDmg = suitSpec ? suitSpec.damage : GAME_BASIC_WEAPON.damage;
  const scaleDmg = baseDmg * (1 + (lvl - 1) * 0.25);

  for (let idx = 0; idx < positions.length; idx += 1) {
    const pos = positions[idx];
    if (!pos) continue;
    // 子機威力微調避免 5 隻瞬間秒王失去讀卡節奏，同時保留明顯變強爽感
    const dmg = isSquadLeader(idx) ? scaleDmg : scaleDmg * 0.72;
    const bx = pos.x;
    const by = pos.y - 16;

    if (!suit) {
      if (lvl === 1) {
        spawnBullet(state, 'paw', bx, by, 0, -baseSpeed, 9, dmg, 1, 1600, lvl);
      } else if (lvl === 2) {
        spawnSymmetricPair(state, 'paw', bx, by, 8, 0, -baseSpeed, 9.5, dmg * 0.65, 1, 1600, lvl);
      } else {
        spawnBullet(state, 'paw', bx, by - 4, 0, -baseSpeed * 1.06, 10.5, dmg * 0.65, 1, 1600, lvl);
        spawnSymmetricPair(state, 'paw', bx, by, 12, 35, -baseSpeed, 9, dmg * 0.55, 1, 1600, lvl);
      }
      continue;
    }

    switch (suit) {
      case 'dino': {
        const pierce = lvl >= 2 ? 3 : 2;
        if (lvl < 3) {
          spawnBullet(state, 'flame', bx, by, 0, -baseSpeed, lvl === 2 ? 15 : 10, dmg, pierce, 1300, lvl);
        } else {
          spawnSymmetricPair(state, 'flame', bx, by, 8, 0, -baseSpeed * 1.08, 14, dmg * 0.72, 4, 1300, lvl);
        }
        break;
      }
      case 'cow': {
        if (lvl === 1) {
          spawnBullet(state, 'axe', bx, by, 0, -baseSpeed, 13, dmg, 2, 1900, lvl);
        } else if (lvl === 2) {
          spawnSymmetricPair(state, 'axe', bx, by, 8, 65, -baseSpeed, 13, dmg * 0.7, 2, 1900, lvl);
        } else {
          spawnBullet(state, 'axe', bx, by - 4, 0, -baseSpeed * 1.05, 16, dmg * 0.78, 3, 1900, lvl);
          spawnSymmetricPair(state, 'axe', bx, by, 12, 95, -baseSpeed * 0.96, 13, dmg * 0.62, 2, 1900, lvl);
        }
        break;
      }
      case 'tiger': {
        const angles =
          lvl === 1
            ? [-0.24, 0, 0.24]
            : lvl === 2
              ? [-0.36, -0.18, 0, 0.18, 0.36]
              : [-0.46, -0.28, -0.1, 0.1, 0.28, 0.46];
        const share = lvl === 1 ? 0.55 : lvl === 2 ? 0.44 : 0.4;
        for (const a of angles) {
          spawnBullet(
            state,
            'claw',
            bx,
            by,
            Math.sin(a) * baseSpeed,
            -Math.cos(a) * baseSpeed,
            lvl === 3 ? 8.5 : 7,
            dmg * share,
            1,
            1200,
            lvl,
          );
        }
        break;
      }
      case 'frog': {
        for (let k = 0; k < lvl; k += 1) {
          const offset = (k - (lvl - 1) / 2) * 14;
          spawnBullet(
            state,
            'bubble',
            bx + offset,
            by,
            offset * 2.5,
            -baseSpeed,
            8 + lvl * 1.5,
            dmg / (lvl === 1 ? 1 : lvl * 0.72),
            1,
            2200,
            lvl,
          );
        }
        break;
      }
      case 'penguin': {
        if (lvl === 1) {
          spawnSymmetricPair(state, 'ice', bx, by, 7, 18, -baseSpeed, 6, dmg * 0.62, 1, 1300, lvl);
        } else if (lvl === 2) {
          spawnBullet(state, 'ice', bx, by - 4, 0, -baseSpeed * 1.05, 7, dmg * 0.55, 1, 1300, lvl);
          spawnSymmetricPair(state, 'ice', bx, by, 10, 42, -baseSpeed, 6, dmg * 0.48, 1, 1300, lvl);
        } else {
          for (const vx of [-78, -26, 26, 78]) {
            spawnBullet(state, 'ice', bx, by, vx, -baseSpeed * 1.05, 7, dmg * 0.44, 1, 1300, lvl);
          }
        }
        break;
      }
      case 'bunny': {
        if (lvl === 1) {
          spawnBullet(state, 'carrot', bx, by, 0, -baseSpeed, 8, dmg, 1, 1300, lvl);
        } else if (lvl === 2) {
          spawnSymmetricPair(state, 'carrot', bx, by, 8, 0, -baseSpeed * 1.04, 9, dmg * 0.68, 1, 1300, lvl);
        } else {
          spawnBullet(state, 'carrot', bx, by - 4, 0, -baseSpeed * 1.08, 11, dmg * 0.78, 2, 1300, lvl);
          spawnSymmetricPair(state, 'carrot', bx, by, 13, 32, -baseSpeed, 8.5, dmg * 0.54, 1, 1300, lvl);
        }
        break;
      }
      case 'pajama': {
        spawnBullet(state, 'ripple', bx, by, 0, -baseSpeed, 14 + lvl * 4, dmg, 3 + lvl, 1450, lvl);
        break;
      }
    }
  }
}

function spawnMinion(state: GameState, wave: GameWaveBlueprint, rng: () => number, xOverride?: number): void {
  const kw = wave.keywords[state.waveSpawnedMinions % wave.keywords.length] ?? wave.heading;
  const x = xOverride ?? 52 + rng() * (GAME_VIEW.width - 104);
  const hp = GAME_PACING.minionBaseHp + wave.index * GAME_PACING.minionWaveHpScale;
  const pattern = state.waveSpawnedMinions % 2 === 0 ? 'swoop' : 'march';
  const variant: GameEnemyVariant = state.waveSpawnedMinions % 2 === 1 ? 'berry' : 'slime';
  state.enemies.push({
    id: nextId(state),
    kind: 'minion',
    variant,
    x,
    y: 74,
    vx: 0,
    vy: GAME_PACING.minionBaseSpeed + wave.index * GAME_PACING.minionWaveSpeed,
    radius: GAME_PACING.minionRadius,
    hp,
    maxHp: hp,
    label: kw,
    slowMs: 0,
    flashMs: 0,
    fireTimerMs: 1800 + rng() * 1400,
    phaseOffset: rng() * Math.PI * 2,
    pattern,
  });
  state.waveSpawnedMinions += 1;
}

function spawnWaveLeader(state: GameState, wave: GameWaveBlueprint): void {
  const isBoss = wave.isBoss;
  const hp = isBoss
    ? GAME_PACING.bossBaseHp + wave.index * GAME_PACING.bossPerWaveHp
    : GAME_PACING.eliteBaseHp + wave.index * GAME_PACING.elitePerWaveHp;

  state.enemies.push({
    id: nextId(state),
    kind: isBoss ? 'boss' : 'elite',
    variant: 'slime',
    x: GAME_VIEW.width / 2,
    y: isBoss ? 86 : 82,
    vx: isBoss ? 68 : 54,
    vy: 56,
    radius: isBoss ? GAME_PACING.bossRadius : GAME_PACING.eliteRadius,
    hp,
    maxHp: hp,
    label: wave.heading,
    slowMs: 0,
    flashMs: 0,
    fireTimerMs: isBoss ? 1100 : 1600,
    phaseOffset: 0,
    pattern: 'hover',
  });
  state.eliteSpawned = true;
  if (isBoss) {
    state.events.push('bossIn');
    state.banner = {
      text: '👑 史萊姆王出現！',
      sub: `奪回最後一片「${wave.heading}」`,
      ttlMs: GAME_PACING.bannerDurationMs,
    };
  }
}

function pickRandomSuit(current: GameSuitId | null, rng: () => number): GameSuitId {
  // 偏向偶爾給不同套裝讓玩家體驗多種武器，同時也保留同套升級的機會
  const pool = GAME_SUITS;
  if (current && rng() < 0.34) return current;
  const idx = Math.floor(rng() * pool.length);
  return pool[idx]?.id ?? 'dino';
}

function addBurst(
  state: GameState,
  x: number,
  y: number,
  color: string,
  count: number,
  rng: () => number,
  text?: string,
  coins = 0,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * Math.PI * 2;
    const speed = 40 + rng() * 110;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 3 + rng() * 4,
      color,
      lifeMs: 420,
      maxLifeMs: 420,
      kind: 'spark',
    });
  }
  for (let c = 0; c < coins; c += 1) {
    state.particles.push({
      x: x + (rng() - 0.5) * 26,
      y: y - 4,
      vx: (rng() - 0.5) * 65,
      vy: -65 - rng() * 50,
      size: 8.5,
      color: GAME_EFFECT_COLORS.coin,
      lifeMs: 820,
      maxLifeMs: 820,
      kind: 'coin',
    });
  }
  if (coins > 0) {
    state.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 16,
      color,
      lifeMs: 300,
      maxLifeMs: 300,
      kind: 'ring',
    });
  }
  if (text) {
    state.particles.push({
      x,
      y: y - 10,
      vx: 0,
      vy: -36,
      size: 12,
      color,
      lifeMs: 720,
      maxLifeMs: 720,
      text,
    });
  }
  enforceParticleCap(state);
}

function enforceParticleCap(state: GameState): void {
  while (state.particles.length > GAME_LIMITS.maxParticles) {
    const nonTextIdx = state.particles.findIndex((p) => !p.text);
    if (nonTextIdx >= 0) state.particles.splice(nonTextIdx, 1);
    else state.particles.shift();
  }
}

type FlashSpec = (typeof GAME_JUICE.screenFlash)[keyof typeof GAME_JUICE.screenFlash];

function startScreenFlash(state: GameState, spec: FlashSpec): void {
  state.screenFlash = { ms: spec.ms, maxMs: spec.ms, color: spec.color, alpha: spec.alpha, vignette: spec.vignette };
}

function startHitstop(state: GameState, ms: number): void {
  state.hitstopMs = Math.max(state.hitstopMs, ms);
}

function decayScreenFlash(flash: GameScreenFlash | null, dt: number): GameScreenFlash | null {
  return flash && flash.ms > dt ? { ...flash, ms: flash.ms - dt } : null;
}

/** 子彈命中點：一顆短命的星形火花＋幾點碎火花 */
function addImpact(state: GameState, x: number, y: number, rng: () => number): void {
  state.particles.push({
    x,
    y,
    vx: 0,
    vy: 0,
    size: GAME_JUICE.impactStar.size,
    color: GAME_EFFECT_COLORS.bulletHit,
    lifeMs: GAME_JUICE.impactStar.lifeMs,
    maxLifeMs: GAME_JUICE.impactStar.lifeMs,
    kind: 'star',
  });
  addBurst(state, x, y, GAME_EFFECT_COLORS.bulletHit, GAME_JUICE.impactSparks, rng);
}

/** 史萊姆被打爆：火花＋往下掉的黏液滴＋擴散圈；scale 給隊長與王放大 */
function addSplat(state: GameState, x: number, y: number, color: string, scale: number, rng: () => number): void {
  const { splat } = GAME_JUICE;
  addBurst(state, x, y, color, Math.round(splat.sparks * scale), rng);
  for (let i = 0; i < Math.round(splat.drops * scale); i += 1) {
    const life = 520 + rng() * 260;
    state.particles.push({
      x: x + (rng() - 0.5) * 12 * scale,
      y,
      vx: (rng() - 0.5) * 150 * scale,
      vy: -140 - rng() * 120,
      size: (4 + rng() * 3) * Math.min(scale, 1.6),
      color,
      lifeMs: life,
      maxLifeMs: life,
      kind: 'drop',
      gravity: splat.dropGravity,
    });
  }
  state.particles.push({
    x,
    y,
    vx: 0,
    vy: 0,
    size: splat.ringSize * scale,
    color,
    lifeMs: 280,
    maxLifeMs: 280,
    kind: 'ring',
  });
  enforceParticleCap(state);
}

function trimToCap<T>(arr: T[], max: number): void {
  if (arr.length > max) {
    arr.splice(0, arr.length - max);
  }
}

function trimPickupsToCap(pickups: GamePickup[]): void {
  while (pickups.length > GAME_LIMITS.maxPickups) {
    const suitIdx = pickups.findIndex((p) => p.kind !== 'scroll');
    if (suitIdx >= 0) pickups.splice(suitIdx, 1);
    else break;
  }
}

function trimEnemiesToCap(enemies: GameEnemy[]): void {
  while (enemies.length > GAME_LIMITS.maxEnemies) {
    const minionIdx = enemies.findIndex((e) => e.kind === 'minion');
    if (minionIdx >= 0) enemies.splice(minionIdx, 1);
    else break;
  }
}

function applyPlayerHit(state: GameState, rng: () => number, text: string): void {
  state.player.invulnMs = GAME_PLAYER.invulnMs;
  state.shakeMs = GAME_PACING.hitShakeMs;
  state.shakeMag = GAME_PACING.hitShakeMag;
  state.stats.hitsTaken += 1;
  state.stats.combo = 0;
  state.events.push('hit');
  startHitstop(state, GAME_JUICE.hitstopMs.playerHit);
  startScreenFlash(state, GAME_JUICE.screenFlash.playerHit);
  addBurst(state, state.player.x, state.player.y, GAME_EFFECT_COLORS.playerHit, 6, rng, text);
}

function advanceParticles(particles: GameParticle[], dt: number, dtSec: number): GameParticle[] {
  const kept: GameParticle[] = [];
  for (const pt of particles) {
    const nextLife = pt.lifeMs - dt;
    if (nextLife <= 0) continue;
    kept.push({
      ...pt,
      x: pt.x + pt.vx * dtSec,
      y: pt.y + pt.vy * dtSec,
      vy: pt.gravity ? pt.vy + pt.gravity * dtSec : pt.vy,
      lifeMs: nextLife,
    });
  }
  return kept;
}

function applySuitPickup(state: GameState, suit: GameSuitId): void {
  const spec = GAME_SUIT_MAP[suit];
  const changed = state.player.suit !== suit;
  let leveled = false;
  if (!changed) {
    const nextLvl = Math.min(GAME_BASIC_WEAPON.maxLevel, state.player.weaponLevel + 1) as 1 | 2 | 3;
    leveled = nextLvl > state.player.weaponLevel;
    state.player.weaponLevel = nextLvl;
    state.banner = {
      text: `${spec.badge} ${spec.name} Lv.${nextLvl}！`,
      sub: `${spec.weaponName}威力再強化`,
      ttlMs: GAME_PACING.bannerDurationMs,
    };
  } else {
    state.player.suit = suit;
    state.banner = {
      text: `${spec.badge} 全員換穿「${spec.name}」！`,
      sub: `射擊變身：${spec.weaponName} Lv.${state.player.weaponLevel}`,
      ttlMs: GAME_PACING.bannerDurationMs,
    };
  }
  if (changed || leveled) state.player.celebrationRollMs = GAME_ROLL.sequenceMs;
  state.events.push(leveled ? 'levelup' : 'powerup');
}

function isPlayerInvulnerable(player: GameState['player']): boolean {
  return player.invulnMs > 0 || player.rollMs > GAME_ROLL.followThroughMs;
}

function stepPlayerControl(state: GameState, input: GameInput, dtSec: number): void {
  const oldX = state.player.x;
  const oldY = state.player.y;
  let nextX = oldX;
  let nextY = oldY;

  if (input.targetX != null && input.targetY != null) {
    const lerp = Math.min(1, dtSec * 22);
    nextX = oldX + (input.targetX - oldX) * lerp;
    nextY = oldY + (input.targetY - oldY) * lerp;
  }
  if (input.moveX || input.moveY) {
    const mx = input.moveX ?? 0;
    const my = input.moveY ?? 0;
    const mag = Math.hypot(mx, my) || 1;
    nextX += (mx / mag) * GAME_PLAYER.keySpeed * dtSec;
    nextY += (my / mag) * GAME_PLAYER.keySpeed * dtSec;
  }

  state.player.x = clamp(nextX, GAME_PLAYER.marginX, GAME_VIEW.width - GAME_PLAYER.marginX);
  state.player.y = clamp(nextY, GAME_PLAYER.marginTop, GAME_VIEW.height - GAME_PLAYER.marginBottom);

  const head = state.player.trail[0];
  if (!head || Math.hypot(state.player.x - head.x, state.player.y - head.y) >= 2) {
    state.player.trail.unshift({ x: state.player.x, y: state.player.y });
    if (state.player.trail.length > GAME_PLAYER.trailCapacity) {
      state.player.trail.length = GAME_PLAYER.trailCapacity;
    }
  }

  const suitSpec = state.player.suit ? GAME_SUIT_MAP[state.player.suit] : null;
  const fireInterval = suitSpec ? suitSpec.fireMs : GAME_BASIC_WEAPON.fireMs;
  if (state.player.fireCooldownMs <= 0) {
    fireSquadWeapons(state);
    state.events.push('shoot');
    state.player.fireCooldownMs = fireInterval;
    state.player.muzzleMs = GAME_JUICE.muzzleMs;
  }
}

function stepBullets(state: GameState, dt: number, dtSec: number): void {
  const activeBullets: GameBullet[] = [];
  for (const b of state.bullets) {
    b.ageMs += dt;
    if (b.ageMs >= b.maxAgeMs) continue;

    if (b.kind === 'bubble' && state.enemies.length > 0) {
      let nearest: GameEnemy | null = null;
      let bestDist = Infinity;
      for (const e of state.enemies) {
        const d = Math.hypot(e.x - b.x, e.y - b.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }
      if (nearest) {
        const speed = Math.hypot(b.vx, b.vy) || 340;
        const desiredVx = ((nearest.x - b.x) / (bestDist || 1)) * speed;
        const desiredVy = ((nearest.y - b.y) / (bestDist || 1)) * speed;
        const turn = Math.min(1, dtSec * (4.5 + b.level * 1.4));
        b.vx += (desiredVx - b.vx) * turn;
        b.vy += (desiredVy - b.vy) * turn;
      }
    } else if (b.kind === 'axe') {
      b.spin += dtSec * 14;
      b.vy += 120 * dtSec;
    } else if (b.kind === 'ripple') {
      b.radius += dtSec * (26 + b.level * 8);
    }

    b.x += b.vx * dtSec;
    b.y += b.vy * dtSec;
    if (b.y < -50 || b.y > GAME_VIEW.height + 50 || b.x < -50 || b.x > GAME_VIEW.width + 50) continue;
    activeBullets.push(b);
  }
  state.bullets = activeBullets;
}

function stepEnemies(state: GameState, wave: GameWaveBlueprint, dt: number, dtSec: number, rng: () => number): void {
  const activeEnemies: GameEnemy[] = [];
  for (const e of state.enemies) {
    e.slowMs = Math.max(0, e.slowMs - dt);
    e.flashMs = Math.max(0, e.flashMs - dt);
    const speedMult = e.slowMs > 0 ? GAME_PACING.slowFactor : 1;

    if (e.kind === 'minion') {
      e.y += e.vy * speedMult * dtSec;
      if (e.pattern === 'swoop') {
        e.x += Math.sin(state.elapsedMs * 0.004 + e.phaseOffset) * 78 * speedMult * dtSec;
      }
      e.x = clamp(e.x, GAME_PACING.minionMarginX, GAME_VIEW.width - GAME_PACING.minionMarginX);

      if (wave.index >= 1 && e.y > 40 && e.y < 320) {
        e.fireTimerMs -= dt;
        if (e.fireTimerMs <= 0) {
          e.fireTimerMs = 2600 + rng() * 1200;
          state.enemyShots.push({ id: nextId(state), x: e.x, y: e.y + e.radius, vx: 0, vy: 155, radius: 6 });
        }
      }
      if (e.y > GAME_VIEW.height + 36) continue;
    } else {
      const targetY = e.kind === 'boss' ? 168 : 156;
      if (e.y < targetY) {
        e.y = Math.min(targetY, e.y + e.vy * dtSec);
      } else {
        e.x += e.vx * speedMult * dtSec;
        const edge = e.radius + 18;
        if (e.x <= edge) {
          e.x = edge;
          e.vx = Math.abs(e.vx);
        } else if (e.x >= GAME_VIEW.width - edge) {
          e.x = GAME_VIEW.width - edge;
          e.vx = -Math.abs(e.vx);
        }
        e.y = targetY + Math.sin(state.elapsedMs * 0.003) * 8;
      }

      e.fireTimerMs -= dt * speedMult;
      if (e.fireTimerMs <= 0 && e.y >= targetY - 12) {
        if (e.kind === 'boss') {
          e.fireTimerMs = 1350;
          for (const vx of [-75, 0, 75]) {
            state.enemyShots.push({ id: nextId(state), x: e.x, y: e.y + e.radius * 0.8, vx, vy: 165, radius: 7 });
          }
          if (state.enemies.length < 3 && rng() < 0.45) {
            spawnMinion(state, wave, rng, clamp(e.x + (rng() - 0.5) * 90, 40, GAME_VIEW.width - 40));
          }
        } else {
          e.fireTimerMs = 1750;
          const dx = state.player.x - e.x;
          const dy = Math.max(80, state.player.y - e.y);
          const d = Math.hypot(dx, dy) || 1;
          state.enemyShots.push({
            id: nextId(state),
            x: e.x,
            y: e.y + e.radius * 0.8,
            vx: (dx / d) * 150,
            vy: (dy / d) * 150,
            radius: 6.5,
          });
        }
      }
    }
    activeEnemies.push(e);
  }
  state.enemies = activeEnemies;
}

function resolveCombatHits(state: GameState, dtSec: number, rng: () => number): void {
  const survivors: GameEnemy[] = [];
  for (const e of state.enemies) {
    for (const b of state.bullets) {
      if (b.pierce <= 0 || b.hitIds.includes(e.id)) continue;
      if (Math.hypot(b.x - e.x, b.y - e.y) <= b.radius + e.radius) {
        b.hitIds.push(e.id);
        b.pierce -= 1;
        e.hp -= b.damage;
        e.flashMs = GAME_PACING.flashMs;
        if (e.y > GAME_JUICE.knockbackMinY) e.y -= GAME_JUICE.knockbackPx[e.kind];
        if (e.hp > 0) state.events.push('impact');
        if (b.kind === 'ice') e.slowMs = GAME_PACING.slowDurationMs;
        addImpact(state, b.x, b.y, rng);
        if (e.hp <= 0) break;
      }
    }

    if (e.hp > 0) {
      survivors.push(e);
      continue;
    }

    state.stats.defeated += 1;
    state.stats.combo += 1;
    state.stats.maxCombo = Math.max(state.stats.maxCombo, state.stats.combo);

    if (e.kind === 'minion') {
      state.events.push('pop');
      const popColor = e.variant === 'berry' ? GAME_EFFECT_COLORS.berryPop : GAME_EFFECT_COLORS.slimePop;
      addSplat(state, e.x, e.y, popColor, 1, rng);
      addBurst(state, e.x, e.y, popColor, 0, rng, undefined, 2);
      const needGuaranteed =
        !state.guaranteedSuitGiven &&
        state.waveIndex === 0 &&
        state.stats.defeated >= GAME_PACING.firstWaveGuaranteedKill;
      if (needGuaranteed || rng() < GAME_PACING.capsuleDropMinionChance) {
        state.guaranteedSuitGiven = true;
        state.pickups.push({
          id: nextId(state),
          kind: 'suit',
          suit: pickRandomSuit(state.player.suit, rng),
          x: e.x,
          y: e.y,
          vy: GAME_PACING.capsuleSpeed,
          ageMs: 0,
        });
      }
    } else {
      const isBoss = e.kind === 'boss';
      state.events.push(isBoss ? 'boss' : 'pop');
      state.shakeMs = isBoss ? GAME_PACING.bossShakeMs : GAME_PACING.eliteShakeMs;
      state.shakeMag = isBoss ? GAME_PACING.bossShakeMag : GAME_PACING.eliteShakeMag;
      startHitstop(state, isBoss ? GAME_JUICE.hitstopMs.bossKill : GAME_JUICE.hitstopMs.eliteKill);
      startScreenFlash(state, isBoss ? GAME_JUICE.screenFlash.bossKill : GAME_JUICE.screenFlash.eliteKill);
      addSplat(
        state,
        e.x,
        e.y,
        isBoss ? GAME_EFFECT_COLORS.berryPop : GAME_EFFECT_COLORS.leaderClear,
        isBoss ? GAME_JUICE.splat.bossScale : GAME_JUICE.splat.eliteScale,
        rng,
      );
      addBurst(state, e.x, e.y, GAME_EFFECT_COLORS.leaderClear, isBoss ? 22 : 14, rng, `${e.label} 奪回！`, isBoss ? 6 : 3);
      state.scrollDropped = true;
      state.enemyShots = [];
      state.pickups.push({ id: nextId(state), kind: 'scroll', x: e.x, y: e.y, vy: GAME_PACING.scrollDropSpeed, ageMs: 0 });
      if (!isBoss) {
        state.pickups.push({
          id: nextId(state),
          kind: 'suit',
          suit: pickRandomSuit(state.player.suit, rng),
          x: clamp(e.x + 36, 36, GAME_VIEW.width - 36),
          y: e.y,
          vy: GAME_PACING.capsuleSpeed,
          ageMs: 0,
        });
      }
    }
  }
  state.enemies = survivors;
  state.bullets = state.bullets.filter((b) => b.pierce > 0);

  const playerHitRadius = GAME_PLAYER.radius * GAME_PACING.playerHitRadiusFactor;
  const keptShots: GameEnemyShot[] = [];
  for (const s of state.enemyShots) {
    s.x += s.vx * dtSec;
    s.y += s.vy * dtSec;
    if (s.y > GAME_VIEW.height + 24 || s.x < -24 || s.x > GAME_VIEW.width + 24) continue;
    if (!isPlayerInvulnerable(state.player) && Math.hypot(s.x - state.player.x, s.y - state.player.y) <= s.radius + playerHitRadius) {
      applyPlayerHit(state, rng, '哎呀！');
      continue;
    }
    keptShots.push(s);
  }
  state.enemyShots = keptShots;

  if (!isPlayerInvulnerable(state.player)) {
    for (const e of state.enemies) {
      if (Math.hypot(e.x - state.player.x, e.y - state.player.y) <= e.radius + playerHitRadius) {
        applyPlayerHit(state, rng, '撞到啦！');
        break;
      }
    }
  }
}

function stepPickupsAndScroll(state: GameState, dt: number, dtSec: number, rng: () => number): boolean {
  const keptPickups: GamePickup[] = [];
  let grabbedScroll = false;
  for (const p of state.pickups) {
    p.ageMs += dt;
    if (p.kind === 'scroll' && p.ageMs >= GAME_PACING.scrollMagnetDelayMs) {
      const dx = state.player.x - p.x;
      const dy = state.player.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      p.x += (dx / dist) * GAME_PACING.scrollMagnetSpeed * dtSec;
      p.y += (dy / dist) * GAME_PACING.scrollMagnetSpeed * dtSec;
    } else {
      p.y += p.vy * dtSec;
    }
    if (p.y > GAME_VIEW.height + 36) continue;

    if (Math.hypot(p.x - state.player.x, p.y - state.player.y) <= GAME_PACING.pickupRadius + GAME_PLAYER.radius) {
      if (p.kind === 'suit' && p.suit) {
        applySuitPickup(state, p.suit);
        addBurst(state, p.x, p.y, GAME_SUIT_MAP[p.suit].accent, 10, rng);
        continue;
      }
      if (p.kind === 'scroll') {
        grabbedScroll = true;
        continue;
      }
    }
    keptPickups.push(p);
  }
  state.pickups = keptPickups;
  return grabbedScroll;
}

/** 推進遊戲模擬一步（dtMs 單位毫秒）。 */
export function stepGame(
  prevState: GameState,
  input: GameInput,
  dtMs: number,
  rng: () => number = Math.random,
): GameState {
  if (!canControlGame(prevState.phase)) {
    return prevState.events.length === 0 ? prevState : { ...prevState, events: [] };
  }

  const dt = Math.min(Math.max(0, dtMs), GAME_PACING.maxDtMs);
  if (dt === 0) {
    return prevState.events.length === 0 ? prevState : { ...prevState, events: [] };
  }
  const dtSec = dt / 1000;

  // 打擊停頓：戰場凍住，只讓震動與閃光繼續退（時間照走，畫面上的晃動才不會定格）
  if (prevState.hitstopMs > 0) {
    return {
      ...prevState,
      elapsedMs: prevState.elapsedMs + dt,
      hitstopMs: Math.max(0, prevState.hitstopMs - dt),
      shakeMs: Math.max(0, prevState.shakeMs - dt),
      shakeMag: prevState.shakeMs > dt ? prevState.shakeMag : 0,
      screenFlash: decayScreenFlash(prevState.screenFlash, dt),
      events: [],
    };
  }

  // 淺層拷貝可變陣列，維持函式純淨性與穩定測試輸出
  const state: GameState = {
    ...prevState,
    elapsedMs: prevState.elapsedMs + dt,
    scrollY: prevState.scrollY + GAME_PACING.scrollSpeed * dtSec,
    shakeMs: Math.max(0, prevState.shakeMs - dt),
    shakeMag: prevState.shakeMs > dt ? prevState.shakeMag : 0,
    screenFlash: decayScreenFlash(prevState.screenFlash, dt),
    player: {
      ...prevState.player,
      invulnMs: Math.max(0, prevState.player.invulnMs - dt),
      rollMs: Math.max(0, prevState.player.rollMs - dt),
      rollCooldownMs: Math.max(0, prevState.player.rollCooldownMs - dt),
      // 撿到膠囊時，慶祝接在閃避收尾之後，避免蓋掉正在翻滾的動作。
      celebrationRollMs: Math.max(0, prevState.player.celebrationRollMs - (prevState.player.rollMs > 0 ? 0 : dt)),
      fireCooldownMs: Math.max(0, prevState.player.fireCooldownMs - dt),
      muzzleMs: Math.max(0, prevState.player.muzzleMs - dt),
      trail: [...prevState.player.trail],
    },
    enemies: prevState.enemies.map((e) => ({ ...e })),
    bullets: prevState.bullets.map((b) => ({ ...b, hitIds: [...b.hitIds] })),
    enemyShots: prevState.enemyShots.map((s) => ({ ...s })),
    pickups: prevState.pickups.map((p) => ({ ...p })),
    particles: prevState.particles.map((pt) => ({ ...pt })),
    banner:
      prevState.banner && prevState.banner.ttlMs > dt
        ? { ...prevState.banner, ttlMs: prevState.banner.ttlMs - dt }
        : null,
    events: [],
    stats: { ...prevState.stats },
  };

  if (input.roll && state.player.rollCooldownMs === 0) {
    state.player.rollMs = GAME_ROLL.sequenceMs;
    state.player.rollCooldownMs = GAME_ROLL.sequenceMs + GAME_ROLL.cooldownMs;
    // 手動閃避接管正在播的慶祝，避免閃完再從中間接回舊動作。
    state.player.celebrationRollMs = 0;
    state.events.push('roll');
  }
  stepPlayerControl(state, input, dtSec);

  const wave = currentWave(state);
  if (state.waveSpawnedMinions < state.waveTargetMinions) {
    state.waveSpawnTimerMs -= dt;
    if (state.waveSpawnTimerMs <= 0) {
      spawnMinion(state, wave, rng);
      state.waveSpawnTimerMs = GAME_PACING.minionSpawnMs;
    }
  } else if (!state.eliteSpawned && !state.scrollDropped) {
    spawnWaveLeader(state, wave);
  }

  stepBullets(state, dt, dtSec);
  stepEnemies(state, wave, dt, dtSec, rng);
  resolveCombatHits(state, dtSec, rng);
  const grabbedScroll = stepPickupsAndScroll(state, dt, dtSec, rng);

  // 套用實體上限（防止彈幕或粒子過多導致卡頓）
  trimToCap(state.bullets, GAME_LIMITS.maxBullets);
  trimToCap(state.enemyShots, GAME_LIMITS.maxEnemyShots);
  trimEnemiesToCap(state.enemies);
  trimPickupsToCap(state.pickups);
  enforceParticleCap(state);
  state.particles = advanceParticles(state.particles, dt, dtSec);

  if (grabbedScroll) {
    state.player.rollMs = 0;
    state.player.celebrationRollMs = 0;
    if (!state.recoveredWaves.includes(wave.index)) {
      state.recoveredWaves = [...state.recoveredWaves, wave.index];
    }
    state.events.push(wave.isBoss ? 'clear' : 'fragment');
    if (wave.isBoss) {
      state.phase = 'boss_clear';
      state.bossClearMs = GAME_LIMITS.bossClearMs;
      state.enemies = [];
      state.bullets = [];
      state.enemyShots = [];
      state.pickups = [];
      state.banner = null;
    } else {
      state.phase = 'fragment';
    }
  }

  return state;
}

/** 推演史萊姆王擊破過場粒子與倒數；倒數歸零時回收戰場陣列並進入完整圖卡檢視。 */
export function stepBossClear(prevState: GameState, dtMs: number): GameState {
  if (prevState.phase !== 'boss_clear') return prevState;
  const dt = Math.min(Math.max(0, dtMs), GAME_PACING.maxDtMs);
  const dtSec = dt / 1000;
  const remaining = Math.max(0, prevState.bossClearMs - dt);

  if (remaining <= 0) {
    return openVictoryReview(prevState);
  }

  return {
    ...prevState,
    elapsedMs: prevState.elapsedMs + dt,
    shakeMs: Math.max(0, prevState.shakeMs - dt),
    screenFlash: decayScreenFlash(prevState.screenFlash, dt),
    bossClearMs: remaining,
    particles: advanceParticles(prevState.particles, dt, dtSec),
    events: [],
  };
}

/** 進入「完整圖卡總複習」階段（清空所有戰鬥暫存陣列）。 */
export function openVictoryReview(prevState: GameState): GameState {
  if (prevState.phase !== 'boss_clear' && prevState.phase !== 'playing' && prevState.phase !== 'fragment') {
    return prevState;
  }
  return {
    ...prevState,
    phase: 'victory_review',
    bossClearMs: 0,
    enemies: [],
    bullets: [],
    enemyShots: [],
    pickups: [],
    particles: [],
    banner: null,
    events: [],
  };
}

/** 只有在使用者明確確認「我看完了完整圖卡」後，才解鎖下一步選擇。 */
export function completeVictoryReview(prevState: GameState): GameState {
  if (prevState.phase !== 'victory_review') return prevState;
  return {
    ...prevState,
    phase: 'victory_done',
    events: [],
  };
}

/** 主動釋放遊戲內可變陣列參考，避免切卡或關閉後殘留大量實體。 */
export function disposeGameState(state: GameState): GameState {
  return {
    ...state,
    enemies: [],
    bullets: [],
    enemyShots: [],
    pickups: [],
    particles: [],
    banner: null,
    events: [],
    player: {
      ...state.player,
      trail: [],
    },
  };
}

/** 讀完碎片重點後，召喚下一隻小貓入隊並清空上一波殘留彈幕，進入下一波。 */
export function claimFragmentAndContinue(prevState: GameState): GameState {
  if (prevState.phase !== 'fragment') return prevState;
  const nextWaveIdx = prevState.waveIndex + 1;
  const nextWave = prevState.stage.waves[nextWaveIdx];
  if (!nextWave) {
    return openVictoryReview(prevState);
  }

  const nextCats = Math.min(GAME_PLAYER.maxCats, prevState.player.catCount + 1);
  return {
    ...prevState,
    phase: 'playing',
    waveIndex: nextWaveIdx,
    player: {
      ...prevState.player,
      catCount: nextCats,
      invulnMs: GAME_PACING.fragmentContinueInvulnMs,
    },
    enemies: [],
    bullets: [],
    enemyShots: [],
    particles: [],
    waveSpawnedMinions: 0,
    waveTargetMinions: waveTargetCount(nextWave),
    waveSpawnTimerMs: 260,
    eliteSpawned: false,
    scrollDropped: false,
    banner: {
      text: nextCats > prevState.player.catCount ? `🐱 第 ${nextCats} 隻小貓入隊幫忙！` : `⚔ 進軍：${nextWave.heading}`,
      sub: nextWave.isBoss ? '準備迎戰史萊姆王！' : `下一目標：${nextWave.heading}`,
      ttlMs: GAME_PACING.bannerDurationMs,
    },
    events: nextCats > prevState.player.catCount ? ['summon'] : [],
  };
}
