/**
 * Coins (文, docs/pc-shop.md 2): a pure function of the learner's synced history, never stored. The same facts in any
 * order, in the same time zone, give the same coins. Rates and caps are the one place to tune them.
 */

/** KanjiApp's `KNOWN_STABILITY` (services/db/wordStates.ts): days a word must be remembered across to count as known. */
export const KNOWN_GAP_DAYS = 21;

export const COIN_RATES = {
  /** A review (`practice = 0`), any grade: a miss is still work. */
  review: 1,
  /** Practice earns one coin per this many practice reviews of the day. */
  practicePer: 3,
  daily: 10,
  savedLine: 2,
  knownWord: 2,
} as const;

/** Each source's own cap per day, in coins; `knownMark` is the part of `knownWord` that marks may fill. */
export const SOURCE_CAPS = { practice: 15, daily: 30, savedLine: 10, knownWord: 20, knownMark: 10 } as const;

/** The day's total never goes above this, whatever the sources add up to. */
export const DAILY_CAP = 100;

export interface CoinReview {
  /** ISO timestamp of `review_log.reviewed_at`. */
  at: string;
  practice: boolean;
  mode: 'writing' | 'flashcard';
  /** Set for a word's flashcard review, null for a kanji's. */
  wordId: number | null;
  grade: number;
}

export interface CoinFacts {
  reviews: CoinReview[];
  /** `word_states` rows with `state = 'known'`, on their `updated_at`. */
  wordMarks: { wordId: number; at: string }[];
  /** `mined_sentences.created_at`. */
  savedLines: { at: string }[];
  /** `daily_results`, one per game and puzzle, `day` the local day it was played (empty before track D). */
  dailies: { day: string; solved: boolean }[];
}

export const EMPTY_FACTS: CoinFacts = { reviews: [], wordMarks: [], savedLines: [], dailies: [] };

/** One day's coins: each source after its own cap, and the total after the day's cap. */
export interface DayCoins {
  day: string;
  reviews: number;
  practice: number;
  dailies: number;
  savedLines: number;
  knownWords: number;
  total: number;
  /** Counts behind the coins, for the badge's tooltip ("reviews 52, saved lines 6, known words 6"). */
  counts: { reviews: number; practice: number; dailies: number; savedLines: number; knownWords: number };
}

/** Maps an ISO timestamp to the learner's local day YYYY-MM-DD (the caller's zone; tests fix one). */
export type LocalDay = (iso: string) => string;

interface Credit {
  /** Milliseconds, to compare instants whatever the timestamp's spelling. */
  time: number;
  day: string;
  via: 'review' | 'mark';
}

/**
 * Each word's single credit (2.2): the earliest of its first Hard-or-better flashcard review at least
 * `KNOWN_GAP_DAYS` after its previous review (practice reviews can't earn it, but do count as the previous review), and
 * its mark. A tie goes to the review, which can't be taken back.
 */
function knownWordCredits(facts: CoinFacts, localDay: LocalDay): Credit[] {
  const byWord = new Map<number, CoinReview[]>();
  for (const review of facts.reviews) {
    if (review.wordId === null) continue;
    const rows = byWord.get(review.wordId) ?? [];
    rows.push(review);
    byWord.set(review.wordId, rows);
  }

  const credits = new Map<number, Credit>();
  const gap = KNOWN_GAP_DAYS * 24 * 60 * 60 * 1000;
  for (const [wordId, rows] of byWord) {
    // Order by instant, then by grade and mode, so equal timestamps in any input order give one answer.
    const ordered = rows
      .map((row) => ({ row, time: Date.parse(row.at) }))
      .filter((entry) => Number.isFinite(entry.time))
      .sort((a, b) => a.time - b.time || a.row.grade - b.row.grade || Number(a.row.practice) - Number(b.row.practice));
    for (let i = 1; i < ordered.length; i += 1) {
      const { row, time } = ordered[i];
      if (row.practice || row.grade < 3 || time - ordered[i - 1].time < gap) continue;
      credits.set(wordId, { time, day: localDay(row.at), via: 'review' });
      break;
    }
  }

  for (const mark of facts.wordMarks) {
    const time = Date.parse(mark.at);
    if (!Number.isFinite(time)) continue;
    const existing = credits.get(mark.wordId);
    if (!existing || time < existing.time) credits.set(mark.wordId, { time, day: localDay(mark.at), via: 'mark' });
  }
  return [...credits.values()];
}

/** Coins per local day, days in order. A day with no work isn't in the map. */
export function earnedByDay(facts: CoinFacts, localDay: LocalDay): Map<string, DayCoins> {
  interface Tally {
    reviews: number;
    practice: number;
    dailies: number;
    savedLines: number;
    byReview: number;
    byMark: number;
  }
  const tallies = new Map<string, Tally>();
  const tally = (day: string): Tally => {
    let entry = tallies.get(day);
    if (!entry) {
      entry = { reviews: 0, practice: 0, dailies: 0, savedLines: 0, byReview: 0, byMark: 0 };
      tallies.set(day, entry);
    }
    return entry;
  };

  for (const review of facts.reviews) {
    if (!Number.isFinite(Date.parse(review.at))) continue;
    tally(localDay(review.at))[review.practice ? 'practice' : 'reviews'] += 1;
  }
  for (const line of facts.savedLines) {
    if (Number.isFinite(Date.parse(line.at))) tally(localDay(line.at)).savedLines += 1;
  }
  for (const daily of facts.dailies) if (daily.solved) tally(daily.day).dailies += 1;
  for (const credit of knownWordCredits(facts, localDay)) tally(credit.day)[credit.via === 'review' ? 'byReview' : 'byMark'] += 1;

  const days = new Map<string, DayCoins>();
  for (const day of [...tallies.keys()].sort()) {
    const t = tallies.get(day)!;
    const reviews = t.reviews * COIN_RATES.review;
    const practice = Math.min(SOURCE_CAPS.practice, Math.floor(t.practice / COIN_RATES.practicePer));
    const dailies = Math.min(SOURCE_CAPS.daily, t.dailies * COIN_RATES.daily);
    const savedLines = Math.min(SOURCE_CAPS.savedLine, t.savedLines * COIN_RATES.savedLine);
    const knownWords = Math.min(
      SOURCE_CAPS.knownWord,
      t.byReview * COIN_RATES.knownWord + Math.min(SOURCE_CAPS.knownMark, t.byMark * COIN_RATES.knownWord),
    );
    days.set(day, {
      day,
      reviews,
      practice,
      dailies,
      savedLines,
      knownWords,
      total: Math.min(DAILY_CAP, reviews + practice + dailies + savedLines + knownWords),
      counts: { reviews: t.reviews, practice: t.practice, dailies: t.dailies, savedLines: t.savedLines, knownWords: t.byReview + t.byMark },
    });
  }
  return days;
}

/** Lifetime coins earned: the sum of the day totals. */
export function earned(facts: CoinFacts, localDay: LocalDay): number {
  let sum = 0;
  for (const day of earnedByDay(facts, localDay).values()) sum += day.total;
  return sum;
}

export interface Purchase {
  item: string;
  /** The price paid then: a later price change in the catalogue never changes a balance. */
  price: number;
  at: string;
}

/** What can be spent: earned minus spent, shown as 0 if unmarking words ever pushes it below (nothing is taken away). */
export function balance(earnedCoins: number, purchases: readonly Purchase[]): number {
  const spent = purchases.reduce((sum, purchase) => sum + purchase.price, 0);
  return Math.max(0, earnedCoins - spent);
}
