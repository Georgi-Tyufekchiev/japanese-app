import type { SongPiece } from '../reelsFeed';
import { newEndingCount, wordEnding } from '../songEndings';
import { lineStatus, statusParts } from '../reelsView';

// Invented lines.
const piece = (surface: string, extra: Partial<SongPiece> = {}): SongPiece => ({
  surface,
  reading: null,
  kind: 'word',
  wordId: 1,
  gloss: 'a gloss',
  furigana: [{ text: surface, reading: null }],
  ...extra,
});
const grammar = (surface: string, extra: Partial<SongPiece> = {}): SongPiece => piece(surface, { kind: 'grammar', wordId: null, grammarKind: 'particle', ...extra });

const laugh = piece('笑って', {
  predicate: true,
  form: 'て-form',
  base: [
    { text: '笑', reading: 'わら' },
    { text: 'う', reading: null },
  ],
  patterns: ['te-form'],
});
const like = [piece('好き', { predicate: true }), grammar('な'), grammar('んだ', { grammarKind: 'ending', gloss: 'explanation (plain)', patterns: ['n-desu'] })];

describe('wordEnding', () => {
  it('gives the dictionary form, the form and the ending as sung; new past the lesson', () => {
    const early = wordEnding([laugh], 0, 5);
    expect(early?.base?.form).toBe('て-form');
    expect(early?.parts).toEqual([{ text: 'って', meaning: 'links actions in order', isNew: true, patternId: 'te-form' }]);
    expect(wordEnding([laugh], 0, 14)?.newPatterns).toEqual([]);
  });

  it('takes the grammar after the word as its ending', () => {
    const found = wordEnding(like, 0, 10);
    expect(found?.base).toBeNull();
    expect(found?.parts.map((p) => p.text)).toEqual(['な', 'んだ']);
    expect(found?.newPatterns).toEqual(['n-desu']);
  });

  it('a noun with a particle has no ending', () => {
    expect(wordEnding([piece('そら'), grammar('は')], 0, 10)).toBeNull();
  });
});

describe('the status of a line with new endings', () => {
  const line = { i: 0, tMs: 0, text: '好きなんだ', jp: true, repeat: 1, firstIndex: 0, pieces: like };

  it('is not only "All words known"', () => {
    expect(newEndingCount(like, 10)).toBe(1);
    expect(statusParts(lineStatus(line, new Map([[1, 'known']]), 10)).map((p) => p.text)).toEqual(['All words known', '1 new ending']);
  });

  it('is once the lesson has reached the grammar', () => {
    expect(statusParts(lineStatus(line, new Map([[1, 'known']]), 26)).map((p) => p.text)).toEqual(['All words known']);
  });
});
