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

/** The credits some files begin with (作词 : …, 混音工程师 : …): not sung. They keep their place, so a line's number stays the same. */
const CREDIT = /^[\p{Script=Han}\p{L}]{1,10}\s*[:：]\s*\S/u;
const CREDIT_ROLE = /^(?:作[词詞曲]|[编編]曲|制作|製作|[监監][制製]|[录録錄]音|混音|母[带帶]|器[乐樂]|和[声聲]|吉他|[词詞]|曲)/;

/** Kana, Han (incl. extension A) and the katakana letters: the same test the prototype's data builder uses. */
const JAPANESE = /[\u3041-\u3096\u30A1-\u30FA\u3400-\u4DBF\u4E00-\u9FFF]/;
/** A line needs at least one letter or digit to be lyrics; "♪", "...", "-" are not. */
const HAS_TEXT = /[\p{L}\p{N}]/u;

/** Look-alikes some files have in place of the real letter (⾏ for 行, the Chinese 每 for 毎): the dictionary knows only the real one. */
const cleanLetters = (text: string): string => text.replace(/[\u2F00-\u2FDF]/g, (c) => c.normalize('NFKC')).replace(/每/g, '毎');

/** Who sings it, before the line itself ([ジ/ミ] …): not sung. */
const SINGER = /^[[［][^\]］]{1,20}[\]］]\s*(?=\S)/;

/** Does the text contain Japanese script (hiragana, katakana or kanji)? */
export function hasJapanese(text: string): boolean {
  return JAPANESE.test(text);
}

/** The key two lines share when they are the same line sung again: width, case, spaces and punctuation ignored. */
export function normaliseRepeat(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
}

/** The parsed lines that are lyrics, cleaned, each with its place among all of them. */
function keptLines(raws: readonly { text: string }[]): { at: number; text: string }[] {
  const kept: { at: number; text: string }[] = [];
  raws.forEach((raw, at) => {
    const text = cleanLetters(raw.text).replace(/\s+/g, ' ').trim().replace(SINGER, '');
    if (text && HAS_TEXT.test(text)) kept.push({ at, text });
  });
  return kept;
}

/**
 * Song lines from parsed lyrics. Lines without lyric text are dropped; synced lyrics keep their times, plain lyrics
 * (timing 'None') have `tMs: null`.
 */
export function songLinesFromParsed(parsed: ParsedLyrics): SongLine[] {
  const synced = parsed.timing !== 'None';
  const lines: SongLine[] = [];
  for (const { at, text } of keptLines(parsed.lines)) {
    const i = lines.length;
    const credit = CREDIT.test(text) && CREDIT_ROLE.test(text);
    lines.push({ i, tMs: synced ? parsed.lines[at].startMs : null, text, jp: !credit && hasJapanese(text), repeat: 1, firstIndex: i });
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
 * empty or too large; returns [] when no line has lyric text. An `[offset:…]` tag is not followed: the times in LRCLIB's
 * files that have one already fit the album recording (compared with uploads of the same songs without the tag), and
 * following it moved a whole song by a second or two.
 */
export function songLinesFromLrc(source: string, durationMs?: number): SongLine[] {
  return songLinesFromParsed(parseLrc(source, durationMs, { ignoreOffset: true }));
}

/**
 * All the lines of LRC or plain lyrics as `parseLrc` gives them (the numbering of a PC file, utils/songHints.ts), and for
 * each one `songLinesFromLrc` keeps, its place there to the line's `SongLine.i`. Throws as `songLinesFromLrc` does.
 */
export function rawSongLines(source: string): { texts: string[]; kept: Map<number, number> } {
  const { lines } = parseLrc(source, undefined, { ignoreOffset: true });
  return { texts: lines.map((l) => l.text), kept: new Map(keptLines(lines).map((k, i) => [k.at, i])) };
}
