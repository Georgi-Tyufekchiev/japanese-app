/** Rough time per item, for "about N min" on the Today card. */
const SECONDS_PER_WRITING = 40;
const SECONDS_PER_FLASHCARD = 10;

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

export function estimateMinutes(writing: number, flashcards: number): number {
  const seconds = writing * SECONDS_PER_WRITING + flashcards * SECONDS_PER_FLASHCARD;
  return seconds === 0 ? 0 : Math.max(1, Math.round(seconds / 60));
}
