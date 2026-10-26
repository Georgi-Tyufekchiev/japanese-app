/** A value bound to a SQL parameter. */
export type BindValue = string | number | null | boolean | Uint8Array;
export type BindParams = BindValue[] | Record<string, BindValue>;

export interface RunResult {
  lastInsertRowId: number;
  changes: number;
}

/**
 * The part of a SQLite connection that services/db uses, so the same services run on any SQLite:
 * expo-sqlite's SQLiteDatabase on the phone, SQLite WebAssembly in Onigi Reader (docs/pc-reader.md 6.2),
 * node:sqlite in the tests (__testSupport__/nodeDatabase.js).
 */
export interface Database {
  getAllAsync<T>(source: string, params: BindParams): Promise<T[]>;
  getAllAsync<T>(source: string, ...params: BindValue[]): Promise<T[]>;
  getFirstAsync<T>(source: string, params: BindParams): Promise<T | null>;
  getFirstAsync<T>(source: string, ...params: BindValue[]): Promise<T | null>;
  runAsync(source: string, params: BindParams): Promise<RunResult>;
  runAsync(source: string, ...params: BindValue[]): Promise<RunResult>;
  execAsync(source: string): Promise<void>;
}
