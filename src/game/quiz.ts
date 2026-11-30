// 打地鼠、跑酷的題目（ADR 0030）。純函式、亂數由呼叫端注入，不碰 DOM、不進存檔、不記入刷題進度。
// 題目只來自：官方考古題（卡片連到的 StudyCard.questions），與卡片原文機械產生的題目。
// 不自己編錯誤敘述：官方題的錯選項就是官方的錯選項；卡片題的「錯」是同一張卡別一層的原文。
import { GAME_QUIZ } from '../core/constants/game';
import type { Choice, OfficialQuestion, QuestionId, StudyCard } from '../core/types';
import { extractKeywords } from './cardStage';

export interface GameQuizItem {
  /** 題目（畫面上方的面板顯示全文） */
  prompt: string;
  /** 選項全文（依序 A、B、C、D…） */
  options: string[];
  /** 給分的選項索引（官方更正後可能多個） */
  answers: number[];
  source: 'official' | 'card';
  /** 出處：官方題的 QuestionId；卡片題是 `${卡片ID}#第幾層` */
  ref: string;
}

export interface GameWhackRound {
  /** 這回合的層（對應 GameStage.waves 的索引） */
  faceIndex: number;
  heading: string;
  /** 這一層的關鍵詞（要打的） */
  targets: string[];
  /** 同一張卡別層的關鍵詞，而且不出現在這一層的原文裡（不要打的） */
  decoys: string[];
}

type QuizCard = Pick<StudyCard, 'id' | 'faces'> & { questions?: readonly QuestionId[] };

const CHOICES: readonly Choice[] = ['A', 'B', 'C', 'D'];
const LATIN_WORD = /[A-Za-z]{4,}/;
const HAS_CJK = /[一-鿿]/;

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** 官方題能不能出：解析正常、不是題組、不是英文題、題幹不太長、至少有一個給分選項 */
export function officialQuizItem(q: OfficialQuestion): GameQuizItem | null {
  if (q.parseStatus !== 'ok' || q.groupId) return null;
  if (q.stem.length > GAME_QUIZ.maxStemChars) return null;
  if (LATIN_WORD.test(q.stem) || q.options.some((o) => LATIN_WORD.test(o))) return null;
  const answers = q.answer.map((c) => CHOICES.indexOf(c)).filter((i) => i >= 0);
  if (answers.length === 0) return null;
  return { prompt: q.stem, options: [...q.options], answers, source: 'official', ref: q.id };
}

/** 卡片題：「這句是哪一層的重點？」選項是各層標題（照卡片順序）。標題重複、句子在別層也出現就不出 */
export function cardLineItems(card: QuizCard): GameQuizItem[] {
  const headings = card.faces.map((f) => f.heading);
  if (headings.length < 2 || new Set(headings).size !== headings.length) return [];
  const items: GameQuizItem[] = [];
  card.faces.forEach((face, fi) => {
    for (const line of face.lines) {
      const text = line.trim();
      if (!text || text.length > GAME_QUIZ.maxLineChars) continue;
      // 同一句也寫在別層（或包含別層的標題）就有兩個答案，跳過
      const elsewhere = card.faces.some((f, j) => j !== fi && (f.lines.some((l) => l.includes(text)) || text.includes(f.heading)));
      if (elsewhere) continue;
      items.push({ prompt: text, options: headings, answers: [fi], source: 'card', ref: `${card.id}#${fi + 1}` });
    }
  });
  return items;
}

/** 跑酷的題目：官方題優先，不夠再補卡片題；各自打亂後取前 GAME_QUIZ.runnerGates 題 */
export function buildRunnerQuiz(
  card: QuizCard,
  lookup: (id: QuestionId) => OfficialQuestion | undefined,
  rng: () => number,
): GameQuizItem[] {
  const official = (card.questions ?? [])
    .map((id) => lookup(id))
    .filter((q): q is OfficialQuestion => Boolean(q))
    .map(officialQuizItem)
    .filter((it): it is GameQuizItem => it !== null);
  const picked = shuffle(official, rng).slice(0, GAME_QUIZ.runnerGates);
  const fill = shuffle(cardLineItems(card), rng).slice(0, GAME_QUIZ.runnerGates - picked.length);
  return shuffle([...picked, ...fill], rng);
}

/** 打地鼠的回合：每一層一回合；目標詞是這層的關鍵詞，干擾詞是別層的關鍵詞且不出現在這層原文 */
export function buildWhackRounds(card: QuizCard, rng: () => number): GameWhackRound[] {
  // 只有數字的詞（「30」「400」）單獨看不懂，不當牌子
  const perFace = card.faces.map((f) => extractKeywords(f.lines).filter((kw) => HAS_CJK.test(kw)));
  const rounds: GameWhackRound[] = [];
  card.faces.forEach((face, fi) => {
    const text = [face.heading, ...face.lines].join('\n');
    const targets = perFace[fi]!.slice(0, GAME_QUIZ.whackTargets);
    if (targets.length === 0) return;
    const decoyPool = new Set<string>();
    perFace.forEach((kws, j) => {
      if (j === fi) return;
      for (const kw of kws) {
        if (text.includes(kw) || targets.some((t) => t.includes(kw) || kw.includes(t))) continue;
        decoyPool.add(kw);
      }
    });
    const decoys = shuffle([...decoyPool], rng).slice(0, GAME_QUIZ.whackDecoys);
    if (decoys.length < GAME_QUIZ.minDecoys) return;
    rounds.push({ faceIndex: fi, heading: face.heading, targets, decoys });
  });
  return rounds;
}
