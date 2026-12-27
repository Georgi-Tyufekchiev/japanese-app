/**
 * Ways a sync or a failed one could lose the learner's data: two or three devices as databases, each changing its own
 * data and syncing through the real services.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('nothing lost between devices', () => {
  const backup = require('../backup');
  const queries = require('../queries');
  const writing = require('../writing');
  const flashcards = require('../flashcards');
  const myWords = require('../myWords');
  const settings = require('../settings');
  const savedLines = require('../savedLines');
  const daily = require('../daily');
  const breakdown = require('../breakdown');
  const practice = require('../practice');
  const { applyMemoryRuleOnce } = require('../memoryRule');
  const { mergeAndApply } = require('../syncApply');
  const { mergeSnapshots } = require('../syncMerge');

  const id = (c) => c.codePointAt(0);
  const on = async (device, work) => {
    mockDb = device;
    return work();
  };
  const snap = (device) => on(device, () => backup.createUserDataSnapshot());
  /** `from` sends its data, `to` merges it and answers, `from` takes the answer. */
  const sync = async (from, to) => {
    const sent = await snap(from);
    const merged = await on(to, () => mergeAndApply(sent, { fallback: false }));
    await on(from, () => mergeAndApply(merged, { fallback: false }));
  };
  const lists = async (device) =>
    (await snap(device)).customLists.map((l) => [l.name, [...l.kanji].sort().join('')]).sort((x, y) => (x[0] < y[0] ? -1 : 1));
  const tick = () => new Promise((resolve) => setTimeout(resolve, 3));
  const listId = async (name) => (await mockDb.getFirstAsync('SELECT id FROM custom_lists WHERE name = ?', name)).id;
  const create = (device, name, kanji = '') =>
    on(device, async () => {
      const list = await queries.createCustomList(name);
      if (kanji) await queries.addKanjiToList(list, [...kanji].map(id));
    });
  const add = (device, name, kanji) => on(device, async () => queries.addKanjiToList(await listId(name), [...kanji].map(id)));
  const remove = (device, name, kanji) => on(device, async () => queries.setKanjiInList(await listId(name), id(kanji), false));
  const rename = (device, from, to) => on(device, async () => queries.renameCustomList(await listId(from), to));
  const drop = (device, name) => on(device, async () => queries.deleteCustomList(await listId(name)));

  let A;
  let B;
  beforeEach(() => {
    A = createNodeDatabase();
    B = createNodeDatabase();
  });

  /** A list both devices have, then each step a moment after the one before. */
  const shared = async (name = 'Lesson', kanji = '日') => {
    await create(A, name, kanji);
    await sync(A, B);
    await tick();
  };
  const bothSides = async (expected) => {
    await sync(A, B);
    expect(await lists(A)).toEqual(expected);
    expect(await lists(B)).toEqual(expected);
    // And the next sync, either way, changes nothing.
    await sync(B, A);
    expect(await lists(A)).toEqual(expected);
    expect(await lists(B)).toEqual(expected);
  };

  describe('renaming a list', () => {
    it('keeps what the other device added before the rename', async () => {
      await shared();
      await add(B, 'Lesson', '月');
      await tick();
      await rename(A, 'Lesson', 'Lesson 1');
      await bothSides([['Lesson 1', '日月']]);
    });

    it('takes what the other device added after it, without bringing the old name back', async () => {
      await shared();
      await rename(A, 'Lesson', 'Lesson 1');
      await tick();
      await add(B, 'Lesson', '月');
      await bothSides([['Lesson 1', '日月']]);
    });

    it('takes removals made under the old name', async () => {
      await shared('Lesson', '日月');
      await rename(A, 'Lesson', 'Lesson 1');
      await tick();
      await remove(B, 'Lesson', '月');
      await bothSides([['Lesson 1', '日']]);
    });

    it('a removal under the new name reaches a copy still under the old one', async () => {
      await shared('Lesson', '日月');
      await rename(A, 'Lesson', 'Lesson 1');
      await remove(A, 'Lesson 1', '月');
      await bothSides([['Lesson 1', '日']]);
    });

    it('leaves a new list under the old name apart', async () => {
      await shared();
      await rename(A, 'Lesson', 'Lesson 1');
      await tick();
      await create(A, 'Lesson', '火');
      await add(B, 'Lesson', '月');
      await bothSides([
        ['Lesson', '火'],
        ['Lesson 1', '日月'],
      ]);
      // A removal from the new one is not the renamed list's.
      await add(A, 'Lesson', '日');
      await tick();
      await remove(A, 'Lesson', '日');
      await bothSides([
        ['Lesson', '火'],
        ['Lesson 1', '日月'],
      ]);
    });

    it('A -> B -> A keeps everything under A', async () => {
      await shared('One');
      await rename(A, 'One', 'Two');
      await sync(A, B);
      await tick();
      await add(B, 'Two', '月');
      await tick();
      await rename(A, 'Two', 'One');
      await bothSides([['One', '日月']]);
    });

    it('renamed differently on both devices: the later name, everything in it', async () => {
      await shared();
      await add(A, 'Lesson', '月');
      await add(B, 'Lesson', '火');
      await rename(A, 'Lesson', 'Mine');
      await tick();
      await rename(B, 'Lesson', 'Yours');
      await bothSides([['Yours', '日月火'.split('').sort().join('')]]);
    });

    it('renamed, then deleted: gone, but for what was added after the deletion', async () => {
      await shared();
      await rename(A, 'Lesson', 'Lesson 1');
      await tick();
      await drop(A, 'Lesson 1');
      await bothSides([]);
    });

    it('deleted, made again and renamed: the deleted one stays gone', async () => {
      await shared();
      await drop(A, 'Lesson');
      await tick();
      await create(A, 'Lesson', '火');
      await rename(A, 'Lesson', 'Fire');
      await bothSides([['Fire', '火']]);
    });

    it('keeps what the other device added when the old name was then used for a list deleted again', async () => {
      await shared();
      await add(B, 'Lesson', '月');
      await tick();
      await rename(A, 'Lesson', 'Lesson 1');
      await tick();
      await create(A, 'Lesson', '火');
      await tick();
      await drop(A, 'Lesson');
      await bothSides([['Lesson 1', '日月']]);
    });

    it('swapped names keep their own items', async () => {
      await create(A, 'X', '日');
      await tick();
      await create(A, 'Y', '月');
      await sync(A, B);
      await tick();
      await add(B, 'X', '火');
      await add(B, 'Y', '水');
      await tick();
      await rename(A, 'X', 'T');
      await tick();
      await rename(A, 'Y', 'X');
      await tick();
      await rename(A, 'T', 'Y');
      await bothSides([
        ['X', [...'月水'].sort().join('')],
        ['Y', [...'日火'].sort().join('')],
      ]);
    });

    it('a setting changed on the other device still names the list', async () => {
      await shared();
      await rename(A, 'Lesson', 'Lesson 1');
      await tick();
      // B hasn't heard, and picks the list by the name it knows.
      await on(B, () => settings.writeSettingObject('writing', { source: { kind: 'list', list: 'Lesson' } }));
      await sync(A, B);
      for (const device of [A, B]) {
        expect((await snap(device)).settings.writing).toEqual({ source: { kind: 'list', list: 'Lesson 1' } });
      }
    });

    it('brings removed items back under no change of case', async () => {
      await shared('verbs', '日月');
      await rename(A, 'verbs', 'Verbs');
      await remove(A, 'Verbs', '月');
      await bothSides([['Verbs', '日']]);
    });
  });

  it('a kanji sent back to New and reviewed by the other device starts from that review', async () => {
    const day = (n) => new Date(Date.UTC(2026, 0, n, 10)).toISOString();
    await on(A, async () => {
      for (const n of [1, 3, 10, 30, 90]) await writing.recordWritingReview(id('日'), true, { now: day(n) });
    });
    await sync(A, B);
    await on(A, () => writing.setLeitnerStatus(id('日'), null));
    await tick();
    const later = new Date().toISOString();
    await on(B, () => writing.recordWritingReview(id('日'), true, { now: later }));
    await sync(B, A);
    const fresh = createNodeDatabase();
    await on(fresh, () => writing.recordWritingReview(id('日'), true, { now: later }));
    const expected = (await snap(fresh)).leitner[0];
    for (const device of [A, B]) expect((await snap(device)).leitner[0]).toMatchObject({ memory: expected.memory, box: expected.box });

    // A memory already stored wrong (the rule before 3) is put right at the next launch.
    await on(B, () => mockDb.runAsync('UPDATE writing_progress SET stability = 200, reps = 6, box = 5'));
    await on(B, () => applyMemoryRuleOnce());
    expect((await snap(B)).leitner[0]).toMatchObject({ memory: expected.memory, box: expected.box });
  });

  describe('a save made while a sync is applying', () => {
    /** Runs `save` while a sync's transaction is open, then fails the sync; the save must still be there. */
    async function duringFailedSync(save) {
      await create(A, 'Seed', '日');
      const other = createNodeDatabase();
      await on(other, () => queries.saveKanjiNote(id('月'), 'remote'));
      const remote = await snap(other);
      let saving;
      const failing = {
        ...A,
        runAsync: async (sql, ...params) => {
          if (!saving && /INSERT INTO kanji_notes/.test(sql)) {
            saving = save();
            // Long enough for an unqueued save to have joined this transaction.
            await new Promise((resolve) => setTimeout(resolve, 20));
            throw new Error('boom');
          }
          return A.runAsync(sql, ...params);
        },
      };
      await expect(on(failing, () => mergeAndApply(remote, { fallback: false }))).rejects.toThrow('boom');
      await saving;
    }

    const cases = [
      ['a kanji note', () => queries.saveKanjiNote(id('火'), 'typed'), (s) => s.kanjiNotes.length],
      ['a new list', () => queries.createCustomList('Typed'), (s) => s.customLists.filter((l) => l.name === 'Typed').length],
      ['a list item', async () => queries.setKanjiInList(1, id('火'), true), (s) => s.customLists[0].kanji.filter((k) => k === '火').length],
      ['a custom sentence', () => queries.saveCustomSentence({ kanjiId: id('火'), text: '火', translation: '' }), (s) => s.customSentences.length],
      ['a setting', () => settings.writeSettingObject('ui', { practiceCount: 7 }), (s) => (s.settings.ui ? 1 : 0)],
      [
        'a saved line',
        () => savedLines.saveLine({ text: '火だ', translation: '', translationBy: null, card: null, wordId: null, sourceKind: 'text', sourceRef: 'x', sourceTitle: 'x', startMs: null, endMs: null }),
        (s) => s.minedSentences.length,
      ],
      [
        'a game result',
        () => daily.saveDailyResult({ game: 'wado', day: '2026-01-01', level: 5, solved: true, score: 1, result: '{}', finished: true }),
        (s) => s.dailyResults.length,
      ],
      ['a broken-down sentence', () => breakdown.addToBreakdownHistory('火だ'), (s) => s.breakdownHistory.length],
    ];
    it.each(cases)('keeps %s', async (_name, save, count) => {
      await duringFailedSync(save);
      expect(count(await snap(A))).toBe(1);
    });
  });

  it('a Compounds miss and the box it resets are kept together or not at all', async () => {
    await on(A, () => writing.setLeitnerStatus(id('日'), 4));
    const item = { format: 'compounds', item: { word: { id: 1 }, kanji: [{ id: id('日'), leitnerBox: 4 }] } };
    const failing = {
      ...A,
      runAsync: async (sql, ...params) => {
        if (/writing_progress/.test(sql)) throw new Error('boom');
        return A.runAsync(sql, ...params);
      },
    };
    await expect(on(failing, () => practice.savePracticeAnswer(item, { correct: false, kanjiId: id('日') }))).rejects.toThrow('boom');
    expect((await snap(A)).practiceLog).toEqual([]);
    await on(A, () => practice.savePracticeAnswer(item, { correct: false, kanjiId: id('日') }));
    expect((await snap(A)).practiceLog).toHaveLength(1);
    expect((await snap(A)).leitner[0].box).toBe(1);
  });

  it('a word added again survives a removal whichever devices sync first', async () => {
    const empty = await snap(A);
    const card = (at) => ({ kind: 'word', literal: null, wordId: 1, repetition: 1, interval: 3, easeFactor: 2.5, dueDate: '2026-02-01', lapses: 0, createdAt: at, lastReviewedAt: at, memory: null });
    const added = (at) => ({ ...empty, myWords: [{ wordId: 1, addedAt: at }], srsCards: [card(at)] });
    const first = added('2026-01-01T00:00:00.000Z');
    const again = added('2026-01-03T00:00:00.000Z');
    const removed = {
      ...empty,
      tombstones: [
        { entity: 'card', key: 'word:1', deletedAt: '2026-01-02T00:00:00.000Z' },
        { entity: 'myWord', key: '1', deletedAt: '2026-01-02T00:00:00.000Z' },
      ],
    };
    const m = mergeSnapshots;
    const results = [m(m(first, again), removed), m(first, m(again, removed)), m(m(first, removed), again), m(m(removed, again), first)];
    for (const result of results) {
      expect(result.myWords.map((w) => w.wordId)).toEqual([1]);
      expect(result.srsCards).toHaveLength(1);
      expect(result).toEqual(results[0]);
    }
    // A removal after the newest addition still removes it.
    const later = { ...empty, tombstones: removed.tombstones.map((t) => ({ ...t, deletedAt: '2026-01-04T00:00:00.000Z' })) };
    expect(m(m(first, again), later).myWords).toEqual([]);
    expect(m(m(first, again), later).srsCards).toEqual([]);
  });

  it('three devices changing lists, My words and kanji at random end the same, in any order of merging', async () => {
    const WORDS = A._sqlite.prepare('SELECT id FROM dict.words ORDER BY id LIMIT 3').all().map((row) => row.id);
    const KANJI = [...'日月火'].map(id);
    const NAMES = ['Trip', 'trip', 'Verbs', 'Food'];
    const allLists = () => mockDb.getAllAsync('SELECT id FROM custom_lists ORDER BY id');
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    try {
      for (let seed = 1; seed <= 30; seed += 1) {
        let state = seed * 2654435761;
        const random = () => {
          state = (state + 0x6d2b79f5) >>> 0;
          let t = Math.imul(state ^ (state >>> 15), state | 1);
          t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        const pick = (values) => values[Math.floor(random() * values.length)];
        const ops = [
          () => queries.createCustomList(pick(NAMES)),
          async () => {
            const all = await allLists();
            if (all.length) await queries.renameCustomList(pick(all).id, pick(NAMES)).catch(() => undefined);
          },
          async () => {
            const all = await allLists();
            if (all.length) await queries.deleteCustomList(pick(all).id);
          },
          async () => {
            const all = await allLists();
            if (all.length) await queries.setKanjiInList(pick(all).id, pick(KANJI), random() < 0.6);
          },
          async () => {
            const all = await allLists();
            if (all.length) await queries.setWordInList(pick(all).id, pick(WORDS), random() < 0.6);
          },
          () => (random() < 0.6 ? myWords.addMyWords([pick(WORDS)]) : myWords.removeMyWord(pick(WORDS))),
          () => flashcards.recordFlashcardReview('word', pick(WORDS), pick(['again', 'good'])),
          () => writing.recordWritingReview(pick(KANJI), random() < 0.7),
          () => writing.setLeitnerStatus(pick(KANJI), pick([null, 1, 3])),
        ];
        const devices = [createNodeDatabase(), createNodeDatabase(), createNodeDatabase()];
        let now = Date.UTC(2026, 0, 1);
        for (let step = 0; step < 24; step += 1) {
          now += 1 + Math.floor(random() * 3) * 40_000_000;
          jest.setSystemTime(now);
          const i = Math.floor(random() * 3);
          if (random() < 0.15) await sync(devices[i], devices[(i + 1) % 3]);
          else await on(devices[i], pick(ops));
        }
        const [a, b, c] = [await snap(devices[0]), await snap(devices[1]), await snap(devices[2])];
        const part = (s) => ({ lists: s.customLists, myWords: s.myWords, cards: s.srsCards, leitner: s.leitner });
        const ab = mergeSnapshots(a, b);
        expect([seed, part(mergeSnapshots(b, a))]).toEqual([seed, part(ab)]);
        expect([seed, mergeSnapshots(ab, ab)]).toEqual([seed, ab]);
        expect([seed, part(mergeSnapshots(ab, b))]).toEqual([seed, part(ab)]);
        // Merged in another order, My words and cards come out the same. Lists may differ where one order dropped a deleted
        // copy before it could know of its rename (as a deletion already did before lists could be followed).
        const { lists: _left, ...left } = part(mergeSnapshots(mergeSnapshots(a, b), c));
        const { lists: _right, ...right } = part(mergeSnapshots(a, mergeSnapshots(b, c)));
        expect([seed, left]).toEqual([seed, right]);
        for (let round = 0; round < 2; round += 1) {
          await sync(devices[0], devices[1]);
          await sync(devices[1], devices[2]);
          await sync(devices[2], devices[0]);
        }
        const byName = (s) => ({ ...part(s), lists: [...s.customLists].sort((x, y) => (x.name < y.name ? -1 : 1)) });
        const end = byName(await snap(devices[0]));
        expect([seed, byName(await snap(devices[1]))]).toEqual([seed, end]);
        expect([seed, byName(await snap(devices[2]))]).toEqual([seed, end]);
      }
    } finally {
      jest.useRealTimers();
    }
  }, 120_000);
});
