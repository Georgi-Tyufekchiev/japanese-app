/** @jest-environment node */
/**
 * What beginner sentences and lyrics come out as, against answers written by hand (docs/japanese-quality.md 4). A word
 * a quiz would grade must never be wrong; the few that are shown wrong are counted, and the counts only go down.
 */
const { createNodeDatabase } = require('../__testSupport__/nodeDatabase');
const { measure, readLines } = require('../__testSupport__/beginnerLines');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

beforeAll(() => {
  mockDb = createNodeDatabase();
});

const SETS = [
  // 駅まで歩いて十分です outside a song, and 十二時 read digit by digit there
  ['beginnerLines', { song: 0, plain: 2 }],
  // 手紙を書いたけど出せなかった
  ['beginnerLinesHeldOut', { song: 1, plain: 1 }],
  ['beginnerLinesBlind', { song: 0, plain: 0 }],
  ['beginnerLinesFinal', { song: 0, plain: 0 }],
  // words in a meaning that is not their first
  ['beginnerLinesSecond', { song: 0, plain: 0 }],
  // 時間がたつのは早い
  ['beginnerLinesThird', { song: 1, plain: 1 }],
  ['beginnerLinesFourth', { song: 14, plain: 14 }],
  ['beginnerLinesFifth', { song: 8, plain: 10 }],
];

describe.each(SETS)('%s', (name, most) => {
  let measured;
  beforeAll(async () => {
    measured = await measure(readLines(name));
  }, 120000);

  it('never grades a wrong meaning', () => {
    expect(measured.song.wrong.filter((w) => w.graded).map((w) => w.text)).toEqual([]);
  });

  it('shows no more wrong words than are known', () => {
    expect(measured.song.wrong.map((w) => w.text).slice(most.song)).toEqual([]);
    expect(measured.plain.wrong.map((w) => w.text).slice(most.plain)).toEqual([]);
  });

  it('still asks about most words', () => {
    const { asked, words } = measured.song.counts;
    expect(asked / words).toBeGreaterThan(0.5);
  });
});
