// The examples on a pattern's page, against the real dictionary in SQLite WebAssembly: what counts as a match, one row
// per text with each moment's own key and English, the origin, and how much of the library is read.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { addToBreakdownHistory } from '@/services/db/breakdown';
import { setDatabase } from '@/services/db/connection';
import type { Database } from '@/services/db/dbTypes';
import { deleteSavedLine, saveLine, type NewSavedLine } from '@/services/db/savedLines';
import { getPattern } from '@/utils/grammarPatterns';

import { engineDatabase } from '../../../db/engine';
import { openTestConnection } from '../../../db/__tests__/wasmSupport';
import { familiarExamples, moreExamples, savedMatches, wantedPattern } from '../familiar';
import { chooseItems, roundReducer, startRound } from '../round';

const permission = getPattern('te-mo-ii')!;
const wa = getPattern('wa-topic')!;

let db: Database;
/** Rows each statement on the saved lines gave back. */
let reads: number[] = [];

beforeAll(async () => {
  const conn = await openTestConnection();
  const real = engineDatabase(conn.engine);
  db = new Proxy(real, {
    get(target, name) {
      const value = Reflect.get(target, name);
      if (typeof value !== 'function') return value;
      if (name !== 'getAllAsync') return value.bind(target);
      return async (sql: string, ...params: unknown[]) => {
        const rows = await (value as (...a: unknown[]) => Promise<unknown[]>).call(target, sql, ...params);
        if (sql.includes('mined_sentences') && sql.includes('instr')) reads.push(rows.length);
        return rows;
      };
    },
  }) as Database;
  setDatabase(db);
});
afterAll(() => setDatabase(null));
beforeEach(async () => {
  await db.runAsync('DELETE FROM mined_sentences');
  await db.runAsync('DELETE FROM breakdown_history');
  reads = [];
});

let clock = 0;
const save = (text: string, line: Partial<NewSavedLine> = {}) =>
  saveLine(
    {
      text,
      translation: 'English',
      translationBy: null,
      card: null,
      wordId: null,
      sourceKind: 'youtube',
      sourceRef: 'videoAAAAAA',
      sourceTitle: 'Video A',
      startMs: 1000,
      endMs: 3000,
      ...line,
    },
    new Date(Date.UTC(2026, 0, 1) + (clock += 60_000)),
  );

describe('what counts', () => {
  it('finds nothing of the learner’s in an empty library, and still has the corpus', async () => {
    const found = await familiarExamples(permission);
    expect(found.origin).toBeNull();
    expect(found.mine).toEqual([]);
    expect(found.other?.highlight.length).toBeGreaterThan(0);
    expect(found.other?.clipKey).toBeNull();
  });

  it('finds an inflected verb, and marks the pieces', async () => {
    const line = await save('ここで写真を撮ってもいいですか。');
    const { mine } = await familiarExamples(permission);
    expect(mine).toHaveLength(1);
    expect(mine[0].savedKey).toBe(line.key);
    const marked = mine[0].highlight.map((i) => mine[0].breakdown.pieces[i].text).join('');
    expect(marked).toContain('撮ってもいい');
  });

  it('does not take the は in はし for the particle', async () => {
    await save('はしで食べる。');
    expect((await familiarExamples(wa)).mine).toEqual([]);
  });

  it('keeps a sentence broken down before, with no English and no clip', async () => {
    await addToBreakdownHistory('窓を開けてもいいですか。');
    const { mine } = await familiarExamples(permission);
    expect(mine.map((e) => [e.key, e.english, e.savedKey, e.clipKey])).toEqual([['窓を開けてもいいですか。', null, undefined, null]]);
  });
});

describe('one text saved many times', () => {
  it('is one row for a chorus and two performances, each with its own key and English', async () => {
    const text = '帰ってもいいですか。';
    const first = await save(text, { startMs: 1000, translation: 'May I go home?' });
    const chorus = await save(text, { startMs: 9000, translation: 'Can I go home?' });
    const other = await save(text, { sourceRef: 'videoBBBBBB', sourceTitle: 'Video B', translation: '' });
    const { mine } = await familiarExamples(permission);
    expect(mine).toHaveLength(1);
    const row = mine[0];
    const moments = [{ keys: row.keys, english: row.english }, ...row.occurrences];
    expect(Object.fromEntries(moments.map((m) => [m.keys[0], m.english]))).toEqual({
      [first.key]: 'May I go home?',
      [chorus.key]: 'Can I go home?',
      [other.key]: null,
    });
    expect(row.savedKey).toBe(other.key);
    expect(row.english).toBeNull();
  });

  it('is one row with and without readings in brackets, and stays where it was', async () => {
    const bracketed = await save('窓[まど]を開[あ]けてもいいですか。', { startMs: 1000 });
    const plain = await save('窓を開けてもいいですか。', { startMs: 9000 });
    const { mine } = await familiarExamples(permission);
    expect(mine).toHaveLength(1);
    expect([...mine[0].keys, ...mine[0].occurrences.flatMap((m) => m.keys)].sort()).toEqual([bracketed.key, plain.key].sort());
    await save('食べてもいいですか。');
    await save('飲んでもいいですか。');
    expect((await familiarExamples(permission, { keep: [mine[0].key] })).mine[0].keys).toEqual(mine[0].keys);
  });

  it('prefers a source not on the page yet', async () => {
    await save('帰ってもいいですか。', { startMs: 1 });
    await save('食べてもいいですか。', { startMs: 2 });
    await save('飲んでもいいですか。', { sourceRef: 'videoBBBBBB', startMs: 3 });
    await save('寝てもいいですか。', { startMs: 4 });
    const { mine, more } = await familiarExamples(permission);
    expect(mine.map((e) => e.key)).toEqual(['寝てもいいですか。', '飲んでもいいですか。']);
    expect(more.map((e) => e.key)).toContain('食べてもいいですか。');
  });

  it('keeps shown rows in place when newer lines arrive', async () => {
    await save('帰ってもいいですか。');
    await save('食べてもいいですか。');
    const before = (await familiarExamples(permission)).mine.map((e) => e.key);
    await save('飲んでもいいですか。');
    expect((await familiarExamples(permission, { keep: before })).mine.map((e) => e.key)).toEqual(before);
  });
});

