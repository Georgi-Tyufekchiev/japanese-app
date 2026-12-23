import { isBarrable, knowledgeOf, newCount, type FeedLine, type FuriganaPart, type Knowledge, type SongPiece } from './reelsFeed';

/**
 * Layout and display rules of the lyric reels that need no React: the karaoke windows of the pieces, how a line
 * breaks into rows, the pictures behind a card, the colours of a song without a video and the status line.
 */

// ---- sizes ----

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Size {
  width: number;
  height: number;
}

// ---- the karaoke sweep ----

export const SWEEP_DIM = 0.7;

export interface PieceWindow {
  /** The part of the line, 0..1, the piece is sung in: it brightens from `start` to `end`. */
  start: number;
  end: number;
}

/**
 * One window per piece, in proportion to its kana. Contiguous; the last ends at 1. In a phrase of several lines (`parts`)
 * each line has its own share of the time, so the second one starts to brighten when it is sung.
 */
export function pieceWindows(pieces: readonly { surface: string; furigana?: readonly FuriganaPart[] }[], parts?: FeedLine['parts']): PieceWindow[] {
  const total = parts?.reduce((ms, p) => ms + (p.ms ?? 0), 0) ?? 0;
  if (parts && total > 0 && parts.every((p) => p.ms !== null)) {
    let piece = 0;
    let ms = 0;
    return parts.flatMap((part) => {
      const from = ms / total;
      const share = (part.ms ?? 0) / total;
      ms += part.ms ?? 0;
      piece += part.pieces;
      return letterWindows(pieces.slice(piece - part.pieces, piece)).map((w) => ({ start: from + w.start * share, end: from + w.end * share }));
    });
  }
  return letterWindows(pieces);
}

/** How long a piece is sung, in kana: a kanji counts as its reading (心 is three, not one). */
export function sungLength(piece: { surface: string; furigana?: readonly FuriganaPart[] }): number {
  const text = piece.furigana?.length ? piece.furigana.map((part) => part.reading ?? part.text).join('') : piece.surface;
  return Array.from(text).length;
}

function letterWindows(pieces: readonly { surface: string; furigana?: readonly FuriganaPart[] }[]): PieceWindow[] {
  const weights = pieces.map((p) => Math.max(1, sungLength(p)));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let done = 0;
  return weights.map((w) => {
    const start = done / total;
    done += w;
    return { start, end: done / total };
  });
}

/** A piece's brightness (0.7 .. 1) when the sweep stands at `fraction`. */
export function pieceBrightness(window: PieceWindow, fraction: number): number {
  if (fraction >= window.end) return 1;
  if (fraction <= window.start) return SWEEP_DIM;
  return SWEEP_DIM + (1 - SWEEP_DIM) * ((fraction - window.start) / (window.end - window.start));
}

// ---- the line ----

/** Pieces that stay together on one row, and whether a space follows them. */
export interface LineCluster {
  /** Indexes into the line's pieces. */
  pieces: number[];
  space: boolean;
}

