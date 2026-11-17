import { getFlashcardForecast } from '@/services/db/flashcards';
import { getDashboardStats } from '@/services/db/queries';
import { addLocalDays } from '@/services/srs/dates';
import { leitnerName, type DashboardStats } from '@/types/kanji';
import type { ForecastDay } from '@/types/review';

import { getDailyCounts, takeSnapshot, todayKey } from '../stats/collect';
import { knownGain, knownSeries, weeklyTotals, type SeriesPoint, type WeekBucket } from '../stats/statsFile';
import { loadInsights, type Insights } from '../stats/insights';
import { recordSnapshot } from '../stats/store';
import { minutesByDay, showSummaries, type ShowSummary } from '../stats/watchLog';
import { loadWatchLog } from '../stats/watchStore';
import { Bars, dayLabel } from '../ui/Bars';
import { StatsLearning } from './StatsLearning';
import { useLoad } from './useLoad';

const SERIES_DAYS = 90;
const WEEKS = 12;

interface Stats {
  points: SeriesPoint[];
  known: number;
  words: number;
  lines: WeekBucket[];
  reviews: WeekBucket[];
  minutes: WeekBucket[];
  shows: ShowSummary[];
  insights: Insights;
  /** Writing progress and Cards due moved here from Practice and Today (P3); P7 lays them out. */
  progress: DashboardStats;
  forecast: ForecastDay[];
}

/** Takes today's snapshot (the history grows by opening Study), then reads everything the page shows. */
async function loadStats(): Promise<Stats> {
  const now = new Date();
  const history = await recordSnapshot(todayKey(now), await takeSnapshot());
  const today = history.days[todayKey(now)];
  const watch = await loadWatchLog();
  const counts = await getDailyCounts(new Date(`${addLocalDays(now, -WEEKS * 7)}T00:00:00`));
  return {
    points: knownSeries(history, now, SERIES_DAYS),
    known: today.known,
    words: today.words,
    lines: weeklyTotals(counts.lines, now, WEEKS),
    reviews: weeklyTotals(counts.reviews, now, WEEKS),
    minutes: weeklyTotals(minutesByDay(watch), now, WEEKS),
    shows: showSummaries(watch).slice(0, 8),
    insights: await loadInsights(now),
    progress: await getDashboardStats(),
    forecast: await getFlashcardForecast(7, now),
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
  const { points, known, words, lines, reviews, minutes, shows, insights, progress, forecast } = stats.value;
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

      <StatsLearning insights={insights} />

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
        <h2 className="section-title">Minutes watched per week</h2>
        {minutes.every((w) => w.count === 0) ? (
          <p className="muted">Counted while a video plays with the overlay on, from now on.</p>
        ) : (
          <Bars bars={minutes.map((w) => ({ key: w.start, label: weekLabel(w.start), value: w.count, color: 'var(--amber)' }))} />
        )}
      </section>

      <section className="card">
        <h2 className="section-title">Comprehension by show</h2>
        {shows.length === 0 ? (
          <p className="muted">Each video's known-word share is kept once its words are read.</p>
        ) : (
          shows.map((show) => (
            <div key={show.show} className="stats-show">
              <p>
                <strong>{show.show}</strong> <span className="muted">{show.minutes} min</span>
              </p>
              <Bars
                bars={show.episodes.slice(-8).map((e, i) => ({ key: String(i), label: e.title.slice(0, 28), value: e.percent, of: 100, detail: e.percent + '%' }))}
              />
            </div>
          ))
        )}
      </section>

      <section className="card">
        <h2 className="section-title">Reviews per week</h2>
        <Bars bars={reviews.map((w) => ({ key: w.start, label: weekLabel(w.start), value: w.count }))} />
      </section>

      <section className="card">
        <h2 className="section-title">Writing progress</h2>
        <Bars
          bars={progress.byLeitnerBox.map(({ box, count }) => ({
            key: String(box),
            label: leitnerName(box),
            value: count,
            color: `var(--box-${box})`,
          }))}
        />
        <p className="muted">{progress.newCount} kanji not started yet.</p>
      </section>

      <section className="card">
        <h2 className="section-title">Kanji started by JLPT level</h2>
        <Bars
          bars={progress.byJlpt
            .filter((level) => level.level !== null)
            .map(({ level, count, started }) => ({
              key: String(level),
              label: `N${level}`,
              value: started,
              of: count,
              detail: `${started} / ${count}`,
              color: `var(--jlpt-${level})`,
            }))}
        />
      </section>

      <section className="card">
        <h2 className="section-title">Cards due this week</h2>
        <Bars bars={forecast.map((day) => ({ key: day.date, label: dayLabel(day.date), value: day.count }))} />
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
