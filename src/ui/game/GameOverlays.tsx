// 遊戲各步驟覆蓋層：開場說明、暫停、波間碎片閱讀、史萊姆王擊破過場、完整圖卡閱讀確認閘門（victory_review -> victory_done）。
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { GAME_LIMITS, GAME_PLAYER, GAME_ROLL } from '../../core/constants/game';
import type { GamePhase, GameStage, GameWaveBlueprint, LawRef, Outfit } from '../../core/types';
import type { CardView } from '../../selectors/cards';
import { CardLawChips } from '../components/cards/CardLawChips';
import { LawArticleView } from '../components/LawArticleView';
import { Button } from '../kit/Button';
import { Card } from '../kit/Card';
import { CatBody } from '../kit/CatBody';
import { Chip } from '../kit/Chip';
import { Visual } from '../kit/Visual';
import { StudyFaceCard } from './StudyFaceCard';

/** 離開遊戲的去處與字：從圖卡或關卡頁開＝回圖卡、從關卡大廳開＝回大廳 */
export const GAME_EXIT_LABEL = {
  toCards: '返回圖卡',
  toLobby: '回關卡列表',
} as const;

export function IntroOverlay({
  biomeName,
  hook,
  totalWaves,
  onStart,
  onClose,
  exitLabel,
  heading = '史萊姆王吃掉了這張圖卡！',
  rules,
  ctaLabel,
}: {
  biomeName: string;
  hook: string;
  totalWaves: number;
  onStart: () => void;
  onClose: () => void;
  /** 離開按鈕的字（從圖卡開＝返回圖卡、從關卡大廳開＝回關卡列表） */
  exitLabel: string;
  /** 各玩法自己的標題、玩法說明（每條一個 li）與出發鈕；沒給就是射擊的 */
  heading?: string;
  rules?: readonly ReactNode[];
  ctaLabel?: string;
}) {
  return (
    <div className="cb-game-overlay">
      <Card className="cb-game-card">
        <div className="cb-game-card-bar">
          <Chip tone="butter">{biomeName}</Chip>
          <button type="button" className="cb-game-card-close" aria-label={exitLabel} onClick={onClose}>
            ✕
          </button>
        </div>
        <h2>{heading}</h2>
        <p className="cb-game-hook">{hook}</p>
        <ul className="cb-game-rules">
          {rules ? rules.map((r, i) => <li key={i}>{r}</li>) : <ShooterRules />}
        </ul>
        <Button variant="mint" className="cb-game-cta" onClick={onStart}>
          {ctaLabel ?? `出發奪回！（共 ${totalWaves} 層）▶`}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          ← {exitLabel}
        </Button>
      </Card>
    </div>
  );
}

function ShooterRules() {
  return (
    <>
          <li>
            單指滑動移動、全隊自動開火。雙擊戰場或按 <kbd>{GAME_ROLL.key.toUpperCase()}</kbd> 翻滾閃避
          </li>
          <li>
            撿到 <strong>套裝膠囊</strong> 全員換裝變射擊流派，重複撿起火力升級
          </li>
          <li>每奪回 1 層重點，就多召喚 1 隻小貓並肩作戰（最多 5 隻）</li>
    </>
  );
}

export function PauseOverlay({
  waveIndex,
  totalWaves,
  catCount,
  onResume,
  onRestart,
  onClose,
  exitLabel,
  progress,
}: {
  waveIndex: number;
  totalWaves: number;
  catCount: number;
  /** 進度那一行（各玩法自己的說法）；沒給就是射擊的「第幾層、幾隻小貓」 */
  progress?: string;
  onResume: () => void;
  onRestart: () => void;
  onClose: () => void;
  /** 離開按鈕的字（從圖卡開＝返回圖卡、從關卡大廳開＝回關卡列表） */
  exitLabel: string;
}) {
  return (
    <div className="cb-game-overlay">
      <Card className="cb-game-card cb-game-pause-card">
        <h2>遊戲暫停</h2>
        <p className="cb-game-hook">
          目前進度：{progress ?? `第 ${waveIndex + 1} / ${totalWaves} 層（${catCount} 隻小貓）`}
        </p>
        <Button variant="mint" className="cb-game-cta" onClick={onResume}>
          繼續戰鬥 ▶
        </Button>
        <div className="cb-game-victory-sub">
          <Button variant="ghost" onClick={onRestart}>
            重新開始
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {exitLabel}
          </Button>
        </div>
      </Card>
    </div>
  );
}

