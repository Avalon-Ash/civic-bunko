import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dispatch } from '../core/commands';
import { createWorld } from '../core/world';
import { exportProgress, importProgress } from '../systems/persistence';
import { catHintOn } from './cat';

describe('小貓猜答案開關', () => {
  it('沒設定視為關閉，可以打開再關掉', () => {
    const world = createWorld();
    assert.equal(catHintOn(world), false);
    dispatch(world, { type: 'setCatHint', on: true });
    assert.equal(catHintOn(world), true);
    dispatch(world, { type: 'setCatHint', on: false });
    assert.equal(catHintOn(world), false);
  });

  it('存檔匯出再匯入後保留；格式不對就當沒設定', () => {
    const world = createWorld();
    dispatch(world, { type: 'setCatHint', on: true });
    const other = createWorld();
    assert.deepEqual(importProgress(other, exportProgress(world)), { ok: true });
    assert.equal(catHintOn(other), true);

    const parsed = JSON.parse(exportProgress(world));
    parsed.settings.catHint = 'yes';
    const bad = createWorld();
    assert.deepEqual(importProgress(bad, JSON.stringify(parsed)), { ok: true });
    assert.equal(catHintOn(bad), false);
  });
});
