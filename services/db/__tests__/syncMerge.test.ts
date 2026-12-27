import type { DailyResult } from '@/types/daily';
import type { PracticeLogEntry } from '@/types/practice';

import { BREAKDOWN_HISTORY_LIMIT, parseBackupSnapshot } from '../backupFormat';
import { inMergeOrder, mergeSnapshots, practiceKey } from '../syncMerge';
import { tombstoneKey } from '../tombstones';

const empty = parseBackupSnapshot(
  JSON.stringify({ format: 'kanjiapp-backup', version: 14, exportedAt: '2026-11-03T10:00:00.000Z', leitner: [], srsCards: [], customSentences: [], customLists: [] }),
);
const snapshot = (dailyResults: DailyResult[]) => ({ ...empty, dailyResults });

const open: DailyResult = {
  game: 'hive',
  day: '2026-11-03',
  level: 4,
  solved: false,
  score: 3,
  result: '{"found":3}',
  finishedAt: null,
  updatedAt: '2026-11-03T08:00:00.000Z',
};
const done: DailyResult = { ...open, solved: true, score: 20, result: '{"found":20}', finishedAt: '2026-11-03T09:00:00.000Z', updatedAt: '2026-11-03T09:00:00.000Z' };

/** Both ways round, as two devices merging each other's data. */
const both = (a: DailyResult[], b: DailyResult[]) => {
  const ab = mergeSnapshots(snapshot(a), snapshot(b)).dailyResults;
  const ba = mergeSnapshots(snapshot(b), snapshot(a)).dailyResults;
  expect(ab).toEqual(ba);
  return ab;
};

describe('merging daily results', () => {
  it('keeps results from either side, one per game, day and level', () => {
    const other: DailyResult = { ...done, game: 'wado', level: 5 };
    const sameGameOtherLevel: DailyResult = { ...done, level: 5 };
    const merged = both([open, other], [sameGameOtherLevel]);
    expect(merged.map((r) => `${r.game}${r.level}`).sort()).toEqual(['hive4', 'hive5', 'wado5']);
  });

  it('a finished result wins over an unfinished one, even a newer one', () => {
    expect(both([done], [{ ...open, updatedAt: '2026-11-04T08:00:00.000Z' }])).toEqual([done]);
  });

  it('between two finished results the earlier finish wins: the first try counts', () => {
    const later: DailyResult = { ...done, score: 5, result: '{"found":5}', finishedAt: '2026-11-03T12:00:00.000Z', updatedAt: '2026-11-03T12:00:00.000Z' };
    expect(both([later], [done])).toEqual([done]);
  });

  it('between two unfinished results the newer one wins', () => {
    const newer: DailyResult = { ...open, score: 9, result: '{"found":9}', updatedAt: '2026-11-03T08:30:00.000Z' };
    expect(both([open], [newer])).toEqual([newer]);
  });

  it('ties go to the smaller result, then to the rest of the row, whichever device merges', () => {
    const a: DailyResult = { ...done, result: '{"found":"a"}' };
    const b: DailyResult = { ...done, result: '{"found":"b"}' };
    expect(both([b], [a])).toEqual([a]);
    const c: DailyResult = { ...a, score: 1 };
    expect(both([a], [c])).toHaveLength(1);
    expect(both([c], [a])).toEqual(both([a], [c]));
    const u1: DailyResult = { ...open, result: 'x' };
    const u2: DailyResult = { ...open, result: 'y' };
    expect(both([u2], [u1])).toEqual([u1]);
  });

  it('is idempotent, and merging a third device in any order gives the same rows', () => {
    const rows = [open, done, { ...done, game: 'wado' as const }];
    const once = mergeSnapshots(snapshot(rows), snapshot([open])).dailyResults;
    expect(mergeSnapshots(snapshot(once), snapshot(once)).dailyResults).toEqual(once);
    expect(mergeSnapshots(snapshot(once), snapshot(rows)).dailyResults).toEqual(once);
    const x = [open];
    const y = [{ ...done, game: 'wado' as const }];
    const z = [done];
    const left = mergeSnapshots(mergeSnapshots(snapshot(x), snapshot(y)), snapshot(z)).dailyResults;
    const right = mergeSnapshots(snapshot(x), mergeSnapshots(snapshot(y), snapshot(z))).dailyResults;
    expect(left).toEqual(right);
  });
});

