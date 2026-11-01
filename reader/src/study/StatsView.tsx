import { addLocalDays } from '@/services/srs/dates';

import { getDailyCounts, takeSnapshot, todayKey } from '../stats/collect';
import { knownGain, knownSeries, weeklyTotals, type SeriesPoint, type WeekBucket } from '../stats/statsFile';
import { recordSnapshot } from '../stats/store';
import { Bars } from '../ui/Bars';
import { useLoad } from './useLoad';

const SERIES_DAYS = 90;
const WEEKS = 12;

interface Stats {
  points: SeriesPoint[];
  known: number;
  words: number;
  lines: WeekBucket[];
  reviews: WeekBucket[];
}

/** Takes today's snapshot (the history grows by opening Study), then reads everything the page shows. */
async function loadStats(): Promise<Stats> {
  const now = new Date();
  const history = await recordSnapshot(todayKey(now), await takeSnapshot());
  const today = history.days[todayKey(now)];
  const counts = await getDailyCounts(new Date(`${addLocalDays(now, -WEEKS * 7)}T00:00:00`));
  return {
    points: knownSeries(history, now, SERIES_DAYS),
    known: today.known,
    words: today.words,
    lines: weeklyTotals(counts.lines, now, WEEKS),
    reviews: weeklyTotals(counts.reviews, now, WEEKS),
  };
}

const weekLabel = (start: string) => {
  const [, m, d] = start.split('-').map(Number);
  return `${d}/${m}`;
};

/** Stats (docs/pc-reader.md 4.10): known words over time, lines saved and reviews per week. */
export function StatsView() {
  const stats = useLoad(loadStats);
  if (stats.state === 'loading') return <p className="muted">Counting…</p>;
  if (stats.state === 'failed') return <p className="error">{stats.message}</p>;
  const { points, known, words, lines, reviews } = stats.value;
  const gain = knownGain(points);
  const since = points.length > 1 ? points[0].day : null;
  return (
    <div className="view stats">
      <header className="view-header">
        <h1>Stats</h1>
        <p className="muted">Kept on this PC. The known-words history starts the day you first opened this page.</p>
      </header>

      <section className="card stat-bar" aria-label="Words">
        <div className="stat">
          <span className="muted">Known words</span>
          <strong className="stat-value">{known}</strong>
          <span className="muted">of {words} you are learning</span>
        </div>
        <div className="stat">
          <span className="muted">Last {SERIES_DAYS} days</span>
          <strong className="stat-value">{since ? `+${gain}` : '–'}</strong>
          <span className="muted">{since ? `known words since ${since}` : 'one more day and a line appears'}</span>
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">Known words over time</h2>
        {points.length < 2 ? (
          <p className="muted">The line needs two days of snapshots. Open Study again tomorrow.</p>
        ) : (
          <Line points={points} />
        )}
      </section>

      <section className="card">
        <h2 className="section-title">Lines saved per week</h2>
        <Bars bars={lines.map((w) => ({ key: w.start, label: weekLabel(w.start), value: w.count, color: 'var(--indigo)' }))} />
      </section>

      <section className="card">
        <h2 className="section-title">Reviews per week</h2>
        <Bars bars={reviews.map((w) => ({ key: w.start, label: weekLabel(w.start), value: w.count }))} />
      </section>
    </div>
  );
}

/** A plain SVG line of the known count, a hollow dot where the day was carried forward. */
function Line({ points }: { points: SeriesPoint[] }) {
  const W = 640;
  const H = 160;
  const pad = 8;
  const low = Math.min(...points.map((p) => p.known));
  const high = Math.max(...points.map((p) => p.known));
  const span = Math.max(1, high - low);
  const x = (i: number) => pad + (i / (points.length - 1)) * (W - 2 * pad);
  const y = (v: number) => H - pad - ((v - low) / span) * (H - 2 * pad);
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(p.known).toFixed(1)}`).join(' ');
  return (
    <figure className="stats-line">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Known words from ${low} to ${high}`}>
        <path d={path} fill="none" stroke="var(--sage)" strokeWidth={2} strokeLinejoin="round" />
        {points.map(
          (p, i) =>
            p.measured && <circle key={p.day} cx={x(i)} cy={y(p.known)} r={3} fill="var(--sage)" />,
        )}
      </svg>
      <figcaption className="muted">
        {low} – {high} known words · {points[0].day} to {points[points.length - 1].day}
      </figcaption>
    </figure>
  );
}
