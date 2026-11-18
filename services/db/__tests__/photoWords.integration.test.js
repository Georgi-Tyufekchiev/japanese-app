/**
 * Words from a photo against the built assets/dict.db: the lines text recognition reads from a screenshot of a
 * lesson's word table become dictionary words, each with the example line that holds it, and go into My words or
 * a list with the examples kept as saved lines. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

/** A lesson table as Vision reads it: one cell per line, in reading order, with the page's odd bits. */
const LINES = [
  '食べる',
  'たべる',
  'to eat',
  '毎朝パンを食べます。',
  'I eat bread every morning.',
  'トイレ',
  'toilet',
  'トイレはどこですか。',
  'Where is the toilet?',
  '級友（きゅうゆう）',
  'classmate',
  '級友と話しました。',
  '方',
  'かた',
  'person (polite)',
  'あの方は先生です。',
  'That person is a teacher.',
  '勉強する',
  'to study',
  '図書館で勉強します。',
  '— 12 —',
  'ゑゐゑゐ',
];

describeIfBuilt('words from a photo', () => {
  const { findPhotoWords, addPhotoWords, photoWordsAlreadyIn } = require('../photoWords');
  const { getSavedLines } = require('../savedLines');
  const { getMyWords } = require('../myWords');
  const { createCustomList, getWordsInList } = require('../queries');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('finds the table words, with the right entry, a less common and a kana-only word', async () => {
    const { words } = await findPhotoWords(LINES);
    const cells = words.filter((w) => w.from === 'cell');
    expect(cells.map((w) => [w.word.word, w.word.reading])).toEqual([
      ['食べる', 'たべる'],
      ['トイレ', 'トイレ'],
      ['級友', 'きゅうゆう'],
      ['方', 'かた'],
      ['勉強', 'べんきょう'],
    ]);
    // 級友 is a less common word (lists and My words may hold it); トイレ is kana only.
    expect(cells[2].word.common).toBe(false);
    expect(cells[1].word.id % 100).toBe(99);
    // Each word once; the readings (たべる, かた) are not words of their own.
    expect(new Set(words.map((w) => w.word.id)).size).toBe(words.length);
    expect(words.map((w) => w.text)).not.toContain('たべる');
    expect(words.map((w) => w.text)).not.toContain('かた');
  });

  it('keeps the content words of the example sentences apart, without particles or the copula', async () => {
    const { words } = await findPhotoWords(LINES);
    const fromLines = words.filter((w) => w.from === 'line').map((w) => w.word.word);
    expect(fromLines).toEqual(expect.arrayContaining(['毎朝', 'パン', '図書館', '先生']));
    for (const grammar of ['を', 'は', 'です', 'で', 'と', 'か']) expect(fromLines).not.toContain(grammar);
  });

  it('picks the example line after each word, with the English under it when it reads as a sentence', async () => {
    const { words } = await findPhotoWords(LINES);
    const example = (spelling) => words.find((w) => w.word.word === spelling && w.from === 'cell').example;
    expect(example('食べる')).toEqual({ text: '毎朝パンを食べます。', translation: 'I eat bread every morning.' });
    expect(example('トイレ')).toEqual({ text: 'トイレはどこですか。', translation: 'Where is the toilet?' });
    expect(example('級友')).toEqual({ text: '級友と話しました。', translation: '' });
    expect(example('方')).toEqual({ text: 'あの方は先生です。', translation: 'That person is a teacher.' });
    expect(example('勉強')).toEqual({ text: '図書館で勉強します。', translation: '' });
  });

  it('skips the English and the page number, and shows the line it found nothing in', async () => {
    const { missed, englishLines } = await findPhotoWords(LINES);
    expect(missed).toEqual(['ゑゐゑゐ']);
    expect(englishLines).toBe(8);
  });

  it('adds the chosen words to My words with their examples as saved lines, and knows what is already there', async () => {
    const { words } = await findPhotoWords(LINES);
    const cells = words.filter((w) => w.from === 'cell');
    const items = cells.map((w) => ({ wordId: w.word.id, example: w.example }));
    const ids = items.map((i) => i.wordId);

    expect(await photoWordsAlreadyIn({ kind: 'mine' }, ids)).toEqual(new Set());
    const first = await addPhotoWords({ kind: 'mine' }, items);
    expect(first).toEqual({ added: 5, already: 0, listId: null, examples: 5 });
    expect((await getMyWords()).map((w) => w.id).sort()).toEqual([...ids].sort());
    expect(await photoWordsAlreadyIn({ kind: 'mine' }, ids)).toEqual(new Set(ids));

    const lines = await getSavedLines();
    expect(lines).toHaveLength(5);
    const taberu = lines.find((l) => l.wordId === cells[0].word.id);
    expect(taberu).toMatchObject({
      text: '毎朝パンを食べます。',
      translation: 'I eat bread every morning.',
      translationBy: null,
      sourceKind: 'text',
      sourceTitle: 'From a photo',
    });

    // Again: nothing new, and the same lines (keyed by word and text), not copies.
    expect(await addPhotoWords({ kind: 'mine' }, items)).toMatchObject({ added: 0, already: 5 });
    expect(await getSavedLines()).toHaveLength(5);
  });

  it('adds to an existing list or a new one, in the photo order, without examples when none are given', async () => {
    const { words } = await findPhotoWords(LINES);
    const cells = words.filter((w) => w.from === 'cell');
    const lesson = await createCustomList('Lesson 3');
    await addPhotoWords({ kind: 'list', listId: lesson }, [{ wordId: cells[0].word.id, example: null }]);
    expect(await photoWordsAlreadyIn({ kind: 'list', listId: lesson }, cells.map((w) => w.word.id))).toEqual(
      new Set([cells[0].word.id]),
    );

    const result = await addPhotoWords(
      { kind: 'newList', name: 'Photo words' },
      cells.map((w) => ({ wordId: w.word.id, example: null })),
    );
    expect(result).toMatchObject({ added: 5, already: 0, examples: 0 });
    expect((await getWordsInList(result.listId)).map((w) => w.word)).toEqual(['食べる', 'トイレ', '級友', '方', '勉強']);
    expect(await getSavedLines()).toHaveLength(0);
    await expect(addPhotoWords({ kind: 'list', listId: 9999 }, [{ wordId: cells[0].word.id, example: null }])).rejects.toThrow(
      'no longer exists',
    );
  });
});
