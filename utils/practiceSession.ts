import { createRandom } from '@/utils/daily/seed';
import { PRACTICE_FORMATS, type PracticeFormat } from '@/types/review';

/**
 * The practice session builder (docs/practice.md 3.2): pure, seeded. It is given each chosen format's candidates in
 * priority order (missed first, then the weakest: the data functions already order them) and returns the session.
 */

/** One thing a format could ask, with the subjects it is about: `w:<wordId>` for a word, `k:<kanjiId>` for a kanji. */
export interface SessionCandidate<T> {
  item: T;
  subjects: readonly string[];
}

export interface SessionSlot<T> {
  format: PracticeFormat;
  item: T;
}

export type SessionCandidates<T> = Partial<Record<PracticeFormat, readonly SessionCandidate<T>[]>>;

/** Items of two formats this far apart or closer may not share a subject; one right after the other never does. */
export const SUBJECT_GAP = 3;
/** A subject comes at most this often in a session, and only in the second pass (another format). */
export const SUBJECT_MAX = 2;

export const wordSubject = (wordId: number): string => `w:${wordId}`;
export const kanjiSubject = (kanjiId: number): string => `k:${kanjiId}`;

/**
 * `count` split evenly over the formats that have anything (`available`, items per format), the remainder in the order
 * of PRACTICE_FORMATS; a format short of its share passes the rest on. Never more than a format has, so the total is
 * less than `count` only when everything together is short.
 */
export function planQuotas(count: number, available: Partial<Record<PracticeFormat, number>>): Partial<Record<PracticeFormat, number>> {
  const formats = PRACTICE_FORMATS.filter((format) => (available[format] ?? 0) > 0);
  const quotas: Partial<Record<PracticeFormat, number>> = {};
  if (formats.length === 0 || count <= 0) return quotas;
  const base = Math.floor(count / formats.length);
  const extra = count % formats.length;
  formats.forEach((format, i) => {
    quotas[format] = Math.min(base + (i < extra ? 1 : 0), available[format] ?? 0);
  });
  let left = count - formats.reduce((sum, format) => sum + (quotas[format] ?? 0), 0);
  let grew = true;
  while (left > 0 && grew) {
    grew = false;
    for (const format of formats) {
      if (left > 0 && (quotas[format] ?? 0) < (available[format] ?? 0)) {
        quotas[format] = (quotas[format] ?? 0) + 1;
        left -= 1;
        grew = true;
      }
    }
  }
  return quotas;
}

/** Flashcards and English -> Japanese are the two directions of a word's cards: they never meet in one session. */
const OPPOSITE: Partial<Record<PracticeFormat, PracticeFormat>> = { flashcards: 'produce', produce: 'flashcards' };

interface Entry<T> extends SessionCandidate<T> {
  format: PracticeFormat;
  taken: boolean;
}

/**
 * The session: at most `count` items, in the order they are asked.
 * 1. Quotas (`planQuotas`), then whatever is still missing is taken from the formats that have more, one at a time.
 *    First pass: a subject once per session. Second pass, only while still short: a subject may come again in another
 *    format (at most SUBJECT_MAX times). A word's reading card and its English -> Japanese card are never both taken.
 * 2. Rounds: each takes the next item of every format still holding some, in a freshly shuffled format order.
 * 3. Spacing: an item sharing a subject with one of the previous SUBJECT_GAP - 1 items waits for the nearest later one
 *    that doesn't; failing that, one that at least isn't right after; failing that it is left out.
 * A short pool gives a short session, never padding.
 */
export function buildSession<T>(candidates: SessionCandidates<T>, count: number, seed: number): SessionSlot<T>[] {
  const random = createRandom(seed);
  const lists = new Map<PracticeFormat, Entry<T>[]>();
  for (const format of PRACTICE_FORMATS) {
    const list = candidates[format];
    if (list && list.length > 0) lists.set(format, list.map((c) => ({ ...c, format, taken: false })));
  }
  const formats = PRACTICE_FORMATS.filter((format) => lists.has(format));
  const quotas = planQuotas(count, Object.fromEntries(formats.map((f) => [f, lists.get(f)?.length ?? 0])));

  const uses = new Map<string, Set<PracticeFormat>>();
  const picks = new Map<PracticeFormat, Entry<T>[]>(formats.map((format) => [format, []]));
  let total = 0;

  const acceptable = (entry: Entry<T>, repeat: boolean): boolean => {
    const opposite = OPPOSITE[entry.format];
    return entry.subjects.every((subject) => {
      const used = uses.get(subject);
      if (opposite && subject.startsWith('w:') && used?.has(opposite)) return false;
      if (!used) return true;
      return repeat && used.size < SUBJECT_MAX && !used.has(entry.format);
    });
  };
  const takeOne = (format: PracticeFormat, repeat: boolean): boolean => {
    const entry = lists.get(format)?.find((e) => !e.taken && acceptable(e, repeat));
    if (!entry) return false;
    entry.taken = true;
    for (const subject of entry.subjects) uses.set(subject, (uses.get(subject) ?? new Set()).add(format));
    picks.get(format)?.push(entry);
    total += 1;
    return true;
  };

  // Each format's own share first (it may fall short), then the rest passed on, then the second pass.
  for (const format of formats) {
    for (let i = 0; i < (quotas[format] ?? 0) && total < count; i += 1) if (!takeOne(format, false)) break;
  }
  for (const repeat of [false, true]) {
    let grew = true;
    while (total < count && grew) {
      grew = false;
      for (const format of formats) if (total < count && takeOne(format, repeat)) grew = true;
    }
  }

  // Rounds, the formats shuffled afresh each time.
  const rounds: Entry<T>[] = [];
  for (let round = 0; ; round += 1) {
    const holding = formats.filter((format) => (picks.get(format)?.length ?? 0) > round);
    if (holding.length === 0) break;
    for (const format of random.shuffle(holding)) rounds.push((picks.get(format) as Entry<T>[])[round]);
  }

  // Spacing.
  const placed: Entry<T>[] = [];
  const remaining = [...rounds];
  const clashes = (entry: Entry<T>, back: number) =>
    placed.slice(-back).some((p) => p.subjects.some((subject) => entry.subjects.includes(subject)));
  while (remaining.length > 0) {
    let at = remaining.findIndex((entry) => !clashes(entry, SUBJECT_GAP - 1));
    if (at < 0) at = remaining.findIndex((entry) => !clashes(entry, 1));
    if (at < 0) break;
    placed.push(...remaining.splice(at, 1));
  }
  return placed.map(({ format, item }) => ({ format, item }));
}
