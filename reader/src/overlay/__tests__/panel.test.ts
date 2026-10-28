import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { Word } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';

import { newWordsOf, unknownWordIds } from '../panelState';

const word = (id: number, text: string) => ({ id, word: text }) as Word;
const piece = (id: number, text: string): Piece => ({
  kind: 'word',
  text,
  start: 0,
  match: { word: word(id, text), steps: [] },
  furigana: [],
  alternatives: [],
});
const particle: Piece = { kind: 'punctuation', text: '。', start: 0 };
const line = (...pieces: Piece[]) => ({ text: '', pieces, kanji: {} }) as SentenceBreakdown;

describe('the transcript panel (pc-reader.md 4.5)', () => {
  const knowledge = { 1: 'known', 2: 'learning' } as const;

  it('counts the words of a line not known yet, each once', () => {
    expect(unknownWordIds([piece(1, '私'), piece(2, '学生'), piece(3, '先生'), piece(3, '先生'), particle], knowledge)).toEqual([2, 3]);
    expect(unknownWordIds([piece(1, '私'), particle], knowledge)).toEqual([]);
  });

  it('lists the video’s new words, most frequent first, then by first appearance', () => {
    const lines = [line(piece(3, '先生'), piece(1, '私')), null, line(piece(4, '駅'), piece(3, '先生')), line(piece(2, '学生'))];
    expect(newWordsOf(lines, knowledge).map((w) => [w.word.word, w.count, w.firstLine])).toEqual([
      ['先生', 2, 0],
      ['駅', 1, 2],
      ['学生', 1, 3],
    ]);
  });
});
