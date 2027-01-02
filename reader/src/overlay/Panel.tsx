import { memo, useCallback, useEffect, useRef, useState } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';

import { lineTime } from '@/utils/savedLines';

import type { LineContext } from '../ai/context';
import { TranslateLinesButton } from '../ai/TranslateLines';
import { useLyrics } from '../lyrics/store';
import { LineCard } from './LineCard';
import { keyName } from './keyMap';
import { NewWords } from './NewWords';
import { linesMeta, PanelHead } from './PanelHead';
import { FOLLOW_FROM_LINES, FOLLOW_PAUSE_MS, FOLLOW_STEP, followWindow, INTO_LINE_MS, togglePanel, unknownWordIds } from './panelState';
import { MineButton } from './MineButton';
import { PanelResizer } from './PanelResizer';
import { scrollWithin } from './scrollWithin';
import { usePanelWidthVar } from './panelWidth';
import { player } from './player';
import { useOverlay } from './store';
import { syncFileToLine } from './subtitleFile';
import { cardContext, translationAbout } from './translation';
import { useLineJoin, type LineJoin } from './useLineJoin';

const NO_EXTRA = { before: 0, after: 0 };

/** The height to fill: the element beside the panel (YouTube's player, so they line up; Netflix's drawer). */
function usePanelHeight(fitTo: () => Element | null, least: number): number {
  const [height, setHeight] = useState(480);
  useEffect(() => {
    const element = fitTo();
    if (!element) return;
    const fit = () => setHeight(Math.max(least, Math.round(element.getBoundingClientRect().height)));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fitTo, least]);
  return height;
}

/**
 * The transcript beside the video (docs/pc-reader.md 4.5), above YouTube's recommendations: every line with its
 * time and its words not known yet underlined, ● on the lines with exactly one (i+1, the best to learn from); a click
 * jumps there, and the line being spoken stays in view. Above it, the video's new words, most frequent first.
 */
export function Panel({ fitTo, least = 160 }: { fitTo: () => Element | null; least?: number }) {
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
  const file = useOverlay((s) => s.file);
  const height = usePanelHeight(fitTo, least);
  // The open card's line may be half a sentence: its card offers the whole one (breakdown.md 7.7).
  const join = useLineJoin(explained, lines, cues, english);
  const section = useRef<HTMLElement>(null);
  // The one width of every panel, handed to the site's own CSS (the drawer, the column) as --onigi-panel-share.
  usePanelWidthVar(section, open);
  const list = useRef<HTMLOListElement>(null);
  const scrolledAt = useRef(0);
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

  // The same function for every line, so the rows it is given don't draw again.
  const jump = useCallback((ms: number) => {
    const video = player();
    if (!video) return;
    video.seek(ms + INTO_LINE_MS);
    if (video.paused()) video.play();
    scrolledAt.current = 0;
  }, []);

  if (!open) return null;

  return (
    <section className="onigi-panel" ref={section} style={{ height }} lang="ja">
      <PanelResizer panel={section} />
      <PanelHead title="Transcript" meta={linesMeta(cues.length, known)} close="Close the transcript" onClose={togglePanel}>
        {cues.length >= FOLLOW_FROM_LINES && (
          <button
            className="panel-scope"
            title={whole ? 'Only the lines around now' : 'Every line of the video'}
            onClick={() => {
              setWhole((w) => !w);
              setExtra(NO_EXTRA);
            }}
          >
            {whole ? 'Around now' : 'Whole script'}
          </button>
        )}
      </PanelHead>

      {/* Translate lines without English: the one click that translates the whole script (breakdown.md 5 Q6). */}
      <div className="panel-translate" lang="en">
        <TranslateLinesButton lines={lines} english={english} context={translationAbout()} />
      </div>

      <NewWords of="video" lines={lines} knowledge={knowledge} onJump={(line) => jump(cues[line].startMs)} />

      <ol className={`panel-lines${file ? ' timed' : ''}`} ref={list} onWheel={() => (scrolledAt.current = Date.now())}>
        {range.start > 0 && (
          <li className="panel-window" lang="en">
            <button onClick={() => widen('before')}>↑ {range.start === 1 ? 'One earlier line' : `${range.start} earlier lines`}</button>
          </li>
        )}
        {cues.slice(range.start, range.end).map((cue, k) => {
          const i = range.start + k;
          return (
            <Row
              key={i}
              i={i}
              cue={cue}
              line={lines[i] ?? null}
              knowledge={knowledge}
              current={i === index}
              explained={i === explained}
              english={english[i] ?? null}
              englishShown={englishShown}
              timed={!!file}
              onJump={jump}
              context={i === explained ? cardContext(lines, i) : undefined}
              join={i === explained ? join : undefined}
            />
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

interface RowProps {
  i: number;
  cue: { startMs: number; text: string };
  line: SentenceBreakdown | null;
  knowledge: Readonly<Record<number, WordKnowledge>>;
  current: boolean;
  explained: boolean;
  english: string | null;
  englishShown: boolean;
  /** The subtitles are a file's: its lines can be timed. */
  timed: boolean;
  onJump: (ms: number) => void;
  /** What surrounds the line, and its whole sentence across lines (only on the explained row). */
  context?: LineContext | null;
  join?: LineJoin;
}

/** One line of the transcript. Memoised: as the video moves on, only the line left and the line reached draw again. */
export const Row = memo(function Row({ i, cue, line, knowledge, current, explained, english, englishShown, timed, onJump, context, join }: RowProps) {
  const unknown = line ? unknownWordIds(line.pieces, knowledge).length : -1;
  return (
    <li data-line={i} className={`${current ? 'current' : ''}${explained ? ' explained' : ''}`}>
      <button className="panel-line" onClick={() => onJump(cue.startMs)}>
        <span className="panel-time" lang="en">
          {lineTime(cue.startMs)}
        </span>
        <span className="panel-dot" title={unknown === 1 ? 'One new word' : undefined}>
          {unknown === 1 ? '●' : ''}
        </span>
        <span className="panel-text">
          {line ? <LineText line={line} knowledge={knowledge} /> : cue.text}
          {englishShown && english && (
            <span className="panel-english" lang="en">
              {english}
            </span>
          )}
        </span>
      </button>
      <MineButton cueIndex={i} where="panel" />
      {timed && (
        <button
          className="panel-explain panel-sync"
          lang="en"
          title="Click as the line is said, to set the timing"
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
          title={explained ? 'Close the sentence card' : `The line’s sentence card (${keyName('card')})`}
          aria-expanded={explained}
          onClick={() => useOverlay.setState({ explained: explained ? null : i })}
        >
          {explained ? '×' : 'ⓘ'}
        </button>
      )}
      {explained && line && <LineCard line={line} english={english} context={context} join={join} />}
    </li>
  );
});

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
