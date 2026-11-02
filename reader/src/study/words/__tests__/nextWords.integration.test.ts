import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const stored: Record<string, unknown> = {};
vi.mock('wxt/browser', () => ({
  browser: { storage: { local: { get: async (key: string) => ({ [key]: stored[key] }), set: async () => undefined } } },
}));

import { setDatabase } from '@/services/db/connection';
import { addMyWords } from '@/services/db/myWords';
import { searchWords } from '@/services/db/queries';
import { setWordKnown } from '@/services/db/wordStates';

import { engineDatabase } from '../../../db/engine';
import { openTestConnection } from '../../../db/__tests__/wasmSupport';
import { TALLY_KEY } from '../../../overlay/wordTally';
import { loadNextWords } from '../nextWords';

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
});
