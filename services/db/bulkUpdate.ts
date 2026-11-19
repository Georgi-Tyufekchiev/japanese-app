import type { BindValue, Database } from './dbTypes';

/**
 * Rows per statement: at most this many, and at most `MAX_VARIABLES` bound values (SQLite's default limit is 32,766;
 * the three SQLites in use, expo-sqlite's, Onigi Reader's and node:sqlite, are all newer than the 3.32 that raised it).
 */
const MAX_ROWS = 4000;
const MAX_VARIABLES = 30000;

/**
 * Updates many rows of `table` in a few statements instead of one per row (docs/db-performance.md D3): each row is
 * `[key, ...values]` for `columns`, and the statement is
 * `WITH v(k, c0, c1, ...) AS (VALUES (?, ?, ...), ...) UPDATE table SET column = v.c0, ... FROM v WHERE table.key = v.k`
 * (UPDATE ... FROM needs SQLite 3.33). The values are bound, not parsed from JSON, so a REAL reaches the table exactly
 * as it would through a per-row UPDATE. `table`, `key` and `columns` are code constants, never user input. A row whose
 * key is not in the table is not inserted. Call inside a transaction.
 */
export async function updateRowsInBulk(
  db: Pick<Database, 'runAsync'>,
  table: string,
  key: string,
  columns: readonly string[],
  rows: readonly (readonly BindValue[])[],
): Promise<void> {
  const width = columns.length + 1;
  const perStatement = Math.min(MAX_ROWS, Math.floor(MAX_VARIABLES / width));
  const row = `(${Array.from({ length: width }, () => '?').join(', ')})`;
  const names = ['k', ...columns.map((_, i) => `c${i}`)].join(', ');
  const assignments = columns.map((column, i) => `${column} = v.c${i}`).join(', ');
  for (let from = 0; from < rows.length; from += perStatement) {
    const chunk = rows.slice(from, from + perStatement);
    await db.runAsync(
      `WITH v(${names}) AS (VALUES ${chunk.map(() => row).join(', ')})
       UPDATE ${table} SET ${assignments} FROM v WHERE ${table}.${key} = v.k`,
      chunk.flat(),
    );
  }
}