const OPENING = /^[([{「『（【〈《“‘]+$/;
const LATIN_END = /[\p{Script=Latin}\p{N}'’]$/u;
const LATIN_START = /^[\p{Script=Latin}\p{N}'’]/u;

/** A particle goes with its word up to this many letters together, so that the two still fit a row of large letters. */
const MAX_WITH_PARTICLE = 8;

/**
 * How a line breaks into rows: a space is only a gap after what stands before it (so no row starts with one), a mark
 * stays with its word ("now,", "（受け止める"), "can" "'" "t" are one word again,
 * and a particle stays with the word before it (風を, not a row that starts with を).
 */
export function lineClusters(pieces: readonly SongPiece[]): LineCluster[] {
  const clusters: LineCluster[] = [];
  let open: LineCluster | null = null;
  let last = '';
  pieces.forEach((piece, n) => {
    if (piece.surface.trim() === '') {
      if (open) open.space = true;
      open = null;
      return;
    }
    const mark = piece.kind === 'punct' && !OPENING.test(piece.surface);
    const letters = (open?.pieces ?? []).reduce((sum, i) => sum + Array.from(pieces[i].surface).length, 0) + Array.from(piece.surface).length;
    const particle = piece.kind === 'grammar' && letters <= MAX_WITH_PARTICLE;
    const joined = open !== null && (mark || particle || OPENING.test(last) || (LATIN_END.test(last) && LATIN_START.test(piece.surface)));
    if (open && joined) open.pieces.push(n);
    else {
      open = { pieces: [n], space: false };
      clusters.push(open);
    }
    last = piece.surface;
  });
  return clusters;
}

export type Underline = 'new' | 'saved' | 'none';

/** The underline of a piece: amber for a new word, dotted sage for a saved (learning) one, none for known words and the rest. */
export function underlineOf(piece: SongPiece, knowledge: Knowledge): Underline {
  if (!isBarrable(piece)) return 'none';
  const k = knowledgeOf(knowledge, piece.wordId as number);
  return k === 'known' ? 'none' : k === 'learning' ? 'saved' : 'new';
}

/** A piece the line leaves open, as the word the learner chose for it; else the piece as it is. */
export function asChosen(piece: SongPiece, wordId: number | undefined): SongPiece {
  const option = piece.options?.find((o) => o.wordId === wordId);
  return option ? { ...piece, wordId: option.wordId, reading: option.reading, gloss: option.gloss, furigana: option.furigana } : piece;
}

/** The distinct new word ids of a line, in order. */
export function newWordIds(line: FeedLine, knowledge: Knowledge): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const piece of line.pieces) {
    // which word it is is the learner's to say (WordPanel): never saved by guess
    if (piece.options || underlineOf(piece, knowledge) !== 'new' || seen.has(piece.wordId as number)) continue;
    seen.add(piece.wordId as number);
    out.push(piece.wordId as number);
  }
  return out;
}

/** The first part of a gloss: up to the first ; , or ( . */
export function glossLabel(gloss: string | null | undefined): string {
  return String(gloss ?? '')
    .split(/[;,(]/)[0]
    .trim();
}

export interface LineStatus {
  newWords: number;
  savedWords: number;
}

/** "N new words" and "M saved" of a line (both 0 means "All words known"). */
export function lineStatus(line: FeedLine, knowledge: Knowledge): LineStatus {
  const saved = new Set<number>();
  for (const piece of line.pieces) {
    if (underlineOf(piece, knowledge) === 'saved') saved.add(piece.wordId as number);
  }
  return { newWords: newCount(line, knowledge), savedWords: saved.size };
}

export type StatusTone = 'new' | 'saved' | 'known';

/** What the status line says, as parts so the screen can colour them: amber, sage, or sage "All words known". */
export function statusParts(status: LineStatus): { tone: StatusTone; text: string }[] {
  const parts: { tone: StatusTone; text: string }[] = [];
  if (status.newWords > 0) parts.push({ tone: 'new', text: `${status.newWords} new ${status.newWords === 1 ? 'word' : 'words'}` });
  if (status.savedWords > 0) parts.push({ tone: 'saved', text: `${status.savedWords} saved` });
  if (parts.length === 0) parts.push({ tone: 'known', text: 'All words known' });
  return parts;
}

/** The lyric size from the screen width: about 20 characters in two rows (22 .. 32). */
export function lyricFontSize(screenWidth: number): number {
  return Math.round(Math.max(22, Math.min(32, (screenWidth - 90) / 10.5)));
}

/** The lyric size for one line: a short line is sung large, a long one steps down so it keeps to a few rows. */
export function lineFontSize(screenWidth: number, chars: number): number {
  const base = lyricFontSize(screenWidth);
  if (chars <= 10) return base + 4;
  return chars > 24 ? Math.max(22, base - 4) : base;
}

/** "Artist - Title" titles lose the artist (the caption names the artist before the title). */
export function songTitleOnly(artist: string, title: string): string {
  const prefix = `${artist} - `;
  return artist && title.startsWith(prefix) ? title.slice(prefix.length) : title;
}

// ---- the colours of a song without a video ----

/** The prototype's string hash (djb2 xor). */
export function hashOf(text: string): number {
  let x = 5381;
  for (let i = 0; i < text.length; i++) x = (((x << 5) + x) ^ text.charCodeAt(i)) >>> 0;
  return x;
}

const HUE_PAIRS: readonly (readonly [number, number])[] = [
  [330, 270],
  [205, 160],
  [18, 340],
  [262, 205],
  [145, 190],
  [45, 8],
  [300, 215],
  [175, 130],
];

/** Hue, saturation (0..100) and lightness (0..100) to a #rrggbb colour. */
export function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100;
  const light = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

/** The three colours of the gradient behind a song (a hue pair chosen by the title's hash), light to deep. */
export function titleGradient(title: string): [string, string, string] {
  const [a, b] = HUE_PAIRS[hashOf(title) % HUE_PAIRS.length];
  const mid = Math.round((a + b) / 2);
  return [hslToHex(a, 72, 56), hslToHex(mid, 68, 52), hslToHex(b, 66, 48)];
}

/** The video thumbnail (the `hqdefault` one has black bars above and below its 16:9 picture). */
export function posterUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

/** The video fills the screen like `object-fit: cover` on a 16:9 picture, a little larger to crop YouTube's own bars. */
export const VIDEO_OVERSCAN = 1.18;

/** The player's size and place on a screen: height = the screen's times the overscan, 16:9, centred, the rest clipped. */
export function coverFrame(screen: Size): Rect {
  const height = screen.height * VIDEO_OVERSCAN;
  const width = (height * 16) / 9;
  return { x: (screen.width - width) / 2, y: (screen.height - height) / 2, width, height };
}

/** Where the video's middle stands on a line card and on a question, as a share of the screen's height. */
const BAND_AT = { line: 0.33, question: 0.47 };

/**
 * Where a video shows: the whole 16:9 picture across the screen, never under the top row (`top`). Filling the screen's height
 * instead left a fifth of the picture and blew its first, small version up eight times.
 */
export function videoBand(screen: Size, top: number, on: keyof typeof BAND_AT): Rect {
  const height = Math.round((screen.width * 9) / 16);
  return { x: 0, y: Math.max(top, Math.round(screen.height * BAND_AT[on] - height / 2)), width: screen.width, height };
}

/** The `hqdefault` picture (4:3, the 16:9 picture centred in it: 75% of its height) placed so that picture matches `coverFrame`. */
export function posterFrame(screen: Size): Rect {
  const frame = coverFrame(screen);
  const height = frame.height / 0.75;
  const width = (height * 4) / 3;
  return { x: (screen.width - width) / 2, y: (screen.height - height) / 2, width, height };
}

/** The large thumbnail (1280 x 720, no bars). Not every video has one, so it is drawn over the small one. */
export function posterLargeUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;
}

/** Where the two thumbnails go so their middle square (the album cover of an audio upload) fills a square of `side`. */
export function coverSquare(side: number): { small: Rect; large: Rect } {
  const width = (side * 16) / 9;
  const height = side / 0.75;
  const x = (side - width) / 2;
  return { small: { x, y: (side - height) / 2, width, height }, large: { x, y: 0, width, height: side } };
}
