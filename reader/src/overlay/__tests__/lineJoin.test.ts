import { describe, expect, it } from 'vitest';

import type { Word } from '@/types/kanji';
import { GRAMMAR_BY_TEXT } from '@/utils/grammar';
import type { Piece } from '@/utils/sentence';

import { canExtend, joinedEnglish, joinRange } from '../lineJoin';

const word = (text: string, steps: string[] = [], conjugation: string | null = null): Piece => ({
  kind: 'word',
  text,
  start: 0,
  match: { word: { id: 1, word: text, reading: text, conjugation } as unknown as Word, steps },
  furigana: [],
  alternatives: [],
});
const grammar = (text: string): Piece => ({ kind: 'grammar', text, start: 0, grammar: GRAMMAR_BY_TEXT.get(text)!, furigana: [] });

const open = { pieces: [word('夜'), grammar('を'), word('越えて', ['て-form'], 'v1')] };
const closed = { pieces: [word('行った', ['Past'], 'v5k-s')] };
const plain = { pieces: [word('君'), grammar('が'), word('いない', ['Negative'], 'v1')] };
const timed = (n: number) => Array.from({ length: n }, (_, i) => ({ startMs: i * 1000, endMs: i * 1000 + 900 }));

describe('joinRange', () => {
  it('is the shared sentenceRange without lines added by hand', () => {
    expect(joinRange([open, closed, closed], timed(3), 1)).toEqual({ start: 0, end: 2 });
    expect(joinRange([closed, closed], timed(2), 1)).toEqual({ start: 1, end: 2 });
  });

  it('adds lines by hand that no form tells (君がいない / 夜を越えて)', () => {
    expect(joinRange([plain, open, closed], timed(3), 0)).toEqual({ start: 0, end: 1 });
    expect(joinRange([plain, open, closed], timed(3), 0, { before: 0, after: 1 })).toEqual({ start: 0, end: 2 });
    expect(joinRange([closed, plain, closed], timed(3), 1, { before: 1, after: 0 })).toEqual({ start: 0, end: 2 });
  });

  it('never goes past three lines, the edges or a line not broken down yet', () => {
    expect(joinRange([closed, closed, closed, closed, closed], timed(5), 2, { before: 2, after: 2 })).toEqual({ start: 0, end: 3 });
    expect(joinRange([closed, closed], timed(2), 0, { before: 1, after: 0 })).toEqual({ start: 0, end: 1 });
    expect(joinRange([closed, null, closed], timed(3), 0, { before: 0, after: 1 })).toEqual({ start: 0, end: 1 });
  });
});

describe('canExtend', () => {
  it('says which side has room for one more line', () => {
    const lines = [closed, closed, closed, closed];
    expect(canExtend(lines, timed(4), { start: 1, end: 2 })).toEqual({ before: true, after: true });
    expect(canExtend(lines, timed(4), { start: 0, end: 1 })).toEqual({ before: false, after: true });
    expect(canExtend(lines, timed(4), { start: 0, end: 3 })).toEqual({ before: false, after: false });
    expect(canExtend([closed, null], timed(2), { start: 0, end: 1 })).toEqual({ before: false, after: false });
  });
});

describe('joinedEnglish', () => {
  it("joins each line's English, a repeat once", () => {
    expect(joinedEnglish(['Crossing the night', 'without you'], { start: 0, end: 2 })).toBe('Crossing the night without you');
    expect(joinedEnglish(['I went there.', 'I went there.', 'Then home.'], { start: 0, end: 3 })).toBe('I went there. Then home.');
  });

  it('is null when a line has none, so half an English is never the sentence’s', () => {
    expect(joinedEnglish(['Crossing the night', null], { start: 0, end: 2 })).toBeNull();
    expect(joinedEnglish([], { start: 0, end: 2 })).toBeNull();
  });
});
