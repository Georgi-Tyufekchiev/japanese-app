import { describe, expect, it } from 'vitest';

import type { Plant } from '@/utils/garden';

import { bedChoices, boardColumns, columnOf, plantsInBed, stepBed } from '../listBoard';

const plant = (kanjiId: number, jlpt: number | null, box: 1 | 2 | 3 | 4 | 5, thirsty = false): Plant => ({
  kanjiId,
  literal: String.fromCodePoint(kanjiId),
  jlpt,
  box,
  thirsty,
  tricky: false,
  lastReview: null,
});

const plants = [
  plant(0x5b66, 5, 4),
  plant(0x751f, 5, 1, true),
  plant(0x6708, 4, 5),
  plant(0x706b, 4, 5, true),
  plant(0x6c34, null, 2),
];

describe('boardColumns', () => {
  it('keeps all six columns, thirsty first and the tree last', () => {
    const columns = boardColumns([]);
    expect(columns.map((c) => c.key)).toEqual(['thirsty', 'sprout', 'young', 'bud', 'flower', 'tree']);
    expect(columns.every((c) => c.plants.length === 0)).toBe(true);
  });

  it('puts thirsty plants in Thirsty whatever their stage, and mastered not-due kanji in the tree', () => {
    const columns = Object.fromEntries(boardColumns(plants).map((c) => [c.key, c.plants.map((p) => p.literal)]));
    expect(columns.thirsty).toEqual(['火', '生']);
    expect(columns.young).toEqual(['水']);
    expect(columns.bud).toEqual([]);
    expect(columns.flower).toEqual(['学']);
    expect(columns.tree).toEqual(['月']);
  });

  it('counts every plant once', () => {
    const total = boardColumns(plants).reduce((sum, c) => sum + c.plants.length, 0);
    expect(total).toBe(plants.length);
  });
});

describe('beds', () => {
  it('lists All, then the beds that have plants, 他 last', () => {
    expect(bedChoices(plants)).toEqual(['all', 5, 4, 'other']);
  });

  it('filters by bed', () => {
    expect(plantsInBed(plants, 4).map((p) => p.literal)).toEqual(['月', '火']);
    expect(plantsInBed(plants, 'all')).toHaveLength(5);
    expect(plantsInBed(plants, 1)).toEqual([]);
  });

  it('steps along the chips and stops at the ends', () => {
    const choices = bedChoices(plants);
    expect(stepBed(choices, 'all', 1)).toBe(5);
    expect(stepBed(choices, 'other', 1)).toBe('other');
    expect(stepBed(choices, 'all', -1)).toBe('all');
  });
});

describe('columnOf', () => {
  it('matches the column the board puts the plant in', () => {
    for (const column of boardColumns(plants)) {
      if (column.key === 'tree') continue;
      for (const p of column.plants) expect(columnOf(p)).toBe(column.key);
    }
  });
});
