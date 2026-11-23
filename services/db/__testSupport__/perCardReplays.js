/**
 * The replays as they were before docs/db-performance.md D3 made them bulk: one `loggedReviews` query, one writing-failure
 * query and one `UPDATE` per card. Kept as the reference for replayBulk.integration.test.js, which runs this and the
 * bulk replays on the same learner and compares every column of `srs_cards` and `writing_progress`. It is a verbatim
 * port of the old TypeScript (services/db/flashcards.ts, writing.ts at commit 95d854b), so do not tidy it: it is only
 * ever right while it is the old code.
 *
 * Needs the caller to mock '../connection' (the schedulings read settings through it).
 */
const { addLocalDays } = require('../../srs/dates');
const { ratingFromQuality, replayReviews } = require('../../srs/fsrs');
const { boxForStability, leitnerDueDate, memoryForBox, scheduleWriting, writingLoggedHard } = require('../../srs/writingSchedule');
const { isLeitnerBox } = require('../../../types/kanji');
const { writingResetAtSql } = require('../tombstones');
const { runInTransactionAsync } = require('../transaction');

const flashcards = () => require('../flashcards');
const writing = () => require('../writing');

async function loggedReviews(db, kind, refId, createdAt) {
  const where =
    kind === 'kanji' ? "mode = 'flashcard' AND kanji_id = ?" : `mode = '${kind === 'wordprod' ? 'produce' : 'flashcard'}' AND word_id = ? AND reviewed_at >= ?`;
  return db.getAllAsync(
    `SELECT grade AS quality, reviewed_at AS reviewedAt FROM review_log WHERE ${where} ORDER BY reviewed_at, id`,
    ...(kind === 'kanji' ? [refId] : [refId, createdAt]),
  );
}

async function replayFlashcardsAfterSync(db) {
  const cards = await db.getAllAsync('SELECT id, kind, ref_id, created_at, repetition FROM srs_cards');
  const scheduling = await flashcards().flashcardScheduling();
  const productionScheduling = await flashcards().flashcardScheduling('wordprod');
  let replayed = 0;
  await runInTransactionAsync(db, async (txn) => {
    for (const card of cards) {
      const reviews = await loggedReviews(txn, card.kind, card.ref_id, card.created_at);
      if (reviews.length < card.repetition) continue;
      const result = replayReviews(
        reviews.map((r) => ({ rating: ratingFromQuality(r.quality), reviewedAt: r.reviewedAt })),
        { ...(card.kind === 'wordprod' ? productionScheduling : scheduling), seed: flashcards().flashcardSeed(card.kind, card.ref_id) },
      );
      if (!result) continue;
      let dueDate = result.dueDate;
      if (card.kind === 'kanji') {
        const failed = await txn.getFirstAsync(
          `SELECT MAX(reviewed_at) AS at FROM review_log
            WHERE mode = 'writing' AND kanji_id = ? AND grade = 0 AND reviewed_at > ?`,
          card.ref_id,
          result.memory.lastReview,
        );
        const tomorrow = failed?.at ? addLocalDays(new Date(failed.at), 1) : null;
        if (tomorrow && tomorrow < dueDate) dueDate = tomorrow;
      }
      await txn.runAsync(
        `UPDATE srs_cards SET stability = ?, difficulty = ?, state = ?, repetition = ?, interval = ?, lapses = ?,
                last_reviewed_at = ?, due_date = ? WHERE id = ?`,
        result.memory.stability,
        result.memory.difficulty,
        result.memory.state,
        result.memory.reps,
        result.interval,
        result.memory.lapses,
        result.memory.lastReview,
        dueDate,
        card.id,
      );
      replayed += 1;
    }
  });
  return replayed;
}

async function rebuildFlashcardMemory(db, { recompute = false } = {}) {
  const cards = await db.getAllAsync(
    `SELECT id, kind, ref_id, due_date, interval, created_at, last_reviewed_at FROM srs_cards
      ${recompute ? '' : 'WHERE stability IS NULL'}`,
  );
  if (cards.length === 0) return 0;
  const scheduling = await flashcards().flashcardScheduling();
  const productionScheduling = await flashcards().flashcardScheduling('wordprod');
  await runInTransactionAsync(db, async (txn) => {
    for (const card of cards) {
      const reviews = await loggedReviews(txn, card.kind, card.ref_id, card.created_at);
      const replayed = replayReviews(
        reviews.map((r) => ({ rating: ratingFromQuality(r.quality), reviewedAt: r.reviewedAt })),
        { ...(card.kind === 'wordprod' ? productionScheduling : scheduling), seed: flashcards().flashcardSeed(card.kind, card.ref_id) },
      );
      if (!replayed) {
        if (recompute) continue;
        await txn.runAsync(
          'UPDATE srs_cards SET stability = ?, difficulty = 5, state = 2, last_reviewed_at = ? WHERE id = ?',
          Math.max(1, card.interval),
          card.last_reviewed_at ?? card.created_at,
          card.id,
        );
        continue;
      }
      const dueDate = recompute || card.due_date < replayed.dueDate ? card.due_date : replayed.dueDate;
      await txn.runAsync(
        `UPDATE srs_cards SET stability = ?, difficulty = ?, state = ?, repetition = ?, interval = ?, lapses = ?,
                last_reviewed_at = ?, due_date = ? WHERE id = ?`,
        replayed.memory.stability,
        replayed.memory.difficulty,
        replayed.memory.state,
        replayed.memory.reps,
        replayed.interval,
        replayed.memory.lapses,
        replayed.memory.lastReview,
        dueDate,
        card.id,
      );
    }
  });
  return cards.length;
}

