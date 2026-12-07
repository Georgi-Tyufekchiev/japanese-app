import { DIRECTION_DIAGRAM_TEXTS, DIRECTION_DIAGRAMS, DIRECTION_DRAWINGS, directionDrawing } from '@/utils/diagrams/direction';
import { diagramFor } from '@/utils/grammarDiagrams';
import { getPattern } from '@/utils/grammarPatterns';
import { REFRESHERS } from '@/utils/grammarRefreshers';
import { stripRuby } from '@/utils/ruby';

describe('direction diagrams (てくる, ていく)', () => {
  it('has a drawing for each entry, and every pattern it names exists and has arrows of its own to mark', () => {
    expect(DIRECTION_DIAGRAMS.map((d) => d.id)).toEqual(DIRECTION_DRAWINGS.map((d) => d.id));
    for (const entry of DIRECTION_DIAGRAMS) {
      expect(entry.kind).toBe('direction');
      const arrows = directionDrawing(entry.id)?.groups.flatMap((g) => g.arrows) ?? [];
      for (const id of entry.patternIds) {
        expect(getPattern(id)).toBeDefined();
        expect(diagramFor(id)).toBe(entry);
        expect([id, arrows.some((a) => a.patternId === id)]).toEqual([id, true]);
      }
      for (const a of arrows) expect(entry.patternIds).toContain(a.patternId);
    }
  });

  it('draws てくる and ていく on one diagram, place then time', () => {
    expect(DIRECTION_DIAGRAMS).toEqual([{ kind: 'direction', id: 'te-kuru-iku', title: 'Which way', patternIds: ['te-kuru', 'te-iku'] }]);
    expect(directionDrawing('te-kuru-iku')?.groups.map((g) => [g.label, g.mark])).toEqual([
      ['Place', 'Speaker'],
      ['Time', 'Now'],
    ]);
  });

  it('brings every てくる arrow in to the mark and sends every ていく arrow out of it', () => {
    for (const d of DIRECTION_DRAWINGS) {
      for (const g of d.groups) {
        expect(g.arrows.map((a) => [a.patternId, a.toMark])).toEqual(
          g.arrows.map((a) => [a.patternId, a.patternId === 'te-kuru']),
        );
        // Each row has both ways, so the mark sits between them.
        expect(new Set(g.arrows.map((a) => a.toMark)).size).toBe(2);
      }
    }
    expect(DIRECTION_DRAWINGS[0].groups.map((g) => g.arrows.map((a) => stripRuby(a.word)))).toEqual([
      ['買ってくる', '聞こえてくる', '飛んでいく'],
      ['寒くなってきた', '増えていく'],
    ]);
  });

  it('says only what the refresher says: its point with its word, or its point and a word of the pattern’s example', () => {
    for (const a of DIRECTION_DRAWINGS.flatMap((d) => d.groups.flatMap((g) => g.arrows))) {
      const points = REFRESHERS[a.patternId]?.points ?? [];
      const backed = points.includes(`${a.label}: ${a.word}`) || (points.includes(a.label) && getPattern(a.patternId)?.example.ja.includes(a.word) === true);
      expect([a.label, backed]).toEqual([a.label, true]);
    }
  });

  it('lists every word for the furigana check', () => {
    const words = DIRECTION_DRAWINGS.flatMap((d) => d.groups.flatMap((g) => g.arrows.map((a) => a.word)));
    expect(DIRECTION_DIAGRAM_TEXTS.map((t) => t.text)).toEqual(words);
    expect(new Set(DIRECTION_DIAGRAM_TEXTS.map((t) => t.where)).size).toBe(words.length);
  });
});
