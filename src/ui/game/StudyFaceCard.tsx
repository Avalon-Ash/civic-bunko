// 彩色粉彩微閱讀重點卡片（用於波間碎片領取與勝利總複習）。
import { useMemo } from 'react';
import { parseFaceStudyParts } from '../../game/cardStage';

const PILL_ICONS: Record<'blue' | 'pink' | 'mint', string> = {
  blue: '📘',
  pink: '📜',
  mint: '✨',
};

export interface StudyFaceCardProps {
  index: number;
  total: number;
  heading: string;
  lines: readonly string[];
  fallbackHook: string;
  lawCaption?: string;
}

export function StudyFaceCard({
  index,
  total,
  heading,
  lines,
  fallbackHook,
  lawCaption,
}: StudyFaceCardProps) {
  const parts = useMemo(() => parseFaceStudyParts(lines, fallbackHook), [lines, fallbackHook]);
  return (
    <div className="cb-study-card">
      <div className="cb-study-card-head">
        <span className="cb-study-badge">
          重點 {index + 1}/{total}
        </span>
        <strong className="cb-study-heading">{heading}</strong>
        {lawCaption ? <span className="cb-study-law">{lawCaption}</span> : null}
      </div>

      {parts.pills.length > 0 ? (
        <div className="cb-study-pills">
          {parts.pills.map((pill, i) => (
            <span key={i} className={`cb-study-pill is-${pill.tone}`}>
              <span aria-hidden="true">{i === 0 ? '👑' : PILL_ICONS[pill.tone]}</span>
              <span>{pill.label}</span>
            </span>
          ))}
        </div>
      ) : null}

      <div className="cb-study-highlight">
        <span aria-hidden="true">✨</span>
        <span>{parts.mainLine}</span>
      </div>

      {parts.extraLines.length > 0 ? (
        <div className="cb-study-tips">
          {parts.extraLines.map((line, i) => (
            <div key={i} className="cb-study-tip-line">
              <span aria-hidden="true">💡</span>
              <span>{line}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
