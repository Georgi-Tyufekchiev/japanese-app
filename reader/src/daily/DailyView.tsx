import { useEffect, useState, type ReactNode } from 'react';

import { localDateString } from '@/services/srs/dates';
import { DAILY_GAMES, type DailyGame, type DailyLevel } from '@/types/daily';
import { DAILY_LEVELS } from '@/utils/daily/levels';
import { addDays } from '@/utils/daily/rotation';
import { isDone, puzzlesWaiting } from '@/utils/daily/schedule';
import { GAME_TITLES, levelLabel } from '@/utils/daily/share';

import { InfoButton } from '../ui/InfoButton';
import { PageHeader } from '../ui/PageHeader';
import { useDataStore } from '../study/dataStore';
import { useLoad } from '../study/useLoad';
import { WordPane } from '../study/words/WordPane';
import { ChintoScreen } from './ChintoScreen';
import { CrosswordScreen } from './CrosswordScreen';
import { HiveScreen } from './HiveScreen';
import { NakamaScreen } from './NakamaScreen';
import { NarabekaeScreen } from './NarabekaeScreen';
import {
  dayTiles,
  loadOverview,
  monthMarks,
  monthRange,
  PLAYABLE,
  playedOnDay,
  shiftMonth,
  solvedOn,
  summarize,
  type Overview,
  type Tile,
} from './overview';
import { loadPrefs, setGameLevel, setRelaxed, type DailyPrefs } from './prefs';
import { WadoScreen } from './WadoScreen';

const BLURB: Record<DailyGame, string> = {
  nakama: '16 words, 4 hidden groups',
  wado: 'The kanji that fits all four',
  hive: 'Compounds from seven kanji',
  chinto: 'Rarer answers score more',
  crossword: 'A kana crossword',
  narabekae: 'Order the chunks, find the ★',
};

