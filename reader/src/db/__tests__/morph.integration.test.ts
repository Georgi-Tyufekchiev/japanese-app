import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { breakDownTexts } from '@/services/db/breakdown';
import { setDatabase } from '@/services/db/connection';
import { hasMorphDictionary, prepareMorphAnalysis } from '@/services/db/morph';

import { engineDatabase } from '../engine';
import { prepareConnection } from '../open';
import { dictionaryBytes, loadSqlite } from './wasmSupport';

// The morphological dictionary (UniDic, `npm run parser:build` in the repo root) is optional and local: these checks
// run when it has been built, on the same SQLite WebAssembly the extension uses.
const MORPH = resolve(import.meta.dirname, '../../../../.etl-cache/parser/morph.db');

describe.skipIf(!existsSync(MORPH))('the morphological dictionary in the reader', () => {
  let db: ReturnType<typeof engineDatabase>;

  beforeAll(async () => {
    const sqlite = await loadSqlite();
    const user = new sqlite.oo1.DB(':memory:', 'c');
    const file = readFileSync(MORPH);
    const engine = await prepareConnection(sqlite, user, dictionaryBytes(), new Uint8Array(file.buffer, file.byteOffset, file.length));
    db = engineDatabase(engine);
    setDatabase(db);
  });
  afterAll(() => setDatabase(null));

  it('is attached and read through the Database interface', async () => {
    expect(await hasMorphDictionary(db)).toBe(true);
    const analyse = await prepareMorphAnalysis(db, ['私は学生です。']);
    expect(analyse?.('私は学生です。').map((m) => m.surface)).toEqual(['私', 'は', '学生', 'です', '。']);
  });

  it('makes the breakdown choose 持つ for もっている', async () => {
    const words = (pieces: { kind: string; text: string; match?: { word: { word: string } } }[]) =>
      pieces.filter((p) => p.kind === 'word').map((p) => `${p.text}=${p.match?.word.word}`);
    const text = '彼は大きな家と車をもっている。';
    const [plain] = await breakDownTexts([text]);
    const [better] = await breakDownTexts([text], { prepareAnalysis: (texts) => prepareMorphAnalysis(db, texts) });
    // The plain breakdown reads it right too (a kana form's rarely written homographs lose, utils/sentence.ts).
    expect(words(plain.pieces)).toContain('もっている=持つ');
    expect(words(better.pieces)).toContain('もっている=持つ');
  });
});

describe('without the morphological dictionary', () => {
  it('prepareConnection works without it and the breakdown is the plain one', async () => {
    const sqlite = await loadSqlite();
    const user = new sqlite.oo1.DB(':memory:', 'c');
    const bare = engineDatabase(await prepareConnection(sqlite, user, dictionaryBytes()));
    expect(await hasMorphDictionary(bare)).toBe(false);
    expect(await prepareMorphAnalysis(bare, ['私は学生です'])).toBeNull();
  });
});
