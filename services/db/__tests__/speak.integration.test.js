/**
 * The Speak section's sets and what Repeat after me says (docs/speaking.md 4.1, 5.6): My words, the lists with words,
 * the kanji being written (most recently studied first) and the saved lines; a word's line is its card's example.
 * Against the built dict.db; skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('Speak sets', () => {
  const queries = require('../queries');
  // The Words tab's search (one spelling per entry), as the phone and Onigi Reader search.
  const searchWords = (text) =>
    require('../words').searchWordsInGroup(text, require('../../../types/words').NO_WORD_FILTERS, 50);
  const myWords = require('../myWords');
  const savedLines = require('../savedLines');
  const speak = require('../speak');
  const { getCardExample } = require('../cardExample');
  const find = async (word) => (await searchWords(word)).find((w) => w.word === word);
  const cp = (literal) => literal.codePointAt(0);

  const startKanji = async (literal, updatedAt, writtenAt) => {
    await mockDb.runAsync('INSERT INTO writing_progress (kanji_id, box, updated_at) VALUES (?, 2, ?)', cp(literal), updatedAt);
    if (writtenAt) {
      await mockDb.runAsync("INSERT INTO review_log (kanji_id, mode, grade, reviewed_at) VALUES (?, 'writing', 1, ?)", cp(literal), writtenAt);
    }
  };
  const line = (text, wordId = null) => ({
    text,
    translation: '',
    card: null,
    wordId,
    sourceKind: 'text',
    sourceRef: text,
    sourceTitle: '',
    startMs: null,
    endMs: null,
  });

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('has no sets for a new learner', async () => {
    expect(await speak.getSpeakSets()).toEqual([]);
  });

  it('lists My words, the lists with words, the kanji being written and Saved lines, in that order', async () => {
    const taberu = await find('食べる');
    const nomu = await find('飲む');
    await myWords.addMyWords([taberu.id]);
    const empty = await queries.createCustomList('Empty');
    const lesson = await queries.createCustomList('Lesson 4');
    await queries.addWordsToList(lesson, [nomu.id, taberu.id]);
    await queries.addKanjiToList(empty, [cp('水')]);
    // 食 was set first but written last; 水 written earlier; 山 set, never written (its set time counts).
    await startKanji('食', '2026-10-01T00:00:00Z', '2026-11-20T08:00:00Z');
    await startKanji('水', '2026-10-02T00:00:00Z', '2026-11-10T08:00:00Z');
    await startKanji('山', '2026-11-15T00:00:00Z');
    await savedLines.saveLine(line('雨が降っている。'));

    const sets = await speak.getSpeakSets();
    expect(sets.map((s) => s.key)).toEqual(['mine', `list:${lesson}`, `kanji:${cp('食')}`, `kanji:${cp('山')}`, `kanji:${cp('水')}`, 'lines']);
    expect(sets[0]).toMatchObject({ title: 'My words', count: 2, detail: null });
    expect(sets[1]).toMatchObject({ title: 'Lesson 4', count: 2 });
    expect(sets[2]).toMatchObject({ title: '食', detail: 'eat' });
    expect(sets[2].count).toBeGreaterThan(1);
    expect(sets[2].count).toBeLessThanOrEqual(speak.KANJI_SET_WORDS);
    expect(sets[5]).toMatchObject({ title: 'Saved lines', count: 1 });
  });

  it('offers only the most recently studied kanji', async () => {
    const literals = [...'一二三四五六七八九十'];
    for (const [i, literal] of literals.entries()) await startKanji(literal, `2026-11-${String(10 + i).padStart(2, '0')}T00:00:00Z`);
    const kanji = (await speak.getSpeakSets()).filter((s) => s.ref.kind === 'kanji');
    expect(kanji).toHaveLength(speak.SPEAK_KANJI_SETS);
    expect(kanji[0].title).toBe('十');
  });

  it("gives each set's items in order, a word said by its reading", async () => {
    const ids = [];
    for (const w of ['学校', '先生', '出来る']) ids.push((await find(w)).id);
    const list = await queries.createCustomList('Class');
    await queries.addWordsToList(list, ids);
    const set = await speak.getRepeatSet({ kind: 'list', listId: list });
    expect(set.title).toBe('Class');
    expect(set.items.map((i) => i.wordId)).toEqual(ids);
    expect(set.items[0]).toMatchObject({ kind: 'word', spoken: 'がっこう' });
    // Usually written in kana: shown in kana.
    expect(set.items[2].segments).toEqual([{ text: 'できる' }]);
    // My words: newest first.
    expect((await speak.getRepeatSet({ kind: 'mine' })).items).toHaveLength(3);
    expect(await speak.getRepeatSet({ kind: 'list', listId: 999 })).toBeNull();
  });

  it("gives a kanji's words in the kanji page's order", async () => {
    const set = await speak.getRepeatSet({ kind: 'kanji', kanjiId: cp('食') });
    expect(set.title).toBe('食');
    const page = (await queries.getWordsForKanji(cp('食'))).slice(0, speak.KANJI_SET_WORDS).map((w) => w.id);
    expect(set.items.map((i) => i.wordId)).toEqual(page);
    expect(set.items.map((i) => i.spoken)).toContain('たべる');
  });

  it("says after a word the line its card's back shows, and a saved line with furigana", async () => {
    const school = await find('学校');
    await myWords.addMyWords([school.id]);
    const [item] = (await speak.getRepeatSet({ kind: 'mine' })).items;
    const said = await speak.getRepeatLine(item, new Date(2026, 10, 23));
    const card = await getCardExample(await queries.getSentencesForWord(school.id), school.id, new Date(2026, 10, 23));
    expect(said.text).toBe(card.sentence.japanese);
    expect(said.segments.map((s) => s.text).join('')).toBe(said.text);
    expect(said.segments.some((s) => s.reading)).toBe(true);

    await savedLines.saveLine(line('私は学校に行きます。'));
    const { items } = await speak.getRepeatSet({ kind: 'lines' });
    expect(items).toEqual([expect.objectContaining({ kind: 'line', text: '私は学校に行きます。' })]);
    const saved = await speak.getRepeatLine(items[0]);
    expect(saved.text).toBe('私は学校に行きます。');
    expect(saved.segments.map((s) => s.text).join('')).toBe(saved.text);
    expect(saved.segments.flatMap((s) => (s.reading ? [s.reading] : [])).join('')).toContain('がっこう');
  });

  it('never says an AI-written line (flag 256): those are only a word example, marked ✦', async () => {
    // A word whose only stored line is AI-written: it has nothing to repeat.
    const row = await mockDb.getFirstAsync(
      `SELECT sw.word_id AS id FROM sentence_words sw JOIN sentences s ON s.id = sw.sentence_id
        GROUP BY sw.word_id HAVING SUM((s.flags & 256) = 0) = 0 LIMIT 1`,
    );
    expect(row).toBeTruthy();
    expect((await queries.getSentencesForWord(row.id)).length).toBeGreaterThan(0);
    const item = { kind: 'word', key: `w${row.id}`, wordId: row.id, spoken: '', segments: [] };
    expect(await speak.getRepeatLine(item, new Date(2026, 10, 23))).toBeNull();
  });
});
