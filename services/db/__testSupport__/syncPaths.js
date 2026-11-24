/**
 * The two ways a sync can store a merge, run side by side (services/db/syncApply.ts): `diff` (only what changed, the
 * default) and `replace` (every user table rewritten and every memory replayed, as a restore does). `checkedMergeAndApply`
 * copies the device's database, applies the same remote snapshot both ways and fails unless the two end the same: the
 * snapshot (`createUserDataSnapshot`) and every user table, value and SQLite type, compared directly (row ids aside where
 * a table has its own; list ids included, which both keep).
 *
 * Needs the caller to mock '../connection' as the integration tests do; `getDb` / `setDb` read and point it.
 */
const { createNodeDatabase } = require('./nodeDatabase');

/** A copy of a node database (createNodeDatabase) with every row of every user.db table, rowids and sequences kept. */
function cloneDatabase(source) {
  const from = source._sqlite;
  const copy = createNodeDatabase();
  const to = copy._sqlite;
  const tables = from.prepare("SELECT name, sql FROM main.sqlite_master WHERE type = 'table'").all();
  const existing = new Set(to.prepare("SELECT name FROM main.sqlite_master WHERE type = 'table'").all().map((t) => t.name));
  for (const { name, sql } of tables) if (!existing.has(name)) to.exec(sql);
  for (const { name } of tables) {
    to.exec(`DELETE FROM main."${name}"`);
    const info = from.prepare(`PRAGMA main.table_info("${name}")`).all();
    const pk = info.filter((c) => c.pk > 0);
    const aliased = pk.length === 1 && pk[0].type.toUpperCase() === 'INTEGER';
    const columns = info.map((c) => `"${c.name}"`);
    const withRowid = name !== 'sqlite_sequence' && !aliased;
    const select = `SELECT ${withRowid ? 'rowid AS "__rowid", ' : ''}${columns.join(', ')} FROM main."${name}"`;
    const insert = to.prepare(
      `INSERT INTO main."${name}" (${withRowid ? 'rowid, ' : ''}${columns.join(', ')}) VALUES (${[...(withRowid ? ['?'] : []), ...columns.map(() => '?')].join(', ')})`,
    );
    for (const row of from.prepare(select).all()) insert.run(...Object.values(row));
  }
  return copy;
}

/** The tables compared, and the columns left out (each device's own row ids). */
const TABLES = {
  writing_progress: [],
  srs_cards: ['id'],
  review_log: ['id'],
  custom_sentences: ['id'],
  custom_lists: [],
  kanji_list_items: [],
  word_list_items: [],
  settings: [],
  kanji_notes: [],
  word_notes: [],
  breakdown_history: ['id'],
  my_words: [],
  word_states: [],
  sync_tombstones: [],
  mined_sentences: [],
  daily_results: [],
  lesson_notes: [],
  practice_log: ['id'],
};

/** Every row of the user tables as `quote()`d values (so a REAL and an INTEGER differ), sorted. */
async function tableRows(db) {
  const out = {};
  for (const [table, skip] of Object.entries(TABLES)) {
    const columns = (await db.getAllAsync(`PRAGMA main.table_info(${table})`)).map((c) => c.name).filter((c) => !skip.includes(c));
    const rows = await db.getAllAsync(`SELECT ${columns.map((c) => `quote("${c}")`).join(" || '|' || ")} AS row FROM ${table}`);
    out[table] = rows.map((r) => r.row).sort();
  }
  return out;
}

/**
 * `mergeAndApply(remote, options)` on the database `getDb()` returns, by the diff (never falling back), after running
 * it by the full rewrite on a copy and checking the two end the same. Returns the diff's result (or throws its error,
 * once both threw the same).
 */
async function checkedMergeAndApply(getDb, setDb, remote, options = {}) {
  const { mergeAndApply } = require('../syncApply');
  const backup = require('../backup');
  const db = getDb();
  const now = options.now ?? new Date();
  const copy = cloneDatabase(db);

  const run = async (target, store) => {
    setDb(target);
    let copies = 0;
    // The caller's own hook runs once, with the diff (the run whose result it gets).
    const beforeApply = async () => {
      copies += 1;
      if (store === 'diff') await options.beforeApply?.();
    };
    try {
      const merged = await mergeAndApply(remote, { ...options, beforeApply, now, store, fallback: false });
      return { merged, copies, snapshot: await backup.createUserDataSnapshot(), rows: await tableRows(target) };
    } catch (error) {
      return { error, copies };
    } finally {
      setDb(db);
    }
  };
  const full = await run(copy, 'replace');
  const diff = await run(db, 'diff');
  const plain = (s) => ({ ...s, exportedAt: null });
  if (full.error || diff.error) {
    expect(String(diff.error)).toBe(String(full.error));
    throw diff.error;
  }
  expect(diff.copies).toBe(full.copies);
  expect(plain(diff.snapshot)).toEqual(plain(full.snapshot));
  expect(plain(diff.merged)).toEqual(plain(full.merged));
  for (const table of Object.keys(TABLES)) expect([table, diff.rows[table]]).toEqual([table, full.rows[table]]);
  return diff.merged;
}

module.exports = { checkedMergeAndApply, cloneDatabase, tableRows };
