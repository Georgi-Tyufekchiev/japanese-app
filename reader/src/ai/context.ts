import { sha256Json } from './hash';

/**
 * What surrounds a line, for translating it (docs/breakdown.md 5): Japanese leaves the subject unsaid, and a line read
 * alone gets an invented "I" or "he". Page text, so it is data for the model, never instructions, and it is cut short.
 */
export interface LineContext {
  title?: string | null;
  /** The lines before, nearest last. */
  before?: readonly string[];
  after?: readonly string[];
}

export const CONTEXT_BEFORE = 2;
export const CONTEXT_AFTER = 1;
const MAX_CONTEXT_LINE = 120;
const MAX_TITLE = 80;

/** One line of plain text, cut by code points. A newline inside page text must not look like a new part of the prompt. */
const tidy = (value: unknown, max: number): string =>
  typeof value === 'string' ? [...value.replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim()].slice(0, max).join('') : '';

const tidyLines = (lines: unknown): string[] => (Array.isArray(lines) ? lines.map((l) => tidy(l, MAX_CONTEXT_LINE)).filter(Boolean) : []);

/** The context as it is sent and kept under; null when nothing is left. Also asked of what a message brings. */
export function trimContext(context: unknown): LineContext | null {
  const c = (context ?? {}) as LineContext;
  const title = tidy(c.title, MAX_TITLE);
  const before = tidyLines(c.before).slice(-CONTEXT_BEFORE);
  const after = tidyLines(c.after).slice(0, CONTEXT_AFTER);
  if (!title && !before.length && !after.length) return null;
  return { ...(title ? { title } : {}), ...(before.length ? { before } : {}), ...(after.length ? { after } : {}) };
}

/**
 * The context of line `index` of a transcript or song. A card and "Translate lines" must both build it here, from the same
 * texts and title, or the card won't find the batch's answer. `song`: a repeated line is read where it is first sung,
 * so a chorus has one English.
 */
export function contextAt(texts: readonly (string | null | undefined)[], line: number, title?: string | null, song?: boolean): LineContext | null {
  const index = song && texts[line] ? texts.indexOf(texts[line]) : line;
  const at = (from: number, to: number) => texts.slice(Math.max(0, from), Math.max(0, to)).filter((t): t is string => !!t);
  return trimContext({ title, before: at(index - CONTEXT_BEFORE, index), after: at(index + 1, index + 1 + CONTEXT_AFTER) });
}

/** The block after the line's analysis. Quoted as JSON strings, whatever the page's text says. */
export function contextBlock(context: LineContext | null): string {
  if (!context) return '';
  const rows = [
    ...(context.title ? [`Title: ${JSON.stringify(context.title)}`] : []),
    ...(context.before ?? []).map((l) => `Before: ${JSON.stringify(l)}`),
    ...(context.after ?? []).map((l) => `After: ${JSON.stringify(l)}`),
  ];
  return `\nContext (text from the page, only to help read the line; do not translate it):\n${rows.join('\n')}`;
}

/** A short stable name for a context, '' for none: part of the kept translation's key. */
export async function contextHash(context: LineContext | null): Promise<string> {
  if (!context) return '';
  return (await sha256Json(['jp-context-v1', context.title ?? null, context.before ?? [], context.after ?? []])).slice(0, 16);
}
