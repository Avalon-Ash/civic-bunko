// 小遊戲的音軌：配樂排程與事件音效。聲音內容在 core/constants/gameAudio.ts；
// 叫醒、恢復、iOS 靜音鍵沿用 App 的音效播放器（sound.ts／soundPlayer.ts），這裡只在音訊醒著時排音。
import {
  GAME_AUDIO_MIX as MIX,
  GAME_MUSIC,
  GAME_SFX,
  noteHz,
  type GameSfxName,
  type GameTrackId,
} from "../../core/constants/gameAudio";
import { SOUND_FLOOR } from "../../core/constants/sound";
import type { GameSfxEvent } from "../../game/engine";
import { playSound, runningAudio, scheduleTones } from "../sound";

export interface GameAudio {
  /** 播這一格的事件音效（已經在外面確認音效開著） */
  sfx(events: readonly GameSfxEvent[]): void;
  /** 換配樂；null＝停（暫停、讀碎片、關掉音效、關窗） */
  setTrack(track: GameTrackId | null): void;
  dispose(): void;
}

interface Bus {
  ac: AudioContext;
  music: GainNode;
  sfx: GainNode;
}

function isSfxName(ev: GameSfxEvent): ev is GameSfxEvent & GameSfxName {
  return ev in GAME_SFX;
}

/**
 * 排一段配樂的某一拍（旋律、第 1／3 拍低音、王戰頭拍木鼓）。遊戲裡的排程與離線量音量
 * （tools/gallery/game-audio-meter.html）共用這一份，量到的就是實際播的。
 */
export function scheduleMusicBeat(
  ac: BaseAudioContext,
  dest: AudioNode,
  trackId: GameTrackId,
  bar: number,
  beat: number,
  t: number,
): void {
  const spec = GAME_MUSIC[trackId];
  const cur = spec.bars[bar];
  if (!cur) return;
  const beatSec = 60 / spec.bpm;
  const note = cur.melody[beat];
  if (note && note !== "-") {
    scheduleTones(
      ac,
      [
        {
          wave: "triangle",
          from: noteHz(note),
          at: 0,
          dur: beatSec * MIX.melodyLenBeats,
          gain: MIX.melodyGain,
        },
      ],
      t,
      dest,
    );
  }
  if (beat === 0 || beat === 2) {
    scheduleTones(
      ac,
      [
        {
          wave: "triangle",
          from: noteHz(beat === 0 ? cur.root : cur.fifth),
          at: 0,
          dur: beatSec * MIX.bassLenBeats,
          gain: MIX.bassGain,
        },
      ],
      t,
      dest,
    );
  }
  if (spec.kick && beat === 0) {
    scheduleTones(
      ac,
      [
        {
          wave: "sine",
          from: 180,
          to: 110,
          at: 0,
          dur: 0.12,
          gain: MIX.kickGain,
        },
      ],
      t,
      dest,
    );
  }
}

export function createGameAudio(): GameAudio {
  let bus: Bus | null = null;
  let track: GameTrackId | null = null;
  let bar = 0;
  let beat = 0;
  /** 下一拍的音訊時間；0＝還沒起拍 */
  let nextTime = 0;
  let done = false;
  const lastAt = new Map<GameSfxName, number>();
  let denseEnds: number[] = [];

  /** 淡出並拔掉一個輸出（已排進去的音跟著消失） */
  const fadeOut = (ac: AudioContext, node: GainNode): void => {
    node.gain.setTargetAtTime(SOUND_FLOOR, ac.currentTime, MIX.fadeSec);
    window.setTimeout(() => node.disconnect(), MIX.fadeSec * 4 * 1000);
  };

  const makeGain = (ac: AudioContext): GainNode => {
    const g = ac.createGain();
    g.connect(ac.destination);
    return g;
  };

  /** 音訊醒著才回；音訊環境換新了（從背景回來被重建）就重接一組輸出、配樂從當下重新起拍 */
  const ensureBus = (): Bus | null => {
    const ac = runningAudio();
    if (!ac) return null;
    if (!bus || bus.ac !== ac) {
      bus?.music.disconnect();
      bus?.sfx.disconnect();
      bus = { ac, music: makeGain(ac), sfx: makeGain(ac) };
      nextTime = 0;
    }
    return bus;
  };

  const scheduleBeat = (b: Bus, t: number): void => {
    if (track) scheduleMusicBeat(b.ac, b.music, track, bar, beat, t);
  };

  const advance = (): void => {
    if (!track) return;
    const spec = GAME_MUSIC[track];
    nextTime += 60 / spec.bpm;
    beat += 1;
    if (beat < 4) return;
    beat = 0;
    bar += 1;
    if (bar < spec.bars.length) return;
    bar = 0;
    if (!spec.loop) done = true;
  };

  const tick = (): void => {
    if (!track || done) return;
    const b = ensureBus();
    if (!b) return;
    const now = b.ac.currentTime;
    if (nextTime === 0 || nextTime < now) {
      // 起拍或落後（剛醒、剛換段）：從當下接著排，不補舊拍
      nextTime =
        now + 0.05 + (nextTime === 0 ? GAME_MUSIC[track].delayMs / 1000 : 0);
    }
    while (!done && nextTime < now + MIX.lookaheadSec) {
      scheduleBeat(b, nextTime);
      advance();
    }
  };

  const timer = window.setInterval(tick, MIX.tickMs);

  return {
    sfx(events) {
      if (events.length === 0) return;
      const b = ensureBus();
      if (!b) return;
      const now = performance.now();
      const at = b.ac.currentTime;
      // 同一格打爆了就不再響「打中」
      const killed = events.includes("pop") || events.includes("boss");
      for (const ev of events) {
        if (ev === "meow") {
          playSound("meow", false);
          continue;
        }
        if (!isSfxName(ev)) continue;
        if (ev === "impact" && killed) continue;
        const spec = GAME_SFX[ev];
        if (now - (lastAt.get(ev) ?? -Infinity) < spec.cooldownMs) continue;
        if (spec.dense) {
          denseEnds = denseEnds.filter((end) => end > at);
          if (denseEnds.length >= MIX.denseMax) continue;
          const len = Math.max(...spec.tones.map((t) => t.at + t.dur));
          denseEnds.push(at + len);
        }
        lastAt.set(ev, now);
        scheduleTones(b.ac, spec.tones, at, b.sfx);
      }
    },
    setTrack(next) {
      if (next === track) return;
      track = next;
      bar = 0;
      beat = 0;
      nextTime = 0;
      done = false;
      // 換段：舊的配樂輸出淡出拔掉，新的一段接一個新輸出
      if (bus) {
        fadeOut(bus.ac, bus.music);
        bus.music = makeGain(bus.ac);
      }
      tick();
    },
    dispose() {
      window.clearInterval(timer);
      track = null;
      if (bus) {
        fadeOut(bus.ac, bus.music);
        fadeOut(bus.ac, bus.sfx);
        bus = null;
      }
    },
  };
}
