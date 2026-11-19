/**
 * The lesson page against the built dictionary (lesson 12: adjectives, so a na-adjective shows its na).
 * Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('lesson page', () => {
  const { lessonPatterns } = require('../../../utils/grammarPatterns');
  const lesson = require('../lesson');
  const grammar = require('../grammar');
  const queries = require('../queries');
  const words = require('../words');
  const wordStates = require('../wordStates');
  const savedLines = require('../savedLines');
  const backup = require('../backup');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('shows the words, kanji, patterns and lines of the lesson, with nothing known yet', async () => {
    const page = await lesson.getLessonPage(12);
    expect(page.lesson).toBe(12);
    expect(page.missing).toEqual([]);
    expect(page.linkedListName).toBeNull();
    expect(page.list).toBeNull();
    expect(page.patterns).toEqual(lessonPatterns(12));
    expect(page.patterns.length).toBeGreaterThan(0);
    expect(page.words.map((w) => w.word.reading)).toEqual(expect.arrayContaining(['かんたん', 'ちかい', 'すずしい']));
    expect(page.words.every((w) => w.knowledge === 'new')).toBe(true);
    // A na-adjective shows its na, an i-adjective does not.
    const byReading = (reading) => page.words.find((w) => w.word.reading === reading);
    expect(byReading('かんたん').form).toBe('簡単な');
    expect(byReading('ちかい').form).toBe('近い');
    // Kanji of the words, with a status name (no row = New).
    const literals = page.kanji.map((k) => k.kanji.literal);
    expect(literals).toEqual(expect.arrayContaining(['簡', '単', '近', '遠']));
    expect(page.kanji.every((k) => k.status === null && k.statusName === 'New')).toBe(true);
    expect(page.counts).toMatchObject({ wordsKnown: 0, kanjiStarted: 0, patterns: page.patterns.length });
    expect(page.counts.wordsTotal).toBe(page.words.length);
    expect(page.counts.kanjiTotal).toBe(page.kanji.length);
    expect(page.summary).toBe(
      `0 of ${page.words.length} words known · 0 of ${page.kanji.length} kanji started · ${page.patterns.length} patterns`,
    );
    // Corpus lines for the patterns, each with the highlighted pieces.
    expect(page.lines.length).toBeGreaterThan(0);
    for (const line of page.lines) {
      expect(page.patterns.map((p) => p.id)).toContain(line.patternId);
      expect(line.example.highlight.length).toBeGreaterThan(0);
      expect(line.source).toBe('corpus');
    }
  });

  it('counts known words and started kanji, and names the status', async () => {
    const found = (await words.findWordsFor([{ text: '簡単', reading: 'かんたん' }])).get('簡単|かんたん');
    await wordStates.setWordKnown(found.id, true);
    const [kan] = await queries.getKanjiSummaries(['簡']);
    await mockDb.runAsync('INSERT INTO writing_progress (kanji_id, box, updated_at) VALUES (?, ?, ?)', kan.id, 3, '2026-11-01T00:00:00Z');

    const page = await lesson.getLessonPage(12);
    expect(page.words.find((w) => w.word.id === found.id).knowledge).toBe('known');
    expect(page.counts.wordsKnown).toBe(1);
    expect(page.kanji.find((k) => k.kanji.literal === '簡')).toMatchObject({ status: 3, statusName: 'Confident' });
    expect(page.counts.kanjiStarted).toBe(1);
    expect(page.summary).toMatch(/^1 of \d+ words known · 1 of \d+ kanji started/);
  });

  it('adds the linked list words and kanji once each, and the saved lines before the corpus ones', async () => {
    // 簡単 is a preset word too and must not appear twice; 机 (desk) is only in the list.
    const found = await words.findWordsFor([{ text: '机' }, { text: '簡単', reading: 'かんたん' }]);
    const desk = found.get('机');
    const simple = found.get('簡単|かんたん');
    expect(desk).toBeDefined();
    const listId = await queries.createCustomList('MNN 12 · words');
    await queries.setWordInList(listId, desk.id, true);
    await queries.setWordInList(listId, simple.id, true);
    // The name is matched without regard to case.
    await grammar.updateGrammarSettings({ lessonLists: { 12: 'mnn 12 · WORDS' } });

    const pattern = lessonPatterns(12)[0];
    await savedLines.saveLine(
      {
        text: pattern.example.ja.replace(/\[[^\]]*\]/g, ''),
        translation: pattern.example.en,
        translationBy: null,
        card: null,
        wordId: null,
        sourceKind: 'text',
        sourceRef: 'test',
        sourceTitle: 'Test',
        startMs: 0,
        endMs: 0,
      },
      new Date(Date.UTC(2026, 10, 1)),
    );

    const page = await lesson.getLessonPage(12);
    expect(page.linkedListName).toBe('mnn 12 · WORDS');
    expect(page.list).toMatchObject({ id: listId, name: 'MNN 12 · words', wordCount: 2 });
    const ids = page.words.map((w) => w.word.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(page.words.find((w) => w.word.id === simple.id).source).toBe('word');
    expect(page.words[page.words.length - 1]).toMatchObject({ source: 'list', word: { id: desk.id } });
    expect(page.kanji.map((k) => k.kanji.literal)).toContain('机');
    const own = page.lines.filter((l) => l.patternId === pattern.id).map((l) => l.source);
    expect(own[0]).toBe('saved');
    if (own.includes('corpus')) expect(own.indexOf('corpus')).toBeGreaterThan(own.lastIndexOf('saved'));
  });

  it('is a writing source, the kanji of the lesson for the queue, new kanji and practice', async () => {
    const writing = require('../writing');
    const source = { kind: 'lesson', lesson: 12 };
    const page = await lesson.getLessonPage(12);
    const literals = page.kanji.map((k) => k.kanji.literal);
    expect(literals.length).toBeGreaterThan(0);
    expect(await lesson.getLessonKanjiLiterals(12)).toEqual(expect.arrayContaining(literals));

    // Nothing started: all new, only the lesson's kanji, up to the daily allowance.
    const queue = await writing.getWritingQueue(source, 3);
    expect(queue.due).toEqual([]);
    expect(queue.fresh).toHaveLength(3);
    for (const k of queue.fresh) expect(literals).toContain(k.literal);
    const more = await writing.getNewKanji(source, 100);
    expect(more.map((k) => k.literal).sort()).toEqual([...literals].sort());

    // Practice covers the whole lesson, started or not, and skips what was just practised.
    const [first] = literals;
    const [kan] = await queries.getKanjiSummaries([first]);
    const practice = await writing.getWritingPracticeQueue(source, [], 100);
    expect(practice.map((k) => k.literal).sort()).toEqual([...literals].sort());
    const rest = await writing.getWritingPracticeQueue(source, [kan.id], 100);
    expect(rest.map((k) => k.literal)).not.toContain(first);

    // A lesson without words has no kanji, so nothing to write.
    expect(await writing.getWritingPracticeQueue({ kind: 'lesson', lesson: 49 }, [], 100)).toEqual([]);
  });

  it('ignores a linked list that no longer exists, and has nothing for a lesson the preset lacks', async () => {
    await grammar.updateGrammarSettings({ lessonLists: { 12: 'Gone' } });
    const page = await lesson.getLessonPage(12);
    expect(page.linkedListName).toBe('Gone');
    expect(page.list).toBeNull();
    expect(page.words.length).toBeGreaterThan(0);
    const empty = await lesson.getLessonPage(49);
    expect(empty.words).toEqual([]);
    expect(empty.kanji).toEqual([]);
    expect(empty.patterns).toEqual(lessonPatterns(49));
  });

  it('validates the linked lists in the grammar settings and keeps them through a backup and a restore', async () => {
    expect((await grammar.getGrammarSettings()).lessonLists).toEqual({});
    await grammar.updateGrammarSettings({ lesson: 12, lessonLists: { 12: 'MNN 12 · words', 99: 'bad', 3: '' } });
    expect(await grammar.getGrammarSettings()).toMatchObject({ lesson: 12, lessonLists: { 12: 'MNN 12 · words' } });
    // Changing another part of the setting keeps them.
    await grammar.updateGrammarSettings({ view: 'lesson' });
    expect((await grammar.getGrammarSettings()).lessonLists).toEqual({ 12: 'MNN 12 · words' });

    const snapshot = await backup.createUserDataSnapshot();
    expect(snapshot.settings.grammar).toMatchObject({ lessonLists: { 12: 'MNN 12 · words' } });
    mockDb = createNodeDatabase();
    await backup.importUserDataFromJson(JSON.stringify(snapshot));
    expect((await grammar.getGrammarSettings()).lessonLists).toEqual({ 12: 'MNN 12 · words' });
  });
});
