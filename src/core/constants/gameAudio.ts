// SSOT：小遊戲「貓咪史萊姆奪回戰」的配樂與音效（Web Audio 即時合成，沒有音檔）。
// 規格在 docs/plans/game-art.md §5：原創旋律、C 大調／A 小調五聲音階、三角波木琴＋三角波低音，王戰加低木鼓。
// 音量要比點小貓的貓叫（MEOW_TARGET_RMS 0.028）小 6 dB 以上：讀書用的 App，背景音樂要退在提示音後面。
import type { ToneSpec } from '../types';

/** 科學音高 → 赫茲（A4 = 440） */
const SEMITONE: Readonly<Record<string, number>> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
export function noteHz(name: string): number {
  const letter = name[0] ?? 'A';
  const octave = Number(name.slice(1));
  const n = (SEMITONE[letter] ?? 0) + (octave - 4) * 12;
  return 440 * 2 ** (n / 12);
}

/** 一小節：和弦根音與五度（低音在第 1、3 拍）、四拍旋律（'-' 是休止） */
export interface GameMusicBar {
  root: string;
  fifth: string;
  melody: readonly [string, string, string, string];
}

export interface GameMusicTrack {
  bpm: number;
  bars: readonly GameMusicBar[];
  loop: boolean;
  /** 王戰：每小節第一拍加一下低木鼓 */
  kick: boolean;
  /** 進到這段後晚多久才起拍（毫秒） */
  delayMs: number;
}

export type GameTrackId = 'intro' | 'battle' | 'boss' | 'clear';

export const GAME_MUSIC: Readonly<Record<GameTrackId, GameMusicTrack>> = {
  /** 開場：像從圖卡準備出門 */
  intro: {
    bpm: 90,
    loop: true,
    kick: false,
    delayMs: 0,
    bars: [
      { root: 'C3', fifth: 'G3', melody: ['E5', 'G5', 'A5', '-'] },
      { root: 'G3', fifth: 'D4', melody: ['D5', 'G5', 'E5', '-'] },
    ],
  },
  /** 遊玩：短木琴與輕彈低音 */
  battle: {
    bpm: 112,
    loop: true,
    kick: false,
    delayMs: 0,
    bars: [
      { root: 'C3', fifth: 'G3', melody: ['E5', 'G5', 'A5', 'G5'] },
      { root: 'A2', fifth: 'E3', melody: ['E5', 'C5', 'D5', '-'] },
      { root: 'F3', fifth: 'C4', melody: ['A4', 'C5', 'E5', 'D5'] },
      { root: 'G3', fifth: 'D4', melody: ['G4', 'D5', 'G5', '-'] },
    ],
  },
  /** 王戰：A 小調五聲、旋律低一點、頭拍低木鼓 */
  boss: {
    bpm: 128,
    loop: true,
    kick: true,
    delayMs: 0,
    bars: [
      { root: 'A2', fifth: 'E3', melody: ['A4', 'C5', 'E5', 'C5'] },
      { root: 'G2', fifth: 'D3', melody: ['G4', 'A4', 'D5', '-'] },
      { root: 'F2', fifth: 'C3', melody: ['A4', 'C5', 'D5', 'C5'] },
      { root: 'E2', fifth: 'B2', melody: ['E4', 'G4', 'E4', '-'] },
    ],
  },
  /** 過關：上行後落穩，只播一次，讓閱讀安靜 */
  clear: {
    bpm: 104,
    loop: false,
    kick: false,
    delayMs: 180,
    bars: [
      { root: 'F3', fifth: 'C4', melody: ['A4', 'C5', 'E5', 'G5'] },
      { root: 'C3', fifth: 'G3', melody: ['E5', 'G5', 'C6', '-'] },
    ],
  },
};

