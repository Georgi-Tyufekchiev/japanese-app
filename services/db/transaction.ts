import type { SQLiteDatabase } from 'expo-sqlite';

type TransactionDatabase = Pick<SQLiteDatabase, 'execAsync'>;

let queue: Promise<unknown> = Promise.resolve();

/**
 * Runs `task` in a write transaction on `db`'s own connection and returns its result.
 *
 * Use this instead of expo-sqlite's withExclusiveTransactionAsync: that opens a second connection to
 * user.db with nothing attached, so `dict` tables (kanji, words, ...) are missing there and queries fail
 * with "no such table". Transactions are queued so two never interleave on the shared connection.
 */
export function runInTransactionAsync<D extends TransactionDatabase, T>(
  db: D,
  task: (txn: D) => Promise<T>,
): Promise<T> {
  const run = queue.then(async () => {
    await db.execAsync('BEGIN IMMEDIATE');
    try {
      const value = await task(db);
      await db.execAsync('COMMIT');
      return value;
    } catch (error) {
      // SQLite may already have rolled back (e.g. after SQLITE_FULL); keep the original error.
      await db.execAsync('ROLLBACK').catch(() => undefined);
      throw error;
    }
  });
  queue = run.catch(() => undefined);
  return run;
}
