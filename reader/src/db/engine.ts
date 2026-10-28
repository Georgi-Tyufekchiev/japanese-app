import type { BindParams, Database, RunResult } from '@/services/db/dbTypes';
import type { BindingSpec, Database as WasmDb, Sqlite3Static } from '@sqlite.org/sqlite-wasm';

type Row = Record<string, unknown>;

/** The connection inside the worker: synchronous, so each request runs whole before the next one starts. */
export interface SqlEngine {
  all(sql: string, params: BindParams): Row[];
  first(sql: string, params: BindParams): Row | null;
  run(sql: string, params: BindParams): RunResult;
  exec(sql: string): void;
  /** True between BEGIN and COMMIT / ROLLBACK (SQLite is out of autocommit mode). */
  inTransaction(): boolean;
}

/** Positional or named parameters as sqlite-wasm binds them; an empty list binds nothing. */
const bindable = (params: BindParams): BindingSpec | undefined =>
  Array.isArray(params) && params.length === 0 ? undefined : params;

export function wasmEngine(sqlite3: Sqlite3Static, db: WasmDb): SqlEngine {
  return {
    all: (sql, params) => db.selectObjects(sql, bindable(params)),
    first: (sql, params) => db.selectObject(sql, bindable(params)) ?? null,
    run: (sql, params) => {
      db.exec({ sql, bind: bindable(params) });
      return { lastInsertRowId: Number(sqlite3.capi.sqlite3_last_insert_rowid(db)), changes: Number(db.changes()) };
    },
    exec: (sql) => {
      db.exec(sql);
    },
    inTransaction: () => sqlite3.capi.sqlite3_get_autocommit(db) === 0,
  };
}

/** The variadic and the single-list forms of the `Database` methods, as one list or object. */
export function normalizeParams(params: unknown[]): BindParams {
  const [only] = params;
  if (params.length === 1 && only !== null && typeof only === 'object' && !(only instanceof Uint8Array)) {
    return only as BindParams;
  }
  return params as BindParams;
}

/**
 * The shared `Database` interface over an engine in the same thread: the worker uses it to run the shared
 * migrations (services/db/prepare.ts), and the tests to run services/db on sqlite-wasm under Node.
 */
export function engineDatabase(engine: SqlEngine): Database {
  return {
    getAllAsync: async (sql: string, ...params: unknown[]) => engine.all(sql, normalizeParams(params)),
    getFirstAsync: async (sql: string, ...params: unknown[]) => engine.first(sql, normalizeParams(params)),
    runAsync: async (sql: string, ...params: unknown[]) => engine.run(sql, normalizeParams(params)),
    execAsync: async (sql: string) => engine.exec(sql),
  } as Database;
}
