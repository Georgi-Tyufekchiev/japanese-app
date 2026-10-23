import { STEP_LABELS_IN_USE } from '@/utils/deinflect';
import { GRAMMAR_BY_TEXT } from '@/utils/grammar';
import { GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';
import { parseRubyText } from '@/utils/ruby';

describe('grammar patterns', () => {
  it('have unique ids', () => {
    const ids = GRAMMAR_PATTERNS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('refer only to step labels the breakdown produces and to grammar-table entries', () => {
    for (const pattern of GRAMMAR_PATTERNS) {
      const steps = [
        ...(pattern.detect.steps ?? []),
        ...(pattern.detect.sequence ?? []).filter((s) => s.startsWith('@')).map((s) => s.slice(1)),
      ];
      for (const step of steps) expect([pattern.id, STEP_LABELS_IN_USE.has(step)]).toEqual([pattern.id, true]);
      for (const text of pattern.detect.grammar ?? []) expect([pattern.id, GRAMMAR_BY_TEXT.has(text)]).toEqual([pattern.id, true]);
    }
  });

  it('can be detected and searched for', () => {
    for (const pattern of GRAMMAR_PATTERNS) {
      const d = pattern.detect;
      const ways = (d.steps?.length ?? 0) + (d.grammar?.length ?? 0) + (d.words?.length ?? 0) + (d.classes?.length ?? 0) + (d.sequence?.length ?? 0);
      expect([pattern.id, ways > 0, pattern.search.length > 0]).toEqual([pattern.id, true, true]);
    }
  });

  it('have examples with furigana for their kanji', () => {
    for (const pattern of GRAMMAR_PATTERNS) {
      const unread = parseRubyText(pattern.example.ja).filter((s) => !s.reading && /\p{Script=Han}/u.test(s.text));
      expect([pattern.id, unread.map((s) => s.text)]).toEqual([pattern.id, []]);
    }
  });
});
