import type { BindValue, Database } from './dbTypes';

/** Same limits as `bulkUpdate.ts`: the 32,766-variable limit holds on all three SQLites. */
const MAX_ROWS = 4000;
const MAX_VARIABLES = 30000;

/**
 * Inserts many rows into `table` in a few statements instead of one per row (docs/db-performance.md D4):
 * `<verb> INTO table (columns) VALUES (?, ...), (?, ...)`, in the array's order, so new rowids follow it and, for
 * `INSERT OR REPLACE` / `INSERT OR IGNORE`, the later / earlier row wins exactly as with one statement per row. The
 * values are bound, so each reaches the table as a single-row bind would. `verb`, `table` and `columns` are code
 * constants, never user input. Call inside a transaction.
 */
export async function insertRowsInBulk(
  db: Pick<Database, 'runAsync'>,
  verb: 'INSERT' | 'INSERT OR REPLACE' | 'INSERT OR IGNORE',
  table: string,
  columns: readonly string[],
  rows: readonly (readonly BindValue[])[],
): Promise<void> {
  const perStatement = Math.min(MAX_ROWS, Math.floor(MAX_VARIABLES / columns.length));
  const row = `(${columns.map(() => '?').join(', ')})`;
  for (let from = 0; from < rows.length; from += perStatement) {
    const chunk = rows.slice(from, from + perStatement);
    await db.runAsync(
      `${verb} INTO ${table} (${columns.join(', ')}) VALUES ${chunk.map(() => row).join(', ')}`,
      chunk.flat(),
    );
  }
}

/**
 * `insertRowsInBulk` that updates a row whose `keyColumns` are taken instead of failing: `INSERT ... VALUES ...
 * ON CONFLICT (keys) DO UPDATE SET column = excluded.column, ...` for the other columns, so the row keeps its rowid (a
 * card's id) where `INSERT OR REPLACE` would delete it and insert a new one. `keyColumns` must be a primary key or a
 * unique constraint of `table`; the code constants rule of `insertRowsInBulk` applies. Call inside a transaction.
 */
export async function upsertRowsInBulk(
  db: Pick<Database, 'runAsync'>,
  table: string,
  columns: readonly string[],
  keyColumns: readonly string[],
  rows: readonly (readonly BindValue[])[],
): Promise<void> {
  const perStatement = Math.min(MAX_ROWS, Math.floor(MAX_VARIABLES / columns.length));
  const row = `(${columns.map(() => '?').join(', ')})`;
  const updates = columns.filter((c) => !keyColumns.includes(c)).map((c) => `${c} = excluded.${c}`);
  for (let from = 0; from < rows.length; from += perStatement) {
    const chunk = rows.slice(from, from + perStatement);
    await db.runAsync(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${chunk.map(() => row).join(', ')}
       ON CONFLICT (${keyColumns.join(', ')}) DO UPDATE SET ${updates.join(', ')}`,
      chunk.flat(),
    );
  }
}

/**
 * Deletes the rows of `table` whose `keyColumns` hold one of `keys` (each `[value of the first key column, ...]`), in a
 * few statements: `DELETE FROM table WHERE key IN (?, ...)`, or `WHERE (k1, k2) IN (VALUES (?, ?), ...)` for a
 * composite key. Values are bound, as in `insertRowsInBulk`. Call inside a transaction.
 */
export async function deleteRowsInBulk(
  db: Pick<Database, 'runAsync'>,
  table: string,
  keyColumns: readonly string[],
  keys: readonly (readonly BindValue[])[],
): Promise<void> {
  const width = keyColumns.length;
  const perStatement = Math.min(MAX_ROWS, Math.floor(MAX_VARIABLES / width));
  for (let from = 0; from < keys.length; from += perStatement) {
    const chunk = keys.slice(from, from + perStatement);
    const where =
      width === 1
        ? `${keyColumns[0]} IN (${chunk.map(() => '?').join(', ')})`
        : `(${keyColumns.join(', ')}) IN (VALUES ${chunk.map(() => `(${keyColumns.map(() => '?').join(', ')})`).join(', ')})`;
    await db.runAsync(`DELETE FROM ${table} WHERE ${where}`, chunk.flat());
  }
}
