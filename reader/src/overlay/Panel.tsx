import { useEffect, useMemo, useRef, useState } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';

import { useAiWarm } from '../ai/useAiTranslation';
import { useLyrics } from '../lyrics/store';
import { LineCard } from './LineCard';
import { FOLLOW_FROM_LINES, FOLLOW_STEP, followWindow, newWordsOf, togglePanel, unknownWordIds } from './panelState';
import { MineButton } from './MineButton';
import { PanelResizer } from './PanelResizer';
import { usePanelWidthVar } from './panelWidth';
import { player } from './player';
import { SavePicker } from './SavePicker';
import { useOverlay } from './store';
import { syncFileToLine } from './subtitleFile';
import { setKnown, setKnownMany } from './track';

/** New words shown at once; the rest behind "Show all". */
const NEW_WORDS_SHOWN = 40;
/** After the learner scrolls the list, it stops following the video for a while. */
const FOLLOW_PAUSE_MS = 5000;
/** Seeking lands a moment into the line, so the line on screen is the one clicked. */
const INTO_LINE_MS = 30;
const NO_EXTRA = { before: 0, after: 0 };

const time = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * The height to fill: YouTube's player, so the panel lines up with the video beside it (and follows theater mode), or
 * the element `fitTo` gives (Netflix's drawer).
 */
function usePanelHeight(fitTo: (() => Element | null) | undefined): number {
  const [height, setHeight] = useState(480);
  useEffect(() => {
    const element = fitTo ? fitTo() : document.getElementById('movie_player');
    if (!element) return;
    const fit = () => setHeight(Math.max(fitTo ? 160 : 320, Math.round(element.getBoundingClientRect().height)));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fitTo]);
  return height;
}

/**
 * Brings a line into view by scrolling the list only: `scrollIntoView` would also scroll the page around it, which
 * on Netflix moves the whole player.
 */
function scrollWithin(list: HTMLElement, element: HTMLElement, block: 'center' | 'nearest'): void {
  const top = element.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
  const bottom = top + element.offsetHeight;
  let target: number | null = null;
  if (block === 'center') target = top - (list.clientHeight - element.offsetHeight) / 2;
  else if (top < list.scrollTop) target = top;
  else if (bottom > list.scrollTop + list.clientHeight) target = Math.min(top, bottom - list.clientHeight);
  if (target !== null) list.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
}

/**
 * The transcript beside the video (docs/pc-reader.md 4.5), above YouTube's recommendations: every line with its
 * time and its words not known yet underlined, ● on the lines with exactly one (i+1, the best to learn from); a click
 * jumps there, and the line being spoken stays in view. Above it, the video's new words, most frequent first.
 */
export function Panel({ fitTo }: { fitTo?: () => Element | null } = {}) {
  const lyricsShown = useLyrics((s) => s.song !== null);
  const open = useOverlay((s) => s.panelOpen && s.enabled === true && (s.status.kind === 'loaded' || s.status.kind === 'reading')) && !lyricsShown;
  const status = useOverlay((s) => s.status);
  const cues = useOverlay((s) => s.cues);
  const lines = useOverlay((s) => s.lines);
  const knowledge = useOverlay((s) => s.knowledge);
  const index = useOverlay((s) => s.index);
  const explained = useOverlay((s) => s.explained);
  const english = useOverlay((s) => s.english);
  const englishShown = useOverlay((s) => s.englishShown);
  const englishTrack = useOverlay((s) => s.englishTrack);
  const file = useOverlay((s) => s.file);
  const height = usePanelHeight(fitTo);
  const section = useRef<HTMLElement>(null);
  // The one width of every panel, handed to the site's own CSS (the drawer, the column) as --onigi-panel-share.
  usePanelWidthVar(section, open);
  const list = useRef<HTMLOListElement>(null);
  const scrolledAt = useRef(0);
  const [allWords, setAllWords] = useState(false);
  // Select: many new words at once, marked known or saved (pc-reader.md 4.5).
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [picking, setPicking] = useState(false);
  const [marked, setMarked] = useState<number[] | null>(null);

  // A video without English: load the AI now, so the first line's card doesn't wait for it (breakdown.md 5 Q6).
  useAiWarm(open && lines.length > 0 && englishTrack === false);

  const newWords = useMemo(() => newWordsOf(lines, knowledge), [lines, knowledge]);
  const known = status.kind === 'loaded' && status.words > 0 ? Math.round((status.known / status.words) * 100) : null;

  // A long track shows the lines around now (FOLLOW_FROM_LINES), unless the learner asks for the whole script. The
  // anchor is the line being spoken, or the last one spoken while nobody talks.
  const [whole, setWhole] = useState(false);
  const [anchor, setAnchor] = useState(0);
  const [extra, setExtra] = useState(NO_EXTRA);
  const follows = cues.length >= FOLLOW_FROM_LINES && !whole;
  const range = follows ? followWindow(cues.length, anchor, extra, explained) : { start: 0, end: cues.length };
  useEffect(() => {
    setAnchor(0);
    setExtra(NO_EXTRA);
  }, [cues]);
  useEffect(() => {
    if (index >= 0) setAnchor(index);
  }, [index]);
  // Earlier or later lines the learner opened close again as the video moves on, once they have left the list alone.
  useEffect(() => {
    if (explained === null && Date.now() - scrolledAt.current >= FOLLOW_PAUSE_MS) setExtra(NO_EXTRA);
  }, [anchor, explained]);

  // The line being spoken stays in view, unless the learner has just scrolled or is reading a line's card.
  useEffect(() => {
    if (!open || index < 0 || explained !== null || Date.now() - scrolledAt.current < FOLLOW_PAUSE_MS) return;
    const element = list.current?.querySelector<HTMLElement>(`[data-line="${index}"]`);
    if (list.current && element) scrollWithin(list.current, element, 'center');
  }, [index, open, explained]);
  // An opened card comes into view (B opens the spoken line's).
  useEffect(() => {
    const element = open && explained !== null ? list.current?.querySelector<HTMLElement>(`[data-line="${explained}"]`) : null;
    if (list.current && element) scrollWithin(list.current, element, 'nearest');
  }, [explained, open]);
  const widen = (side: 'before' | 'after') => {
    scrolledAt.current = Date.now();
    setExtra((e) => ({ ...e, [side]: e[side] + FOLLOW_STEP }));
  };

  // Words marked known leave the list, and the selection with them.
  const listed = new Set(newWords.map((w) => w.word.id));
  const chosen = [...selected].filter((id) => listed.has(id));

  if (!open) return null;
  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
    setPicking(false);
  };
  const markKnown = () => {
    const ids = chosen;
    setSelected(new Set());
    setPicking(false);
    void setKnownMany(ids, true).then(() => setMarked(ids));
  };
  const undoMarked = () => {
    if (marked) void setKnownMany(marked, false);
    setMarked(null);
  };
  const jump = (ms: number) => {
    const video = player();
    if (!video) return;
    video.seek(ms + INTO_LINE_MS);
    if (video.paused()) video.play();
    scrolledAt.current = 0;
  };

  return (
    <section className="onigi-panel" ref={section} style={{ height }} lang="ja">
      <PanelResizer panel={section} />
      <header className="panel-head" lang="en">
        <span className="panel-mark">鬼</span>
        <span className="panel-title">Transcript</span>
        <span className="panel-meta">
          {cues.length} lines{known !== null ? ` · ${known}% of words known` : ''}
        </span>
        {cues.length >= FOLLOW_FROM_LINES && (
          <button
            className="panel-scope"
            title={whole ? 'Show only the lines around now' : 'Show every line of the video'}
            onClick={() => {
              setWhole((w) => !w);
              setExtra(NO_EXTRA);
            }}
          >
            {whole ? 'Around now' : 'Whole script'}
          </button>
        )}
        <button className="panel-close" title="Close the transcript (G)" aria-label="Close the transcript" onClick={togglePanel}>
          ×
        </button>
      </header>

      {newWords.length > 0 && (
        <details className="panel-new" lang="en">
          <summary>
            New words in this video <span className="panel-count">{newWords.length}</span>
          </summary>
          {selecting ? (
            <div className="panel-select" lang="en">
              <span className="panel-selected">{chosen.length} selected</span>
              <button onClick={() => setSelected(new Set(listed))}>All {newWords.length}</button>
              <button onClick={() => setSelected(new Set([...listed].filter((id) => !selected.has(id))))}>Invert</button>
              <button onClick={() => setSelected(new Set())}>None</button>
              <span className="panel-select-gap" />
              <button className="panel-act known" disabled={chosen.length === 0} onClick={markKnown}>
                ✓ Known
              </button>
              <button className="panel-act save" disabled={chosen.length === 0} onClick={() => setPicking(true)}>
                Save to…
              </button>
              <button onClick={stopSelecting}>Done</button>
            </div>
          ) : (
            <p className="panel-hint">
              Most frequent first. Click a word to hear where it comes; ✓ marks it known.{' '}
              <button className="panel-link" onClick={() => setSelecting(true)}>
                Select several…
              </button>
            </p>
          )}
          {marked && (
            <p className="panel-hint panel-done" lang="en">
              {marked.length === 1 ? 'One word' : `${marked.length} words`} marked known.{' '}
              <button className="panel-link" onClick={undoMarked}>
                Undo
              </button>
            </p>
          )}
          {picking && chosen.length > 0 && <SavePicker wordIds={chosen} onClose={() => setPicking(false)} />}
          <ul className={`panel-words${selecting ? ' selecting' : ''}`} lang="ja">
            {(allWords || selecting ? newWords : newWords.slice(0, NEW_WORDS_SHOWN)).map(({ word, count, firstLine }) => (
              <li key={word.id} className={`panel-word known-${knowledge[word.id] ?? 'new'}${selected.has(word.id) ? ' selected' : ''}`}>
                <button
                  className="panel-word-text"
                  title={`${word.reading} · ${word.meaning}`}
                  aria-pressed={selecting ? selected.has(word.id) : undefined}
                  onClick={() => (selecting ? toggle(word.id) : jump(cues[firstLine].startMs))}
                >
                  {word.word}
                  {count > 1 && <span className="panel-word-count">×{count}</span>}
                </button>
                {!selecting && (
                  <button className="panel-word-known" title="I know this word" aria-label={`I know ${word.word}`} onClick={() => void setKnown(word.id, true)}>
                    ✓
                  </button>
                )}
              </li>
            ))}
          </ul>
          {newWords.length > NEW_WORDS_SHOWN && !selecting && (
            <button className="panel-more" lang="en" onClick={() => setAllWords((a) => !a)}>
              {allWords ? 'Show fewer' : `Show all ${newWords.length}`}
            </button>
          )}
        </details>
      )}

      <ol className={`panel-lines${file ? ' timed' : ''}`} ref={list} onWheel={() => (scrolledAt.current = Date.now())}>
        {range.start > 0 && (
          <li className="panel-window" lang="en">
            <button onClick={() => widen('before')}>↑ {range.start === 1 ? 'One earlier line' : `${range.start} earlier lines`}</button>
          </li>
        )}
        {cues.slice(range.start, range.end).map((cue, k) => {
          const i = range.start + k;
          const line = lines[i];
          const unknown = line ? unknownWordIds(line.pieces, knowledge).length : -1;
          return (
            <li key={i} data-line={i} className={`${i === index ? 'current' : ''}${i === explained ? ' explained' : ''}`}>
              <button className="panel-line" onClick={() => jump(cue.startMs)}>
                <span className="panel-time" lang="en">
                  {time(cue.startMs)}
                </span>
                <span className="panel-dot" title={unknown === 1 ? 'One new word: a good line to learn from' : undefined}>
                  {unknown === 1 ? '●' : ''}
                </span>
                <span className="panel-text">
                  {line ? <LineText line={line} knowledge={knowledge} /> : cue.text}
                  {englishShown && english[i] && (
                    <span className="panel-english" lang="en">
                      {english[i]}
                    </span>
                  )}
                </span>
              </button>
              <MineButton cueIndex={i} where="panel" />
              {file && (
                <button
                  className="panel-explain panel-sync"
                  lang="en"
                  title="This line starts now: play to where it is said, then click to set the file's timing from it"
                  aria-label="This line starts now"
                  onClick={() => syncFileToLine(i)}
                >
                  ⏱
                </button>
              )}
              {line && line.pieces.length > 0 && (
                <button
                  className="panel-explain"
                  lang="en"
                  title={i === explained ? 'Close the sentence card' : 'How this line is built (B for the line being spoken)'}
                  aria-expanded={i === explained}
                  onClick={() => useOverlay.setState({ explained: i === explained ? null : i })}
                >
                  {i === explained ? '×' : 'ⓘ'}
                </button>
              )}
              {i === explained && line && <LineCard line={line} english={english[i] ?? null} />}
            </li>
          );
        })}
        {range.end < cues.length && (
          <li className="panel-window" lang="en">
            <button onClick={() => widen('after')}>
              ↓ {cues.length - range.end === 1 ? 'One later line' : `${cues.length - range.end} later lines`}
            </button>
          </li>
        )}
      </ol>
      {status.kind === 'reading' && (
        <p className="panel-hint" lang="en">
          Reading the words…
        </p>
      )}
    </section>
  );
}

/** A line's text with its words not known yet underlined, as on the video. */
function LineText({ line, knowledge }: { line: SentenceBreakdown; knowledge: Readonly<Record<number, WordKnowledge>> }) {
  return (
    <>
      {line.pieces.map((piece, i) =>
        piece.kind === 'word' ? (
          <span key={i} className={`known-${knowledge[piece.match.word.id] ?? 'new'}`}>
            {piece.text}
          </span>
        ) : (
          <span key={i}>{piece.text}</span>
        ),
      )}
    </>
  );
}
