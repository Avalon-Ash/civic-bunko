// 小遊戲的關卡大廳：一進來就看到「闖關」和關卡列表，點哪一關就打哪一張圖卡。
// 照她用 Gemini 做的版本的動線（選關畫面直接列出關卡、點了就出發）。
import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { GAME_BIOMES } from '../../core/constants/game';
import { buildGameStage } from '../../game/cardStage';
import { dispatch } from '../../core/commands';
import type { World } from '../../core/world';
import { useWorld } from '../useWorld';
import { gamePlayToggles } from '../../selectors/game';
import { Switch } from '../kit/Switch';
import type { CardView } from '../../selectors/cards';
import { Button } from '../kit/Button';
import { Cat } from '../kit/Cat';
import { GAME_EXIT_LABEL } from './GameOverlays';

export interface GameLobbyProps {
  world: World;
  open: boolean;
  /** 關卡順序＝圖卡頁目前類別與篩選下的順序 */
  cards: readonly CardView[];
  /** 闖關從哪一張開始（第一張沒看過的） */
  runCard: CardView | null;
  onRun: (cardId: string) => void;
  onPick: (cardId: string) => void;
  onClose: () => void;
}

export function GameLobby(props: GameLobbyProps) {
  if (!props.open || typeof document === 'undefined') return null;
  // 跟遊戲彈窗一樣掛到 body，才不會被底部功能列蓋住
  return createPortal(<LobbyPanel {...props} />, document.body);
}

function LobbyPanel({ world, cards, runCard, onRun, onPick, onClose }: GameLobbyProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 每一關的地貌與層數直接從遊戲引擎拿，不另外算一份
  const levels = useMemo(
    () =>
      cards.map((card) => {
        const stage = buildGameStage(card);
        const biome = GAME_BIOMES.find((b) => b.id === stage.biome) ?? GAME_BIOMES[0]!;
        return { card, biome, waves: stage.waves.length };
      }),
    [cards],
  );
  // 「看過」讀的是圖卡看過（打贏遊戲也會標看過），不另記小遊戲通關（ADR 0026）
  const cleared = cards.filter((card) => card.seen).length;

  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (prev?.isConnected) prev.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="cb-game-modal cb-game-lobby"
      role="dialog"
      aria-modal="true"
      aria-label="史萊姆奪回戰 選關"
    >
      <div className="cb-game-lobby-scroll">
        <div className="cb-game-lobby-top">
          <Button variant="ghost" className="cb-game-lobby-back" onClick={onClose}>
            ◀ {GAME_EXIT_LABEL.toCards}
          </Button>
          <span className="cb-game-lobby-count cb-num-tabular">
            看過 {cleared}/{cards.length}
          </span>
        </div>

        <header className="cb-game-lobby-hero">
          <Cat size={92} mood="yay" interactive={false} />
          <h2>貓咪史萊姆奪回戰</h2>
          <p>史萊姆王把圖卡吃掉了！打倒牠，邊打邊把重點搶回來。每次出發玩法都不一樣</p>
        </header>

        {runCard ? (
          <section className="cb-game-lobby-run">
            <div className="cb-game-lobby-run-text">
              <strong>🏃 闖關模式</strong>
              <span>從「{runCard.title}」開始，過關接下一張</span>
            </div>
            <Button variant="mint" onClick={() => onRun(runCard.id)}>
              闖關 ▶
            </Button>
          </section>
        ) : null}

        <PlayPicker world={world} />

        <section className="cb-game-lobby-levels" aria-label="選擇關卡">
          <div className="cb-game-lobby-levels-head">
            <strong>
              📖 選擇關卡（{cards.length} 關）
            </strong>
            <span>點選即出發</span>
          </div>
          <ol className="cb-game-lobby-list">
            {levels.map(({ card, biome, waves }, i) => (
              <li key={card.id}>
                <button
                  type="button"
                  className={`cb-game-lobby-level ${card.seen ? 'is-cleared' : ''}`.trim()}
                  onClick={() => onPick(card.id)}
                >
                  <span className="cb-game-lobby-thumb" style={{ background: biome.light.bg }} aria-hidden="true">
                    {card.seen ? '★' : i + 1}
                  </span>
                  <span className="cb-game-lobby-info">
                    <span className="cb-game-lobby-meta">
                      <span className="cb-game-lobby-no">第 {i + 1} 關</span>
                      <span className="cb-game-lobby-biome">{biome.name}</span>
                    </span>
                    <strong className="cb-game-lobby-title">{card.title}</strong>
                    <span className="cb-game-lobby-sub">
                      {card.subjectShort ? `${card.subjectShort} · ` : ''}
                      {waves - 1} 層重點＋史萊姆王
                      {card.seen ? ' · ✓ 看過' : ''}
                    </span>
                  </span>
                  <span className="cb-game-lobby-go" aria-hidden="true">
                    出發 ▶
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

/** 玩法開關：關掉的不會被抽到，至少留一種（只存這台裝置） */
function PlayPicker({ world }: { world: World }) {
  useWorld(world);
  const plays = gamePlayToggles(world);
  const onCount = plays.filter((p) => p.on).length;
  return (
    <section className="cb-game-lobby-plays" aria-label="玩法">
      <div className="cb-game-lobby-levels-head">
        <strong>🎲 玩法（開著的隨機抽）</strong>
        <span>{onCount === 1 ? '至少留一種' : `開著 ${onCount} 種`}</span>
      </div>
      <ul className="cb-game-lobby-play-list">
        {plays.map((p) => (
          <li key={p.id} className={`cb-game-lobby-play ${p.on ? '' : 'is-off'}`.trim()}>
            <span>{p.name}</span>
            <Switch
              checked={p.on}
              onChange={(on) => dispatch(world, { type: 'setGamePlay', play: p.id, on })}
              ariaLabel={`玩法：${p.name}`}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
