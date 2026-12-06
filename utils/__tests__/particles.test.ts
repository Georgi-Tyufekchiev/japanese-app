import { getPattern } from '@/utils/grammarPatterns';
import { PARTICLE_COMPARISONS, PARTICLE_GROUPS, PARTICLE_PATTERN_IDS, PARTICLES, PARTICLES_ON_ANOTHER_PAGE } from '@/utils/particles';
import { REFERENCE_PAGES, referencePageFor } from '@/utils/referencePages';
import { stripRuby } from '@/utils/ruby';

describe('Particles data', () => {
  it('links every particle to a real pattern, and its patterns point back to the page', () => {
    for (const particle of PARTICLES) expect([particle.head, getPattern(particle.patternId)?.id]).toEqual([particle.head, particle.patternId]);
    for (const id of PARTICLE_PATTERN_IDS) expect([id, referencePageFor(id)?.key]).toEqual([id, 'particles']);
    // Shown here but claimed by another page: its sheet points there.
    for (const id of PARTICLES_ON_ANOTHER_PAGE) {
      expect(PARTICLES.some((p) => p.patternId === id)).toBe(true);
      expect(referencePageFor(id)?.key).not.toBe('particles');
    }
    expect(REFERENCE_PAGES.find((page) => page.key === 'particles')?.route).toBe('/lessons/particles');
  });

  it('claims no pattern for two reference pages, and each particle once', () => {
    const ids = REFERENCE_PAGES.flatMap((page) => page.patternIds);
    expect(ids.length).toBe(new Set(ids).size);
    const heads = PARTICLES.map((p) => p.head);
    expect(heads.length).toBe(new Set(heads).size);
  });

  it('uses each particle in its own example', () => {
    for (const particle of PARTICLES) {
      // しか〜ない: the negative is a form (ありません), so only しか.
      const parts = particle.head.replace(/〜ない$/, '').split('・');
      const ja = stripRuby(particle.example.ja);
      expect([particle.head, parts.every((part) => ja.includes(part))]).toEqual([particle.head, true]);
    }
  });

  it('has the three Which one? tables, each with a cell per head and an example per head', () => {
    expect(PARTICLE_COMPARISONS.map((c) => c.title)).toEqual(['は・が', 'に・で', 'へ・に']);
    for (const c of PARTICLE_COMPARISONS) {
      expect(c.title).toBe(c.heads.join('・'));
      expect(c.rows.length).toBeGreaterThanOrEqual(2);
      for (const row of c.rows) expect([c.title, row.label, row.cells.length]).toEqual([c.title, row.label, c.heads.length]);
      expect(c.examples.length).toBe(c.heads.length);
      c.examples.forEach((e, i) => expect([c.title, stripRuby(e.ja).includes(c.heads[i])]).toEqual([c.title, true]));
    }
    expect(PARTICLE_GROUPS.every((g) => g.particles.length > 0 && g.particles.length <= 5)).toBe(true);
  });
});
