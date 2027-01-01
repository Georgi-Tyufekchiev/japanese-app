import { useState, type CSSProperties } from 'react';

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

export interface Column {
  key: string;
  label: string;
  value: number;
  /** Shown instead of the value. */
  detail?: string;
}

/** The column an arrow key moves to from `at`, or null for another key. */
export function nextColumn(key: string, at: number, length: number): number | null {
  if (key === 'ArrowLeft') return Math.max(0, at - 1);
  if (key === 'ArrowRight') return Math.min(length - 1, at + 1);
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  return null;
}

/**
 * Vertical bars over a baseline, for a series in time. One column is read out above them: the `pin` one (the latest
 * week, or today for what is to come) until another is hovered or reached with the arrow keys. `every` thins the labels.
 */
export function Columns({ name, columns, pin = 'last', every = 2 }: { name: string; columns: Column[]; pin?: 'first' | 'last'; every?: number }) {
  const [at, setAt] = useState<number | null>(null);
  const pinned = pin === 'first' ? 0 : columns.length - 1;
  const shown = at ?? pinned;
  const most = Math.max(1, ...columns.map((c) => c.value));
  const text = (c: Column) => `${c.label} · ${c.detail ?? c.value}`;
  return (
    <div
      className="columns"
      role="group"
      aria-label={`${name}: ${columns.map(text).join(', ')}`}
      tabIndex={0}
      onKeyDown={(e) => {
        const next = nextColumn(e.key, shown, columns.length);
        if (next === null) return;
        e.preventDefault();
        setAt(next);
      }}
      onMouseLeave={() => setAt(null)}
      onBlur={() => setAt(null)}
    >
      <p className="columns-read" aria-live="polite">
        {columns[shown] && text(columns[shown])}
      </p>
      <div className="columns-plot" aria-hidden="true">
        {columns.map((c, i) => (
          <span key={c.key} className={i === shown ? 'column on' : 'column'} onMouseEnter={() => setAt(i)}>
            {c.value > 0 && <span className="column-bar" style={{ height: `${(c.value / most) * 100}%` }} />}
          </span>
        ))}
      </div>
      <div className="columns-labels" aria-hidden="true">
        {columns.map((c, i) => (
          <span key={c.key}>{Math.abs(i - pinned) % every === 0 ? c.label : ''}</span>
        ))}
      </div>
    </div>
  );
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Tue 22" from a local YYYY-MM-DD date. */
export function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${d}`;
}
