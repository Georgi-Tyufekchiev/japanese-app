import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { browser } from 'wxt/browser';

import { breakDownTexts, type SentenceBreakdown } from '@/services/db/breakdown';
import { getKanjiLevels } from '@/services/db/dailyWords';
import { getWordKnowledge } from '@/services/db/wordStates';
import type { DailyLevel } from '@/types/daily';
import type { FuriganaSegment, WordKnowledge } from '@/types/kanji';
import {
  checkNarabekaeFile,
  narabekaeForDay,
  NARABEKAE_CHUNKS,
  type NarabekaeLevelFile,
} from '@/utils/daily/narabekae';
import {
  narabekaeCounts,
  narabekaeFinished,
  narabekaeGoTo,
  narabekaeOutcome,
  narabekaePlace,
  narabekaeSetOrder,
  narabekaeSubmit,
  narabekaeTakeBack,
  newNarabekaePlay,
  parseNarabekaeResult,
  toNarabekaeResult,
  type NarabekaePlay,
} from '@/utils/daily/narabekaePlay';
import { itemKanji, narabekaeRuby, narabekaeWords, type NarabekaeRuby } from '@/utils/daily/narabekaeRuby';
import { narabekaeShare } from '@/utils/daily/share';

import { SentenceStudy } from '../study/SentenceStudy';
import { RubyText } from '../ui/RubyText';
import { GameWords } from './GameWords';
import { ShareButton } from './ShareButton';
import { useSavedPlay } from './useSavedPlay';

/** The level's pool from the file shipped with the reader, and the day's five sentences from it (docs/daily-games.md 3.6). */
async function loadPuzzle(day: string, level: DailyLevel) {
  const response = await fetch(browser.runtime.getURL(`/daily/narabekae/N${level}.json` as '/study.html'));
  if (!response.ok) throw new Error(`The N${level} Narabekae file could not be read.`);
  const file = (await response.json()) as NarabekaeLevelFile;
  const problems = checkNarabekaeFile(file);
  if (problems.length > 0) throw new Error(`The N${level} Narabekae file is not usable: ${problems.slice(0, 3).join(', ')}.`);
  return narabekaeForDay(file, day);
}

