import { isLeitnerBox, kanjiIdFromLiteral, literalFromKanjiId, type ReviewMode } from '@/types/kanji';
import type { CardKind } from '@/types/review';

import { getDailyResults } from './daily';
import { getSavedLines } from './savedLines';
import { BACKUP_FORMAT, BACKUP_VERSION, parseBackupSnapshot, type BackupSnapshot } from './backupFormat';
import { getDatabase } from './connection';
import { rebuildFlashcardMemory, replayFlashcardsAfterSync } from './flashcards';
import { updateUiSettings } from './settings';
import { manualMemoryOf, rebuildWritingMemory } from './writing';
import { runInTransactionAsync } from './transaction';

export interface ImportResult {
  leitner: number;
  srsCards: number;
  reviewLog: number;
  customSentences: number;
  customLists: number;
  kanjiNotes: number;
  wordNotes: number;
  breakdownHistory: number;
  myWords: number;
  wordStates: number;
  minedSentences: number;
  dailyResults: number;
  /** Literals in the backup that are not in this dictionary (their records were skipped). */
  unknownLiterals: string[];
  /** Word ids in the backup that are not in this dictionary (their cards and reviews were skipped). */
  unknownWords: number;
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

/** Reads all user data. Kanji ids are code points, so literals are derived without touching the dictionary. */
export async function createUserDataSnapshot(): Promise<BackupSnapshot> {
  const db = getDatabase();
  const [
    leitner,
    srsCards,
    reviewLog,
    customSentences,
    lists,
    listItems,
    settings,
    notes,
    wordNotes,
    history,
    listWords,
    myWords,
    wordStates,
    settingTimes,
    tombstones,
    savedLines,
    dailyResults,
  ] = await Promise.all([
    db.getAllAsync<{
      kanji_id: number;
      box: number;
      updated_at: string;
      stability: number | null;
      difficulty: number | null;
      state: number | null;
      reps: number;
      lapses: number;
      last_review: string | null;
      due_date: string | null;
      manual_memory: string | null;
    }>('SELECT * FROM writing_progress ORDER BY kanji_id'),
    db.getAllAsync<{
      kind: CardKind;
      ref_id: number;
      repetition: number;
      interval: number;
      ease_factor: number;
      due_date: string;
      lapses: number;
      created_at: string;
      last_reviewed_at: string | null;
      stability: number | null;
      difficulty: number | null;
      state: number | null;
    }>('SELECT * FROM srs_cards ORDER BY id'),
    db.getAllAsync<{
      kanji_id: number | null;
      word_id: number | null;
      mode: ReviewMode;
      grade: number;
      reviewed_at: string;
      duration_ms: number | null;
      hint_used: number;
      practice: number;
      style: string | null;
    }>('SELECT kanji_id, word_id, mode, grade, reviewed_at, duration_ms, hint_used, practice, style FROM review_log ORDER BY id'),
    db.getAllAsync<{ kanji_id: number; sentence_ja: string; sentence_en: string; created_at: string; updated_at: string }>(
      'SELECT kanji_id, sentence_ja, sentence_en, created_at, updated_at FROM custom_sentences ORDER BY id',
    ),
    db.getAllAsync<{ id: number; name: string; created_at: string }>(
      'SELECT id, name, created_at FROM custom_lists ORDER BY id',
    ),
    db.getAllAsync<{ list_id: number; kanji_id: number; added_at: string }>(
      'SELECT list_id, kanji_id, added_at FROM kanji_list_items ORDER BY added_at, rowid',
    ),
    db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings ORDER BY key'),
    db.getAllAsync<{ kanji_id: number; note: string; updated_at: string }>(
      'SELECT kanji_id, note, updated_at FROM kanji_notes ORDER BY kanji_id',
    ),
    db.getAllAsync<{ word_id: number; note: string; updated_at: string }>(
      'SELECT word_id, note, updated_at FROM word_notes ORDER BY word_id',
    ),
    db.getAllAsync<{ text: string; created_at: string; viewed_at: string }>(
      'SELECT text, created_at, viewed_at FROM breakdown_history ORDER BY viewed_at DESC, id DESC',
    ),
    db.getAllAsync<{ list_id: number; word_id: number; added_at: string }>(
      'SELECT list_id, word_id, added_at FROM word_list_items ORDER BY added_at, rowid',
    ),
    db.getAllAsync<{ word_id: number; added_at: string }>('SELECT word_id, added_at FROM my_words ORDER BY added_at, word_id'),
    db.getAllAsync<{ word_id: number; state: 'known' | 'unknown'; updated_at: string }>(
      'SELECT word_id, state, updated_at FROM word_states ORDER BY word_id',
    ),
    db.getAllAsync<{ key: string; updated_at: string | null }>('SELECT key, updated_at FROM settings ORDER BY key'),
    db.getAllAsync<{ entity: string; key: string; deleted_at: string }>(
      'SELECT entity, key, deleted_at FROM sync_tombstones ORDER BY entity, key',
    ),
    getSavedLines(),
    getDailyResults(),
  ]);

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    leitner: leitner.flatMap((r) =>
      isLeitnerBox(r.box)
        ? [
            {
              literal: literalFromKanjiId(r.kanji_id),
              box: r.box,
              updatedAt: r.updated_at,
              memory:
                r.stability !== null && r.difficulty !== null && r.state !== null && r.last_review && r.due_date
                  ? {
                      stability: r.stability,
                      difficulty: r.difficulty,
                      state: r.state,
                      reps: r.reps,
                      lapses: r.lapses,
                      lastReview: r.last_review,
                      dueDate: r.due_date,
                    }
                  : null,
              manualMemory: manualMemoryOf(r.manual_memory),
            },
          ]
        : [],
    ),
    srsCards: srsCards.map((r) => ({
      kind: r.kind,
      literal: r.kind === 'kanji' ? literalFromKanjiId(r.ref_id) : null,
      wordId: r.kind !== 'kanji' ? r.ref_id : null,
      repetition: r.repetition,
      interval: r.interval,
      easeFactor: r.ease_factor,
      dueDate: r.due_date,
      lapses: r.lapses,
      createdAt: r.created_at,
      lastReviewedAt: r.last_reviewed_at,
      memory:
        r.stability !== null && r.difficulty !== null && r.state !== null
          ? { stability: r.stability, difficulty: r.difficulty, state: r.state }
          : null,
    })),
    reviewLog: reviewLog.map((r) => ({
      literal: r.kanji_id === null ? null : literalFromKanjiId(r.kanji_id),
      wordId: r.word_id,
      mode: r.mode,
      grade: r.grade,
      reviewedAt: r.reviewed_at,
      durationMs: r.duration_ms,
      hintUsed: r.hint_used === 1,
      practice: r.practice === 1,
      style: r.style,
    })),
    customSentences: customSentences.map((r) => ({
      literal: literalFromKanjiId(r.kanji_id),
      sentenceJa: r.sentence_ja,
      sentenceEn: r.sentence_en,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
    customLists: lists.map((list) => {
      const kanji = listItems.filter((item) => item.list_id === list.id);
      const words = listWords.filter((item) => item.list_id === list.id);
      return {
        name: list.name,
        createdAt: list.created_at,
        kanji: kanji.map((item) => literalFromKanjiId(item.kanji_id)),
        words: words.map((item) => item.word_id),
        kanjiAddedAt: kanji.map((item) => item.added_at),
        wordsAddedAt: words.map((item) => item.added_at),
      };
    }),
    kanjiNotes: notes.map((r) => ({ literal: literalFromKanjiId(r.kanji_id), note: r.note, updatedAt: r.updated_at })),
    wordNotes: wordNotes.map((r) => ({ wordId: r.word_id, note: r.note, updatedAt: r.updated_at })),
    breakdownHistory: history.map((r) => ({ text: r.text, createdAt: r.created_at, viewedAt: r.viewed_at })),
    myWords: myWords.map((r) => ({ wordId: r.word_id, addedAt: r.added_at })),
    wordStates: wordStates.map((r) => ({ wordId: r.word_id, state: r.state, updatedAt: r.updated_at })),
    settingsUpdatedAt: Object.fromEntries(
      settingTimes.flatMap((row) => (row.updated_at ? [[row.key, row.updated_at] as const] : [])),
    ),
    tombstones: tombstones.map((r) => ({ entity: r.entity, key: r.key, deletedAt: r.deleted_at })),
    minedSentences: savedLines,
    dailyResults,
    settings: Object.fromEntries(
      settings.flatMap((row) => {
        try {
          return [[row.key, JSON.parse(row.value) as unknown]];
        } catch {
          return [];
        }
      }),
    ),
  };
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

/**
 * Replaces all user data with a backup, in one transaction: a backup that fails validation or insertion
 * changes nothing. `fromSync` is for a merged snapshot from the other device
 * (services/sync.ts): memories are worked out afterwards from the merged log by the sync itself, and the
 * backup reminder keeps its date (a sync is not a backup).
 */
export async function importUserDataFromJson(
  jsonString: string,
  {
    fromSync = false,
    mergeWithLocal,
  }: {
    fromSync?: boolean;
    /** A sync: what to store is this function of the local data, read inside the transaction right before it is
     * replaced, so nothing written meanwhile is lost (services/db/syncApply.ts). */
    mergeWithLocal?: (local: BackupSnapshot) => BackupSnapshot;
  } = {},
): Promise<ImportResult> {
  let snapshot = parseBackupSnapshot(jsonString);
  const db = getDatabase();

  const known = new Set((await db.getAllAsync<{ id: number }>('SELECT id FROM kanji')).map((row) => row.id));
  const unknownLiterals = new Set<string>();
  const resolve = (literal: string): number | null => {
    const id = kanjiIdFromLiteral(literal);
    if (known.has(id)) return id;
    unknownLiterals.add(literal);
    return null;
  };
  const knownWords = new Set((await db.getAllAsync<{ id: number }>('SELECT id FROM words')).map((row) => row.id));
  const unknownWords = new Set<number>();
  const resolveWord = (wordId: number): number | null => {
    if (knownWords.has(wordId)) return wordId;
    unknownWords.add(wordId);
    return null;
  };
  /** A backed-up reference: kanji literal or word id. */
  const resolveRef = (entry: { literal: string | null; wordId: number | null }) =>
    entry.literal !== null
      ? { kanjiId: resolve(entry.literal), wordId: null }
      : { kanjiId: null, wordId: entry.wordId === null ? null : resolveWord(entry.wordId) };

  const result: ImportResult = {
    leitner: 0,
    srsCards: 0,
    reviewLog: 0,
    customSentences: 0,
    customLists: 0,
    kanjiNotes: 0,
    wordNotes: 0,
    breakdownHistory: 0,
    myWords: 0,
    wordStates: 0,
    minedSentences: 0,
    dailyResults: 0,
    unknownLiterals: [],
    unknownWords: 0,
  };

  await runInTransactionAsync(db, async (txn) => {
    if (mergeWithLocal) snapshot = mergeWithLocal(await createUserDataSnapshot());
    await txn.execAsync(`
      DELETE FROM kanji_list_items;
      DELETE FROM word_list_items;
      DELETE FROM custom_lists;
      DELETE FROM custom_sentences;
      DELETE FROM review_log;
      DELETE FROM srs_cards;
      DELETE FROM writing_progress;
      DELETE FROM settings;
      DELETE FROM kanji_notes;
      DELETE FROM word_notes;
      DELETE FROM breakdown_history;
      DELETE FROM my_words;
      DELETE FROM word_states;
      DELETE FROM sync_tombstones;
      DELETE FROM mined_sentences;
      DELETE FROM daily_results;
    `);

    for (const entry of snapshot.leitner) {
      const id = resolve(entry.literal);
      if (id === null) continue;
      await txn.runAsync(
        `INSERT OR REPLACE INTO writing_progress
           (kanji_id, box, updated_at, stability, difficulty, state, reps, lapses, last_review, due_date, manual_memory)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        entry.box,
        entry.updatedAt,
        entry.memory?.stability ?? null,
        entry.memory?.difficulty ?? null,
        entry.memory?.state ?? null,
        entry.memory?.reps ?? 0,
        entry.memory?.lapses ?? 0,
        entry.memory?.lastReview ?? null,
        entry.memory?.dueDate ?? null,
        entry.manualMemory ? JSON.stringify(entry.manualMemory) : null,
      );
      result.leitner += 1;
    }

    for (const card of snapshot.srsCards) {
      const ref = resolveRef(card);
      const refId = ref.kanjiId ?? ref.wordId;
      if (refId === null) continue;
      await txn.runAsync(
        `INSERT OR REPLACE INTO srs_cards
           (kind, ref_id, repetition, interval, ease_factor, due_date, lapses, created_at, last_reviewed_at,
            stability, difficulty, state)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        card.kind,
        refId,
        Math.round(card.repetition),
        Math.round(card.interval),
        card.easeFactor,
        card.dueDate,
        Math.round(card.lapses),
        card.createdAt,
        card.lastReviewedAt,
        card.memory?.stability ?? null,
        card.memory?.difficulty ?? null,
        card.memory?.state ?? null,
      );
      result.srsCards += 1;
    }

    for (const entry of snapshot.reviewLog) {
      const ref = resolveRef(entry);
      if (ref.kanjiId === null && ref.wordId === null) continue;
      await txn.runAsync(
        `INSERT INTO review_log (kanji_id, word_id, mode, grade, reviewed_at, duration_ms, hint_used, practice, style)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ref.kanjiId,
        ref.wordId,
        entry.mode,
        Math.round(entry.grade),
        entry.reviewedAt,
        entry.durationMs,
        entry.hintUsed ? 1 : 0,
        entry.practice ? 1 : 0,
        entry.style,
      );
      result.reviewLog += 1;
    }

    for (const sentence of snapshot.customSentences) {
      const id = resolve(sentence.literal);
      if (id === null) continue;
      await txn.runAsync(
        'INSERT INTO custom_sentences (kanji_id, sentence_ja, sentence_en, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        id,
        sentence.sentenceJa,
        sentence.sentenceEn,
        sentence.createdAt,
        sentence.updatedAt,
      );
      result.customSentences += 1;
    }

    for (const list of snapshot.customLists) {
      const { lastInsertRowId: listId } = await txn.runAsync(
        'INSERT INTO custom_lists (name, created_at) VALUES (?, ?)',
        list.name,
        list.createdAt,
      );
      for (const [i, literal] of list.kanji.entries()) {
        const id = resolve(literal);
        if (id === null) continue;
        await txn.runAsync(
          'INSERT OR IGNORE INTO kanji_list_items (list_id, kanji_id, added_at) VALUES (?, ?, ?)',
          listId,
          id,
          list.kanjiAddedAt[i] ?? list.createdAt,
        );
      }
      for (const [i, wordId] of list.words.entries()) {
        const id = resolveWord(wordId);
        if (id === null) continue;
        await txn.runAsync(
          'INSERT OR IGNORE INTO word_list_items (list_id, word_id, added_at) VALUES (?, ?, ?)',
          listId,
          id,
          list.wordsAddedAt[i] ?? list.createdAt,
        );
      }
      result.customLists += 1;
    }

    for (const entry of snapshot.kanjiNotes) {
      const id = resolve(entry.literal);
      if (id === null) continue;
      await txn.runAsync(
        'INSERT OR REPLACE INTO kanji_notes (kanji_id, note, updated_at) VALUES (?, ?, ?)',
        id,
        entry.note,
        entry.updatedAt,
      );
      result.kanjiNotes += 1;
    }

    for (const entry of snapshot.wordNotes) {
      const id = resolveWord(entry.wordId);
      if (id === null) continue;
      await txn.runAsync(
        'INSERT OR REPLACE INTO word_notes (word_id, note, updated_at) VALUES (?, ?, ?)',
        id,
        entry.note,
        entry.updatedAt,
      );
      result.wordNotes += 1;
    }

    for (const entry of snapshot.breakdownHistory) {
      await txn.runAsync(
        'INSERT OR IGNORE INTO breakdown_history (text, created_at, viewed_at) VALUES (?, ?, ?)',
        entry.text,
        entry.createdAt,
        entry.viewedAt,
      );
      result.breakdownHistory += 1;
    }

    for (const line of snapshot.minedSentences) {
      // A line stays even if its word isn't in this dictionary: it's the learner's own. It keeps its word id too
      // (ids are stable and nothing references them by key), so a sync with a newer dictionary doesn't lose it.
      const wordId = line.wordId;
      await txn.runAsync(
        `INSERT OR REPLACE INTO mined_sentences
           (key, text, translation, translation_by, card, word_id, source_kind, source_ref, source_title, start_ms, end_ms, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        line.key,
        line.text,
        line.translation,
        line.translationBy,
        line.card,
        wordId,
        line.sourceKind,
        line.sourceRef,
        line.sourceTitle,
        line.startMs,
        line.endMs,
        line.createdAt,
        line.updatedAt,
      );
      result.minedSentences += 1;
    }

    for (const r of snapshot.dailyResults) {
      await txn.runAsync(
        `INSERT OR REPLACE INTO daily_results (game, day, level, solved, score, result, finished_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        r.game,
        r.day,
        r.level,
        r.solved ? 1 : 0,
        r.score === null ? null : Math.round(r.score),
        r.result,
        r.finishedAt,
        r.updatedAt,
      );
      result.dailyResults += 1;
    }

    for (const entry of snapshot.myWords) {
      const id = resolveWord(entry.wordId);
      if (id === null) continue;
      await txn.runAsync('INSERT OR IGNORE INTO my_words (word_id, added_at) VALUES (?, ?)', id, entry.addedAt);
      result.myWords += 1;
    }

    for (const entry of snapshot.wordStates) {
      const id = resolveWord(entry.wordId);
      if (id === null) continue;
      await txn.runAsync(
        'INSERT OR REPLACE INTO word_states (word_id, state, updated_at) VALUES (?, ?, ?)',
        id,
        entry.state,
        entry.updatedAt,
      );
      result.wordStates += 1;
    }

    for (const [key, value] of Object.entries(snapshot.settings)) {
      await txn.runAsync(
        'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
        key,
        JSON.stringify(value),
        snapshot.settingsUpdatedAt[key] ?? null,
      );
    }

    for (const t of snapshot.tombstones) {
      await txn.runAsync(
        'INSERT OR REPLACE INTO sync_tombstones (entity, key, deleted_at) VALUES (?, ?, ?)',
        t.entity,
        t.key,
        t.deletedAt,
      );
    }
  });

  result.unknownLiterals = [...unknownLiterals];
  result.unknownWords = unknownWords.size;
  if (fromSync) return result;
  // Cards from a backup made before FSRS get their memory from the restored review log.
  await rebuildFlashcardMemory();
  await rebuildWritingMemory();
  // The backup's memories may come from an older scheduling rule (services/db/memoryRule.ts): replay them under this
  // one, as a sync would.
  await replayFlashcardsAfterSync();
  // The restored data is as of that backup, so the reminder counts from it.
  await updateUiSettings({ lastBackupAt: snapshot.exportedAt });
  return result;
}
