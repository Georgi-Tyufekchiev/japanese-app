import { describe, expect, it } from 'vitest';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { Word } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';

import { applyReadingHints } from '../hints';

const word = (id: number, text: string, reading: string) => ({ id, word: text, reading }) as unknown as Word;
const wordPiece = (start: number, text: string, reading: string, alternatives: [string, string][] = []): Piece => ({
  kind: 'word',
  text,
  start,
  match: { word: word(start + 1, text, reading), steps: [] },
  furigana: [{ text, reading }],
  alternatives: alternatives.map(([t, r], i) => ({ word: word(100 + i, t, r), steps: [] })),
});
const line = (text: string, pieces: Piece[]): SentenceBreakdown => ({ text, pieces, kanji: {} });

describe('reading hints from the subtitle file', () => {
  it('a reading over one word: its furigana, or the alternative read that way', () => {
    const l = line('今日は', [wordPiece(0, '今日', 'きょう', [['今日', 'こんにち']]), { kind: 'grammar', text: 'は', start: 2 } as Piece]);
    const kept = applyReadingHints(l, [{ start: 0, end: 2, reading: 'きょう' }]).pieces[0];
    expect(kept.kind === 'word' && kept.match.word.reading).toBe('きょう');
    const switched = applyReadingHints(l, [{ start: 0, end: 2, reading: 'コンニチ' }]).pieces[0];
    expect(switched.kind === 'word' && switched.match.word.reading).toBe('こんにち');
    expect(switched.kind === 'word' && switched.alternatives[0].word.reading).toBe('きょう');
    expect(switched.kind === 'word' && switched.furigana).toEqual([{ text: '今日', reading: 'コンニチ' }]);
  });

  it('a reading over a split name makes one piece outside the dictionary', () => {
    const l = line('山田太郎さん', [wordPiece(0, '山田', 'やまだ'), wordPiece(2, '太郎', 'たろう'), wordPiece(4, 'さん', 'さん')]);
    const { pieces } = applyReadingHints(l, [{ start: 0, end: 4, reading: 'やまだたろう' }]);
    expect(pieces.map((p) => [p.kind, p.text])).toEqual([
      ['unknown', '山田太郎'],
      ['word', 'さん'],
    ]);
    expect(pieces[0].kind !== 'punctuation' && pieces[0].furigana).toEqual([{ text: '山田太郎', reading: 'やまだたろう' }]);
  });

  it('leaves out a reading that cuts through a piece, and lines without readings', () => {
    const l = line('食べ物', [wordPiece(0, '食べ物', 'たべもの')]);
    expect(applyReadingHints(l, [{ start: 0, end: 1, reading: 'た' }])).toBe(l);
    expect(applyReadingHints(l, undefined)).toBe(l);
  });
});
