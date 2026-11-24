/**
 * Settings point at lists by name, never by row id (ids differ between devices and change on a restore): the writing
 * source, the kanji of the day's, Practice's lists, the mixed review's lists and the lists first. A restore keeps the
 * ids of the lists that are already here, a rename carries the settings along, and a list that is gone reads as all
 * kanji everywhere (Today counts what the session would hold). Against the built dict.db.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

(hasDictionary ? describe : describe.skip)('settings that point at lists', () => {
  const backup = require('../backup');
  const queries = require('../queries');
  // The Words tab's search (one spelling per entry), as the phone and Onigi Reader search.
  const searchWords = (text) =>
    require('../words').searchWordsInGroup(text, require('../../../types/words').NO_WORD_FILTERS, 50);
  const writing = require('../writing');
  const settings = require('../settings');
  const drills = require('../drills');
  const flashcards = require('../flashcards');
  const grammar = require('../grammar');
  const today = require('../today');
  const kanjiId = (literal) => literal.codePointAt(0);
  const find = async (word) => (await searchWords(word)).find((w) => w.word === word);
  const writeRaw = (key, value) =>
    mockDb.runAsync('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)', key, JSON.stringify(value), '2026-11-01T00:00:00.000Z');
  const readRaw = async (key) => JSON.parse((await mockDb.getFirstAsync('SELECT value FROM settings WHERE key = ?', key)).value);

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  /** Two lists, the second with a kanji and a word (the source and Practice's list). */
  async function twoLists() {
    const first = await queries.createCustomList('Später');
    const verbs = await queries.createCustomList('Ärger');
    await queries.setKanjiInList(verbs, kanjiId('曜'), true);
    await queries.setWordInList(verbs, (await find('学校')).id, true);
    return { first, verbs };
  }

  it('stores list names and finds them again after a restore on a device whose ids differ', async () => {
    const { first, verbs } = await twoLists();
    await writing.updateWritingSettings({ source: { kind: 'list', list: 'Ärger' } });
    await settings.updateUiSettings({ kanjiOfTheDaySource: { kind: 'list', list: 'Ärger' } });
    await drills.updateDrillSettings({ source: { kind: 'lists', listIds: [verbs, first] } });
    await flashcards.updateMixSettings({ verbListId: verbs, extraLists: [{ listId: verbs, count: 3 }] });
    // Stored by name, so nothing in user.db's settings holds this device's ids.
    expect((await readRaw('drills')).source).toEqual({ kind: 'lists', lists: ['Ärger', 'Später'] });
    expect(await readRaw('mix')).toMatchObject({ verbList: 'Ärger', adjectiveList: null, extraLists: [{ list: 'Ärger', count: 3 }] });
    const json = JSON.stringify(await backup.createUserDataSnapshot());

    // Another device, whose ids were used up by lists of its own (a restore replaces them).
    mockDb = createNodeDatabase();
    await queries.createCustomList('Elsewhere');
    await queries.createCustomList('Somewhere');
    await backup.importUserDataFromJson(json);
    const lists = await queries.getCustomLists();
    const id = (name) => lists.find((l) => l.name === name).id;
    expect(lists.map((l) => l.name).sort()).toEqual(['Später', 'Ärger'].sort());
    expect(id('Ärger')).not.toBe(verbs);

    const source = await writing.getUsableWritingSource((await writing.getWritingSettings()).source);
    expect(source).toEqual({ kind: 'list', listId: id('Ärger') });
    expect(await writing.getUsableWritingSource((await settings.getUiSettings()).kanjiOfTheDaySource)).toEqual(source);
    expect((await today.getTodayPlan()).writingSource).toBe(`list:${id('Ärger')}`);
    // Später has no words: Practice leaves it out.
    expect((await drills.getDrillSettings()).source).toEqual({ kind: 'lists', listIds: [id('Ärger')] });
    expect(await flashcards.getMixSettings()).toMatchObject({
      verbListId: id('Ärger'),
      adjectiveListId: null,
      extraLists: [{ listId: id('Ärger'), count: 3 }],
    });
  });

  it('reads old id-shaped settings while the list is here, and backs them up by name', async () => {
    const { verbs } = await twoLists();
    await writeRaw('writing', { source: { kind: 'list', listId: verbs }, dailyNewLimit: 7 });
    await writeRaw('ui', { kanjiOfTheDaySource: { kind: 'list', listId: verbs } });
    await writeRaw('drills', { source: { kind: 'lists', listIds: [verbs] } });
    await writeRaw('mix', { listId: verbs, extraLists: [{ listId: verbs, count: 2 }] });

    expect(await writing.getUsableWritingSource((await writing.getWritingSettings()).source)).toEqual({ kind: 'list', listId: verbs });
    expect((await drills.getDrillSettings()).source).toEqual({ kind: 'lists', listIds: [verbs] });
    expect(await flashcards.getMixSettings()).toMatchObject({ verbListId: verbs, adjectiveListId: verbs });

    const snapshot = await backup.createUserDataSnapshot();
    expect(snapshot.settings.writing).toEqual({ source: { kind: 'list', list: 'Ärger' }, dailyNewLimit: 7 });
    expect(snapshot.settings.ui).toEqual({ kanjiOfTheDaySource: { kind: 'list', list: 'Ärger' } });
    expect(snapshot.settings.drills).toEqual({ source: { kind: 'lists', lists: ['Ärger'] } });
    expect(snapshot.settings.mix).toEqual({ verbList: 'Ärger', adjectiveList: 'Ärger', extraLists: [{ list: 'Ärger', count: 2 }] });
  });

  it('counts Today from all kanji when the saved list is gone, as the Review tab and the session do', async () => {
    const { verbs } = await twoLists();
    await writing.updateWritingSettings({ source: { kind: 'list', list: 'Ärger' } });
    await queries.deleteCustomList(verbs);
    const saved = (await writing.getWritingSettings()).source;
    expect(saved).toEqual({ kind: 'list', list: 'Ärger' });
    expect(await writing.getUsableWritingSource(saved)).toEqual({ kind: 'all' });
    // A route made before the list went (`list:ID`) is all kanji too.
    expect(await writing.getUsableWritingSource({ kind: 'list', listId: verbs })).toEqual({ kind: 'all' });

    const plan = await today.getTodayPlan();
    const all = await writing.getWritingQueue({ kind: 'all' }, (await writing.getWritingSettings()).dailyNewLimit);
    expect(plan.writingSource).toBe('all');
    expect(plan.writing).toEqual({ due: all.due.length, fresh: all.fresh.length });
    expect(plan.writing.fresh).toBeGreaterThan(0);
  });

  it('keeps the ids of the lists that are here when a backup is restored over them', async () => {
    const { first, verbs } = await twoLists();
    const json = JSON.stringify(await backup.createUserDataSnapshot());
    await queries.createCustomList('Only here');
    await backup.importUserDataFromJson(json);
    const lists = await queries.getCustomLists();
    expect(lists.map((l) => [l.name, l.id]).sort()).toEqual(
      [
        ['Später', first],
        ['Ärger', verbs],
      ].sort(),
    );
    expect((await queries.getKanjiInList(verbs)).map((k) => k.literal)).toEqual(['曜']);
    // A list new to this device gets an id no list here had.
    const snapshot = await backup.createUserDataSnapshot();
    snapshot.customLists.push({ ...snapshot.customLists[0], name: 'New one' });
    await backup.importUserDataFromJson(JSON.stringify(snapshot));
    const added = (await queries.getCustomLists()).find((l) => l.name === 'New one');
    expect(added.id).toBeGreaterThan(Math.max(first, verbs) + 1);
  });

  it('renames the list in every setting that names it, and only there', async () => {
    const { verbs } = await twoLists();
    await writing.updateWritingSettings({ source: { kind: 'list', list: 'ärger' } });
    await settings.updateUiSettings({ kanjiOfTheDaySource: { kind: 'jlpt', level: 5 } });
    await drills.updateDrillSettings({ source: { kind: 'lists', listIds: [verbs] } });
    await flashcards.updateMixSettings({ verbListId: verbs });
    await flashcards.updateFlashcardSettings({ priorityLists: ['Später', 'ÄRGER'] });
    await grammar.updateGrammarSettings({ lessonLists: { 3: 'Ärger', 4: 'Später' } });
    const uiBefore = await mockDb.getFirstAsync("SELECT value, updated_at FROM settings WHERE key = 'ui'");

    await queries.renameCustomList(verbs, 'Verbs');
    expect((await writing.getWritingSettings()).source).toEqual({ kind: 'list', list: 'Verbs' });
    expect((await readRaw('drills')).source).toEqual({ kind: 'lists', lists: ['Verbs'] });
    expect((await readRaw('mix')).verbList).toBe('Verbs');
    expect((await flashcards.getFlashcardSettings()).priorityLists).toEqual(['Später', 'Verbs']);
    expect((await grammar.getGrammarSettings()).lessonLists).toEqual({ 3: 'Verbs', 4: 'Später' });
    // An area that does not name the list is not written (a sync would take it as a change).
    expect(await mockDb.getFirstAsync("SELECT value, updated_at FROM settings WHERE key = 'ui'")).toEqual(uiBefore);
    expect(await writing.getUsableWritingSource((await writing.getWritingSettings()).source)).toEqual({ kind: 'list', listId: verbs });
  });

  it('matches the lists first by name in any case, beyond ASCII', async () => {
    await twoLists();
    const first = async (priorityLists) => {
      await flashcards.updateFlashcardSettings({ priorityLists });
      return (await writing.getNewKanji({ kind: 'all' }, 1))[0].literal;
    };
    const usual = await first([]);
    expect(usual).not.toBe('曜');
    expect(await first(['ärger'])).toBe('曜');
    expect(await first(['ÄRGER'])).toBe('曜');
    expect(await first(['Später'])).toBe(usual);
  });
});