describe('merging portable translation choices', () => {
  const choice = (revision: string, parentRevision: string | null, kind: 'manual' | 'accepted' | 'reset', text: string | null) => ({
    key: 'phrase:1', revision, parentRevision, kind, text, basis: 'fp', dismissed: null, conflict: false, alternative: null,
  });
  const withChoice = (translationDecisions: ReturnType<typeof choice>[]) => ({ ...empty, translationDecisions });

  it('chooses a descendant reset over its ancestors and is order independent', () => {
    const root = choice('root>a', 'root', 'manual', 'edited');
    const child = choice('root>a>b', root.revision, 'reset', null);
    expect(mergeSnapshots(withChoice([root]), withChoice([child])).translationDecisions).toEqual([child]);
    expect(mergeSnapshots(withChoice([child]), withChoice([root])).translationDecisions).toEqual([child]);
  });

  it('keeps a deterministic conflict alternative for concurrent branches', () => {
    const manual = choice('root>a', 'root', 'manual', 'handwritten');
    const accepted = choice('root>b', 'root', 'accepted', 'suggested');
    const first = mergeSnapshots(withChoice([manual]), withChoice([accepted])).translationDecisions![0];
    const second = mergeSnapshots(withChoice([accepted]), withChoice([manual])).translationDecisions![0];
    expect(first).toEqual(second);
    expect(first).toMatchObject({ kind: 'manual', text: 'handwritten', conflict: true });
    expect(JSON.parse(first.alternative!)[0]).toMatchObject({ kind: 'accepted', text: 'suggested' });
  });
});

describe('mergeSnapshots: the practice log', () => {
  const log = (practiceLog: PracticeLogEntry[]) => ({ ...empty, practiceLog });
  const reading: PracticeLogEntry = { format: 'reading', literal: null, wordId: 100, correct: false, answeredAt: '2026-11-23T09:00:00.000Z' };
  const cloze: PracticeLogEntry = { format: 'cloze', literal: '学', wordId: 200, correct: true, answeredAt: '2026-11-23T08:00:00.000Z' };
  const compound1: PracticeLogEntry = { format: 'compounds', literal: '学', wordId: 300, correct: true, answeredAt: '2026-11-23T10:00:00.000Z' };
  const compound2: PracticeLogEntry = { ...compound1, literal: '生', correct: false };
  const merged = (a: PracticeLogEntry[], b: PracticeLogEntry[]) => mergeSnapshots(log(a), log(b)).practiceLog;

  it('takes the union, oldest first, the same whichever side merges', () => {
    const ab = merged([reading, compound1], [cloze, compound2]);
    expect(ab).toEqual(merged([cloze, compound2], [reading, compound1]));
    // Two kanji of one compound at the same moment are two answers, ordered by their key.
    expect(ab).toEqual([cloze, reading, compound1, compound2]);
  });

  it('collapses the same answer from both devices, a tie on content going the same way', () => {
    expect(merged([reading, cloze], [reading])).toEqual([cloze, reading]);
    const right = { ...reading, correct: true };
    expect(merged([reading], [right])).toEqual(merged([right], [reading]));
    expect(merged([reading], [right])).toHaveLength(2);
  });

  it('is idempotent and associative', () => {
    const once = merged([reading, compound1], [cloze]);
    expect(merged(once, once)).toEqual(once);
    expect(merged(once, [reading])).toEqual(once);
    const left = mergeSnapshots(mergeSnapshots(log([reading]), log([cloze])), log([compound1, compound2])).practiceLog;
    const right = mergeSnapshots(log([reading]), mergeSnapshots(log([cloze]), log([compound1, compound2]))).practiceLog;
    expect(left).toEqual(right);
  });

  describe('grammar answers (docs/grammar-drill.md)', () => {
    const ga: PracticeLogEntry = { format: 'grammar', literal: null, wordId: null, patternId: 'ga-subject', correct: false, answeredAt: '2026-11-23T09:00:00.000Z' };
    const wo: PracticeLogEntry = { ...ga, patternId: 'wo-object', correct: true };

    it('uses outcome as a final tie breaker in event identity', () => {
      expect(practiceKey(reading)).toBe('reading||100|2026-11-23T09:00:00.000Z|0');
      expect(practiceKey(compound1)).toBe('compounds|学|300|2026-11-23T10:00:00.000Z|1');
      expect(practiceKey(ga)).toBe('grammar|||2026-11-23T09:00:00.000Z|ga-subject|0');
      expect(merged([ga], [{ ...ga, correct: true }])).toHaveLength(2);
    });

    it('keeps two patterns answered at one moment apart, commutative, idempotent and associative', () => {
      const ab = merged([reading, ga], [wo, cloze]);
      expect(ab).toEqual(merged([wo, cloze], [reading, ga]));
      expect(ab).toEqual([cloze, ga, wo, reading]);
      expect(merged(ab, ab)).toEqual(ab);
      expect(merged(ab, [ga])).toEqual(ab);
      const left = mergeSnapshots(mergeSnapshots(log([ga]), log([reading])), log([wo])).practiceLog;
      const right = mergeSnapshots(log([ga]), mergeSnapshots(log([reading]), log([wo]))).practiceLog;
      expect(left).toEqual(right);
    });
  });
});

