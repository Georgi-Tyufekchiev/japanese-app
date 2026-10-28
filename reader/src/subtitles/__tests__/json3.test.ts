import { describe, expect, it } from 'vitest';

import { parseJson3 } from '../json3';
import { cueIndexAt, jumpTarget } from '../timing';
import { MAX_CUES, SubtitleError } from '../types';

// Hand-written in YouTube's json3 shape (no real subtitles in the repo: pc-reader.md 15).
const MANUAL = JSON.stringify({
  wireMagic: 'pb3',
  events: [
    { tStartMs: 0, dDurationMs: 1200, id: 1, wpWinPosId: 1, wsWinStyleId: 1 },
    { tStartMs: 1500, dDurationMs: 2000, wWinId: 1, segs: [{ utf8: 'おはようございます。' }] },
    { tStartMs: 4000, dDurationMs: 2500, wWinId: 1, segs: [{ utf8: '今日は\r\nいい天気ですね。' }] },
    { tStartMs: 7000, dDurationMs: 1000, wWinId: 1, segs: [{ utf8: '　' }] },
    { tStartMs: 9000, dDurationMs: 1000, wWinId: 1, segs: [{ utf8: '<b>そうですね</b>' }] },
  ],
});

// Auto-generated tracks: words as segments with offsets, lines that overlap, and append events.
const ASR = JSON.stringify({
  events: [
    { tStartMs: 0, dDurationMs: 5000, id: 1, wWinId: 1 },
    { tStartMs: 100, dDurationMs: 4000, wWinId: 1, segs: [{ utf8: 'えっと' }, { utf8: '今日', tOffsetMs: 400 }, { utf8: 'は', tOffsetMs: 600 }] },
    { tStartMs: 2000, dDurationMs: 2100, wWinId: 1, aAppend: 1, segs: [{ utf8: '\n' }] },
    { tStartMs: 2000, dDurationMs: 4000, wWinId: 1, segs: [{ utf8: '学校' }, { utf8: 'に', tOffsetMs: 300 }, { utf8: '行きます', tOffsetMs: 500 }] },
  ],
});

describe('parseJson3', () => {
  it('reads lines with their times, normalising line endings and skipping empty ones', () => {
    expect(parseJson3(MANUAL)).toEqual([
      { startMs: 1500, endMs: 3500, text: 'おはようございます。' },
      { startMs: 4000, endMs: 6500, text: '今日は\nいい天気ですね。' },
      { startMs: 9000, endMs: 10000, text: '<b>そうですね</b>' },
    ]);
  });

  it('joins the words of auto-generated lines and skips the append events', () => {
    expect(parseJson3(ASR).map((c) => c.text)).toEqual(['えっと今日は', '学校に行きます']);
  });

  it('accepts a byte order mark and composes to NFC', () => {
    const decomposed = JSON.stringify({ events: [{ tStartMs: 0, dDurationMs: 10, segs: [{ utf8: 'が' }] }] });
    expect(parseJson3('﻿' + decomposed)[0].text).toBe('が');
  });

  it('refuses what is not a track, and tracks past the limits', () => {
    expect(() => parseJson3('<html>')).toThrow(SubtitleError);
    expect(() => parseJson3('{"foo":1}')).toThrow(SubtitleError);
    const many = { events: Array.from({ length: MAX_CUES + 1 }, (_, i) => ({ tStartMs: i, dDurationMs: 1, segs: [{ utf8: 'あ' }] })) };
    expect(() => parseJson3(JSON.stringify(many))).toThrow('too many lines');
    expect(parseJson3(JSON.stringify({ events: [{ tStartMs: 0, dDurationMs: 1, segs: [{ utf8: 'あ'.repeat(800) }] }] }))[0].text).toHaveLength(500);
  });
});

describe('cueIndexAt', () => {
  const cues = parseJson3(MANUAL);
  it('finds the line on screen, or none between lines', () => {
    expect(cueIndexAt(cues, 0)).toBe(-1);
    expect(cueIndexAt(cues, 1500)).toBe(0);
    expect(cueIndexAt(cues, 3499)).toBe(0);
    expect(cueIndexAt(cues, 3700)).toBe(-1);
    expect(cueIndexAt(cues, 5000)).toBe(1);
    expect(cueIndexAt(cues, 9999)).toBe(2);
    expect(cueIndexAt(cues, 10000)).toBe(-1);
    expect(cueIndexAt([], 10)).toBe(-1);
  });

  it('shows the latest of overlapping auto-generated lines', () => {
    const asr = parseJson3(ASR);
    expect(cueIndexAt(asr, 1000)).toBe(0);
    expect(cueIndexAt(asr, 3000)).toBe(1);
  });
});

describe('jumpTarget', () => {
  const cues = parseJson3(MANUAL); // lines at 1500, 4000 and 9000
  it('goes to the previous, the same or the next line', () => {
    expect(jumpTarget(cues, 4500, -1)).toBe(1500);
    expect(jumpTarget(cues, 4500, 0)).toBe(4000);
    expect(jumpTarget(cues, 4500, 1)).toBe(9000);
  });

  it('counts a gap as after the last line shown', () => {
    expect(jumpTarget(cues, 7000, 0)).toBe(4000);
    expect(jumpTarget(cues, 7000, 1)).toBe(9000);
  });

  it('has nothing past either end, and starts at the first line from before it', () => {
    expect(jumpTarget(cues, 9500, 1)).toBeNull();
    expect(jumpTarget(cues, 2000, -1)).toBeNull();
    expect(jumpTarget(cues, 0, 1)).toBe(1500);
    expect(jumpTarget(cues, 0, 0)).toBeNull();
    expect(jumpTarget([], 0, 1)).toBeNull();
  });
});
