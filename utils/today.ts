/** Rough time per item, for "about N min" on the Today card. */
const SECONDS_PER_WRITING = 40;
const SECONDS_PER_FLASHCARD = 10;

/** What is left of one review queue today, after the daily limits. */
export interface QueueLeft {
  due: number;
  fresh: number;
}

/**
 * What Today and Review both say is left, so the two can never disagree: each queue's cards, their sum and the rough
 * time for it. Kanji cards and My words take the same time each. Reviews past a daily limit aren't in the queues, so
 * they aren't counted. `due` and `fresh` split the sum (`studyWords`).
 */
export function reviewTotals(writing: QueueLeft, flashcards: QueueLeft, myWords: QueueLeft) {
  const count = (q: QueueLeft) => q.due + q.fresh;
  const left = { writing: count(writing), flashcards: count(flashcards), myWords: count(myWords) };
  return {
    ...left,
    left: left.writing + left.flashcards + left.myWords,
    due: writing.due + flashcards.due + myWords.due,
    fresh: writing.fresh + flashcards.fresh + myWords.fresh,
    minutes: estimateMinutes(left.writing, left.flashcards + left.myWords),
  };
}

/**
 * How Today and Review word what is left: "to study" once anything new is in it, with the split ("12 due · 5 new",
 * a zero part left out); "to review" when all of it is due, where a split would only repeat the count.
 */
export function studyWords({ due, fresh }: QueueLeft): { verb: 'to study' | 'to review'; split: string | null } {
  if (fresh === 0) return { verb: 'to review', split: null };
  return { verb: 'to study', split: [due > 0 ? `${due} due` : null, `${fresh} new`].filter(Boolean).join(' · ') };
}

export interface Streak {
  /** Consecutive local days with at least one review, counting today or (if not yet studied) yesterday. */
  days: number;
  /** Whether today already counts. */
  activeToday: boolean;
}

/** Local date YYYY-MM-DD `days` before `date` (YYYY-MM-DD). */
function previousDate(date: string, days = 1): string {
  const [y, m, d] = date.split('-').map(Number);
  const prev = new Date(y, m - 1, d - days, 12);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-${pad(prev.getDate())}`;
}

/**
 * Study streak from the distinct local study dates (a review or a practice answer; any order). A streak is still
 * alive before today's first study, so it only breaks after a whole day without study.
 */
export function computeStreak(studyDates: string[], today: string): Streak {
  const dates = new Set(studyDates);
  const activeToday = dates.has(today);
  let day = activeToday ? today : previousDate(today);
  let days = 0;
  while (dates.has(day)) {
    days += 1;
    day = previousDate(day);
  }
  return { days, activeToday };
}

/** FNV-1a hash of the date: a stable, well-spread index into `count` items for that day. */
export function dayIndex(date: string, count: number): number {
  if (count <= 0) return 0;
  let hash = 0x811c9dc5;
  for (let i = 0; i < date.length; i += 1) {
    hash ^= date.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash % count;
}

/** murmur3's final mix: spreads every input bit over the whole 32-bit result. */
function fmix32(value: number): number {
  let h = value >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

const MS_PER_DAY = 86_400_000;

/** The order of 0..count-1 for one round: indices sorted by a mixed hash of (round, index). */
function roundOrder(round: number, count: number): number[] {
  const seed = fmix32(Math.imul(round, 0x9e3779b1) ^ 0x2545f491);
  const keys = Array.from({ length: count }, (_, i) => fmix32(seed + Math.imul(i + 1, 0x85ebca6b)));
  const order = Array.from({ length: count }, (_, i) => i);
  order.sort((a, b) => keys[a] - keys[b] || a - b);
  return order;
}

/** How many days apart a round's first picks are kept from the round before's last picks (a week, in a pool of 18+). */
const ROUND_GAP = 6;

/**
 * One round's order. Its first `gap` slots hold no index that was among the last `gap` of the round before (their raw
 * shuffled order), so a repeat across the boundary is at least `gap + 1` days apart. Only the first `count - gap`
 * entries are searched, so the tail of the order (what the next round looks at) is never touched.
 */
function adjustedRoundOrder(round: number, count: number): number[] {
  const order = roundOrder(round, count);
  const gap = Math.min(ROUND_GAP, Math.floor(count / 3));
  if (gap === 0) return order;
  const blocked = new Set(roundOrder(round - 1, count).slice(count - gap));
  const head: number[] = [];
  const rest: number[] = [];
  order.forEach((index, position) => {
    if (head.length < gap && position < count - gap && !blocked.has(index)) head.push(index);
    else rest.push(index);
  });
  return head.concat(rest);
}

let cachedRound: { round: number; count: number; order: number[] } | null = null;

function cachedRoundOrder(round: number, count: number): number[] {
  if (cachedRound?.round !== round || cachedRound.count !== count) {
    cachedRound = { round, count, order: adjustedRoundOrder(round, count) };
  }
  return cachedRound.order;
}

/**
 * A shuffled rotation through `count` items, one per day, from the date alone (the kanji of the day: the widget works
 * out the coming days with it). Days since the epoch are cut into rounds of `count` days; each round visits every
 * index once in an order seeded by the round (a mixed hash of round and index), so nothing repeats until the pool has
 * been used up. Across a round boundary the first picks avoid the previous round's last ones (up to a week's worth,
 * in pools of 18 or more; one pick in pools of 3 or more). A change of `count` (the pool shrinks or grows) starts a
 * different shuffle. `dayIndex` stays for everything else.
 */
export function dailyRotation(date: string, count: number): number {
  if (count <= 1) return 0;
  const [y, m, d] = date.split('-').map(Number);
  const day = Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
  if (!Number.isFinite(day)) return dayIndex(date, count);
  const round = Math.floor(day / count);
  return cachedRoundOrder(round, count)[day - round * count];
}

export function estimateMinutes(writing: number, flashcards: number): number {
  const seconds = writing * SECONDS_PER_WRITING + flashcards * SECONDS_PER_FLASHCARD;
  return seconds === 0 ? 0 : Math.max(1, Math.round(seconds / 60));
}
