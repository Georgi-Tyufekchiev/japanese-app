import { describe, expect, it } from 'vitest';

import vectors from '../../../../../scripts/japanese-quality/offline-vectors.json';
import { contextKey, sha256Json, songKey, sourceOf } from '../keys';

describe('song keys', () => {
  it('matches the offline prototype on the shared vectors', async () => {
    expect(vectors.songs.length).toBeGreaterThanOrEqual(3);
    for (const s of vectors.songs) {
      expect(await songKey(s.source, s.lines), s.name).toBe(s.song);
      expect(await Promise.all(s.lines.map((_, i) => contextKey(s.lines, i))), s.name).toEqual(s.contexts);
    }
  });

  it('is lower-case hex, the same for composed and decomposed kana', async () => {
    expect(await sha256Json([])).toMatch(/^[a-f0-9]{64}$/);
    expect(await songKey('s', ['か\u3099'])).toBe(await songKey('s', ['が']));
  });

  it('names a source only for an LRCLIB record with an id', () => {
    expect(sourceOf({ source: 'lrclib', lrclibId: 42 })).toBe('lrclib:42');
    expect(sourceOf({ source: 'lrclib' })).toBeNull();
    expect(sourceOf({ source: 'lrclib', lrclibId: 0 })).toBeNull();
    expect(sourceOf({ source: 'lrclib', lrclibId: 1.5 })).toBeNull();
    expect(sourceOf({ source: 'file', lrclibId: 42 })).toBeNull();
    expect(sourceOf({ source: 'apple', lrclibId: 42 })).toBeNull();
  });
});
