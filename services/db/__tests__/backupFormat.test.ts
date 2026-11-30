import { BACKUP_VERSION, normalizeTimestamp, parseBackupSnapshot, restoreWouldWipe, snapshotHasLearnerData } from '../backupFormat';

const v1Backup = {
  format: 'kanjiapp-backup',
  version: 1,
  exportedAt: '2026-10-20T10:00:00.000Z',
  leitner: [{ literal: '日', box: 3 }],
  srsItems: [{ literal: '日', interval: 6, repetition: 2, easeFactor: 2.6, dueDate: '2026-10-26T10:00:00.000Z' }],
  customSentences: [{ literal: '日', sentenceJa: '日が昇る。', sentenceEn: 'The sun rises.' }],
  customLists: [{ name: 'Weather', createdAt: '2026-10-20T10:00:00.000Z', kanji: ['晴', '雨'] }],
};

describe('parseBackupSnapshot', () => {
  it('upgrades a Stage 1 (v1) backup, filling new fields', () => {
    const snapshot = parseBackupSnapshot(JSON.stringify(v1Backup));
    expect(snapshot.version).toBe(BACKUP_VERSION);
    expect(snapshot.leitner).toEqual([{ literal: '日', box: 3, updatedAt: v1Backup.exportedAt, memory: null, manualMemory: null }]);
    expect(snapshot.reviewLog).toEqual([]);
    expect(snapshot.customSentences[0].createdAt).toBe(v1Backup.exportedAt);
  });

  it('accepts a v2 review log', () => {
    const snapshot = parseBackupSnapshot(
      JSON.stringify({
        ...v1Backup,
        version: 2,
        reviewLog: [{ literal: '日', mode: 'writing', grade: 1, reviewedAt: '2026-10-20T11:00:00.000Z', durationMs: null }],
      }),
    );
    expect(snapshot.reviewLog).toHaveLength(1);
    expect(snapshot.reviewLog[0].hintUsed).toBe(false);
  });

  it('keeps whether a hint was used in a writing review', () => {
    const snapshot = parseBackupSnapshot(
      JSON.stringify({
        ...v1Backup,
        version: 2,
        reviewLog: [{ literal: '日', mode: 'writing', grade: 0, reviewedAt: '2026-10-20T11:00:00.000Z', hintUsed: true }],
      }),
    );
    expect(snapshot.reviewLog[0]).toMatchObject({ hintUsed: true, durationMs: null });
  });

  it.each([
    ['not JSON', '{', /not valid JSON/],
    ['another app', JSON.stringify({ format: 'other' }), /not a KanjiApp backup/],
    ['future version', JSON.stringify({ ...v1Backup, version: 99 }), /Unsupported backup version/],
    ['bad box', JSON.stringify({ ...v1Backup, leitner: [{ literal: '日', box: 7 }] }), /leitner\[0\]\.box/],
    ['bad list', JSON.stringify({ ...v1Backup, customLists: [{ name: 'x', createdAt: 'y', kanji: [1] }] }), /kanji must/],
    [
      'bad mode',
      JSON.stringify({ ...v1Backup, version: 2, reviewLog: [{ literal: '日', mode: 'x', grade: 1, reviewedAt: 'z' }] }),
      /mode/,
    ],
  ])('rejects %s', (_label, json, message) => {
    expect(() => parseBackupSnapshot(json)).toThrow(message);
  });

  it('upgrades v1-v2 srsItems into kanji cards', () => {
    const snapshot = parseBackupSnapshot(JSON.stringify(v1Backup));
    expect(snapshot.srsCards).toEqual([
      {
        kind: 'kanji',
        literal: '日',
        wordId: null,
        repetition: 2,
        interval: 6,
        easeFactor: 2.6,
        dueDate: '2026-10-26',
        lapses: 0,
        createdAt: v1Backup.exportedAt,
        lastReviewedAt: null,
        memory: null,
      },
    ]);
    expect(snapshot.settings).toEqual({});
  });

  it('reads v3 word cards, word reviews and settings', () => {
    const snapshot = parseBackupSnapshot(
      JSON.stringify({
        ...v1Backup,
        version: 3,
        srsItems: undefined,
        srsCards: [
          {
            kind: 'word',
            wordId: 158080100,
            repetition: 1,
            interval: 1,
            easeFactor: 2.5,
            dueDate: '2026-10-21',
            lapses: 0,
            createdAt: '2026-10-20T10:00:00.000Z',
            lastReviewedAt: '2026-10-20T10:00:00.000Z',
          },
        ],
        reviewLog: [{ wordId: 158080100, mode: 'flashcard', grade: 4, reviewedAt: '2026-10-20T10:00:00.000Z' }],
        settings: { flashcards: { newPerDay: 5 } },
      }),
    );
    expect(snapshot.srsCards[0]).toMatchObject({ kind: 'word', literal: null, wordId: 158080100 });
    expect(snapshot.reviewLog[0]).toMatchObject({ literal: null, wordId: 158080100 });
    expect(snapshot.settings).toEqual({ flashcards: { newPerDay: 5 } });
  });

  it('rejects a v3 card without the right reference', () => {
    const card = { kind: 'kanji', wordId: 5, repetition: 0, interval: 0, easeFactor: 2.5, dueDate: '2026-10-21', lapses: 0, createdAt: 'x' };
    expect(() =>
      parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 3, srsCards: [card] })),
    ).toThrow(/srsCards\[0\]/);
  });

  it('reads v4 kanji notes and defaults them for older versions', () => {
    expect(parseBackupSnapshot(JSON.stringify(v1Backup)).kanjiNotes).toEqual([]);
    const snapshot = parseBackupSnapshot(
      JSON.stringify({
        ...v1Backup,
        version: 4,
        srsItems: undefined,
        srsCards: [],
        kanjiNotes: [{ literal: '休', note: 'person + tree' }],
      }),
    );
    expect(snapshot.kanjiNotes).toEqual([{ literal: '休', note: 'person + tree', updatedAt: v1Backup.exportedAt }]);
  });

  it('reads v5 word notes and defaults them for older versions', () => {
    expect(parseBackupSnapshot(JSON.stringify(v1Backup)).wordNotes).toEqual([]);
    const snapshot = parseBackupSnapshot(
      JSON.stringify({
        ...v1Backup,
        version: 5,
        srsItems: undefined,
        srsCards: [],
        wordNotes: [{ wordId: 135828000, note: 'u-verb!', updatedAt: '2026-10-23T10:00:00.000Z' }],
      }),
    );
    expect(snapshot.wordNotes).toEqual([{ wordId: 135828000, note: 'u-verb!', updatedAt: '2026-10-23T10:00:00.000Z' }]);
    expect(() =>
      parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 5, srsCards: [], wordNotes: [{ note: 'x' }] })),
    ).toThrow(/wordNotes\[0\]\.wordId/);
  });

  it('reads v6 breakdown history and defaults it for older versions', () => {
    expect(parseBackupSnapshot(JSON.stringify(v1Backup)).breakdownHistory).toEqual([]);
    const snapshot = parseBackupSnapshot(
      JSON.stringify({ ...v1Backup, version: 6, srsCards: [], breakdownHistory: [{ text: '猫が好き', createdAt: 'a' }] }),
    );
    expect(snapshot.breakdownHistory).toEqual([{ text: '猫が好き', createdAt: 'a', viewedAt: 'a' }]);
  });

  it("reads a kanji's memory given by hand, an optional field of v11 (older apps skip it)", () => {
    const manualMemory = { stability: 90, difficulty: 5, state: 2, reps: 0, lapses: 0, lastReview: '2026-11-02T10:00:00.000Z' };
    const v11 = { ...v1Backup, version: 11, srsCards: [], reviewLog: [], leitner: [{ literal: '日', box: 5, updatedAt: 'a', memory: null, manualMemory }] };
    expect(parseBackupSnapshot(JSON.stringify(v11)).leitner[0].manualMemory).toEqual(manualMemory);
  });

  it('reads who wrote the English of a saved line (v13), and none in older files', () => {
    const base = { text: 'a', sourceKind: 'youtube', sourceRef: 'r', key: 'k', createdAt: 'x' };
    const parsed = parseBackupSnapshot(
      JSON.stringify({ ...v1Backup, version: 13, srsCards: [], reviewLog: [], minedSentences: [{ ...base, translationBy: 'ai:gemma4:26b' }, { ...base, key: 'k2' }] }),
    );
    expect(parsed.minedSentences.map((l) => l.translationBy)).toEqual(['ai:gemma4:26b', null]);
  });

  it('reads daily game results (v14), and none in older files', () => {
    const row = { game: 'wado', day: '2026-11-03', level: 4, solved: true, score: 90, result: '{"answer":"明"}', finishedAt: '2026-11-03T09:00:00.000Z', updatedAt: '2026-11-03T09:00:00.000Z' };
    const parsed = parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 14, srsCards: [], reviewLog: [], dailyResults: [row, { ...row, game: 'hive', solved: false, score: null, finishedAt: null, updatedAt: undefined }] }));
    expect(parsed.dailyResults[0]).toEqual(row);
    expect(parsed.dailyResults[1]).toMatchObject({ game: 'hive', solved: false, score: null, finishedAt: null, updatedAt: v1Backup.exportedAt });
    expect(parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 13, srsCards: [], reviewLog: [] })).dailyResults).toEqual([]);
    for (const bad of [{ game: 'wordle' }, { day: '3 Nov' }, { level: 6 }, { level: 4.5 }, { result: 5 }, { score: 'x' }]) {
      expect(() => parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 14, srsCards: [], dailyResults: [{ ...row, ...bad }] }))).toThrow(/dailyResults\[0\]/);
    }
  });

  it('reads lesson notes (v15), and none in older files', () => {
    const word = { preset: 'mnn1', lesson: 2, key: 'w:1', kind: 'word', position: 1, wordId: 100, text: 'ほん [本]', example: 'これは ほんです。', updatedAt: '2026-11-19T18:00:00.000Z' };
    const line = { preset: 'mnn1', lesson: 2, key: 'l:1', kind: 'line', position: 1, text: '本[ほん]です。' };
    // A file holding only lesson notes (the notes file) reads as a backup with nothing else.
    const parsed = parseBackupSnapshot(JSON.stringify({ ...v1Backup, leitner: [], customSentences: [], version: 15, srsCards: [], lessonNotes: [word, line] }));
    expect(parsed.lessonNotes).toEqual([word, { ...line, wordId: null, example: null, updatedAt: v1Backup.exportedAt }]);
    expect(parsed.minedSentences).toEqual([]);
    expect(parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 14, srsCards: [], reviewLog: [] })).lessonNotes).toEqual([]);
    for (const bad of [{ kind: 'note' }, { wordId: null }, { lesson: 0 }, { lesson: 'two' }, { text: 5 }, { key: null }, { example: 3 }]) {
      expect(() => parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 15, srsCards: [], lessonNotes: [{ ...word, ...bad }] }))).toThrow(/lessonNotes\[0\]/);
    }
    expect(() => parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 15, srsCards: [], lessonNotes: [{ ...line, wordId: 100 }] }))).toThrow(/lessonNotes\[0\]/);
  });

  it('reads the practice log (v16), oldest first, and none in older files', () => {
    const reading = { format: 'reading', literal: null, wordId: 100, correct: false, answeredAt: '2026-11-23T09:00:00.000Z' };
    const compound = { format: 'compounds', literal: '学', wordId: 200, correct: true, answeredAt: '2026-11-22 08:00:00' };
    const parsed = parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 16, srsCards: [], practiceLog: [reading, compound] }));
    expect(parsed.practiceLog).toEqual([{ ...compound, answeredAt: '2026-11-22T08:00:00.000Z' }, reading]);
    expect(snapshotHasLearnerData({ ...parsed, leitner: [], customSentences: [], customLists: [] })).toBe(true);
    expect(parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 15, srsCards: [] })).practiceLog).toEqual([]);
    for (const bad of [{ format: 'flashcards' }, { wordId: null }, { correct: 1 }, { answeredAt: null }, { literal: 5 }]) {
      expect(() => parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 16, srsCards: [], practiceLog: [{ ...reading, ...bad }] }))).toThrow(/practiceLog\[0\]/);
    }
  });

  it('reads grammar answers (v17) with their pattern, and no patternId on other rows', () => {
    const reading = { format: 'reading', literal: null, wordId: 100, correct: false, answeredAt: '2026-11-23T09:00:00.000Z' };
    const grammar = { format: 'grammar', literal: null, wordId: null, patternId: 'ga-subject', correct: false, answeredAt: '2026-11-24T09:00:00.000Z' };
    const parsed = parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 17, srsCards: [], practiceLog: [grammar, reading] }));
    expect(parsed.practiceLog).toEqual([reading, grammar]);
    expect('patternId' in parsed.practiceLog[0]).toBe(false);
    // A v16 file still imports, its rows unchanged.
    expect(parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 16, srsCards: [], practiceLog: [reading] })).practiceLog).toEqual([reading]);
    for (const [row, bad] of [
      [grammar, { patternId: null }],
      [grammar, { patternId: 7 }],
      [reading, { patternId: 'ga-subject' }],
      [grammar, { format: 'grammer' }],
    ] as const) {
      expect(() => parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 17, srsCards: [], practiceLog: [{ ...row, ...bad }] }))).toThrow(/practiceLog\[0\]/);
    }
  });

  it('rejects unknown versions', () => {
    expect(() => parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: 18 }))).toThrow(/Unsupported backup version 18/);
    expect(() => parseBackupSnapshot(JSON.stringify({ ...v1Backup, version: '4' }))).toThrow(/Unsupported/);
  });
});

