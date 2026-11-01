import { describe, expect, it } from 'vitest';

import { lyricIndexAt, lyricsToCues, shiftLyrics, sungLength, wordProgress } from '../timing';
import type { LyricLine } from '../types';

const lines: LyricLine[] = [
  {
    startMs: 1000,
    endMs: 3000,
    text: '夜に駆ける',
    words: [
      { startMs: 1000, endMs: 1500, text: '夜' },
      { startMs: 1500, endMs: 2000, text: 'に' },
      { startMs: 2000, endMs: 3000, text: '駆ける' },
    ],
  },
  { startMs: 8000, endMs: 9000, text: 'もう一度' },
];

describe('lyricIndexAt', () => {
  it('is the latest line started, and stays through the gap after it', () => {
    expect(lyricIndexAt(lines, 0)).toBe(-1);
    expect(lyricIndexAt(lines, 999)).toBe(-1);
    expect(lyricIndexAt(lines, 1000)).toBe(0);
    expect(lyricIndexAt(lines, 5000)).toBe(0);
    expect(lyricIndexAt(lines, 8000)).toBe(1);
    expect(lyricIndexAt(lines, 99_000)).toBe(1);
    expect(lyricIndexAt([], 5)).toBe(-1);
  });
});

describe('sungLength', () => {
  it('counts the characters of words that have started', () => {
    expect(sungLength(lines[0], 500)).toBe(0);
    expect(sungLength(lines[0], 1000)).toBe(1);
    expect(sungLength(lines[0], 1600)).toBe(2);
    expect(sungLength(lines[0], 2500)).toBe(5);
  });

  it('is the whole line once it has started when there are no words', () => {
    expect(sungLength(lines[1], 7999)).toBe(0);
    expect(sungLength(lines[1], 8000)).toBe(4);
  });
});

describe('wordProgress', () => {
  it('runs from 0 to 1 through the word', () => {
    const word = { startMs: 1000, endMs: 2000 };
    expect([wordProgress(word, 500), wordProgress(word, 1250), wordProgress(word, 2500)]).toEqual([0, 0.25, 1]);
  });
});

describe('shiftLyrics and lyricsToCues', () => {
  it('moves lines and words, never before 0, without touching the original', () => {
    const later = shiftLyrics(lines, 500);
    expect(later[0].startMs).toBe(1500);
    expect(later[0].words![2].endMs).toBe(3500);
    expect(shiftLyrics(lines, -5000)[0].startMs).toBe(0);
    expect(lines[0].startMs).toBe(1000);
  });

  it('makes cues with the line text exactly', () => {
    expect(lyricsToCues(lines)).toEqual([
      { startMs: 1000, endMs: 3000, text: '夜に駆ける' },
      { startMs: 8000, endMs: 9000, text: 'もう一度' },
    ]);
  });
});
