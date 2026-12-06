/**
 * The Verb forms page's "Your verb" (`getLearnerVerbs`): the learner's verbs from My words, flashcards and words marked
 * known, the most recently studied first, nouns (a noun + する too) left out. Against the built dict.db; skipped until
 * `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('the learner’s verbs', () => {
  const words = require('../words');
  const find = async (word) =>
    (await words.searchWordsInGroup(word, require('../../../types/words').NO_WORD_FILTERS, 50)).find((w) => w.word === word);

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('has none for a new learner', async () => {
    expect(await words.getLearnerVerbs()).toEqual([]);
  });

  it('lists the verbs of My words, flashcards and known words, most recent first, without nouns', async () => {
    const [taberu, kaku, iku, gakkou, benkyou] = await Promise.all(['食べる', '書く', '行く', '学校', '勉強'].map(find));
    expect(benkyou.conjugation).toBe('vs');
    await mockDb.runAsync(
      'INSERT INTO my_words (word_id, added_at) VALUES (?, ?), (?, ?), (?, ?)',
      taberu.id, '2026-10-01T10:00:00.000Z', gakkou.id, '2026-10-05T10:00:00.000Z', benkyou.id, '2026-10-06T10:00:00.000Z',
    );
    await mockDb.runAsync(
      `INSERT INTO srs_cards (kind, ref_id, repetition, interval, due_date, lapses, created_at, last_reviewed_at)
       VALUES ('word', ?, 1, 1, '2026-10-04', 0, '2026-10-01T10:00:00.000Z', '2026-10-03T10:00:00.000Z'),
              ('word', ?, 1, 1, '2026-10-04', 0, '2026-09-01T10:00:00.000Z', '2026-10-02T09:00:00.000Z')`,
      kaku.id,
      taberu.id,
    );
    await mockDb.runAsync("INSERT INTO word_states (word_id, state, updated_at) VALUES (?, 'known', '2026-10-02T10:00:00.000Z')", iku.id);
    // 書く reviewed 3 Oct, 行く marked known 2 Oct 10:00, 食べる reviewed 2 Oct 9:00 (added 1 Oct: its latest counts).
    const verbs = (await words.getLearnerVerbs()).map((w) => w.word);
    expect(verbs).toEqual(['書く', '行く', '食べる']);
    expect(await words.getLearnerVerbs(1)).toHaveLength(1);
  });
});
