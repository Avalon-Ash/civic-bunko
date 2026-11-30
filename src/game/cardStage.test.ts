import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CardFile } from '../core/types';
import { GAME_BIOMES, GAME_VIEW_MIX } from '../core/constants/game';
import { buildGameStage, extractKeywords, parseFaceStudyParts, pickBiome, pickView } from './cardStage';

test('extractKeywords parses concise study fragments and deduplicates', () => {
  const kw = extractKeywords([
    '憲法：國家根本大法，最高位階',
    '法律：立法院通過、總統公布；法律（法、律、條例、通則）',
    '憲法：國家根本大法，最高位階',
  ]);
  assert.ok(kw.includes('憲法'));
  assert.ok(kw.includes('國家根本大法'));
  assert.ok(kw.includes('立法院通過'));
  assert.equal(new Set(kw).size, kw.length);
  assert.ok(kw.every((k) => k.length >= 2 && k.length <= 8));
});

test('pickBiome deterministically maps seeds across valid RPG biomes', () => {
  const validIds = new Set(GAME_BIOMES.map((b) => b.id));
  const picked = new Set<string>();
  for (let i = 0; i < 40; i += 1) {
    const id = pickBiome(`subj-${i % 5}:card-${i}`);
    assert.ok(validIds.has(id));
    assert.equal(id, pickBiome(`subj-${i % 5}:card-${i}`));
    picked.add(id);
  }
  assert.ok(picked.size >= 4);
});

test('buildGameStage turns faces into waves with Boss on the final wave and handles empty faces', () => {
  const stage = buildGameStage({
    id: 'test-card-1',
    title: '測試卡片',
    hook: '一句話重點',
    subjectKey: 's1',
    faces: [
      { heading: '第一層', lines: ['重點甲：說明乙'] },
      { heading: '第二層', lines: ['重點丙：說明丁'] },
      { heading: '第三層', lines: ['重點戊：說明己'] },
    ],
  });

  assert.equal(stage.waves.length, 3);
  assert.equal(stage.waves[0]?.isBoss, false);
  assert.equal(stage.waves[1]?.isBoss, false);
  assert.equal(stage.waves[2]?.isBoss, true);
  assert.equal(stage.waves[2]?.heading, '第三層');

  const fallback = buildGameStage({
    id: 'empty-card',
    title: '空面卡',
    hook: '保底重點',
    subjectKey: null,
    faces: [],
  });
  assert.equal(fallback.waves.length, 1);
  assert.equal(fallback.waves[0]?.isBoss, true);
  assert.equal(fallback.waves[0]?.heading, '空面卡');
});

test('buildGameStage supports real pack cards cleanly', () => {
  const raw = readFileSync(join(process.cwd(), 'data/packs/local4-civil/cards/concept.json'), 'utf8');
  const file = JSON.parse(raw) as CardFile;
  assert.ok(file.cards.length > 0);
  for (const card of file.cards) {
    const stage = buildGameStage(card);
    assert.ok(stage.waves.length >= 1);
    assert.equal(stage.waves[stage.waves.length - 1]?.isBoss, true);
    for (const w of stage.waves) {
      assert.ok(w.keywords.length > 0);
    }
  }
});

test('pickView is stable per card and mixes both views across real cards near behindShare', () => {
  const dir = join(process.cwd(), 'data/packs/local4-civil/cards');
  const ids = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .flatMap((f) => (JSON.parse(readFileSync(join(dir, f), 'utf8')) as CardFile).cards.map((c) => c.id));
  assert.ok(ids.length > 20);
  let behind = 0;
  for (const id of ids) {
    const v = pickView(id);
    assert.equal(v, pickView(id));
    assert.equal(buildGameStage({ id, title: 't', hook: 'h', subjectKey: null, faces: [] }).view, v);
    if (v === 'behind') behind += 1;
  }
  const share = behind / ids.length;
  assert.ok(Math.abs(share - GAME_VIEW_MIX.behindShare) < 0.15, `behind share ${share}`);
});

test('parseFaceStudyParts extracts rotating pastel pills and preserves all lines', () => {
  const parts = parseFaceStudyParts(
    [
      '憲法：國家根本大法，最高',
      '法律：立法院通過、總統公布',
      '命令：行政機關訂定',
    ],
    '備用重點',
  );
  assert.equal(parts.pills.length, 3);
  assert.equal(parts.pills[0]?.tone, 'blue');
  assert.equal(parts.pills[1]?.tone, 'pink');
  assert.equal(parts.pills[2]?.tone, 'mint');
  assert.equal(parts.mainLine, '憲法：國家根本大法，最高');
  assert.deepEqual(parts.extraLines, ['法律：立法院通過、總統公布', '命令：行政機關訂定']);

  const emptyParts = parseFaceStudyParts([], '一句話保底');
  assert.equal(emptyParts.mainLine, '一句話保底');
  assert.equal(emptyParts.extraLines.length, 0);
});