type Snapshot = ReturnType<typeof mergeSnapshots>;
type Tombstone = Snapshot['tombstones'][number];

/** Both orders give the same, merging the result again (with itself or either side) changes nothing. */
function mergeBoth(a: Snapshot, b: Snapshot): Snapshot {
  const ab = mergeSnapshots(a, b);
  const ba = mergeSnapshots(b, a);
  expect({ ...ab, exportedAt: '' }).toEqual({ ...ba, exportedAt: '' });
  expect(mergeSnapshots(ab, ab)).toEqual(ab);
  expect(mergeSnapshots(ab, a)).toEqual(ab);
  expect(mergeSnapshots(b, ab)).toEqual(ab);
  return ab;
}

describe('mergeSnapshots: lists, renames and tombstones', () => {
  const t = (hour: number) => `2026-11-20T${String(hour).padStart(2, '0')}:00:00.000Z`;
  const list = (name: string, createdAt: string, kanji: [string, string][], extra: Partial<Snapshot['customLists'][number]> = {}) => ({
    name,
    createdAt,
    namedAt: createdAt,
    kanji: kanji.map(([k]) => k),
    kanjiAddedAt: kanji.map(([, at]) => at),
    words: [],
    wordsAddedAt: [],
    ...extra,
  });
  const device = (customLists: Snapshot['customLists'], tombstones: Tombstone[] = []): Snapshot => ({ ...empty, customLists, tombstones });
  const gone = (key: string, hour: number): Tombstone => ({ entity: 'list', key, deletedAt: t(hour) });
  const names = (s: Snapshot) => s.customLists.map((l) => [l.name, l.kanji]);

  it('keeps a list renamed only in case, on a device that also has the tombstone of an older build', () => {
    // An older build wrote a tombstone for the old name on a change of case; the list's namedAt is the rename's time.
    const renamed = device([list('Verbs', t(1), [['行', t(1)]], { namedAt: t(3) })], [gone('verbs', 3)]);
    expect(names(mergeBoth(renamed, renamed))).toEqual([['Verbs', ['行']]]);
    // The other device still has it by its old name: the newer name wins, the items are one list.
    const other = device([list('verbs', t(1), [['行', t(1)], ['来', t(2)]])]);
    expect(names(mergeBoth(renamed, other))).toEqual([['Verbs', ['行']]]);
  });

  it('keeps a list renamed X -> Y -> X, with its items, and drops the old copy of Y', () => {
    const phone = device([list('X', t(1), [['日', t(1)], ['月', t(1)]], { namedAt: t(4) })], [gone('X', 3), gone('Y', 4)]);
    expect(names(mergeBoth(phone, phone))).toEqual([['X', ['日', '月']]]);
    // The iPad saw only the first rename.
    const ipad = device([list('Y', t(1), [['日', t(1)], ['月', t(1)]], { namedAt: t(3) })], [gone('X', 3)]);
    expect(names(mergeBoth(phone, ipad))).toEqual([['X', ['日', '月']]]);
    // And one that never saw a rename.
    const old = device([list('X', t(1), [['日', t(1)], ['月', t(1)]])]);
    expect(names(mergeBoth(phone, old))).toEqual([['X', ['日', '月']]]);
  });

  it('keeps a list renamed to a name deleted before, with all its items', () => {
    const phone = device([list('Kanji', t(1), [['火', t(1)]], { namedAt: t(5) })], [gone('kanji', 2), gone('Fire', 5)]);
    const ipad = device([list('Fire', t(1), [['火', t(1)]]), list('kanji', t(0), [['水', t(0)]])]);
    expect(names(mergeBoth(phone, ipad))).toEqual([['Kanji', ['火']]]);
  });

  it('a list made again under a deleted name keeps only its own items, not the old one\'s', () => {
    // The phone deleted X (日, 月) and made a new X with 火; the iPad still has the old X.
    const phone = device([list('X', t(5), [['火', t(5)]])], [gone('X', 4)]);
    const ipad = device([list('X', t(1), [['日', t(1)], ['月', t(2)]])]);
    const merged = mergeBoth(phone, ipad);
    expect(names(merged)).toEqual([['X', ['火']]]);
    expect(merged.customLists[0]).toMatchObject({ createdAt: t(1), namedAt: t(5) });
  });

  it('a list deleted on one device that the other added to afterwards keeps only what came after', () => {
    const phone = device([], [gone('X', 4)]);
    const ipad = device([list('X', t(1), [['日', t(1)], ['水', t(6)]])]);
    expect(names(mergeBoth(phone, ipad))).toEqual([['X', ['水']]]);
    // Deleted and nothing added since: gone on both.
    expect(names(mergeBoth(phone, device([list('X', t(1), [['日', t(1)]])])))).toEqual([]);
  });

  it('reads a list from an older snapshot (no namedAt) as named when it was made', () => {
    const { namedAt: _unused, ...withoutNamedAt } = list('X', t(1), [['日', t(1)]]);
    const older = device([withoutNamedAt as Snapshot['customLists'][number]]);
    expect(mergeSnapshots(older, older).customLists[0].namedAt).toBe(t(1));
    expect(names(mergeSnapshots(older, device([], [gone('X', 2)])))).toEqual([]);
  });
});

