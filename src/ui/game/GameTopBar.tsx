// 小遊戲的頂列（離開、標題、暫停、音效），所有玩法共用（ADR 0030）。
export interface GameTopBarProps {
  title: string;
  subtitle: string;
  /** 標題右邊的小牌子（射擊＝幾隻貓、打地鼠＝打到幾個）；沒有就不畫 */
  badge?: string | null;
  canPause: boolean;
  paused: boolean;
  soundEnabled: boolean;
  onClose: () => void;
  onTogglePause: () => void;
  onToggleSound: () => void;
}

export function GameTopBar({
  title,
  subtitle,
  badge = null,
  canPause,
  paused,
  soundEnabled,
  onClose,
  onTogglePause,
  onToggleSound,
}: GameTopBarProps) {
  return (
    <div className="cb-game-top-bar">
      <button
        type="button"
        className="cb-game-pill-btn"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onClose}
      >
        ◀ 離開
      </button>

      <div className="cb-game-title-pill">
        {/* 窄版把地貌放到標題下面，標題才不會被截成「法律…」 */}
        <span className="cb-game-title-stack">
          <strong className="cb-game-title">{title}</strong>
          <span className="cb-game-biome-name">{subtitle}</span>
        </span>
        {badge ? <span className="cb-game-squad-tag">{badge}</span> : null}
      </div>

      <div className="cb-game-top-actions">
        {canPause ? (
          <button
            type="button"
            className="cb-game-icon-btn"
            aria-label={paused ? '繼續戰鬥' : '暫停'}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onTogglePause}
          >
            {paused ? '▶' : '⏸'}
          </button>
        ) : null}
        <button
          type="button"
          className="cb-game-icon-btn"
          aria-label={soundEnabled ? '關閉音效' : '開啟音效'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onToggleSound}
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor" />
            {soundEnabled ? (
              <>
                <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                <path d="M18.5 6a8.5 8.5 0 0 1 0 12" />
              </>
            ) : (
              <path d="M16 9l5 6M21 9l-5 6" />
            )}
          </svg>
        </button>
      </div>
    </div>
  );
}
