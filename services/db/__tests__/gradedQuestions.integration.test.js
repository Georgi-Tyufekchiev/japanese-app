/** @jest-environment node */
/**
 * No question with a known wrong answer key, and still enough to practise with (docs/japanese-quality.md 5): every question
 * Reels and the gap game would ask about the labelled lines, against version 3.0. `node scripts/japanese-quality/report.mjs`
 * prints the same numbers in full.
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
const { readLines } = require('../__testSupport__/beginnerLines');
const { measureGraded } = require('../__testSupport__/gradedQuestions');
const BASELINE = require('../../../scripts/japanese-quality/baseline-3.0.json').graded;
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('../../lrclib', () => ({ ...jest.requireActual('../../lrclib'), getSongLyrics: jest.fn() }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('graded questions', () => {
  const now = {};
  beforeAll(async () => {
    mockDb = createNodeDatabase();
    for (const [n, name] of Object.keys(BASELINE).entries()) now[name] = await measureGraded(readLines(name), 9100000 + n * 1000);
  }, 180000);

  const sum = (side, of) => Object.values(side).reduce((n, set) => n + of(set), 0);

  it.each(Object.keys(BASELINE))('%s: nothing with a wrong answer key is asked', (name) => {
    const { meaning, gaps, sessions } = now[name];
    expect(meaning.wrongs).toEqual([]);
    expect(gaps.heard.wrongs).toEqual([]);
    expect(gaps.review.wrongs).toEqual([]);
    for (const state of Object.values(sessions)) expect(state.wrongs).toEqual([]);
  });

  it('3.0 did ask wrong ones: the checker can tell', () => {
    expect(sum(BASELINE, (s) => s.meaning.wrong)).toBeGreaterThan(50);
  });

  it('asks at least nine in ten of what 3.0 asked', () => {
    for (const of of [(s) => s.meaning.unique, (s) => s.gaps.heard.unique, (s) => s.gaps.review.unique, (s) => s.sessions.fresh.questions]) {
      expect(sum(now, of) / sum(BASELINE, of)).toBeGreaterThan(0.9);
    }
  });

  it('keeps the good questions of 3.0', () => {
    const lost = Object.entries(BASELINE).flatMap(([name, { meaning }]) => {
      const still = new Set(now[name].meaning.rights);
      return meaning.rights.filter((where) => !still.has(where));
    });
    expect(lost.length / sum(BASELINE, (s) => s.meaning.right)).toBeLessThan(0.1);
  });

  it('gives a reason for every word it does not ask', () => {
    const { refusals } = require('../../../utils/learningEvidence');
    const piece = { surface: 'した', reading: null, kind: 'word', wordId: 1, gloss: null, furigana: [], open: true, contested: true };
    expect(refusals(piece, 'meaning')).toEqual(['boundary_conflict', 'sense_open', 'sense_missing']);
    expect(sum(now, (s) => Object.keys(s.refused.at).length)).toBeGreaterThan(0);
  });
});
