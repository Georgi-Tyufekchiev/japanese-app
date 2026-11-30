/**
 * A sync stores only what changed (services/db/syncDiff.ts) and must end exactly where the full rewrite would
 * (`store: 'replace'`, a restore's import and every memory replayed): every sync here runs both ways on copies of the
 * same database (__testSupport__/syncPaths.js) and compares the snapshot and every user table, memories included.
 * sync.integration.test.js runs its scenarios through the same check.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
const { checkedMergeAndApply, cloneDatabase, tableRows } = require('../__testSupport__/syncPaths');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('a sync stores only what changed, and ends where the full rewrite does', () => {
  jest.setTimeout(240000);
  const backup = require('../backup');
  const writing = require('../writing');
  const flashcards = require('../flashcards');
  const queries = require('../queries');
  const myWords = require('../myWords');
  const wordStates = require('../wordStates');
  const savedLines = require('../savedLines');
  const daily = require('../daily');
  const practiceLog = require('../practiceLog');
  const settings = require('../settings');
  const breakdown = require('../breakdown');
  const { mergeAndApply } = require('../syncApply');
  const { parseBackupSnapshot } = require('../backupFormat');
  const { lessonNoteKey } = require('../../../utils/lessonNotes');

  const setDb = (db) => {
    mockDb = db;
  };
  const sync = (remote, options) => checkedMergeAndApply(() => mockDb, setDb, remote, options);
  const on = async (device, work) => {
    mockDb = device;
    return work();
  };
  /** `from`'s snapshot, merged and stored on `to`; returns the merge. */
  const send = async (from, to) => {
    const snapshot = await on(from, () => backup.createUserDataSnapshot());
    return on(to, () => sync(snapshot));
  };
  /** What two devices must agree on: each keeps its own list ids (lists come in id order), and its own speech and sync. */
  const shared = (s) => ({
    ...s,
    customLists: [...s.customLists].sort((x, y) => x.name.toLowerCase().localeCompare(y.name.toLowerCase())),
    exportedAt: null,
    settings: { ...s.settings, speech: null, sync: null },
    settingsUpdatedAt: { ...s.settingsUpdatedAt, speech: null, sync: null },
  });
  const id = (literal) => literal.codePointAt(0);

  const KANJI = [...'日月火水木金土学生先人大小山川'].map(id);
  const LIST_NAMES = ['Lesson 1', 'lesson 1', 'Verbs', 'Old list', 'Trip'];
  let WORDS;

  /** mulberry32 */
  const randomFrom = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const pick = (r, items) => items[Math.floor(r() * items.length)];

  /** The learner's actions, each on the current device at the clock's time. */
  const actions = [
    (r, at) => writing.recordWritingReview(pick(r, KANJI), r() < 0.75, { now: at().toISOString(), hintUsed: r() < 0.2 }),
    (r, at) => writing.recordWritingReview(pick(r, KANJI), true, { now: at().toISOString(), slip: true }),
    (r, at) => flashcards.recordFlashcardReview('kanji', pick(r, KANJI), pick(r, ['again', 'hard', 'good', 'easy']), { now: at() }),
    async (r, at) => {
      const word = pick(r, WORDS);
      await myWords.addMyWords([word], at());
      await flashcards.recordFlashcardReview('word', word, pick(r, ['again', 'good', 'easy']), { now: at(), style: 'read' });
    },
    (r, at) => flashcards.recordFlashcardReview('word', pick(r, WORDS), pick(r, ['hard', 'good']), { now: at(), produce: true }),
    (r, at) => flashcards.recordFlashcardReview('word', pick(r, WORDS), 'good', { now: at(), practice: true }),
    (r) => writing.setLeitnerStatus(pick(r, KANJI), pick(r, [1, 2, 3, 4, 5, null])),
    (r) => myWords.removeMyWord(pick(r, WORDS)),
    (r) => queries.createCustomList(pick(r, LIST_NAMES)),
    async (r) => {
      const lists = await queries.getCustomLists();
      if (lists.length) await queries.renameCustomList(pick(r, lists).id, pick(r, LIST_NAMES));
    },
    async (r) => {
      const lists = await queries.getCustomLists();
      if (lists.length) await queries.deleteCustomList(pick(r, lists).id);
    },
    async (r) => {
      const lists = await queries.getCustomLists();
      if (lists.length) await queries.setKanjiInList(pick(r, lists).id, pick(r, KANJI), r() < 0.7);
    },
    async (r) => {
      const lists = await queries.getCustomLists();
      if (lists.length) await queries.setWordInList(pick(r, lists).id, pick(r, WORDS), r() < 0.7);
    },
    (r) => queries.saveKanjiNote(pick(r, KANJI), r() < 0.3 ? '' : `note ${Math.floor(r() * 100)}`),
    (r) => queries.saveWordNote(pick(r, WORDS), r() < 0.3 ? '' : `word note ${Math.floor(r() * 100)}`),
    (r, at) => wordStates.setWordKnown(pick(r, WORDS), r() < 0.5, at()),
    (r, at) =>
      savedLines.saveLine(
        {
          text: pick(r, ['日が昇る。', '月が出た。', '山に登る。']),
          translation: pick(r, ['', 'A line.']),
          card: null,
          wordId: r() < 0.5 ? null : pick(r, WORDS),
          sourceKind: 'youtube',
          sourceRef: pick(r, ['IxcAKhB3_HI', 'aaaaaaaaaaa']),
          sourceTitle: '',
          startMs: Math.floor(r() * 3) * 1000,
          endMs: 5000,
        },
        at(),
      ),
    async (r) => {
      const lines = await savedLines.getSavedLines();
      if (lines.length) await savedLines.deleteSavedLine(pick(r, lines).key);
    },
    (r, at) =>
      practiceLog.recordPracticeAnswer(
        { format: pick(r, ['reading', 'listening', 'compounds']), wordId: pick(r, WORDS), kanjiId: r() < 0.5 ? pick(r, KANJI) : null, correct: r() < 0.6 },
        at(),
      ),
    (r, at) =>
      practiceLog.recordPracticeAnswer({ format: 'grammar', wordId: null, patternId: pick(r, ['ga-subject', 'wo-object']), correct: r() < 0.6 }, at()),
    (r, at) =>
      daily.saveDailyResult(
        { game: pick(r, ['hive', 'wado']), day: '2026-10-20', level: 4, solved: r() < 0.5, score: 3, result: `{"n":${Math.floor(r() * 9)}}`, finished: r() < 0.5 },
        at(),
      ),
    (r, at) => breakdown.addToBreakdownHistory(pick(r, ['日が昇る。', '学生です。', '山に登る。']), at()),
    (r) => queries.saveCustomSentence({ kanjiId: pick(r, KANJI), text: `例文${Math.floor(r() * 5)}`, translation: '' }),
    (r) => flashcards.updateFlashcardSettings({ retention: pick(r, [0.85, 0.9, 0.93]) }),
    (r) => writing.updateWritingSettings({ retention: pick(r, [0.85, 0.9]) }),
    (r) => settings.updateUiSettings({ politeVerbs: r() < 0.5 }),
    (r) => settings.writeSettingObject('speech', { voice: `voice-${Math.floor(r() * 3)}` }),
    (r) => settings.writeSettingObject('sync', { enabled: r() < 0.5 }),
  ];
  const act = async (device, r, at, count) => {
    for (let i = 0; i < count; i += 1) {
      try {
        await on(device, () => pick(r, actions)(r, at));
      } catch {
        // An action that doesn't apply (a list renamed to a name taken, a card not there): the state is what matters.
      }
    }
  };

  /** A file of lesson notes, as Onigi Reader exports them. */
  const notesFile = (r, at) => {
    const text = pick(r, ['一番線[いちばんせん]です。', '二番線[にばんせん]です。']);
    const key = lessonNoteKey('line', text);
    return parseBackupSnapshot(
      JSON.stringify({
        format: 'kanjiapp-backup',
        version: 16,
        exportedAt: at().toISOString(),
        leitner: [],
        srsCards: [],
        customSentences: [],
        customLists: [],
        lessonNotes: [{ preset: 'mnn1', lesson: 2, key, kind: 'line', position: 1, wordId: null, text, example: null, updatedAt: at().toISOString() }],
        tombstones: r() < 0.3 ? [{ entity: 'lessonNote', key: ['mnn1', 2, key].join('\u001f'), deletedAt: at().toISOString() }] : [],
      }),
    );
  };

  let phone;
  let ipad;
  beforeAll(async () => {
    const db = createNodeDatabase();
    WORDS = (await db.getAllAsync('SELECT id FROM words WHERE common = 1 ORDER BY id LIMIT 12 OFFSET 2000')).map((w) => w.id);
  });
  beforeEach(async () => {
    phone = createNodeDatabase();
    ipad = createNodeDatabase();
  });

  // More with SYNC_DIFF_SEEDS=200 (a sweep, not part of the suite's time).
  const seeds = Array.from({ length: Number(process.env.SYNC_DIFF_SEEDS) || 8 }, (_, i) => i + 1);
  for (const seed of seeds) {
    it(`two devices doing random things (seed ${seed}) end the same both ways`, async () => {
      const r = randomFrom(seed);
      let clock = new Date(2026, 9, 1, 8).getTime();
      const at = () => new Date((clock += Math.floor(r() * 6 * 3_600_000) + 1000));
      await act(phone, r, at, 8);
      // The iPad starts as after a first sync.
      await send(phone, ipad);
      for (let round = 0; round < 6; round += 1) {
        await act(phone, r, at, 1 + Math.floor(r() * 8));
        await act(ipad, r, at, 1 + Math.floor(r() * 8));
        const kind = pick(r, ['round', 'round', 'reverse', 'held', 'file']);
        if (kind === 'file') {
          await on(phone, () => sync(notesFile(r, at)));
          continue;
        }
        const [from, to] = kind === 'reverse' ? [ipad, phone] : [phone, ipad];
        const snapshot = await on(from, () => backup.createUserDataSnapshot());
        // Held until a review ends: the other device goes on meanwhile.
        if (kind === 'held') await act(to, r, at, 2);
        const merged = await on(to, () => sync(snapshot));
        await on(from, () => sync(merged));
        // The two devices agree on the data. Not always on a memory: after a retention change, a device whose side of
        // the round brought nothing new keeps its memories until it applies a sync (the full rewrite does the same;
        // each device's memories are compared with the full rewrite's above).
        const data = ({ srsCards, leitner, ...rest }) => ({
          ...shared(rest),
          cards: srsCards.map((c) => [c.kind, c.literal, c.wordId, c.createdAt]),
          kanji: leitner.map((k) => [k.literal, k.manualMemory]),
        });
        const a = await on(phone, () => backup.createUserDataSnapshot());
        const b = await on(ipad, () => backup.createUserDataSnapshot());
        if (kind !== 'held') expect(data(a)).toEqual(data(b));
      }
    });
  }

  it('keeps a change made on this device while the sync is applied, both ways', async () => {
    await on(phone, () => writing.recordWritingReview(id('火'), true, { now: new Date(2026, 9, 5).toISOString() }));
    const snapshot = await on(phone, () => backup.createUserDataSnapshot());
    const ends = [];
    for (const store of ['replace', 'diff']) {
      const device = cloneDatabase(ipad);
      let written = false;
      // Both ways read the dictionary's ids before their transaction: the note is saved then.
      mockDb = {
        ...device,
        getAllAsync: async (sql, ...params) => {
          if (!written && sql.includes('id FROM words')) {
            written = true;
            await queries.saveKanjiNote(id('月'), 'moon');
          }
          return device.getAllAsync(sql, ...params);
        },
      };
      await mergeAndApply(snapshot, { store, fallback: false });
      expect(written).toBe(true);
      mockDb = device;
      // Saved at a different moment in each run.
      await device.runAsync("UPDATE kanji_notes SET updated_at = '2026-10-06T00:00:00.000Z'");
      const after = await backup.createUserDataSnapshot();
      expect(after.kanjiNotes.map((n) => n.note)).toContain('moon');
      ends.push({ snapshot: { ...after, exportedAt: null }, rows: await tableRows(device) });
    }
    expect(ends[1]).toEqual(ends[0]);
  });

  it('replays a memory the other device has differently, as the full rewrite replays every one', async () => {
    await on(phone, async () => {
      await writing.recordWritingReview(id('日'), true, { now: new Date(2026, 9, 5).toISOString() });
      await flashcards.recordFlashcardReview('kanji', id('日'), 'good', { now: new Date(2026, 9, 5) });
    });
    await send(phone, ipad);
    // The iPad's stored memory is not its log's replay (written by an older version, say), and the merge keeps the
    // iPad's row (the tie goes to it): only the phone's different row says to replay it.
    await on(ipad, async () => {
      await mockDb.runAsync("UPDATE srs_cards SET due_date = '2027-03-03', stability = 99 WHERE kind = 'kanji'");
      await mockDb.runAsync('UPDATE writing_progress SET due_date = ?, stability = 77 WHERE kanji_id = ?', '2027-02-02', id('日'));
    });
    await on(phone, () => queries.saveKanjiNote(id('水'), 'something new'));
    await send(phone, ipad);
    const memory = await on(ipad, () =>
      mockDb.getAllAsync("SELECT stability FROM srs_cards UNION ALL SELECT stability FROM writing_progress"),
    );
    expect(memory.some((row) => row.stability === 99 || row.stability === 77)).toBe(false);
  });

  it('a retention changed on one device replays every card on both', async () => {
    await on(phone, async () => {
      for (const kanji of KANJI.slice(0, 5)) await flashcards.recordFlashcardReview('kanji', kanji, 'good', { now: new Date(2026, 9, 5) });
    });
    await send(phone, ipad);
    await on(phone, () => flashcards.updateFlashcardSettings({ retention: 0.8 }));
    const merged = await send(phone, ipad);
    await on(phone, () => sync(merged));
    const cards = (device) => on(device, () => mockDb.getAllAsync('SELECT ref_id, stability, due_date FROM srs_cards ORDER BY ref_id'));
    expect(await cards(phone)).toEqual(await cards(ipad));
  });

  it('stores what the full rewrite would where a stored row is not as a snapshot gives it back', async () => {
    const [word] = WORDS;
    await on(phone, async () => {
      await writing.recordWritingReview(id('日'), true, { now: new Date(2026, 9, 5).toISOString() });
      const list = await queries.createCustomList('Lesson 1');
      await queries.setKanjiInList(list, id('学'), true);
      // A setting naming a list by id (before lists were named), a memory with a column missing, a word this
      // dictionary lacks, two copies of one review, a setting that isn't JSON.
      await flashcards.updateFlashcardSettings({ priorityLists: [list] });
      await mockDb.runAsync('UPDATE writing_progress SET due_date = NULL WHERE kanji_id = ?', id('日'));
      await mockDb.runAsync("INSERT INTO my_words (word_id, added_at) VALUES (9999999901, '2026-10-01T00:00:00.000Z')");
      await mockDb.runAsync('INSERT INTO review_log (kanji_id, word_id, mode, grade, reviewed_at) SELECT kanji_id, word_id, mode, grade, reviewed_at FROM review_log');
      await mockDb.runAsync("INSERT INTO settings (key, value, updated_at) VALUES ('broken', 'not json', NULL)");
    });
    await on(ipad, () => writing.recordWritingReview(id('月'), true, { now: new Date(2026, 9, 6).toISOString() }));
    await send(ipad, phone);
    const rows = await tableRows(phone);
    expect(rows.my_words.some((row) => row.startsWith('9999999901'))).toBe(false);
    expect(rows.settings.some((row) => row.startsWith("'broken'"))).toBe(false);
  });

  it('merges a file from before FSRS (cards and kanji without a memory) as the full rewrite does', async () => {
    await on(phone, async () => {
      await writing.recordWritingReview(id('日'), true, { now: new Date(2026, 9, 5).toISOString() });
      await flashcards.recordFlashcardReview('kanji', id('月'), 'good', { now: new Date(2026, 9, 5) });
    });
    const file = parseBackupSnapshot(
      JSON.stringify({
        format: 'kanjiapp-backup',
        version: 7,
        exportedAt: '2026-09-01T00:00:00.000Z',
        leitner: [
          { literal: '火', box: 3, updatedAt: '2026-08-20T00:00:00.000Z' },
          { literal: '月', box: 2, updatedAt: '2026-08-20T00:00:00.000Z' },
        ],
        srsCards: [
          { kind: 'kanji', literal: '火', repetition: 2, interval: 6, easeFactor: 2.5, dueDate: '2026-08-26', lapses: 0, createdAt: '2026-08-10T00:00:00.000Z', lastReviewedAt: '2026-08-20T00:00:00.000Z' },
          { kind: 'kanji', literal: '水', repetition: 0, interval: 3, easeFactor: 2.5, dueDate: '2026-08-23', lapses: 0, createdAt: '2026-08-20T00:00:00.000Z', lastReviewedAt: null },
        ],
        reviewLog: [
          { literal: '火', mode: 'flashcard', grade: 4, reviewedAt: '2026-08-10T00:00:00.000Z' },
          { literal: '火', mode: 'flashcard', grade: 4, reviewedAt: '2026-08-20T00:00:00.000Z' },
          { literal: '火', mode: 'writing', grade: 4, reviewedAt: '2026-08-20T00:00:00.000Z' },
        ],
        customSentences: [],
        customLists: [],
      }),
    );
    await on(phone, () => sync(file));
    const cards = await on(phone, () => mockDb.getAllAsync('SELECT ref_id FROM srs_cards WHERE stability IS NULL'));
    expect(cards).toEqual([]);
  });

  it('falls back to the full rewrite when the diff fails, with the same end', async () => {
    await on(phone, () => writing.recordWritingReview(id('日'), true, { now: new Date(2026, 9, 5).toISOString() }));
    const snapshot = await on(phone, () => backup.createUserDataSnapshot());
    const reference = cloneDatabase(ipad);
    await on(reference, () => mergeAndApply(snapshot, { store: 'replace' }));
    let failed = false;
    mockDb = {
      ...ipad,
      runAsync: async (sql, ...params) => {
        if (!failed && sql.includes('ON CONFLICT')) {
          failed = true;
          throw new Error('disk I/O error');
        }
        return ipad.runAsync(sql, ...params);
      },
    };
    await mergeAndApply(snapshot);
    expect(failed).toBe(true);
    expect(await tableRows(ipad)).toEqual(await tableRows(reference));
  });

  describe('a learner with two years of reviews and a peer adding a handful', () => {
    const { seedLearner, countStatements, NOW } = require('../__testSupport__/seedLearner');
    let seeded;
    let peerSnapshot;

    beforeAll(async () => {
      seeded = createNodeDatabase();
      await seedLearner(seeded);
      mockDb = seeded;
      // As after a sync: every memory its log's replay.
      await writing.replayWritingAfterSync();
      await flashcards.replayFlashcardsAfterSync();
      const peer = cloneDatabase(seeded);
      mockDb = peer;
      const cards = await peer.getAllAsync("SELECT kind, ref_id FROM srs_cards WHERE kind = 'kanji' ORDER BY ref_id LIMIT 3");
      for (const card of cards) await flashcards.recordFlashcardReview('kanji', card.ref_id, 'good', { now: NOW });
      await writing.recordWritingReview(cards[0].ref_id, false, { now: NOW.toISOString() });
      await writing.recordWritingReview(cards[1].ref_id, true, { now: NOW.toISOString() });
      await queries.saveKanjiNote(cards[2].ref_id, 'from the iPad');
      peerSnapshot = await backup.createUserDataSnapshot();
    });

    it('ends the same both ways', async () => {
      mockDb = cloneDatabase(seeded);
      await sync(peerSnapshot, { now: NOW });
    });

    it('writes a few rows in a few statements where the full rewrite writes everything', async () => {
      const measure = async (store) => {
        const device = cloneDatabase(seeded);
        const counter = countStatements(device);
        const changes = () => device._sqlite.prepare('SELECT total_changes() AS n').get().n;
        mockDb = counter.db;
        const before = changes();
        const started = process.hrtime.bigint();
        await mergeAndApply(peerSnapshot, { store, fallback: false, now: NOW });
        return {
          store,
          statements: counter.count(),
          rowsWritten: changes() - before,
          ms: Math.round(Number(process.hrtime.bigint() - started) / 1e6),
        };
      };
      const full = await measure('replace');
      const diff = await measure('diff');
      // The numbers of docs/sync.md ("How it works").
      // eslint-disable-next-line no-console
      console.log(`sync apply on the seeded learner: ${JSON.stringify(full)} ${JSON.stringify(diff)}`);
      expect(diff.rowsWritten).toBeLessThan(100);
      expect(full.rowsWritten).toBeGreaterThan(50000);
      expect(diff.statements).toBeLessThan(full.statements);
    });
  });
});