export function FragmentOverlay({
  waveIndex,
  totalWaves,
  wave,
  fallbackHook,
  lawCaption,
  catCount,
  ready,
  onContinue,
  onClose,
  exitLabel,
  continueLabel,
  chip = '奪回重點碎片',
}: {
  waveIndex: number;
  totalWaves: number;
  wave: GameWaveBlueprint;
  fallbackHook: string;
  lawCaption: string;
  catCount: number;
  ready: boolean;
  onContinue: () => void;
  onClose: () => void;
  /** 離開按鈕的字（從圖卡開＝返回圖卡、從關卡大廳開＝回關卡列表） */
  exitLabel: string;
  /** 讀完按鈕的字（各玩法自己的說法）；沒給就是射擊的 */
  continueLabel?: string;
  chip?: string;
}) {
  const isBeforeBoss = waveIndex + 1 === totalWaves - 1;
  const readyLabel =
    continueLabel ??
    (isBeforeBoss
      ? '🔥 記住了！迎戰終點大 Boss ▶'
      : `✨ 記住了！召喚第 ${Math.min(GAME_PLAYER.maxCats, catCount + 1)} 隻小貓 ▶`);

  return (
    <div className="cb-game-overlay">
      <Card className="cb-game-card cb-game-fragment-card">
        <div className="cb-game-card-bar">
          <Chip tone="mint">{chip}</Chip>
          <button type="button" className="cb-game-card-close" aria-label={exitLabel} onClick={onClose}>
            ✕
          </button>
        </div>
        <StudyFaceCard
          index={waveIndex}
          total={totalWaves}
          heading={wave.heading}
          lines={wave.lines}
          fallbackHook={fallbackHook}
          lawCaption={lawCaption}
        />
        <Button
          variant={isBeforeBoss ? 'primary' : 'mint'}
          className="cb-game-cta"
          disabled={!ready}
          onClick={onContinue}
        >
          {ready ? readyLabel : '先看一下這層重點…'}
        </Button>
      </Card>
    </div>
  );
}

export function BossClearOverlay({
  cardTitle,
  onOpenReview,
  chip = '🏆 史萊姆王擊破！',
}: {
  cardTitle: string;
  onOpenReview: () => void;
  /** 過關的小標（各玩法自己的說法） */
  chip?: string;
}) {
  return (
    <div className="cb-game-overlay cb-game-overlay-clear">
      <Card className="cb-game-card cb-game-clear-card">
        <Chip tone="mint">{chip}</Chip>
        <h2>正在拼回《{cardTitle}》完整圖卡…</h2>
        <p className="cb-game-hook">請看完整架構與彩色重點，看完再收下！</p>
        <Button variant="butter" className="cb-game-cta" onClick={onOpenReview}>
          打開完整圖卡 ▶
        </Button>
      </Card>
    </div>
  );
}

export interface GameNextAction {
  label: string;
  onClick: () => void;
}

export interface VictoryOverlayProps {
  card: CardView;
  stage: GameStage;
  phase: Extract<GamePhase, 'victory_review' | 'victory_done'>;
  mascotOutfit: Outfit;
  hasMatchStep: boolean;
  hasQuizStep: boolean;
  /** 過關後接著玩的按鈕（闖關＝下一張、自選＝再選一張）；文案與動作由開遊戲的那一頁決定 */
  nextAction: GameNextAction | null;
  onConfirmReviewed: () => void;
  onGoStep?: (step: 'match' | 'quiz') => void;
  onRestart: () => void;
  onClose: () => void;
  exitLabel: string;
}

