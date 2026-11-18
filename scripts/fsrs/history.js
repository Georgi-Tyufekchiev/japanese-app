'use strict';

/**
 * Turns a KanjiApp backup's review log into FSRS training data: one history per item (a kanji's writing,
 * a kanji or word flashcard), oldest review first, with ratings as FSRS grades (Again 1 ... Easy 4) and
 * the whole local days since the previous review. Kept free of the optimizer so it can be tested.
 */

const AGAIN = 1;
const HARD = 2;
const GOOD = 3;
const EASY = 4;

/**
 * Writing: fail = Again, pass after the outline or replay or with a slip (grade 2) = Hard, pass = Good (as the app
 * schedules it, `writingLoggedHard`).
 */
function writingGrade(entry) {
  if (!(entry.grade > 0)) return AGAIN;
  return entry.hintUsed || entry.grade === 2 ? HARD : GOOD;
}

/** Flashcards: the log keeps SM-2 quality (Again 1, Hard 3, Good 4, Easy 5; below 3 a lapse). */
function flashcardGrade(entry) {
  if (entry.grade < 3) return AGAIN;
  if (entry.grade === 3) return HARD;
  return entry.grade === 4 ? GOOD : EASY;
}

/** Days since 1970 by the local calendar (the app counts whole local days, like this). */
function localDay(iso) {
  const date = new Date(iso);
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

/** Review histories per item, for writing and for flashcards. */
function historiesFromBackup(backup) {
  if (!backup || backup.format !== 'kanjiapp-backup' || !Array.isArray(backup.reviewLog)) {
    throw new Error('Not a KanjiApp backup (export one from Settings → Export progress).');
  }
  const writing = new Map();
  const flashcards = new Map();
  for (const entry of backup.reviewLog) {
    if (typeof entry.reviewedAt !== 'string') continue;
    if (entry.mode === 'writing' && entry.literal) {
      push(writing, entry.literal, { grade: writingGrade(entry), reviewedAt: entry.reviewedAt });
    } else if (entry.mode === 'flashcard') {
      const key = entry.literal ? `kanji:${entry.literal}` : `word:${entry.wordId}`;
      push(flashcards, key, { grade: flashcardGrade(entry), reviewedAt: entry.reviewedAt });
    }
  }
  for (const map of [writing, flashcards]) {
    for (const reviews of map.values()) reviews.sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt));
  }
  return { writing: [...writing.values()], flashcards: [...flashcards.values()].map(firstOfEachDay) };
}

/**
 * A flashcard's reviews as the app schedules them (services/srs/fsrs.ts `holdSameDay`): only the first rating of
 * each local day moves the memory, so the repeats of a card asked again the same day are left out.
 */
function firstOfEachDay(reviews) {
  return reviews.filter((review, i) => i === 0 || localDay(review.reviewedAt) !== localDay(reviews[i - 1].reviewedAt));
}

function push(map, key, review) {
  const list = map.get(key);
  if (list) list.push(review);
  else map.set(key, [review]);
}

/**
 * Training items in the optimizer's shape: for each review after an item's first, the history up to it,
 * as { rating, deltaT } (deltaT 0 for the first review). Only items that reached a later day teach the
 * long-term model, so an item reviewed on one day only gives none.
 */
function trainingItems(histories) {
  const items = [];
  for (const reviews of histories) {
    const steps = reviews.map((review, i) => ({
      rating: review.grade,
      deltaT: i === 0 ? 0 : localDay(review.reviewedAt) - localDay(reviews[i - 1].reviewedAt),
    }));
    for (let end = 2; end <= steps.length; end += 1) {
      const history = steps.slice(0, end);
      if (history.some((step) => step.deltaT > 0)) items.push(history);
    }
  }
  return items;
}

/** Reviews in a set of histories. */
function reviewCount(histories) {
  return histories.reduce((sum, reviews) => sum + reviews.length, 0);
}

module.exports = { historiesFromBackup, trainingItems, reviewCount, localDay, AGAIN, HARD, GOOD, EASY };
