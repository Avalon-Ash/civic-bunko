import assert from 'node:assert/strict';
import test from 'node:test';
import { GAME_PLAYS } from '../core/constants/game';
import { GAME_PLAY_IDS, parsePlayOverride, pickPlay } from './plays';

function seq(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length]!;
}

test('pickPlay follows GAME_PLAYS weights', () => {
  const counts = new Map<string, number>();
  const N = 4000;
  for (let i = 0; i < N; i += 1) {
    const id = pickPlay(seq([(i + 0.5) / N]));
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const total = GAME_PLAY_IDS.reduce((s, id) => s + GAME_PLAYS[id].weight, 0);
  for (const id of GAME_PLAY_IDS) {
    const share = (counts.get(id) ?? 0) / N;
    assert.ok(Math.abs(share - GAME_PLAYS[id].weight / total) < 0.01, `${id} ${share}`);
  }
});

test('pickPlay skips unavailable plays and falls back to the first play', () => {
  const only = GAME_PLAY_IDS[GAME_PLAY_IDS.length - 1]!;
  for (const r of [0, 0.3, 0.99]) {
    assert.equal(pickPlay(seq([r]), (id) => id === only), only);
  }
  assert.equal(pickPlay(seq([0.5]), () => false), GAME_PLAY_IDS[0]);
});

test('parsePlayOverride only accepts known plays', () => {
  for (const id of GAME_PLAY_IDS) assert.equal(parsePlayOverride(id), id);
  assert.equal(parsePlayOverride('nope'), null);
  assert.equal(parsePlayOverride(null), null);
});
