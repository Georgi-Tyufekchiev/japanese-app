import { getFlashcardForecast } from '@/services/db/flashcards';
import { getDashboardStats } from '@/services/db/queries';
import { getTodayPlan } from '@/services/db/today';
import { addLocalDays } from '@/services/srs/dates';
import { MEASURED_RETENTION_MIN } from '@/services/db/fsrsParameters';
import { leitnerName, type DashboardStats } from '@/types/kanji';
import type { ForecastDay } from '@/types/review';

import { keepingUpAnswer, knowAnswer, stickingAnswer } from '../stats/answers';
import { getDailyCounts, takeSnapshot, todayKey } from '../stats/collect';
import { knownGain, knownSeries, weeklyTotals, type SeriesPoint, type WeekBucket } from '../stats/statsFile';
import { forecastMinutes, loadInsights, type Insights } from '../stats/insights';
import { recordSnapshot } from '../stats/store';
import { minutesByDay, showSummaries, type ShowSummary } from '../stats/watchLog';
import { loadWatchLog } from '../stats/watchStore';
import { Bars, dayLabel } from '../ui/Bars';
import { StatBlock } from './StatBlock';
import { StatsAnswers, type Answers } from './StatsAnswers';
import { CalibrationSection, CoverageSection, ProfileSection, TimeSection } from './StatsLearning';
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
  answers: Answers;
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
  const [insights, plan, progress, forecast] = await Promise.all([
    loadInsights(now),
    getTodayPlan(now),
    getDashboardStats(),
    getFlashcardForecast(7, now),
  ]);
  const answers: Answers = {
    know: knowAnswer(insights.coverage, insights.topWords),
    sticking: stickingAnswer(insights.calibration, MEASURED_RETENTION_MIN),
    keeping: keepingUpAnswer({
      reviewsByDay: counts.reviews,
      now,
      leftToday:
        plan.writing.due + plan.writing.fresh + plan.flashcards.due + plan.flashcards.fresh + plan.myWords.due + plan.myWords.fresh,
      minutesToday: plan.minutes,
      streak: plan.streak.days,
      forecast: insights.forecast,
      forecastMinutes: forecastMinutes(insights.forecast, insights.time),
    }),
  };
  return {
    points: knownSeries(history, now, SERIES_DAYS),
    known: today.known,
    words: today.words,
    lines: weeklyTotals(counts.lines, now, WEEKS),
    reviews: weeklyTotals(counts.reviews, now, WEEKS),
    minutes: weeklyTotals(minutesByDay(watch), now, WEEKS),
    shows: showSummaries(watch).slice(0, 8),
    insights,
    answers,
    progress,
    forecast,
  };
}

const weekLabel = (start: string) => {
  const [, m, d] = start.split('-').map(Number);
  return `${d}/${m}`;
};

/**
 * Stats (docs/pc-redesign.md 4, P7): is this working? Three plain answers on top (StatsAnswers), then every graph
 * behind them in rows of columns: the words and what to learn, the weeks, whether the schedule fits, where it slips,
 * the time it takes, and the shorter counts.
 */
export function StatsView() {
  const stats = useLoad(loadStats);
  if (stats.state === 'loading') return <p className="muted">Counting…</p>;
  if (stats.state === 'failed') return <p className="error">{stats.message}</p>;
  const { points, known, words, lines, reviews, minutes, shows, insights, answers, progress, forecast } = stats.value;
  const gain = knownGain(points);
  const since = points.length > 1 ? points[0].day : null;
  return (
    <div className="view stats">
      <header className="view-header">
        <h1>Stats</h1>
        <p className="muted">Is this working? Three plain answers first, the graphs behind them. Kept on this PC.</p>
      </header>

      <StatsAnswers answers={answers} insights={insights} />

      <h2 className="st-graphs-title">The graphs behind them</h2>

      <CoverageSection insights={insights} />

      <div className="st-row">
        <StatBlock title="Known words over time">
          <div className="st-figures">
            <p>
              <span className="muted">Known words</span>
              <strong className="st-figure">{known}</strong>
              <span className="muted">of {words} you are learning</span>
            </p>
            <p>
              <span className="muted">Last {SERIES_DAYS} days</span>
              <strong className="st-figure">{since ? `+${gain}` : '–'}</strong>
              <span className="muted">{since ? `known words since ${since}` : 'one more day and a line appears'}</span>
            </p>
          </div>
          {points.length < 2 ? (
            <p className="muted">The line needs two days of snapshots. Open Study again tomorrow. The history starts the day you first opened this page.</p>
          ) : (
            <Line points={points} />
          )}
        </StatBlock>

        <StatBlock title="Lines saved per week">
          <Bars bars={lines.map((w) => ({ key: w.start, label: weekLabel(w.start), value: w.count, color: 'var(--indigo)' }))} />
        </StatBlock>

        <StatBlock title="Minutes watched per week">
          {minutes.every((w) => w.count === 0) ? (
            <p className="muted">Counted while a video plays with the overlay on, from now on.</p>
          ) : (
            <Bars bars={minutes.map((w) => ({ key: w.start, label: weekLabel(w.start), value: w.count, color: 'var(--amber)' }))} />
          )}
        </StatBlock>

        <StatBlock title="Reviews per week">
          <Bars bars={reviews.map((w) => ({ key: w.start, label: weekLabel(w.start), value: w.count }))} />
        </StatBlock>
      </div>

      <CalibrationSection insights={insights} />
      <ProfileSection insights={insights} />
      <TimeSection insights={insights} />

      <StatBlock title="Comprehension by show" className="st-wide">
        {shows.length === 0 ? (
          <p className="muted">Each video's known-word share is kept once its words are read.</p>
        ) : (
          <div className="st-shows">
            {shows.map((show) => (
              <div key={show.show} className="stats-show">
                <p>
                  <strong>{show.show}</strong> <span className="muted">{show.minutes} min</span>
                </p>
                <Bars
                  bars={show.episodes.slice(-8).map((e, i) => ({ key: String(i), label: e.title, value: e.percent, of: 100, detail: e.percent + '%' }))}
                />
              </div>
            ))}
          </div>
        )}
      </StatBlock>

      <div className="st-row">
        <StatBlock title="Writing progress">
          <Bars
            bars={progress.byLeitnerBox.map(({ box, count }) => ({
              key: String(box),
              label: leitnerName(box),
              value: count,
              color: `var(--box-${box})`,
            }))}
          />
          <p className="muted">{progress.newCount} kanji not started yet.</p>
        </StatBlock>

        <StatBlock title="Kanji started by JLPT level">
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
        </StatBlock>

        <StatBlock title="Cards due this week">
          <Bars bars={forecast.map((day) => ({ key: day.date, label: dayLabel(day.date), value: day.count }))} />
        </StatBlock>
      </div>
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
