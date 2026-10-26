import { legOf, placeAt, placesReached, roadById, ROADS, TOTAL_LEGS } from '../roads';

describe('roads', () => {
  it('starts with the Tōkaidō, 54 legs from 日本橋 to 京都', () => {
    expect(ROADS[0].id).toBe('tokaido');
    expect(roadById('tokaido').stations).toHaveLength(55);
    expect(TOTAL_LEGS).toBe(ROADS.reduce((n, r) => n + r.stations.length - 1, 0));
    expect(legOf('tokaido', 0)).toBe(0);
    expect(legOf('tokaido', 54)).toBe(54);
  });

  it('places Tama by legs walked, clamped to the journey', () => {
    expect(placeAt(0)).toMatchObject({ leg: 0, road: { id: 'tokaido' }, station: { name: '日本橋' } });
    expect(placeAt(4).station.name).toBe('保土ヶ谷');
    expect(placeAt(TOTAL_LEGS + 10).leg).toBe(TOTAL_LEGS);
    expect(placeAt(-3).leg).toBe(0);
  });

  it('lists every place reached once, in order', () => {
    expect(placesReached(2).map((p) => p.station.name)).toEqual(['日本橋', '品川', '川崎']);
    expect(placesReached(999)).toHaveLength(TOTAL_LEGS + 1);
    for (const [i, place] of placesReached(TOTAL_LEGS).entries()) expect(place.leg).toBe(i);
  });
});
