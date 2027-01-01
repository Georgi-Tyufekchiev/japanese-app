import { describe, expect, it } from 'vitest';

import type { SavedLine } from '@/utils/savedLines';

import { filterGroups, neighbourAfterDelete, recentSources, sourcesByNewest } from '../selection';
import { groupLines } from '../sources';

const line = (ref: string, title: string, day: number, kind: SavedLine['sourceKind'] = 'youtube') =>
  ({ key: `${ref}-${day}`, sourceKind: kind, sourceRef: ref, sourceTitle: title, startMs: null, wordId: null, createdAt: `2026-01-0${day}` }) as SavedLine;

const index = groupLines([line('a', 'Alpha', 1), line('b', 'Beta', 3), line('c', 'Gamma', 2, 'song')]);

describe('neighbourAfterDelete', () => {
  it('takes the next line, else the previous, else nothing', () => {
    expect(neighbourAfterDelete(['a', 'b', 'c'], 'b')).toBe('c');
    expect(neighbourAfterDelete(['a', 'b', 'c'], 'c')).toBe('b');
    expect(neighbourAfterDelete(['a'], 'a')).toBeNull();
    expect(neighbourAfterDelete(['a'], 'gone')).toBeNull();
  });
});

describe('sources', () => {
  it('orders them by their newest line, and keeps the chosen one among the recent', () => {
    expect(sourcesByNewest(index).map((s) => s.title)).toEqual(['Beta', 'Gamma', 'Alpha']);
    expect(recentSources(index, 'all', 2).map((s) => s.title)).toEqual(['Beta', 'Gamma']);
    expect(recentSources(index, 'youtube:a', 2).map((s) => s.title)).toEqual(['Beta', 'Alpha']);
  });

  it('narrows by title or by kind', () => {
    const titles = (q: string) => filterGroups(index, q).flatMap((g) => g.sources.map((s) => s.title));
    expect(titles('alp')).toEqual(['Alpha']);
    expect(titles('songs')).toEqual(['Gamma']);
    expect(titles('zzz')).toEqual([]);
  });
});