describe('mergeSnapshots: the breakdown history', () => {
  const entry = (i: number, viewedAt = `2026-11-20T10:00:${String(i % 60).padStart(2, '0')}.${String(i).padStart(3, '0')}Z`) => ({
    text: `文${i}`,
    createdAt: viewedAt,
    viewedAt,
  });
  const device = (breakdownHistory: Snapshot['breakdownHistory']): Snapshot => ({ ...empty, breakdownHistory });

  it('keeps the newest BREAKDOWN_HISTORY_LIMIT of both devices, whichever merges', () => {
    const phone = device(Array.from({ length: BREAKDOWN_HISTORY_LIMIT }, (_, i) => entry(i * 2)));
    const ipad = device(Array.from({ length: BREAKDOWN_HISTORY_LIMIT }, (_, i) => entry(i * 2 + 1)));
    const merged = mergeBoth(phone, ipad).breakdownHistory;
    expect(merged).toHaveLength(BREAKDOWN_HISTORY_LIMIT);
    const all = [...phone.breakdownHistory, ...ipad.breakdownHistory].sort((a, b) => (a.viewedAt < b.viewedAt ? 1 : -1));
    expect(merged).toEqual(all.slice(0, BREAKDOWN_HISTORY_LIMIT));
  });

  it('breaks a tie on the time by the text, so the cut is the same on both devices', () => {
    const at = '2026-11-20T10:00:00.000Z';
    const phone = device(Array.from({ length: BREAKDOWN_HISTORY_LIMIT }, (_, i) => entry(i, at)));
    const ipad = device([entry(1000, at)]);
    const merged = mergeBoth(phone, ipad).breakdownHistory;
    expect(merged).toHaveLength(BREAKDOWN_HISTORY_LIMIT);
    expect(merged.map((h) => h.text)).toEqual([...phone.breakdownHistory, ...ipad.breakdownHistory].map((h) => h.text).sort().slice(0, BREAKDOWN_HISTORY_LIMIT));
  });
});

