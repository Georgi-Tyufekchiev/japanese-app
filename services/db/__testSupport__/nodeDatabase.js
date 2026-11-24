/**
 * A stand-in for expo-sqlite's async API on Node's built-in SQLite, with the user schema migrated and the
 * built assets/dict.db attached as `dict`, like on the device. Shared by the integration tests.
 */
const fs = require('node:fs');
const path = require('node:path');

const DICT_PATH = process.env.DICT_DB ? path.resolve(process.env.DICT_DB) : path.resolve(__dirname, '../../../assets/dict.db'); // DICT_DB: eval runs on another copy (the old dictionary)
const hasDictionary = fs.existsSync(DICT_PATH);

/** The `Database` interface of services/db/dbTypes.ts (the subset of expo-sqlite's SQLiteDatabase services/db uses). */
function createNodeDatabase() {
  const { DatabaseSync } = require('node:sqlite');
  const { USER_MIGRATIONS } = require('../userSchema');
  // Integration test files run in parallel and their write transactions briefly lock the attached
  // dictionary file, so every statement (ATTACH included) waits for a lock instead of failing.
  const db = new DatabaseSync(':memory:', { timeout: 10000 });
  for (const sql of USER_MIGRATIONS) db.exec(sql);
  // Read-only (a URI): BEGIN IMMEDIATE then takes no write lock on the shared dictionary file, which is what failed with
  // "database is locked" when many test files ran at once (the busy timeout is not used for a lock that could deadlock).
  db.prepare('ATTACH DATABASE ? AS dict').run(`${require('node:url').pathToFileURL(DICT_PATH).href}?mode=ro`);

  const args = (params) => (params.length === 1 && Array.isArray(params[0]) ? params[0] : params);
  const plain = (row) => (row ? { ...row } : null);
  const api = {
    getAllAsync: async (sql, ...params) => db.prepare(sql).all(...args(params)).map(plain),
    getFirstAsync: async (sql, ...params) => plain(db.prepare(sql).get(...args(params))),
    runAsync: async (sql, ...params) => {
      const result = db.prepare(sql).run(...args(params));
      return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
    },
    execAsync: async (sql) => db.exec(sql),
    // On the device this opens a second connection without `dict` attached, so it can't be emulated
    // here; services/db must use runInTransactionAsync instead.
    withExclusiveTransactionAsync: async () => {
      throw new Error('withExclusiveTransactionAsync runs without the attached dictionary');
    },
    // The node database itself, for test support that copies one (cloneDatabase.js).
    _sqlite: db,
  };
  return api;
}

module.exports = { createNodeDatabase, hasDictionary };
