import assert from 'node:assert/strict';
import test from 'node:test';
import { GAME_AUDIO_MIX, GAME_MUSIC, GAME_SFX, noteHz } from './gameAudio';
import { MEOW_TARGET_RMS } from './sound';

test('noteHz follows scientific pitch (A4 = 440)', () => {
  assert.equal(noteHz('A4'), 440);
  assert.ok(Math.abs(noteHz('C5') - 523.25) < 0.01);
  assert.ok(Math.abs(noteHz('E2') - 82.41) < 0.01);
});

test('every music bar has four beats and real notes', () => {
  for (const [id, track] of Object.entries(GAME_MUSIC)) {
    assert.ok(track.bars.length > 0, id);
    for (const bar of track.bars) {
      assert.equal(bar.melody.length, 4, id);
      for (const n of [bar.root, bar.fifth, ...bar.melody]) {
        if (n === '-') continue;
        assert.ok(Number.isFinite(noteHz(n)) && noteHz(n) > 60 && noteHz(n) < 2200, `${id} ${n}`);
      }
    }
  }
});

test('game sounds stay at least 6 dB under the meow clips (docs/plans/game-art.md §5)', () => {
  // 每段貓叫都被調到 MEOW_TARGET_RMS；正弦／三角波一直維持峰值時 RMS ≈ 峰值 × 0.71，所以峰值上限 ≈ 一半的 RMS ÷ 0.71
  const limitPeak = MEOW_TARGET_RMS / 2 / 0.71; // −6 dB ≈ ×0.5
  const peaks = [
    GAME_AUDIO_MIX.melodyGain,
    GAME_AUDIO_MIX.bassGain,
    GAME_AUDIO_MIX.kickGain,
    ...Object.values(GAME_SFX).flatMap((s) => s.tones.map((t) => t.gain)),
  ];
  // 單一個音的峰值都要在上限附近以下（音會衰減，實際 RMS 更低）；最大的不超過上限的 1.6 倍。
  // 這個倍數的依據：2026-11-30 用 tools/gallery/game-audio-meter.html 離線算出，這組增益下
  // 配樂 RMS 比貓叫低 15.8–16.5 dB、各音效低 11.3–19.7 dB、最密混音峰值低 6.6 dB，都過 §5 門檻；
  // 調增益前先重跑那一頁，不要只靠這條測試。
  for (const p of peaks) assert.ok(p <= limitPeak * 1.6, `peak ${p} > ${limitPeak * 1.6}`);
  assert.ok(GAME_AUDIO_MIX.melodyGain <= limitPeak, 'melody must stay under the meow');
});
