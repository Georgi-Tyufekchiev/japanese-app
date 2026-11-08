import { CLAUSE_CONNECTORS, CONNECTOR_PATTERN_IDS, STARTERS, STARTERS_IN_GRAMMAR_TABLE } from '@/utils/connectors';
import { GRAMMAR_BY_TEXT } from '@/utils/grammar';
import { getPattern } from '@/utils/grammarPatterns';
import { referencePageFor } from '@/utils/referencePages';
import { parseRubyText } from '@/utils/ruby';

const unread = (ja: string) => parseRubyText(ja).filter((s) => !s.reading && /\p{Script=Han}/u.test(s.text)).map((s) => s.text);

describe('Connectors data', () => {
  it('points only to patterns that exist, and covers the clause endings the roadmap names', () => {
    for (const c of CLAUSE_CONNECTORS) expect([c.head, getPattern(c.patternId) !== undefined]).toEqual([c.head, true]);
    for (const id of ['te-form', 'kara-node', 'kedo', 'noni', 'shi', 'tara', 'ba', 'nagara']) expect(CONNECTOR_PATTERN_IDS).toContain(id);
  });

  it('writes the kanji of every example with furigana', () => {
    for (const ja of [...STARTERS.map((s) => s.example.ja), ...CLAUSE_CONNECTORS.map((c) => c.example.ja)]) expect([ja, unread(ja)]).toEqual([ja, []]);
  });

  it('has each starter once, and every starter example really opens its second sentence with it', () => {
    expect(new Set(STARTERS.map((s) => s.text)).size).toBe(STARTERS.length);
    for (const s of STARTERS) {
      const plain = s.example.ja.replace(/\[[^\]]*\]/g, '');
      expect([s.text, s.probe.forms.some((form) => plain.includes(`。${form}`) || plain.includes(`？ ${form}`))]).toEqual([s.text, true]);
      expect(s.probe.at).toBe('start');
    }
  });

  it('keeps starters out of the grammar table unless they cannot be mistaken for something else', () => {
    // A table entry wins over the dictionary word wherever its text appears: また is also "again", それに / それで are それ + に / で,
    // ですから is です + から, なのに is な + のに.
    for (const text of ['また', 'それに', 'それで', 'ですから', 'なのに']) expect([text, GRAMMAR_BY_TEXT.has(text)]).toEqual([text, false]);
    for (const text of STARTERS_IN_GRAMMAR_TABLE) expect([text, GRAMMAR_BY_TEXT.get(text)?.kind]).toEqual([text, text === 'でも' ? 'particle' : 'conjunction']);
    for (const s of STARTERS) expect([s.text, STARTERS_IN_GRAMMAR_TABLE.includes(s.text) || s.text === 'けれども' || !GRAMMAR_BY_TEXT.has(s.text)]).toEqual([s.text, true]);
  });

  it('lets a clause ending find the Connectors page', () => {
    expect(referencePageFor('nagara')?.key).toBe('connectors');
    expect(referencePageFor('ka-question')?.key).toBe('questions');
  });
});
