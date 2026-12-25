import { songLinesFromLrc } from './songLines';
import { normaliseForMatch } from './lyricTranslation';
import type { Piece } from './sentence';
import { videoAt, type SongOffset } from './songTiming';
import { dailyRotation } from './today';
import { mostlyEnglish, PHRASE_LINES, phraseTranslation } from './reelsPhrases';

/**
 * Sentence of the day and Lyric of the day (docs/widgets.md, last section): pure parts. The picks, the marked word in
 * a line, and the human translation of a saved song line. The database side is `services/dailyLines.ts`.
 */

/** A line cut in three, so the Today card and the widget need no index maths: the word is `marked`. */
export interface MarkedLine {
  before: string;
  marked: string;
  after: string;
}

/** A human Tatoeba sentence with a My words word in it. */
export interface DailySentence extends MarkedLine {
  wordId: number;
  /** The word's written form. */
  word: string;
  reading: string;
  /** A short gloss, one line. */
  meaning: string;
  english: string;
  /** The sentence broken down, for furigana in the app (never in the widget snapshot). */
  pieces: Piece[];
  sentenceId: number;
}

/** A saved song line with the word it was saved for. */
export interface DailyLyric extends MarkedLine {
  wordId: number;
  word: string;
  reading: string;
  meaning: string;
  /** The human translation of the line (never the machine one), or null. */
  translation: string | null;
  /** Who it is from: 'LyricsTranslate', 'Color Coded Lyrics' or 'Pasted'; null with no translation. */
  translationBy: string | null;
  songId: number;
  /** The line broken down, for furigana in the app (never in the widget snapshot). */
  pieces: Piece[];
  songTitle: string;
  artist: string;
  /** Where the line was saved in the song (the saved line's start), or null. */
  startMs: number | null;
  /** An app link to Reels on the song at the line: `/reels?songId=N&at=<startMs>` (the widget adds `kanjiapp://`). */
  link: string;
}

// ---------------------------------------------------------------------------------------------------------------------
// The picks

/**
 * Indexes into a pool of `count`, in the order to try them for `date`: the day's rotation pick first, then the ones
 * after it (wrapping), so a pick that does not fit (no sentence, no song) falls to the next. At most `max` indexes.
 */
export function rotationCandidates(date: string, count: number, max: number = count): number[] {
  if (count <= 0) return [];
  const start = dailyRotation(date, count);
  return Array.from({ length: Math.min(max, count) }, (_, k) => (start + k) % count);
}

/** The My words ids to try for the sentence of `date`, in order: the ids sorted (a stable pool), then the rotation. */
export function sentenceWordCandidates(wordIds: readonly number[], date: string, max?: number): number[] {
  const sorted = [...new Set(wordIds)].sort((a, b) => a - b);
  return rotationCandidates(date, sorted.length, max).map((i) => sorted[i]);
}

/** The minimal saved line the picks need. */
export interface LyricLineInput {
  key: string;
  wordId: number | null;
  sourceKind: string;
  createdAt: string;
  text: string;
}

/** The saved lines a lyric can come from: a song or a YouTube video, saved with a word; the mostly English ones only when there is nothing else. Oldest first, then by key. */
export function lyricPool<T extends LyricLineInput>(lines: readonly T[]): T[] {
  const all = lines
    .filter((l) => l.wordId !== null && (l.sourceKind === 'youtube' || l.sourceKind === 'song'))
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const japanese = all.filter((l) => !mostlyEnglish(l.text));
  return japanese.length > 0 ? japanese : all;
}

/** The pool's lines in the order to try them for `date`. */
export function lyricCandidates<T extends LyricLineInput>(lines: readonly T[], date: string, max?: number): T[] {
  const pool = lyricPool(lines);
  return rotationCandidates(date, pool.length, max).map((i) => pool[i]);
}

// ---------------------------------------------------------------------------------------------------------------------
// The marked word

export const unmarked = (text: string): MarkedLine => ({ before: text, marked: '', after: '' });

/**
 * The line cut around the word found in a breakdown: `highlight` indexes into `pieces`, whose `start` is a UTF-16
 * position in `text`. Null when there are none, or they do not fit the text.
 */
