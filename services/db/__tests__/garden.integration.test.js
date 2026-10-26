/**
 * The garden and Tama's journey from real writing_progress and review_log rows (docs/garden.md), against the
 * built dict.db: everything is derived, so a restored backup grows the same garden.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

(hasDictionary ? describe : describe.skip)('garden', () => {
  const garden = require('../garden');
  const writing = require('../writing');
  const backup = require('../backup');
  const { bedsFrom, stageForBox } = require('@/utils/garden');
  const { catState } = require('@/utils/journey');
  const { TOKAIDO } = require('@/utils/tokaido');

  const at = (day, hour = 12) => new Date(2026, 9, day, hour);
  const id = (literal) => literal.codePointAt(0);

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  async function study() {
    // 水 missed four days running (tricky, thirsty: a failed kanji is due the next day).
    for (const day of [20, 21, 22, 23]) await writing.recordWritingReview(id('水'), false, { now: at(day).toISOString() });
    // 日 passed once; 山 put in Mastered by hand (not a review, due far ahead).
    await writing.recordWritingReview(id('日'), true, { now: at(22).toISOString() });
    await writing.setLeitnerStatus(id('山'), 5);
  }

  it('starts empty: no plants, Tama napping at 日本橋', async () => {
    const data = await garden.getGarden(at(26));
    expect(data.today).toBe('2026-10-26');
    expect(data.plants).toEqual([]);
    expect(data.seeds).toBeGreaterThan(0);
    expect(data.journey).toMatchObject({ studyDaysBefore: 0, studiedYesterday: false, studiedToday: false });
    expect(catState(data.journey)).toMatchObject({ kind: 'home', place: { station: { name: '日本橋' } } });
  });

  it('grows a plant per started kanji, thirsty while due, tricky after repeated misses', async () => {
    await study();
    const { plants } = await garden.getGarden(at(26));
    const byLiteral = Object.fromEntries(plants.map((p) => [p.literal, p]));
    expect(Object.keys(byLiteral).sort()).toEqual(['山', '日', '水'].sort());
    expect(byLiteral['水']).toMatchObject({ box: 1, thirsty: true, tricky: true, jlpt: 5 });
    expect(byLiteral['山']).toMatchObject({ box: 5, thirsty: false, tricky: false });
    expect(stageForBox(byLiteral['山'].box)).toBe('tree');
    expect(byLiteral['日'].tricky).toBe(false);
    expect(bedsFrom(plants).map((b) => b.key)).toEqual([5]);
  });

  it('counts study days from the review log, practice included', async () => {
    await study();
    let data = await garden.getGarden(at(26));
    expect(data.journey).toMatchObject({ studyDaysBefore: 4, studiedYesterday: false, studiedToday: false });
    expect(catState(data.journey)).toMatchObject({ kind: 'home', place: { station: TOKAIDO[4] } });

    await writing.recordWritingReview(id('日'), true, { now: at(25, 21).toISOString(), practice: true });
    data = await garden.getGarden(at(26));
    expect(data.journey).toMatchObject({ studyDaysBefore: 5, studiedYesterday: true, studiedToday: false });
    expect(catState(data.journey)).toMatchObject({ kind: 'back', place: { road: { id: 'tokaido' }, station: TOKAIDO[5] } });

    await writing.recordWritingReview(id('水'), true, { now: at(26, 8).toISOString() });
    data = await garden.getGarden(at(26));
    expect(data.journey.studiedToday).toBe(true);
    expect(data.journey.leftToday).toBeGreaterThanOrEqual(0);
    expect(catState(data.journey).kind).toBe(data.journey.leftToday > 0 ? 'ready' : 'away');
  });

  it('grows the same garden from a restored backup', async () => {
    await study();
    const before = await garden.getGarden(at(26));
    const snapshot = await backup.createUserDataSnapshot();
    mockDb = createNodeDatabase();
    await backup.importUserDataFromJson(JSON.stringify(snapshot));
    expect(await garden.getGarden(at(26))).toEqual(before);
  });

  it('features only kanji the dictionary has, on every postcard', async () => {
    const literals = TOKAIDO.map((s) => s.kanji);
    const rows = await mockDb.getAllAsync(
      `SELECT literal FROM kanji WHERE literal IN (${literals.map(() => '?').join(', ')})`,
      ...literals,
    );
    expect(new Set(rows.map((r) => r.literal))).toEqual(new Set(literals));
  });
});
