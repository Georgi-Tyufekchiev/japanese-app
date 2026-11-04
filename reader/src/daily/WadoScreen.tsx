import { useEffect, useMemo, useRef, useState } from 'react';

import { getDailyKanji, getWadoDay } from '@/services/db/dailyPools';
import type { DailyLevel } from '@/types/daily';
import { wadoShare } from '@/utils/daily/share';
import type { DailyKanji } from '@/utils/daily/levels';
import {
  guessedKanji,
  kanjiByReading,
  newWadoPlay,
  parseWadoResult,
  toWadoResult,
  wadoGuess,
  wadoHint,
  wadoHintLines,
  wadoNextOpen,
  wadoReveal,
  WADO_HINTS,
  wadoFinished,
  wadoPuzzleScore,
  wadoScore,
  wadoMaxScore,
  type WadoPlay,
} from '@/utils/daily/wadoPlay';
import type { WadoPuzzle } from '@/utils/daily/wado';

import { toKana } from './kanaInput';
import { GameWords } from './GameWords';
import { ShareButton } from './ShareButton';
import { useSavedPlay } from './useSavedPlay';

const NAMES = ['Easy', 'Middle', 'Hard'];

/** The four compounds around the empty square: □学, 大□ (docs/daily-games.md 3.2). */
function Cross({ puzzle, reveal }: { puzzle: WadoPuzzle; reveal: boolean }) {
  const spots = ['top', 'right', 'bottom', 'left'] as const;
  return (
    <div className="wado-cross" lang="ja">
      {puzzle.compounds.map((c, i) => (
        <span key={c.wordId} className={`wado-arm ${spots[i]}`}>
          {c.centreFirst ? (
            <>
              <i>□</i>
              {c.partner}
            </>
          ) : (
            <>
              {c.partner}
              <i>□</i>
            </>
          )}
        </span>
      ))}
      <span className={`wado-centre${reveal ? ' shown' : ''}`}>{reveal ? puzzle.centre : '？'}</span>
    </div>
  );
}

