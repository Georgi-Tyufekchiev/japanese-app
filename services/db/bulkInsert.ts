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
