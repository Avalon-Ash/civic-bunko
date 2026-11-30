import assert from 'node:assert/strict';
import test from 'node:test';
import { createGameAssetCache, type CanvasSurface } from './spriteCache';

interface FakeCanvas extends CanvasSurface {
  paintCount: number;
}

function makeFakeFactory() {
  const created: FakeCanvas[] = [];
  const createCanvas = (width: number, height: number): FakeCanvas => {
    const surface: FakeCanvas = {
      width,
      height,
      paintCount: 0,
      getContext() {
        return {
          setTransform() {},
        } as unknown as CanvasRenderingContext2D;
      },
    };
    created.push(surface);
    return surface;
  };
  return { created, createCanvas };
}

test('getBiomeStrip caches same biome and releases previous biome surface on switch', () => {
  const { created, createCanvas } = makeFakeFactory();
  const cache = createGameAssetCache({ maxEntries: 4, createCanvas });

  const s1 = cache.getBiomeStrip('meadow', false, 2, () => {});
  const s1Again = cache.getBiomeStrip('meadow', false, 2, () => {});
  assert.equal(s1, s1Again);
  assert.equal(created.length, 1);
  assert.ok(s1 && s1.width > 0 && s1.height > 0);

  // 切換地貌時，舊的地貌離屏畫布必須立刻歸零釋放
  const s2 = cache.getBiomeStrip('snow', false, 2, () => {});
  assert.notEqual(s1, s2);
  assert.equal(created.length, 2);
  assert.equal(created[0]?.width, 0);
  assert.equal(created[0]?.height, 0);
  assert.equal(cache.stats().disposedCount, 1);
});

test('getSprite enforces LRU capacity and reclaims evicted surfaces', () => {
  const { created, createCanvas } = makeFakeFactory();
  const cache = createGameAssetCache({ maxEntries: 2, createCanvas });

  cache.getSprite('a', 32, 32, 1, () => {});
  cache.getSprite('b', 32, 32, 1, () => {});
  // 命中 a，使 b 成為最久未使用
  cache.getSprite('a', 32, 32, 1, () => {});
  cache.getSprite('c', 32, 32, 1, () => {});

  assert.equal(cache.stats().spriteCount, 2);
  // b (created[1]) 應被淘汰並歸零回收
  assert.equal(created[1]?.width, 0);
  assert.equal(created[1]?.height, 0);
  assert.ok((created[0]?.width ?? 0) > 0);
  assert.ok((created[2]?.width ?? 0) > 0);

  cache.dispose();
  assert.equal(cache.stats().spriteCount, 0);
  assert.equal(cache.stats().biomeCached, false);
  assert.ok(created.every((c) => c.width === 0 && c.height === 0));
});
