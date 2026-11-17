import type { CSSProperties } from 'react';

export interface Bar {
  key: string;
  label: string;
  value: number;
  /** Shown instead of the value (e.g. "12 / 80"). */
  detail?: string;
  /** A CSS colour (a theme variable): the box or JLPT colour the bar stands for. */
  color?: string;
  /** Out of how many: the bar is filled to value / of. Without it, bars are scaled to the largest. */
  of?: number;
}

/** Horizontal bars with a label and a number each, for counts (the next days' reviews, boxes, JLPT levels). */
export function Bars({ bars }: { bars: Bar[] }) {
  const most = Math.max(1, ...bars.map((b) => b.of ?? b.value));
  return (
    <div className="bars">
      {bars.map((bar) => (
        <div key={bar.key} className="bars-row">
          <span className="muted bars-label" title={bar.label}>
            {bar.label}
          </span>
          <span className="bars-track">
            {bar.value > 0 && (
              <span
                className="bars-fill"
                style={{ width: `${(bar.value / (bar.of || most)) * 100}%`, '--bar': bar.color ?? 'var(--sage)' } as CSSProperties}
              />
            )}
          </span>
          <span className="bars-value">{bar.detail ?? bar.value}</span>
        </div>
      ))}
    </div>
  );
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Tue 22" from a local YYYY-MM-DD date. */
export function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${d}`;
}
