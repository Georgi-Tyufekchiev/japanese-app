import type { BindParams, BindValue } from '@/services/db/dbTypes';

/**
 * Messages between a client (Study's page; later the side panel, the popup and, through `api` only, the content
 * scripts) and the database worker (docs/pc-reader.md 6.3).
 */

/** The `sql` level: the four methods of the shared `Database` interface, forwarded as they are. */
export type SqlOp = 'all' | 'first' | 'run' | 'exec';

export interface SqlRequest {
  id: number;
  kind: 'sql';
  op: SqlOp;
  sql: string;
  params: BindParams;
}

export type Response = { id: number; ok: true; value: unknown } | { id: number; ok: false; error: string };

/** What the worker says once, after starting: ready, or why not. */
export type WorkerStatus =
  | { kind: 'ready' }
  /** Another tab already has the database open (opfs-sahpool allows one connection). */
  | { kind: 'busy' }
  | { kind: 'failed'; message: string };

/** Input limits (pc-reader.md 10.2): a malformed or oversized request is refused before it reaches SQLite. */
export const LIMITS = {
  /** One statement or script; a restore's largest is far smaller. */
  sqlChars: 200_000,
  /** SQLite's own default for bound parameters. */
  params: 32_766,
} as const;

const OPS: readonly SqlOp[] = ['all', 'first', 'run', 'exec'];

const isBindValue = (value: unknown): value is BindValue =>
  value === null ||
  typeof value === 'string' ||
  typeof value === 'number' ||
  typeof value === 'boolean' ||
  value instanceof Uint8Array;

/** The request, checked; throws with the reason when it is not one a client may send. */
export function checkSqlRequest(message: unknown): SqlRequest {
  const m = message as Partial<SqlRequest> | null;
  if (!m || typeof m !== 'object' || m.kind !== 'sql' || typeof m.id !== 'number') throw new Error('Not a request.');
  if (!OPS.includes(m.op as SqlOp)) throw new Error('Unknown operation.');
  if (typeof m.sql !== 'string' || m.sql.length > LIMITS.sqlChars) throw new Error('SQL missing or too long.');
  const params = m.params;
  const values = Array.isArray(params) ? params : params && typeof params === 'object' ? Object.values(params) : null;
  if (!values || values.length > LIMITS.params || !values.every(isBindValue)) throw new Error('Bad parameters.');
  return m as SqlRequest;
}
