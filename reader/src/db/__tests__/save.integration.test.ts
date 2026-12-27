import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import { setDatabase } from '@/services/db/connection';
import { getMyWords } from '@/services/db/myWords';
import { createCustomList, deleteCustomList } from '@/services/db/queries';
import { getSavedLines } from '@/services/db/savedLines';
import { getWordKnowledge } from '@/services/db/wordStates';
import { savedLineKey } from '@/utils/savedLines';

import { runApi, type ApiResults, type WordPlaces } from '../api';
import { engineDatabase } from '../engine';
import { checkApiRequest } from '../protocol';
import { openTestConnection } from './wasmSupport';

describe('Save to… from the overlay, on the real database', () => {
  beforeAll(async () => setDatabase(engineDatabase((await openTestConnection()).engine)));
  afterAll(() => setDatabase(null));

  // A new list and a line in one transaction: a queued write called inside it would never end, hence the limit.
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
  }, 30_000);

  it('keeps the mark of an English line the AI wrote, and refuses a mark on no English or a odd one', async () => {
    const [wordId] = [(await getMyWords())[0]?.id ?? 0];
    const line = { text: '月が出た。', translation: 'The moon came out.', translationBy: 'ai:gemma4:26b', sourceKind: 'youtube', sourceRef: 'IxcAKhB3_HI', sourceTitle: 'News', startMs: 70_000, endMs: 72_000 };
    const request = (l: object) => checkApiRequest({ id: 3, kind: 'api', call: 'save', wordIds: [wordId || 1], myWords: false, listIds: [], newList: null, line: l });
    await runApi(request(line));
    expect(await getSavedLines({ limit: 50 })).toContainEqual(expect.objectContaining({ text: '月が出た。', translationBy: 'ai:gemma4:26b' }));
    expect(() => request({ ...line, translation: '' })).toThrow(/mark/);
    expect(() => request({ ...line, translationBy: 'human' })).toThrow(/mark/);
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

  it('mines a line on its own (no word), and Undo takes back only such a line', async () => {
    const line = { text: '宿題をしてから、遊びます。', translation: '', sourceKind: 'netflix', sourceRef: '81651201', sourceTitle: 'A show · S1 E13', startMs: 90_000, endMs: 92_000 };
    const first = (await runApi(checkApiRequest({ id: 4, kind: 'api', call: 'saveLine', line }))) as ApiResults['saveLine'];
    expect(first.created).toBe(true);
    const { key } = first;
    const saved = (await getSavedLines()).find((l) => l.key === key);
    expect(saved).toMatchObject({ wordId: null, sourceKind: 'netflix', text: line.text });
    // Mining it again is the same line, and not one this mining made (so no Undo is offered for it).
    expect(await runApi(checkApiRequest({ id: 5, kind: 'api', call: 'saveLine', line }))).toEqual({ key, created: false });
    expect((await getSavedLines()).filter((l) => l.key === key)).toHaveLength(1);

    // A line kept with a word is not the overlay's to delete.
    const kept = (await getSavedLines()).find((l) => l.wordId !== null)!;
    await runApi(checkApiRequest({ id: 6, kind: 'api', call: 'deleteLine', key: kept.key }));
    expect((await getSavedLines()).some((l) => l.key === kept.key)).toBe(true);

    await runApi(checkApiRequest({ id: 7, kind: 'api', call: 'deleteLine', key }));
    expect((await getSavedLines()).some((l) => l.key === key)).toBe(false);
  });

  it('answers the keys of the lines already mined from a video, so they show ✓ from the start', async () => {
    const line = { text: '明日は雨が降るでしょう。', translation: 'It will rain tomorrow.', sourceKind: 'youtube' as const, sourceRef: 'abcdefghijk', sourceTitle: 'Weather', startMs: 10_000, endMs: 12_000 };
    const { key } = (await runApi(checkApiRequest({ id: 8, kind: 'api', call: 'saveLine', line }))) as ApiResults['saveLine'];
    await runApi(checkApiRequest({ id: 9, kind: 'api', call: 'saveLine', line: { ...line, sourceRef: 'zzzzzzzzzzz' } }));
    expect(key).toBe(savedLineKey({ ...line, wordId: null }));
    expect(await runApi(checkApiRequest({ id: 10, kind: 'api', call: 'minedKeys', sourceKind: 'youtube', sourceRef: 'abcdefghijk' }))).toEqual([key]);
    expect(await runApi(checkApiRequest({ id: 11, kind: 'api', call: 'minedKeys', sourceKind: 'netflix', sourceRef: 'abcdefghijk' }))).toEqual([]);
    // Mining it again with no English (the track's English gone) keeps the English it has.
    await runApi(checkApiRequest({ id: 12, kind: 'api', call: 'saveLine', line: { ...line, translation: '' } }));
    expect((await getSavedLines()).find((l) => l.key === key)).toMatchObject({ translation: 'It will rain tomorrow.' });
  });

  it('leaves out a list that is gone, so the word is still saved (a remembered list after a sync)', async () => {
    const [line] = (await runApi(checkApiRequest({ id: 13, kind: 'api', call: 'breakdown', lines: ['猫が好きです。'] }))) as SentenceBreakdown[];
    const cat = line.pieces.find((p) => p.kind === 'word' && p.text === '猫');
    if (cat?.kind !== 'word') throw new Error('猫 not found');
    const wordId = cat.match.word.id;
    const gone = await createCustomList('Deleted since');
    await deleteCustomList(gone);
    const kept = await createCustomList('Animals');
    const places = (await runApi(
      checkApiRequest({ id: 14, kind: 'api', call: 'save', wordIds: [wordId], myWords: false, listIds: [gone, kept, 999_999], newList: null, line: null }),
    )) as WordPlaces;
    expect(places.myWords).toBe(true);
    expect(places.inLists).toEqual([kept]);
    expect(places.lists.map((l) => l.id)).not.toContain(gone);
  });

  it('says where several words all are in one answer', async () => {
    const lines = (await runApi(checkApiRequest({ id: 15, kind: 'api', call: 'breakdown', lines: ['犬と鳥。'] }))) as SentenceBreakdown[];
    const ids = lines[0].pieces.flatMap((p) => (p.kind === 'word' && (p.text === '犬' || p.text === '鳥') ? [p.match.word.id] : []));
    expect(ids).toHaveLength(2);
    const list = await createCustomList('Pets');
    await runApi(checkApiRequest({ id: 16, kind: 'api', call: 'save', wordIds: [ids[0]], myWords: false, listIds: [list], newList: null, line: null }));
    // One in My words and the list: the pair is in neither.
    expect(await runApi(checkApiRequest({ id: 17, kind: 'api', call: 'places', wordIds: ids }))).toMatchObject({ myWords: false, inLists: [] });
    await runApi(checkApiRequest({ id: 18, kind: 'api', call: 'save', wordIds: ids, myWords: false, listIds: [list], newList: null, line: null }));
    expect(await runApi(checkApiRequest({ id: 19, kind: 'api', call: 'places', wordIds: ids }))).toMatchObject({ myWords: true, inLists: [list] });
  });
});
