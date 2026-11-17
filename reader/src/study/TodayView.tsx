import { leitnerName, type DashboardStats, type KanjiDetails, type TroubleKanji } from '@/types/kanji';
import { decodeWritingSource, encodeWritingSource, type ForecastDay, type WritingSource } from '@/types/review';
import type { CustomList } from '@/types/kanji';
import { getFlashcardForecast } from '@/services/db/flashcards';
import { getJourneyFacts } from '@/services/db/journey';
import { getDailyResults } from '@/services/db/daily';
import { countMyWords } from '@/services/db/myWords';
import { getCustomLists, getDashboardStats, getKanjiDetails, getTroubleKanji } from '@/services/db/queries';
import { countKnownWords } from '@/services/db/wordStates';
import { getUiSettings, updateUiSettings } from '@/services/db/settings';
import { getKanjiOfTheDay, getTodayPlan, type TodayPlan } from '@/services/db/today';
import { addLocalDays, localDateString } from '@/services/srs/dates';
import { tamaNote, type Phrase } from '@/utils/encouragement';
import { catState, tamaStatus } from '@/utils/journey';

import { solvedOn } from '../daily/overview';
import { useStrokePlayer } from '../ink/strokes';
import { Bars, dayLabel } from '../ui/Bars';
import { KanjiGlyph } from '../ui/KanjiGlyph';
import { WordRuby } from '../ui/WordRuby';
import { BackupFolderNotice } from './BackupFolderSection';
import { useDataStore } from './dataStore';
import { navigate } from './nav';
import { calendarLevel, calendarWeeks, getReviewCounts, type CalendarDay } from './today/calendar';
import { useLoad } from './useLoad';

/** Weeks in the review calendar: half a year fits beside the words on a wide screen. */
const CALENDAR_WEEKS = 26;

interface Today {
  now: Date;
  plan: TodayPlan;
  kanji: KanjiDetails | null;
  source: WritingSource;
  lists: CustomList[];
  tama: { title: string; detail: string; note: Phrase; atGate: boolean };
  stats: DashboardStats;
  words: { known: number; mine: number };
  forecast: ForecastDay[];
  calendar: CalendarDay[][];
  tricky: TroubleKanji[];
  /** Daily games solved today (docs/daily-games.md 4). */
  dailySolved: number;
}

/** The Dashboard's facts, read as the phone reads them, so both apps say the same about today. */
async function loadToday(): Promise<Today> {
  const now = new Date();
  const [plan, ui, lists] = await Promise.all([getTodayPlan(now), getUiSettings(), getCustomLists()]);
  // A deleted list falls back to all kanji, as on the Dashboard.
  const saved = ui.kanjiOfTheDaySource;
  const source = saved.kind === 'list' && !lists.some((l) => l.id === saved.listId) ? ({ kind: 'all' } as const) : saved;
  const since = new Date(`${addLocalDays(now, -CALENDAR_WEEKS * 7)}T00:00:00`);
  const dayKey = localDateString(now);
  const [summary, facts, stats, known, mine, forecast, counts, tricky, dailyToday] = await Promise.all([
    getKanjiOfTheDay(source, now),
    getJourneyFacts(now, plan),
    getDashboardStats(),
    countKnownWords(),
    countMyWords(),
    getFlashcardForecast(7, now),
    getReviewCounts(since),
    getTroubleKanji(),
    // Every result: a puzzle played today may be an earlier day's that waited (docs/daily-games.md 7).
    getDailyResults(),
  ]);
  const state = catState(facts);
  return {
    now,
    plan,
    kanji: summary ? await getKanjiDetails(summary.literal) : null,
    source,
    lists,
    tama: { ...tamaStatus(state, facts.leftToday), note: tamaNote(state.kind, localDateString(now)), atGate: state.kind === 'back' },
    stats,
    words: { known, mine },
    forecast,
    calendar: calendarWeeks(counts, now, CALENDAR_WEEKS),
    tricky,
    dailySolved: solvedOn(dailyToday, dayKey),
  };
}

const left = (counts: { due: number; fresh: number }) => counts.due + counts.fresh;

