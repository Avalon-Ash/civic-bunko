import assert from 'node:assert/strict';
import test from 'node:test';
import { GAME_RUNNER } from '../core/constants/game';
import type { GameQuizItem } from './quiz';
import { RUNNER_PLAYER_Y, createRunnerState, laneX, readMs, setRunnerLane, startRunner, stepRunner, type RunnerState } from './runner';

const ITEMS: GameQuizItem[] = [
  { prompt: '訴願期間？', options: ['10 日', '30 日', '2 個月', '3 個月'], answers: [1], source: 'official', ref: 'q1' },
  { prompt: '這句是哪一層？', options: ['第一層', '第二層', '第三層'], answers: [2], source: 'card', ref: 'c#3' },
];

function runUntil(s: RunnerState, pred: (s: RunnerState) => boolean, limitMs = 60000): RunnerState {
  for (let t = 0; t < limitMs && !pred(s); t += 16) s = stepRunner(s, 16);
  return s;
}

test('idle runner answers every gate (wrong or right) and reaches clear', () => {
  let s = startRunner(createRunnerState(ITEMS));
  s = runUntil(s, (x) => x.phase === 'clear');
  assert.equal(s.phase, 'clear');
  assert.equal(s.index, ITEMS.length);
});

test('the lane the cat stands in when the gate arrives is the answer', () => {
  let s = startRunner(createRunnerState(ITEMS));
  s = setRunnerLane(s, 1);
  s = runUntil(s, (x) => x.feedback !== null);
  assert.equal(s.feedback?.chosen, 1);
  assert.equal(s.feedback?.correct, true);
  assert.equal(s.catCount, 2);
  assert.equal(s.good, 1);
  s = runUntil(s, (x) => x.feedback === null && x.index === 1);
  s = setRunnerLane(s, 0);
  s = runUntil(s, (x) => x.feedback !== null);
  assert.equal(s.feedback?.correct, false);
  assert.equal(s.catCount, 2, 'a wrong answer never removes cats');
});

test('gates take longer to arrive for longer questions, within limits', () => {
  const short = readMs(ITEMS[1]!);
  const long = readMs({ ...ITEMS[0]!, prompt: '很長'.repeat(40) });
  assert.ok(long > short);
  assert.ok(short >= GAME_RUNNER.minReadMs && long <= GAME_RUNNER.maxReadMs);
  let s = startRunner(createRunnerState(ITEMS));
  const t0 = s.elapsedMs;
  s = runUntil(s, (x) => (x.gateY ?? -Infinity) >= RUNNER_PLAYER_Y);
  assert.ok(Math.abs(s.elapsedMs - t0 - readMs(ITEMS[0]!)) < 50);
});

test('lanes are clamped to the option count', () => {
  let s = startRunner(createRunnerState(ITEMS));
  s = setRunnerLane(s, 99);
  assert.equal(s.player.lane, ITEMS[0]!.options.length - 1);
  s = setRunnerLane(s, -5);
  assert.equal(s.player.lane, 0);
  assert.equal(laneX(0, 1), 180);
});
