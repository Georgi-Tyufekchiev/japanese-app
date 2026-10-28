import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import sqlite3InitModule, { type Sqlite3Static } from '@sqlite.org/sqlite-wasm';

import { prepareConnection } from '../open';

/** The built dictionary, as the extension package carries it (reader/public/dict.db is a copy). */
export const DICT_PATH = resolve(import.meta.dirname, '../../../../assets/dict.db');

let sqlite3: Promise<Sqlite3Static> | null = null;
let dictionary: Uint8Array | null = null;

export const loadSqlite = () => (sqlite3 ??= sqlite3InitModule());

/** A plain Uint8Array (sqlite-wasm refuses Node's Buffer subclass), as fetch() gives the worker. */
export function dictionaryBytes(): Uint8Array {
  if (!dictionary) {
    const file = readFileSync(DICT_PATH);
    dictionary = new Uint8Array(file.buffer, file.byteOffset, file.length);
  }
  return dictionary;
}

/** The worker's connection with user.db in memory instead of OPFS: everything else as in the extension. */
export async function openTestConnection() {
  const sqlite = await loadSqlite();
  const user = new sqlite.oo1.DB(':memory:', 'c');
  return { sqlite, user, engine: await prepareConnection(sqlite, user, dictionaryBytes()) };
}
