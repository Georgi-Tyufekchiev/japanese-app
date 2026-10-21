import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { isLeitnerBox, kanjiIdFromLiteral, literalFromKanjiId, type ReviewMode } from '@/types/kanji';

import { BACKUP_FORMAT, BACKUP_VERSION, parseBackupSnapshot, type BackupSnapshot } from './backupFormat';
import { getDatabase } from './database';

export interface ImportResult {
  leitner: number;
  srsItems: number;
  reviewLog: number;
  customSentences: number;
  customLists: number;
  /** Literals in the backup that are not in this dictionary (their records were skipped). */
  unknownLiterals: string[];
}

export interface ExportResult {
  fileUri: string;
  snapshot: BackupSnapshot;
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

/** Reads all user data. Kanji ids are code points, so literals are derived without touching the dictionary. */
export async function createUserDataSnapshot(): Promise<BackupSnapshot> {
  const db = getDatabase();
  const [leitner, srsItems, reviewLog, customSentences, lists, listItems] = await Promise.all([
    db.getAllAsync<{ kanji_id: number; box: number; updated_at: string }>(
      'SELECT kanji_id, box, updated_at FROM writing_progress ORDER BY kanji_id',
    ),
    db.getAllAsync<{ kanji_id: number; interval: number; repetition: number; ease_factor: number; due_date: string }>(
      'SELECT kanji_id, interval, repetition, ease_factor, due_date FROM srs_items ORDER BY id',
    ),
    db.getAllAsync<{
      kanji_id: number;
      mode: ReviewMode;
      grade: number;
      reviewed_at: string;
      duration_ms: number | null;
      hint_used: number;
    }>('SELECT kanji_id, mode, grade, reviewed_at, duration_ms, hint_used FROM review_log ORDER BY id'),
    db.getAllAsync<{ kanji_id: number; sentence_ja: string; sentence_en: string; created_at: string; updated_at: string }>(
      'SELECT kanji_id, sentence_ja, sentence_en, created_at, updated_at FROM custom_sentences ORDER BY id',
    ),
    db.getAllAsync<{ id: number; name: string; created_at: string }>(
      'SELECT id, name, created_at FROM custom_lists ORDER BY id',
    ),
    db.getAllAsync<{ list_id: number; kanji_id: number }>(
      'SELECT list_id, kanji_id FROM kanji_list_items ORDER BY added_at, rowid',
    ),
  ]);

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    leitner: leitner.flatMap((r) =>
      isLeitnerBox(r.box) ? [{ literal: literalFromKanjiId(r.kanji_id), box: r.box, updatedAt: r.updated_at }] : [],
    ),
    srsItems: srsItems.map((r) => ({
      literal: literalFromKanjiId(r.kanji_id),
      interval: r.interval,
      repetition: r.repetition,
      easeFactor: r.ease_factor,
      dueDate: r.due_date,
    })),
    reviewLog: reviewLog.map((r) => ({
      literal: literalFromKanjiId(r.kanji_id),
      mode: r.mode,
      grade: r.grade,
      reviewedAt: r.reviewed_at,
      durationMs: r.duration_ms,
      hintUsed: r.hint_used === 1,
    })),
    customSentences: customSentences.map((r) => ({
      literal: literalFromKanjiId(r.kanji_id),
      sentenceJa: r.sentence_ja,
      sentenceEn: r.sentence_en,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
    customLists: lists.map((list) => ({
      name: list.name,
      createdAt: list.created_at,
      kanji: listItems.filter((item) => item.list_id === list.id).map((item) => literalFromKanjiId(item.kanji_id)),
    })),
  };
}

/** Writes the user's progress to a JSON file and opens the iOS Share Sheet (Save to Files / iCloud Drive). */
export async function exportUserDataToJson(): Promise<ExportResult> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');

  const snapshot = await createUserDataSnapshot();
  const stamp = snapshot.exportedAt.slice(0, 19).replace(/[:T]/g, '-');
  const file = new File(Paths.cache, `kanjiapp-backup-${stamp}.json`);
  file.create({ overwrite: true });
  await file.write(JSON.stringify(snapshot, null, 2));

  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Save KanjiApp backup',
  });
  return { fileUri: file.uri, snapshot };
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

/**
 * Replaces all user data with a backup. The restore runs in one exclusive transaction:
 * a backup that fails validation or insertion changes nothing.
 */
export async function importUserDataFromJson(jsonString: string): Promise<ImportResult> {
  const snapshot = parseBackupSnapshot(jsonString);
  const db = getDatabase();

  const known = new Set((await db.getAllAsync<{ id: number }>('SELECT id FROM kanji')).map((row) => row.id));
  const unknownLiterals = new Set<string>();
  const resolve = (literal: string): number | null => {
    const id = kanjiIdFromLiteral(literal);
    if (known.has(id)) return id;
    unknownLiterals.add(literal);
    return null;
  };

  const result: ImportResult = {
    leitner: 0,
    srsItems: 0,
    reviewLog: 0,
    customSentences: 0,
    customLists: 0,
    unknownLiterals: [],
  };

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.execAsync(`
      DELETE FROM kanji_list_items;
      DELETE FROM custom_lists;
      DELETE FROM custom_sentences;
      DELETE FROM review_log;
      DELETE FROM srs_items;
      DELETE FROM writing_progress;
    `);

    for (const entry of snapshot.leitner) {
      const id = resolve(entry.literal);
      if (id === null) continue;
      await txn.runAsync(
        'INSERT OR REPLACE INTO writing_progress (kanji_id, box, updated_at) VALUES (?, ?, ?)',
        id,
        entry.box,
        entry.updatedAt,
      );
      result.leitner += 1;
    }

    for (const item of snapshot.srsItems) {
      const id = resolve(item.literal);
      if (id === null) continue;
      await txn.runAsync(
        `INSERT OR REPLACE INTO srs_items (kanji_id, interval, repetition, ease_factor, due_date)
         VALUES (?, ?, ?, ?, ?)`,
        id,
        Math.round(item.interval),
        Math.round(item.repetition),
        item.easeFactor,
        item.dueDate,
      );
      result.srsItems += 1;
    }

    for (const entry of snapshot.reviewLog) {
      const id = resolve(entry.literal);
      if (id === null) continue;
      await txn.runAsync(
        `INSERT INTO review_log (kanji_id, mode, grade, reviewed_at, duration_ms, hint_used)
         VALUES (?, ?, ?, ?, ?, ?)`,
        id,
        entry.mode,
        Math.round(entry.grade),
        entry.reviewedAt,
        entry.durationMs,
        entry.hintUsed ? 1 : 0,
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
      for (const literal of list.kanji) {
        const id = resolve(literal);
        if (id === null) continue;
        await txn.runAsync(
          'INSERT OR IGNORE INTO kanji_list_items (list_id, kanji_id, added_at) VALUES (?, ?, ?)',
          listId,
          id,
          list.createdAt,
        );
      }
      result.customLists += 1;
    }
  });

  result.unknownLiterals = [...unknownLiterals];
  return result;
}

/** Opens the iOS document picker and restores the chosen backup. Returns null if the user cancels. */
export async function pickAndImportBackup(): Promise<ImportResult | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json'] });
  if (picked.canceled) return null;
  return importUserDataFromJson(await picked.result.text());
}
