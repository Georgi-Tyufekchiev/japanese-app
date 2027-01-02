import { indexSavedText } from './sentenceIndex';
import { checkDictionarySchemaAsync, migrateUserDatabaseAsync } from '@/services/db/prepare';
import type { Database as WasmDb, Sqlite3Static } from '@sqlite.org/sqlite-wasm';

import { engineDatabase, wasmEngine, type SqlEngine } from './engine';

/**
 * Two databases, one connection, as on the phone (docs/rules.md 2): `user` is user.db (in OPFS in the worker,
 * in memory in the tests), migrated with the shared migrations; the dictionary's bytes are loaded into memory as
 * the attached schema `dict` (docs/pc-reader.md 6.2). Throws the phone's message on a dictionary schema mismatch.
 */
export async function prepareConnection(
  sqlite3: Sqlite3Static,
  user: WasmDb,
  dictionary: Uint8Array,
  morphology: Uint8Array | null = null,
  names: Uint8Array | null = null,
): Promise<SqlEngine> {
  const engine = wasmEngine(sqlite3, user);
  const db = engineDatabase(engine);
  // opfs-sahpool has no shared memory, so no WAL: the default rollback journal, as SQLite's docs advise.
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await migrateUserDatabaseAsync(db);
  indexSavedText(user);
  attachBytes(sqlite3, user, 'dict', dictionary);
  // The morphological dictionary (services/db/morph.ts) is optional: without it the breakdown is the plain one.
  if (morphology) attachBytes(sqlite3, user, 'morph', morphology);
  // So is the names dictionary (services/db/names.ts): people's names as pieces of their own.
  if (names) attachBytes(sqlite3, user, 'names', names);
  await checkDictionarySchemaAsync(db);
  return engine;
}

/**
 * Attaches a database from its bytes, without copying it into OPFS: the package is its version. Not opened
 * read-only, because BEGIN IMMEDIATE locks every attached schema and fails on a read-only one; nothing writes to
 * `dict`, and without SQLITE_DESERIALIZE_RESIZEABLE it can't grow.
 */
const SCHEMA_NAMES = { dict: 'dictionary', morph: 'morphological dictionary', names: 'names dictionary' } as const;

function attachBytes(sqlite3: Sqlite3Static, user: WasmDb, name: keyof typeof SCHEMA_NAMES, bytes: Uint8Array): void {
  const { capi, wasm } = sqlite3;
  user.exec(`ATTACH DATABASE ':memory:' AS ${name}`);
  const pointer = wasm.allocFromTypedArray(bytes);
  const rc = capi.sqlite3_deserialize(user, name, pointer, bytes.length, bytes.length, capi.SQLITE_DESERIALIZE_FREEONCLOSE);
  if (rc !== capi.SQLITE_OK) throw new Error(`The ${SCHEMA_NAMES[name]} could not be loaded (SQLite error ${rc}).`);
}
