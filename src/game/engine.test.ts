import assert from 'node:assert/strict';
import test from 'node:test';
import { GAME_BASIC_WEAPON, GAME_JUICE, GAME_LIMITS, GAME_PACING, GAME_PLAYER, GAME_ROLL, GAME_SUITS, GAME_VIEW } from '../core/constants/game';
import { buildGameStage } from './cardStage';
import {
  canControlGame,
  claimFragmentAndContinue,
  completeVictoryReview,
  createGameState,
  disposeGameState,
  getSquadPositions,
  openVictoryReview,
  startGame,
  stepBossClear,
  stepGame,
  type GameState,
} from './engine';

function makeTwoWaveStage() {
  return buildGameStage({
    id: 'test-shooter-card',
    title: '測試關卡',
    hook: '核心大意',
    subjectKey: 'test',
    faces: [
      { heading: '第一層知識', lines: ['甲重點：乙說明'] },
      { heading: '最終層知識', lines: ['丙重點：丁說明'] },
    ],
  });
}

test('starts uncostumed with 1 cat and switches squad costume & upgrades on capsule pickup', () => {
  let state = startGame(createGameState(makeTwoWaveStage()));
  assert.equal(state.phase, 'playing');
  assert.equal(state.player.suit, null);
  assert.equal(state.player.weaponLevel, 1);
  assert.equal(state.player.catCount, 1);

  // 放一個恐龍裝膠囊在玩家位置
  state = {
    ...state,
    pickups: [{ id: 900, kind: 'suit', suit: 'dino', x: state.player.x, y: state.player.y, vy: 0, ageMs: 0 }],
  };
  state = stepGame(state, {}, 16, () => 0.5);
  assert.equal(state.player.suit, 'dino');
  assert.equal(state.player.weaponLevel, 1);
  assert.ok(state.events.includes('powerup'));

  // 再撿到同套恐龍裝 → 火力升級 Lv.2 → Lv.3
  state = {
    ...state,
    pickups: [{ id: 901, kind: 'suit', suit: 'dino', x: state.player.x, y: state.player.y, vy: 0, ageMs: 0 }],
  };
  state = stepGame(state, {}, 16, () => 0.5);
  assert.equal(state.player.weaponLevel, 2);
  assert.ok(state.events.includes('levelup'));

  state = {
    ...state,
    pickups: [{ id: 902, kind: 'suit', suit: 'dino', x: state.player.x, y: state.player.y, vy: 0, ageMs: 0 }],
  };
  state = stepGame(state, {}, 16, () => 0.5);
  assert.equal(state.player.weaponLevel, 3);

  // 撿到另一套（乳牛裝）→ 全員換穿乳牛裝，冷卻後射出迴旋斧
  state = {
    ...state,
    pickups: [{ id: 903, kind: 'suit', suit: 'cow', x: state.player.x, y: state.player.y, vy: 0, ageMs: 0 }],
  };
  state = stepGame(state, {}, 16, () => 0.5);
  assert.equal(state.player.suit, 'cow');
  state = { ...state, player: { ...state.player, fireCooldownMs: 0 } };
  state = stepGame(state, {}, 16, () => 0.5);
  assert.ok(state.bullets.some((b) => b.kind === 'axe'));
});

function advanceBattle(state: GameState, ms: number): GameState {
  for (let remaining = ms; remaining > 0; remaining -= GAME_PACING.maxDtMs) {
    state = stepGame(state, {}, Math.min(remaining, GAME_PACING.maxDtMs), () => 0.5);
  }
  return state;
}

