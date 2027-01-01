import type { ReactNode } from 'react';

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
import { Bars, Columns, dayLabel } from '../ui/Bars';
import { StatBlock } from './StatBlock';
import { StatsAnswers, type Answers } from './StatsAnswers';
import { CalibrationSection, CoverageSection, ProfileSection, TimeSection } from './StatsLearning';
import { useLoad } from './useLoad';
import { PageHeader } from '../ui/PageHeader';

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

/** One of the page's questions: its heading over its charts, two to a row. */
function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="st-part" aria-label={title}>
      <h2>{title}</h2>
      <div className="st-grid">{children}</div>
    </section>
  );
}

/** A weekly count as columns, or one line while there is nothing to draw. */
function Weeks({ title, weeks, empty }: { title: string; weeks: WeekBucket[]; empty: string }) {
  return (
    <StatBlock title={title}>
      {weeks.every((w) => w.count === 0) ? (
        <p className="muted">{empty}</p>
      ) : (
        <Columns name={title} columns={weeks.map((w) => ({ key: w.start, label: weekLabel(w.start), value: w.count }))} />
      )}
    </StatBlock>
  );
}

/**
 * Stats (docs/pc-redesign.md 4, P7): is this working? Three plain answers on top (StatsAnswers), then the graphs
 * behind them in four parts: comprehension and words, retention, pace, progress.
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
      <PageHeader title="Stats" />

      <StatsAnswers answers={answers} insights={insights} />

      <Part title="Comprehension and words">
        <CoverageSection insights={insights} />

        <StatBlock title="Known words over time" info="A snapshot is taken each day you open Stats, so the line starts the day you first did.">
          <div className="st-figures">
            <p>
              <span className="muted">Known words</span>
              <strong className="st-figure">{known}</strong>
              <span className="muted">of {words} you are learning</span>
            </p>
            <p>
              <span className="muted">Last {SERIES_DAYS} days</span>
              <strong className="st-figure">{since ? `+${gain}` : '–'}</strong>
              <span className="muted">{since ? `known words since ${since}` : 'needs a second day'}</span>
            </p>
          </div>
          {points.length < 2 ? <p className="muted">Needs two days of snapshots.</p> : <Line points={points} />}
        </StatBlock>

        <StatBlock title="Comprehension by show" info="Each video’s known-word share is kept once its words are read.">
          {shows.length === 0 ? (
            <p className="muted">No videos yet.</p>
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
      </Part>

      <Part title="Retention">
        <CalibrationSection insights={insights} />
        <ProfileSection insights={insights} />
      </Part>

      <Part title="Pace">
        <Weeks title="Reviews per week" weeks={reviews} empty="No reviews yet." />
        <Weeks title="Lines saved per week" weeks={lines} empty="No lines saved yet." />
        <Weeks title="Minutes watched per week" weeks={minutes} empty="No minutes yet: counted while a video plays." />
        <StatBlock title="Cards due this week">
          {forecast.every((day) => day.count === 0) ? (
            <p className="muted">Nothing due this week.</p>
          ) : (
            <Columns name="Cards due this week" pin="first" every={1} columns={forecast.map((day) => ({ key: day.date, label: dayLabel(day.date), value: day.count }))} />
          )}
        </StatBlock>
        <TimeSection insights={insights} />
      </Part>

      <Part title="Progress">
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
      </Part>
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
