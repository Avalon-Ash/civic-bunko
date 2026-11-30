import assert from 'node:assert/strict';
import test from 'node:test';
import { GAME_WHACK } from '../core/constants/game';
import type { GameWhackRound } from './quiz';
import { continueWhack, createWhackState, hitWhack, startWhack, stepWhack, type WhackState } from './whack';

const ROUNDS: GameWhackRound[] = [
  { faceIndex: 0, heading: '第一層', targets: ['訴願', '三十日'], decoys: ['撤銷訴訟', '兩個月', '行政法院'] },
  { faceIndex: 1, heading: '第二層', targets: ['撤銷訴訟'], decoys: ['訴願', '三十日'] },
];

function run(state: WhackState, ms: number, rng: () => number = () => 0.3): WhackState {
  let s = state;
  for (let t = 0; t < ms; t += 16) s = stepWhack(s, 16, rng);
  return s;
}

test('idle play still finishes every round by time and reaches clear (no fail state)', () => {
  let s = startWhack(createWhackState(ROUNDS));
  for (let r = 0; r < ROUNDS.length; r += 1) {
    s = run(s, GAME_WHACK.roundMs + 100);
    assert.equal(s.phase, 'fragment');
    s = continueWhack(s);
  }
  assert.equal(s.phase, 'clear');
});

test('moles only show this round words and never two at the same hole', () => {
  let s = startWhack(createWhackState(ROUNDS));
  let i = 0;
  const rng = () => ((i = (i * 37 + 11) % 100) / 100);
  for (let t = 0; t < 8000; t += 16) {
    s = stepWhack(s, 16, rng);
    const holes = s.moles.filter((m) => !m.hit).map((m) => m.hole);
    assert.equal(new Set(holes).size, holes.length);
    for (const m of s.moles) {
      assert.ok([...ROUNDS[0]!.targets, ...ROUNDS[0]!.decoys].includes(m.word));
      assert.equal(m.target, ROUNDS[0]!.targets.includes(m.word));
    }
  }
});

test('hitting targets counts good, decoys count bad, and finding all ends the round early', () => {
  let s = startWhack(createWhackState(ROUNDS));
  let guard = 0;
  while (s.phase === 'playing' && guard < 5000) {
    s = stepWhack(s, 16, () => 0.1);
    for (const m of s.moles) if (!m.hit) s = hitWhack(s, m.hole);
    guard += 1;
  }
  assert.equal(s.phase, 'fragment');
  assert.ok(guard * 16 < GAME_WHACK.roundMs, 'ended before the timer');
  assert.ok(s.good >= ROUNDS[0]!.targets.length);
});

test('hitting an empty hole or an already hit mole does nothing', () => {
  let s = startWhack(createWhackState(ROUNDS));
  s = run(s, 50);
  const before = s;
  const emptyHole = [...Array(9).keys()].find((h) => !s.moles.some((m) => m.hole === h))!;
  assert.equal(hitWhack(s, emptyHole), before);
  const mole = s.moles[0]!;
  s = hitWhack(s, mole.hole);
  const again = hitWhack(s, mole.hole);
  assert.equal(again.good + again.bad, s.good + s.bad);
});
