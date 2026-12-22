import {
  LyricsError,
  MAX_CUES,
  MAX_FILE_CHARS,
  MAX_LINE_CHARS,
  normalizeLine,
  type LyricLine,
  type LyricWord,
  type ParsedLyrics,
} from './lyricTypes';

/** `[mm:ss.xx]` (hundredths, thousandths or none) and the enhanced `<mm:ss.xx>` before a word. */
const TIME = String.raw`(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?`;
const LINE_TAGS = new RegExp(String.raw`^(?:\[${TIME}\])+`);
const ONE_TAG = new RegExp(String.raw`\[${TIME}\]`, 'g');
const WORD_TAG = new RegExp(String.raw`<${TIME}>`, 'g');
const META = /^\[([a-z]+):([^\]]*)\]$/i;

/** A line that ends the previous one without lyrics of its own is an instrumental gap; a last line lasts this long. */
const LAST_LINE_MS = 5000;

function timeOf(minutes: string, seconds: string, fraction: string | undefined): number {
  // ".5" is half a second, ".05" five hundredths, ".050" fifty thousandths: the digits are a decimal fraction.
  const ms = fraction ? Math.round(Number(`0.${fraction}`) * 1000) : 0;
  return (Number(minutes) * 60 + Number(seconds)) * 1000 + ms;
}

/**
 * The words of an enhanced line (`<00:12.00>star<00:12.50>ting`), or null when it has no word tags. Text before
 * the first tag is a word sung from the line's own time (`lineStartMs`).
 */
function enhancedWords(
  body: string,
  lineStartMs: number,
  endMs: (lastStart: number) => number,
): { text: string; words: LyricWord[] } | null {
  const tags = [...body.matchAll(WORD_TAG)];
  if (tags.length === 0) return null;
  const words: LyricWord[] = [];
  const lead = body.slice(0, tags[0].index);
  if (lead.trim()) words.push({ startMs: lineStartMs, endMs: timeOf(tags[0][1], tags[0][2], tags[0][3]), text: lead });
  tags.forEach((tag, i) => {
    const from = tag.index + tag[0].length;
    const to = tags[i + 1]?.index ?? body.length;
    const text = body.slice(from, to);
    const startMs = timeOf(tag[1], tag[2], tag[3]);
    if (!text) return;
    const next = tags[i + 1];
    words.push({ startMs, endMs: next ? timeOf(next[1], next[2], next[3]) : endMs(startMs), text });
  });
  if (words.length === 0) return null;
  words[0].text = words[0].text.trimStart();
  words[words.length - 1].text = words[words.length - 1].text.trimEnd();
  return { text: words.map((w) => w.text).join(''), words: words.filter((w) => w.text) };
}

/** The shift an `[offset:ms]` tag asks for (0: no tag). */
export function lrcOffsetMs(source: string): number {
  return Number(/^\s*\[offset:\s*([+-]?\d+)\s*\]/im.exec(source)?.[1] ?? 0);
}

/**
 * An LRC file, as LRCLIB serves them (docs/pc-reader.md 4.6): `[mm:ss.xx]text`, several tags on one line for a
 * repeated line, `[offset:ms]` (positive makes the lyrics come sooner), `<mm:ss.xx>` word tags of the enhanced format
 * (their words become `words`), and lines without text as the end of the previous line. Plain lyrics with no times at
 * all come back with timing 'None': text that doesn't follow the music. `durationMs`, when known, ends the last line.
 * `ignoreOffset`: the tag is left out (`songLinesFromLrc` says why).
 */
export function parseLrc(source: string, durationMs?: number, { ignoreOffset = false }: { ignoreOffset?: boolean } = {}): ParsedLyrics {
  if (source.length > MAX_FILE_CHARS) throw new LyricsError('These lyrics are too large.');
  const rows = normalizeLine(source.replace(/^﻿/, '')).split('\n');
  let offset = 0;
  const entries: { startMs: number; body: string }[] = [];
  const plain: string[] = [];
  for (const raw of rows) {
    const row = raw.trim();
    if (!row) continue;
    const tags = LINE_TAGS.exec(row);
    if (!tags) {
      const meta = META.exec(row);
      if (meta) {
        if (!ignoreOffset && meta[1].toLowerCase() === 'offset' && /^[+-]?\d+$/.test(meta[2].trim())) offset = Number(meta[2].trim());
        continue;
      }
      plain.push(row);
      continue;
    }
    const body = row.slice(tags[0].length).trim();
    for (const tag of tags[0].matchAll(ONE_TAG)) {
      if (entries.length >= MAX_CUES * 2) throw new LyricsError('These lyrics have too many lines.');
      entries.push({ startMs: timeOf(tag[1], tag[2], tag[3]), body });
    }
  }

  if (entries.length === 0) {
    if (plain.length === 0) throw new LyricsError('These lyrics are empty.');
    if (plain.length > MAX_CUES) throw new LyricsError('These lyrics have too many lines.');
    return { lines: plain.map((text) => ({ startMs: 0, endMs: 0, text: text.slice(0, MAX_LINE_CHARS) })), timing: 'None' };
  }

  // The sort is stable: lines at the same time stay in file order.
  entries.sort((a, b) => a.startMs - b.startMs);
  const lines: LyricLine[] = [];
  entries.forEach((entry, i) => {
    const text = entry.body;
    const startMs = Math.max(0, entry.startMs - offset);
    const nextStart = entries[i + 1] ? Math.max(0, entries[i + 1].startMs - offset) : (durationMs ?? startMs + LAST_LINE_MS);
    const closing = (lastStart: number) => Math.max(lastStart, nextStart);
    const enhanced = enhancedWords(text, entry.startMs, closing);
    const shown = (enhanced?.text ?? text.replace(WORD_TAG, '')).trim();
    if (!shown) return;
    if (lines.length === MAX_CUES) throw new LyricsError('These lyrics have too many lines.');
    const line: LyricLine = { startMs, endMs: Math.max(startMs, nextStart), text: shown.slice(0, MAX_LINE_CHARS) };
    if (enhanced && shown.length <= MAX_LINE_CHARS) {
      line.words = enhanced.words.map((w) => ({ ...w, startMs: Math.max(0, w.startMs - offset), endMs: Math.max(0, w.endMs - offset) }));
      line.startMs = Math.min(line.startMs, line.words[0].startMs);
    }
    lines.push(line);
  });
  if (lines.length === 0) throw new LyricsError('These lyrics are empty.');
  return { lines, timing: lines.every((l) => l.words) ? 'Word' : 'Line' };
}
