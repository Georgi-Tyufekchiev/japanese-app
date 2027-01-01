import { normaliseRepeat } from '@/utils/songLines';

import { checkEnglish, failed, hasRun, words, type Reply } from '../checks';
import type { SongWindow } from './plan';

/**
 * What a song's reply has to pass before it is shown (docs/batch-c-song-translation.md C2): the checks of one line
 * (`../checks`), the shape of the reply, and a look across rows.
 */
export const CHECKS_VERSION = 3;

export { checkEnglish, plainEnglish, type CheckName, type Checks, type FailReason, type Reply } from '../checks';

// ── The reply ────────────────────────────────────────────────────────────────────────────────────────────────

interface OllamaChat {
  done?: unknown;
  done_reason?: unknown;
  message?: { content?: unknown; tool_calls?: unknown } | null;
}

/** Reads Ollama's /api/chat answer for one window. `retry`: asking the same again may give a well-formed one. */
export function readReply(json: unknown, window: SongWindow): Reply {
  const answer = (json ?? {}) as OllamaChat;
  if (answer.done !== true || answer.done_reason === 'length') return failed('incomplete', true);
  const calls = answer.message?.tool_calls;
  if (calls != null && !(Array.isArray(calls) && calls.length === 0)) return failed('tool-call');
  const content = answer.message?.content;
  let parsed: unknown;
  try {
    parsed = JSON.parse(typeof content === 'string' ? content : '');
  } catch {
    return failed('not-json', true);
  }
  const translation = (parsed as { translation?: unknown } | null)?.translation;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed).join() !== 'translation' || typeof translation !== 'string')
    return failed('bad-shape', true);
  return checkEnglish(translation.trim(), window);
}

// ── Across rows ──────────────────────────────────────────────────────────────────────────────────────────────

export interface LeakItem {
  index: number;
  target: string;
  english: string;
  /** The source's own English: compared with, never suspected. */
  human?: boolean;
}

/**
 * The rows whose generated English looks like the line beside them (`neighbour-english`): two different lines with the
 * same English, or one English holding all of the other's. Short ones are left alone ("I love you" is often right).
 */
export function leakedRows(items: readonly LeakItem[]): Set<number> {
  const byIndex = new Map(items.map((item) => [item.index, item]));
  const suspect = new Set<number>();
  const mark = (item: LeakItem) => {
    if (!item.human) suspect.add(item.index);
  };
  for (const a of items) {
    const b = byIndex.get(a.index + 1);
    if (!b) continue;
    const [ta, tb] = [normaliseRepeat(a.target), normaliseRepeat(b.target)];
    if (ta.includes(tb) || tb.includes(ta)) continue;
    const [wa, wb] = [words(a.english), words(b.english)];
    const [short, long, longer] = wa.length <= wb.length ? [wa, wb, b] : [wb, wa, a];
    if (short.length < 4 || !hasRun(long, short)) continue;
    mark(longer);
    if (short.length === long.length) mark(longer === a ? b : a);
  }
  return suspect;
}
