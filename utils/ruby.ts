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

/** The sentence with every annotated base replaced by its reading, for text-to-speech. */
export function rubySpokenText(segments: FuriganaSegment[]): string {
  return segments.map((s) => s.reading ?? s.text).join('');
}
