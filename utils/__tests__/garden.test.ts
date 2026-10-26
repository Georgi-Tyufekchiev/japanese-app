import type { LeitnerBox } from '@/types/kanji';

import {
  bedsFrom,
  defaultBed,
  darumaEyes,
  giftAt,
  giftLeg,
  GIFTS,
  giftsFor,
  groveKanji,
  grovePlants,
  isGraduated,
  nextGift,
  seasonFor,
  shelfSample,
  stageForBox,
  stageGroups,
  YARD_SCENES,
  type Plant,
} from '../garden';
import { roadById, TOTAL_LEGS } from '../roads';

let nextId = 1;
function plant(box: LeitnerBox, extra: Partial<Plant> = {}): Plant {
  const kanjiId = nextId++;
  return {
    kanjiId,
    literal: String.fromCodePoint(0x4e00 + kanjiId),
    jlpt: 5,
    box,
    thirsty: false,
    tricky: false,
    lastReview: null,
    ...extra,
  };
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
  it('is the active shelf: thirsty first, then the most recently watered, never-watered last', () => {
    const old = plant(2, { lastReview: '2026-10-01T10:00:00.000Z' });
    const recent = plant(1, { lastReview: '2026-10-25T10:00:00.000Z' });
    const never = plant(3);
    const dry = plant(4, { thirsty: true, lastReview: '2026-09-01T10:00:00.000Z' });
    expect(shelfSample([old, never, recent, dry], 9).map((p) => p.kanjiId)).toEqual([
      dry.kanjiId,
      recent.kanjiId,
      old.kanjiId,
      never.kanjiId,
    ]);
  });

  it('puts graduated kanji last, but a due mastered kanji comes back first to be watered', () => {
    const graduated = plant(5, { lastReview: '2026-10-25T10:00:00.000Z' });
    const dueMastered = plant(5, { thirsty: true });
    const sprout = plant(1);
    expect(shelfSample([graduated, dueMastered, sprout], 9).map((p) => p.kanjiId)).toEqual([
      dueMastered.kanjiId,
      sprout.kanjiId,
      graduated.kanjiId,
    ]);
    expect(shelfSample([graduated, dueMastered, sprout], 2).map((p) => p.kanjiId)).not.toContain(graduated.kanjiId);
    expect(isGraduated(graduated)).toBe(true);
    expect(isGraduated(dueMastered)).toBe(false);
  });

  it('is never bare: an all-mastered bed shows its most recently mastered kanji as bonsai', () => {
    const older = plant(5, { lastReview: '2026-09-01T10:00:00.000Z' });
    const newer = plant(5, { lastReview: '2026-10-20T10:00:00.000Z' });
    expect(shelfSample([older, newer], 9).map((p) => p.kanjiId)).toEqual([newer.kanjiId, older.kanjiId]);
  });

  it('returns at most `size` plants, however big the garden', () => {
    const many = Array.from({ length: 1000 }, () => plant(2, { thirsty: true }));
    expect(shelfSample(many, 13)).toHaveLength(13);
    expect(shelfSample([plant(1), plant(4)], 13)).toHaveLength(2);
  });
});

describe('stageGroups', () => {
  it('groups a bed: thirsty first, then sprout to flower; graduated kanji are left to the grove', () => {
    const groups = stageGroups([plant(1), plant(3, { thirsty: true }), plant(4), plant(1), plant(5)]);
    expect(groups.map((g) => [g.key, g.plants.length])).toEqual([
      ['thirsty', 1],
      ['sprout', 2],
      ['flower', 1],
    ]);
  });
});

describe('the grove', () => {
  it('grows from a few trees to a wood and a forest', () => {
    expect(groveKanji(0)).toBeNull();
    expect(groveKanji(1)).toBe('木');
    expect(groveKanji(20)).toBe('林');
    expect(groveKanji(100)).toBe('森');
  });

  it('holds every graduated kanji, N5 first', () => {
    const n3 = plant(5, { jlpt: 3 });
    const n5 = plant(5, { jlpt: 5 });
    expect(grovePlants([n3, plant(2), n5, plant(5, { thirsty: true })]).map((p) => p.kanjiId)).toEqual([n5.kanjiId, n3.kanjiId]);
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
  it('come with the journey, in order, and only ever accumulate', () => {
    expect(giftsFor(0)).toEqual([]);
    expect(giftsFor(2)).toEqual(['daruma']);
    expect(giftsFor(3)).toEqual(['daruma', 'pochi']);
    expect(giftsFor(9)).toEqual(['daruma', 'pochi', 'furin', 'chochin']);
    expect(giftsFor(TOTAL_LEGS)).toHaveLength(GIFTS.length);
    expect(nextGift(2)).toMatchObject({ gift: 'pochi', station: 3 });
    expect(nextGift(TOTAL_LEGS)).toBeNull();
    expect(giftAt('tokaido', 9)?.gift).toBe('chochin');
    expect(giftAt('tokaido', 4)).toBeNull();
    expect(darumaEyes(10)).toBe(1);
    expect(darumaEyes(54)).toBe(2);
  });

  it('come from real stations, one gift per station, in journey order, with a place and a story', () => {
    const legs = GIFTS.map(giftLeg);
    expect([...legs].sort((a, b) => a - b)).toEqual(legs);
    expect(new Set(legs).size).toBe(legs.length);
    expect(new Set(GIFTS.map((g) => g.gift)).size).toBe(GIFTS.length);
    for (const gift of GIFTS) {
      expect(roadById(gift.road).stations[gift.station]).toBeDefined();
      expect(gift.story).toMatch(/\.$/);
    }
  });

  it('has a seasonal yard scene for every season', () => {
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) expect(YARD_SCENES[season]).toBeDefined();
  });
});