test('roll protects the leader from shots until the dodge ends', () => {
  const playing = startGame(createGameState(makeTwoWaveStage()));
  const { x, y } = playing.player;
  const threatened: GameState = {
    ...playing,
    enemyShots: [{ id: 950, x, y, vx: 0, vy: 0, radius: GAME_PLAYER.radius }],
  };

  const rolling = stepGame(threatened, { roll: true }, GAME_PACING.maxDtMs, () => 0.5);
  assert.equal(rolling.player.rollMs, GAME_ROLL.sequenceMs);
  assert.equal(rolling.stats.hitsTaken, 0);
  assert.ok(rolling.events.includes('roll'));
  assert.equal(rolling.enemyShots.length, 1);
  assert.deepEqual([rolling.player.x, rolling.player.y], [x, y]);

  const almostDone = advanceBattle(rolling, GAME_ROLL.durationMs - 1);
  assert.equal(almostDone.stats.hitsTaken, 0);
  const finished = advanceBattle(almostDone, 1);
  assert.equal(finished.player.rollMs, GAME_ROLL.followThroughMs);
  assert.equal(finished.stats.hitsTaken, 1);
});

test('roll requests during cooldown are dropped and a fresh request works after cooldown', () => {
  const playing = startGame(createGameState(makeTwoWaveStage()));
  const rolling = stepGame(playing, { roll: true }, GAME_PACING.maxDtMs, () => 0.5);
  const cooling = advanceBattle(rolling, GAME_ROLL.sequenceMs);
  assert.equal(cooling.player.rollMs, 0);
  assert.equal(cooling.player.rollCooldownMs, GAME_ROLL.cooldownMs);

  const ignored = stepGame(cooling, { roll: true }, GAME_PACING.maxDtMs, () => 0.5);
  assert.equal(ignored.player.rollMs, 0);
  assert.ok(!ignored.events.includes('roll'));
  const ready = advanceBattle(ignored, ignored.player.rollCooldownMs);
  assert.equal(ready.player.rollMs, 0);
  assert.equal(ready.player.rollCooldownMs, 0);
  const nextRoll = stepGame(ready, { roll: true }, GAME_PACING.maxDtMs, () => 0.5);
  assert.equal(nextRoll.player.rollMs, GAME_ROLL.sequenceMs);
  assert.ok(nextRoll.events.includes('roll'));
});

test('roll input is rejected during pause, fragment reading and victory phases', () => {
  const playing = startGame(createGameState(makeTwoWaveStage()));
  assert.equal(canControlGame(playing.phase), true);
  // 暫停是 UI 的閘門，與波間閱讀、過關等引擎階段一併檢查。
  assert.equal(canControlGame(playing.phase, true), false);
  for (const phase of ['intro', 'fragment', 'boss_clear', 'victory_review', 'victory_done'] as const) {
    const state = { ...playing, phase };
    const next = stepGame(state, { roll: true }, GAME_PACING.maxDtMs, () => 0.5);
    assert.equal(next.phase, phase);
    assert.equal(next.player.rollMs, 0);
    assert.equal(next.player.rollCooldownMs, 0);
    assert.ok(!next.events.includes('roll'));
  }
});

test('suit change and level-up start a squad celebration without granting a dodge', () => {
  const playing = startGame(createGameState(makeTwoWaveStage()));
  const suit = GAME_SUITS[0]!.id;
  const pickup: GameState['pickups'][number] = {
    id: 951, kind: 'suit', suit, x: playing.player.x, y: playing.player.y, vy: 0, ageMs: 0,
  };
  const collect = (state: GameState) =>
    stepGame({ ...state, pickups: [pickup] }, {}, GAME_PACING.maxDtMs, () => 0.5);
  const changed = collect({ ...playing, player: { ...playing.player, catCount: GAME_PLAYER.maxCats } });
  assert.equal(changed.player.suit, suit);
  assert.equal(getSquadPositions(changed).length, GAME_PLAYER.maxCats);
  assert.equal(changed.player.celebrationRollMs, GAME_ROLL.sequenceMs);
  assert.equal(changed.player.rollMs, 0);
  assert.equal(changed.player.invulnMs, 0);
  assert.equal(changed.player.rollCooldownMs, 0);
  assert.equal(advanceBattle(changed, GAME_ROLL.sequenceMs).player.celebrationRollMs, 0);
  const exposed = stepGame({
    ...changed,
    enemyShots: [{ id: 952, x: pickup.x, y: pickup.y, vx: 0, vy: 0, radius: GAME_PLAYER.radius }],
  }, {}, GAME_PACING.maxDtMs, () => 0.5);
  assert.equal(exposed.stats.hitsTaken, 1);

  const upgraded = collect(changed);
  assert.equal(upgraded.player.weaponLevel, changed.player.weaponLevel + 1);
  assert.equal(upgraded.player.celebrationRollMs, GAME_ROLL.sequenceMs);
  const maxed = { ...upgraded, player: { ...upgraded.player, weaponLevel: GAME_BASIC_WEAPON.maxLevel, celebrationRollMs: 0 } };
  assert.equal(collect(maxed).player.celebrationRollMs, 0);

  const dodging = stepGame(changed, { roll: true }, GAME_PACING.maxDtMs, () => 0.5);
  assert.equal(dodging.player.celebrationRollMs, 0);
  const collectedDuringDodge = collect(dodging);
  const dodgeDone = advanceBattle(collectedDuringDodge, collectedDuringDodge.player.rollMs);
  assert.equal(dodgeDone.player.rollMs, 0);
  assert.equal(dodgeDone.player.celebrationRollMs, GAME_ROLL.sequenceMs);
});

