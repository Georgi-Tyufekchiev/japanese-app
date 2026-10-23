/**
 * A stand-in for expo-sqlite's async API on Node's built-in SQLite, with the user schema migrated and the
 * built assets/dict.db attached as `dict`, like on the device. Shared by the integration tests.
 */
const fs = require('node:fs');
const path = require('node:path');

const DICT_PATH = path.resolve(__dirname, '../../../assets/dict.db');
const hasDictionary = fs.existsSync(DICT_PATH);

/** Mirrors the subset of expo-sqlite's SQLiteDatabase used by services/db. */
function createNodeDatabase() {
  const { DatabaseSync } = require('node:sqlite');
  const { USER_MIGRATIONS } = require('../userSchema');
  const db = new DatabaseSync(':memory:');
  for (const sql of USER_MIGRATIONS) db.exec(sql);
  db.prepare('ATTACH DATABASE ? AS dict').run(DICT_PATH);
  // Integration test files run in parallel and a write transaction briefly locks the attached file too.
  db.exec('PRAGMA busy_timeout = 10000');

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
  };
  return api;
}

module.exports = { createNodeDatabase, hasDictionary };