/** 三路音量與排程 */
export const GAME_AUDIO_MIX = {
  /** 旋律、低音、木鼓每個音的峰值 */
  melodyGain: 0.018,
  bassGain: 0.018,
  kickGain: 0.03,
  /** 旋律音長＝一拍的幾成（短衰減）；低音長＝幾拍 */
  melodyLenBeats: 0.85,
  bassLenBeats: 1.6,
  /** 排程：每隔多久看一次、往後排多遠（秒） */
  tickMs: 50,
  lookaheadSec: 0.12,
  /** 換段與停止時淡出的時間常數（秒）；約 3 倍時間收乾淨（目標 80 ms 內） */
  fadeSec: 0.025,
  /** 射擊、命中、打爆這類很密的聲音，同時最多幾聲 */
  denseMax: 2,
} as const;

export interface GameSfxSpec {
  tones: readonly ToneSpec[];
  /** 同一種聲音最短間隔（毫秒） */
  cooldownMs: number;
  /** 很密的聲音：受 denseMax 限制 */
  dense: boolean;
}

const tone = (wave: ToneSpec['wave'], from: number, dur: number, gain: number, at = 0, to?: number): ToneSpec =>
  to === undefined ? { wave, from, at, dur, gain } : { wave, from, to, at, dur, gain };

/** 每個遊戲事件的聲音（事件定義在 src/game/engine.ts 的 GameSfxEvent；meow 走 App 的貓叫錄音） */
export const GAME_SFX = {
  shoot: { tones: [tone('sine', 460, 0.032, 0.009, 0, 330)], cooldownMs: 180, dense: true },
  impact: { tones: [tone('triangle', 740, 0.042, 0.011, 0, 520)], cooldownMs: 120, dense: true },
  pop: { tones: [tone('sine', 380, 0.085, 0.02, 0, 680)], cooldownMs: 100, dense: true },
  powerup: {
    tones: [tone('triangle', noteHz('C5'), 0.08, 0.02), tone('triangle', noteHz('G5'), 0.08, 0.02, 0.08)],
    cooldownMs: 0,
    dense: false,
  },
  levelup: {
    tones: [
      tone('triangle', noteHz('C5'), 0.09, 0.022),
      tone('triangle', noteHz('E5'), 0.09, 0.022, 0.08),
      tone('triangle', noteHz('C6'), 0.12, 0.022, 0.16),
    ],
    cooldownMs: 0,
    dense: false,
  },
  roll: { tones: [tone('triangle', 560, 0.12, 0.014, 0, 230)], cooldownMs: 0, dense: false },
  hit: { tones: [tone('triangle', 260, 0.13, 0.026, 0, 160)], cooldownMs: 0, dense: false },
  summon: {
    tones: [tone('sine', noteHz('G5'), 0.11, 0.02), tone('sine', noteHz('A5'), 0.11, 0.02, 0.1)],
    cooldownMs: 0,
    dense: false,
  },
  bossIn: {
    tones: [
      tone('sine', 180, 0.12, 0.03, 0, 110),
      tone('sine', 180, 0.12, 0.03, 0.18, 110),
      tone('triangle', noteHz('A3'), 0.14, 0.018, 0.18),
    ],
    cooldownMs: 0,
    dense: false,
  },
  boss: {
    tones: [
      tone('triangle', noteHz('E5'), 0.12, 0.024),
      tone('triangle', noteHz('C5'), 0.12, 0.024, 0.12),
      tone('triangle', noteHz('A4'), 0.18, 0.024, 0.24),
    ],
    cooldownMs: 0,
    dense: false,
  },
  clear: {
    tones: [tone('sine', noteHz('C5'), 0.15, 0.018), tone('sine', noteHz('G5'), 0.15, 0.018)],
    cooldownMs: 0,
    dense: false,
  },
  fragment: {
    tones: [tone('triangle', noteHz('G5'), 0.1, 0.018), tone('triangle', noteHz('C6'), 0.14, 0.018, 0.08)],
    cooldownMs: 0,
    dense: false,
  },
} as const satisfies Record<string, GameSfxSpec>;

export type GameSfxName = keyof typeof GAME_SFX;
