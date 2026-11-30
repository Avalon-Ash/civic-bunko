// 純函式：將一張 StudyCard 轉為「貓咪史萊姆奪回戰」的波次與場景藍圖（無 DOM、無內容包字面值）。
import { GAME_BIOMES, GAME_VIEW_MIX } from '../core/constants/game';
import type { GameBiomeId, GameStage, GameViewId, GameWaveBlueprint, StudyCard } from '../core/types';

/** 從卡片面 lines 抽出 2–8 字短關鍵詞，掛在史萊姆小兵身上當邊打邊看的記憶標籤。 */
export function extractKeywords(lines: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const line of lines) {
    const parts = line
      .split(/[：:、，,；;（()）「」『』。\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2 && s.length <= 8);

    for (const part of parts) {
      if (seen.has(part)) continue;
      seen.add(part);
      out.push(part);
      if (out.length >= 12) return out;
    }

    if (parts.length === 0) {
      const compact = line.trim().slice(0, 7);
      if (compact.length >= 2 && !seen.has(compact)) {
        seen.add(compact);
        out.push(compact);
      }
    }
  }

  return out;
}

export interface StudyPill {
  label: string;
  tone: 'blue' | 'pink' | 'mint';
}

export interface FaceStudyParts {
  pills: StudyPill[];
  mainLine: string;
  extraLines: string[];
}

const PILL_TONES: readonly StudyPill['tone'][] = ['blue', 'pink', 'mint'];

/** 將卡片一面的文字拆成好掃讀的彩色關鍵膠囊＋金框主重點＋粉框補充提醒（保留全部原文）。 */
export function parseFaceStudyParts(
  lines: readonly string[],
  fallbackHook: string,
): FaceStudyParts {
  const cleanLines = lines.map((l) => l.trim()).filter((l) => l.length > 0);
  const pills: StudyPill[] = [];
  const seen = new Set<string>();

  for (const line of cleanLines) {
    const colonIdx = line.search(/[：:]/);
    if (colonIdx > 0) {
      const left = line.slice(0, colonIdx).trim();
      const right = line.slice(colonIdx + 1).trim();
      const firstToken = right.split(/[、，,；;。]/)[0]?.trim() ?? '';
      const trimmedToken = firstToken.length <= 7 ? firstToken : firstToken.slice(0, 6);
      const compact =
        left.length <= 5 && trimmedToken.length > 0
          ? `${left} ${trimmedToken}`
          : left.slice(0, 10);
      if (compact.length >= 2 && !seen.has(compact)) {
        seen.add(compact);
        pills.push({
          label: compact,
          tone: PILL_TONES[pills.length % PILL_TONES.length] ?? 'blue',
        });
      }
    } else {
      const parts = line
        .split(/[、，,；;。]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && s.length <= 10);
      for (const p of parts) {
        if (seen.has(p)) continue;
        seen.add(p);
        pills.push({
          label: p,
          tone: PILL_TONES[pills.length % PILL_TONES.length] ?? 'blue',
        });
        if (pills.length >= 4) break;
      }
    }
    if (pills.length >= 4) break;
  }

  // 若整面都沒有抽到適合的短膠囊，改用 extractKeywords 補上
  if (pills.length === 0) {
    for (const kw of extractKeywords(cleanLines)) {
      pills.push({
        label: kw,
        tone: PILL_TONES[pills.length % PILL_TONES.length] ?? 'blue',
      });
      if (pills.length >= 3) break;
    }
  }

  const mainLine = cleanLines[0] ?? fallbackHook;
  const extraLines = cleanLines.slice(1);
  return { pills, mainLine, extraLines };
}

/** 依字串雜湊穩定挑選 5 種 RPG 場景之一（確保同張卡場景固定、不同卡多樣變化）。 */
export function pickBiome(seed: string): GameBiomeId {
  const index = hashSeed(seed) % GAME_BIOMES.length;
  return GAME_BIOMES[index]?.id ?? 'meadow';
}

/** 依卡片 ID 穩定決定這關是俯視還是背後視角（同一張卡每次都一樣，關卡列表才標得出來） */
export function pickView(cardId: string): GameViewId {
  const unit = (hashSeed(`${GAME_VIEW_MIX.seedPrefix}${cardId}`) % 1000) / 1000;
  return unit < GAME_VIEW_MIX.behindShare ? 'behind' : 'top';
}

/** FNV-1a 字串雜湊（無號 32 位元） */
function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** 將卡片的 faces 轉成 N 波關卡（最後一波由史萊姆王 Boss 鎮守完整架構圖）。 */
export function buildGameStage(
  card: Pick<StudyCard, 'id' | 'title' | 'hook' | 'subjectKey' | 'faces'>,
): GameStage {
  const sourceFaces =
    card.faces.length > 0
      ? card.faces
      : [{ heading: card.title, lines: [card.hook] }];

  const total = sourceFaces.length;
  const waves: GameWaveBlueprint[] = sourceFaces.map((face, index) => {
    const keywords = extractKeywords(face.lines);
    return {
      index,
      heading: face.heading,
      lines: [...face.lines],
      keywords: keywords.length > 0 ? keywords : [face.heading.slice(0, 7)],
      isBoss: index === total - 1,
    };
  });

  // 用卡片 ID 作為主要種子，讓同科不同張卡也有機會在不同 RPG 地貌中輪替
  const biome = pickBiome(`${card.subjectKey ?? ''}:${card.id}`);

  return {
    cardId: card.id,
    title: card.title,
    hook: card.hook,
    biome,
    view: pickView(card.id),
    waves,
  };
}
