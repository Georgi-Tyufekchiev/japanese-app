import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const stored: Record<string, unknown> = {};
vi.mock('wxt/browser', () => ({
  browser: { storage: { local: { get: async (key: string) => ({ [key]: stored[key] }), set: async () => undefined } } },
}));

import { setDatabase } from '@/services/db/connection';
import { addMyWords } from '@/services/db/myWords';
import { searchWordsInGroup } from '@/services/db/words';
import { NO_WORD_FILTERS } from '@/types/words';
import { setWordKnown } from '@/services/db/wordStates';

import { engineDatabase } from '../../../db/engine';
import { openTestConnection } from '../../../db/__tests__/wasmSupport';
import { LOOKUPS_KEY } from '../../../overlay/lookups';
import { TALLY_KEY } from '../../../overlay/wordTally';
import { loadLookedUpWords, loadNextWords } from '../nextWords';

/** The Words tab's search, as the palette and the phone search. */
const searchWords = (text: string) => searchWordsInGroup(text, NO_WORD_FILTERS, 20);

describe('Next to learn, on the real database', () => {
  beforeAll(async () => setDatabase(engineDatabase((await openTestConnection()).engine)));
  afterAll(() => setDatabase(null));

  it('lists the new words most met in videos and songs, leaving out those known or being learned', async () => {
    const [student] = await searchWords('学生');
    const [teacher] = await searchWords('先生');
    const [school] = await searchWords('学校');
    stored[TALLY_KEY] = {
      [student.id]: { 'youtube:a': 3 },
      [teacher.id]: { 'youtube:a': 1, 'song:b': 1 },
      [school.id]: { 'youtube:a': 5 },
    };
    expect((await loadNextWords()).map((w) => w.id)).toEqual([teacher.id, school.id, student.id]);
    await setWordKnown(teacher.id, true);
    await addMyWords([school.id]);
    expect((await loadNextWords()).map((w) => w.id)).toEqual([student.id]);
  });

  it('lists the new words looked up 3+ times, most first, until they are saved or known', async () => {
    const [student] = await searchWords('会社');
    const [teacher] = await searchWords('電車');
    const [school] = await searchWords('友達');
    const [book] = await searchWords('犬');
    stored[LOOKUPS_KEY] = {
      [student.id]: { n: 3, at: 10 },
      [teacher.id]: { n: 7, at: 5 },
      [school.id]: { n: 2, at: 99 },
      [book.id]: { n: 4, at: 1 },
    };
    const ids = async () => (await loadLookedUpWords()).map((w) => w.id);
    const before = await ids();
    expect(before).toEqual(expect.arrayContaining([teacher.id, book.id, student.id]));
    expect(before).not.toContain(school.id);
    expect(before.indexOf(teacher.id)).toBeLessThan(before.indexOf(book.id));
    expect(before.indexOf(book.id)).toBeLessThan(before.indexOf(student.id));
    await setWordKnown(book.id, true);
    expect(await ids()).not.toContain(book.id);
  });
});
