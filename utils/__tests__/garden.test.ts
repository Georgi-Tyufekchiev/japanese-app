import type { LeitnerBox } from '@/types/kanji';

import {
  bedsFrom,
  defaultBed,
  giftAt,
  GIFTS,
  giftsFor,
  nextGift,
  seasonFor,
  shelfSample,
  stageForBox,
  type Plant,
} from '../garden';
import { LAST_STATION, TOKAIDO } from '../tokaido';

let nextId = 1;
function plant(box: LeitnerBox, extra: Partial<Plant> = {}): Plant {
  const kanjiId = nextId++;
  return { kanjiId, literal: String.fromCodePoint(0x4e00 + kanjiId), jlpt: 5, box, thirsty: false, tricky: false, ...extra };
}

describe('stageForBox', () => {
  it('grows from sprout (Learning) to bonsai (Mastered)', () => {
    expect([1, 2, 3, 4, 5].map((b) => stageForBox(b as LeitnerBox))).toEqual(['sprout', 'young', 'bud', 'flower', 'tree']);
  });
});

describe('bedsFrom', () => {
  it('makes a bed per JLPT level with plants, N5 first and 他 last, with stage and thirst counts', () => {
    const beds = bedsFrom([
      plant(1, { jlpt: null }),
      plant(5, { jlpt: 4 }),
      plant(1, { jlpt: 5, thirsty: true }),
      plant(3, { jlpt: 5 }),
      plant(3, { jlpt: 5, thirsty: true }),
    ]);
    expect(beds.map((b) => b.key)).toEqual([5, 4, 'other']);
    expect(beds[0].counts).toEqual({ sprout: 1, young: 0, bud: 2, flower: 0, tree: 0 });
    expect(beds[0].thirsty).toBe(2);
    expect(beds[1].counts.tree).toBe(1);
    expect(bedsFrom([])).toEqual([]);
  });
});

describe('defaultBed', () => {
  it('opens on the thirstiest bed, else the lowest level', () => {
    const calm = bedsFrom([plant(2, { jlpt: 5 }), plant(2, { jlpt: 3 })]);
    expect(defaultBed(calm)).toBe(5);
    const dry = bedsFrom([plant(2, { jlpt: 5, thirsty: true }), plant(2, { jlpt: 3, thirsty: true }), plant(1, { jlpt: 3, thirsty: true })]);
    expect(defaultBed(dry)).toBe(3);
    expect(defaultBed([])).toBeNull();
  });
});

describe('shelfSample', () => {
  it('shows thirsty plants first, then takes the stages in turn, most grown first', () => {
    const sprouts = [plant(1), plant(1), plant(1)];
    const trees = [plant(5), plant(5)];
    const bud = plant(3);
    const dry = plant(2, { thirsty: true });
    const sample = shelfSample([...sprouts, ...trees, bud, dry], 6);
    expect(sample.map((p) => p.kanjiId)).toEqual([
      dry.kanjiId,
      trees[0].kanjiId,
      bud.kanjiId,
      sprouts[0].kanjiId,
      trees[1].kanjiId,
      sprouts[1].kanjiId,
    ]);
  });

  it('returns at most `size` plants, all of them when there are fewer', () => {
    const many = Array.from({ length: 20 }, () => plant(2, { thirsty: true }));
    expect(shelfSample(many, 9)).toHaveLength(9);
    expect(shelfSample([plant(1), plant(4)], 9)).toHaveLength(2);
  });
});

describe('seasonFor', () => {
  it('follows the calendar months', () => {
    expect(seasonFor('2026-02-28')).toBe('winter');
    expect(seasonFor('2026-03-01')).toBe('spring');
    expect(seasonFor('2026-05-31')).toBe('spring');
    expect(seasonFor('2026-06-01')).toBe('summer');
    expect(seasonFor('2026-10-26')).toBe('autumn');
    expect(seasonFor('2026-12-01')).toBe('winter');
    expect(seasonFor('2027-01-15')).toBe('winter');
  });
});

describe('gifts', () => {
  it('come with the journey, in station order, and only ever accumulate', () => {
    expect(giftsFor(0)).toEqual([]);
    expect(giftsFor(2)).toEqual(['daruma']);
    expect(giftsFor(9)).toEqual(['daruma', 'furin', 'chochin']);
    expect(giftsFor(LAST_STATION)).toHaveLength(GIFTS.length);
    expect(nextGift(2)).toMatchObject({ gift: 'furin', station: 5 });
    expect(nextGift(LAST_STATION)).toBeNull();
    expect(giftAt(9)?.gift).toBe('chochin');
    expect(giftAt(4)).toBeNull();
  });

  it('come from real stations, one gift per station, with a place and a story', () => {
    const stations = GIFTS.map((g) => g.station);
    expect([...stations].sort((a, b) => a - b)).toEqual(stations);
    expect(new Set(stations).size).toBe(stations.length);
    expect(GIFTS.at(-1)?.station).toBe(LAST_STATION);
    for (const gift of GIFTS) {
      expect(TOKAIDO[gift.station]).toBeDefined();
      expect(gift.story).toMatch(/\.$/);
    }
  });
});
