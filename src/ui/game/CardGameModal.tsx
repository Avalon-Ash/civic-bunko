// 小遊戲的分派元件（ADR 0030）：每次開打抽一種玩法（pickPlay，比重在 GAME_PLAYS；她在大廳關掉的不抽），交給對應的玩法元件。
// 「重來」在玩法元件裡處理，沿用同一種玩法；換一張卡（key 變了）才重新抽。
import { useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import type { GamePlayId } from '../../core/types';
import { gamePlayOn } from '../../selectors/game';
import { buildPlayContent, parsePlayOverride, pickPlay, playAvailable, type GamePlayContent } from '../../game/plays';
import { CardShooterSession } from './CardShooterModal';
import type { CardGameProps, PlayComponentProps } from './playTypes';
import { RunnerGame } from './RunnerGame';
import { WhackGame } from './WhackGame';

/** 玩法 → 元件。加新玩法時 tsc 會要求這裡補一列 */
const PLAY_COMPONENTS: Readonly<Record<GamePlayId, ComponentType<PlayComponentProps>>> = {
  shooter: (props) => <CardShooterSession {...props} view="top" />,
  shooterBehind: (props) => <CardShooterSession {...props} view="behind" />,
  whack: WhackGame,
  runner: RunnerGame,
};

/** 開發機才認網址的 ?gamePlay=（看圖頁、掛機工具指定玩法用） */
function devOverride(): GamePlayId | null {
  if (!import.meta.env.DEV || typeof location === 'undefined') return null;
  return parsePlayOverride(new URLSearchParams(location.search).get('gamePlay'));
}

export function CardGameModal(props: CardGameProps) {
  if (!props.open || typeof document === 'undefined') return null;
  // 掛到 document.body 避免被 .cb-main 捲動容器困住而遭底部功能列（.cb-tabs）遮擋
  return createPortal(<PlaySession key={props.card.id} {...props} />, document.body);
}

function PlaySession(props: CardGameProps) {
  // 題目內容與玩法在開打時一起決定；重來沿用同一份
  const [{ play, content }] = useState<{ play: GamePlayId; content: GamePlayContent }>(() => {
    const content = buildPlayContent(props.card, (id) => props.world.questions.get(id), Math.random);
    const forced = devOverride();
    const play =
      forced && playAvailable(forced, content)
        ? forced
        : pickPlay(Math.random, (id) => playAvailable(id, content), (id) => gamePlayOn(props.world, id));
    return { play, content };
  });
  const Play = PLAY_COMPONENTS[play];
  return <Play {...props} content={content} />;
}
