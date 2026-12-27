/**
 * The lesson page against the built dictionary (lesson 12: adjectives, so a na-adjective shows its na).
 * Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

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
  const { mergeAndApply } = require('../syncApply');
  const { parseBackupSnapshot } = require('../backupFormat');
  const { lessonNoteKey } = require('../../../utils/lessonNotes');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  /** Starts kanji the way a first writing review does: a `writing_progress` row. */
  async function startKanji(...literals) {
    for (const kan of await queries.getKanjiSummaries(literals)) {
      await mockDb.runAsync('INSERT INTO writing_progress (kanji_id, box, updated_at) VALUES (?, ?, ?)', kan.id, 3, '2026-11-01T00:00:00Z');
    }
  }

  it('shows the words, patterns and lines of the lesson, and no kanji while none is started', async () => {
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
    // Minna no Nihongo doesn't teach the kanji of its words: only started ones are listed (19 Nov 2026), so none yet,
    // though the words have kanji (the page says so in a quiet line).
    expect(page.kanji).toEqual([]);
    expect(page.counts).toMatchObject({ wordsKnown: 0, kanjiStarted: 0, patterns: page.patterns.length });
    expect(page.counts.kanjiTotal).toBeGreaterThanOrEqual(10);
    expect(page.counts.wordsTotal).toBe(page.words.length);
    expect(page.summary).toBe(`0 of ${page.words.length} words known · ${page.patterns.length} patterns`);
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
    await startKanji('簡');
    // A started kanji that is not in the lesson's words is not listed either.
    await startKanji('猫');

    const page = await lesson.getLessonPage(12);
    expect(page.words.find((w) => w.word.id === found.id).knowledge).toBe('known');
    expect(page.counts.wordsKnown).toBe(1);
    expect(page.kanji.map((k) => k.kanji.literal)).toEqual(['簡']);
    expect(page.kanji[0]).toMatchObject({ status: 3, statusName: 'Confident' });
    expect(page.counts.kanjiStarted).toBe(1);
    expect(page.counts.kanjiTotal).toBeGreaterThan(1);
    expect(page.summary).toMatch(/^1 of \d+ words known · 1 kanji started · \d+ patterns$/);
  });

  it('counts the words "Add course lists" would still bring into My words', async () => {
    const before = await lesson.getLessonPage(12, undefined, { lines: false });
    expect(before.wordsToAdd).toBe(before.words.length);
    await require('../coursePresets').addCourseLists(require('../../../utils/coursePresets').COURSE_PRESETS[0], 12);
    expect((await lesson.getLessonPage(12, undefined, { lines: false })).wordsToAdd).toBe(0);
    // Taken out of My words but still in the list: the action would not add it again, so it isn't counted.
    await require('../myWords').removeMyWord(before.words[0].word.id);
    expect((await lesson.getLessonPage(12, undefined, { lines: false })).wordsToAdd).toBe(0);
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
    // 机 comes with the list's words but is shown only once the learner has started it.
    expect(page.kanji).toEqual([]);
    expect(page.counts.kanjiTotal).toBeGreaterThan(10);
    await startKanji('机');
    expect((await lesson.getLessonPage(12)).kanji.map((k) => k.kanji.literal)).toEqual(['机']);
    const own = page.lines.filter((l) => l.patternId === pattern.id).map((l) => l.source);
    expect(own[0]).toBe('saved');
    if (own.includes('corpus')) expect(own.indexOf('corpus')).toBeGreaterThan(own.lastIndexOf('saved'));
  });

  it('is a writing source with the page\'s kanji: the lesson\'s started ones, no new kanji', async () => {
    const writing = require('../writing');
    const source = { kind: 'lesson', lesson: 12 };
    const everyKanji = await lesson.getLessonKanjiLiterals(12);
    expect(everyKanji.length).toBeGreaterThan(10);

    // Nothing started: nothing to write, though the lesson's words are full of kanji.
    expect((await writing.getWritingQueue(source, 3)).fresh).toEqual([]);
    expect(await writing.getNewKanji(source, 100)).toEqual([]);
    expect(await writing.getWritingPracticeQueue(source, [], 100)).toEqual([]);

    // Two started kanji of the lesson, and one that is not in its words.
    await startKanji('簡', '単', '猫');
    const page = await lesson.getLessonPage(12);
    const literals = page.kanji.map((k) => k.kanji.literal).sort();
    expect(literals).toEqual(['単', '簡'].sort());
    // Just started: nothing is due, so both come as practice (skipping what was just practised) and nothing is new.
    const soon = '2026-11-01T12:00:00.000Z';
    const queue = await writing.getWritingQueue(source, 3, soon);
    expect(queue).toMatchObject({ due: [], fresh: [] });
    expect(await writing.getNewKanji(source, 100)).toEqual([]);
    const practice = await writing.getWritingPracticeQueue(source, [], 100, soon);
    expect(practice.map((k) => k.literal).sort()).toEqual(literals);
    const rest = await writing.getWritingPracticeQueue(source, [practice[0].id], 100, soon);
    expect(rest.map((k) => k.literal)).not.toContain(practice[0].literal);

    // Much later both are due: in the queue, not new, and the same two kanji.
    const later = await writing.getWritingQueue(source, 3, '2027-06-01T12:00:00.000Z');
    expect(later.due.map((k) => k.literal).sort()).toEqual(literals);
    expect(later.fresh).toEqual([]);

    // A lesson without words has no kanji, so nothing to write.
    expect(await writing.getWritingPracticeQueue({ kind: 'lesson', lesson: 49 }, [], 100)).toEqual([]);
  });

  /** A partial backup holding only lesson notes, as the notes file is (made-up notes). */
  const notesFile = (lessonNotes, tombstones = []) =>
    parseBackupSnapshot(
      JSON.stringify({ format: 'kanjiapp-backup', version: 15, exportedAt: '2026-11-19T18:00:00.000Z', leitner: [], srsCards: [], customSentences: [], customLists: [], lessonNotes, tombstones }),
    );
  const noteWord = (lesson, position, wordId, text, example = null) => ({
    preset: 'mnn1', lesson, key: lessonNoteKey('word', text), kind: 'word', position, wordId, text, example, updatedAt: '2026-11-19T18:00:00.000Z',
  });
  const noteLine = (lesson, position, text) => ({
    preset: 'mnn1', lesson, key: lessonNoteKey('line', text), kind: 'line', position, wordId: null, text, example: null, updatedAt: '2026-11-19T18:00:00.000Z',
  });

  it('finds the list by its photo name when no link is stored', async () => {
    const found = await words.findWordsFor([{ text: '机' }]);
    const desk = found.get('机');
    const listId = await queries.createCustomList('mnn 12 · Words');
    await queries.setWordInList(listId, desk.id, true);
    expect((await grammar.getGrammarSettings()).lessonLists).toEqual({});

    const page = await lesson.getLessonPage(12);
    expect(page.linkedListName).toBe('mnn 12 · Words');
    expect(page.list).toMatchObject({ id: listId, wordCount: 1 });
    expect(page.words.some((w) => w.word.id === desk.id)).toBe(true);
    // A stored link wins over the name.
    await grammar.updateGrammarSettings({ lessonLists: { 12: 'Gone' } });
    expect((await lesson.getLessonPage(12)).list).toBeNull();
  });

  it('summarises a lesson as its page does, in a few statements', async () => {
    const found = await words.findWordsFor([{ text: '机' }, { text: '簡単', reading: 'かんたん' }]);
    const desk = found.get('机');
    const simple = found.get('簡単|かんたん');
    const listId = await queries.createCustomList('MNN 12 · words');
    await queries.setWordInList(listId, desk.id, true);
    await wordStates.setWordKnown(simple.id, true);
    await wordStates.setWordKnown(desk.id, true);
    await startKanji('簡', '机');
    await grammar.updateGrammarSettings({ lessonLists: { 12: 'mnn 12 · WORDS' } });

    for (const n of [12, 1, 49]) {
      const page = await lesson.getLessonPage(n, undefined, { lines: false });
      const summary = await lesson.getLessonSummary(n);
      expect(summary).toMatchObject({ lesson: n, summary: page.summary, counts: page.counts });
      expect(summary.patterns).toEqual(page.patterns);
      expect(summary.wordsToLearn).toBe(page.counts.wordsTotal - page.counts.wordsKnown);
    }
    const twelve = await lesson.getLessonSummary(12);
    expect(twelve.counts.wordsKnown).toBe(2);
    expect(twelve.counts.kanjiStarted).toBe(2);
    // A lesson the preset lacks has nothing but its patterns.
    expect((await lesson.getLessonSummary(49)).counts).toMatchObject({ wordsTotal: 0, kanjiTotal: 0, kanjiStarted: 0 });
  });

  it('shows the notes words with their examples and the notes lines first, and none of it counts as the learner\'s own', async () => {
    const found = await words.findWordsFor([{ text: '机' }, { text: '椅子' }, { text: '簡単', reading: 'かんたん' }]);
    const desk = found.get('机');
    const chair = found.get('椅子');
    const simple = found.get('簡単|かんたん');
    const listId = await queries.createCustomList('MNN 12 · words');
    await queries.setWordInList(listId, chair.id, true);
    await queries.setWordInList(listId, desk.id, true);

    const pattern = lessonPatterns(12)[0];
    const patternLine = pattern.example.ja;
    const file = notesFile([
      noteWord(12, 1, desk.id, 'つくえ [机]', 'つくえの うえに ほんが あります。'),
      // A preset word too: it stays a preset word, with the notes' example under it.
      noteWord(12, 2, simple.id, 'かんたん[な]', 'この もんだいは かんたんです。'),
      // A word this dictionary doesn't hold is left out.
      noteWord(12, 3, 9999999901, 'ないことば'),
      noteLine(12, 2, patternLine),
      noteLine(12, 1, '机[つくえ]の上[うえ]に本[ほん]があります。'),
      noteLine(13, 1, '先生[せんせい]は学生[がくせい]です。'),
      noteWord(13, 1, chair.id, 'いす'),
    ]);
    const before = await backup.createUserDataSnapshot();
    await mergeAndApply(file);

    const page = await lesson.getLessonPage(12);
    const ids = page.words.map((w) => w.word.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(9999999901);
    expect(page.words.find((w) => w.word.id === desk.id)).toMatchObject({ source: 'notes', example: 'つくえの うえに ほんが あります。' });
    expect(page.words.find((w) => w.word.id === simple.id)).toMatchObject({ source: 'word', example: 'この もんだいは かんたんです。' });
    // Presets, then the notes, then the list's other words.
    const sources = page.words.map((w) => w.source);
    expect(sources.indexOf('notes')).toBeGreaterThan(sources.lastIndexOf('word'));
    expect(page.words[page.words.length - 1]).toMatchObject({ source: 'list', word: { id: chair.id }, example: null });
    // The notes lines lead, in the notes' order, without English; the pattern lines don't repeat them.
    const notes = page.lines.filter((l) => l.source === 'notes');
    expect(notes.map((l) => l.example.breakdown.text)).toEqual(['机の上に本があります。', patternLine.replace(/\[[^\]]*\]/g, '')]);
    expect(page.lines.slice(0, 2)).toEqual(notes);
    for (const l of notes) expect(l).toMatchObject({ patternId: '', example: { highlight: [], english: null } });
    const texts = page.lines.map((l) => l.example.breakdown.text);
    expect(new Set(texts).size).toBe(texts.length);
    expect(texts).not.toContain('先生は学生です。');
    // The lines asked for apart are the same.
    expect(await lesson.getLessonLines(page.patterns, 12)).toEqual(page.lines);

    // Another lesson's notes stay on that page only.
    const thirteen = await lesson.getLessonPage(13);
    expect(thirteen.words.find((w) => w.word.id === chair.id)).toMatchObject({ source: 'notes' });
    expect(thirteen.lines[0]).toMatchObject({ source: 'notes', example: { breakdown: { text: '先生は学生です。' } } });

    // Not the learner's words or lines: no list, no My words, no saved line, no known word, no card.
    const after = await backup.createUserDataSnapshot();
    const without = (snapshot) => ({ ...snapshot, exportedAt: '', lessonNotes: [] });
    expect(without(after)).toEqual(without(before));
    expect(after.lessonNotes).toHaveLength(7);
    expect(await savedLines.getSavedLines()).toEqual([]);
    expect((await queries.getCustomLists()).map((l) => l.name)).toEqual(['MNN 12 · words']);
    // 机 is in the list (and so in My words, as every list word); the notes leave 簡単 new.
    expect([...(await wordStates.getWordKnowledge([desk.id, simple.id])).values()]).toEqual(['learning', 'new']);

    // Merging the file again changes nothing; a later file can take a note away with a tombstone.
    await mergeAndApply(file);
    expect({ ...(await backup.createUserDataSnapshot()), exportedAt: '' }).toEqual({ ...after, exportedAt: '' });
    const gone = noteLine(12, 1, '机[つくえ]の上[うえ]に本[ほん]があります。');
    await mergeAndApply(notesFile([], [{ entity: 'lessonNote', key: ['mnn1', 12, gone.key].join('\u0000'), deletedAt: '2026-11-20T00:00:00.000Z' }]));
    expect((await lesson.getLessonPage(12)).lines.filter((l) => l.source === 'notes')).toHaveLength(1);

    // A notes word's kanji is the lesson's once started; Practise writing follows.
    await startKanji('机');
    expect((await lesson.getLessonPage(12, undefined, { lines: false })).kanji.map((k) => k.kanji.literal)).toEqual(['机']);
    expect(await lesson.getLessonKanjiLiterals(12)).toContain('机');
  });

  it('brings the lines apart from the page, the same lines as asking pattern by pattern', async () => {
    const quick = await lesson.getLessonPage(11, undefined, { lines: false });
    expect(quick.lines).toEqual([]);
    expect(quick.patterns.length).toBeGreaterThan(1);
    const lines = await lesson.getLessonLines(quick.patterns);
    expect(lines.length).toBeGreaterThan(0);
    expect((await lesson.getLessonPage(11)).lines).toEqual(lines);

    // One search per pattern (a few statements each) gives the very same lines as the lesson's single batch.
    const key = (example) => `${example.breakdown.text}|${example.highlight}|${example.english}`;
    const alone = [];
    grammar.clearCorpusCandidates();
    for (const pattern of quick.patterns) {
      for (const e of await grammar.getPatternInSavedLines(pattern, lesson.LESSON_SAVED_LINES_PER_PATTERN)) alone.push(`${pattern.id}|saved|${key(e)}`);
      for (const e of await grammar.getPatternExamples(pattern, lesson.LESSON_CORPUS_LINES_PER_PATTERN)) alone.push(`${pattern.id}|corpus|${key(e)}`);
    }
    expect(lines.map((l) => `${l.patternId}|${l.source}|${key(l.example)}`)).toEqual(alone);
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

  it('calls the words starter words until the notes or a list of the learner’s add some', async () => {
    const startersOnly = async () => {
      const [page, summary] = [await lesson.getLessonPage(12, undefined, { lines: false }), await lesson.getLessonSummary(12)];
      expect(summary.startersOnly).toBe(page.startersOnly);
      return page.startersOnly;
    };
    expect(await startersOnly()).toBe(true);
    // The list "Add course lists" fills holds the preset's words only.
    const { wordIds, listName } = await lesson.getLessonWordsForList(12);
    const list = await queries.createCustomList(listName);
    const id = typeof list === 'number' ? list : list.id;
    await queries.addWordsToList(id, wordIds);
    expect(await startersOnly()).toBe(true);
    const own = await mockDb.getFirstAsync('SELECT w.id FROM words w WHERE w.id NOT IN (SELECT value FROM json_each(?)) LIMIT 1', JSON.stringify(wordIds));
    await queries.addWordsToList(id, [own.id]);
    expect(await startersOnly()).toBe(false);
  });

  it('has the whole lesson once the notes give words', async () => {
    const word = await mockDb.getFirstAsync('SELECT id FROM words LIMIT 1');
    await mockDb.runAsync(
      "INSERT INTO lesson_notes (preset, lesson, key, kind, position, word_id, text, updated_at) VALUES ('mnn1', 12, 'k', 'word', 0, ?, 'x', 'x')",
      word.id,
    );
    expect((await lesson.getLessonSummary(12)).startersOnly).toBe(false);
    expect((await lesson.getLessonPage(12, undefined, { lines: false })).startersOnly).toBe(false);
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