describe('tombstone keys', () => {
  it('reads keys an older file joined with NUL with today\'s separator, so they match', () => {
    const file = parseBackupSnapshot(
      JSON.stringify({
        format: 'kanjiapp-backup',
        version: 16,
        exportedAt: '2026-11-03T10:00:00.000Z',
        leitner: [],
        srsCards: [],
        customSentences: [],
        customLists: [{ name: 'X', createdAt: '2026-11-01T00:00:00.000Z', kanji: ['日', '月'] }],
        tombstones: [{ entity: 'listKanji', key: ['X', '日'].join('\u0000'), deletedAt: '2026-11-02T00:00:00.000Z' }],
      }),
    );
    expect(file.tombstones[0].key).toBe(tombstoneKey('X', '日'));
    expect(mergeSnapshots(file, file).customLists[0].kanji).toEqual(['月']);
  });
});

describe('inMergeOrder', () => {
  const review = (literal: string | null, wordId: number | null, mode: 'writing' | 'flashcard', reviewedAt: string) => ({
    literal,
    wordId,
    mode,
    grade: 4,
    reviewedAt,
    durationMs: null,
    hintUsed: false,
    practice: false,
    style: null,
  });
  const card = (kind: 'kanji' | 'word' | 'wordprod', literal: string | null, wordId: number | null) => ({
    kind,
    literal,
    wordId,
    repetition: 1,
    interval: 1,
    easeFactor: 2.5,
    dueDate: '2026-11-05',
    lapses: 0,
    createdAt: '2026-11-04T00:00:00.000Z',
    lastReviewedAt: '2026-11-04T00:00:00.000Z',
    memory: null,
  });
  const at = (day: number) => `2026-11-0${day}T00:00:00.000Z`;
  // Rows in an order a device's row ids might give them (the rows a sync added last), ties on the time included.
  const a = {
    ...empty,
    reviewLog: [
      review('日', null, 'writing', '2026-11-04T10:00:00.000Z'),
      review(null, 9900, 'flashcard', '2026-11-04T09:00:00.000Z'),
      review('月', null, 'flashcard', '2026-11-04T10:00:00.000Z'),
      review(null, 100, 'flashcard', '2026-11-04T10:00:00.000Z'),
    ],
    srsCards: [card('wordprod', null, 100), card('kanji', '月', null), card('word', null, 100), card('kanji', '日', null)],
    customLists: [{ name: 'L', createdAt: at(1), namedAt: at(1), kanji: ['月', '日', '火'], kanjiAddedAt: [at(2), at(2), at(1)], words: [], wordsAddedAt: [] }],
    breakdownHistory: [
      { text: 'b', createdAt: at(1), viewedAt: at(2) },
      { text: 'a', createdAt: at(1), viewedAt: at(2) },
      { text: 'c', createdAt: at(1), viewedAt: at(3) },
    ],
  };

  it("gives a snapshot the merge's order, whatever the row ids gave it, the content unchanged", () => {
    const merged = mergeSnapshots(a, a);
    expect(inMergeOrder(a)).toEqual(merged);
    expect(inMergeOrder(merged)).toEqual(merged);
    const reversed = {
      ...a,
      reviewLog: [...a.reviewLog].reverse(),
      srsCards: [...a.srsCards].reverse(),
      breakdownHistory: [...a.breakdownHistory].reverse(),
    };
    expect(inMergeOrder(reversed)).toEqual(inMergeOrder(a));
  });
});
