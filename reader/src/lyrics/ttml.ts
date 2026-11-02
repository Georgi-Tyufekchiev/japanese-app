import { MAX_CUES, MAX_FILE_CHARS, MAX_LINE_CHARS, normalizeLine } from '../subtitles/types';
import { LyricsError, type LyricLine, type LyricsTiming, type LyricWord, type ParsedLyrics } from './types';
import { elementsOf, findElement, parseXml, textOf, type XmlElement } from './xml';

/**
 * A TTML time in ms: `12.5`, `12.5s`, `1:02.500` (minutes:seconds) or `1:02:03.250` (hours:minutes:seconds).
 * Null when the text is not a time.
 */
export function parseTtmlTime(text: string | undefined): number | null {
  if (!text) return null;
  const parts = text.trim().replace(/s$/, '').split(':');
  if (parts.length > 3 || !parts.every((p, i) => (i === parts.length - 1 ? /^\d+(\.\d+)?$/.test(p) : /^\d+$/.test(p)))) return null;
  let seconds = 0;
  for (const part of parts) seconds = seconds * 60 + Number(part);
  return Math.round(seconds * 1000);
}

const TIMINGS: readonly LyricsTiming[] = ['Word', 'Line', 'None'];

interface Span {
  startMs: number;
  endMs: number;
  text: string;
}

/**
 * The timed spans of a `<p>` in document order and the text between them, and apart from them the background
 * voices (Apple's `x-bg`): sung beside the line, not part of it, so they are neither broken down nor saved with it.
 * With `withBackground` they are read as the line (for a line that is only a background voice).
 */
function readParagraph(p: XmlElement, withBackground = false): { items: (Span | string)[]; spans: number; background: string } {
  const items: (Span | string)[] = [];
  const background: string[] = [];
  let spans = 0;
  const walk = (element: XmlElement, inBackground: boolean) => {
    const aside = inBackground && !withBackground;
    for (const child of element.children) {
      if (typeof child === 'string') {
        if (aside) background.push(child);
        else items.push(child);
        continue;
      }
      if (child.name === 'br') {
        if (!aside) items.push('\n');
        continue;
      }
      if (child.name !== 'span') continue;
      const isBackground = inBackground || child.attrs.role === 'x-bg';
      const begin = parseTtmlTime(child.attrs.begin);
      const end = parseTtmlTime(child.attrs.end);
      // A span with spans of its own and no times is a wrapper (Apple's background voice); one with times is a word.
      if (begin === null && child.children.some((c) => typeof c !== 'string')) {
        walk(child, isBackground);
        continue;
      }
      if (isBackground && !withBackground) {
        background.push(textOf(child));
        continue;
      }
      if (begin === null || end === null) {
        items.push(textOf(child));
        continue;
      }
      spans += 1;
      items.push({ startMs: begin, endMs: Math.max(begin, end), text: textOf(child) });
    }
  };
  walk(p, false);
  return { items, spans, background: tidy(background.join('')).trim() };
}

/** Whitespace runs become one space: a lyric line is one line. */
const tidy = (text: string) => normalizeLine(text).replace(/\s+/g, ' ');

/** A `<p>`'s line: its words (when timed), its text, and its background voices. */
function lineOf(p: XmlElement, withBackground: boolean): { words: LyricWord[]; text: string; background: string } {
  const { items, spans, background } = readParagraph(p, withBackground);
  const words = spans > 0 ? wordsOf(items) : [];
  const text = (
    words.length > 0 ? words.map((w) => w.text).join('') : tidy(items.map((i) => (typeof i === 'string' ? i : i.text)).join(''))
  ).trim();
  return { words, text, background };
}

function wordsOf(items: (Span | string)[]): LyricWord[] {
  const words: LyricWord[] = [];
  let loose = '';
  for (const item of items) {
    if (typeof item === 'string') {
      loose += item;
      continue;
    }
    // Text between spans (the space between two English words) goes with the word before it.
    if (loose && words.length > 0) words[words.length - 1].text += tidy(loose);
    loose = '';
    const text = tidy(item.text);
    if (!text) continue;
    words.push({ startMs: item.startMs, endMs: item.endMs, text });
  }
  if (loose.trim() && words.length > 0) words[words.length - 1].text += tidy(loose);
  // A leading space and a trailing one are not part of the line.
  if (words.length > 0) {
    words[0].text = words[0].text.trimStart();
    words[words.length - 1].text = words[words.length - 1].text.trimEnd();
  }
  return words.filter((w) => w.text.length > 0);
}