test('defeating wave elite drops scroll, recovers fragment, and recruits option cats up to 5', () => {
  let state: GameState = startGame(createGameState(makeTwoWaveStage()));
  state = {
    ...state,
    waveSpawnedMinions: state.waveTargetMinions,
    eliteSpawned: true,
    enemies: [
      {
        id: 500,
        kind: 'elite',
        variant: 'slime',
        x: state.player.x,
        y: 112,
        vx: 0,
        vy: 0,
        radius: 28,
        hp: 1,
        maxHp: 14,
        label: '第一層知識',
        slowMs: 0,
        flashMs: 0,
        fireTimerMs: 5000,
        phaseOffset: 0,
        pattern: 'hover',
      },
    ],
    bullets: [
      {
        id: 501,
        kind: 'paw',
        x: state.player.x,
        y: 112,
        vx: 0,
        vy: 0,
        radius: 10,
        damage: 5,
        pierce: 1,
        hitIds: [],
        ageMs: 0,
        maxAgeMs: 1000,
        level: 1,
        spin: 0,
      },
    ],
  };

  state = stepGame(state, {}, 16, () => 0.9);
  assert.equal(state.enemies.length, 0);
  assert.ok(state.pickups.some((p) => p.kind === 'scroll'));

  // 經過磁吸延遲，卷軸會吸向玩家並進入 fragment 微閱讀階段
  for (let i = 0; i < 40 && state.phase === 'playing'; i += 1) {
    state = stepGame(state, {}, 30, () => 0.9);
  }
  assert.equal(state.phase, 'fragment');
  assert.deepEqual(state.recoveredWaves, [0]);

  // 領取碎片後召喚第 2 隻小貓並進入最後一波 Boss
  state = claimFragmentAndContinue(state);
  assert.equal(state.phase, 'playing');
  assert.equal(state.player.catCount, 2);
  assert.equal(state.waveIndex, 1);

  // 移動後子機跟著軌跡排隊，且能擴充到上限 5 隻
  for (let i = 0; i < 30; i += 1) {
    state = stepGame(state, { moveX: 1, moveY: -0.3 }, 30, () => 0.9);
  }
  const positions = getSquadPositions({ ...state, player: { ...state.player, catCount: GAME_PLAYER.maxCats } });
  assert.equal(positions.length, GAME_PLAYER.maxCats);
  assert.ok(positions.every((p) => p.x >= 0 && p.x <= GAME_VIEW.width && p.y >= 0 && p.y <= GAME_VIEW.height));
});

