import { PLACE_ROWS, PLACES_DIAGRAM_TEXTS, PLACES_DIAGRAMS, placeRows } from '@/utils/diagrams/places';
import { diagramFor } from '@/utils/grammarDiagrams';
import { getPattern } from '@/utils/grammarPatterns';
import { REFRESHERS } from '@/utils/grammarRefreshers';
import { PARTICLE_GROUPS } from '@/utils/particles';
import { stripRuby } from '@/utils/ruby';

const [PLACES] = PLACES_DIAGRAMS;

describe('places diagram', () => {
  it('draws the particles of place and motion, and they show it', () => {
    expect(PLACES_DIAGRAMS.map((d) => [d.kind, d.id])).toEqual([['places', 'places']]);
    expect(PLACES.patternIds).toEqual(['ni-target', 'de-place', 'he-direction', 'kara-made']);
    for (const id of PLACES.patternIds) {
      expect([id, getPattern(id) !== undefined, REFRESHERS[id] !== undefined]).toEqual([id, true, true]);
      expect(diagramFor(id)?.id).toBe('places');
    }
  });

  it('gives every pattern a row to mark, and every row a pattern of the diagram', () => {
    expect(placeRows('places')).toBe(PLACE_ROWS);
    expect(placeRows('no-such-diagram')).toEqual([]);
    for (const id of PLACES.patternIds) expect([id, PLACE_ROWS.some((row) => row.patternId === id)]).toEqual([id, true]);
    for (const row of PLACE_ROWS) expect(PLACES.patternIds).toContain(row.patternId);
  });

  it('draws に as a dot and the way there, で as an area, へ as an arrow, から・まで as a line with two ends', () => {
    expect(PLACE_ROWS.map((row) => [row.particle, row.mark, row.patternId])).toEqual([
      ['に', 'dot', 'ni-target'],
      ['で', 'area', 'de-place'],
      ['に', 'arrive', 'ni-target'],
      ['へ', 'towards', 'he-direction'],
      ['から・まで', 'line', 'kara-made'],
    ]);
    // Keys and accessibility labels tell the rows apart.
    expect(new Set(PLACE_ROWS.map((row) => row.label)).size).toBe(PLACE_ROWS.length);
  });

  it('says へ as it is read', () => {
    expect(PLACE_ROWS.find((row) => row.particle === 'へ')?.spoken).toBe('え');
    expect(REFRESHERS['he-direction'].points[0]).toContain('read え');
  });

  it('puts each particle in its phrase, cut from the pattern or the Particles page', () => {
    const particlesPage = PARTICLE_GROUPS.flatMap((group) => [
      ...group.particles.flatMap((p) => [p.note, p.example.ja]),
      ...(group.compare ?? []).flatMap((c) => c.examples.map((e) => e.ja)),
    ]);
    for (const row of PLACE_ROWS) {
      const phrase = stripRuby(row.phrase);
      for (const particle of row.particle.split('・')) expect([phrase, phrase.includes(particle)]).toEqual([phrase, true]);
      const pattern = getPattern(row.patternId);
      const refreshers = PLACES.patternIds.flatMap((id) => [...REFRESHERS[id].points, ...(REFRESHERS[id].notes ?? [])]);
      const sources = [...particlesPage, ...refreshers, pattern?.note ?? '', pattern?.example.ja ?? ''].map(stripRuby);
      expect([phrase, sources.some((text) => text.includes(phrase))]).toEqual([phrase, true]);
    }
  });

  it('lists every phrase for the furigana check', () => {
    const texts = PLACES_DIAGRAM_TEXTS.map((t) => t.text);
    for (const row of PLACE_ROWS) expect(texts).toContain(row.phrase);
  });
});
