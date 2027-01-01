import { browser } from 'wxt/browser';

import { percent } from '../anypage/text';

/**
 * The text reader's recent items (docs/pc-sources.md V7): the text itself, so it opens again, and how much of it the
 * learner knew when last read. Kept on this PC in `chrome.storage.local` (not in a backup).
 */
export const TEXT_MAX_CHARS = 150_000;
export const RECENT_MAX = 20;
const KEY = 'onigi-reader:text-recent';

export interface RecentText {
  /** From the text itself, so reading the same text again is the same item. */
  id: string;
  title: string;
  text: string;
  /** When it was last opened. */
  at: number;
  /** Dictionary words in it (each counted once), and how many were known / being learned; null before it was read. */
  counts: { words: number; known: number; learning: number } | null;
}

/** A short stable id for a text: `t` + a 32-bit hash + its length (letters and digits only: a saved line's source). */
export function textId(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `t${hash.toString(16).padStart(8, '0')}${text.length.toString(36)}`;
}

/** The first line with something on it, as a title. */
export function titleOf(text: string): string {
  const line = text.split('\n').map((l) => l.trim()).find((l) => l !== '') ?? '';
  return line.length > 40 ? `${line.slice(0, 40)}…` : line || 'Text';
}

/** The text as it is read: Windows line endings gone, NFC, cut at the most the reader takes. */
export function cleanText(raw: string): { text: string; cut: boolean } {
  const text = raw.replace(/\r\n?/g, '\n').normalize('NFC').trim();
  return text.length > TEXT_MAX_CHARS ? { text: text.slice(0, TEXT_MAX_CHARS), cut: true } : { text, cut: false };
}

/** The list with `entry` first (replacing the same text's earlier item), at most `RECENT_MAX` long. */
export function withEntry(list: RecentText[], entry: RecentText): RecentText[] {
  return [entry, ...list.filter((item) => item.id !== entry.id)].slice(0, RECENT_MAX);
}

export const withCounts = (list: RecentText[], id: string, counts: RecentText['counts']): RecentText[] =>
  list.map((item) => (item.id === id ? { ...item, counts } : item));

/** "72% known · 84% with learning", or null before it was read. */
export function countsLabel(counts: RecentText['counts']): string | null {
  if (!counts) return null;
  if (counts.words === 0) return 'no words';
  return `${percent(counts.known, counts.words)}% known · ${percent(counts.known + counts.learning, counts.words)}% with learning`;
}

/** "17 Nov", with the year once it is not this one. */
export function dateLabel(at: number, now = Date.now()): string {
  const date = new Date(at);
  const otherYear = date.getFullYear() !== new Date(now).getFullYear();
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(otherYear && { year: 'numeric' }) });
}

export const isRecent = (value: unknown): value is RecentText => {
  const v = value as Partial<RecentText> | null;
  return (
    !!v &&
    typeof v.id === 'string' &&
    typeof v.title === 'string' &&
    typeof v.text === 'string' &&
    typeof v.at === 'number' &&
    (v.counts === null || (typeof v.counts === 'object' && typeof v.counts.words === 'number' && typeof v.counts.known === 'number' && typeof v.counts.learning === 'number'))
  );
};

export async function loadRecent(): Promise<RecentText[]> {
  try {
    const stored = (await browser.storage.local.get(KEY))[KEY];
    return Array.isArray(stored) ? stored.filter(isRecent).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export async function saveRecent(list: RecentText[]): Promise<void> {
  try {
    await browser.storage.local.set({ [KEY]: list });
  } catch {
    // Storage unavailable: the list is only for this visit.
  }
}
