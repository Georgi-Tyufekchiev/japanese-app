import { getPattern } from '@/utils/grammarPatterns';
import { diagramById, diagramFor, GRAMMAR_DIAGRAMS } from '@/utils/grammarDiagrams';

describe('grammar diagrams', () => {
  it('have unique ids and a title', () => {
    const ids = GRAMMAR_DIAGRAMS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of GRAMMAR_DIAGRAMS) {
      expect(d.title.trim()).not.toBe('');
      expect(diagramById(d.id)).toBe(d);
    }
  });

  it('name only real patterns, each in at most one diagram', () => {
    const seen = new Map<string, string>();
    for (const d of GRAMMAR_DIAGRAMS) {
      for (const id of d.patternIds) {
        expect(getPattern(id)).toBeDefined();
        expect(seen.get(id)).toBeUndefined();
        seen.set(id, d.id);
        expect(diagramFor(id)).toBe(d);
      }
    }
  });

  it('has no diagram for a pattern none names', () => {
    expect(diagramFor('no-such-pattern')).toBeUndefined();
  });
});
