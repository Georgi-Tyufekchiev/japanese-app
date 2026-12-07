import {
  KOSOADO_DIAGRAMS,
  KOSOADO_FIGURES,
  KOSOADO_LAYOUTS,
  KOSOADO_PATTERN_ROWS,
  kosoadoLayout,
  kosoadoMapRow,
} from '@/utils/diagrams/kosoado';
import { diagramFor } from '@/utils/grammarDiagrams';
import { getPattern } from '@/utils/grammarPatterns';
import { KOSOADO, KOSOADO_COLUMNS } from '@/utils/kosoado';

const texts = (highlight?: string, picked?: string) => kosoadoMapRow(highlight, picked).forms.map((form) => form.text);

describe('the こ・そ・あ・ど map', () => {
  it('is one diagram, for the two pointing-word patterns', () => {
    expect(KOSOADO_DIAGRAMS.map((d) => [d.kind, d.id, d.patternIds])).toEqual([['kosoado', 'kosoado', ['kore-sore', 'koko-soko']]]);
    for (const id of KOSOADO_DIAGRAMS[0].patternIds) {
      expect(getPattern(id)).toBeDefined();
      expect(diagramFor(id)?.id).toBe('kosoado');
    }
  });

  it('gives every pattern its own row of the table, and the forms are in its formation', () => {
    for (const id of KOSOADO_DIAGRAMS[0].patternIds) {
      const label = KOSOADO_PATTERN_ROWS[id];
      expect([id, KOSOADO.some((row) => row.label === label)]).toEqual([id, true]);
      const formation = getPattern(id)?.formation ?? '';
      for (const text of texts(id)) expect([id, text, formation.includes(text)]).toEqual([id, text, true]);
    }
    expect(texts('kore-sore')).toEqual(['これ', 'それ', 'あれ', 'どれ']);
    expect(texts('koko-soko')).toEqual(['ここ', 'そこ', 'あそこ', 'どこ']);
  });

  it('shows これ… on a reference page, and the row picked there', () => {
    expect(texts()).toEqual(['これ', 'それ', 'あれ', 'どれ']);
    expect(texts(undefined, 'Manner')).toEqual(['こう', 'そう', 'ああ', 'どう']);
    expect(texts('kore-sore', 'Place')).toEqual(['ここ', 'そこ', 'あそこ', 'どこ']);
  });

  it('labels face to face with the table’s columns: こ near me, そ near you, あ over there, ど which?', () => {
    expect(kosoadoLayout('facing').zones).toEqual(KOSOADO_COLUMNS.map((column) => column.meaning));
    expect(kosoadoLayout('facing').zones).toEqual(['near me', 'near you', 'over there', 'which?']);
    expect(Object.values(KOSOADO_FIGURES)).toEqual(['me', 'you']);
  });

  it('labels side by side as the Thing note and the refresher say: こ near both, そ a bit far, あ far', () => {
    expect(KOSOADO_LAYOUTS.map((layout) => layout.key)).toEqual(['facing', 'side']);
    expect(kosoadoLayout('side').zones).toEqual(['near both', 'a bit far', 'far', 'which?']);
    const note = KOSOADO.find((row) => row.label === 'Thing')?.note ?? '';
    expect(note).toContain('Side by side, こ is near you both, そ a bit far, あ far.');
  });
});
