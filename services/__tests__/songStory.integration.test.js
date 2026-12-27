/**
 * Translation and explanation tell one story: kept answers survive a regrouping, a rejected or doubted English never goes
 * to the explainer, a review with no verdict is paid for once. A stood-in network and keychain, the real database.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../db/__testSupport__/nodeDatabase');

let mockDb;
const mockSent = [];
let mockReply;
jest.mock('../db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('expo-sharing', () => ({}));
jest.mock('react-native', () => ({ AppState: { currentState: 'active', addEventListener: () => {} } }));
jest.mock('@/services/explain/keys', () => ({ hasKey: async () => true, canStoreKeys: async () => true }));
jest.mock('@/services/explain/send', () => ({
  reachable: async () => true,
  checkKey: async () => 'ok',
  send: async (_id, _provider, call) => {
    const user = JSON.parse(JSON.parse(call.body).input[1].content);
    mockSent.push(user);
    const text = JSON.stringify(mockReply(user));
    return { status: 200, sent: true, problem: null, json: { status: 'completed', usage: { input_tokens: 10, output_tokens: 10 }, output: [{ type: 'message', content: [{ type: 'output_text', text }] }] } };
  },
}));

(hasDictionary ? describe : describe.skip)('translation and explanation of a song', () => {
  const songs = require('../db/songs');
  const source = require('../db/songTranslations');
  const ai = require('../explain');
  const { findKept } = require('../keptAnswers');
  const { getSongReviewEntries, changeTranslation, teacherContext } = require('../songReviews');
  const reviews = require('../translationReview');
  const { storeTranslationReviews } = require('../reviewCache');
  const { savedLineEnglish, savedOccurrences } = require('../db/savedLineEnglish');
  const { addPaidAnswers, getExplanation } = require('../db/explanations');
  const { explainKey, readTranslationReviews } = require('../../utils/explain');
  const title = 'Example · Rain';
  let id;

  const lesson = (user) => ({ lines: user.lines.map((l) => ({ id: l.id, body: ['New.'], compare: [], remember: '', unsure: false, usage: '', natural: { japanese: '', says: '' }, example: { japanese: '', says: '' }, bridge: '', review: null })) });
  const paid = (text) => ({ key: explainKey(text, title), text, body: ['Kept lesson.'], compare: [], remember: '', unsure: false, model: 'm', createdAt: '2025-12-24T00:00:00.000Z' });
  const paste = (a, b) => source.setSongTranslation({ songId: id, source: 'paste', lines: { 0: a, 1: b }, matched: 2, total: 2 });
  const together = 'Rain falls and wind blows.';

  beforeEach(async () => {
    mockDb = createNodeDatabase();
    mockSent.length = 0;
    mockReply = lesson;
    id = await songs.addSong({ lrclibId: 829, artist: 'Example', title: 'Rain', durationSec: 90, synced: true, lrc: '[00:01.00]雨が降る\n[00:04.00]風が吹く' });
  });
  afterEach(() => mockDb._sqlite.close());

  it('finds answers for the single lines after a translation joins them, each under its own lyric, at no cost', async () => {
    await addPaidAnswers({ explanations: [paid('雨が降る'), paid('風が吹く')] });
    await paste(together, together);
    const [phrase] = await getSongReviewEntries(id);
    expect(phrase.text).toBe('雨が降る 風が吹く');
    const kept = await findKept(phrase.text, title);
    expect(kept.others.map((e) => e.text)).toEqual(['雨が降る', '風が吹く']);
    expect(kept.covered).toBe(true);
    expect((await ai.prepareEstimate([id])).lines).toBe(0);
    expect(await ai.explainLine({ text: phrase.text, english: together }, title)).toBeNull();
    expect(mockSent).toHaveLength(0);
  });

  it('finds the joined answer for a single line once the translation is gone', async () => {
    await addPaidAnswers({ explanations: [paid('雨が降る 風が吹く')] });
    const kept = await findKept('風が吹く', title);
    expect(kept.others.map((e) => e.text)).toEqual(['雨が降る 風が吹く']);
    expect((await ai.prepareEstimate([id])).lines).toBe(0);
  });

  it('asks for the phrase when only one of its lines has an answer', async () => {
    await addPaidAnswers({ explanations: [paid('雨が降る')] });
    await paste(together, together);
    expect((await findKept('雨が降る 風が吹く', title)).covered).toBe(false);
    expect((await ai.prepareEstimate([id])).lines).toBe(1);
  });

  it('offers a wording made for one line when the phrase grows, without applying it', async () => {
    await paste('Rain falls.', 'Wind blows.');
    const [a] = await getSongReviewEntries(id);
    await changeTranslation([a], 'manual', 'My own wording');
    await paste(together, together);
    const [phrase] = await getSongReviewEntries(id);
    expect(phrase.english).toBe(together);
    expect(phrase.earlier).toEqual([{ i: 0, text: '雨が降る', wording: 'My own wording' }]);
  });

  it('keeps a saved line’s wording when the lines are grouped anew', async () => {
    await paste('Rain falls.', 'Wind blows.');
    const [a] = await getSongReviewEntries(id);
    await changeTranslation([a], 'manual', 'My own wording');
    await paste(together, together);
    const saved = { key: 'k', sourceKind: 'song', sourceRef: 'lrclib:829', text: '雨が降る', translation: '', startMs: 1000 };
    expect((await savedLineEnglish([saved])).get('k')).toMatchObject({ english: 'My own wording' });
  });

  const reviewed = async (verdict, suggestion = 'Rain falls.') => {
    await paste('Original A', 'Original B');
    const [a] = await getSongReviewEntries(id);
    await storeTranslationReviews([{ fingerprint: a.target.fingerprint, verdict, suggestion, reason: 'r', evidence: '雨', uncertain: false }]);
    return (await getSongReviewEntries(id))[0];
  };

  it.each(['incorrect', 'ambiguous'])('never teaches from English a review calls %s', async (verdict) => {
    const entry = await reviewed(verdict);
    await ai.explainLine({ text: entry.text, english: 'Original A', ...teacherContext(entry) }, title);
    expect(mockSent[0].lines[0]).not.toHaveProperty('english');
  });

  it('prepares songs without the doubted English', async () => {
    await reviewed('incorrect');
    await ai.prepareSongs([id], 1);
    for (let n = 0; n < 50 && !mockSent.length; n++) await new Promise((r) => setTimeout(r, 20));
    expect(mockSent[0].lines.map((l) => l.english)).toEqual([undefined, 'Original B']);
  });

  it('sends no replaced English after a correction is accepted, so the answer is not called earlier wording', async () => {
    const entry = await reviewed('incorrect');
    await changeTranslation([entry], 'accepted');
    const [now] = await getSongReviewEntries(id);
    await ai.explainLine({ text: now.text, english: 'Original A', ...teacherContext(now) }, title);
    expect(mockSent[0].lines[0]).not.toHaveProperty('english');
    expect((await getExplanation(now.text, title)).wordingHash).toBeUndefined();
  });

  const targets = (n) => Array.from({ length: n }, (_, i) => ({ key: `k${i}`, fingerprint: `f${i}`, basis: `b${i}`, title, text: `雨${i}`, english: 'e', source: 'human', before: [], after: [] }));
  const fine = (l) => ({ id: l.id, verdict: 'accurate', suggestion: null, reason: 'ok', evidence: '雨', uncertain: false });

  it('keeps a null verdict, finishes the other batches and never asks again', async () => {
    mockReply = (user) => ({ lines: user.lines.map((l) => ({ id: l.id, review: l.japanese === '雨0' ? null : fine(l) })) });
    const many = targets(17);
    const first = await reviews.estimateReviews(many);
    expect(await reviews.requestReviews(many, first.usd)).toEqual({ noAnswer: 1 });
    expect(mockSent).toHaveLength(3);
    expect((await reviews.estimateReviews(many)).requests).toBe(0);
  });

  it('finishes the other batches after an unreadable item, then says how many had no answer', async () => {
    mockReply = (user) => ({ lines: user.lines.map((l) => ({ id: l.id, review: l.japanese === '雨0' ? { id: l.id } : fine(l) })) });
    const many = targets(17);
    const first = await reviews.estimateReviews(many);
    await expect(reviews.requestReviews(many, first.usd)).rejects.toThrow('1 line had no answer');
    expect(mockSent).toHaveLength(3);
    const rest = await reviews.estimateReviews(many);
    expect(rest).toMatchObject({ requests: 1, retryUnknown: true });
  });

  it('accepts evidence quoted across a full-width space', () => {
    const target = { fingerprint: 'f', text: '雨が降る　風が吹く', english: 'x', before: [], after: [] };
    const reply = { lines: [{ id: 1, review: { id: 1, verdict: 'accurate', suggestion: null, reason: 'ok', evidence: '降る　風', uncertain: false } }] };
    expect(readTranslationReviews(JSON.stringify(reply), [{ text: target.text, english: 'x', review: target }]).size).toBe(1);
  });

  it('names lyrics only when the saved time does not say which one it is', async () => {
    const saved = (startMs) => ({ key: 'k', sourceKind: 'song', sourceRef: 'lrclib:829', text: '風が吹く', translation: '', startMs });
    expect(await savedOccurrences(saved(3400))).toEqual([]);
    expect(await savedOccurrences(saved(20000))).toHaveLength(1);
    await paste('Rain falls.', 'Wind blows.');
    expect((await savedLineEnglish([saved(3400)])).get('k').occurrence).toEqual({ songId: id, i: 1 });
    expect((await savedLineEnglish([saved(20000)])).get('k').occurrence).toBeUndefined();
  });

  it('keeps a paid review when only the lines around it are grouped anew, never for other English', async () => {
    const other = await songs.addSong({ lrclibId: 830, artist: 'Example', title: 'Snow', durationSec: 90, synced: true, lrc: '[00:01.00]雨が降る\n[00:04.00]風が吹く\n[00:07.00]雪が舞う' });
    const put = (...english) => source.setSongTranslation({ songId: other, source: 'paste', lines: { ...english }, matched: 3, total: 3 });
    await put('A', 'B', 'C');
    const [first, , third] = await getSongReviewEntries(other);
    await storeTranslationReviews([{ fingerprint: first.target.fingerprint, verdict: 'incorrect', suggestion: 'Rain falls.', reason: 'r', evidence: '雨', uncertain: false }]);
    await require('../reviewCache').storeNoVerdicts([third.target.fingerprint]);
    await put('A', 'Both.', 'Both.');
    const [now, joined] = await getSongReviewEntries(other);
    expect(joined.text).toBe('風が吹く 雪が舞う');
    expect(now.review?.verdict).toBe('incorrect');
    expect((await reviews.estimateReviews([now.target])).requests).toBe(0);
    // The third line now has other English and is part of another lyric: its old verdict is not shown for them.
    expect(joined.review).toBeNull();
    expect(joined.noAnswer).toBeUndefined();
    await put('Changed', 'Both.', 'Both.');
    expect((await getSongReviewEntries(other))[0].review).toBeNull();
  });
});
