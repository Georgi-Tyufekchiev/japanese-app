import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { getDatabase, setDatabase } from '@/services/db/connection';

import { engineDatabase } from '../../db/engine';
import { openTestConnection } from '../../db/__tests__/wasmSupport';
import { sentenceRecords } from '../sentenceEnglish';

beforeAll(async () => setDatabase(engineDatabase((await openTestConnection()).engine)));
afterAll(() => setDatabase(null));

it('opens the line supplying the English across duplicate sources and equivalent kana', async () => {
  const input = 'か\u3099んばれ、タマ！';
  await getDatabase().execAsync(`
    INSERT INTO mined_sentences(key,text,translation,translation_by,source_kind,source_ref,created_at,updated_at)
    VALUES ('new','がんばれ、タマ！','AI','ai:test','song','a','2','2'),
           ('old','　がんばれ、タマ！ ','Go, Tama!',NULL,'text','b','1','1');
  `);
  const result = await sentenceRecords([' ' + input, 'unrelated']);
  expect([...result.saved]).toEqual([[input, 'old']]);
  expect(result.english.get(input)?.translation).toBe('Go, Tama!');
});

it('finds a line saved with readings in brackets by its plain text', async () => {
  await getDatabase().execAsync(`INSERT INTO mined_sentences(key,text,translation,source_kind,source_ref,created_at,updated_at)
    VALUES ('ruby','これが運命[さだめ]だ','This is fate.','text','d','4','4');`);
  const result = await sentenceRecords(['これが運命だ']);
  expect(result.saved.get('これが運命だ')).toBe('ruby');
  expect(result.english.get('これが運命だ')?.translation).toBe('This is fate.');
});

it('tracks updates, replacement, rollback and deletion without reopening the connection', async () => {
  const db = getDatabase();
  const lookup = async () => (await sentenceRecords(['変更A', '変更B'])).saved;
  await db.execAsync(`
    INSERT INTO mined_sentences(key,text,source_kind,source_ref,created_at,updated_at)
    VALUES ('edit','変更A','text','c','3','3');
    UPDATE mined_sentences SET text='変更B', key='edited' WHERE key='edit';
  `);
  expect([...(await lookup())]).toEqual([['変更B', 'edited']]);
  await db.execAsync("BEGIN; DELETE FROM mined_sentences WHERE key='edited'; ROLLBACK;");
  expect((await lookup()).get('変更B')).toBe('edited');
  await db.execAsync(`INSERT OR REPLACE INTO mined_sentences(key,text,source_kind,source_ref,created_at,updated_at)
    VALUES ('edited','変更A','text','c','3','3');`);
  expect([...(await lookup())]).toEqual([['変更A', 'edited']]);
  await db.execAsync("DELETE FROM mined_sentences WHERE key='edited'");
  expect((await lookup()).size).toBe(0);
});

it('seeks by normalized text and key instead of scanning the collection', async () => {
  const db = getDatabase();
  const reads = vi.spyOn(db, 'getAllAsync');
  try {
    await sentenceRecords(['猫']);
    const query = reads.mock.calls.find(([sql]) => sql.includes('mined_sentences'));
    expect(query).toBeDefined();
    const [sql, ...args] = query!;
    const plan = await db.getAllAsync<{ detail: string }>('EXPLAIN QUERY PLAN ' + sql, ...args);
    const steps = plan.map((r) => r.detail).join('\n');
    expect(steps).toMatch(/SEARCH x USING .*reader_by_text/);
    expect(steps).toMatch(/SEARCH s USING .*key/);
  } finally {
    reads.mockRestore();
  }
});
