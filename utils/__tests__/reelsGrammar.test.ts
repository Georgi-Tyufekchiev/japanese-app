import { cardGrammar, isTappable, lineGrammar, pieceGrammar } from '../reelsGrammar';
import type { SongPiece } from '../reelsFeed';

const piece = (surface: string, kind: SongPiece['kind'], patterns?: string[]): SongPiece => ({ surface, reading: null, kind, wordId: kind === 'word' ? 1 : null, gloss: null, furigana: [], patterns });

describe('the grammar of a song line', () => {
  const pieces = [piece('ひかり', 'word', ['noun-modification']), piece('が', 'grammar', ['ga-subject']), piece('ふっても', 'word', ['temo']), piece('うたいたい', 'word', ['tai']), piece('ても', 'grammar', ['temo'])];

  it('names each pattern once, without the ones every line has', () => {
    expect(lineGrammar(pieces, 13).map((p) => [p.id, p.title, p.isNew])).toEqual([
      ['temo', '〜ても', true],
      ['tai', '〜たい', false],
    ]);
  });

  it('puts the new ones first on the card, two at most', () => {
    const points = lineGrammar([piece('a', 'word', ['tai', 'te-form', 'temo'])], 14);
    expect(cardGrammar(points)[0].id).toBe('temo');
    expect(cardGrammar(points)).toHaveLength(2);
  });

  it('a particle opens its own pattern, a word none', () => {
    expect(pieceGrammar(pieces[1], null)?.id).toBe('ga-subject');
    expect(pieceGrammar(pieces[2], null)).toBeNull();
  });

  it('every sung Japanese piece can be tapped', () => {
    expect(isTappable(piece('ズンズン', 'unknown'))).toBe(true);
    expect(isTappable(piece('に', 'grammar'))).toBe(true);
    expect(isTappable(piece('、', 'punct'))).toBe(false);
    expect(isTappable(piece('Style', 'unknown'))).toBe(false);
  });
});
