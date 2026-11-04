import { useMemo, useRef, useState } from 'react';

import { getHivePuzzle } from '@/services/db/dailyPools';
import type { DailyLevel } from '@/types/daily';
import { HIVE_RANKS, type HivePuzzle } from '@/utils/daily/hive';
import {
  hiveBoard,
  hiveCounts,
  hiveDone,
  hiveFinished,
  hivePlayRank,
  hiveSubmit,
  newHivePlay,
  parseHiveResult,
  toHiveResult,
  type HivePlay,
} from '@/utils/daily/hivePlay';
import { hiveShare } from '@/utils/daily/share';

import { toKana } from './kanaInput';
import { GameWords } from './GameWords';
import { ShareButton } from './ShareButton';
import { useSavedPlay } from './useSavedPlay';

/** Seven hexagons: the centre kanji (in every word) and the six around it. */
function Honeycomb({ puzzle }: { puzzle: HivePuzzle }) {
  return (
    <div className="hive-comb" lang="ja" aria-label={`Seven kanji: ${puzzle.centre} in the middle, ${puzzle.outer.join(' ')} around it`}>
      {puzzle.outer.map((k, i) => (
        <span key={k} className={`hex outer o${i}`}>
          {k}
        </span>
      ))}
      <span className="hex centre">{puzzle.centre}</span>
    </div>
  );
}

/** 巣 Hive (docs/daily-games.md 3.3): type the reading of a word made of these kanji. */
export function HiveScreen({
  day,
  level,
  openId,
  onOpenWord,
}: {
  day: string;
  level: DailyLevel;
  openId: number | null;
  onOpenWord: (id: number | null) => void;
}) {
  const state = useSavedPlay<HivePlay>({
    game: 'hive',
    day,
    level,
    parse: parseHiveResult,
    create: async () => {
      const puzzle = await getHivePuzzle(day, level);
      return puzzle && newHivePlay(puzzle);
    },
    toResult: toHiveResult,
  });
  if (state.kind === 'loading') return <p className="muted">Building the hive…</p>;
  if (state.kind === 'failed') return <p className="error">{state.message}</p>;
  if (state.kind === 'none') return <p className="muted">No hive at this level today.</p>;
  return <Hive play={state.play} update={state.update} openId={openId} onOpenWord={onOpenWord} />;
}

function Hive({
  play,
  update,
  openId,
  onOpenWord,
}: {
  play: HivePlay;
  update: (next: HivePlay) => void;
  openId: number | null;
  onOpenWord: (id: number | null) => void;
}) {
  const [text, setText] = useState('');
  const [note, setNote] = useState<string>('');
  const input = useRef<HTMLInputElement>(null);
  const over = hiveFinished(play);
  const counts = hiveCounts(play);
  const rank = hivePlayRank(play);
  const board = hiveBoard(play);
  const kana = toKana(text);
  const bonusFound = play.puzzle.bonus.filter((w) => play.found.includes(w.wordId));

  const submit = () => {
    if (!kana) return;
    const { play: next, outcome, words } = hiveSubmit(play, kana);
    if (outcome === 'found') {
      update(next);
      const bonus = words.filter((w) => play.puzzle.bonus.some((b) => b.wordId === w.wordId));
      setNote(`${words.map((w) => w.word).join('、')}${bonus.length > 0 ? ' ✦ a bonus word' : ''}`);
      setText('');
    } else {
      setNote(outcome === 'again' ? 'Already found.' : 'Not a word from these kanji.');
    }
    input.current?.focus();
  };

  const wordIds = useMemo(() => [...play.puzzle.answers, ...play.puzzle.bonus].map((w) => w.wordId), [play.puzzle]);
  const marks = useMemo(() => {
    const found = new Set(play.found);
    return Object.fromEntries(
      [...play.puzzle.answers, ...play.puzzle.bonus].map((w) => [
        w.wordId,
        `${play.puzzle.bonus.includes(w) ? '✦ ' : ''}${found.has(w.wordId) ? 'found' : 'missed'}`,
      ]),
    );
  }, [play]);
  const nextRank = HIVE_RANKS.find((r) => r.share > counts.found / Math.max(1, counts.total));

  return (
    <div className="daily-game hive">
      <section className="card hive-card">
        <Honeycomb puzzle={play.puzzle} />
        <div className="hive-side">
          <p className="hive-rank">
            <strong lang="ja">{rank.name}</strong> <span className="muted">{rank.reading}</span>
          </p>
          <p className="muted">
            {counts.found} of {counts.total} words{counts.bonusFound > 0 ? ` · ${counts.bonusFound} ✦ bonus` : ''}
            {nextRank && !over ? ` · ${Math.max(1, Math.ceil(nextRank.share * counts.total) - counts.found)} more for ${nextRank.name}` : ''}
          </p>
          <p className="muted">
            Words written with these kanji, each using <span lang="ja">{play.puzzle.centre}</span> ({play.puzzle.centreMeanings.slice(0, 2).join(', ')}). Type the reading.
          </p>
          {!over && (
            <>
              <form
                className="daily-input"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <input
                  ref={input}
                  autoFocus
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  lang="ja"
                  placeholder="reading (にほん, nihon)"
                  aria-label="A word's reading"
                  autoComplete="off"
                />
                <button className="button" type="submit">
                  Add
                </button>
              </form>
              {kana && kana !== text.trim() && <p className="muted" lang="ja">→ {kana}</p>}
              <p className="muted hive-note" lang="ja" role="status">
                {note}
              </p>
              <button className="button outline" onClick={() => update(hiveDone(play))}>
                Done: show every word
              </button>
            </>
          )}
        </div>
      </section>

      <section className="card hive-board" aria-label="Words">
        <h2 className="section-title">Words</h2>
        <ul className="hive-slots" lang="ja">
          {board.map(({ word, found }) => (
            <li key={word.wordId} className={found ? 'found' : over ? 'missed' : 'blank'}>
              {found || over ? (
                <>
                  <span className="slot-word">{word.word}</span>
                  <span className="slot-reading">{word.reading}</span>
                </>
              ) : (
                <span className="slot-blank">{[...word.reading][0]}…</span>
              )}
            </li>
          ))}
          {bonusFound.map((word) => (
            <li key={word.wordId} className="found bonus">
              <span className="slot-word">{word.word} ✦</span>
              <span className="slot-reading">{word.reading}</span>
            </li>
          ))}
        </ul>
      </section>

      {over && (
        <>
          <section className="card daily-result">
            <h2 className="section-title">{rank.name}</h2>
            <ShareButton text={hiveShare(play)} />
          </section>
          <GameWords title="The words" wordIds={wordIds} marks={marks} openId={openId} onOpenWord={onOpenWord} />
        </>
      )}
    </div>
  );
}
