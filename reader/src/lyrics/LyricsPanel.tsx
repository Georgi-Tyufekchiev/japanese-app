import { memo, useEffect, useMemo, useRef, useState } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';

import { PROBLEM_TEXT } from '../ai/translate';
import { usePrepareSong, type PrepareState } from '../ai/usePrepareSong';
import { useAiWarm } from '../ai/useAiTranslation';
import { LineCard } from '../overlay/LineCard';
import { isMined, mineCue } from '../overlay/mine';
import { Popup, showsFurigana } from '../overlay/Overlay';
import { newWordsOf, unknownWordIds } from '../overlay/panelState';
import { closePopup, openPopup } from '../overlay/popup';
import { player } from '../overlay/player';
import { SavePicker } from '../overlay/SavePicker';
import { useOverlay, type FuriganaMode } from '../overlay/store';
import { cycleFurigana, setKnown } from '../overlay/track';
import { RubyText } from '../ui/RubyText';
import { useLyricsActions } from './actions';
import { Finder, lyricsDrop } from './Finder';
import { nudgeOffset, setOffset, syncToLine } from './offset';
import { romajiOf } from './romaji';
import { useLyrics } from './store';
import { lyricIndexAt, sungLength } from './timing';
import type { LyricLine } from './types';

/** New words shown at once; the rest behind "Show all". */
const NEW_WORDS_SHOWN = 40;
/** After the learner scrolls the list, it stops following the song for a while. */
const FOLLOW_PAUSE_MS = 5000;
/** Seeking lands a moment into the line, so the line on screen is the one clicked. */
const INTO_LINE_MS = 30;

const FURIGANA_LABEL: Record<FuriganaMode, string> = { unknown: 'ふりがな: new words', all: 'ふりがな: all', none: 'ふりがな: off' };

const time = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Where the song is on the lyrics' clock: the player's time less the song's timing correction. */
function lyricsTime(): number | null {
  const video = player();
  return video ? video.time() - useLyrics.getState().offsetMs : null;
}

