/**
 * The text of a web page, as the any-page popup and "Underline this page" read it (docs/pc-sources.md V6). Pure: the DOM
 * walk in `dom.ts` only produces chunks, so everything here runs in node tests.
 */

/** A piece of a block's text and the node it came from, or a break (a block boundary, <br>). */
export type Chunk<N> = { text: string; node: N } | { break: true };

export interface Segment<N> {
  node: N;
  /** Where the node's text begins in the block's text, and where it ends. */
  start: number;
  end: number;
}

export interface BlockText<N> {
  text: string;
  segments: Segment<N>[];
}

/** Joins chunks into one text; a break is a newline, which ends a sentence. */
export function assemble<N>(chunks: Chunk<N>[]): BlockText<N> {
  let text = '';
  const segments: Segment<N>[] = [];
  for (const chunk of chunks) {
    if ('break' in chunk) {
      if (text !== '' && !text.endsWith('\n')) text += '\n';
      continue;
    }
    if (chunk.text === '') continue;
    segments.push({ node: chunk.node, start: text.length, end: text.length + chunk.text.length });
    text += chunk.text;
  }
  return { text, segments };
}

/** The node and offset in it where the block's `offset` falls; the end of a node counts for that node. */
export function locate<N>(segments: Segment<N>[], offset: number, preferEnd = false): { node: N; offset: number } | null {
  for (const s of segments) {
    if (offset > s.start && offset < s.end) return { node: s.node, offset: offset - s.start };
    if (offset === s.start && !preferEnd) return { node: s.node, offset: 0 };
    if (offset === s.end && preferEnd) return { node: s.node, offset: s.end - s.start };
  }
  return null;
}

/** Where a node's text begins in the block's text, or null when the node is not in the block. */
export const startOf = <N>(segments: Segment<N>[], node: N): number | null => segments.find((s) => s.node === node)?.start ?? null;

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー々〆]/u;
export const hasJapanese = (text: string): boolean => JAPANESE.test(text);

/** A character a word is made of: kana, kanji, the long-vowel mark. */
export const isJapaneseChar = (char: string): boolean => JAPANESE.test(char);

/** Characters that end a sentence; the closing brackets after them belong to it. */
const ENDS = new Set('。！？!?‼⁉\n');
const CLOSERS = new Set('」』）)］]】〕〉》”’"\'');

/** The longest line the database takes (docs/pc-reader.md 10.2). */
export const MAX_SENTENCE = 500;

export interface Span {
  start: number;
  end: number;
}

/** Cuts a span longer than `max` at a 、 near the end, or anywhere (never inside a surrogate pair). */
function cut(text: string, span: Span, max: number): Span[] {
  const spans: Span[] = [];
  let start = span.start;
  while (span.end - start > max) {
    let end = start + max;
    const comma = Math.max(text.lastIndexOf('、', end - 1), text.lastIndexOf('，', end - 1));
    if (comma > start + max / 2) end = comma + 1;
    else if (/[\uD800-\uDBFF]/.test(text[end - 1] ?? '')) end -= 1;
    spans.push({ start, end });
    start = end;
  }
  spans.push({ start, end: span.end });
  return spans;
}

/**
 * The sentences of a text, as spans of it: up to 。！？ (and the brackets that close right after) or a newline, trimmed
 * of spaces, none longer than `max`. A span with no Japanese is left out.
 */
export function splitSentences(text: string, max = MAX_SENTENCE): Span[] {
  const spans: Span[] = [];
  let start = 0;
  const push = (end: number) => {
    let s = start;
    let e = end;
    while (s < e && /\s/.test(text[s])) s += 1;
    while (e > s && /\s/.test(text[e - 1])) e -= 1;
    if (e > s && hasJapanese(text.slice(s, e))) spans.push(...cut(text, { start: s, end: e }, max));
    start = end;
  };
  let i = 0;
  while (i < text.length) {
    if (ENDS.has(text[i])) {
      // 「…」と言った。 ends at 。; ！！」 ends after the brackets.
      let end = i + 1;
      while (end < text.length && (ENDS.has(text[end]) || CLOSERS.has(text[end])) && text[end] !== '\n') end += 1;
      push(end);
      i = end;
    } else i += 1;
  }
  push(text.length);
  return spans;
}

/** The sentence that holds `offset`, or null when it falls on no Japanese sentence. */
export function sentenceAt(text: string, offset: number, max = MAX_SENTENCE): Span | null {
  return splitSentences(text, max).find((s) => offset >= s.start && offset < s.end) ?? null;
}

/**
 * The piece of a broken-down sentence at `offset` (UTF-16 units from the sentence's start, as `Piece.start`): its index,
 * or -1 when it falls on punctuation or outside.
 */
export function pieceAt(pieces: { start: number; text: string; kind: string }[], offset: number): number {
  const i = pieces.findIndex((p) => offset >= p.start && offset < p.start + p.text.length);
  return i >= 0 && pieces[i].kind !== 'punctuation' ? i : -1;
}

const SAFE_REF = /[\w.:/?=&%-]/;

/**
 * A page's address as a saved line's source (`sourceRef`: at most 200 characters of `[\w.:/?=&%-]`, protocol/db
 * `checkLine`): no fragment, no credentials, everything else percent-encoded, never cut inside an escape.
 */
export function sourceRefOf(address: string): string | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const plain = `${url.protocol}//${url.host}${url.pathname}${url.search}`;
  let ref = '';
  for (const char of plain) {
    ref += SAFE_REF.test(char) ? char : encodeURIComponent(char).replace(/[!'()*~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  }
  if (ref.length > 200) ref = ref.slice(0, 200).replace(/%[0-9A-F]?$/i, '');
  return ref;
}

/** A share as a whole percent; 0 when there is nothing to share out. */
export const percent = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 100) : 0);
