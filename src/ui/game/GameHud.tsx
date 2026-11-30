// 場內懸浮膠囊 HUD、武器火力三格條與底部 RPG 冒險進度條。
import { GAME_BASIC_WEAPON, GAME_SUIT_MAP } from '../../core/constants/game';
import type { GamePhase, GameStage, GameSuitId } from '../../core/types';

export type MissionStage = 'minions' | 'elite' | 'boss' | 'scroll';

export interface GameHudProps {
  title: string;
  biomeName: string;
  phase: GamePhase;
  paused: boolean;
  catCount: number;
  suit: GameSuitId | null;
  weaponLevel: 1 | 2 | 3;
  bannerText: string | null;
  stage: GameStage;
  waveIndex: number;
  recoveredWaves: readonly number[];
  missionStage: MissionStage;
  soundEnabled: boolean;
  onClose: () => void;
  onTogglePause: () => void;
  onToggleSound: () => void;
}

export function GameHud({
  title,
  biomeName,
  phase,
  paused,
  catCount,
  suit,
  weaponLevel,
  bannerText,
  stage,
  waveIndex,
  recoveredWaves,
  missionStage,
  soundEnabled,
  onClose,
  onTogglePause,
  onToggleSound,
}: GameHudProps) {
  const activeWave = stage.waves[waveIndex] ?? stage.waves[0];
  const suitSpec = suit ? GAME_SUIT_MAP[suit] : null;
  const totalWaves = stage.waves.length;
  const progressPct =
    totalWaves > 0
      ? Math.min(100, ((waveIndex + (missionStage === 'scroll' ? 0.9 : 0.35)) / totalWaves) * 100)
      : 0;

  const missionText = (() => {
    if (!activeWave) return '';
    switch (missionStage) {
      case 'scroll':
        return '✨ 拾取發光卷軸奪回重點！';
      case 'boss':
        return `👑 擊破史萊姆王：${activeWave.heading}`;
      case 'elite':
        return `⭐ 消滅重點怪 #${waveIndex + 1}：${activeWave.heading}`;
      case 'minions': {
        const kwHint = activeWave.keywords.slice(0, 2).join(' · ');
        return kwHint ? `🌿 邊打邊記：${kwHint}` : '🌿 野外小怪出現！吃套裝清場！';
      }
    }
  })();

  return (
    <>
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
            <span className="cb-game-biome-name">{biomeName}</span>
          </span>
          <span className="cb-game-squad-tag">🐱×{catCount}</span>
        </div>

        <div className="cb-game-top-actions">
          {phase === 'playing' ? (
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

      {phase === 'playing' ? (
        <>
          <div className={`cb-game-weapon-pill ${bannerText ? 'is-highlight' : ''}`.trim()} role="status">
            <span className="cb-game-weapon-label">
              {bannerText
                ? bannerText
                : suitSpec
                  ? `${suitSpec.badge} ${suitSpec.name}・${suitSpec.weaponName}`
                  : `🐾 ${GAME_BASIC_WEAPON.name}`}
            </span>
            <span className="cb-game-weapon-gauge" aria-label={`火力等級 ${weaponLevel}`}>
              {[1, 2, 3].map((lvl) => (
                <span
                  key={lvl}
                  className={`cb-game-gauge-seg ${lvl <= weaponLevel ? 'is-on' : ''}`.trim()}
                />
              ))}
            </span>
          </div>

          <div className="cb-game-bottom-card" aria-label="冒險進度">
            <div className="cb-game-mission-row">
              <span className="cb-game-mission-text">{missionText}</span>
              <span className="cb-game-count-pill">
                重點 {recoveredWaves.length}/{totalWaves}
              </span>
            </div>
            <div className="cb-game-track">
              <div className="cb-game-track-fill" style={{ width: `${progressPct}%` }} />
              <span className="cb-game-track-cat" style={{ left: `${progressPct}%` }} aria-hidden="true">
                🐱
              </span>
              {stage.waves.map((w) => {
                const posPct = totalWaves <= 1 ? 100 : ((w.index + 1) / totalWaves) * 100;
                const done = recoveredWaves.includes(w.index);
                return (
                  <span
                    key={w.index}
                    className={`cb-game-track-node ${done ? 'is-done' : ''} ${w.isBoss ? 'is-boss' : ''}`.trim()}
                    style={{ left: `${posPct}%` }}
                    title={w.heading}
                    aria-hidden="true"
                  >
                    {w.isBoss ? '👑' : done ? '★' : '☆'}
                  </span>
                );
              })}
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
