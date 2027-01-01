import type { ReactNode } from 'react';

/** The top of every panel beside a video or a song: the mark, what it is, and ×. */
export function PanelHead({ title, meta, children, close, onClose }: { title: ReactNode; meta?: ReactNode; children?: ReactNode; close: string; onClose?: () => void }) {
  return (
    <header className="panel-head" lang="en">
      <span className="panel-mark">鬼</span>
      <span className="panel-title">{title}</span>
      {meta && <span className="panel-meta">{meta}</span>}
      {children}
      {onClose && (
        <button className="panel-close" title={close} aria-label={close.replace(/ \(.\)$/, '')} onClick={onClose}>
          ×
        </button>
      )}
    </header>
  );
}

export const linesMeta = (lines: number, known: number | null) => `${lines} ${lines === 1 ? 'line' : 'lines'}${known !== null ? ` · ${known}% of words known` : ''}`;
