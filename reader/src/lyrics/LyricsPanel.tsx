import { memo, useEffect, useMemo, useRef, useState } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';

import { PrepareSong } from '../ai/song/PrepareSong';
import { useSongPreparation } from '../ai/song/usePrepared';
import { TranslateLinesButton } from '../ai/TranslateLines';
import { LineCard } from '../overlay/LineCard';
import { MineButton } from '../overlay/MineButton';
import { Popup, showsFurigana } from '../overlay/Overlay';
import { newWordsOf, unknownWordIds } from '../overlay/panelState';
import { closePopup, openPopup } from '../overlay/popup';
import { PanelResizer } from '../overlay/PanelResizer';
import { usePanelWidthVar } from '../overlay/panelWidth';
import { player } from '../overlay/player';
import { scrollWithin } from '../overlay/scrollWithin';
import { SavePicker } from '../overlay/SavePicker';
import { useLineJoin, type LineJoin } from '../overlay/useLineJoin';
import { useOverlay, type FuriganaMode } from '../overlay/store';
import { cycleFurigana, setKnown } from '../overlay/track';
import { RubyText } from '../ui/RubyText';
import { useLyricsActions } from './actions';
import { Finder, lyricsDrop } from './Finder';
import { nudgeOffset, setOffset, syncToLine } from './offset';
import { romajiOf } from './romaji';
import { lyricsTime, useFollowMusic } from './follow';
import { useLyrics } from './store';
import { sungLength } from './timing';
import { setLineOnVideo, useSongsUi } from './ui';
import type { LyricLine } from './types';

/** New words shown at once; the rest behind "Show all". */
const NEW_WORDS_SHOWN = 40;
/** After the learner scrolls the list, it stops following the song for a while. */
const FOLLOW_PAUSE_MS = 5000;
/** Seeking lands a moment into the line, so the line on screen is the one clicked. */
const INTO_LINE_MS = 30;

const NO_ENGLISH: readonly string[] = [];

const FURIGANA_LABEL: Record<FuriganaMode, string> = { unknown: 'ふりがな: new words', all: 'ふりがな: all', none: 'ふりがな: off' };

const time = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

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
  english: string | null;
  /** The local AI's prepared English, only for a line the source gives none. */
  prepared: string | null;
  romaji: boolean;
  onSeek: (lyric: LyricLine) => void;
  onSync: (lyric: LyricLine) => void;
  /** The open card's whole sentence across lines (only on the explained row). */
  join?: LineJoin;
}