/** Apple's `<translations>` / `<transliterations>`: text by line key, and the timed spans of a transliteration. */
function readLocalisation(root: XmlElement, group: 'translations' | 'transliterations') {
  const byKey = new Map<string, { text: string; spans: Span[] }>();
  const container = findElement(root, group);
  if (!container) return byKey;
  for (const entry of container.children) {
    if (typeof entry === 'string') continue;
    for (const text of elementsOf(entry, 'text')) {
      const key = text.attrs.for;
      if (!key) continue;
      const { items } = readParagraph(text);
      byKey.set(key, { text: tidy(textOf(text)).trim(), spans: items.filter((i): i is Span => typeof i !== 'string') });
    }
    // Only the first language: the learner reads one English line and one romaji line.
    if (byKey.size > 0) break;
  }
  return byKey;
}

/**
 * Apple Music's lyrics (docs/pc-reader.md 4.6.1): TTML with `itunes:timing` of Word, Line or None. Lines come from
 * the `<p>`s in order; a Word-timed line keeps its spans as `words`. Times may be `s.mmm`, `ss.mmm`, `m:ss.mmm` or
 * `h:mm:ss.mmm`. The romaji (`ja-Latn`) and English translations are attached when the file has them. Refused: files
 * past the size limit, too many lines, or anything that is not TTML.
 */
export function parseTtml(source: string): ParsedLyrics {
  if (source.length > MAX_FILE_CHARS) throw new LyricsError('These lyrics are too large.');
  const root = parseXml(source.replace(/^﻿/, ''));
  if (root.name !== 'tt') throw new LyricsError('This is not a TTML lyrics file.');

  const declared = root.attrs.timing as LyricsTiming | undefined;
  const romaji = readLocalisation(root, 'transliterations');
  const translations = readLocalisation(root, 'translations');
  const songwriters = findElement(root, 'songwriters')
    ?.children.flatMap((c) => (typeof c === 'string' ? [] : [tidy(textOf(c)).trim()]))
    .filter(Boolean);

  const paragraphs: { p: XmlElement; part?: string }[] = [];
  const collect = (element: XmlElement, part?: string) => {
    for (const child of element.children) {
      if (typeof child === 'string') continue;
      if (child.name === 'p') paragraphs.push({ p: child, part });
      else if (child.name === 'div') collect(child, child.attrs.songPart ?? part);
    }
  };
  const body = findElement(root, 'body');
  if (body) collect(body);

  const lines: LyricLine[] = [];
  let anyTime = false;
  for (const { p, part } of paragraphs) {
    const main = lineOf(p, false);
    // A line that is only a background voice is sung as the line.
    const { words, text, background } = main.text || !main.background ? main : lineOf(p, true);
    if (!text) continue;
    if (lines.length === MAX_CUES) throw new LyricsError('These lyrics have too many lines.');
    const begin = parseTtmlTime(p.attrs.begin) ?? words[0]?.startMs ?? null;
    const end = parseTtmlTime(p.attrs.end) ?? words.at(-1)?.endMs ?? null;
    if (begin !== null) anyTime = true;
    const line: LyricLine = { startMs: begin ?? 0, endMs: Math.max(end ?? begin ?? 0, begin ?? 0), text: text.slice(0, MAX_LINE_CHARS) };
    if (words.length > 0 && text.length <= MAX_LINE_CHARS) line.words = words;
    if (background) line.background = background;
    if (p.attrs.agent) line.agent = p.attrs.agent;
    if (part) line.part = part;
    const key = p.attrs.key;
    const latin = key ? romaji.get(key) : undefined;
    if (latin) {
      if (latin.text) line.romaji = latin.text;
      // The same times as the Japanese spans: romaji for each sung syllable group.
      for (const word of line.words ?? []) {
        const match = latin.spans.find((s) => s.startMs === word.startMs && s.endMs === word.endMs);
        if (match) word.romaji = tidy(match.text).trim();
      }
    }
    const english = key ? translations.get(key)?.text : undefined;
    if (english) line.translation = english;
    lines.push(line);
  }

  const timing: LyricsTiming = !anyTime || declared === 'None' ? 'None' : declared && TIMINGS.includes(declared) ? declared : lines.every((l) => l.words) ? 'Word' : 'Line';
  if (timing === 'None') for (const line of lines) delete line.words;
  else {
    lines.sort((a, b) => a.startMs - b.startMs);
    // A line with no end of its own lasts until the next one starts.
    lines.forEach((line, i) => {
      if (line.endMs <= line.startMs && lines[i + 1]) line.endMs = lines[i + 1].startMs;
    });
  }
  const result: ParsedLyrics = { lines, timing };
  if (root.attrs.lang) result.language = root.attrs.lang;
  if (songwriters && songwriters.length > 0) result.songwriters = songwriters;
  return result;
}
