import { describe, expect, it } from 'vitest';

import { MEMORY_MAX, offsetApplies, offsetToStartAt, patchMemory, readEntries, readSongMemory } from '../memory';
import { fileProblem, parseLyricsFile } from '../manual';

describe('song memory', () => {
  it('merges patches, forgets null fields, and keeps the latest songs', () => {
    let e = patchMemory([], 'a', { offsetMs: 500 });
    e = patchMemory(e, 'a', { fix: { artist: 'X', title: 'Y' } });
    expect(e).toEqual([['a', { offsetMs: 500, fix: { artist: 'X', title: 'Y' } }]]);
    e = patchMemory(e, 'a', { offsetMs: null, fix: null });
    expect(e).toEqual([]);
    let many = patchMemory([], 'first', { offsetMs: 1 }, 3);
    for (const k of ['b', 'c', 'd']) many = patchMemory(many, k, { offsetMs: 1 }, 3);
    expect(many.map(([k]) => k)).toEqual(['b', 'c', 'd']);
    expect(MEMORY_MAX).toBeGreaterThan(10);
  });

  it('moves a touched song to the end', () => {
    const e = patchMemory(patchMemory([], 'a', { offsetMs: 1 }), 'b', { offsetMs: 2 });
    expect(patchMemory(e, 'a', { offsetMs: 3 }).map(([k]) => k)).toEqual(['b', 'a']);
  });

  it('never trusts what storage returns', () => {
    expect(readSongMemory({ offsetMs: 1e9, fix: { artist: 1, title: 'x' }, lrc: '  ' })).toEqual({});
    expect(readSongMemory({ offsetMs: -300.4, fix: { artist: '', title: 'x' }, lrc: '[00:01.00]a' })).toEqual({
      offsetMs: -300,
      fix: { artist: '', title: 'x' },
      lrc: '[00:01.00]a',
    });
    expect(readEntries('nope')).toEqual([]);
    expect(readEntries([['k', { offsetMs: 5 }], 3, ['x'.repeat(200), {}]])).toEqual([['k', { offsetMs: 5 }]]);
  });

  it('computes the correction that starts a line now, and when timing applies', () => {
    expect(offsetToStartAt(12_500, 12_000)).toBe(500);
    expect(offsetToStartAt(11_000, 12_000)).toBe(-1000);
    expect(offsetToStartAt(1e9, 0)).toBe(60_000);
    expect(offsetApplies('apple')).toBe(false);
    expect(offsetApplies('lrclib')).toBe(true);
    expect(offsetApplies('file')).toBe(true);
  });
});

describe('a dropped file', () => {
  it('reads an .lrc with a byte-order mark, and plain lyrics as untimed', () => {
    expect(parseLyricsFile('﻿[00:01.00]さよなら\n[00:05.00]また').timing).toBe('Line');
    expect(parseLyricsFile('さよなら\nまた').timing).toBe('None');
  });
  it('says so when it is not lyrics', () => {
    let message = '';
    try {
      parseLyricsFile('   \n  ');
    } catch (e) {
      message = fileProblem(e);
    }
    expect(message).not.toBe('');
  });
});