/** One lyric line: its words as buttons (furigana, known-word underline), lit as they are sung in the current line. */
const Row = memo(function Row({ i, lyric, breakdown, state, synced, knowledge, furigana, popupPiece, explained, english, prepared, romaji, onSeek, onSync, join }: RowProps) {
  const sung = useSung(lyric, state === 'current' && synced);
  const wordTimed = state === 'current' && synced && lyric.words !== undefined;
  // One word not known yet: a good line to learn from (as in the video panel).
  const oneNew = breakdown ? unknownWordIds(breakdown.pieces, knowledge).length === 1 : false;
  return (
    <li data-line={i} className={`lyrics-row ${state}${explained ? ' explained' : ''}${lyric.part ? ' has-part' : ''}`}>
      <div
        className={`lyrics-line${synced ? ' synced' : ''}`}
        onClick={() => synced && onSeek(lyric)}
        title={synced ? 'Play from here' : undefined}
      >
        {synced && (
          <button className="lyrics-time" lang="en" aria-label={`Play from ${time(lyric.startMs)}`} onClick={(e) => { e.stopPropagation(); onSeek(lyric); }}>
            {time(lyric.startMs)}
          </button>
        )}
        {oneNew && (
          <span className="lyrics-dot" title="One new word" aria-label="One new word">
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
                    openPopup(i, p, 'panel');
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
            title="Click as it’s sung, to set the timing"
            onClick={(e) => {
              e.stopPropagation();
              onSync(lyric);
            }}
          >
            ⏱
          </button>
        )}
        <MineButton cueIndex={i} where="lyrics" />
        {breakdown && breakdown.pieces.length > 0 && (
          <button
            className="panel-explain"
            lang="en"
            title={explained ? 'Close the sentence card' : 'The line’s sentence card'}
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
      {!english && prepared && (
        <p className="lyrics-english" lang="en" title="✦ AI translation; may be wrong">
          <span className="line-card-ai-mark" aria-hidden="true">
            ✦
          </span>{' '}
          <span className="lyrics-hidden-label">AI translation: </span>
          {prepared}
        </p>
      )}
      {popupPiece !== null && breakdown && <Popup line={breakdown} pieceIndex={popupPiece} />}
      {explained && breakdown && <LineCard line={breakdown} english={english} prepared={prepared} song join={join} />}
    </li>
  );
});

/**
 * A song's lyrics (docs/pc-reader.md 4.6), whatever they came from: the line being sung is large, sung lines are dimmed
 * above it and the next ones below, and the list scrolls with the music. Each word has furigana (by the reader's
 * mode) and its known-word underline; a click on a word opens its popup, a click on a line plays from there, ⓘ opens
 * the line's sentence card. Above, the song's new words with Save to…, and how many of its words are known. A source
 * with word timing lights the words as they are sung; plain lyrics just show. `layout="full"` is the large type of the
 * full-screen view.
 */
export function LyricsPanel({ layout = 'side', onClose, videoLine = false }: { layout?: 'side' | 'full'; onClose?: () => void; videoLine?: boolean }) {
  const song = useLyrics((s) => s.song);
  const lyrics = useLyrics((s) => s.lines);
  const timing = useLyrics((s) => s.timing);
  const romajiShown = useLyrics((s) => s.romajiShown);
  const offsetMs = useLyrics((s) => s.offsetMs);
  const canFind = useLyricsActions((a) => !!(a.search || a.file));
  const status = useOverlay((s) => s.status);
  const lines = useOverlay((s) => s.lines);
  const knowledge = useOverlay((s) => s.knowledge);
  const furigana = useOverlay((s) => s.furigana);
  const index = useOverlay((s) => s.index);
  const popup = useOverlay((s) => s.popup);
  const explained = useOverlay((s) => s.explained);
  const english = useOverlay((s) => s.english);
  const englishShown = useOverlay((s) => s.englishShown);
  const lineOnVideo = useSongsUi((s) => s.lineOnVideo);
  const synced = timing !== 'None';
  const list = useRef<HTMLOListElement>(null);
  const scrolledAt = useRef(0);
  const [allWords, setAllWords] = useState(false);
  const [picking, setPicking] = useState(false);

  useFollowMusic(synced && song !== null);
  // The open card's line may be half a sentence: its card offers the whole one, and lines added by hand (breakdown.md 7.7).
  const join = useLineJoin(explained, lines, lyrics, englishShown ? english : NO_ENGLISH, true);
  // The one width of every panel (the drag handle on the left edge; the site's CSS reads --onigi-panel-share).
  const section = useRef<HTMLElement>(null);
  usePanelWidthVar(section, song !== null);
  // The popup belongs to the song: a new song starts with none open.
  useEffect(() => closePopup, [song]);

  const newWords = useMemo(() => newWordsOf(lines, knowledge), [lines, knowledge]);
  const known = status.kind === 'loaded' && status.words > 0 ? Math.round((status.known / status.words) * 100) : null;
  const hasRomaji = useMemo(() => lyrics.some((l) => romajiOf(l)), [lyrics]);
  const preparation = useSongPreparation(song, lyrics, english, lines, status.kind);
  const hasEnglish = useMemo(() => english.some(Boolean), [english]) || preparation.prepared.size > 0;
  // "Translate lines" offers only what Prepare song hasn't covered, and leaves once the song is ready.
  const englishOrPrepared = useMemo(
    () => (preparation.prepared.size > 0 ? english.map((e, i) => e || (preparation.prepared.get(i) ?? null)) : english),
    [english, preparation.prepared],
  );

  // The line being sung stays in view, unless the learner has just scrolled or is reading a line's card.
  useEffect(() => {
    if (!synced || index < 0 || explained !== null || Date.now() - scrolledAt.current < FOLLOW_PAUSE_MS) return;
    const element = list.current?.querySelector<HTMLElement>(`[data-line="${index}"]`);
    if (list.current && element) scrollWithin(list.current, element, 'center');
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
    <section className={`onigi-panel lyrics-panel ${layout}`} ref={section} lang="ja" {...lyricsDrop}>
      <PanelResizer panel={section} />
      <header className="panel-head" lang="en">
        <span className="panel-mark">鬼</span>
        <span className="panel-title">
          {song.title}
          {song.artist ? <span className="lyrics-artist"> · {song.artist}</span> : null}
        </span>
        <span className="panel-meta">
          {lyrics.length} {lyrics.length === 1 ? 'line' : 'lines'}{known !== null ? ` · ${known}% of words known` : ''}
        </span>
        {onClose && (
          <button className="panel-close" title="Close the lyrics" aria-label="Close the lyrics" onClick={onClose}>
            ×
          </button>
        )}
      </header>
      <div className="lyrics-tools" lang="ja">
        <button className="button small quiet" title="Furigana: new words, all, none (F)" onClick={cycleFurigana}>
          {FURIGANA_LABEL[furigana]}
        </button>
        {hasRomaji && (
          <button className={`button small outline${romajiShown ? ' on' : ''}`} aria-pressed={romajiShown} onClick={() => useLyrics.setState({ romajiShown: !romajiShown })}>
            romaji: {romajiShown ? 'on' : 'off'}
          </button>
        )}
        {hasEnglish && (
          <button className={`button small outline${englishShown ? ' on' : ''}`} aria-pressed={englishShown} onClick={() => useOverlay.setState({ englishShown: !englishShown })}>
            English: {englishShown ? 'on' : 'off'}
          </button>
        )}
        {videoLine && synced && (
          <button
            className={`button small outline${lineOnVideo ? ' on' : ''}`}
            lang="en"
            aria-pressed={lineOnVideo}
            title="The sung line over the video"
            onClick={() => setLineOnVideo(!lineOnVideo)}
          >
            On the video: {lineOnVideo ? 'on' : 'off'}
          </button>
        )}
        {preparation.status?.state !== 'ready' && <TranslateLinesButton lines={lines} english={englishOrPrepared} />}
        <span className="lyrics-legend" lang="en" title="Underline: how well you know the word">
          <span className="lyrics-legend-new">new</span>
          <span className="lyrics-legend-learning">learning</span>
          <span className="lyrics-legend-known">known</span>
        </span>
        {!synced && (
          <span className="panel-hint" lang="en">
            No times, so the lyrics don&apos;t follow the music
          </span>
        )}
      </div>
      {synced && (
        <div className="lyrics-tools lyrics-timing" lang="en">
          <span className="panel-hint">Timing</span>
          <button className="button small quiet" title="Lyrics 1 s earlier" onClick={() => nudgeOffset(-1000)}>−1 s</button>
          <button className="button small quiet" title="Lyrics 0.1 s earlier" onClick={() => nudgeOffset(-100)}>−0.1</button>
          <span className="lyrics-offset" aria-label="Timing correction">{offsetMs === 0 ? '0.0 s' : `${offsetMs > 0 ? '+' : '−'}${(Math.abs(offsetMs) / 1000).toFixed(1)} s`}</span>
          <button className="button small quiet" title="Lyrics 0.1 s later" onClick={() => nudgeOffset(100)}>+0.1</button>
          <button className="button small quiet" title="Lyrics 1 s later" onClick={() => nudgeOffset(1000)}>+1 s</button>
          {offsetMs !== 0 && (
            <button className="button small quiet" onClick={() => setOffset(0)}>
              Reset
            </button>
          )}
        </div>
      )}
      <PrepareSong preparation={preparation} from={song.source} title={song.title} />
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
            Most frequent first.{' '}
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
            popupPiece={popup?.cue === i && popup.place === 'panel' ? popup.piece : null}
            explained={explained === i}
            english={englishShown ? (english[i] ?? null) : null}
            prepared={englishShown && !english[i]?.trim() && !lyric.translation?.trim() ? (preparation.prepared.get(i) ?? null) : null}
            romaji={romajiShown}
            onSeek={seek}
            onSync={syncToLine}
            join={explained === i ? join : undefined}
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