export function markFromPieces(text: string, pieces: readonly Pick<Piece, 'text' | 'start'>[], highlight: readonly number[]): MarkedLine | null {
  const chosen = highlight.map((i) => pieces[i]).filter((p): p is Pick<Piece, 'text' | 'start'> => !!p);
  if (chosen.length === 0) return null;
  const start = Math.min(...chosen.map((p) => p.start));
  const end = Math.max(...chosen.map((p) => p.start + p.text.length));
  if (start < 0 || end > text.length || end <= start) return null;
  return { before: text.slice(0, start), marked: text.slice(start, end), after: text.slice(end) };
}

const HAN = /[\u3400-\u4DBF\u4E00-\u9FFF]/;

/** The first of `surfaces` (longest first) found in the text, as a marked line. */
function markFirst(text: string, surfaces: readonly string[]): MarkedLine | null {
  for (const surface of [...surfaces].filter(Boolean).sort((a, b) => b.length - a.length)) {
    const at = text.indexOf(surface);
    if (at >= 0) return { before: text.slice(0, at), marked: surface, after: text.slice(at + surface.length) };
  }
  return null;
}

/**
 * A saved line cut around its word: the word's written form or reading as it stands, else its stem (a conjugated word:
 * 食べる in 食べた; only a stem with a kanji, or a reading stem of three kana or more, so a short kana stem never marks
 * a stranger). A line that shows none of them stays whole (nothing marked).
 */
export function markWord(text: string, word: { word: string; reading: string }): MarkedLine {
  const whole = markFirst(text, [word.word, word.reading]);
  if (whole) return whole;
  const stems: string[] = [];
  if (word.word.length >= 2 && HAN.test(word.word.slice(0, -1))) stems.push(word.word.slice(0, -1));
  if (word.reading.length >= 4) stems.push(word.reading.slice(0, -1));
  return markFirst(text, stems) ?? unmarked(text);
}

/** Cuts text to `max` characters (an ellipsis when cut). */
export function clipText(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : `${chars.slice(0, Math.max(1, max - 1)).join('').trimEnd()}\u2026`;
}