test('getting hit triggers brief invulnerability without game over, and boss clear gates victory review', () => {
  let state: GameState = startGame(createGameState(makeTwoWaveStage()));
  state = {
    ...state,
    enemyShots: [{ id: 700, x: state.player.x, y: state.player.y, vx: 0, vy: 0, radius: 8 }],
  };
  state = stepGame(state, {}, 16, () => 0.5);
  assert.equal(state.phase, 'playing');
  assert.equal(state.stats.hitsTaken, 1);
  assert.ok(state.player.invulnMs > 0);
  // 被打到有打擊停頓與畫面閃光；停頓期間戰場不推進，結束後照常
  assert.equal(state.hitstopMs, GAME_JUICE.hitstopMs.playerHit);
  assert.ok(state.screenFlash);
  const frozen = stepGame(state, {}, 16, () => 0.5);
  assert.equal(frozen.player.invulnMs, state.player.invulnMs);
  for (let i = 0; i < 20 && state.hitstopMs > 0; i += 1) {
    state = stepGame(state, {}, 16, () => 0.5);
  }
  assert.equal(state.hitstopMs, 0);

  // 進入最終波收集知識卷軸 → 先進入 boss_clear 過場，再進入 victory_review
  state = {
    ...state,
    waveIndex: 1,
    pickups: [{ id: 800, kind: 'scroll', x: state.player.x, y: state.player.y, vy: 0, ageMs: 400 }],
  };
  state = stepGame(state, {}, 16, () => 0.5);
  assert.equal(state.phase, 'boss_clear');
  assert.ok(state.recoveredWaves.includes(1));

  // 計時尚未結束前維持在 boss_clear，逐幀推演完成後進入 victory_review
  state = stepBossClear(state, 30);
  assert.equal(state.phase, 'boss_clear');
  for (let i = 0; i < 60 && state.phase === 'boss_clear'; i += 1) {
    state = stepBossClear(state, 30);
  }
  assert.equal(state.phase, 'victory_review');

  // 確認 openVictoryReview 也可由 boss_clear 主動開啟，且只有 completeVictoryReview 能進 victory_done
  const forcedReview = openVictoryReview({ ...state, phase: 'boss_clear' });
  assert.equal(forcedReview.phase, 'victory_review');
  const completed = completeVictoryReview(forcedReview);
  assert.equal(completed.phase, 'victory_done');
});

test('minion spawns alternate between slime and berry variants', () => {
  let state: GameState = startGame(createGameState(makeTwoWaveStage()));
  for (let i = 0; i < 40 && state.waveSpawnedMinions < 2; i += 1) {
    state = stepGame(state, {}, 40, () => 0.5);
  }
  const variants = new Set(state.enemies.filter((e) => e.kind === 'minion').map((e) => e.variant));
  assert.ok(variants.has('slime'));
  assert.ok(variants.has('berry'));
});

test('entity caps hold under 5-cat stress and disposeGameState clears transient arrays', () => {
  let state: GameState = startGame(createGameState(makeTwoWaveStage()));
  state = {
    ...state,
    player: {
      ...state.player,
      catCount: GAME_PLAYER.maxCats,
      suit: 'tiger',
      weaponLevel: 3,
    },
  };

  for (let i = 0; i < 600; i += 1) {
    if (state.phase !== 'playing') break;
    state = stepGame(state, { moveX: Math.sin(i * 0.1) }, 16, () => 0.5);
    assert.ok(state.bullets.length <= GAME_LIMITS.maxBullets, `bullets exceeded: ${state.bullets.length}`);
    assert.ok(state.enemyShots.length <= GAME_LIMITS.maxEnemyShots, `enemyShots exceeded: ${state.enemyShots.length}`);
    assert.ok(state.particles.length <= GAME_LIMITS.maxParticles, `particles exceeded: ${state.particles.length}`);
    assert.ok(state.pickups.length <= GAME_LIMITS.maxPickups, `pickups exceeded: ${state.pickups.length}`);
    assert.ok(state.enemies.length <= GAME_LIMITS.maxEnemies, `enemies exceeded: ${state.enemies.length}`);
  }

  const disposed = disposeGameState(state);
  assert.equal(disposed.bullets.length, 0);
  assert.equal(disposed.enemyShots.length, 0);
  assert.equal(disposed.particles.length, 0);
  assert.equal(disposed.pickups.length, 0);
  assert.equal(disposed.enemies.length, 0);
  assert.equal(disposed.player.trail.length, 0);
});

