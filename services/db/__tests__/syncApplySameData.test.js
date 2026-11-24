/**
 * `sameData` (services/db/syncApply.ts): the sync's "nothing new" check compares snapshots as JSON would, without
 * building the strings.
 *
 * @jest-environment node
 */
jest.mock('../connection', () => ({ getDatabase: () => null }));

const { sameData } = require('../syncApply');

const snapshot = (extra = {}) => ({
  format: 'kanjiapp-backup',
  version: 16,
  exportedAt: '2026-11-23T10:00:00.000Z',
  leitner: [{ literal: '水', box: 2, updatedAt: '2026-11-01T00:00:00.000Z', memory: null }],
  reviewLog: [{ literal: '水', wordId: null, mode: 'writing', grade: 4, reviewedAt: 'x', style: undefined }],
  settings: { ui: { a: 1, b: [1, 2, { c: null }] } },
  ...extra,
});

describe('sameData', () => {
  it('agrees with comparing the JSON, the export time aside', () => {
    const cases = [
      [snapshot(), snapshot({ exportedAt: '2026-11-24T00:00:00.000Z' })],
      [snapshot(), snapshot({ settings: { ui: { a: 1, b: [1, 2, { c: null }] } } })],
      [snapshot(), snapshot({ settings: { ui: { a: 2, b: [1, 2, { c: null }] } } })],
      [snapshot(), snapshot({ settings: { ui: { a: 1, b: [1, 2] } } })],
      [snapshot(), snapshot({ settings: { ui: { a: 1, b: [1, 2, { c: 0 }] } } })],
      [snapshot(), snapshot({ leitner: [] })],
      // A key holding undefined is not in the JSON.
      [snapshot(), snapshot({ extra: undefined })],
      [snapshot(), snapshot({ extra: null })],
      [snapshot({ list: [undefined] }), snapshot({ list: [null] })],
      [snapshot({ n: '1' }), snapshot({ n: 1 })],
    ];
    const json = (s) => JSON.stringify({ ...s, exportedAt: '' });
    for (const [a, b] of cases) {
      expect(sameData(a, b)).toBe(json(a) === json(b));
      expect(sameData(b, a)).toBe(json(a) === json(b));
    }
    expect(sameData(snapshot(), snapshot({ exportedAt: 'later' }))).toBe(true);
    expect(sameData(snapshot(), snapshot({ leitner: [] }))).toBe(false);
  });
});
