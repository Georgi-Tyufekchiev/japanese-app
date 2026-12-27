/**
 * `buildPracticeSession` against the built dict.db: the formats the sheet chose and nothing else, even quotas with a
 * short format's share passed on, missed words first, a word's reading and English -> Japanese cards never together,
 * nothing twice in a row, and a short pool giving a short session. Skipped until `npm run db:build` has run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('@/services/db', () => ({
  ...jest.requireActual('../queries'),
  ...jest.requireActual('../settings'),
  ...jest.requireActual('../today'),
  ...jest.requireActual('../journey'),
}));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('buildPracticeSession', () => {
  const practice = require('../practice');
  const practiceLog = require('../practiceLog');
  const drills = require('../drills');
  const writing = require('../writing');
  const myWords = require('../myWords');

  const N5_60 =
    '日一国人年大十二本中長出三時行見月分後前生五間上東四今金九入学高円子外八六下来気小七山話女北午百書先名川千水半男西電校語';
  const id = (literal) => literal.codePointAt(0);
  const NOW = new Date('2026-11-23T10:00:00.000Z');
  const ALL = ['flashcards', 'produce', 'reading', 'listening', 'cloze', 'compounds'];
  const STARTED = { kind: 'started' };
  const MINE = { kind: 'mine' };
  const settings = (formats, count, source = STARTED) => ({ source, formats, count });

  const start = async (literals, box = 2) => {
    for (const literal of literals) await writing.setLeitnerStatus(id(literal), box);
  };
  const word = async (spelling, reading) => {
    const row = await mockDb.getFirstAsync('SELECT id FROM words WHERE word = ? AND reading = ?', spelling, reading);
    if (!row) throw new Error(`${spelling} ${reading} is not in dict.db`);
    return row;
  };
  const card = (kind, refId, stability) =>
    mockDb.runAsync(
      `INSERT INTO srs_cards (kind, ref_id, repetition, interval, due_date, lapses, created_at, last_reviewed_at, stability, difficulty, state)
       VALUES (?, ?, 3, 30, '2099-01-01', 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', ?, 5, 2)`,
      kind,
      refId,
      stability,
    );
  const wordOf = (entry) => (entry.item ? entry.item.word.id : entry.card.kind === 'word' ? entry.card.refId : null);

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('mixes the chosen formats, an even share each, and asks nothing else', async () => {
    await start([...N5_60], 2);
    const session = await practice.buildPracticeSession(settings(['reading', 'listening', 'cloze'], 12), NOW, 7);
    expect(session).toHaveLength(12);
    const formats = session.map((entry) => entry.format);
    expect(new Set(formats)).toEqual(new Set(['reading', 'listening', 'cloze']));
    for (const format of ['reading', 'listening', 'cloze']) expect(formats.filter((f) => f === format)).toHaveLength(4);
    // Each item carries what its screen needs.
    for (const entry of session) {
      if (entry.format === 'reading') expect(entry.item.choices).toContain(entry.item.word.reading);
      if (entry.format === 'cloze') expect(entry.item.target.literal).toBeTruthy();
    }
  });

  it('says how many a session will hold, from the pools alone', async () => {
    await start([...N5_60], 2);
    const all = ['flashcards', 'produce', 'reading', 'listening', 'cloze', 'compounds'];
    for (const chosen of [settings(['reading', 'listening', 'cloze'], 12), settings(['reading'], 5), settings(all, 20)]) {
      const pools = await practice.getPracticeSessionPools(chosen.source, undefined, NOW);
      const size = practice.practiceSessionSize(pools, chosen.formats, chosen.count);
      expect(size).not.toBeNull();
      expect(await practice.buildPracticeSession(chosen, NOW, 99)).toHaveLength(size);
    }
  });

  it('never promises more than a small pool gives: a subject comes at most twice', async () => {
    await start([...'日本学生']);
    await word('学生', 'がくせい');
    await card('kanji', id('日'), 5);
    const chosen = settings(['flashcards', 'produce', 'reading', 'listening', 'cloze', 'compounds'], 50);
    const pools = await practice.getPracticeSessionPools(chosen.source, undefined, NOW);
    // Which ones are left out depends on the order they are drawn in: no number is promised.
    expect(practice.practiceSessionSize(pools, chosen.formats, chosen.count)).toBeNull();
    const ready = Object.values(drills.practiceReadyOf(pools)).reduce((sum, n) => sum + n, 0);
    const session = await practice.buildPracticeSession(chosen, NOW, 4);
    expect(session.length).toBeLessThan(Math.min(ready, chosen.count));
    // One format alone asks each word once, in any order.
    const alone = settings(['reading'], 50);
    const words = await practice.getPracticeSessionPools(alone.source, ['reading'], NOW);
    const size = practice.practiceSessionSize(words, alone.formats, alone.count);
    expect(size).toBe(drills.practiceReadyOf(words).reading);
    expect(await practice.buildPracticeSession(alone, NOW, 4)).toHaveLength(size);
  });

  it('asks a word once, never the same one twice in a row, and the missed ones first', async () => {
    await start([...N5_60], 2);
    const missed = (await drills.getReadingDrill({ count: 40, source: STARTED })).slice(30, 33).map((q) => q.word.id);
    for (const [i, wordId] of missed.entries()) {
      const at = new Date(NOW.getTime() - (3 - i) * 3_600_000);
      await practiceLog.recordPracticeAnswer({ format: 'reading', wordId, correct: false }, at);
    }

    const session = await practice.buildPracticeSession(settings(['reading', 'listening', 'compounds'], 15), NOW, 3);
    expect(session).toHaveLength(15);
    const words = session.map(wordOf);
    expect(new Set(words).size).toBe(words.length);
    const reading = session.filter((e) => e.format === 'reading').map(wordOf);
    // A word missed in Readings comes first in Readings (the newest miss first).
    expect(reading.slice(0, 3)).toEqual([...missed].reverse());
  });

  it("passes a format's share on, and a format with nothing ready gives a short session", async () => {
    await start([...'日本学生']);
    const student = await word('学生', 'がくせい');
    // Cards for two words only: Flashcards cannot fill its share (kanji cards: 4, none due).
    await card('kanji', id('日'), 5);
    await card('kanji', id('本'), 9);
    const session = await practice.buildPracticeSession(settings(['flashcards', 'reading'], 10), NOW, 1);
    const flashcards = session.filter((e) => e.format === 'flashcards');
    expect(flashcards).toHaveLength(2);
    expect(flashcards.map((e) => e.card.refId)).toEqual([id('日'), id('本')]);
    const rest = session.length - flashcards.length;
    expect(rest).toBeGreaterThan(0);
    expect(session.filter((e) => e.format === 'reading')).toHaveLength(rest);
    expect(student.id).toBeGreaterThan(0);

    // Nothing started: nothing to ask.
    mockDb = createNodeDatabase();
    expect(await practice.buildPracticeSession(settings(ALL, 20), NOW, 1)).toEqual([]);
  });

  it("never has a word's reading card and its English -> Japanese card in one session", async () => {
    await start([...'日本学生']);
    const japan = await word('日本', 'にほん');
    const student = await word('学生', 'がくせい');
    await myWords.addMyWords([japan.id, student.id]);
    await card('word', japan.id, 30);
    await card('word', student.id, 10);
    await card('wordprod', japan.id, 8);
    await card('wordprod', student.id, 20);
    const session = await practice.buildPracticeSession(settings(['flashcards', 'produce'], 10, MINE), NOW, 5);
    // Two words, each in one direction only.
    expect(session).toHaveLength(2);
    expect(new Set(session.map((e) => e.card.refId)).size).toBe(2);
  });

  it('leaves out the subjects given (Again)', async () => {
    await start([...N5_60], 2);
    const first = await practice.buildPracticeSession(settings(['reading', 'compounds'], 10), NOW, 2);
    const subjects = first.flatMap(practice.practiceSubjects);
    const next = await practice.buildPracticeSession(settings(['reading', 'compounds'], 10), NOW, 2, subjects);
    expect(next.length).toBeGreaterThan(0);
    const taken = new Set(subjects);
    for (const entry of next) for (const subject of practice.practiceSubjects(entry)) expect(taken.has(subject)).toBe(false);
  });
});