describe('the line the learner came from', () => {
  it('comes first, by its key, with its own English, and is not repeated', async () => {
    const text = '帰ってもいいですか。';
    const from = await save(text, { startMs: 1000, translation: 'Mine' });
    await save(text, { startMs: 9000, translation: 'Newer' });
    const found = await familiarExamples(permission, { origin: { kind: 'line', lineKey: from.key, source: 'all' } });
    expect(found.origin?.savedKey).toBe(from.key);
    expect(found.origin?.english).toBe('Mine');
    expect(found.origin?.occurrences.map((m) => m.english)).toEqual(['Newer']);
    expect(found.mine).toEqual([]);
    expect(found.other?.key).not.toBe(text);
  });

  it('is left out when it is gone, or does not use the pattern', async () => {
    const line = await save('帰ってもいいですか。');
    const plain = await save('雨です。');
    await deleteSavedLine(line.key);
    for (const key of [line.key, plain.key]) {
      expect((await familiarExamples(permission, { origin: { kind: 'line', lineKey: key, source: 'all' } })).origin).toBeNull();
    }
  });

  it('keeps its key, English and clip when it was saved with readings in brackets', async () => {
    const text = '窓[まど]を開[あ]けてもいいですか。';
    const plain = '窓を開けてもいいですか。';
    const from = await save(text, { startMs: 1000, translation: 'May I open the window?' });
    await save(plain, { startMs: 9000, translation: 'Elsewhere' });
    // From Mined lines, and from Breakdown, which knows it by the text without the brackets.
    for (const origin of [
      { kind: 'line', lineKey: from.key, source: 'all' },
      { kind: 'text', text: plain, lineKey: from.key },
    ] as const) {
      const found = await familiarExamples(permission, { origin });
      expect(found.origin).toMatchObject({ key: plain, savedKey: from.key, clipKey: from.key, english: 'May I open the window?' });
      expect(found.origin?.occurrences.map((m) => m.english)).toEqual(['Elsewhere']);
      expect(found.mine).toEqual([]);
    }
  });

  it('is not repeated from the history when it was typed with readings in brackets', async () => {
    await addToBreakdownHistory('窓[まど]を開[あ]けてもいいですか。');
    const found = await familiarExamples(permission, { origin: { kind: 'text', text: '窓を開けてもいいですか。' } });
    expect(found.mine).toEqual([]);
  });

  it('can be a typed sentence', async () => {
    const found = await familiarExamples(permission, { origin: { kind: 'text', text: '座ってもいいですか。' } });
    expect(found.origin).toMatchObject({ key: '座ってもいいですか。', english: null, clipKey: null });
  });
});

describe('a large library', () => {
  it('reads candidates a page at a time and stops when it has enough', async () => {
    for (let i = 0; i < 300; i += 1) {
      await save(`${i}番は帰ってもいいですか。`, { startMs: i, sourceRef: i % 2 ? 'videoAAAAAA' : 'videoBBBBBB' });
    }
    reads = [];
    const found = await familiarExamples(permission);
    expect(found.mine).toHaveLength(2);
    expect(reads).toEqual([40]);
    expect(found.cursor.done).toBe(false);
    expect(found.cursor.offset).toBeLessThan(40);
    const further = await moreExamples(permission, found);
    expect(further.more.length).toBeGreaterThan(found.more.length);
    expect(new Set([...further.mine, ...further.more].map((e) => e.key)).size).toBe(further.mine.length + further.more.length);
  }, 120_000);

  it('stops between batches when the pattern changed', async () => {
    await save('帰ってもいいですか。');
    const controller = new AbortController();
    controller.abort();
    await expect(savedMatches(wantedPattern(permission), { want: 2, signal: controller.signal })).rejects.toThrow();
  });
});

describe('a whole round', () => {
  const TABLES = `SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`;
  const everything = async () => {
    const out: Record<string, unknown> = {};
    for (const { name } of await db.getAllAsync<{ name: string }>(TABLES)) out[name] = await db.getAllAsync(`SELECT * FROM "${name}"`);
    return JSON.stringify(out);
  };

  it('writes nothing', async () => {
    await save('帰ってもいいですか。');
    await save('窓を開けてもいいですか。', { startMs: 2000 });
    const before = await everything();
    expect(before).toContain('mined_sentences');
    const items = chooseItems(permission, await familiarExamples(permission), null);
    expect(items.length).toBeGreaterThan(0);
    let round = startRound(permission.id, items);
    for (const type of ['reveal', 'again', 'reveal', 'got', 'skip', 'reveal', 'got'] as const) round = roundReducer(round, { type })!;
    expect(await everything()).toBe(before);
  });
});