test('stepGame clears stale events on dt=0 and trim preserves boss ahead of minions', () => {
  const started = startGame(createGameState(makeTwoWaveStage()));
  assert.ok(started.events.length > 0);
  const dtZero = stepGame(started, {}, 0, () => 0.5);
  assert.equal(dtZero.events.length, 0);

  const manyEnemies: GameState['enemies'] = [
    {
      id: 1,
      kind: 'boss',
      variant: 'slime',
      x: 180,
      y: 168,
      vx: 0,
      vy: 0,
      radius: 44,
      hp: 100,
      maxHp: 100,
      label: 'BOSS',
      slowMs: 0,
      flashMs: 0,
      fireTimerMs: 9999,
      phaseOffset: 0,
      pattern: 'hover',
    },
    ...Array.from({ length: GAME_LIMITS.maxEnemies + 4 }, (_, idx) => ({
      id: 10 + idx,
      kind: 'minion' as const,
      variant: 'slime' as const,
      x: 100,
      y: 100,
      vx: 0,
      vy: 10,
      radius: 20,
      hp: 10,
      maxHp: 10,
      label: 'm',
      slowMs: 0,
      flashMs: 0,
      fireTimerMs: 9999,
      phaseOffset: 0,
      pattern: 'march' as const,
    })),
  ];

  const afterTrim = stepGame({ ...started, waveIndex: 1, eliteSpawned: true, enemies: manyEnemies }, {}, 16, () => 0.5);
  assert.equal(afterTrim.enemies.length, GAME_LIMITS.maxEnemies);
  assert.ok(afterTrim.enemies.some((e) => e.kind === 'boss'));
});

test('claimFragmentAndContinue transitions cleanly to victory_review when no next wave exists', () => {
  const state = startGame(createGameState(makeTwoWaveStage()));
  const lastWaveIdx = state.stage.waves.length - 1;
  const fragmentAtLast: GameState = { ...state, phase: 'fragment', waveIndex: lastWaveIdx };
  const reviewed = claimFragmentAndContinue(fragmentAtLast);
  assert.equal(reviewed.phase, 'victory_review');
});

test('hit feedback: bullets knock minions back with an impact star; kills splat with falling drops', () => {
  let state: GameState = startGame(createGameState(makeTwoWaveStage()));
  const enemy = {
    id: 900,
    kind: 'minion' as const,
    variant: 'slime' as const,
    x: 180,
    y: 200,
    vx: 0,
    vy: 0,
    radius: 20,
    hp: 100,
    maxHp: 100,
    label: '',
    slowMs: 0,
    flashMs: 0,
    fireTimerMs: 99999,
    phaseOffset: 0,
    pattern: 'hover' as const,
  };
  const bullet = (id: number) => ({
    id,
    kind: 'paw' as const,
    x: 180,
    y: 200,
    vx: 0,
    vy: 0,
    radius: 6,
    damage: 1,
    pierce: 1,
    ageMs: 0,
    maxAgeMs: 1000,
    hitIds: [] as number[],
    level: 1 as const,
    spin: 0,
  });
  state = { ...state, player: { ...state.player, fireCooldownMs: 99999 }, enemies: [enemy], bullets: [bullet(901)] };
  state = stepGame(state, {}, 16, () => 0.5);
  const hit = state.enemies.find((e) => e.id === 900);
  assert.ok(hit);
  assert.ok(hit.flashMs > 0);
  assert.ok(state.particles.some((p) => p.kind === 'star'));
  // 小怪被打不停頓（子彈太密會一直卡）
  assert.equal(state.hitstopMs, 0);

  state = {
    ...state,
    enemies: state.enemies.map((e) => ({ ...e, hp: 1, x: 180, y: 200 })),
    bullets: [bullet(902)],
  };
  state = stepGame(state, {}, 16, () => 0.5);
  assert.equal(state.enemies.some((e) => e.id === 900), false);
  const drops = state.particles.filter((p) => p.kind === 'drop');
  assert.ok(drops.length > 0);
  const before = drops[0]!.vy;
  const later = stepGame(state, {}, 16, () => 0.5).particles.find((p) => p.kind === 'drop');
  assert.ok(later && later.vy > before, '黏液滴要受重力往下掉');
  assert.ok(state.particles.length <= GAME_LIMITS.maxParticles);
});
