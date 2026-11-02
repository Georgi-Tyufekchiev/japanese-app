import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import { setDatabase } from '@/services/db/connection';
import { getMyWords } from '@/services/db/myWords';
import { getSavedLines } from '@/services/db/savedLines';
import { getWordKnowledge } from '@/services/db/wordStates';

import { runApi, type WordPlaces } from '../api';
import { engineDatabase } from '../engine';
import { checkApiRequest } from '../protocol';
import { openTestConnection } from './wasmSupport';

describe('Save to… from the overlay, on the real database', () => {
  beforeAll(async () => setDatabase(engineDatabase((await openTestConnection()).engine)));
  afterAll(() => setDatabase(null));

  it('saves a word to My words and the channel’s list, with its line', async () => {
    const [line] = (await runApi(checkApiRequest({ id: 1, kind: 'api', call: 'breakdown', lines: ['昨日は映画を見た。'] }))) as SentenceBreakdown[];
    const movie = line.pieces.find((p) => p.kind === 'word' && p.text === '映画');
    if (movie?.kind !== 'word') throw new Error('映画 not found');
    const wordId = movie.match.word.id;

    const places = (await runApi(
      checkApiRequest({
        id: 2,
        kind: 'api',
        call: 'save',
        wordIds: [wordId],
        myWords: true,
        listIds: [],
        newList: 'Enjoy Japanese · words',
        line: { text: '昨日は映画を見た。', translation: 'I saw a movie yesterday.', sourceKind: 'youtube', sourceRef: 'IxcAKhB3_HI', sourceTitle: 'News', startMs: 61_000, endMs: 63_500 },
      }),
    )) as WordPlaces;
    expect(places).toMatchObject({ myWords: true });
    expect(places.lists.map((l) => l.name)).toContain('Enjoy Japanese · words');
    expect((await getMyWords()).map((w) => w.id)).toContain(wordId);
    expect((await getWordKnowledge([wordId])).get(wordId)).toBe('learning');
    expect(await getSavedLines({ wordId })).toMatchObject([
      { text: '昨日は映画を見た。', translation: 'I saw a movie yesterday.', sourceRef: 'IxcAKhB3_HI', startMs: 61_000 },
    ]);
  });

  // The protocol refuses an empty request (checkApiRequest); runApi itself copes too.
  it('answers for no words at all without failing, and saves nothing', async () => {
    const before = (await getMyWords()).length;
    const empty = (await runApi({ call: 'places', wordIds: [] })) as WordPlaces;
    expect(empty).toMatchObject({ myWords: false, inLists: [] });
    await runApi({ call: 'save', wordIds: [], myWords: true, listIds: [], newList: 'Nothing · words', line: null });
    expect((await getMyWords()).length).toBe(before);
    expect(empty.lists.map((l) => l.name)).not.toContain('Nothing · words');
  });
});
