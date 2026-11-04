import { useEffect, useState } from 'react';

import { localDateString } from '@/services/srs/dates';
import { DAILY_GAMES, type DailyGame, type DailyLevel } from '@/types/daily';
import { DAILY_LEVELS } from '@/utils/daily/levels';
import { addDays } from '@/utils/daily/rotation';
import { isDone, puzzlesWaiting } from '@/utils/daily/schedule';
import { GAME_TITLES, levelLabel } from '@/utils/daily/share';

import { useDataStore } from '../study/dataStore';
import { useLoad } from '../study/useLoad';
import { WordPane } from '../study/words/WordPane';
import { ChintoScreen } from './ChintoScreen';
import { CrosswordScreen } from './CrosswordScreen';
import { HiveScreen } from './HiveScreen';
import { NakamaScreen } from './NakamaScreen';
import { dayTiles, loadOverview, monthMarks, monthRange, PLAYABLE, solvedOn, type Overview, type Tile } from './overview';
import { loadPrefs, setGameLevel, setRelaxed, type DailyPrefs } from './prefs';
import { WadoScreen } from './WadoScreen';

const BLURB: Record<DailyGame, string> = {
  nakama: '16 words, 4 hidden groups',
  wado: 'the kanji that fits all four',
  hive: 'compounds from seven kanji',
  chinto: 'the rarer your answer, the more it scores',
  crossword: 'a kana crossword',
  narabekae: 'order the chunks, find the ★',
};

const shortDate = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** Today's day key and the overview for it: preferences (Auto fixed for the day) and every result. */
async function load(): Promise<Overview> {
  const day = localDateString(new Date());
  return loadOverview(day, await loadPrefs(day));
}

function Calendar({ overview }: { overview: Overview }) {
  const marks = monthMarks(overview.results);
  const { from, days } = monthRange(overview.day);
  const first = new Date(`${from}T00:00:00`);
  // Monday first, as the review calendar.
  const lead = (first.getDay() + 6) % 7;
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  return (
    <div className="daily-calendar" aria-label={`${first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}: days played`}>
      {cells.map((n, i) => {
        if (n === null) return <span key={`b${i}`} className="blank" />;
        const key = `${from.slice(0, 8)}${String(n).padStart(2, '0')}`;
        const mark = marks.get(key);
        const level = !mark ? 0 : mark.solved >= 3 ? 3 : mark.solved >= 1 ? 2 : 1;
        return (
          <span
            key={key}
            className={`day l${level}${key === overview.day ? ' today' : ''}`}
            title={mark ? `${key}: ${mark.solved} solved, ${mark.played} played` : key}
          >
            {n}
          </span>
        );
      })}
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
      <h2 className="section-title">
        <span lang="ja">{title.ja}</span> {title.name}
      </h2>
      <p className="muted">{BLURB[tile.game]}</p>
      <p className="tile-summary" lang="ja">
        {playable ? (tile.summary || '—') : 'coming soon'}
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
        <button className="button" disabled={!playable} onClick={onPlay}>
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
  const [opened, setOpened] = useState<{ game: DailyGame; day: string } | null>(null);
  const game = opened?.game ?? null;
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
  const level = (g: DailyGame): DailyLevel => prefs.levels[g] ?? prefs.auto;

  const pickLevel = (g: DailyGame, l: DailyLevel | null) => setGameLevel(prefs, g, l).then(setPrefs);
  // The open puzzle: its day was fixed when it opened. Next opens the one after it once this one is done.
  const openDay = opened?.day ?? day;
  const openResult = game ? results.find((r) => r.game === game && r.day === openDay && r.level === level(game)) : undefined;
  const waiting = puzzlesWaiting(openDay, day);
  const screenKey = game ? `${level(game)}|${openDay}` : '';

  return (
    <div className={`words daily${openWord !== null ? ' with-pane' : ''}`}>
      <div className="words-main view daily-main">
        <header className="view-header">
          <h1>
            Daily
            {game && (
              <>
                {' '}
                · <span lang="ja">{GAME_TITLES[game].ja}</span> {GAME_TITLES[game].name} · {levelLabel(level(game))}
                {openDay !== day && <> · {shortDate(openDay)}</>}
              </>
            )}
          </h1>
          <p className="muted">
            {new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · {solved} of{' '}
            {DAILY_GAMES.length} solved · Auto level {levelLabel(prefs.auto)}
          </p>
        </header>

        {game === null ? (
          <>
            <div className="daily-tiles">
              {tiles.map((tile) => (
                <TileCard
                  key={tile.game}
                  tile={tile}
                  auto={prefs.auto}
                  chosen={prefs.levels[tile.game] ?? null}
                  onPlay={() => setOpened({ game: tile.game, day: tile.day })}
                  onLevel={(l) => void pickLevel(tile.game, l)}
                />
              ))}
            </div>
            <section className="card">
              <h2 className="section-title">This month</h2>
              <Calendar overview={overview} />
              <p className="muted">Days you played are filled in. A puzzle you skip waits for you; it never costs you a streak.</p>
            </section>
          </>
        ) : (
          <>
            <div className="daily-nav">
              <button className="link" onClick={() => setOpened(null)}>
                ← All puzzles <kbd>Esc</kbd>
              </button>
              {waiting > 0 && isDone(openResult) && (
                <button className="button" onClick={() => setOpened({ game, day: addDays(openDay, 1) })}>
                  Next puzzle → <span className="muted">{waiting} waiting</span>
                </button>
              )}
            </div>
            {/* Keyed by level and day: each is another puzzle with its own result. */}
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
            {game === 'wado' && <WadoScreen key={screenKey} day={openDay} level={level(game)} openId={openWord} onOpenWord={setOpenWord} />}
            {game === 'hive' && <HiveScreen key={screenKey} day={openDay} level={level(game)} openId={openWord} onOpenWord={setOpenWord} />}
          </>
        )}
      </div>
      {openWord !== null && <WordPane id={openWord} onOpenWord={setOpenWord} onClose={() => setOpenWord(null)} />}
    </div>
  );
}