export function TodayView() {
  const changed = useDataStore((s) => s.changed);
  const today = useLoad(loadToday);
  if (today.state === 'loading') return <p className="muted">Reading today…</p>;
  if (today.state === 'failed') return <p className="error">{today.message}</p>;
  const { now, plan, kanji, source, lists, tama, stats, words, forecast, calendar, tricky, dailySolved } = today.value;
  const started = plan.streak.days > 0 || plan.done.writing + plan.done.flashcards > 0;
  const pickSource = (next: WritingSource) =>
    void updateUiSettings({ kanjiOfTheDaySource: next }).then(changed);

  return (
    <div className="view today">
      <header className="view-header">
        <h1>Today</h1>
        <p className="muted">{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      </header>

      <BackupFolderNotice />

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
        <a className="stat-action" href="#/practice">
          <span className="muted">{plan.minutes > 0 ? `About ${plan.minutes} min left` : 'Nothing left today'}</span>
          <span className="button">Review →</span>
        </a>
      </section>

      <div className="today-grid">
        <KanjiOfTheDay kanji={kanji} source={source} lists={lists} onSource={pickSource} />
        <section className="card tama">
          <h2 className="section-title">Tama</h2>
          <p className="tama-note" lang="ja">
            {tama.note.ja}
          </p>
          <p className="tama-title">
            <a
              href="#/journey"
              onClick={(event) => {
                // Back from a trip, Tama has a postcard: the link opens it.
                if (!tama.atGate) return;
                event.preventDefault();
                navigate({ section: 'journey', panel: 'postcard' });
              }}
            >
              {tama.title}
            </a>
          </p>
          <p className="muted">{tama.detail}</p>
          <p className="muted tama-en">{tama.note.en}</p>
        </section>

        <ReviewCalendar weeks={calendar} streak={plan.streak.days} />
        <section className="card today-words">
          <h2 className="section-title">Words</h2>
          <div className="figure-pair">
            <div>
              <p className="big-number sage-text">{words.known}</p>
              <p className="muted">known: marked known, or held 3 weeks or more as a flashcard</p>
            </div>
            <div>
              <p className="big-number amber-text">{words.mine}</p>
              <p className="muted">in My words, your own flashcards</p>
            </div>
          </div>
          <a className="link-button" href="#/words">
            Open Words →
          </a>
        </section>

        <section className="card daily-today">
          <h2 className="section-title">Daily puzzles</h2>
          <p className="muted">
            {dailySolved} of 6 solved today. Short word puzzles made from the dictionary, each ending on words to save.
          </p>
          <a className="button" href="#/daily">
            {dailySolved === 0 ? 'Play →' : 'Open →'}
          </a>
        </section>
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
          <h2 className="section-title">Cards due this week</h2>
          <Bars bars={forecast.map((day) => ({ key: day.date, label: dayLabel(day.date), value: day.count }))} />
        </section>
        <TrickyKanji kanji={tricky} />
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

/** Where the kanji of the day comes from: picked on its card, as on the phone, and apart from the writing source. */
function SourcePicker({ source, lists, onSource }: { source: WritingSource; lists: CustomList[]; onSource: (s: WritingSource) => void }) {
  return (
    <select
      className="source-picker"
      aria-label="Kanji of the day from"
      value={encodeWritingSource(source)}
      onChange={(e) => onSource(decodeWritingSource(e.target.value))}
    >
      <option value={encodeWritingSource({ kind: 'all' })}>From all kanji</option>
      {([5, 4, 3, 2, 1] as const).map((level) => (
        <option key={level} value={encodeWritingSource({ kind: 'jlpt', level })}>
          From JLPT N{level}
        </option>
      ))}
      {lists.map((list) => (
        <option key={list.id} value={encodeWritingSource({ kind: 'list', listId: list.id })}>
          From {list.name}
        </option>
      ))}
    </select>
  );
}

function KanjiOfTheDay({
  kanji,
  source,
  lists,
  onSource,
}: {
  kanji: KanjiDetails | null;
  source: WritingSource;
  lists: CustomList[];
  onSource: (s: WritingSource) => void;
}) {
  return (
    <section className="card kanji-of-the-day">
      <div className="card-head">
        <h2 className="section-title">Kanji of the day</h2>
        <SourcePicker source={source} lists={lists} onSource={onSource} />
      </div>
      {kanji ? <KanjiOfTheDayBody kanji={kanji} /> : <p className="muted">No kanji in this source yet.</p>}
    </section>
  );
}

function KanjiOfTheDayBody({ kanji }: { kanji: KanjiDetails }) {
  // The glyph writes itself, as the phone's DrawnKanji; a click plays it again.
  const player = useStrokePlayer(kanji.strokePaths, { autoPlay: true });
  const open = () => navigate({ section: 'kanji', literal: kanji.literal });
  return (
    <div className="kotd">
      <button className="kotd-glyph" title="Play the stroke order again" onClick={player.toggle}>
        <KanjiGlyph strokePaths={kanji.strokePaths} strokeStarts={kanji.strokeStarts} size={168} player={player} />
      </button>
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
        <button className="button outline small" onClick={open}>
          Open in Kanji →
        </button>
      </div>
      {kanji.words.length > 0 && (
        <ul className="kotd-words">
          {kanji.words.slice(0, 5).map((word) => (
            <li key={word.id}>
              <button className="kotd-word" onClick={() => navigate({ section: 'words', wordId: word.id })}>
                <WordRuby segments={word.furigana} conjugation={word.conjugation} className="kotd-word-ja" />
                <span className="muted">{word.meaning}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Reviews per day for half a year, a square per day, deeper sage for busier days. */
function ReviewCalendar({ weeks, streak }: { weeks: CalendarDay[][]; streak: number }) {
  const days = weeks.flat().filter((d) => d.count !== null);
  const busiest = Math.max(0, ...days.map((d) => d.count ?? 0));
  const total = days.reduce((sum, d) => sum + (d.count ?? 0), 0);
  const studied = days.filter((d) => (d.count ?? 0) > 0).length;
  // A month's name above the first week that starts in it.
  const months = weeks.map((week, index) => {
    const month = week[0].date.slice(5, 7);
    return index === 0 || month !== weeks[index - 1][0].date.slice(5, 7)
      ? new Date(`${week[0].date}T12:00:00`).toLocaleDateString('en-GB', { month: 'short' })
      : '';
  });
  return (
    <section className="card review-calendar">
      <div className="card-head">
        <h2 className="section-title">Reviews · last {weeks.length} weeks</h2>
        <span className="muted">
          {total} reviews on {studied} days · streak {streak}
        </span>
      </div>
      {/* One grid: weekday names in the first column, a column per week, squares that grow with the card. */}
      <div
        className="calendar"
        style={{ gridTemplateColumns: `max-content repeat(${weeks.length}, minmax(8px, 1fr))` }}
        role="img"
        aria-label={`${total} reviews on ${studied} days in the last ${weeks.length} weeks`}
      >
        {['Mon', 'Wed', 'Fri'].map((name, index) => (
          <span key={name} className="calendar-weekday muted" style={{ gridColumn: 1, gridRow: 2 + index * 2 }}>
            {name}
          </span>
        ))}
        {weeks.map((week, column) => [
          <span key={`m${week[0].date}`} className="calendar-month muted" style={{ gridColumn: column + 2, gridRow: 1 }}>
            {months[column]}
          </span>,
          ...week.map((day, row) => (
            <span
              key={day.date}
              className={`calendar-day level-${day.count === null ? 'future' : calendarLevel(day.count, busiest)}`}
              style={{ gridColumn: column + 2, gridRow: row + 2 }}
              title={day.count === null ? undefined : `${day.date}: ${day.count} review${day.count === 1 ? '' : 's'}`}
            />
          )),
        ])}
      </div>
    </section>
  );
}

/** Kanji missed often while still early on (the shared trouble rule); amber and encouraging, as on the phone. */
function TrickyKanji({ kanji }: { kanji: TroubleKanji[] }) {
  return (
    <section className="card tricky">
      <h2 className="section-title">Tricky kanji</h2>
      {kanji.length === 0 ? (
        <p className="muted">None right now: no kanji keeps slipping away.</p>
      ) : (
        <>
          <div className="tricky-grid">
            {kanji.slice(0, 12).map((k) => (
              <button key={k.id} className="tricky-kanji" lang="ja" title={`${k.meanings[0] ?? ''} · missed ${k.misses}×`} onClick={() => navigate({ section: 'kanji', literal: k.literal })}>
                {k.literal}
              </button>
            ))}
          </div>
          <p className="muted">Missed a few times while still new. Extra practice makes them stick.</p>
        </>
      )}
    </section>
  );
}
