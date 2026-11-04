import { DEFAULT_TREAT, MEIBUTSU, TREAT_SPRITES, treatAt } from '@/utils/meibutsu';
import { TOTAL_LEGS } from '@/utils/roads';
import { solvedDays, teaBook, teaLegs, teaVisits, trayLine, trayOn } from '@/utils/teahouse';
import { TOKAIDO } from '@/utils/tokaido';

describe('meibutsu', () => {
  it('lists real stations in journey order, each with a source and a sprite', () => {
    const stations = MEIBUTSU.map((m) => m.station);
    expect(stations).toEqual([...stations].sort((a, b) => a - b));
    expect(new Set(stations).size).toBe(stations.length);
    for (const m of MEIBUTSU) {
      expect(TOKAIDO[m.station]).toBeDefined();
      expect(m.source).toMatch(/^https:\/\//);
      expect(TREAT_SPRITES).toContain(m.sprite);
      expect(m.reading).toMatch(/^[ぁ-ゖー]+$/);
      expect(m.story.length).toBeLessThan(120);
    }
  });

  it('serves tea and 団子 where the road had no famous treat', () => {
    expect(treatAt('tokaido', 20).name).toBe('とろろ汁');
    expect(treatAt('tokaido', 52).name).toBe('姥が餅');
    expect(treatAt('tokaido', 0)).toBe(DEFAULT_TREAT);
  });

  it('uses about a dozen sprites, every one of them', () => {
    const used = new Set([DEFAULT_TREAT.sprite, ...MEIBUTSU.map((m) => m.sprite)]);
    expect([...used].sort()).toEqual([...TREAT_SPRITES].sort());
    expect(TREAT_SPRITES.length).toBeLessThanOrEqual(15);
  });
});

describe('teahouse', () => {
  // Noon local time, so the day doesn't depend on the time zone the tests run in.
  const at = (day: string) => new Date(`${day}T12:00:00`).toISOString();
  const results = [
    { solved: true, finishedAt: at('2026-11-03'), updatedAt: at('2026-11-03') },
    { solved: true, finishedAt: at('2026-11-03'), updatedAt: at('2026-11-03') },
    { solved: false, finishedAt: null, updatedAt: at('2026-11-04') },
    { solved: true, finishedAt: at('2026-11-05'), updatedAt: at('2026-11-05') },
    { solved: true, finishedAt: at('2026-11-07'), updatedAt: at('2026-11-07') },
    // A Hive at 一人前, not ended: the day it was last played.
    { solved: true, finishedAt: null, updatedAt: at('2026-11-08') },
  ];

  it('counts a day once, whatever was solved, by the day it was played', () => {
    expect(solvedDays(results)).toEqual(['2026-11-03', '2026-11-05', '2026-11-07', '2026-11-08']);
  });

  it('stops where Tama is that day; a second tea before moving on is おかわり', () => {
    // Studied on 1, 2, 3, 5, 6: Tama is at station 2 on the 3rd, 3 on the 5th, 5 on the 7th and the 8th.
    const study = ['2026-11-06', '2026-11-01', '2026-11-02', '2026-11-03', '2026-11-05', '2026-11-05'];
    const visits = teaVisits(solvedDays(results), study);
    expect(visits.map((v) => [v.day, v.station, v.refill])).toEqual([
      ['2026-11-03', 2, false],
      ['2026-11-05', 3, false],
      ['2026-11-07', 5, false],
      ['2026-11-08', 5, true],
    ]);
    expect(visits[0].treat.name).toBe('奈良茶飯');
    expect(trayOn(visits, '2026-11-04')).toBeNull();
    expect(trayLine(trayOn(visits, '2026-11-03')!)).toBe('Tama stopped at 川崎 for 奈良茶飯');
    expect(trayLine(trayOn(visits, '2026-11-08')!)).toBe('おかわり at 戸塚: 団子 again');
  });

  it('earns each station’s treat once, on the first tea, for the stamp book and the map', () => {
    const visits = teaVisits(['2026-11-07', '2026-11-08', '2026-11-03'], ['2026-11-01', '2026-11-02', '2026-11-05']);
    const book = teaBook(visits);
    expect(book.map((b) => [b.station, b.firstDay, b.teas])).toEqual([
      [2, '2026-11-03', 1],
      [3, '2026-11-07', 2],
    ]);
    expect([...teaLegs(visits)]).toEqual([2, 3]);
  });

  it('has tea at home before the first trip and at the last station once every road is walked', () => {
    expect(teaVisits(['2026-01-01'], [])[0].station).toBe(0);
    const study = Array.from({ length: TOTAL_LEGS + 5 }, (_, i) => `2020-${String(Math.floor(i / 28) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`);
    const [first, second] = teaVisits(['2026-01-01', '2026-01-02'], study);
    expect(first.leg).toBe(TOTAL_LEGS);
    expect(second.refill).toBe(true);
  });
});
