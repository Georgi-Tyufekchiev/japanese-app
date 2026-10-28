import { leitnerName, type DashboardStats, type KanjiSummary } from '@/types/kanji';
import type { ForecastDay } from '@/types/review';
import { getFlashcardForecast } from '@/services/db/flashcards';
import { getJourneyFacts } from '@/services/db/garden';
import { countMyWords } from '@/services/db/myWords';
import { getCustomLists, getDashboardStats } from '@/services/db/queries';
import { countKnownWords } from '@/services/db/wordStates';
import { getUiSettings } from '@/services/db/settings';
import { getKanjiOfTheDay, getTodayPlan, type TodayPlan } from '@/services/db/today';
import { catState, tamaStatus } from '@/utils/journey';

import { Bars, dayLabel } from '../ui/Bars';
import { useLoad } from './useLoad';

interface Today {
  now: Date;
  plan: TodayPlan;
  kanji: KanjiSummary | null;
  tama: { title: string; detail: string };
  stats: DashboardStats;
  words: { known: number; mine: number };
  forecast: ForecastDay[];
}

/** The Dashboard's facts, read as the phone reads them, so both apps say the same about today. */
async function loadToday(): Promise<Today> {
  const now = new Date();
  const [plan, ui, lists] = await Promise.all([getTodayPlan(now), getUiSettings(), getCustomLists()]);
  // A deleted list falls back to all kanji, as on the Dashboard.
  const saved = ui.kanjiOfTheDaySource;
  const source = saved.kind === 'list' && !lists.some((l) => l.id === saved.listId) ? ({ kind: 'all' } as const) : saved;
  const [kanji, facts, stats, known, mine, forecast] = await Promise.all([
    getKanjiOfTheDay(source, now),
    getJourneyFacts(now, plan),
    getDashboardStats(),
    countKnownWords(),
    countMyWords(),
    getFlashcardForecast(7, now),
  ]);
  return {
    now,
    plan,
    kanji,
    tama: tamaStatus(catState(facts), facts.leftToday),
    stats,
    words: { known, mine },
    forecast,
  };
}

const left = (counts: { due: number; fresh: number }) => counts.due + counts.fresh;

export function TodayView() {
  const today = useLoad(loadToday);
  if (today.state === 'loading') return <p className="muted">Reading today…</p>;
  if (today.state === 'failed') return <p className="error">{today.message}</p>;
  const { now, plan, kanji, tama, stats, words, forecast } = today.value;
  const started = plan.streak.days > 0 || plan.done.writing + plan.done.flashcards > 0;

  return (
    <div className="view today">
      <header className="view-header">
        <h1>Today</h1>
        <p className="muted">
          {now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </header>

      <section className="card stat-bar" aria-label="Today's reviews">
        <Stat label="Writing" accent="indigo" value={left(plan.writing)} detail={dueAndNew(plan.writing)} />
        <Stat label="Flashcards" accent="sage" value={left(plan.flashcards)} detail={dueAndNew(plan.flashcards)} />
        <Stat label="My words" accent="sage" value={left(plan.myWords)} detail={dueAndNew(plan.myWords)} />
        <Stat
          label="Done today"
          accent="amber"
          value={plan.done.writing + plan.done.flashcards}
          detail={`${plan.done.writing} writing · ${plan.done.flashcards} cards`}
        />
        <Stat
          label="Streak"
          accent="amber"
          value={plan.streak.days}
          detail={plan.streak.days === 0 ? 'study today to start one' : plan.streak.activeToday ? 'days, today included' : 'days, alive until midnight'}
        />
        <a className="stat-action" href="#/review">
          <span className="muted">{plan.minutes > 0 ? `About ${plan.minutes} min left` : 'Nothing left today'}</span>
          <span className="button">Review →</span>
        </a>
      </section>

      <div className="today-columns">
        {kanji && <KanjiOfTheDay kanji={kanji} />}
        <section className="card tama">
          <h2 className="section-title">Tama</h2>
          <p className="tama-title">{tama.title}</p>
          <p className="muted">{tama.detail}</p>
        </section>
      </div>

      <div className="progress-row">
        <section className="card">
          <h2 className="section-title">Writing progress</h2>
          <Bars
            bars={stats.byLeitnerBox.map(({ box, count }) => ({
              key: String(box),
              label: leitnerName(box),
              value: count,
              color: `var(--box-${box})`,
            }))}
          />
          <p className="muted">{stats.newCount} kanji not started yet.</p>
        </section>
        <section className="card">
          <h2 className="section-title">Kanji started by JLPT level</h2>
          <Bars
            bars={stats.byJlpt
              .filter((level) => level.level !== null)
              .map(({ level, count, started: begun }) => ({
                key: String(level),
                label: `N${level}`,
                value: begun,
                of: count,
                detail: `${begun} / ${count}`,
                color: `var(--jlpt-${level})`,
              }))}
          />
        </section>
        <section className="card">
          <h2 className="section-title">Words</h2>
          <p className="big-number sage-text">{words.known}</p>
          <p className="muted">known: marked known, or held 3 weeks or more as a flashcard</p>
          <p className="big-number amber-text">{words.mine}</p>
          <p className="muted">in My words, your own flashcards</p>
        </section>
        <section className="card">
          <h2 className="section-title">Cards due this week</h2>
          <Bars bars={forecast.map((day) => ({ key: day.date, label: dayLabel(day.date), value: day.count }))} />
        </section>
      </div>

      {!started && (
        <p className="hint">
          New here? <a href="#/data">Merge a backup from KanjiApp</a> to bring your progress over.
        </p>
      )}
    </div>
  );
}

function dueAndNew(counts: { due: number; fresh: number }): string {
  return `${counts.due} due · ${counts.fresh} new`;
}

/** One figure of the stat bar: a label, the number in its colour, a line under it. */
function Stat({ label, accent, value, detail }: { label: string; accent: 'indigo' | 'sage' | 'amber'; value: number; detail: string }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${accent}-text`}>{value}</span>
      <span className="muted stat-detail">{detail}</span>
    </div>
  );
}

function KanjiOfTheDay({ kanji }: { kanji: KanjiSummary }) {
  return (
    <section className="card kanji-of-the-day">
      <h2 className="section-title">Kanji of the day</h2>
      <div className="kotd">
        <span className="kotd-literal" lang="ja">
          {kanji.literal}
        </span>
        <div className="kotd-facts">
          <p className="kotd-meaning">{kanji.meanings.slice(0, 3).join(', ')}</p>
          {kanji.onyomi.length > 0 && (
            <p lang="ja" className="reading-on">
              {kanji.onyomi.join('、')}
            </p>
          )}
          {kanji.kunyomi.length > 0 && (
            <p lang="ja" className="reading-kun">
              {kanji.kunyomi.join('、')}
            </p>
          )}
          <p className="kotd-chips">
            {kanji.jlpt && (
              <span className="chip" style={{ background: `var(--jlpt-${kanji.jlpt})` }}>
                N{kanji.jlpt}
              </span>
            )}
            <span className="chip" style={{ background: `var(--box-${kanji.leitnerBox ?? 'new'})` }}>
              {leitnerName(kanji.leitnerBox)}
            </span>
            <span className="muted">{kanji.strokeCount} strokes</span>
          </p>
        </div>
      </div>
    </section>
  );
}
