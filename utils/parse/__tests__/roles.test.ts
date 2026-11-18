import type { Morpheme } from '../lattice';
import { annotatePieces } from '../roles';

const morpheme = (surface: string, start: number, pos: string[]): Morpheme => ({
  surface,
  start,
  pos,
  lemma: surface,
  reading: '',
  cType: '',
  cForm: '',
  unknown: false,
});

const word = (text: string, start: number): { kind: string; text: string; start: number; cut?: true } => ({ kind: 'word', text, start });

describe('annotatePieces: cut words (docs/breakdown.md 7.6)', () => {
  // 食べた = 食べ + た: a piece for either, or both, sits on morpheme edges.
  const morphemes = [morpheme('食べ', 0, ['動詞']), morpheme('た', 2, ['助動詞']), morpheme('夜空', 3, ['名詞'])];

  it('leaves a word on morpheme edges uncut', () => {
    const [eat, past, night] = annotatePieces([word('食べ', 0), word('た', 2), word('夜空', 3)], morphemes);
    expect([eat.cut, past.cut, night.cut]).toEqual([undefined, undefined, undefined]);
    expect(annotatePieces([word('食べた', 0)], morphemes)[0].cut).toBeUndefined();
  });

  it('marks a word that ends inside a morpheme, or starts inside one', () => {
    expect(annotatePieces([word('夜', 3)], morphemes)[0].cut).toBe(true);
    expect(annotatePieces([word('空', 4)], morphemes)[0].cut).toBe(true);
    expect(annotatePieces([word('べた夜', 1)], morphemes)[0].cut).toBe(true);
  });

  it('marks only word pieces', () => {
    expect(annotatePieces([{ ...word('夜', 3), kind: 'unknown' }], morphemes)[0].cut).toBeUndefined();
  });
});
