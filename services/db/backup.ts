import { isLeitnerBox, kanjiIdFromLiteral, literalFromKanjiId, type ReviewMode } from '@/types/kanji';
import type { CardKind } from '@/types/review';
import { listNameKey, mapSettingListRefs, namedRef, type NamedList } from '@/utils/listRefs';

import { getDailyResults } from './daily';
import { getAllLessonNotes } from './lessonNotes';
import { PRACTICE_LOG_ORDER, toPracticeLogEntry, type PracticeLogRow } from './practiceLog';
import { getSavedLines } from './savedLines';
import { BACKUP_FORMAT, BACKUP_VERSION, parseBackupSnapshot, snapshotHasLearnerData, type BackupSnapshot } from './backupFormat';
import { insertRowsInBulk } from './bulkInsert';
import { getDatabase } from './connection';
import type { Database } from './dbTypes';
import { DictionaryRefs } from './dictionaryRefs';
import { setLastBackupAtIn } from './deviceState';
import { addPaidAnswersIn, allPaidAnswers } from './explanations';
import { addLikedLinesIn, getLikedLines } from './likedLines';
import { addSongClipsIn, allSongClips } from './songClips';
import { allPortableTranslationDecisions } from './translationDecisions';
import { rebuildFlashcardMemoryIn, replayFlashcardsIn } from './flashcards';
import { MARK_MEMORIES_TO_REPLAY_SQL } from './memoryReplay';
import { addListWordsToMyWordsIn } from './myWords';
import { DEVICE_LOCAL_SETTINGS, inMergeOrder } from './syncMerge';
import { snapshotRows, TABLE_COLUMNS, type RefResolver, type Row } from './userTables';
import { manualMemoryOf, rebuildWritingMemoryIn } from './writing';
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
  lessonNotes: number;
  practiceLog: number;
  /** Literals in the backup that are not in this dictionary (their records were skipped). */
  unknownLiterals: string[];
  /** Word ids in the backup that are not in this dictionary (their cards and reviews were skipped). */
  unknownWords: number;
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

/** What a backup file or a safety copy holds: the user data, and what no sync carries (the AI's answers, liked lines, the videos on songs). */
export async function createBackup(): Promise<BackupSnapshot> {
  return { ...(await createUserDataSnapshot()), ...(await allPaidAnswers()), likedLines: await getLikedLines(), ...(await allSongClips()) };
}

/** Reads all user data. Kanji ids are code points, so literals are derived without touching the dictionary. */
export async function createUserDataSnapshot(): Promise<BackupSnapshot> {
  return (await readUserData(getDatabase())).snapshot;
}

/** Restore guard using the rows that can actually be inserted with this device's dictionary. */
export async function restoreSnapshotWouldWipe(incoming: BackupSnapshot, local: BackupSnapshot): Promise<boolean> {
  if (!snapshotHasLearnerData(local)) return false;
  const refs = new DictionaryRefs();
  await refs.check(getDatabase(), [incoming]);
  const rows = snapshotRows(incoming, refs);
  const hasRestorableLearnerData = Object.entries(rows).some(([table, entries]) =>
    table !== 'lesson_notes' && table !== 'settings' && table !== 'sync_tombstones' && entries.length > 0,
  );
  return !hasRestorableLearnerData;
}

/**
 * The user data as stored, beside the snapshot made of it, for a sync's diff (`syncDiff.ts`): the rows of the tables
 * whose snapshot drops something a restore would rewrite (row ids, a memory with a column missing, a setting naming a
 * list by id), in `TABLE_COLUMNS` order. The settings that stay per device are left out.
 */
export interface StoredUserData {
  writing: Row[];
  cards: Row[];
  reviews: { id: number; row: Row }[];
  sentences: { id: number; row: Row }[];
  practice: { id: number; row: Row }[];
  settings: Row[];
  lists: { id: number; name: string; createdAt: string; namedAt: string | null; kanji: Row[]; words: Row[] }[];
}

