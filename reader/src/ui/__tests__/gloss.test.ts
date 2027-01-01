import { describe, expect, it } from 'vitest';

import type { Piece } from '@/utils/sentence';

import { gloss } from '../gloss';

const word = (dictionary: string, first: string, conjugation: string | null, steps: string[] = []) =>
  ({ kind: 'word', match: { steps, word: { word: dictionary, conjugation, senses: [{ glosses: [first] }] } } }) as unknown as Extract<Piece, { kind: 'word' }>;
const particle = (text: string, meaning: string, role?: string) => ({ kind: 'grammar', text, role, grammar: { text, meaning } }) as unknown as Extract<Piece, { kind: 'grammar' }>;

describe('gloss', () => {
  it('says a する noun as its verb, or keeps the noun', () => {
    expect(gloss(word('退院', 'leaving hospital', 'vs', ['Polite past']))).toBe('left hospital');
    expect(gloss(word('散策', 'stroll', 'vs', ['Past']))).toBe('stroll');
  });

  it('says 好き and 欲しい as verbs, never -ing', () => {
    expect(gloss(word('好き', 'like', 'adj-na', ['Polite']))).toBe('like');
    expect(gloss(word('欲しい', 'want', 'adj-i', ['Past']))).toBe('wanted');
    expect(gloss(word('下手', 'bad at', 'adj-na', ['な: before a noun']))).toBe('bad at');
  });

  it('says a particle by its role, where one is known', () => {
    expect(gloss(particle('が', 'subject / but', 'conj'))).toBe('but');
    expect(gloss(particle('が', 'subject / but', 'case'))).toBe('subject');
    expect(gloss(particle('が', 'subject / but'))).toBe('subject / but');
  });
});
