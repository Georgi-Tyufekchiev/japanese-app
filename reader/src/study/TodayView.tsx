import { leitnerName, TROUBLE_MAX_BOX, TROUBLE_MIN_MISSES, type KanjiDetails, type TroubleKanji } from '@/types/kanji';
import { decodeWritingSource, encodeWritingSource, type WritingSource } from '@/types/review';
import type { CustomList } from '@/types/kanji';
import { getJourneyFacts } from '@/services/db/journey';
import { getDailyResults } from '@/services/db/daily';
import { countMyWords } from '@/services/db/myWords';
import { getKanjiDetails } from '@/services/db/queries';
import { countKnownWords } from '@/services/db/wordStates';
import { getUiSettings, updateUiSettings } from '@/services/db/settings';
import { updateWritingSettings } from '@/services/db/writing';
import { getKanjiOfTheDay, getTodayPlanWithStudyDays, type TodayPlan } from '@/services/db/today';
import { addLocalDays, localDateString } from '@/services/srs/dates';
import { reviewHeadline, tamaNote, type Phrase } from '@/utils/encouragement';
import { catState, tamaStatus } from '@/utils/journey';
import { usableWritingSource, writingSourceSettingFor } from '@/utils/listRefs';
import { estimateMinutes } from '@/utils/today';

import { readLists } from './lists/order';
import { solvedOn } from '../daily/overview';
import { useStrokePlayer } from '../ink/strokes';
import { InfoButton } from '../ui/InfoButton';
import { KanjiGlyph } from '../ui/KanjiGlyph';
import { WordRuby } from '../ui/WordRuby';
import { BackupFolderNotice } from './BackupFolderSection';
import { useDataStore } from './dataStore';
import { navigate } from './nav';
import { loadHub, RoundHost, START_ORDER, useRounds, type Hub, type Rounds, type StartRound } from './review/rounds';
import { TodayArt } from './today/TodayArt';
import { calendarLevel, calendarWeekCount, calendarWeeks, getReviewCounts, type CalendarDay } from './today/calendar';
import { loadedPart, useLoad } from './useLoad';
import { PageHeader } from '../ui/PageHeader';
import { Failed } from '../ui/States';

/** The most weeks the review calendar shows; it starts at the first review when that is later (F11). */
const CALENDAR_WEEKS = 26;

export interface Today {
  now: Date;
  plan: TodayPlan;
  kanji: KanjiDetails | null;
  source: WritingSource;
  lists: CustomList[];
  tama: { title: string; detail: string; note: Phrase; atGate: boolean };
  words: { known: number; mine: number };
  calendar: CalendarDay[][];
  tricky: TroubleKanji[];
  /** Daily games solved today (docs/daily-games.md 4). */
  dailySolved: number;
  /** The queues' facts for the rounds (`useRounds`), built from the same plan. */
  hub: Hub;
}

/**
 * The Dashboard's facts, read as the phone reads them, so both apps say the same about today. One loader for the page:
 * the plan's queues give the rounds their counts and its study days give Tama's journey its own, so nothing is read twice.
 */
