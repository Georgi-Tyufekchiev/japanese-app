import { darumaEyes, giftAt, giftLeg, GIFTS, giftsFor, nextGift } from '../gifts';
import { roadById, TOTAL_LEGS } from '../roads';

describe('gifts', () => {
  it('come with the journey, in order, and only ever accumulate', () => {
    expect(giftsFor(0)).toEqual([]);
    expect(giftsFor(2)).toEqual(['daruma']);
    expect(giftsFor(3)).toEqual(['daruma', 'yuki']);
    expect(giftsFor(9)).toEqual(['daruma', 'yuki', 'furin', 'chochin']);
    expect(giftsFor(TOTAL_LEGS)).toHaveLength(GIFTS.length);
    expect(nextGift(2)).toMatchObject({ gift: 'yuki', station: 3 });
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
      expect(['dashboard', 'companion', 'house']).toContain(gift.place);
    }
  });

  it('keeps Yuki beside Tama and sends the shelf and yard gifts to the house', () => {
    expect(GIFTS.find((g) => g.gift === 'yuki')?.place).toBe('companion');
    expect(GIFTS.filter((g) => g.place === 'house').map((g) => g.gift)).toEqual([
      'chochin',
      'yosegi',
      'toro',
      'yunomi',
      'maneki',
      'noren',
      'tanuki',
    ]);
  });
});
