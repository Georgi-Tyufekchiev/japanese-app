import type { FuriganaSegment } from '@/types/kanji';

/** Characters that take furigana: kanji plus the iteration/abbreviation marks used inside kanji words. */
const RUBY_BASE_CHAR = /[㐀-䶿一-鿿豈-﫿々〆ヶ]/u;
/** Explicit start of a ruby base, for bases that are not pure kanji: |お母[かあ]さん → ruby over お母. */
const BASE_MARKERS = new Set(['|', '｜']);

function isRubyBaseChar(ch: string): boolean {
  return RUBY_BASE_CHAR.test(ch);
}

/**
 * Parses ruby bracket syntax into segments:
 *   私[わたし]は学[がく]生[せい]です  ->  私/わたし, は, 学/がく, 生/せい, です
 *   日本語[にほんご]                  ->  日本語/にほんご  (the reading covers the kanji run before "[")
 *   |お茶[おちゃ]                     ->  お茶/おちゃ      ("|" marks where a non-kanji base starts)
 * Full-width brackets ［］ (typed by the iOS Japanese keyboard) work the same way.
 * Brackets with no kanji before them, or without a closing bracket, are kept as plain text.
 */
export function parseRubyText(input: string): FuriganaSegment[] {
  const text = input.replace(/［/g, '[').replace(/］/g, ']');
  const segments: FuriganaSegment[] = [];
  let plain = '';
  let markerIndex = -1; // position in `plain` where an explicit "|" base starts

  const pushPlain = (value: string) => {
    if (!value) return;
    const last = segments[segments.length - 1];
    if (last && last.reading === undefined) last.text += value;
    else segments.push({ text: value });
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (BASE_MARKERS.has(ch)) {
      markerIndex = plain.length;
      i += 1;
      continue;
    }
    if (ch !== '[') {
      plain += ch;
      i += 1;
      continue;
    }
    const close = text.indexOf(']', i + 1);
    const reading = close === -1 ? '' : text.slice(i + 1, close).trim();
    let baseStart: number;
    if (markerIndex >= 0) {
      baseStart = markerIndex;
    } else {
      const chars = Array.from(plain);
      let start = chars.length;
      while (start > 0 && isRubyBaseChar(chars[start - 1])) start -= 1;
      baseStart = chars.slice(0, start).join('').length;
    }
    const base = plain.slice(baseStart);
    if (close === -1 || !base || !reading) {
      // Not a usable annotation: keep the bracket text literally.
      const end = close === -1 ? text.length : close + 1;
      plain += text.slice(i, end);
      i = end;
      markerIndex = -1;
      continue;
    }
    pushPlain(plain.slice(0, baseStart));
    segments.push({ text: base, reading });
    plain = '';
    markerIndex = -1;
    i = close + 1;
  }
  pushPlain(plain);
  return segments;
}

/** Inverse of parseRubyText: writes segments back as bracket syntax (adding "|" only where needed). */
export function toRubyText(segments: FuriganaSegment[]): string {
  let out = '';
  for (const segment of segments) {
    if (segment.reading === undefined) {
      out += segment.text;
      continue;
    }
    const chars = Array.from(segment.text);
    const previous = Array.from(out).pop();
    // A marker is needed if the base isn't all kanji, or if preceding plain kanji would be swallowed into it.
    const needsMarker =
      !chars.every(isRubyBaseChar) || (previous !== undefined && previous !== ']' && isRubyBaseChar(previous));
    out += `${needsMarker ? '|' : ''}${segment.text}[${segment.reading}]`;
  }
  return out;
}

/** The sentence as normally written, without readings. */
export function rubyPlainText(segments: FuriganaSegment[]): string {
  return segments.map((s) => s.text).join('');
}

/**
 * Text written in ruby bracket syntax as it is normally written, for everything that is not drawn with furigana:
 * search, sorting, accessibility labels, speech, tests. Text with no bracket comes back untouched (even a literal
 * "|"), so it is safe to use on any string.
 */
export function stripRuby(text: string): string {
  return /[[［]/.test(text) ? rubyPlainText(parseRubyText(text)) : text;
}

/** The sentence with every annotated base replaced by its reading, for text-to-speech. */
export function rubySpokenText(segments: FuriganaSegment[]): string {
  return segments.map((s) => s.reading ?? s.text).join('');
}

/**
 * A written form and its reading as ruby text, from the pair alone (the conjugation tables give both): the kana the two
 * share at the start and at the end stay outside, the part between is one base (食べない + たべない -> 食[た]べない,
 * お待ちください -> お待[ま]ちください, 来ない + こない -> 来[こ]ない). Plain text when the form is all kana or the pair
 * does not line up (the readings would not spell back the reading it was given).
 */
export function rubyFromReading(written: string, reading: string): string {
  const w = Array.from(written);
  const r = Array.from(reading);
  if (written === reading || !w.some(isRubyBaseChar)) return written;
  let head = 0;
  while (head < w.length && head < r.length && w[head] === r[head] && !isRubyBaseChar(w[head])) head += 1;
  let tail = 0;
  while (tail < w.length - head && tail < r.length - head && w[w.length - 1 - tail] === r[r.length - 1 - tail] && !isRubyBaseChar(w[w.length - 1 - tail])) tail += 1;
  const base = w.slice(head, w.length - tail).join('');
  const baseReading = r.slice(head, r.length - tail).join('');
  if (!base || !baseReading) return written;
  const segments: FuriganaSegment[] = [];
  if (head > 0) segments.push({ text: w.slice(0, head).join('') });
  segments.push({ text: base, reading: baseReading });
  if (tail > 0) segments.push({ text: w.slice(w.length - tail).join('') });
  const text = toRubyText(segments);
  const back = parseRubyText(text);
  return rubyPlainText(back) === written && rubySpokenText(back) === reading ? text : written;
}
