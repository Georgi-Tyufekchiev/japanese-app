import { parseLrc } from './lrc';
import type { ParsedLyrics } from './lyricTypes';

/**
 * One line of a song as Songs and Reels use it (docs/songs.md 11.3).
 * `i` is the line's place among the kept lines; `tMs` is null for plain, unsynced lyrics; `jp` is true when the line
 * has Japanese script; identical lines (see `normaliseRepeat`) form a group: `repeat` is its size and `firstIndex` the
 * `i` of its first line.
 */
export interface SongLine {
  i: number;
  tMs: number | null;
  text: string;
  jp: boolean;
  repeat: number;
  firstIndex: number;
}

/** Kana, Han (incl. extension A) and the katakana letters: the same test the prototype's data builder uses. */
const JAPANESE = /[\u3041-\u3096\u30A1-\u30FA\u3400-\u4DBF\u4E00-\u9FFF]/;
/** A line needs at least one letter or digit to be lyrics; "♪", "...", "-" are not. */
const HAS_TEXT = /[\p{L}\p{N}]/u;

/** Does the text contain Japanese script (hiragana, katakana or kanji)? */
export function hasJapanese(text: string): boolean {
  return JAPANESE.test(text);
}

/** The key two lines share when they are the same line sung again: width, case, spaces and punctuation ignored. */
export function normaliseRepeat(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
}

/**
 * Song lines from parsed lyrics. Lines without lyric text are dropped; synced lyrics keep their times, plain lyrics
 * (timing 'None') have `tMs: null`.
 */
export function songLinesFromParsed(parsed: ParsedLyrics): SongLine[] {
  const synced = parsed.timing !== 'None';
  const lines: SongLine[] = [];
  for (const raw of parsed.lines) {
    const text = raw.text.replace(/\s+/g, ' ').trim();
    if (!text || !HAS_TEXT.test(text)) continue;
    const i = lines.length;
    lines.push({ i, tMs: synced ? raw.startMs : null, text, jp: hasJapanese(text), repeat: 1, firstIndex: i });
  }
  const groups = new Map<string, number[]>();
  lines.forEach((line, n) => {
    const key = normaliseRepeat(line.text) || `#${n}`;
    const members = groups.get(key);
    if (members) members.push(n);
    else groups.set(key, [n]);
  });
  for (const members of groups.values()) {
    for (const n of members) {
      lines[n].repeat = members.length;
      lines[n].firstIndex = members[0];
    }
  }
  return lines;
}

/**
 * Song lines from LRC (synced) or plain lyrics text, as LRCLIB serves them. Throws `LyricsError` when the text is
 * empty or too large; returns [] when no line has lyric text.
 */
export function songLinesFromLrc(source: string, durationMs?: number): SongLine[] {
  return songLinesFromParsed(parseLrc(source, durationMs));
}
