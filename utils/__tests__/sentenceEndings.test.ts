import { getPattern } from '@/utils/grammarPatterns';
import { findProbe } from '@/utils/referenceProbe';
import { REFERENCE_PAGES, referencePageFor } from '@/utils/referencePages';
import { stripRuby } from '@/utils/ruby';
import type { Piece } from '@/utils/sentence';
import { ENDING_COMPARISONS, ENDING_PATTERN_IDS, ENDING_PATTERNS_ELSEWHERE, SENTENCE_ENDINGS } from '@/utils/sentenceEndings';

/** The ending as its polite form starts (ようだ → よう, かもしれない → かもしれ). */
const stem = (head: string) => head.replace(/(だ|ない)$/, '');

describe('Sentence endings data', () => {
  it('links only to patterns that exist; the page claims them unless Making questions does', () => {
    for (const e of SENTENCE_ENDINGS) if (e.patternId) expect([e.head, getPattern(e.patternId) !== undefined]).toEqual([e.head, true]);
    expect([...ENDING_PATTERN_IDS].sort()).toEqual(['hazu', 'kamoshirenai', 'mitai', 'ne-yo', 'rashii', 'sou-hearsay', 'sou-looks', 'tte', 'you-da']);
    for (const id of ENDING_PATTERN_IDS) expect([id, referencePageFor(id)?.key]).toEqual([id, 'endings']);
    for (const id of ENDING_PATTERNS_ELSEWHERE) expect([id, referencePageFor(id)?.key]).toEqual([id, 'questions']);
    expect(REFERENCE_PAGES.find((page) => page.key === 'endings')?.route).toBe('/lessons/endings');
  });

  it('claims no pattern for two reference pages', () => {
    const ids = REFERENCE_PAGES.flatMap((page) => page.patternIds);
    expect(ids.length).toBe(new Set(ids).size);
  });

  it('gives every ending a unique head, its own ending in its example, and a source for real sentences', () => {
    const heads = SENTENCE_ENDINGS.map((e) => e.head);
    expect(heads.length).toBe(new Set(heads).size);
    for (const e of SENTENCE_ENDINGS) {
      expect([e.head, stripRuby(e.example.ja).includes(stem(e.head))]).toEqual([e.head, true]);
      expect([e.head, Boolean(e.patternId) !== Boolean(e.probe)]).toEqual([e.head, true]);
      if (e.search) expect([e.head, e.search.some((s) => stripRuby(e.example.ja).includes(s))]).toEqual([e.head, true]);
    }
  });

  it('fills every "Which one?" table: a cell and an example per head', () => {
    expect(ENDING_COMPARISONS.length).toBeGreaterThan(0);
    for (const c of ENDING_COMPARISONS) {
      for (const row of c.rows) expect([c.title, row.label, row.cells.length]).toEqual([c.title, row.label, c.heads.length]);
      expect([c.title, c.examples.length]).toEqual([c.title, c.heads.length]);
      c.heads.forEach((head, i) => expect([head, stripRuby(c.examples[i].ja).includes(stem(head))]).toEqual([head, true]));
    }
  });
});

describe('findProbe at: "end"', () => {
  const piece = (text: string, start: number, kind: Piece['kind'] = 'word'): Piece => ({ kind, text, start }) as unknown as Piece;
  const sentence = (text: string, parts: [string, Piece['kind']?][]) => {
    let at = 0;
    return {
      text,
      pieces: parts.map(([t, kind]) => {
        const p = piece(t, at, kind);
        at += t.length;
        return p;
      }),
    };
  };
  const kana = SENTENCE_ENDINGS.find((e) => e.head === 'かな')?.probe;

  it('counts かな only where it ends the sentence, punctuation skipped', () => {
    expect(kana?.at).toBe('end');
    if (!kana) return;
    expect(findProbe(sentence('行くかな。', [['行く'], ['か', 'grammar'], ['な', 'grammar'], ['。', 'punctuation']]), kana)).toEqual([1, 2]);
    expect(findProbe(sentence('行くかなあ', [['行く'], ['かなあ', 'grammar']]), kana)).toEqual([1]);
    // Inside a word (静か + な, 魚) or not at the end: not it.
    expect(findProbe(sentence('静かな町', [['静か'], ['な', 'grammar'], ['町']]), kana)).toEqual([]);
    expect(findProbe(sentence('さかな。', [['さかな'], ['。', 'punctuation']]), kana)).toEqual([]);
    expect(findProbe(sentence('かなり寒い', [['かなり'], ['寒い']]), kana)).toEqual([]);
  });
});
