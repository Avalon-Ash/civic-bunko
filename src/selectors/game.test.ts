import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dispatch } from '../core/commands';
import { createWorld } from '../core/world';
import { pickPlay } from '../game/plays';
import { exportProgress, importProgress } from '../systems/persistence';
import { gamePlayOn, gamePlayToggles } from './game';

describe('小遊戲玩法開關', () => {
  it('沒設定全部開著；關掉再打開', () => {
    const world = createWorld();
    assert.ok(gamePlayToggles(world).every((p) => p.on));
    dispatch(world, { type: 'setGamePlay', play: 'whack', on: false });
    assert.equal(gamePlayOn(world, 'whack'), false);
    dispatch(world, { type: 'setGamePlay', play: 'whack', on: true });
    assert.equal(gamePlayOn(world, 'whack'), true);
    assert.equal(world.settings.gamePlaysOff, undefined);
  });

  it('至少留一種：關掉最後一種不理會', () => {
    const world = createWorld();
    dispatch(world, { type: 'setGamePlay', play: 'shooter', on: false });
    dispatch(world, { type: 'setGamePlay', play: 'shooterBehind', on: false });
    dispatch(world, { type: 'setGamePlay', play: 'whack', on: false });
    dispatch(world, { type: 'setGamePlay', play: 'runner', on: false });
    assert.deepEqual(
      gamePlayToggles(world).filter((p) => p.on).map((p) => p.id),
      ['runner'],
    );
  });

  it('存檔匯出再匯入後保留；不認得的、全部關掉、格式不對當沒設定', () => {
    const world = createWorld();
    dispatch(world, { type: 'setGamePlay', play: 'runner', on: false });
    const other = createWorld();
    assert.deepEqual(importProgress(other, exportProgress(world)), { ok: true });
    assert.deepEqual(other.settings.gamePlaysOff, ['runner']);

    for (const bad of ['runner', ['nope'], ['shooter', 'shooterBehind', 'whack', 'runner']]) {
      const parsed = JSON.parse(exportProgress(world));
      parsed.settings.gamePlaysOff = bad;
      const w = createWorld();
      assert.deepEqual(importProgress(w, JSON.stringify(parsed)), { ok: true });
      assert.equal(w.settings.gamePlaysOff, undefined, JSON.stringify(bad));
    }
  });
});

describe('pickPlay 照開關抽', () => {
  it('關掉的不抽', () => {
    for (let i = 0; i < 50; i++) {
      const r = (i + 0.5) / 50;
      assert.notEqual(pickPlay(() => r, () => true, (id) => id !== 'whack' && id !== 'shooter'), 'whack');
      assert.notEqual(pickPlay(() => r, () => true, (id) => id !== 'whack' && id !== 'shooter'), 'shooter');
    }
  });

  it('開著的這張卡都玩不了時，改從玩得了的抽', () => {
    assert.equal(pickPlay(() => 0.5, (id) => id === 'shooter', (id) => id === 'runner'), 'shooter');
  });
});