export function VictoryOverlay({
  card,
  stage,
  phase,
  mascotOutfit,
  hasMatchStep,
  hasQuizStep,
  nextAction,
  onConfirmReviewed,
  onGoStep,
  onRestart,
  onClose,
  exitLabel,
}: VictoryOverlayProps) {
  const [activeLawRef, setActiveLawRef] = useState<LawRef | null>(null);
  const [scrolledEnd, setScrolledEnd] = useState(false);
  const [needsScroll, setNeedsScroll] = useState(false);
  const [minWaitDone, setMinWaitDone] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const activeLawRefCurrent = useRef<LawRef | null>(null);
  activeLawRefCurrent.current = activeLawRef;
  const savedScrollTopRef = useRef<number | null>(null);

  const checkScrollBottom = useCallback(() => {
    if (activeLawRefCurrent.current !== null) return;
    const el = scrollRef.current;
    if (!el) return;
    const hasOverflow = el.scrollHeight > el.clientHeight + 24;
    setNeedsScroll(hasOverflow);
    if (!hasOverflow || el.scrollTop + el.clientHeight >= el.scrollHeight - 36) {
      setScrolledEnd(true);
    }
  }, []);

  useEffect(() => {
    setActiveLawRef(null);
    activeLawRefCurrent.current = null;
    savedScrollTopRef.current = null;
    setScrolledEnd(false);
    setNeedsScroll(false);
    setMinWaitDone(false);
    const timer = window.setTimeout(() => {
      setMinWaitDone(true);
      checkScrollBottom();
    }, GAME_LIMITS.victoryReadMinMs);
    return () => window.clearTimeout(timer);
  }, [card.id, checkScrollBottom]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (activeLawRef === null && savedScrollTopRef.current !== null) {
      const targetTop = savedScrollTopRef.current;
      savedScrollTopRef.current = null;
      window.requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = targetTop;
          checkScrollBottom();
        }
      });
    } else if (activeLawRef === null) {
      checkScrollBottom();
    }

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => checkScrollBottom());
    ro.observe(el);
    if (cardRef.current) ro.observe(cardRef.current);
    return () => ro.disconnect();
  }, [checkScrollBottom, activeLawRef]);

  const handleOpenLawRef = (ref: LawRef) => {
    savedScrollTopRef.current = scrollRef.current?.scrollTop ?? 0;
    setActiveLawRef(ref);
  };

  const canConfirmReview = scrolledEnd && minWaitDone;
  const totalWaves = stage.waves.length;
  const hasLeftColumn = Boolean(card.visual) || card.lawRefs.length > 0;
  const nextStepAction: { step: 'match' | 'quiz'; label: string } | null =
    hasMatchStep && onGoStep
      ? { step: 'match', label: '趁熱做配對 ▶' }
      : hasQuizStep && onGoStep
        ? { step: 'quiz', label: '趁熱刷實戰題 ▶' }
        : null;

  return (
    <div ref={scrollRef} className="cb-game-overlay is-scroll" onScroll={checkScrollBottom}>
      <div ref={cardRef} className="cb-game-victory-shell">
        <Card className={`cb-game-card cb-game-victory-card ${hasLeftColumn ? 'has-two-col' : ''}`.trim()}>
          <div className="cb-game-card-bar">
            <Chip tone="mint">
              {phase === 'victory_done' ? '✨ 已收下完整圖卡' : '🏆 Boss 擊破！完整奪回圖卡'}
            </Chip>
            <button type="button" className="cb-game-card-close" aria-label={exitLabel} onClick={onClose}>
              ✕
            </button>
          </div>

          {activeLawRef ? (
            <LawArticleView
              lawRef={activeLawRef}
              onBack={() => setActiveLawRef(null)}
              backLabel="← 返回完整圖卡"
            />
          ) : (
            <>
              <div className="cb-game-victory-head">
                <div className="cb-game-victory-mascot">
                  <CatBody pose="sit" outfit={mascotOutfit} mood="yay" width={64} quiet />
                </div>
                <h2>《{card.title}》完整圖卡</h2>
                <p className="cb-game-victory-subline">
                  {phase === 'victory_done'
                    ? '這張卡的第一顆星已點亮，可以挑下一步囉！'
                    : '請完整讀過架構圖與所有重點，讀到底即可收下這張圖卡。'}
                </p>
                {phase === 'victory_review' && needsScroll && !scrolledEnd ? (
                  <p className="cb-game-scroll-hint" role="status">
                    ↓ 往下滑動看完所有重點分層後，最下方按鈕就會解鎖
                  </p>
                ) : null}
              </div>

              <div className={hasLeftColumn ? 'cb-game-victory-grid' : 'cb-game-victory-single'}>
                {hasLeftColumn ? (
                  <div className="cb-game-victory-left">
                    {card.visual ? (
                      <div className="cb-game-victory-visual">
                        <Visual visual={card.visual} />
                      </div>
                    ) : null}
                    <CardLawChips lawRefs={card.lawRefs} onOpen={handleOpenLawRef} />
                  </div>
                ) : null}

                <div className="cb-game-victory-faces">
                  {stage.waves.map((w) => (
                    <StudyFaceCard
                      key={w.index}
                      index={w.index}
                      total={totalWaves}
                      heading={w.heading}
                      lines={w.lines}
                      fallbackHook={card.hook}
                    />
                  ))}
                </div>
              </div>

              {/* 步驟閘門：位於文末自然流位置，讀完到底與最短閱讀秒數才可收下，不跳過也不佔據手機垂直空間 */}
              {phase === 'victory_review' ? (
                <div className="cb-game-read-gate">
                  <Button
                    variant="mint"
                    className="cb-game-cta"
                    disabled={!canConfirmReview}
                    onClick={onConfirmReviewed}
                  >
                    {!scrolledEnd
                      ? '↓ 往下看完完整圖卡與重點'
                      : !minWaitDone
                        ? '正在整理圖卡重點…'
                        : '✓ 我看完了！收下完整圖卡'}
                  </Button>
                </div>
              ) : (
                <div className="cb-game-victory-actions">
                  {nextStepAction && onGoStep ? (
                    <Button
                      variant="mint"
                      className="cb-game-cta"
                      onClick={() => {
                        onClose();
                        onGoStep(nextStepAction.step);
                      }}
                    >
                      {nextStepAction.label}
                    </Button>
                  ) : null}
                  {nextAction ? (
                    <Button variant="butter" className="cb-game-cta" onClick={nextAction.onClick}>
                      {nextAction.label}
                    </Button>
                  ) : null}
                  <div className="cb-game-victory-sub">
                    <Button variant="ghost" onClick={onRestart}>
                      再玩一次
                    </Button>
                    <Button variant="ghost" onClick={onClose}>
                      {exitLabel}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
