/** @jest-environment node */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('expo-sharing', () => ({}));

(hasDictionary ? describe : describe.skip)('translation choices from playback to sync', () => {
  const songs = require('../songs');
  const source = require('../songTranslations');
  const { getSongReviewEntries, changeTranslation } = require('../../songReviews');
  const { storeTranslationReviews } = require('../../reviewCache');
  const { savedOccurrences, savedLineEnglish } = require('../savedLineEnglish');
  const { createUserDataSnapshot, importUserDataFromJson } = require('../backup');
  const { mergeAndApply } = require('../syncApply');
  const { parseBackupSnapshot } = require('../backupFormat');
  const { getTranslationDecisions } = require('../translationDecisions');
  const input = {
    lrclibId: 829, artist: 'Example', title: 'Rain', durationSec: 90, synced: true,
    lrc: '[00:01.00]雨が降る。\n[00:20.00]雨が降る。',
  };
  let id;
  beforeEach(async () => {
    mockDb = createNodeDatabase();
    id = await songs.addSong(input);
    await source.setSongTranslation({ songId: id, source: 'paste', lines: { 0: 'Original A', 1: 'Original B' }, matched: 2, total: 2 });
  });
  afterEach(() => mockDb._sqlite.close());

  it('offers both choruses without assuming which untimed line should be edited', async () => {
    const saved = { key: 'saved', sourceKind: 'song', sourceRef: `lrclib:${input.lrclibId}`, text: '雨が降る。', translation: '', startMs: null };
    expect((await savedLineEnglish([saved])).get('saved')).toMatchObject({ occurrence: undefined });
    expect((await savedOccurrences(saved)).map(row => row.i)).toEqual([0, 1]);
    expect(await savedOccurrences({ ...saved, translation: 'Independent' })).toEqual([]);
  });

  it('keeps edits on the selected occurrence, keeps the source and rejects stale writes', async () => {
    const [a, b] = await getSongReviewEntries(id);
    expect(a.key).not.toEqual(b.key);
    await changeTranslation([b], 'manual', 'It’s raining.');
    await expect(changeTranslation([b], 'manual', 'Old draft')).rejects.toThrow();
    const [first, second] = await getSongReviewEntries(id);
    expect(first.english).toBe('Original A');
    expect(second.english).toBe('It’s raining.');
    expect((await source.getSongTranslation(id)).lines[1]).toBe('Original B');
    const saved = { key: 'saved', sourceKind: 'song', sourceRef: 'lrclib:829', text: b.text, translation: '', startMs: 20000 };
    expect((await savedLineEnglish([saved])).get('saved')).toMatchObject({ english: 'It’s raining.', humanEnglish: 'Original B' });
    expect((await savedLineEnglish([{ ...saved, translation: 'My saved text' }])).size).toBe(0);
    await changeTranslation([second], 'undo');
    expect((await getSongReviewEntries(id))[1].english).toBe('Original B');
  });

  it('separates dismissal from wording, invalidates a changed source, preserves an accepted correction', async () => {
    const [a] = await getSongReviewEntries(id);
    await storeTranslationReviews([{ fingerprint: a.target.fingerprint, verdict: 'incorrect', suggestion: 'Rain falls.', reason: 'The subject is rain.', evidence: '雨', uncertain: false }]);
    const [reviewed] = await getSongReviewEntries(id);
    expect(reviewed.review.suggestion).toBe('Rain falls.');
    await changeTranslation([reviewed], 'dismiss');
    const [kept] = await getSongReviewEntries(id);
    expect(kept.decision.dismissed).toBe(kept.target.basis);
    expect(kept.english).toBe('Original A');
    await changeTranslation([kept], 'accepted');
    await source.setSongTranslation({ songId: id, source: 'paste', lines: { 0: 'New source' }, matched: 1, total: 2 });
    const [changed] = await getSongReviewEntries(id);
    expect(changed.english).toBe('Rain falls.');
    expect(changed.review).toBeNull();
    await changeTranslation([changed], 'reset');
    expect((await getSongReviewEntries(id))[0].english).toBe('New source');
  });

  it('counts protected, cached and opted-out occurrences before pricing unique requests', async () => {
    const { reviewPreview } = require('../../songReviews');
    const [a, b] = await getSongReviewEntries(id);
    const pc = { ...b, target: { ...b.target, source: 'pc' } };
    const rows = [a, a, pc, { ...a, review: {} }, { ...a, target: null },
      { ...a, decision: { dismissed: a.target.basis } }, { ...b, decision: { conflict: true } }];
    expect(reviewPreview(rows, false)).toMatchObject({ targets: [a.target], protectedCount: 2, cached: 1, missing: 1, skipped: 1 });
    expect(reviewPreview(rows, true).targets).toEqual([a.target, pc.target]);
  });

  it('resolves both offline heads and stays resolved when the other edit arrives again', async () => {
    const [a] = await getSongReviewEntries(id);
    await changeTranslation([a], 'manual', 'My wording');
    const remote = await createUserDataSnapshot();
    const competing = remote.translationDecisions[0];
    competing.revision = 'root>offline';
    competing.text = 'Another wording';
    await mergeAndApply(remote, { store: 'diff', fallback: false });
    const [conflicted] = await getSongReviewEntries(id);
    expect(conflicted.decision.conflict).toBeTruthy();
    await changeTranslation([conflicted], 'manual', 'Resolved');
    await mergeAndApply(remote, { store: 'diff', fallback: false });
    const [resolved] = await getSongReviewEntries(id);
    expect(resolved.decision.text).toBe('Resolved');
    expect(resolved.decision.conflict).toBeFalsy();
  });

  it.each(['diff', 'replace'])('survives %s sync and older restores without exporting private originals', async (store) => {
    const [a] = await getSongReviewEntries(id);
    await changeTranslation([a], 'manual', 'Rain falls.');
    const data = await createUserDataSnapshot();
    const json = JSON.stringify(data);
    expect(json).not.toContain('Original A');
    expect(json).toContain('Rain falls.');
    const originalDb = mockDb;
    mockDb = createNodeDatabase();
    try {
      await mergeAndApply(parseBackupSnapshot(json), { store, fallback: false });
      const read = async () => (await getTranslationDecisions([a.key])).get(a.key);
      expect((await read()).text).toBe('Rain falls.');
      const legacy = { ...data, version: 18 };
      delete legacy.translationDecisions;
      await importUserDataFromJson(JSON.stringify(legacy));
      expect((await read()).text).toBe('Rain falls.');
    } finally {
      mockDb._sqlite.close();
      mockDb = originalDb;
    }
  });
});
