import { describe, expect, it } from 'vitest';

import type { Sense, Word } from '@/types/kanji';
import { GRAMMAR_BY_TEXT } from '@/utils/grammar';
import type { Piece } from '@/utils/sentence';

import { fittingSense, sensesInOrder } from '../senseFit';

const sense = (...glosses: string[]): Sense => ({ pos: ['n'], glosses, misc: [] });
const word = (id: number, text: string, senses: Sense[]): Piece => ({
  kind: 'word',
  text,
  start: 0,
  match: { word: { id, word: text, reading: text, senses } as unknown as Word, steps: [] },
  furigana: [],
  alternatives: [],
});
const grammar = (text: string): Piece => ({ kind: 'grammar', text, start: 0, grammar: GRAMMAR_BY_TEXT.get(text)!, furigana: [] });

const hanashi = word(100, '話', [sense('talk', 'speech', 'chat'), sense('story', 'tale')]);
const itsumo = word(200, 'いつも', [sense('always', 'usually')]);
const bakari = word(300, 'ばかり', [sense('approximately', 'about'), sense('only', 'nothing but', 'always')]);

describe('fittingSense', () => {
  it('gives the sense the English shows', () => {
    expect(fittingSense([hanashi, grammar('を')], 0, 'Tell me a story.')).toBe(1);
  });

  it('gives nothing without English or on a piece that is not a word', () => {
    expect(fittingSense([hanashi], 0, null)).toBeNull();
    expect(fittingSense([hanashi, grammar('を')], 1, 'Tell me a story.')).toBeNull();
  });

  it("takes the other words' English out first (いつもテレビばかり)", () => {
    expect(fittingSense([bakari], 0, 'He always watches TV.')).toBe(1);
    expect(fittingSense([itsumo, bakari], 1, 'He always watches TV.')).toBeNull();
  });

  it("keeps the word's own entry out of the others (another spelling of it)", () => {
    const again = word(101, '話', hanashi.kind === 'word' ? hanashi.match.word.senses : []);
    expect(fittingSense([hanashi, again], 0, 'Tell me a story.')).toBe(1);
  });
});

describe('sensesInOrder', () => {
  const senses = [sense('a1'), sense('b1'), sense('c1'), sense('d1')];

  it('keeps the dictionary order when nothing fits', () => {
    expect(sensesInOrder(senses, null, 3).map((s) => [s.sense.glosses[0], s.fits])).toEqual([
      ['a1', false],
      ['b1', false],
      ['c1', false],
    ]);
  });

  it('puts the fitting sense first, even one past the count', () => {
    expect(sensesInOrder(senses, 3, 3).map((s) => [s.sense.glosses[0], s.fits])).toEqual([
      ['d1', true],
      ['a1', false],
      ['b1', false],
    ]);
    expect(sensesInOrder(senses, 0, 2).map((s) => s.fits)).toEqual([true, false]);
  });
});
