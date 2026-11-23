import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createUserDataSnapshot } from '@/services/db/backup';
import { setDatabase } from '@/services/db/connection';
import { SUPPORTED_DICTIONARY_SCHEMA } from '@/services/db/prepare';
import { getTodayPlan } from '@/services/db/today';
import { runInTransactionAsync } from '@/services/db/transaction';
import { USER_SCHEMA_VERSION } from '@/services/db/userSchema';
import { getKanjiDetails } from '@/services/db/queries';

import { engineDatabase } from '../engine';
import { prepareConnection } from '../open';
import { loadSqlite, openTestConnection } from './wasmSupport';

// Spike S1's checks (docs/pc-reader.md 6.2), kept: the reader's connection on SQLite WebAssembly runs KanjiApp's
// services unchanged against the real dictionary.
describe("the reader's connection", () => {
  let connection: Awaited<ReturnType<typeof openTestConnection>>;

  beforeAll(async () => {
    connection = await openTestConnection();
    setDatabase(engineDatabase(connection.engine));
  });
  afterAll(() => setDatabase(null));

  it('migrates user.db and attaches the dictionary', () => {
    const { engine } = connection;
    expect(engine.first('PRAGMA main.user_version', [])).toEqual({ user_version: USER_SCHEMA_VERSION });
    expect(engine.first('PRAGMA dict.user_version', [])).toEqual({ user_version: SUPPORTED_DICTIONARY_SCHEMA });
    expect(Number(engine.first('SELECT count(*) AS n FROM kanji', [])?.n)).toBeGreaterThan(2000);
  });

  it('has FTS5 and the JSON functions', () => {
    const { engine } = connection;
    expect(Number(engine.first("SELECT count(*) AS n FROM words_fts WHERE words_fts MATCH 'eat'", [])?.n)).toBeGreaterThan(0);
    expect(engine.first("SELECT count(*) AS n FROM json_each('[1,2,3]')", [])).toEqual({ n: 3 });
  });

  it('runs write transactions with the dictionary attached', async () => {
    const db = engineDatabase(connection.engine);
    await runInTransactionAsync(db, (txn) =>
      txn.runAsync("INSERT INTO settings (key, value) VALUES ('test', '{}') ON CONFLICT(key) DO NOTHING"),
    );
    expect(await db.getFirstAsync('SELECT key FROM settings WHERE key = ?', 'test')).toEqual({ key: 'test' });
  });

  it("runs KanjiApp's services: today, kanji, snapshot", async () => {
    const plan = await getTodayPlan(new Date());
    expect(plan.done).toEqual({ writing: 0, flashcards: 0, practice: 0 });
    expect((await getKanjiDetails('食'))?.strokePaths.length).toBe(9);
    expect((await createUserDataSnapshot()).reviewLog).toEqual([]);
  });

  it('refuses a dictionary built for another schema, with the phone\'s message', async () => {
    const sqlite = await loadSqlite();
    const other = new sqlite.oo1.DB(':memory:', 'c');
    other.exec('PRAGMA user_version = 1; CREATE TABLE kanji (id INTEGER)');
    const bytes = sqlite.capi.sqlite3_js_db_export(other);
    const user = new sqlite.oo1.DB(':memory:', 'c');
    await expect(prepareConnection(sqlite, user, bytes)).rejects.toThrow(/Dictionary schema v1 is not supported/);
  });
});