/** Wadō: three puzzles a day (docs/daily-games.md 3.2). Type the kanji, or a reading and pick the kanji. */
export function WadoScreen({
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
  const state = useSavedPlay<WadoPlay>({
    game: 'wado',
    day,
    level,
    parse: parseWadoResult,
    create: async () => newWadoPlay(await getWadoDay(day, level)),
    toResult: toWadoResult,
  });
  if (state.kind === 'loading') return <p className="muted">Setting the puzzles…</p>;
  if (state.kind === 'failed') return <p className="error">{state.message}</p>;
  if (state.kind === 'none') return <p className="muted">No Wadō puzzles at this level today.</p>;
  return <Board play={state.play} update={state.update} openId={openId} onOpenWord={onOpenWord} />;
}

function Board({
  play,
  update,
  openId,
  onOpenWord,
}: {
  play: WadoPlay;
  update: (next: WadoPlay) => void;
  openId: number | null;
  onOpenWord: (id: number | null) => void;
}) {
  const [active, setActive] = useState(() => wadoNextOpen(play) ?? 0);
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [kanji, setKanji] = useState<DailyKanji[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const finished = wadoFinished(play);
  const puzzle = play.puzzles[active];
  const progress = play.progress[active];
  const open = progress.status === 'open';

  useEffect(() => {
    // The reading picker needs the kanji table: read it once, on first need.
    if (kanji === null && text.trim() !== '' && guessedKanji(text) === null) getDailyKanji().then(setKanji, () => setKanji([]));
  }, [text, kanji]);
  useEffect(() => input.current?.focus(), [active]);

  const kana = useMemo(() => (guessedKanji(text) === null ? toKana(text) : null), [text]);
  const picks = useMemo(() => (kana && kanji ? kanjiByReading(kanji, kana).slice(0, 24) : []), [kana, kanji]);

  const guess = (value: string) => {
    const { play: next, outcome } = wadoGuess(play, active, value);
    if (outcome === 'ignored') return;
    update(next);
    setText('');
    if (outcome === 'correct') {
      setNote('Yes!');
      const after = wadoNextOpen(next, active + 1);
      if (after !== null) setActive(after);
    } else setNote(`Not ${guessedKanji(value)}.`);
  };
  const submit = () => {
    if (guessedKanji(text) !== null) guess(text);
    else if (picks.length === 1) guess(picks[0]);
  };
  const giveUp = () => {
    const next = wadoReveal(play, active);
    update(next);
    setNote(null);
    const after = wadoNextOpen(next, active + 1);
    if (after !== null) setActive(after);
  };

  const wordIds = useMemo(() => play.puzzles.flatMap((p) => p.compounds.map((c) => c.wordId)), [play.puzzles]);
  const marks = useMemo(
    () => Object.fromEntries(play.puzzles.flatMap((p) => p.compounds.map((c) => [c.wordId, `□ = ${p.centre}`]))),
    [play.puzzles],
  );

  return (
    <div className="daily-game wado">
      <div className="wado-tabs" role="tablist" aria-label="Puzzles">
        {play.puzzles.map((_, i) => (
          <button
            key={i}
            role="tab"
            aria-selected={i === active}
            className={`segment${i === active ? ' on' : ''}`}
            onClick={() => {
              setActive(i);
              setNote(null);
            }}
          >
            {NAMES[i] ?? `Puzzle ${i + 1}`} {play.progress[i].status === 'solved' ? '✓' : play.progress[i].status === 'revealed' ? '×' : '·'}
          </button>
        ))}
      </div>

      <section className="card wado-card">
        <Cross puzzle={puzzle} reveal={!open} />
        {open ? (
          <>
            <p className="muted">Which kanji goes in the square? Type it, or type its reading and pick.</p>
            <form
              className="daily-input"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <input
                ref={input}
                value={text}
                onChange={(e) => setText(e.target.value)}
                lang="ja"
                placeholder="kanji or reading (めい, mei)"
                aria-label="Your answer"
                autoComplete="off"
              />
              <button className="button" type="submit">
                Answer
              </button>
            </form>
            {kana && kana !== text.trim() && <p className="muted" lang="ja">→ {kana}</p>}
            {picks.length > 0 && (
              <div className="wado-picks" role="group" aria-label="Kanji with that reading">
                {picks.map((k) => (
                  <button key={k} className="kanji-pick" lang="ja" onClick={() => guess(k)}>
                    {k}
                  </button>
                ))}
              </div>
            )}
            {kana && kanji && picks.length === 0 && <p className="muted">No kanji read {kana}.</p>}
            {progress.guesses.length > 0 && (
              <p className="muted" lang="ja">
                Not: {progress.guesses.join(' ')}
              </p>
            )}
            {wadoHintLines(puzzle, progress.hints).map((line) => (
              <p key={line} className="hint-line">
                {line}
              </p>
            ))}
            {note && <p className="muted">{note}</p>}
            <div className="daily-actions">
              <button className="button outline" disabled={progress.hints >= WADO_HINTS} onClick={() => update(wadoHint(play, active))}>
                Hint ({WADO_HINTS - progress.hints} left, −25)
              </button>
              <button className="button outline" onClick={giveUp}>
                Show the answer
              </button>
            </div>
          </>
        ) : (
          <p>
            <strong lang="ja">{puzzle.centre}</strong>{' '}
            <span className="muted">
              {progress.status === 'solved' ? `solved · ${wadoPuzzleScore(progress)} points` : 'shown'} · {puzzle.meanings.slice(0, 3).join(', ')}
            </span>
          </p>
        )}
      </section>

      {finished && (
        <>
          <section className="card daily-result">
            <h2 className="section-title">Done</h2>
            <p>
              {wadoScore(play)} of {wadoMaxScore(play)} points
            </p>
            <ShareButton text={wadoShare(play)} />
          </section>
          <GameWords title="The words" wordIds={wordIds} marks={marks} openId={openId} onOpenWord={onOpenWord} />
        </>
      )}
    </div>
  );
}
