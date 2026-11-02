import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { Word } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';

import { FOLLOW_AFTER, FOLLOW_BEFORE, followWindow, newWordsOf, unknownWordIds } from '../panelState';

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

describe('followWindow (a long transcript shows the lines around now)', () => {
  const none = { before: 0, after: 0 };

  it('shows a few lines before the one spoken and more after it', () => {
    expect(followWindow(300, 100, none, null)).toEqual({ start: 100 - FOLLOW_BEFORE, end: 101 + FOLLOW_AFTER });
  });

  it('stays inside the track at its start and end', () => {
    expect(followWindow(300, 0, none, null)).toEqual({ start: 0, end: 1 + FOLLOW_AFTER });
    expect(followWindow(300, 299, none, null)).toEqual({ start: 299 - FOLLOW_BEFORE, end: 300 });
    expect(followWindow(300, -1, none, null).start).toBe(0);
  });

  it('opens up as far as the learner asks, and always keeps the open card', () => {
    expect(followWindow(300, 100, { before: 15, after: 30 }, null)).toEqual({ start: 100 - FOLLOW_BEFORE - 15, end: 101 + FOLLOW_AFTER + 30 });
    expect(followWindow(300, 100, none, 250)).toEqual({ start: 100 - FOLLOW_BEFORE, end: 251 });
    expect(followWindow(300, 100, none, 20).start).toBe(20);
  });
});