/** 並べ替え Narabekae: order four chunks into the blanks, find the ★ (docs/daily-games.md 3.6). */
export function NarabekaeScreen({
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
  const state = useSavedPlay<NarabekaePlay>({
    game: 'narabekae',
    day,
    level,
    parse: parseNarabekaeResult,
    create: async () => newNarabekaePlay(await loadPuzzle(day, level)),
    toResult: toNarabekaeResult,
  });
  if (state.kind === 'loading') return <p className="muted">Opening the sentences…</p>;
  if (state.kind === 'failed') return <p className="error">{state.message}</p>;
  if (state.kind === 'none') return <p className="muted">No Narabekae at this level today.</p>;
  return <Board play={state.play} update={state.update} openId={openId} onOpenWord={onOpenWord} />;
}

interface Study {
  breakdowns: SentenceBreakdown[];
  knowledge: Map<number, WordKnowledge>;
  levels: Map<string, number | null>;
}

type Drag = { from: { kind: 'chunk' | 'blank'; index: number }; x: number; y: number; over: number | null };

const DRAG_THRESHOLD = 5;

const plain = (text: string): FuriganaSegment[] => (text ? [{ text }] : []);

function Board({
  play,
  update,
  openId,
  onOpenWord,
}: {
  play: NarabekaePlay;
  update: (next: NarabekaePlay) => void;
  openId: number | null;
  onOpenWord: (id: number | null) => void;
}) {
  const { puzzle } = play;
  const items = puzzle.items;
  const finished = narabekaeFinished(play);
  // The submitted sentence being read (its reveal); null shows the one being played, or the result when all are in.
  const [viewing, setViewing] = useState<number | null>(null);
  const [study, setStudy] = useState<Study | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const latest = useRef({ play, update, viewing });
  latest.current = { play, update, viewing };

  // The breakdowns of all five sentences, once: readings while playing, the reveal and the word list need them.
  const texts = items.map((i) => i.text).join('\n');
  useEffect(() => {
    let active = true;
    void (async () => {
      const breakdowns = await breakDownTexts(items.map((i) => i.text));
      const ids = breakdowns.flatMap((b) => b.pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : [])));
      const [knowledge, levels] = await Promise.all([getWordKnowledge(ids), getKanjiLevels(itemKanji(items))]);
      if (active) setStudy({ breakdowns, knowledge, levels });
    })().catch(() => undefined);
    return () => {
      active = false;
    };
    // `texts` stands for the items: another puzzle is another screen (keyed by the view).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texts]);

  const index = viewing ?? (finished ? null : play.current);
  const item = index === null ? null : items[index];
  const placed = index === null ? [] : play.placed[index];
  const isSubmitted = index !== null && play.submitted[index];
  const outcome = item && isSubmitted ? narabekaeOutcome(item, placed) : null;

  const ruby: NarabekaeRuby | null = useMemo(
    () => (item && index !== null && study ? narabekaeRuby(item, study.breakdowns[index].pieces, puzzle.level, study.levels) : null),
    [item, index, study, puzzle.level],
  );

  const submit = () => {
    const { play: next } = narabekaeSubmit(play);
    if (next === play) return;
    update(next);
    setViewing(play.current);
  };
  const next = () => setViewing(null);
  const goTo = (i: number) => {
    if (play.submitted[i]) setViewing(i);
    else {
      setViewing(null);
      update(narabekaeGoTo(play, i));
    }
  };

  // Keys: 1–4 place a chunk, Backspace takes one back, Enter submits or moves on. A button keeps its own Enter.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest('input, select, textarea')) return;
      const { play: p, update: set, viewing: v } = latest.current;
      const done = p.submitted.every(Boolean);
      const reading = v !== null || done;
      if (event.key === 'Enter') {
        if (target?.closest('button, a')) return;
        if (v !== null) setViewing(null);
        else if (!done) {
          const { play: after } = narabekaeSubmit(p);
          if (after === p) return;
          set(after);
          setViewing(p.current);
        } else return;
        event.preventDefault();
      } else if (!reading && event.key >= '1' && event.key <= '4') {
        set(narabekaePlace(p, Number(event.key) - 1));
        event.preventDefault();
      } else if (!reading && event.key === 'Backspace') {
        set(narabekaeTakeBack(p));
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** The new order after `from` is dropped on blank `over` (null: dropped elsewhere). */
  const dropped = (from: Drag['from'], over: number | null): number[] | null => {
    const current = latest.current.play.placed[latest.current.play.current];
    if (from.kind === 'chunk') {
      if (over === null) return null;
      const rest = current.filter((c) => c !== from.index);
      rest.splice(Math.min(over, rest.length), 0, from.index);
      return rest;
    }
    const chunk = current[from.index];
    const rest = current.filter((_, i) => i !== from.index);
    if (over === null) return rest;
    rest.splice(Math.min(over, rest.length), 0, chunk);
    return rest;
  };

  /** A press on a chunk or a filled blank: a click places or takes it out, a drag moves it (pen and mouse alike). */
  const press = (from: Drag['from']) => (event: ReactPointerEvent) => {
    if (isSubmitted || event.button !== 0) return;
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;
    const blankAt = (x: number, y: number): number | null => {
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-blank]');
      return el ? Number(el.dataset.blank) : null;
    };
    const onMove = (e: PointerEvent) => {
      if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < DRAG_THRESHOLD) return;
      moved = true;
      setDrag({ from, x: e.clientX, y: e.clientY, over: blankAt(e.clientX, e.clientY) });
    };
    const onUp = (e: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setDrag(null);
      const { play: p, update: set } = latest.current;
      if (e.type === 'pointercancel') return;
      if (!moved) {
        if (from.kind === 'chunk') set(narabekaePlace(p, from.index));
        else set(narabekaeSetOrder(p, p.placed[p.current].filter((_, i) => i !== from.index)));
        return;
      }
      const order = dropped(from, blankAt(e.clientX, e.clientY));
      if (order) set(narabekaeSetOrder(p, order));
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const chunkText = (i: number): FuriganaSegment[] => ruby?.chunks[i] ?? plain(item!.chunks[i]);
  const noFocus = (event: { preventDefault: () => void }) => event.preventDefault();

  const words = useMemo(() => (study ? narabekaeWords(study.breakdowns.map((b) => b.pieces)) : []), [study]);
  const wordIds = words.map((w) => w.id);
  const marks = Object.fromEntries(words.map((w) => [w.id, `Sentence ${w.sentences.join(', ')}`]));
  const counts = narabekaeCounts(play);

  return (
    <div className="daily-game narabekae">
      <section className="card nb-card">
        <ol className="nb-pills" aria-label="The five sentences">
          {items.map((it, i) => {
            const o = play.submitted[i] ? narabekaeOutcome(it, play.placed[i]) : null;
            const cls = ['nb-pill', o ? (o.order ? 'in-order' : o.star ? 'star-only' : 'star-wrong') : '', i === index ? 'current' : ''];
            return (
              <li key={it.sentenceId}>
                <button
                  className={cls.join(' ')}
                  onMouseDown={noFocus}
                  onClick={() => goTo(i)}
                  aria-current={i === index ? 'step' : undefined}
                  aria-label={`Sentence ${i + 1}${o ? (o.order ? ', in order' : o.star ? ', ★ right' : ', ★ wrong') : ''}`}
                >
                  {i + 1}
                </button>
              </li>
            );
          })}
        </ol>

        {item && index !== null && (
          <>
            <p className="nb-sentence" lang="ja">
              <RubyText segments={ruby?.before ?? plain(item.before)} />
              {[0, 1, 2, 3].map((k) => {
                const chunk = placed[k];
                const right = isSubmitted && chunk === item.answer[k];
                const cls = ['nb-blank', k === item.star ? 'star' : '', chunk === undefined ? 'empty' : '', isSubmitted ? (right ? 'right' : 'wrong') : '', drag?.over === k ? 'over' : ''];
                return (
                  <span
                    key={k}
                    className={cls.join(' ')}
                    data-blank={k}
                    role={chunk === undefined ? undefined : 'button'}
                    onMouseDown={noFocus}
                    onPointerDown={chunk === undefined ? undefined : press({ kind: 'blank', index: k })}
                  >
                    {k === item.star && <b className="nb-star">★</b>}
                    {chunk !== undefined && <RubyText segments={chunkText(chunk)} />}
                  </span>
                );
              })}
              <RubyText segments={ruby?.after ?? plain(item.after)} />
            </p>

            {!isSubmitted && (
              <>
                <div className="nb-chunks" lang="ja">
                  {item.chunks.map((_, c) => (
                    <button
                      key={c}
                      className={`nb-chunk${placed.includes(c) ? ' used' : ''}${drag?.from.kind === 'chunk' && drag.from.index === c ? ' lifted' : ''}`}
                      onMouseDown={noFocus}
                      onPointerDown={press({ kind: 'chunk', index: c })}
                      aria-label={`Chunk ${c + 1}`}
                    >
                      <kbd>{c + 1}</kbd> <RubyText segments={chunkText(c)} />
                    </button>
                  ))}
                </div>
                <div className="daily-actions">
                  <button className="button" disabled={placed.length !== NARABEKAE_CHUNKS} onClick={submit}>
                    Submit <kbd>Enter</kbd>
                  </button>
                  <button className="button outline" disabled={placed.length === 0} onMouseDown={noFocus} onClick={() => update(narabekaeTakeBack(play))}>
                    Take back <kbd>Backspace</kbd>
                  </button>
                </div>
                <p className="muted">
                  Click or press <kbd>1</kbd>–<kbd>4</kbd> to fill the blanks in order; drag a chunk to a blank to put it there, or a placed one
                  out to take it back. The ★ blank is the one the exam scores.
                </p>
              </>
            )}

            {outcome && (
              <div className="nb-verdict" role="status">
                <p className={outcome.order ? 'right' : outcome.star ? 'half' : 'wrong'}>
                  {outcome.order ? 'In order.' : outcome.star ? 'The ★ chunk is right, the order is not.' : 'The ★ chunk is wrong.'}
                </p>
                {!outcome.order && (
                  <p className="nb-answer" lang="ja">
                    {item.before}
                    <b>{item.answer.map((c) => item.chunks[c]).join(' ')}</b>
                    {item.after}
                  </p>
                )}
                <button className="button" onClick={next} autoFocus>
                  {finished ? 'Result' : 'Next sentence →'} <kbd>Enter</kbd>
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {drag && item && drag.from.kind === 'chunk' && (
        <span className="nb-ghost" lang="ja" style={{ left: drag.x, top: drag.y }}>
          <RubyText segments={chunkText(drag.from.index)} />
        </span>
      )}
      {drag && item && drag.from.kind === 'blank' && placed[drag.from.index] !== undefined && (
        <span className="nb-ghost" lang="ja" style={{ left: drag.x, top: drag.y }}>
          <RubyText segments={chunkText(placed[drag.from.index])} />
        </span>
      )}

      {item && isSubmitted && index !== null && study && (
        <section className="card nb-study">
          <SentenceStudy
            breakdown={study.breakdowns[index]}
            knowledge={study.knowledge}
            pattern={item.patternId}
            onOpenWord={onOpenWord}
            english={item.english ? <p className="saved-line-study-english">{item.english}</p> : null}
          />
        </section>
      )}

      {finished && viewing === null && (
        <>
          <section className="card daily-result">
            <h2 className="section-title">
              ★ {counts.stars} of {items.length} · in order {counts.orders}
            </h2>
            <p className="muted">Click a number above to read any sentence again.</p>
            <ShareButton text={narabekaeShare(play)} />
          </section>
          <GameWords title="The words" wordIds={wordIds} marks={marks} openId={openId} onOpenWord={onOpenWord} />
        </>
      )}
    </div>
  );
}
