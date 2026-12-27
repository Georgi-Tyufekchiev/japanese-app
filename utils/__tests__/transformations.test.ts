import { GRAMMAR_PATTERNS } from '../grammarPatterns';
import { parseRubyText } from '../ruby';
import { transformations } from '../transformations';

it('covers every course pattern through lesson 13 with distinct sentence changes', () => {
  const ids = GRAMMAR_PATTERNS.filter((p) => p.mnn && p.mnn <= 13).map((p) => p.id);
  for (const id of ids) {
    const changes = transformations[id] ?? [];
    expect(changes.length).toBeGreaterThan(0);
    expect(new Set(changes.map((item) => item.task)).size).toBe(changes.length);
    for (const { source, task, answer, why } of changes) {
      expect(source).not.toBe(answer);
      expect(task).not.toContain(answer);
      expect(why.trim().length).toBeGreaterThan(10);
      expect(answer).toMatch(/[ぁ-んァ-ン一-龯]/u);
    }
  }
});

it('gives every kanji its reading', () => {
  const bare = Object.values(transformations)
    .flatMap((items) => items ?? [])
    .flatMap(({ source, task, answer, why }) => [source, task, answer, why])
    .filter((text) => parseRubyText(text).some((s) => s.reading === undefined && /[一-龯々]/u.test(s.text)));
  expect(bare).toEqual([]);
});
