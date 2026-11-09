import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { breakDownTexts } from '@/services/db/breakdown';
import { setDatabase } from '@/services/db/connection';
import { hasNames } from '@/services/db/names';

import { engineDatabase } from '../engine';
import { prepareConnection } from '../open';
import { dictionaryBytes, loadSqlite } from './wasmSupport';

// The names dictionary (`npm run names:build` in the repo root) is optional and local: these checks run when it has been
// built, on the same SQLite WebAssembly the extension uses.
const NAMES = resolve(import.meta.dirname, '../../../../.etl-cache/names.db');

describe.skipIf(!existsSync(NAMES))('the names dictionary in the reader', () => {
  let db: ReturnType<typeof engineDatabase>;

  beforeAll(async () => {
    const sqlite = await loadSqlite();
    const user = new sqlite.oo1.DB(':memory:', 'c');
    const file = readFileSync(NAMES);
    const engine = await prepareConnection(sqlite, user, dictionaryBytes(), null, new Uint8Array(file.buffer, file.byteOffset, file.length));
    db = engineDatabase(engine);
    setDatabase(db);
  });
  afterAll(() => setDatabase(null));

  it('is attached and makes 田中 a name', async () => {
    expect(await hasNames(db)).toBe(true);
    const [breakdown] = await breakDownTexts(['田中さんは学生です。']);
    const first = breakdown.pieces[0];
    expect(first.kind).toBe('unknown');
    expect(first.kind === 'unknown' && first.name?.readings[0]).toBe('たなか');
  });
});

describe('without the names dictionary', () => {
  it('prepareConnection works without it and there are no names', async () => {
    const sqlite = await loadSqlite();
    const user = new sqlite.oo1.DB(':memory:', 'c');
    const bare = engineDatabase(await prepareConnection(sqlite, user, dictionaryBytes()));
    expect(await hasNames(bare)).toBe(false);
  });
});