const writingSeed = (kanjiId) => `writing:${kanjiId}`;

async function saveProgress(txn, kanjiId, next, now) {
  await txn.runAsync(
    `INSERT INTO writing_progress
       (kanji_id, box, updated_at, stability, difficulty, state, reps, lapses, last_review, due_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (kanji_id) DO UPDATE SET
       box = excluded.box, updated_at = excluded.updated_at, stability = excluded.stability,
       difficulty = excluded.difficulty, state = excluded.state, reps = excluded.reps, lapses = excluded.lapses,
       last_review = excluded.last_review, due_date = excluded.due_date`,
    kanjiId,
    next.box,
    now,
    next.memory.stability,
    next.memory.difficulty,
    next.memory.state,
    next.memory.reps,
    next.memory.lapses,
    next.memory.lastReview,
    next.dueDate,
  );
}

async function replayWriting(txn, row, scheduling) {
  const reset = await txn.getFirstAsync(`SELECT ${writingResetAtSql('?')} AS at`, row.kanji_id);
  const manual = writing().manualMemoryOf(row.manual_memory);
  const start = manual && manual.lastReview >= (reset?.at ?? '') ? manual : null;
  const reviews = await txn.getAllAsync(
    `SELECT grade, reviewed_at, hint_used FROM review_log
      WHERE mode = 'writing' AND kanji_id = ? AND reviewed_at > ? ORDER BY reviewed_at, id`,
    row.kanji_id,
    start?.lastReview ?? reset?.at ?? '',
  );
  const last = reviews[reviews.length - 1];
  if (!last) return null;
  if (!row.manual_memory && row.updated_at > last.reviewed_at && row.stability !== null) return null;
  if ((start?.reps ?? 0) + reviews.length < (row.reps ?? 0)) return null;
  const options = { ...scheduling, seed: writingSeed(row.kanji_id) };
  let next = null;
  for (const review of reviews) {
    next = scheduleWriting(next?.memory ?? start, review.grade > 0, writingLoggedHard(review.grade, review.hint_used > 0), new Date(review.reviewed_at), options);
  }
  return next && { next, lastReviewedAt: last.reviewed_at };
}

async function replayWritingAfterSync(db) {
  const rows = await db.getAllAsync('SELECT * FROM writing_progress');
  const scheduling = await writing().writingScheduling();
  let replayed = 0;
  await runInTransactionAsync(db, async (txn) => {
    for (const row of rows) {
      const result = await replayWriting(txn, row, scheduling);
      if (!result) continue;
      const { next, lastReviewedAt } = result;
      await saveProgress(txn, row.kanji_id, { ...next, box: boxForStability(next.memory.stability) }, lastReviewedAt);
      replayed += 1;
    }
  });
  return replayed;
}

async function rebuildWritingMemory(db, { recompute = false } = {}) {
  const rows = await db.getAllAsync(`SELECT * FROM writing_progress ${recompute ? '' : 'WHERE stability IS NULL'}`);
  if (rows.length === 0) return 0;
  const scheduling = await writing().writingScheduling();
  await runInTransactionAsync(db, async (txn) => {
    for (const row of rows) {
      if (!isLeitnerBox(row.box)) continue;
      if (recompute) {
        const result = await replayWriting(txn, row, scheduling);
        if (!result) continue;
        await saveProgress(txn, row.kanji_id, { ...result.next, dueDate: row.due_date ?? result.next.dueDate }, row.updated_at);
        continue;
      }
      // Since 23 Nov 2026 this path reads the log as `replayWriting` does: from the memory given by hand, with no review
      // from before it nor from before the last Back to New (CLAUDE.md item 5).
      const reset = await txn.getFirstAsync(`SELECT ${writingResetAtSql('?')} AS at`, row.kanji_id);
      const manual = writing().manualMemoryOf(row.manual_memory);
      const start = manual && manual.lastReview >= (reset?.at ?? '') ? manual : null;
      const reviews = await txn.getAllAsync(
        `SELECT grade, reviewed_at, hint_used FROM review_log
          WHERE mode = 'writing' AND kanji_id = ? AND reviewed_at > ? ORDER BY reviewed_at, id`,
        row.kanji_id,
        start?.lastReview ?? reset?.at ?? '',
      );
      const options = { ...scheduling, seed: writingSeed(row.kanji_id) };
      let next = null;
      for (const review of reviews) {
        const at = new Date(review.reviewed_at);
        next = scheduleWriting(next?.memory ?? start, review.grade > 0, writingLoggedHard(review.grade, review.hint_used > 0), at, options);
      }
      if (!next || next.box > row.box) {
        next = memoryForBox(row.box, new Date(row.updated_at), next?.memory ?? start, options);
      }
      const oldDue = leitnerDueDate(row.box, row.updated_at);
      const dueDate = next.dueDate < oldDue ? next.dueDate : oldDue;
      await saveProgress(txn, row.kanji_id, { ...next, box: boxForStability(next.memory.stability), dueDate }, row.updated_at);
    }
  });
  return rows.length;
}

module.exports = {
  loggedReviews,
  replayFlashcardsAfterSync,
  rebuildFlashcardMemory,
  replayWritingAfterSync,
  rebuildWritingMemory,
};
