import { BACKUP_VERSION, parseBackupSnapshot } from '../backupFormat';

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
    expect(snapshot.leitner).toEqual([{ literal: '日', box: 3, updatedAt: v1Backup.exportedAt }]);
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
});
