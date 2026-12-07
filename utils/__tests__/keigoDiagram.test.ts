import { KEIGO_DIAGRAM_TEXTS, KEIGO_DIAGRAMS, KEIGO_TIERS, keigoPartFor, POLITE_GIFTS } from '@/utils/diagrams/keigo';
import { DIRECTIONS, POLITE_VERBS } from '@/utils/giving';
import { REFRESHERS } from '@/utils/grammarRefreshers';
import { getPattern } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';

describe('keigo diagrams', () => {
  it('name real patterns, each with a part its page marks', () => {
    expect(KEIGO_DIAGRAMS.map((d) => [d.id, d.patternIds])).toEqual([
      ['keigo', ['keigo-respectful', 'keigo-humble']],
      ['giving-polite', ['giving-polite']],
    ]);
    for (const d of KEIGO_DIAGRAMS) {
      for (const id of d.patternIds) {
        expect(getPattern(id)).toBeDefined();
        expect([id, keigoPartFor(id)]).not.toEqual([id, undefined]);
      }
    }
    expect(keigoPartFor(undefined)).toBeUndefined();
    expect(keigoPartFor('giving')).toBeUndefined();
  });

  it('puts the other person (respectful) above me (humble)', () => {
    expect(KEIGO_TIERS.map((t) => [t.side, t.patternId, t.form])).toEqual([
      ['other', 'keigo-respectful', 'お〜になる'],
      ['mine', 'keigo-humble', 'お〜する'],
    ]);
    expect(keigoPartFor('keigo-respectful')).toBe('other');
    expect(keigoPartFor('keigo-humble')).toBe('mine');
  });

  it('shows the special verbs of each refresher, as written there', () => {
    for (const tier of KEIGO_TIERS) {
      const point = REFRESHERS[tier.patternId].points.find((p) => p.startsWith('Special verbs: '));
      expect(point).toBe(`Special verbs: ${tier.verbs.join(', ')}`);
      // And the pattern's own title names the form and the kind.
      const title = stripRuby(getPattern(tier.patternId)?.title ?? '');
      expect(title).toContain(tier.form);
      expect(title).toContain(`${tier.kind.toLowerCase()} verbs`);
    }
  });

  it('draws 差し上げる up to the superior, くださる and いただく down to me, as the plain verbs go', () => {
    expect(POLITE_GIFTS.map((g) => [stripRuby(g.verb), g.up])).toEqual([
      ['差し上げる', true],
      ['くださる', false],
      ['いただく', false],
    ]);
    // The giving page's polite verbs, with their meanings, and the plain verb's way (あげる away, くれる / もらう to me).
    POLITE_GIFTS.forEach((gift, index) => {
      const verb = POLITE_VERBS[index];
      expect([stripRuby(gift.verb), gift.meaning]).toEqual([verb.head, verb.meaning]);
      expect([verb.head, DIRECTIONS[index].toMe]).toEqual([verb.head, !gift.up]);
      expect([verb.head, gift.mine]).toEqual([verb.head, DIRECTIONS[index].mine]);
    });
  });

  it('lists every Japanese label for the furigana check', () => {
    const texts = KEIGO_DIAGRAM_TEXTS.map((t) => t.text);
    for (const tier of KEIGO_TIERS) for (const label of [tier.form, ...tier.verbs]) expect(texts).toContain(label);
    for (const gift of POLITE_GIFTS) for (const label of [gift.verb, gift.meaning, gift.superior, gift.mine]) expect(texts).toContain(label);
  });
});
