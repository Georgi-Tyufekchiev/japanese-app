// Mined and Breakdown's choices (docs/pc-next/README.md D3): pure helpers and static markup, no DOM.
import { describe, expect, it } from 'vitest';

import type { SavedLine } from '@/utils/savedLines';

import { filterSources, groupLines, LINES_PART, MANY_SOURCES, partsShown } from '../mined/sources';

const line = (n: number): SavedLine =>
  ({
    key: `youtube:v${n}:0`,
    text: `文${n}`,
    translation: '',
    translationBy: null,
    card: null,
    wordId: null,
    sourceKind: n % 2 ? 'youtube' : 'web',
    sourceRef: `v${n}`,
    sourceTitle: n === 3 ? 'A very long title of a lesson video that goes on and on' : `Source ${n}`,
    startMs: null,
    endMs: null,
    createdAt: `2026-10-01T00:00:${String(n).padStart(2, '0')}Z`,
  }) as SavedLine;

const index = groupLines(Array.from({ length: 34 }, (_, i) => line(i)));
const titles = (query: string, keep = 'all') => filterSources(index.groups, query, keep).flatMap((g) => g.sources.map((s) => s.title));

describe("Mined's sources", () => {
  it('are many enough here to be searched', () => {
    expect(index.sourceCount).toBeGreaterThan(MANY_SOURCES);
  });

  it('are found by any part of the title, under their group', () => {
    expect(titles('LESSON')).toEqual(['A very long title of a lesson video that goes on and on']);
    expect(titles('  ')).toHaveLength(34);
    expect(filterSources(index.groups, 'lesson', 'all').map((g) => g.kind)).toEqual(['youtube']);
  });

  it('keep the chosen one whatever is typed', () => {
    const chosen = index.groups[0].sources[0];
    expect(titles('no such title', chosen.id)).toEqual([chosen.title]);
    expect(titles('no such title')).toEqual([]);
  });
});

describe('a long list', () => {
  it('draws the parts asked for, and always enough to hold the chosen line', () => {
    expect(partsShown(1, -1)).toBe(1);
    expect(partsShown(1, 0)).toBe(1);
    expect(partsShown(1, LINES_PART - 1)).toBe(1);
    expect(partsShown(1, LINES_PART)).toBe(2);
    expect(partsShown(1, 9999)).toBe(50);
    expect(partsShown(3, 0)).toBe(3);
  });
});
