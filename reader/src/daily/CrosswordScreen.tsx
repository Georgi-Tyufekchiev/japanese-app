import { useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { browser } from 'wxt/browser';

import type { DailyLevel } from '@/types/daily';
import { checkCrosswordFile, crosswordForDay, type CrosswordEntry, type CrosswordLevelFile } from '@/utils/daily/crosswordFile';
import {
  crosswordCheck,
  crosswordClear,
  crosswordFinished,
  crosswordGiveUp,
  crosswordReveal,
  crosswordScore,
  crosswordSolved,
  crosswordType,
  entriesAt,
  entryCells,
  isBlock,
  letterCells,
  newCrosswordPlay,
  parseCrosswordResult,
  toCrosswordResult,
  type CrosswordPlay,
} from '@/utils/daily/crosswordPlay';
import { crosswordShare } from '@/utils/daily/share';
import { romajiToHiragana } from '@/utils/kana';

import { GameWords } from './GameWords';
import { ShareButton } from './ShareButton';
import { useSavedPlay } from './useSavedPlay';

/** The day's grid from the level's file, shipped with the reader (docs/daily-games.md 3.5). */
async function loadGrid(day: string, level: DailyLevel) {
  const url = browser.runtime.getURL(`/daily/crosswords/N${level}.json` as '/study.html');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The N${level} crossword file could not be read.`);
  const file = (await response.json()) as CrosswordLevelFile;
  const problems = checkCrosswordFile(file);
  if (problems.length > 0) throw new Error(`The N${level} crossword file is not usable: ${problems.join(', ')}.`);
  return crosswordForDay(file, day);
}

type Dir = 'across' | 'down';

const clueText = (e: CrosswordEntry): string =>
  e.clue.kind === 'sentence' ? e.clue.text : e.clue.kind === 'kanji' ? `${e.clue.text}  ${e.clue.gloss}` : e.clue.gloss;

/** クロスワード: katakana cells, romaji typed in becomes katakana (docs/daily-games.md 3.5). */
export function CrosswordScreen({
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
  const state = useSavedPlay<CrosswordPlay>({
    game: 'crossword',
    day,
    level,
    parse: parseCrosswordResult,
    create: async () => newCrosswordPlay(await loadGrid(day, level), level),
    toResult: toCrosswordResult,
  });
  if (state.kind === 'loading') return <p className="muted">Opening the crossword…</p>;
  if (state.kind === 'failed') return <p className="error">{state.message}</p>;
  if (state.kind === 'none') return <p className="muted">No crossword at this level today.</p>;
  return <Grid play={state.play} update={state.update} openId={openId} onOpenWord={onOpenWord} />;
}

function Grid({
  play,
  update,
  openId,
  onOpenWord,
}: {
  play: CrosswordPlay;
  update: (next: CrosswordPlay) => void;
  openId: number | null;
  onOpenWord: (id: number | null) => void;
}) {
  const { grid } = play;
  const size = grid.size;
  const over = crosswordFinished(play);
  const first = letterCells(grid)[0] ?? 0;
  const [cursor, setCursor] = useState<{ index: number; dir: Dir }>(() => ({ index: first, dir: 'across' }));
  const [pending, setPending] = useState('');
  const buffer = useRef('');
  const input = useRef<HTMLInputElement>(null);
  const numbers = useMemo(() => new Map(grid.entries.map((e) => [e.row * size + e.col, e.number])), [grid, size]);

  /** The entry the cursor is in, in its direction (else the other one). */
  const here = entriesAt(grid, cursor.index);
  const active = here.find((e) => e.direction === cursor.dir) ?? here[0] ?? null;
  const activeCells = new Set(active ? entryCells(grid, active) : []);

  const step = (index: number, dir: Dir, by: 1 | -1): number => {
    const next = dir === 'across' ? index + by : index + by * size;
    const sameRow = Math.floor(next / size) === Math.floor(index / size);
    if (next < 0 || next >= size * size || (dir === 'across' && !sameRow) || isBlock(grid, next)) return index;
    return next;
  };
  const move = (dir: Dir, by: 1 | -1) => setCursor((c) => ({ index: step(c.index, dir, by), dir: c.dir }));

  const commit = (kana: string[]) => {
    let next = play;
    let at = cursor.index;
    for (const k of kana) {
      next = crosswordType(next, at, k);
      at = step(at, cursor.dir, 1);
    }
    update(next);
    setCursor({ index: at, dir: cursor.dir });
  };

  const typed = (text: string) => {
    const out: string[] = [];
    for (const ch of text) {
      if (/[a-zA-Z]/.test(ch)) {
        buffer.current += ch.toLowerCase();
        const kana = buffer.current === 'n' ? null : romajiToHiragana(buffer.current);
        if (kana !== null) {
          out.push(...kana);
          buffer.current = '';
        } else if (buffer.current.length > 3) buffer.current = '';
      } else if (ch === '-') out.push('ー');
      else out.push(ch);
    }
    setPending(buffer.current);
    if (out.length > 0) commit(out);
  };

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    if ((event.nativeEvent as InputEvent).isComposing) return;
    const text = event.target.value;
    event.target.value = '';
    typed(text);
  };

  const goEntry = (by: 1 | -1) => {
    const list = grid.entries;
    const i = active ? list.indexOf(active) : -1;
    const next = list[(i + by + list.length) % list.length];
    if (next) setCursor({ index: next.row * size + next.col, dir: next.direction });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (key === 'Tab') goEntry(event.shiftKey ? -1 : 1);
    else if (key === 'ArrowRight') move('across', 1);
    else if (key === 'ArrowLeft') move('across', -1);
    else if (key === 'ArrowDown') move('down', 1);
    else if (key === 'ArrowUp') move('down', -1);
    else if (key === ' ') setCursor((c) => ({ ...c, dir: c.dir === 'across' ? 'down' : 'across' }));
    else if (key === 'Backspace') {
      if (buffer.current) {
        buffer.current = buffer.current.slice(0, -1);
        setPending(buffer.current);
      } else if (play.cells[cursor.index] !== '') update(crosswordClear(play, cursor.index));
      else {
        const back = step(cursor.index, cursor.dir, -1);
        update(crosswordClear(play, back));
        setCursor({ index: back, dir: cursor.dir });
      }
    } else return;
    event.preventDefault();
  };

  const clickCell = (index: number) => {
    if (isBlock(grid, index)) return;
    setCursor((c) => ({ index, dir: c.index === index ? (c.dir === 'across' ? 'down' : 'across') : c.dir }));
    input.current?.focus();
  };

  const checkWord = () => active && update(crosswordCheck(play, entryCells(grid, active)));
  const wordIds = useMemo(() => [...new Set(grid.entries.map((e) => e.wordId))], [grid]);
  const marks = useMemo(() => Object.fromEntries(grid.entries.map((e) => [e.wordId, `${e.number} ${e.direction === 'across' ? 'across' : 'down'}`])), [grid]);

  const list = (dir: Dir) => (
    <div className="cw-clues">
      <h3 className="section-title">{dir === 'across' ? 'Across' : 'Down'}</h3>
      <ol>
        {grid.entries
          .filter((e) => e.direction === dir)
          .map((e) => (
            <li key={`${dir}${e.number}`} className={e === active ? 'active' : ''}>
              <button className="link" lang="ja" onClick={() => (setCursor({ index: e.row * size + e.col, dir }), input.current?.focus())}>
                <b>{e.number}</b> {clueText(e)} <span className="muted">({[...e.answer].length})</span>
              </button>
            </li>
          ))}
      </ol>
    </div>
  );

  return (
    <div className="daily-game crossword">
      <section className="card cw-card">
        <div className="cw-main">
          {!over && active && (
            <p className="cw-active" lang="ja">
              <b>
                {active.number} {active.direction === 'across' ? 'across' : 'down'}
              </b>{' '}
              {clueText(active)}
            </p>
          )}
          <div className="cw-grid" style={{ gridTemplateColumns: `repeat(${size}, var(--cw-cell))` }} lang="ja" role="grid" aria-label="Crossword">
            {Array.from({ length: size * size }, (_, i) => {
              if (isBlock(grid, i)) return <span key={i} className="cw-cell block" />;
              const cls = ['cw-cell'];
              if (i === cursor.index && !over) cls.push('cursor');
              else if (activeCells.has(i) && !over) cls.push('in-word');
              if (play.wrong.includes(i)) cls.push('wrong');
              if (play.revealed.includes(i) || (play.gaveUp && play.cells[i] !== '')) cls.push('revealed');
              return (
                <button key={i} className={cls.join(' ')} onClick={() => clickCell(i)} aria-label={`row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}`}>
                  {numbers.has(i) && <small>{numbers.get(i)}</small>}
                  {play.cells[i]}
                </button>
              );
            })}
          </div>
          {!over && (
            <>
              <input
                ref={input}
                className="cw-input"
                autoFocus
                lang="ja"
                autoComplete="off"
                aria-label="Type the answer: romaji becomes katakana"
                placeholder={pending ? `${pending}…` : 'type here (romaji or kana)'}
                onChange={onChange}
                onCompositionEnd={(e) => {
                  const text = e.currentTarget.value;
                  e.currentTarget.value = '';
                  typed(text);
                }}
                onKeyDown={onKeyDown}
              />
              <p className="muted">
                <kbd>Tab</kbd> next clue · <kbd>Space</kbd> across/down · arrows move · <kbd>Backspace</kbd> steps back · <kbd>-</kbd> is ー
              </p>
              <div className="daily-actions">
                <button className="button outline" onClick={checkWord}>
                  Check word
                </button>
                <button className="button outline" onClick={() => update(crosswordCheck(play, letterCells(grid)))}>
                  Check grid
                </button>
                <button className="button outline" onClick={() => update(crosswordReveal(play, cursor.index))}>
                  Reveal cell (−4)
                </button>
                <button className="button outline" onClick={() => update(crosswordGiveUp(play))}>
                  Give up
                </button>
              </div>
            </>
          )}
        </div>
        <div className="cw-lists">
          {list('across')}
          {list('down')}
        </div>
      </section>

      {over && (
        <>
          <section className="card daily-result">
            <h2 className="section-title">
              {crosswordSolved(play) ? `Solved: ${crosswordScore(play)} of ${letterCells(grid).length}` : 'Shown'}
              {play.revealed.length > 0 ? ` · ${play.revealed.length} cells revealed` : ''} · {play.checks} {play.checks === 1 ? 'check' : 'checks'}
            </h2>
            <ShareButton text={crosswordShare(play)} />
          </section>
          <GameWords title="The words" wordIds={wordIds} marks={marks} openId={openId} onOpenWord={onOpenWord} />
        </>
      )}
    </div>
  );
}