/** `createUserDataSnapshot`'s reads (the same statements), with the rows as stored. */
export async function readUserData(db: Database): Promise<{ snapshot: BackupSnapshot; stored: StoredUserData }> {
  const [
    leitner,
    srsCards,
    reviewLog,
    customSentences,
    lists,
    listItems,
    settings,
    notes,
    history,
    listWords,
    myWords,
    wordStates,
    tombstones,
    savedLines,
    dailyResults,
    lessonNotes,
    practiceLog,
    translationDecisions,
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
      id: number;
      kanji_id: number | null;
      word_id: number | null;
      mode: ReviewMode;
      grade: number;
      reviewed_at: string;
      duration_ms: number | null;
      hint_used: number;
      practice: number;
      style: string | null;
    }>(
      'SELECT id, kanji_id, word_id, mode, grade, reviewed_at, duration_ms, hint_used, practice, style FROM review_log ORDER BY id',
    ),
    db.getAllAsync<{
      id: number;
      kanji_id: number;
      sentence_ja: string;
      sentence_en: string;
      created_at: string;
      updated_at: string;
    }>('SELECT id, kanji_id, sentence_ja, sentence_en, created_at, updated_at FROM custom_sentences ORDER BY id'),
    db.getAllAsync<{ id: number; name: string; created_at: string; named_at: string | null }>(
      'SELECT id, name, created_at, named_at FROM custom_lists ORDER BY id',
    ),
    db.getAllAsync<{ list_id: number; kanji_id: number; added_at: string }>(
      'SELECT list_id, kanji_id, added_at FROM kanji_list_items ORDER BY added_at, rowid',
    ),
    // Each area's value and when it changed, in one statement.
    db.getAllAsync<{ key: string; value: string; updated_at: string | null }>('SELECT key, value, updated_at FROM settings ORDER BY key'),
    // Both note types share the same shape. Read them together to keep the sync round-trip budget.
    db.getAllAsync<{ kind: number; id: number; note: string; updated_at: string }>(
      `SELECT 0 AS kind, kanji_id AS id, note, updated_at FROM kanji_notes
       UNION ALL SELECT 1, word_id, note, updated_at FROM word_notes ORDER BY kind, id`,
    ),
    db.getAllAsync<{ text: string; created_at: string; viewed_at: string }>(
      'SELECT text, created_at, viewed_at FROM breakdown_history ORDER BY viewed_at DESC, id DESC',
    ),
    db.getAllAsync<{ list_id: number; word_id: number; added_at: string }>(
      'SELECT list_id, word_id, added_at FROM word_list_items ORDER BY added_at, rowid',
    ),
    db.getAllAsync<{ word_id: number; added_at: string }>(
      'SELECT word_id, added_at FROM my_words ORDER BY added_at, word_id',
    ),
    db.getAllAsync<{
      word_id: number;
      state: 'known' | 'unknown';
      updated_at: string;
    }>('SELECT word_id, state, updated_at FROM word_states ORDER BY word_id'),
    // The key as hex: a driver would cut a key at a NUL, which keys made before migration 23 may still hold (tombstones.ts).
    db.getAllAsync<{ entity: string; key_hex: string; deleted_at: string }>(
      'SELECT entity, hex(key) AS key_hex, deleted_at FROM sync_tombstones ORDER BY entity, key',
    ),
    getSavedLines(),
    getDailyResults(),
    getAllLessonNotes(),
    db.getAllAsync<PracticeLogRow & { id: number }>(
      `SELECT id, format, word_id, kanji_id, pattern_id, correct, answered_at FROM practice_log ${PRACTICE_LOG_ORDER}`,
    ),
    allPortableTranslationDecisions(db),
  ]);

  // Each list's items in one pass over them (filtering them once per list was quadratic).
  const byList = <T extends { list_id: number }>(items: readonly T[]) => {
    const grouped = new Map<number, T[]>();
    for (const item of items) {
      const group = grouped.get(item.list_id);
      if (group) group.push(item);
      else grouped.set(item.list_id, [item]);
    }
    return grouped;
  };
  const kanjiByList = byList(listItems);
  const wordsByList = byList(listWords);
  const rowOf = <T extends object>(row: T, columns: readonly (keyof T)[]): Row => columns.map((c) => row[c] as Row[number]);

  const stored: StoredUserData = {
    writing: leitner.map((r) => rowOf(r, TABLE_COLUMNS.writing_progress)),
    cards: srsCards.map((r) => rowOf(r, TABLE_COLUMNS.srs_cards)),
    reviews: reviewLog.map((r) => ({ id: r.id, row: rowOf(r, TABLE_COLUMNS.review_log) })),
    sentences: customSentences.map((r) => ({ id: r.id, row: rowOf(r, TABLE_COLUMNS.custom_sentences) })),
    practice: practiceLog.map((r) => ({ id: r.id, row: rowOf(r, TABLE_COLUMNS.practice_log) })),
    settings: settings.filter((r) => !DEVICE_LOCAL_SETTINGS.includes(r.key)).map((r) => [r.key, r.value, r.updated_at]),
    lists: lists.map((list) => ({
      id: list.id,
      name: list.name,
      createdAt: list.created_at,
      namedAt: list.named_at,
      kanji: (kanjiByList.get(list.id) ?? []).map((item) => [item.kanji_id, item.added_at]),
      words: (wordsByList.get(list.id) ?? []).map((item) => [item.word_id, item.added_at]),
    })),
  };

  const snapshot: BackupSnapshot = {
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
      const kanji = kanjiByList.get(list.id) ?? [];
      const words = wordsByList.get(list.id) ?? [];
      return {
        name: list.name,
        createdAt: list.created_at,
        namedAt: list.named_at ?? list.created_at,
        kanji: kanji.map((item) => literalFromKanjiId(item.kanji_id)),
        words: words.map((item) => item.word_id),
        kanjiAddedAt: kanji.map((item) => item.added_at),
        wordsAddedAt: words.map((item) => item.added_at),
      };
    }),
    kanjiNotes: notes.filter((r) => r.kind === 0).map((r) => ({
      literal: literalFromKanjiId(r.id),
      note: r.note,
      updatedAt: r.updated_at,
    })),
    wordNotes: notes.filter((r) => r.kind === 1).map((r) => ({
      wordId: r.id,
      note: r.note,
      updatedAt: r.updated_at,
    })),
    breakdownHistory: history.map((r) => ({
      text: r.text,
      createdAt: r.created_at,
      viewedAt: r.viewed_at,
    })),
    myWords: myWords.map((r) => ({ wordId: r.word_id, addedAt: r.added_at })),
    wordStates: wordStates.map((r) => ({
      wordId: r.word_id,
      state: r.state,
      updatedAt: r.updated_at,
    })),
    settingsUpdatedAt: Object.fromEntries(
      settings.flatMap((row) => (row.updated_at ? [[row.key, row.updated_at] as const] : [])),
    ),
    tombstones: tombstones.map((r) => ({
      entity: r.entity,
      key: utf8FromHex(r.key_hex),
      deletedAt: r.deleted_at,
    })),
    minedSentences: savedLines,
    dailyResults,
    lessonNotes,
    practiceLog: practiceLog.map(toPracticeLogEntry),
    translationDecisions: translationDecisions.map((d) => ({ key: d.key, revision: d.revision, parentRevision: d.parent_revision,
      kind: d.kind, text: d.text, basis: d.basis, dismissed: d.dismissed,
      conflict: d.conflict === 1, alternative: d.alternative })),
    settings: withNamedLists(
      Object.fromEntries(
        settings.flatMap((row) => {
          try {
            return [[row.key, JSON.parse(row.value) as unknown]];
          } catch {
            return [];
          }
        }),
      ),
      lists,
    ),
  };
  return { snapshot: inMergeOrder(snapshot), stored };
}