async function loadToday(): Promise<Today> {
  const now = new Date();
  const [{ plan, studyDays }, ui, lists] = await Promise.all([getTodayPlanWithStudyDays(now), getUiSettings(), readLists()]);
  // The saved list by name; one that is gone falls back to all kanji, as on the phone's Today.
  const source = usableWritingSource(ui.kanjiOfTheDaySource, lists);
  const since = new Date(`${addLocalDays(now, -CALENDAR_WEEKS * 7)}T00:00:00`);
  const dayKey = localDateString(now);
  const [hub, summary, facts, known, mine, counts, dailyToday] = await Promise.all([
    loadHub(now, { plan, lists, ui }),
    getKanjiOfTheDay(source, now),
    getJourneyFacts(now, plan, studyDays),
    countKnownWords(),
    countMyWords(),
    getReviewCounts(since),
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
    words: { known, mine },
    calendar: calendarWeeks(counts, now, calendarWeekCount(counts, now, 12, CALENDAR_WEEKS)),
    tricky: hub.tricky,
    dailySolved: solvedOn(dailyToday, dayKey),
    hub,
  };
}

/** Today (docs/pc-redesign.md 4): what do I do now? The queues and one Start first, the rest quiet beside and below. */
export function TodayView() {
  return <RoundHost>{(start) => <TodayPage start={start} />}</RoundHost>;
}

function TodayPage({ start }: { start: StartRound }) {
  const today = useLoad(loadToday);
  const rounds = useRounds(start, loadedPart(today, (t) => t.hub));
  if (today.state === 'failed') return <Failed message={today.message} onRetry={today.retry} />;
  if (today.state === 'loading' || rounds.hub.state !== 'ready') return <p className="muted">Reading today…</p>;
  return <TodayBoard today={today.value} hub={rounds.hub.value} rounds={rounds} />;
}

/** The page once its facts are read: the day's reviews over the landscape, then the queues and the quiet column. */
export function TodayBoard({ today, hub, rounds }: { today: Today; hub: Hub; rounds: Rounds }) {
  const changed = useDataStore((s) => s.changed);
  const { now, plan, kanji, source, lists, tama, words, calendar, tricky, dailySolved } = today;
  const started = plan.streak.days > 0 || plan.done.writing + plan.done.flashcards > 0;
  const pickSource = (next: WritingSource) =>
    void updateUiSettings({ kanjiOfTheDaySource: writingSourceSettingFor(next, lists) }).then(changed);

  const writingLeft = rounds.left('writing');
  const cardsLeft = rounds.left('main') + rounds.left('mine');
  const total = writingLeft + cardsLeft;
  const headline = reviewHeadline(total, hub.started);
  // The one Start: the first queue with something left (START_ORDER).
  const next = START_ORDER.map((queue) => rounds.rows.find((row) => row.queue === queue)).find((row) => row && rounds.left(row.queue) > 0);
  const sourceName = (s: WritingSource) =>
    s.kind === 'all'
      ? 'All kanji'
      : s.kind === 'jlpt'
        ? `JLPT N${s.level}`
        : s.kind === 'lesson'
          ? `Lesson ${s.lesson}`
          : (hub.lists.find((l) => l.id === s.listId)?.name ?? 'a list');

  return (
    <div className="view today">
      <PageHeader title="Today" actions={<span className="muted">{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</span>} />

      <BackupFolderNotice />

      <section className="td-hero" aria-label="To review">
        <div className="td-lead">
          <p className="td-count">{total > 0 ? <>{total} to review</> : headline.en}</p>
          {(total > 0 || hub.waiting > 0) && (
            <p className="td-sub muted">
              {[total > 0 && `About ${estimateMinutes(writingLeft, cardsLeft)} min`, hub.waiting > 0 && `${hub.waiting} more later`].filter(Boolean).join(' · ')}
            </p>
          )}
          <p lang="ja" className="td-ja" title={headline.en}>
            {headline.ja}
          </p>
          {next && (
            <button className="button" onClick={next.start}>
              Start {next.title} →
            </button>
          )}
        </div>
        <TodayArt />
      </section>

      <div className="columns td-layout">
        <div className="td-main">
          <section className="td-queues" aria-label="Today's reviews">
            <div className="td-head">
              <h2 className="section-title">Review queue</h2>
              <span className="muted">
                Done today: {plan.done.writing} writing · {plan.done.flashcards} cards
              </span>
            </div>
            <table className="td-table">
              <thead>
                <tr>
                  <th>Queue</th>
                  <th>Due</th>
                  <th>New</th>
                  <th>Left</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rounds.rows.map((row) => {
                  const n = rounds.left(row.queue);
                  return (
                    <tr key={row.queue} className={`deck deck-${row.accent}`}>
                      <td>
                        <span className="td-title">{row.title}</span>
                        <span className="muted td-detail">{row.detail}</span>
                        {row.queue === 'writing' && (
                          <select
                            className="source-picker"
                            aria-label="Kanji come from"
                            value={encodeWritingSource(hub.source)}
                            onChange={(e) =>
                              void updateWritingSettings({
                                source: writingSourceSettingFor(decodeWritingSource(e.target.value), hub.lists),
                              }).then(changed)
                            }
                          >
                            <option value={encodeWritingSource({ kind: 'all' })}>From all kanji</option>
                            {([5, 4, 3, 2, 1] as const).map((level) => (
                              <option key={level} value={encodeWritingSource({ kind: 'jlpt', level })}>
                                From JLPT N{level}
                              </option>
                            ))}
                            {hub.lists.map((list) => (
                              <option key={list.id} value={encodeWritingSource({ kind: 'list', listId: list.id })}>
                                From {list.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="td-number">{hub.counts[row.queue].due}</td>
                      <td className="td-number">{hub.counts[row.queue].fresh}</td>
                      <td className={`td-number td-left ${row.accent}-text`}>{n}</td>
                      <td className="td-action">
                        <div className="td-action-buttons">
                          {n > 0 ? (
                            <button className="button outline" onClick={row.start}>
                              Review
                            </button>
                          ) : (
                            <>
                              {hub.canLearnNew[row.queue] && (
                                <button className="button outline small" onClick={row.learnNew}>
                                  + {row.newLabel}
                                </button>
                              )}
                              {hub.canPractise[row.queue] ? (
                                <button className="button outline" title={`A round of ${rounds.count}`} onClick={row.practise}>
                                  Practice
                                </button>
                              ) : (
                                <span className="muted">All done for today</span>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {hub.dueElsewhere > 0 && (
              <p className="td-note">
                {hub.dueElsewhere} kanji {hub.dueElsewhere === 1 ? 'is' : 'are'} due outside {sourceName(hub.source)}.{' '}
                <button className="link" onClick={rounds.startDueElsewhere}>
                  Review {hub.dueElsewhere === 1 ? 'it' : 'them'} too
                </button>
              </p>
            )}
          </section>

          <KanjiOfTheDay kanji={kanji} source={source} lists={lists} onSource={pickSource} />
        </div>

        <aside className="td-side">
          <ReviewCalendar weeks={calendar} streak={plan.streak} />

          <section className="td-block today-words">
            <h2 className="section-title">Words</h2>
            <div className="figure-pair">
              <div>
                <p className="big-number sage-text">{words.known}</p>
                <p className="muted">
                  known
                  <InfoButton label="known words">Marked known, or held 3 weeks or more as a flashcard.</InfoButton>
                </p>
              </div>
              <div>
                <p className="big-number amber-text">{words.mine}</p>
                <p className="muted">in My words</p>
              </div>
            </div>
            <a className="td-link" href="#/words">
              Open Words →
            </a>
          </section>

          <section className="td-block daily-today">
            <h2 className="section-title">Daily puzzles</h2>
            <p className="muted">{dailySolved} of 6 solved today</p>
            <a className="td-link" href="#/daily">
              {dailySolved === 0 ? 'Play →' : 'Open →'}
            </a>
          </section>

          <TrickyKanji kanji={tricky} />

          <section className="td-block tama">
            <h2 className="section-title">Tama</h2>
            <p className="tama-note" lang="ja">
              {tama.note.ja}
            </p>
            <p className="tama-title">
              <a
                className="td-link"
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
        </aside>
      </div>

      {!started && (
        <p className="hint">
          New here? <a href="#/data">Merge a backup from KanjiApp</a>.
        </p>
      )}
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
    <section className="td-block kanji-of-the-day">
      <div className="td-head">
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
      <button className="kotd-glyph" title="Play the strokes again" onClick={player.toggle}>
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
        <button className="td-link" onClick={open}>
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

/** Reviews per day from the first review (12 to 26 weeks), a square per day, deeper sage for busier days. */
function ReviewCalendar({ weeks, streak }: { weeks: CalendarDay[][]; streak: TodayPlan['streak'] }) {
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
    <section className="td-block review-calendar">
      <div className="td-head">
        <h2 className="section-title">Reviews · last {weeks.length} weeks</h2>
        <span className="muted">
          {total} reviews on {studied} days ·{' '}
          <span className="amber-text">
            Streak {streak.days}
            {streak.days === 0 ? '' : ` ${streak.days === 1 ? 'day' : 'days'}${streak.activeToday ? '' : ', not yet today'}`}
          </span>
        </span>
      </div>
      {/* One grid: weekday names in the first column, a column per week, a fixed square per day. */}
      <div
        className="calendar"
        style={{ gridTemplateColumns: `max-content repeat(${weeks.length}, minmax(0, var(--calendar-cell)))` }}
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
    <section className="td-block tricky">
      <div className="settings-heading">
        <h2 className="section-title">Tricky kanji</h2>
        <InfoButton label="Tricky kanji">Missed {TROUBLE_MIN_MISSES} or more times in {leitnerName(1)} or {leitnerName(TROUBLE_MAX_BOX)}.</InfoButton>
      </div>
      {kanji.length === 0 ? (
        <p className="muted">None right now</p>
      ) : (
        <>
          <div className="tricky-grid">
            {kanji.slice(0, 12).map((k) => (
              <button key={k.id} className="tricky-kanji" lang="ja" title={`${k.meanings[0] ?? ''} · missed ${k.misses}×`} onClick={() => navigate({ section: 'kanji', literal: k.literal })}>
                {k.literal}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
