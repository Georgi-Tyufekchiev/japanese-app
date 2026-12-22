import { isBarrable, knowledgeOf, newCount, type FeedLine, type Knowledge, type SongPiece } from './reelsFeed';
import { newEndingCount } from './songEndings';

/**
 * Layout and display rules of the lyric reels that need no React: the word bubble's place, the karaoke windows of the
 * pieces, the colours of a song without a video and the status line.
 */

// ---- the word bubble ----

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

export interface BubbleOptions {
  /** Space on the right the bubble stays out of (the rail and its margin). */
  railZone?: number;
  /** Space at the top the bubble stays out of (the status bar and the gear). */
  topInset?: number;
  bottomInset?: number;
  /** The gap between the word and the bubble. */
  gap?: number;
  /** The side margin. */
  margin?: number;
}

/** Above the tapped word (below when there is no room), inside the screen, centred on the word and never over the rail. */
export function placeBubble(anchor: Rect, bubble: Size, screen: Size, options?: BubbleOptions): { left: number; top: number; placement: 'above' | 'below' } {
  const railZone = options?.railZone ?? 72;
  const topInset = options?.topInset ?? 8;
  const bottomInset = options?.bottomInset ?? 8;
  const gap = options?.gap ?? 12;
  const margin = options?.margin ?? 10;
  const maxLeft = Math.max(margin, screen.width - railZone - bubble.width);
  const left = Math.max(margin, Math.min(maxLeft, anchor.x + anchor.width / 2 - bubble.width / 2));
  let top = anchor.y - bubble.height - gap;
  let placement: 'above' | 'below' = 'above';
  if (top < topInset) {
    top = anchor.y + anchor.height + gap;
    placement = 'below';
  }
  top = Math.max(topInset, Math.min(screen.height - bottomInset - bubble.height, top));
  return { left, top, placement };
}

// ---- the karaoke sweep ----

export const SWEEP_DIM = 0.7;

export interface PieceWindow {
  /** The part of the line, 0..1, the piece is sung in: it brightens from `start` to `end`. */
  start: number;
  end: number;
}

/** One window per piece, in proportion to its letters. Contiguous; the last ends at 1. */
export function pieceWindows(pieces: readonly { surface: string }[]): PieceWindow[] {
  const weights = pieces.map((p) => Math.max(1, Array.from(p.surface).length));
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

export type Underline = 'new' | 'saved' | 'none';

/** The underline of a piece: amber for a new word, dotted sage for a saved (learning) one, none for known words and the rest. */
export function underlineOf(piece: SongPiece, knowledge: Knowledge): Underline {
  if (!isBarrable(piece)) return 'none';
  const k = knowledgeOf(knowledge, piece.wordId as number);
  return k === 'known' ? 'none' : k === 'learning' ? 'saved' : 'new';
}

/** The distinct new word ids of a line, in order. */
export function newWordIds(line: FeedLine, knowledge: Knowledge): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const piece of line.pieces) {
    if (underlineOf(piece, knowledge) !== 'new' || seen.has(piece.wordId as number)) continue;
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
  /** Grammar past the learner's lesson in the words' endings (`utils/songEndings.ts`). */
  newEndings: number;
}

/** "N new words" and "M saved" of a line (both 0 means "All words known"), and its new endings. */
export function lineStatus(line: FeedLine, knowledge: Knowledge, lesson: number | null = null): LineStatus {
  const saved = new Set<number>();
  for (const piece of line.pieces) {
    if (underlineOf(piece, knowledge) === 'saved') saved.add(piece.wordId as number);
  }
  return { newWords: newCount(line, knowledge), savedWords: saved.size, newEndings: newEndingCount(line.pieces, lesson) };
}

export type StatusTone = 'new' | 'saved' | 'known' | 'ending';

/** What the status line says, as parts so the screen can colour them: amber, sage, or sage "All words known". */
export function statusParts(status: LineStatus): { tone: StatusTone; text: string }[] {
  const parts: { tone: StatusTone; text: string }[] = [];
  if (status.newWords > 0) parts.push({ tone: 'new', text: `${status.newWords} new ${status.newWords === 1 ? 'word' : 'words'}` });
  if (status.savedWords > 0) parts.push({ tone: 'saved', text: `${status.savedWords} saved` });
  if (parts.length === 0) parts.push({ tone: 'known', text: 'All words known' });
  if (status.newEndings > 0) parts.push({ tone: 'ending', text: `${status.newEndings} new ${status.newEndings === 1 ? 'ending' : 'endings'}` });
  return parts;
}

/** The lyric size from the screen width: about 20 characters in two rows (22 .. 32). */
export function lyricFontSize(screenWidth: number): number {
  return Math.round(Math.max(22, Math.min(32, (screenWidth - 90) / 10.5)));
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

/** The `hqdefault` picture (4:3, the 16:9 picture centred in it: 75% of its height) placed so that picture matches `coverFrame`. */
export function posterFrame(screen: Size): Rect {
  const frame = coverFrame(screen);
  const height = frame.height / 0.75;
  const width = (height * 4) / 3;
  return { x: (screen.width - width) / 2, y: (screen.height - height) / 2, width, height };
}
