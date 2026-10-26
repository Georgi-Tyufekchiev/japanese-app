import { LAST_STATION, TOKAIDO } from '../tokaido';

describe('TOKAIDO', () => {
  it('has the 55 prints from 日本橋 to 京都, numbered in order', () => {
    expect(TOKAIDO).toHaveLength(55);
    expect(LAST_STATION).toBe(54);
    expect(TOKAIDO[0].name).toBe('日本橋');
    expect(TOKAIDO[LAST_STATION].name).toBe('京都');
    TOKAIDO.forEach((station, i) => expect(station.index).toBe(i));
    expect(new Set(TOKAIDO.map((s) => s.name)).size).toBe(55);
  });

  it('features one kanji from each station’s name or print title', () => {
    for (const station of TOKAIDO) {
      expect([...station.kanji]).toHaveLength(1);
      expect(`${station.name}${station.printTitle}`).toContain(station.kanji);
    }
  });

  it('gives every station a hiragana reading, romaji and the print’s titles and note', () => {
    for (const station of TOKAIDO) {
      expect(station.reading).toMatch(/^[ぁ-ゟ]+$/);
      expect(station.romaji).toMatch(/^[A-ZŌŪ][a-zōū]+$/);
      expect(station.printTitle.length).toBeGreaterThan(0);
      expect(station.printTitleEnglish.length).toBeGreaterThan(0);
      expect(station.note).toMatch(/\.$/);
    }
  });
});