/** A marked line of at most about `max` characters: the word always stays; the text around it is cut (the start of `before`, the end of `after`). */
export function clipMarked(line: MarkedLine, max: number): MarkedLine {
  const before = Array.from(line.before);
  const marked = Array.from(line.marked);
  const after = Array.from(line.after);
  if (before.length + marked.length + after.length <= max) return line;
  const room = Math.max(0, max - marked.length);
  // Keep the side that is shorter whole, the other gets the rest.
  const half = Math.floor(room / 2);
  const keepBefore = Math.min(before.length, Math.max(half, room - after.length));
  const keepAfter = Math.min(after.length, room - keepBefore);
  return {
    before: keepBefore < before.length ? `\u2026${before.slice(before.length - keepBefore).join('')}` : line.before,
    marked: line.marked,
    after: keepAfter < after.length ? `${after.slice(0, keepAfter).join('')}\u2026` : line.after,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The human translation of a saved song line

/** What the pick needs of a song's lines: the stored breakdown (`lines_json`) or, failing that, the LRC. */
export interface MatchLine {
  i: number;
  tMs: number | null;
  text: string;
}

/** The song's lines as the translation is keyed by them (`SongLine.i`): the stored JSON, else made again from the LRC. */
export function songMatchLines(song: { linesJson: string | null; lrc: string | null; durationSec: number }): MatchLine[] {
  if (song.linesJson) {
    try {
      const value: unknown = JSON.parse(song.linesJson);
      if (Array.isArray(value) && value.every((l) => typeof l === 'object' && l !== null && typeof l.i === 'number' && typeof l.text === 'string')) {
        return (value as { i: number; tMs?: number | null; text: string }[]).map((l) => ({ i: l.i, tMs: typeof l.tMs === 'number' ? l.tMs : null, text: l.text }));
      }
    } catch {
      // Falls through to the LRC.
    }
  }
  if (!song.lrc) return [];
  try {
    return songLinesFromLrc(song.lrc, song.durationSec > 0 ? song.durationSec * 1000 : undefined).map((l) => ({ i: l.i, tMs: l.tMs, text: l.text }));
  } catch {
    return [];
  }
}

/** The credit shown for a stored translation's source; null for the machine's (never shown as a human translation). */
export function translationCredit(source: string): string | null {
  if (source === 'lyricstranslate') return 'LyricsTranslate';
  if (source === 'ccl') return 'Color Coded Lyrics';
  if (source === 'paste') return 'Pasted';
  return null;
}

/**
 * The human translation of a saved line: the song's line with the same text (width, case, spaces, punctuation and
 * katakana/hiragana ignored; when it is sung more than once, the one nearest `startMs`) and its English. Null for a
 * machine translation, or a line without one.
 */
export function lineTranslation(
  songLines: readonly MatchLine[],
  translation: { source: string; lines: Readonly<Record<number, string>> } | null,
  text: string,
  startMs: number | null,
): { text: string; by: string } | null {
  if (!translation) return null;
  const by = translationCredit(translation.source);
  if (!by) return null;
  // Every line of a phrase needs its English: half of it would pass for the whole.
  const best = nearestPhrase(songLines, text, startMs, (found) => found.every((l) => (translation.lines[l.i] ?? '').trim() !== ''));
  const english = best ? phraseTranslation({ i: best[0].i, until: best[best.length - 1].i }, translation.lines) : null;
  return english ? { text: english, by } : null;
}

/**
 * The lines with their times on the clock saved times are on: the video's for a song with a video (moved by the song's
 * timing), else the lyrics'. Without it a long intro makes another repeat of the line look nearer.
 */
export function onSavedClock(lines: readonly MatchLine[], song: { videoId: string | null; offsetMs: number | null; offsetMarks: SongOffset['marks'] }): MatchLine[] {
  if (!song.videoId) return [...lines];
  const offset: SongOffset = { baseMs: song.offsetMs ?? 0, marks: song.offsetMarks };
  return lines.map((l) => (l.tMs === null ? l : { ...l, tMs: videoAt(offset, l.tMs) }));
}

/** The song's lines a saved line is made of (one, or a Reels phrase of two or three); of repeats the ones nearest `startMs`. */
function nearestPhrase(songLines: readonly MatchLine[], text: string, startMs: number | null, ok: (found: readonly MatchLine[]) => boolean = () => true): MatchLine[] | null {
  const key = normaliseForMatch(text);
  if (!key) return null;
  const hits: MatchLine[][] = [];
  songLines.forEach((_, n) => {
    let joined = '';
    for (let count = 1; count <= PHRASE_LINES && n + count <= songLines.length; count++) {
      joined += normaliseForMatch(songLines[n + count - 1].text);
      if (joined !== key) continue;
      const found = songLines.slice(n, n + count);
      if (ok(found)) hits.push(found);
      break;
    }
  });
  if (hits.length === 0) return null;
  const far = ([l]: MatchLine[]) => (startMs === null || l.tMs === null ? 0 : Math.abs(l.tMs - startMs));
  return hits.reduce((a, b) => (far(b) < far(a) ? b : a));
}

/** The app link of a lyric: Reels on the song, at the line when its time is known. */
export function lyricLink(songId: number, startMs: number | null, lineIndex: number | null = null): string {
  // The line's own number first: a saved time is on the video clock and needs the song's offset, which may only be
  // worked out once the video plays (effectiveOffsetMs), so it is only the fallback.
  if (lineIndex !== null) return `/reels?songId=${songId}&line=${lineIndex}`;
  return startMs === null ? `/reels?songId=${songId}` : `/reels?songId=${songId}&at=${Math.max(0, Math.round(startMs))}`;
}

/**
 * The song line (`SongLine.i`) a saved line is, or starts with: the one with the same text; of repeats (a chorus), the one nearest the
 * saved time. null when no line has that text.
 */
export function lineIndexOf(songLines: readonly MatchLine[], text: string, startMs: number | null): number | null {
  return nearestPhrase(songLines, text, startMs)?.[0].i ?? null;
}

/**
 * The pieces of a sentence to highlight for its word: those that overlap the marked text, else the pieces matched to
 * the word itself. Empty when neither is found.
 */
export function markedPieceIndexes(pieces: readonly Piece[], line: MarkedLine, wordId: number): number[] {
  const from = line.before.length;
  const to = from + line.marked.length;
  const inside = pieces.flatMap((p, i) => (p.kind !== 'punctuation' && to > from && p.start < to && p.start + p.text.length > from ? [i] : []));
  if (inside.length > 0) return inside;
  return pieces.flatMap((p, i) => (p.kind === 'word' && p.match.word.id === wordId ? [i] : []));
}