/** Text from SQLite's `hex()` of it (UTF-8), NULs included. */
function utf8FromHex(hex: string): string {
  return decodeURIComponent(hex.replace(/../g, '%$&'));
}

/**
 * Settings as a backup or sync carries them: a list an older setting points at by id is named instead (ids are this
 * device's and change on every restore; the snapshot's lists have names only).
 */
function withNamedLists(settings: Record<string, unknown>, lists: readonly NamedList[]): Record<string, unknown> {
  return { ...settings, ...mapSettingListRefs(settings, (ref) => namedRef(ref, lists)) };
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

/**
 * Replaces all user data with a backup (the AI's answers aside: they are added), in one transaction: a backup that fails validation or insertion
 * changes nothing. `fromSync` is for a merged snapshot from the other device
 * (services/sync.ts): memories are worked out afterwards from the merged log by the sync itself, and the
 * backup reminder keeps its date (a sync is not a backup). The settings that belong to this device
 * (`DEVICE_LOCAL_SETTINGS`: its voice, its sync) stay as they are, as in a sync.
 */
export async function importUserDataFromJson(jsonString: string, options: ImportOptions = {}): Promise<ImportResult> {
  return importUserDataSnapshot(parseBackupSnapshot(jsonString), options);
}

export interface ImportOptions {
  fromSync?: boolean;
  /** A destructive restore must not discard progress made while saving the safety copy. */
  expectedLocal?: BackupSnapshot;
  /** Sync fallback work that must succeed before the replacement can commit. */
  afterReplace?: (txn: Database) => Promise<void>;
  /** A sync: what to store is this function of the local data, read inside the transaction right before it is
   * replaced, so nothing written meanwhile is lost (services/db/syncApply.ts). */
  mergeWithLocal?: (local: BackupSnapshot) => BackupSnapshot;
}

/** `importUserDataFromJson` for a snapshot already checked (`parseBackupSnapshot` / `parseBackupData`): no JSON again. */
export async function importUserDataSnapshot(
  parsed: BackupSnapshot,
  { fromSync = false, mergeWithLocal, afterReplace, expectedLocal }: ImportOptions = {},
): Promise<ImportResult> {
  let snapshot = parsed;
  const db = getDatabase();

  // The dictionary's kanji and word ids, in one statement.
  const ids = await db.getAllAsync<{ word: number; id: number }>(
    'SELECT 0 AS word, id FROM kanji UNION ALL SELECT 1 AS word, id FROM words',
  );
  const known = new Set(ids.filter((row) => row.word === 0).map((row) => row.id));
  const unknownLiterals = new Set<string>();
  const knownWords = new Set(ids.filter((row) => row.word === 1).map((row) => row.id));
  const unknownWords = new Set<number>();
  const refs: RefResolver = {
    kanji: (literal) => {
      const id = kanjiIdFromLiteral(literal);
      if (known.has(id)) return id;
      unknownLiterals.add(literal);
      return null;
    },
    word: (wordId) => {
      if (knownWords.has(wordId)) return wordId;
      unknownWords.add(wordId);
      return null;
    },
  };

  let result!: ImportResult;

  await runInTransactionAsync(db, async (txn) => {
    if (expectedLocal) {
      const current = (await readUserData(txn)).snapshot;
      current.exportedAt = expectedLocal.exportedAt;
      if (JSON.stringify(current) !== JSON.stringify(expectedLocal)) {
        throw new Error('Your progress changed during restore. Nothing was replaced. Please try again.');
      }
    }
    if (mergeWithLocal) snapshot = mergeWithLocal(await createUserDataSnapshot());
    // A restore's memories are the backup's, not what this device's replay would give (the writing ones are not replayed
    // below): the next sync replays every one (services/db/memoryReplay.ts).
    const rows = snapshotRows(snapshot, refs);
    if (rows.translation_decisions.length) {
      // Only a matching revision can keep a device's historical source. Never export the source.
      const prior = await txn.getAllAsync<{ key: string; revision: string; original: string }>(
        'SELECT key, revision, original FROM translation_decisions WHERE original IS NOT NULL',
      );
      const sources = new Map(prior.map((r) => [r.key, r]));
      const columns = TABLE_COLUMNS.translation_decisions;
      for (const row of rows.translation_decisions) {
        const saved = sources.get(String(row[columns.indexOf('key')]));
        if (saved && saved.revision === row[columns.indexOf('revision')]) row[columns.indexOf('original')] = saved.original;
      }
    }
    result = {
      leitner: rows.writing_progress.length,
      srsCards: rows.srs_cards.length,
      reviewLog: rows.review_log.length,
      customSentences: rows.custom_sentences.length,
      customLists: rows.lists.length,
      kanjiNotes: rows.kanji_notes.length,
      wordNotes: rows.word_notes.length,
      breakdownHistory: rows.breakdown_history.length,
      myWords: rows.my_words.length,
      wordStates: rows.word_states.length,
      minedSentences: rows.mined_sentences.length,
      dailyResults: rows.daily_results.length,
      lessonNotes: rows.lesson_notes.length,
      practiceLog: rows.practice_log.length,
      unknownLiterals: [],
      unknownWords: 0,
    };
    // A list that is here already keeps its id (matched by name in any case, as sync matches lists), so ids held by
    // screens and routes stay valid across a sync or restore; other lists get new ones.
    const localIds = new Map<string, number>();
    for (const list of await txn.getAllAsync<NamedList>('SELECT id, name FROM custom_lists ORDER BY id')) {
      if (!localIds.has(listNameKey(list.name))) localIds.set(listNameKey(list.name), list.id);
    }
    await txn.execAsync(`
      DELETE FROM kanji_list_items;
      DELETE FROM word_list_items;
      DELETE FROM custom_lists;
      DELETE FROM custom_sentences;
      DELETE FROM review_log;
      DELETE FROM srs_cards;
      DELETE FROM writing_progress;
      DELETE FROM kanji_notes;
      DELETE FROM word_notes;
      DELETE FROM breakdown_history;
      DELETE FROM my_words;
      DELETE FROM word_states;
      DELETE FROM sync_tombstones;
      DELETE FROM mined_sentences;
      DELETE FROM daily_results;
      DELETE FROM lesson_notes;
      DELETE FROM practice_log;
      ${snapshot.translationDecisions === undefined ? '' : 'DELETE FROM translation_decision_history; DELETE FROM translation_decisions;'}
      DELETE FROM settings WHERE key NOT IN (${DEVICE_LOCAL_SETTINGS.map((key) => `'${key}'`).join(', ')});
      ${fromSync ? '' : MARK_MEMORIES_TO_REPLAY_SQL}
    `);

    const bulk = (verb: Parameters<typeof insertRowsInBulk>[1], table: keyof typeof TABLE_COLUMNS) =>
      insertRowsInBulk(txn, verb, table, TABLE_COLUMNS[table], rows[table]);
    await bulk('INSERT OR REPLACE', 'writing_progress');
    await bulk('INSERT OR REPLACE', 'srs_cards');
    await bulk('INSERT', 'review_log');
    await bulk('INSERT', 'custom_sentences');

    for (const list of rows.lists) {
      // One statement per list (its id is needed: the local one, else a new one; AUTOINCREMENT never hands out an
      // old id), its items in bulk. Each local id is taken once.
      const key = listNameKey(list.name);
      const keepId = localIds.get(key) ?? null;
      localIds.delete(key);
      const { lastInsertRowId: listId } = await txn.runAsync(
        'INSERT INTO custom_lists (id, name, created_at, named_at) VALUES (?, ?, ?, ?)',
        keepId,
        list.name,
        list.createdAt,
        list.namedAt,
      );
      const items = (refs: readonly Row[]) => refs.map(([id, addedAt]) => [listId, id, addedAt]);
      await insertRowsInBulk(txn, 'INSERT OR IGNORE', 'kanji_list_items', ['list_id', 'kanji_id', 'added_at'], items(list.kanji));
      await insertRowsInBulk(txn, 'INSERT OR IGNORE', 'word_list_items', ['list_id', 'word_id', 'added_at'], items(list.words));
    }

    await bulk('INSERT OR REPLACE', 'kanji_notes');
    await bulk('INSERT OR REPLACE', 'word_notes');
    await bulk('INSERT OR IGNORE', 'breakdown_history');
    await bulk('INSERT OR REPLACE', 'mined_sentences');
    await bulk('INSERT OR REPLACE', 'daily_results');
    await bulk('INSERT OR REPLACE', 'lesson_notes');
    await bulk('INSERT', 'practice_log');
    await bulk('INSERT OR IGNORE', 'my_words');
    await bulk('INSERT OR REPLACE', 'word_states');
    await bulk('INSERT OR REPLACE', 'settings');
    await bulk('INSERT OR REPLACE', 'sync_tombstones');
    if (snapshot.translationDecisions !== undefined) {
      await bulk('INSERT OR REPLACE', 'translation_decisions');
    }

    // Words in the lists join My words, as words put in a list do: a backup from before that rule (or a device that
    // hasn't run the backfill yet) has them only in their lists. One the learner took out stays out (its tombstone).
    await addListWordsToMyWordsIn(txn);
    // Added to what is here, never in its place. A merge adds them itself (`mergeAndApplyWithLocal`).
    if (!fromSync) {
      await addPaidAnswersIn(txn, snapshot);
      await addLikedLinesIn(txn, snapshot.likedLines);
      await addSongClipsIn(txn, snapshot);
      // Older backups may lack scheduling memory. A failed rebuild must roll
      // back the replacement too, including the backup reminder timestamp.
      await rebuildFlashcardMemoryIn(txn);
      await rebuildWritingMemoryIn(txn);
      await replayFlashcardsIn(txn, 'all');
      await setLastBackupAtIn(txn, snapshot.exportedAt);
    }
    await afterReplace?.(txn);
  });

  result.unknownLiterals = [...unknownLiterals];
  result.unknownWords = unknownWords.size;
  return result;
}