/** How each game is played, behind the ? beside its title. */
const HELP: Record<DailyGame, ReactNode> = {
  nakama: 'Pick four words that belong together, then Submit. Four mistakes are allowed.',
  wado: 'Type the kanji, or its reading and pick it. A hint costs 25 points, a wrong try 10.',
  hive: 'Make words from these kanji, each using the middle one, and type the reading. Longer lists earn higher ranks.',
  chinto: 'Seven prompts, 25 seconds each unless Relaxed. The rarer a valid answer, the more it scores.',
  crossword: (
    <>
      Type romaji or kana; it becomes katakana. <kbd>Tab</kbd> next clue, <kbd>Space</kbd> across or down, arrows move,{' '}
      <kbd>Backspace</kbd> steps back, <kbd>-</kbd> is ー.
    </>
  ),
  narabekae: (
    <>
      Click or press <kbd>1</kbd>–<kbd>4</kbd> to fill the blanks in order; drag a chunk to a blank, or a placed one out to take it
      back. The ★ blank is the one the exam scores.
    </>
  ),
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const shortDate = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** Today's day key and the overview for it: preferences (Auto fixed for the day) and every result. */
async function load(): Promise<Overview> {
  const day = localDateString(new Date());
  return loadOverview(day, await loadPrefs(day));
}

/** The month's days played; a day played opens its list of puzzles (`selected`). */
function Calendar({
  overview,
  month,
  selected,
  onSelect,
}: {
  overview: Overview;
  month: string;
  selected: string | null;
  onSelect: (day: string | null) => void;
}) {
  const marks = monthMarks(overview.results);
  const { from, days } = monthRange(month);
  const first = new Date(`${from}T00:00:00`);
  // Monday first, as the review calendar.
  const lead = (first.getDay() + 6) % 7;
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  return (
    <div className="daily-calendar" aria-label={`${first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}: days played`}>
      {WEEKDAYS.map((name) => (
        <span key={name} className="weekday" aria-hidden="true">
          {name}
        </span>
      ))}
      {cells.map((n, i) => {
        if (n === null) return <span key={`b${i}`} className="blank" />;
        const key = `${from.slice(0, 8)}${String(n).padStart(2, '0')}`;
        const mark = marks.get(key);
        const level = !mark ? 0 : mark.solved >= 3 ? 3 : mark.solved >= 1 ? 2 : 1;
        const className = `day l${level}${key === overview.day ? ' is-today' : ''}${key === selected ? ' selected' : ''}`;
        const title = mark ? `${key}: ${mark.solved} solved, ${mark.played} played` : key;
        return mark ? (
          <button key={key} className={className} title={title} aria-pressed={key === selected} onClick={() => onSelect(key === selected ? null : key)}>
            {n}
          </button>
        ) : (
          <span key={key} className={className} title={title}>
            {n}
          </span>
        );
      })}
    </div>
  );
}

/** What was played on a day of the calendar, each opening as it was left. */
function PlayedList({
  overview,
  day,
  onOpen,
}: {
  overview: Overview;
  day: string;
  onOpen: (game: DailyGame, puzzle: string, level: DailyLevel) => void;
}) {
  const played = playedOnDay(overview.results, day);
  return (
    <div className="daily-played">
      <h3 className="section-title">
        Played on {new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
      </h3>
      <ul>
        {played.map((r) => (
          <li key={`${r.game}|${r.day}|${r.level}`}>
            <span>
              <span lang="ja">{GAME_TITLES[r.game].ja}</span> {GAME_TITLES[r.game].name} · {levelLabel(r.level)}
              {r.day !== day && <span className="muted"> · the puzzle of {shortDate(r.day)}</span>}
            </span>
            <span lang="ja">{summarize(r)}</span>
            {PLAYABLE.includes(r.game) && (
              <button className="button outline small" onClick={() => onOpen(r.game, r.day, r.level)}>
                Open
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TileCard({
  tile,
  auto,
  chosen,
  onPlay,
  onLevel,
}: {
  tile: Tile;
  auto: DailyLevel;
  chosen: DailyLevel | null;
  onPlay: () => void;
  onLevel: (level: DailyLevel | null) => void;
}) {
  const title = GAME_TITLES[tile.game];
  const playable = PLAYABLE.includes(tile.game);
  return (
    <section className={`card daily-tile ${tile.state}${playable ? '' : ' soon'}`}>
      <h2>
        <span lang="ja">{title.ja}</span> {title.name}
      </h2>
      <p className="muted">{BLURB[tile.game]}</p>
      <p className="tile-summary" lang="ja">
        {playable ? tile.summary || <span className="muted">Not played</span> : 'Coming soon'}
      </p>
      {playable && tile.waiting > 0 && (
        <p className="muted tile-waiting">
          The puzzle of {shortDate(tile.day)} · {tile.waiting} more waiting
        </p>
      )}
      <div className="tile-foot">
        <select
          aria-label={`${title.name} level`}
          value={chosen ?? 'auto'}
          onChange={(e) => onLevel(e.target.value === 'auto' ? null : (Number(e.target.value) as DailyLevel))}
        >
          <option value="auto">Auto ({levelLabel(auto)})</option>
          {DAILY_LEVELS.map((l) => (
            <option key={l} value={l}>
              {levelLabel(l)}
            </option>
          ))}
        </select>
        <button className="button outline" disabled={!playable} onClick={onPlay}>
          {tile.state === 'new' ? 'Play' : tile.state === 'open' ? 'Continue' : 'Open'}
        </button>
      </div>
    </section>
  );
}

/**
 * Daily (docs/daily-games.md 4): one tile per game, the level, the month's calendar; a game opens in the main pane.
 * Puzzles wait (7): a tile shows the puzzle its game is at, and the open game keeps its puzzle until the learner leaves
 * it, so finishing one (which reloads the overview) never swaps the screen.
 */
export function DailyView() {
  const revision = useDataStore((s) => s.revision);
  const loaded = useLoad(load);
  const [prefsOverride, setPrefs] = useState<DailyPrefs | null>(null);
  // `current`: opened from its tile (Next may follow); else reopened from the calendar, at the level it was played.
  const [opened, setOpened] = useState<{ game: DailyGame; day: string; level: DailyLevel; current: boolean } | null>(null);
  const game = opened?.game ?? null;
  const [month, setMonth] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [openWord, setOpenWord] = useState<number | null>(null);

  // A newer load (a game finished, a merge) carries its own prefs: the learner's pick lasts until then.
  useEffect(() => setPrefs(null), [revision]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (openWord !== null) setOpenWord(null);
      else if (game !== null) setOpened(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openWord, game]);

  if (loaded.state === 'loading') return <p className="muted">Opening today&apos;s puzzles…</p>;
  if (loaded.state === 'failed') return <p className="error">{loaded.message}</p>;
  const overview = prefsOverride ? { ...loaded.value, prefs: prefsOverride } : loaded.value;
  const { day, prefs, results } = overview;
  const tiles = dayTiles(results, day, prefs);
  const solved = solvedOn(results, day);
  const level = (g: DailyGame): DailyLevel => (opened && opened.game === g ? opened.level : (prefs.levels[g] ?? prefs.auto));
  const shownMonth = month ?? day;
  const thisMonth = monthRange(day).from;

  const pickLevel = (g: DailyGame, l: DailyLevel | null) => setGameLevel(prefs, g, l).then(setPrefs);
  // The open puzzle: its day was fixed when it opened. Next opens the one after it once this one is done.
  const openDay = opened?.day ?? day;
  const openResult = game ? results.find((r) => r.game === game && r.day === openDay && r.level === level(game)) : undefined;
  const waiting = puzzlesWaiting(openDay, day);
  const screenKey = game ? `${level(game)}|${openDay}` : '';

  return (
    <div className={`words daily${openWord !== null ? ' with-pane' : ''}`}>
      <div className="words-main view daily-main">
        {game === null ? (
          <>
            <PageHeader
              title="Daily"
              aside={
                <p className="muted">
                  {new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · {solved} of{' '}
                  {DAILY_GAMES.length} solved · Auto level {levelLabel(prefs.auto)}
                </p>
              }
            />
            <div className="daily-tiles">
              {tiles.map((tile) => (
                <TileCard
                  key={tile.game}
                  tile={tile}
                  auto={prefs.auto}
                  chosen={prefs.levels[tile.game] ?? null}
                  onPlay={() => setOpened({ game: tile.game, day: tile.day, level: tile.level, current: true })}
                  onLevel={(l) => void pickLevel(tile.game, l)}
                />
              ))}
            </div>
            <section className="daily-month-block">
              <div>
                <div className="daily-month">
                  <button className="button small quiet" aria-label="Previous month" onClick={() => setMonth(shiftMonth(shownMonth, -1))}>
                    ‹
                  </button>
                  <h2 className="section-title">
                    {new Date(`${monthRange(shownMonth).from}T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
                  </h2>
                  <button
                    className="button small quiet"
                    aria-label="Next month"
                    disabled={monthRange(shownMonth).from >= thisMonth}
                    onClick={() => setMonth(shiftMonth(shownMonth, 1))}
                  >
                    ›
                  </button>
                  <InfoButton label="the calendar">
                    Days you played are filled in; click one to see its puzzles again. A puzzle you skip waits for you; it never costs
                    you a streak.
                  </InfoButton>
                </div>
                <Calendar overview={overview} month={shownMonth} selected={selected} onSelect={setSelected} />
              </div>
              {selected && (
                <PlayedList
                  overview={overview}
                  day={selected}
                  onOpen={(g, puzzle, l) => setOpened({ game: g, day: puzzle, level: l, current: false })}
                />
              )}
            </section>
          </>
        ) : (
          <>
            <header className="daily-bar">
              <button className="button small quiet" onClick={() => setOpened(null)}>
                ← All puzzles <kbd>Esc</kbd>
              </button>
              <h1>
                <span lang="ja">{GAME_TITLES[game].ja}</span> {GAME_TITLES[game].name} · {levelLabel(level(game))}
                {openDay !== day && <> · {shortDate(openDay)}</>}
              </h1>
              <InfoButton label={GAME_TITLES[game].name}>{HELP[game]}</InfoButton>
              {opened?.current && waiting > 0 && isDone(openResult) && (
                <button className="button daily-next" onClick={() => setOpened({ game, day: addDays(openDay, 1), level: level(game), current: true })}>
                  Next puzzle → <span className="daily-waiting">{waiting} waiting</span>
                </button>
              )}
            </header>
            {/* Keyed by level and day: each is another puzzle with its own result. The stage grows with the window (F17). */}
            <div className="daily-stage">
            {game === 'nakama' && <NakamaScreen key={screenKey} day={openDay} level={level(game)} openId={openWord} onOpenWord={setOpenWord} />}
            {game === 'chinto' && (
              <ChintoScreen
                key={screenKey}
                day={openDay}
                level={level(game)}
                relaxed={prefs.relaxed}
                onRelaxed={(r) => void setRelaxed(prefs, r).then(setPrefs)}
                openId={openWord}
                onOpenWord={setOpenWord}
              />
            )}
            {game === 'crossword' && <CrosswordScreen key={screenKey} day={openDay} level={level(game)} openId={openWord} onOpenWord={setOpenWord} />}
            {game === 'narabekae' && <NarabekaeScreen key={screenKey} day={openDay} level={level(game)} openId={openWord} onOpenWord={setOpenWord} />}
            {game === 'wado' && <WadoScreen key={screenKey} day={openDay} level={level(game)} openId={openWord} onOpenWord={setOpenWord} />}
            {game === 'hive' && <HiveScreen key={screenKey} day={openDay} level={level(game)} openId={openWord} onOpenWord={setOpenWord} />}
            </div>
          </>
        )}
      </div>
      {openWord !== null && <WordPane id={openWord} onOpenWord={setOpenWord} onClose={() => setOpenWord(null)} />}
    </div>
  );
}