describe('normalizeTimestamp', () => {
  it('keeps a toISOString() value as it is', () => {
    expect(normalizeTimestamp('2026-11-19T05:00:00.123Z')).toBe('2026-11-19T05:00:00.123Z');
  });

  it('writes other dates in that shape, reading a zone-less time as UTC (as SQLite did)', () => {
    expect(normalizeTimestamp('2026-11-19T05:00:00Z')).toBe('2026-11-19T05:00:00.000Z');
    expect(normalizeTimestamp('2026-11-19 05:00:00')).toBe('2026-11-19T05:00:00.000Z');
    expect(normalizeTimestamp('2026-11-19T14:00:00+09:00')).toBe('2026-11-19T05:00:00.000Z');
    expect(normalizeTimestamp('2026-11-19')).toBe('2026-11-19T00:00:00.000Z');
  });

  it('leaves what is no date', () => {
    expect(normalizeTimestamp('yesterday')).toBe('yesterday');
  });
});

describe('restoreWouldWipe', () => {
  const empty = () => parseBackupSnapshot(JSON.stringify({ ...v1Backup, leitner: [], srsItems: [], customSentences: [], customLists: [] }));
  const full = () => parseBackupSnapshot(JSON.stringify(v1Backup));

  it('refuses a file with no learner data when the app has some', () => {
    expect(snapshotHasLearnerData(empty())).toBe(false);
    expect(restoreWouldWipe(empty(), full())).toBe(true);
  });
  it('refuses a lesson-notes-only file', () => {
    const notes = { ...empty(), lessonNotes: [{ preset: 'mnn', lesson: 1, key: 'a', note: 'x', updatedAt: '2026-10-20T10:00:00.000Z' }] } as never;
    expect(restoreWouldWipe(notes, full())).toBe(true);
  });
  it('allows an empty backup onto an empty app', () => {
    expect(restoreWouldWipe(empty(), empty())).toBe(false);
  });
  it('allows a full backup with no lists', () => {
    const noLists = { ...full(), customLists: [] };
    expect(snapshotHasLearnerData(noLists)).toBe(true);
    expect(restoreWouldWipe(noLists, full())).toBe(false);
  });
});
