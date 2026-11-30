import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_QUIZ } from '../core/constants/game';
import type { CardFile, OfficialQuestion, PaperFile, QuestionId } from '../core/types';
import { buildRunnerQuiz, buildWhackRounds, cardLineItems, officialQuizItem } from './quiz';

const PACK = join(process.cwd(), 'data/packs/local4-civil');
const questions = new Map<QuestionId, OfficialQuestion>();
for (const f of readdirSync(join(PACK, 'official')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  const paper = JSON.parse(readFileSync(join(PACK, 'official', f), 'utf8')) as PaperFile;
  for (const q of paper.questions ?? []) questions.set(q.id, q);
}
const cards = readdirSync(join(PACK, 'cards'))
  .filter((f) => f.endsWith('.json'))
  .flatMap((f) => (JSON.parse(readFileSync(join(PACK, 'cards', f), 'utf8')) as CardFile).cards);

function rngOf(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('official items keep the official options and answers untouched', () => {
  let used = 0;
  for (const q of questions.values()) {
    const item = officialQuizItem(q);
    if (!item) continue;
    used += 1;
    assert.deepEqual(item.options, q.options);
    assert.deepEqual(item.answers.map((i) => 'ABCD'[i]), q.answer);
    assert.equal(item.prompt, q.stem);
    assert.ok(q.stem.length <= GAME_QUIZ.maxStemChars);
    assert.equal(q.groupId, null);
  }
  assert.ok(used > 100, `usable official ${used}`);
});

test('card line items only use the card own text and have exactly one right heading', () => {
  for (const card of cards) {
    for (const item of cardLineItems(card)) {
      assert.deepEqual(item.options, card.faces.map((f) => f.heading));
      assert.equal(item.answers.length, 1);
      const face = card.faces[item.answers[0]!]!;
      assert.ok(face.lines.some((l) => l.trim() === item.prompt));
      card.faces.forEach((f, j) => {
        if (j !== item.answers[0]) assert.ok(!f.lines.some((l) => l.includes(item.prompt)));
      });
    }
  }
});

test('whack decoys never appear in the target face text', () => {
  for (const card of cards) {
    for (const r of buildWhackRounds(card, rngOf(1))) {
      const face = card.faces[r.faceIndex]!;
      const text = [face.heading, ...face.lines].join('\n');
      for (const t of r.targets) assert.ok(text.includes(t), `${card.id} target ${t}`);
      for (const d of r.decoys) assert.ok(!text.includes(d), `${card.id} decoy ${d}`);
      assert.ok(r.decoys.length >= GAME_QUIZ.minDecoys);
    }
  }
});

test('most real cards can play runner and whack', () => {
  let runner = 0;
  let whack = 0;
  for (const card of cards) {
    const quiz = buildRunnerQuiz(card, (id) => questions.get(id), rngOf(2));
    assert.ok(quiz.length <= GAME_QUIZ.runnerGates);
    if (quiz.length >= GAME_QUIZ.minRunnerGates) runner += 1;
    if (buildWhackRounds(card, rngOf(3)).length >= GAME_QUIZ.minWhackRounds) whack += 1;
  }
  assert.ok(runner >= cards.length * 0.6, `runner playable ${runner}/${cards.length}`);
  assert.ok(whack >= cards.length * 0.6, `whack playable ${whack}/${cards.length}`);
  console.log(`runner playable ${runner}/${cards.length}, whack playable ${whack}/${cards.length}`);
});
