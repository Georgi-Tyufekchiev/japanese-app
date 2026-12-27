/** @jest-environment node */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('expo-sharing', () => ({}));

(hasDictionary ? describe : describe.skip)('local wording provenance', () => {
  const { getExplanation, saveExplanations, allPaidAnswers } = require('../explanations');
  const { explainKey } = require('../../../utils/explain');
  const { sha256 } = require('../../../utils/sha256');
  const { savedOccurrences, savedLineEnglish } = require('../savedLineEnglish');
  const { addSong } = require('../songs');
  const { setSongTranslation } = require('../songTranslations');
  beforeEach(() => { mockDb = createNodeDatabase(); });
  afterEach(() => mockDb._sqlite.close());

  it('only carries the English fingerprint on the device that asked', async () => {
    const text = '雨だ。';
    const lesson = { key: explainKey(text, 'Clouds'), text, model: 'test', body: ['Plain form.'], compare: [],
      remember: '', unsure: false, createdAt: new Date().toISOString(), wordingHash: sha256('Rain.') };
    await saveExplanations([lesson]);
    expect(await getExplanation(text, 'Clouds')).toEqual(lesson);
    expect((await allPaidAnswers()).explanations[0]).not.toHaveProperty('wordingHash');
    const { wordingHash, ...legacy } = lesson;
    await saveExplanations([legacy]);
    expect(await getExplanation(text, 'Clouds')).not.toHaveProperty('wordingHash');
  });

  it('offers both choruses without assuming which untimed line should be edited', async () => {
    const songId = await addSong({ lrclibId: 456, artist: 'Example', title: 'Clouds', durationSec: 90, synced: true,
      lrc: '[00:01.00]雨が降る。\n[00:20.00]雨が降る。' });
    await setSongTranslation({ songId, source: 'paste', lines: { 0: 'Original A', 1: 'Original B' }, matched: 2, total: 2 });
    const saved = { key: 'saved', sourceKind: 'song', sourceRef: 'lrclib:456', text: '雨が降る。', translation: '', startMs: null };
    expect((await savedLineEnglish([saved])).get('saved')?.occurrence).toBeUndefined();
    expect((await savedOccurrences(saved)).map(row => row.i)).toEqual([0, 1]);
    expect(await savedOccurrences({ ...saved, translation: 'Independent' })).toEqual([]);
  });
});
