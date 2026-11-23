import type { DailyResult } from '@/types/daily';
import type { PracticeLogEntry } from '@/types/practice';

import { parseBackupSnapshot } from '../backupFormat';
import { mergeSnapshots } from '../syncMerge';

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
    expect(merged([reading], [right])).toHaveLength(1);
  });

  it('is idempotent and associative', () => {
    const once = merged([reading, compound1], [cloze]);
    expect(merged(once, once)).toEqual(once);
    expect(merged(once, [reading])).toEqual(once);
    const left = mergeSnapshots(mergeSnapshots(log([reading]), log([cloze])), log([compound1, compound2])).practiceLog;
    const right = mergeSnapshots(log([reading]), mergeSnapshots(log([cloze]), log([compound1, compound2]))).practiceLog;
    expect(left).toEqual(right);
  });
});