/** Keeps the overlay's `index` at the line being sung, checking every frame and setting it only when it changes. */
function useFollowMusic(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const tick = () => {
      const ms = lyricsTime();
      if (ms !== null) {
        const index = lyricIndexAt(useLyrics.getState().lines, ms);
        if (index !== useOverlay.getState().index) useOverlay.setState({ index });
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);
}

/** How many characters of the current line have been sung (word timing only); the rest of the panel stays still. */
function useSung(line: LyricLine, active: boolean): number {
  const [sung, setSung] = useState(0);
  useEffect(() => {
    if (!active || !line.words) return;
    let frame = 0;
    const tick = () => {
      const ms = lyricsTime();
      if (ms !== null) setSung((before) => {
        const now = sungLength(line, ms);
        return now === before ? before : now;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, line]);
  return active && line.words ? sung : line.text.length;
}

type RowState = 'past' | 'current' | 'next';

interface RowProps {
  i: number;
  lyric: LyricLine;
  breakdown: SentenceBreakdown | null;
  state: RowState;
  synced: boolean;
  knowledge: Readonly<Record<number, WordKnowledge>>;
  furigana: FuriganaMode;
  popupPiece: number | null;
  explained: boolean;
  /** Saved on its own (＋ or X) on this visit. */
  mined: boolean;
  english: string | null;
  romaji: boolean;
  onSeek: (lyric: LyricLine) => void;
  onSync: (lyric: LyricLine) => void;
}

/** One lyric line: its words as buttons (furigana, known-word underline), lit as they are sung in the current line. */
const Row = memo(function Row({ i, lyric, breakdown, state, synced, knowledge, furigana, popupPiece, explained, mined, english, romaji, onSeek, onSync }: RowProps) {
  const sung = useSung(lyric, state === 'current' && synced);
  const wordTimed = state === 'current' && synced && lyric.words !== undefined;
  // One word not known yet: a good line to learn from (as in the video panel).
  const oneNew = breakdown ? unknownWordIds(breakdown.pieces, knowledge).length === 1 : false;
  return (
    <li data-line={i} className={`lyrics-row ${state}${explained ? ' explained' : ''}${lyric.part ? ' has-part' : ''}`}>
      <div
        className={`lyrics-line${synced ? ' synced' : ''}`}
        onClick={() => synced && onSeek(lyric)}
        title={synced ? 'Click to play from here' : undefined}
      >
        {synced && (
          <button className="lyrics-time" lang="en" aria-label={`Play from ${time(lyric.startMs)}`} onClick={(e) => { e.stopPropagation(); onSeek(lyric); }}>
            {time(lyric.startMs)}
          </button>
        )}
        {oneNew && (
          <span className="lyrics-dot" title="One new word: a good line to learn from" aria-label="One new word">
            ●
          </span>
        )}
        <div className="lyrics-text" lang="ja">
          {breakdown ? (
            breakdown.pieces.map((piece, p) => {
              if (piece.kind === 'punctuation') return <span key={p}>{piece.text === '\n' ? <br /> : piece.text}</span>;
              const known = piece.kind === 'word' ? (knowledge[piece.match.word.id] ?? 'new') : null;
              const lit = !wordTimed ? '' : piece.start + piece.text.length <= sung ? ' sung' : piece.start < sung ? ' singing' : ' ahead';
              return (
                <button
                  key={p}
                  className={`onigi-token token-${piece.kind}${known ? ` known-${known}` : ''}${popupPiece === p ? ' open' : ''}${lit}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    openPopup(i, p);
                  }}
                >
                  {showsFurigana(furigana, piece, known ?? undefined) ? <RubyText segments={piece.furigana} /> : piece.text}
                </button>
              );
            })
          ) : (
            <span>{lyric.text}</span>
          )}
        </div>
        {synced && state !== 'past' && (
          <button
            className="panel-explain lyrics-sync"
            lang="en"
            title="This line is being sung right now: correct the timing to match"
            onClick={(e) => {
              e.stopPropagation();
              onSync(lyric);
            }}
          >
            ⏱
          </button>
        )}
        <button
          className={`panel-explain lyrics-mine${mined ? ' done' : ''}`}
          lang="en"
          title={mined ? 'This line is saved' : 'Save this line on its own (X for the line being sung)'}
          aria-label={mined ? 'This line is saved' : 'Save this line'}
          onClick={(e) => {
            e.stopPropagation();
            void mineCue(i);
          }}
        >
          {mined ? '✓' : '＋'}
        </button>
        {breakdown && breakdown.pieces.length > 0 && (
          <button
            className="panel-explain"
            lang="en"
            title={explained ? 'Close the sentence card' : 'How this line is built'}
            aria-expanded={explained}
            onClick={(e) => {
              e.stopPropagation();
              useOverlay.setState({ explained: explained ? null : i });
            }}
          >
            {explained ? '×' : 'ⓘ'}
          </button>
        )}
      </div>
      {lyric.background && (
        <p className="lyrics-background" lang="ja">
          {lyric.background}
        </p>
      )}
      {romaji && romajiOf(lyric) && (
        <p className="lyrics-romaji" lang="en">
          {romajiOf(lyric)}
        </p>
      )}
      {english && (
        <p className="lyrics-english" lang="en">
          {english}
        </p>
      )}
      {popupPiece !== null && breakdown && <Popup line={breakdown} pieceIndex={popupPiece} />}
      {explained && breakdown && <LineCard line={breakdown} english={english} song />}
    </li>
  );
});

/** Prepare this song (pc-reader.md 6.9 Q6): the AI's English for every line that has none, made now instead of card by card. */
function PrepareButton({ state, onStart, onStop }: { state: PrepareState; onStart: () => void; onStop: () => void }) {
  if (state.status === 'hidden') return null;
  if (state.status === 'ready')
    return (
      <button className="panel-link" lang="en" title="Translate every line without English now, on this PC, so each card opens at once" onClick={onStart}>
        ✦ Prepare {state.count} lines
      </button>
    );
  if (state.status === 'running')
    return (
      <span className="panel-hint" lang="en">
        ✦ {state.progress.done + state.progress.failed} / {state.progress.total}{' '}
        <button className="panel-link" onClick={onStop}>
          stop
        </button>
      </span>
    );
  const { result } = state;
  return (
    <span className="panel-hint" lang="en">
      {result.problem
        ? `✦ ${PROBLEM_TEXT[result.problem]}`
        : `✦ ${result.done} of ${result.total} ready${result.failed > 0 ? `, ${result.failed} not translated` : ''}${result.stopped ? ' (stopped)' : ''}`}
    </span>
  );
}

/**
 * A song's lyrics (docs/pc-reader.md 4.6), whatever they came from: the line being sung is large, sung lines are dimmed
 * above it and the next ones below, and the list scrolls with the music. Each word has furigana (by the reader's
 * mode) and its known-word underline; a click on a word opens its popup, a click on a line plays from there, ⓘ opens
 * the line's sentence card. Above, the song's new words with Save to…, and how many of its words are known. A source
 * with word timing lights the words as they are sung; plain lyrics just show. `layout="full"` is the large type of the
 * full-screen view.
 */
export function LyricsPanel({ layout = 'side', onClose }: { layout?: 'side' | 'full'; onClose?: () => void }) {
  const song = useLyrics((s) => s.song);
  const lyrics = useLyrics((s) => s.lines);
  const timing = useLyrics((s) => s.timing);
  const romajiShown = useLyrics((s) => s.romajiShown);
  const offsetMs = useLyrics((s) => s.offsetMs);
  const canFind = useLyricsActions((a) => !!(a.search || a.file));
  const status = useOverlay((s) => s.status);
  const lines = useOverlay((s) => s.lines);
  const knowledge = useOverlay((s) => s.knowledge);
  const mined = useOverlay((s) => s.mined);
  const furigana = useOverlay((s) => s.furigana);
  const index = useOverlay((s) => s.index);
  const popup = useOverlay((s) => s.popup);
  const explained = useOverlay((s) => s.explained);
  const english = useOverlay((s) => s.english);
  const englishShown = useOverlay((s) => s.englishShown);
  const synced = timing !== 'None';
  const list = useRef<HTMLOListElement>(null);
  const scrolledAt = useRef(0);
  const [allWords, setAllWords] = useState(false);
  const [picking, setPicking] = useState(false);

  useFollowMusic(synced && song !== null);
  // The popup belongs to the song: a new song starts with none open.
  useEffect(() => closePopup, [song]);

  const newWords = useMemo(() => newWordsOf(lines, knowledge), [lines, knowledge]);
  const known = status.kind === 'loaded' && status.words > 0 ? Math.round((status.known / status.words) * 100) : null;
  const hasRomaji = useMemo(() => lyrics.some((l) => romajiOf(l)), [lyrics]);
  const hasEnglish = useMemo(() => english.some(Boolean), [english]);
  // A song without English: load the AI now, so the first line's card doesn't wait for it (pc-reader.md 6.9 Q6).
  useAiWarm(lines.length > 0 && !hasEnglish);
  const prepare = usePrepareSong(lines, english);

  // The line being sung stays in view, unless the learner has just scrolled or is reading a line's card.
  useEffect(() => {
    if (!synced || index < 0 || explained !== null || Date.now() - scrolledAt.current < FOLLOW_PAUSE_MS) return;
    list.current?.querySelector(`[data-line="${index}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [index, synced, explained]);

  const seek = useMemo(
    () => (lyric: LyricLine) => {
      const video = player();
      if (!video) return;
      video.seek(lyric.startMs + useLyrics.getState().offsetMs + INTO_LINE_MS);
      if (video.paused()) video.play();
      scrolledAt.current = 0;
    },
    [],
  );

  if (!song) return null;
  return (
    <section className={`onigi-panel lyrics-panel ${layout}`} lang="ja" {...lyricsDrop}>
      <header className="panel-head" lang="en">
        <span className="panel-mark">鬼</span>
        <span className="panel-title">
          {song.title}
          {song.artist ? <span className="lyrics-artist"> · {song.artist}</span> : null}
        </span>
        <span className="panel-meta">
          {lyrics.length} lines{known !== null ? ` · ${known}% of words known` : ''}
        </span>
        {onClose && (
          <button className="panel-close" title="Close the lyrics" aria-label="Close the lyrics" onClick={onClose}>
            ×
          </button>
        )}
      </header>
      <div className="lyrics-tools" lang="ja">
        <button className="panel-link" title="Furigana over new words, all words, or none (F)" onClick={cycleFurigana}>
          {FURIGANA_LABEL[furigana]}
        </button>
        {hasRomaji && (
          <button className="panel-link" aria-pressed={romajiShown} onClick={() => useLyrics.setState({ romajiShown: !romajiShown })}>
            romaji: {romajiShown ? 'on' : 'off'}
          </button>
        )}
        {hasEnglish && (
          <button className="panel-link" aria-pressed={englishShown} onClick={() => useOverlay.setState({ englishShown: !englishShown })}>
            English: {englishShown ? 'on' : 'off'}
          </button>
        )}
        <PrepareButton state={prepare.state} onStart={prepare.start} onStop={prepare.stop} />
        <span className="lyrics-legend" lang="en" title="The line under each word shows how well you know it">
          <span className="lyrics-legend-new">new</span>
          <span className="lyrics-legend-learning">learning</span>
          <span className="lyrics-legend-known">known</span>
        </span>
        {!synced && (
          <span className="panel-hint" lang="en">
            These lyrics have no times, so they don&apos;t follow the music.
          </span>
        )}
      </div>
      {synced && (
        <div className="lyrics-tools lyrics-timing" lang="en">
          <span className="panel-hint">Timing</span>
          <button className="panel-link" title="Lyrics 1 s earlier" onClick={() => nudgeOffset(-1000)}>−1 s</button>
          <button className="panel-link" title="Lyrics 0.1 s earlier" onClick={() => nudgeOffset(-100)}>−0.1</button>
          <span className="lyrics-offset" aria-label="Timing correction">{offsetMs === 0 ? '0.0 s' : `${offsetMs > 0 ? '+' : '−'}${(Math.abs(offsetMs) / 1000).toFixed(1)} s`}</span>
          <button className="panel-link" title="Lyrics 0.1 s later" onClick={() => nudgeOffset(100)}>+0.1</button>
          <button className="panel-link" title="Lyrics 1 s later" onClick={() => nudgeOffset(1000)}>+1 s</button>
          {offsetMs !== 0 && (
            <button className="panel-link" onClick={() => setOffset(0)}>
              Reset
            </button>
          )}
        </div>
      )}
      {canFind && (
        <details className="panel-new lyrics-wrong" lang="en">
          <summary>Wrong or missing lyrics?</summary>
          <Finder />
        </details>
      )}

      {newWords.length > 0 && (
        <details className="panel-new" lang="en">
          <summary>
            New words in this song <span className="panel-count">{newWords.length}</span>
          </summary>
          <p className="panel-hint">
            Most frequent first. Click a word to hear where it comes; ✓ marks it known.{' '}
            <button className="panel-link" onClick={() => setPicking((p) => !p)}>
              Save all {newWords.length} to…
            </button>
          </p>
          {picking && <SavePicker wordIds={newWords.map((w) => w.word.id)} onClose={() => setPicking(false)} />}
          <ul className="panel-words" lang="ja">
            {(allWords ? newWords : newWords.slice(0, NEW_WORDS_SHOWN)).map(({ word, count, firstLine }) => (
              <li key={word.id} className={`panel-word known-${knowledge[word.id] ?? 'new'}`}>
                <button
                  className="panel-word-text"
                  title={`${word.reading} · ${word.meaning}`}
                  onClick={() => synced && lyrics[firstLine] && seek(lyrics[firstLine])}
                >
                  {word.word}
                  {count > 1 && <span className="panel-word-count">×{count}</span>}
                </button>
                <button className="panel-word-known" title="I know this word" aria-label={`I know ${word.word}`} onClick={() => void setKnown(word.id, true)}>
                  ✓
                </button>
              </li>
            ))}
          </ul>
          {newWords.length > NEW_WORDS_SHOWN && (
            <button className="panel-more" lang="en" onClick={() => setAllWords((a) => !a)}>
              {allWords ? 'Show fewer' : `Show all ${newWords.length}`}
            </button>
          )}
        </details>
      )}

      <ol className="lyrics-lines" ref={list} onWheel={() => (scrolledAt.current = Date.now())}>
        {lyrics.map((lyric, i) => (
          <Row
            key={i}
            i={i}
            lyric={lyric}
            breakdown={lines[i] ?? null}
            state={!synced ? 'next' : i < index ? 'past' : i === index ? 'current' : 'next'}
            synced={synced}
            knowledge={knowledge}
            furigana={furigana}
            popupPiece={popup?.cue === i ? popup.piece : null}
            explained={explained === i}
            mined={isMined(mined, i)}
            english={englishShown ? (english[i] ?? null) : null}
            romaji={romajiShown}
            onSeek={seek}
            onSync={syncToLine}
          />
        ))}
      </ol>
      {status.kind === 'reading' && (
        <p className="panel-hint" lang="en">
          Reading the words…
        </p>
      )}
      {status.kind === 'error' && (
        <p className="panel-hint" lang="en">
          {status.message}
        </p>
      )}
    </section>
  );
}
