/**
 * AI-written example lines (docs/tatoeba.md 8.6): the store's rule, and the committed file read by the phone's
 * breakdown (each line links its own word; skipped without dict.db).
 *
 * @jest-environment node
 */
const { AI_SENTENCE_ID_BASE, addAiSentences, readAiSentences } = require('../aiSentences');
const { FLAGS } = require('../sentenceScore');
const { createNodeDatabase, hasDictionary } = require('../../../services/db/__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../../../services/db/connection', () => ({ getDatabase: () => mockDb }));

describe('addAiSentences', () => {
  const words = new Map([
    [100, { id: 100, word: '縁側' }],
    [200, { id: 200, word: '学校' }],
    [300, { id: 300, word: 'ばら撒く' }],
  ]);
  const stored = {
    sentences: [{ id: 5, japanese: '学校に行く。', english: 'I go to school.', quality: 70, flags: 0 }],
    sentenceWords: [{ sentenceId: 5, wordId: 200, surface: '学校' }],
  };
  const entry = (wordId, japanese, surface) => ({ wordId, japanese, english: 'E.', ...(surface ? { surface } : {}), by: 'ai:x', written: '2026-11-20' });

  it('adds a line for a word with no sentence, flagged, at quality 0, linked to that word alone', () => {
    const { sentences, sentenceWords, stats } = addAiSentences(stored, [entry(100, '縁側で休む。')], words);
    expect(sentences).toHaveLength(2);
    expect(sentences[1]).toEqual({ id: AI_SENTENCE_ID_BASE + 100, japanese: '縁側で休む。', english: 'E.', quality: 0, flags: FLAGS.ai });
    expect(sentenceWords.filter((sw) => sw.sentenceId === AI_SENTENCE_ID_BASE + 100)).toEqual([
      { sentenceId: AI_SENTENCE_ID_BASE + 100, wordId: 100, surface: '縁側' },
    ]);
    expect(stats).toMatchObject({ added: 1, hasSentence: 0 });
  });

  it('skips a word that has a real sentence, an unknown word, a word not in its line and a second line', () => {
    const entries = [entry(200, '学校です。'), entry(999, '何か。'), entry(300, 'おもちゃをばらまいた。'), entry(300, 'おもちゃをばらまいた。', 'ばらまいた'), entry(300, 'ばらまいた。', 'ばらまいた')];
    const { sentences, stats } = addAiSentences(stored, entries, words);
    expect(sentences.map((s) => s.id)).toEqual([5, AI_SENTENCE_ID_BASE + 300]);
    expect(stats).toEqual({ entries: 5, added: 1, hasSentence: 1, unknownWord: 1, notInText: 1, duplicate: 1 });
  });

  it('keeps every id clear of Tatoeba ids and within 32 bits', () => {
    expect(AI_SENTENCE_ID_BASE).toBeGreaterThan(100_000_000);
    expect(AI_SENTENCE_ID_BASE + 299_999_999).toBeLessThan(2 ** 31);
  });
});

describe('the committed lines', () => {
  const entries = readAiSentences();

  it('are short, one per word, with English and who wrote them', () => {
    expect(entries.length).toBeGreaterThan(0);
    expect(new Set(entries.map((e) => e.wordId)).size).toBe(entries.length);
    for (const e of entries) {
      expect(Array.from(e.japanese).length).toBeLessThanOrEqual(30);
      expect(e.english.length).toBeGreaterThan(0);
      expect(e.by).toMatch(/^ai:/);
      expect(e.written).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.japanese.includes(e.surface ?? e.word)).toBe(true);
    }
  });

  (hasDictionary ? it : it.skip)("each goes through the phone's breakdown and links its own word", async () => {
    mockDb = createNodeDatabase();
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const words = await mockDb.getAllAsync(`SELECT id, word FROM words WHERE id IN (${entries.map((e) => e.wordId).join(',')})`);
    const spelling = new Map(words.map((w) => [w.id, w.word]));
    const results = await breakDownTexts(entries.map((e) => e.japanese));
    const failures = entries.flatMap((e, i) => {
      const piece = results[i].pieces.find((p) => p.kind === 'word' && p.match.word.id === e.wordId);
      const ok = spelling.get(e.wordId) === e.word && piece && piece.text.includes(e.surface ?? e.word);
      return ok ? [] : [`${e.wordId} ${e.japanese}`];
    });
    expect(failures).toEqual([]);
  }, 60000);
});
