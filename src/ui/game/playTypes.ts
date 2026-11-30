// 各玩法元件共用的 props（ADR 0030）：開關與通關回報都由分派元件 CardGameModal 統一處理。
import type { World } from '../../core/world';
import type { GamePlayContent } from '../../game/plays';
import type { CardView } from '../../selectors/cards';
import type { GameNextAction } from './GameOverlays';

export interface CardGameProps {
  world: World;
  card: CardView;
  open: boolean;
  onClose: () => void;
  /** 使用者明確看完完整圖卡後回報（外層可呼叫 markCardSeen） */
  onVictory: (cardId: string) => void;
  /** 從勝利畫面直接接續該卡的「配對」或「實戰」步驟 */
  onGoStep?: (step: 'match' | 'quiz') => void;
  hasMatchStep?: boolean;
  hasQuizStep?: boolean;
  /** 過關後接著玩的按鈕（有給才顯示；闖關＝下一張、自選＝再選一張） */
  nextAction?: GameNextAction | null;
  /** 離開按鈕的字；從關卡大廳開的遊戲離開是回大廳 */
  exitLabel?: string;
}

/** 分派元件交給各玩法元件的 props：多了這張卡的題目內容 */
export interface PlayComponentProps extends CardGameProps {
  content: GamePlayContent;
}
