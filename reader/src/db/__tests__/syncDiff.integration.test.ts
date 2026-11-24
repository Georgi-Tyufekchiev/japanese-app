import { afterAll, describe, expect, it } from 'vitest';

import { createUserDataSnapshot, importUserDataSnapshot } from '@/services/db/backup';
import type { BackupSnapshot } from '@/services/db/backupFormat';
import { setDatabase } from '@/services/db/connection';
import { recordFlashcardReview } from '@/services/db/flashcards';
import { addMyWords } from '@/services/db/myWords';
import { saveKanjiNote } from '@/services/db/queries';
import { mergeAndApply } from '@/services/db/syncApply';
import { recordWritingReview } from '@/services/db/writing';

import { engineDatabase } from '../engine';
import { openTestConnection } from './wasmSupport';

// A sync on the reader's SQLite WebAssembly (docs/sync.md, "How it works"): stored as a difference, it ends where the
// full rewrite does, with a handful of rows written. KanjiApp's syncDiff.integration.test.js is the thorough check.
describe('a sync on sqlite-wasm', () => {
  afterAll(() => setDatabase(null));

  const NOW = new Date('2026-11-20T10:00:00.000Z');
  const id = (literal: string) => literal.codePointAt(0)!;

  /** A connection holding `snapshot`, its memories taken as their logs' replay (as after a sync). */
  async function deviceWith(snapshot: BackupSnapshot) {
    const connection = await openTestConnection();
    const db = engineDatabase(connection.engine);
    setDatabase(db);
    await importUserDataSnapshot(snapshot);
    await db.execAsync("DELETE FROM device_state WHERE key = 'replayAllOnSync'");
    return { connection, db };
  }

  /** Every row of the user tables (each table's own row ids aside) as quoted values. */
  async function rows(db: ReturnType<typeof engineDatabase>) {
    const out: Record<string, string[]> = {};
    for (const table of ['writing_progress', 'srs_cards', 'review_log', 'kanji_notes', 'my_words', 'sync_tombstones', 'settings']) {
      const columns = (await db.getAllAsync<{ name: string }>(`PRAGMA main.table_info(${table})`)).map((c) => c.name).filter((c) => c !== 'id');
      const found = await db.getAllAsync<{ row: string }>(`SELECT ${columns.map((c) => `quote("${c}")`).join(" || '|' || ")} AS row FROM ${table}`);
      out[table] = found.map((r) => r.row).sort();
    }
    return out;
  }

  it('stores only what changed and ends as the full rewrite', async () => {
    // The shared start.
    const first = await openTestConnection();
    setDatabase(engineDatabase(first.engine));
    const word = (await engineDatabase(first.engine).getFirstAsync<{ id: number }>('SELECT id FROM words WHERE common = 1 ORDER BY id LIMIT 1'))!.id;
    for (const [i, literal] of [...'日月火水木'].entries()) {
      await recordWritingReview(id(literal), true, { now: new Date(NOW.getTime() - (10 - i) * 86_400_000).toISOString() });
      await recordFlashcardReview('kanji', id(literal), 'good', { now: new Date(NOW.getTime() - (10 - i) * 86_400_000) });
    }
    await addMyWords([word], NOW);
    const start = await createUserDataSnapshot();

    // The other device adds a few reviews and a note.
    await recordWritingReview(id('日'), false, { now: NOW.toISOString() });
    await recordFlashcardReview('kanji', id('月'), 'easy', { now: NOW });
    await saveKanjiNote(id('火'), 'fire');
    const remote = await createUserDataSnapshot();

    const replaced = await deviceWith(start);
    await mergeAndApply(remote, { store: 'replace', now: NOW });
    const replacedSnapshot = await createUserDataSnapshot();

    const diffed = await deviceWith(start);
    const before = Number(diffed.connection.sqlite.capi.sqlite3_total_changes(diffed.connection.user));
    await mergeAndApply(remote, { store: 'diff', fallback: false, now: NOW });
    const written = Number(diffed.connection.sqlite.capi.sqlite3_total_changes(diffed.connection.user)) - before;
    const diffedSnapshot = await createUserDataSnapshot();

    expect({ ...diffedSnapshot, exportedAt: null }).toEqual({ ...replacedSnapshot, exportedAt: null });
    expect(await rows(diffed.db)).toEqual(await rows(replaced.db));
    expect(diffedSnapshot.kanjiNotes.map((n) => n.note)).toEqual(['fire']);
    expect(written).toBeLessThan(15);
  });
});
