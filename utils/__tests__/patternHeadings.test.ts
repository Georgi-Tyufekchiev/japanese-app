import { GRAMMAR_PATTERNS, getPattern, patternTitleParts } from '../grammarPatterns';
import { unreadKanji } from '../grammarReadings';
import { patternHeading } from '../patternHeadings';
import { stripRuby } from '../ruby';

const heading = (id: string) => patternHeading(getPattern(id)!);

describe('patternHeading', () => {
  it('reads every kanji of every heading', () => {
    const unread = GRAMMAR_PATTERNS.map((p) => [p.id, unreadKanji(patternHeading(p).japanese ?? '')] as const);
    expect(unread.filter(([, kanji]) => kanji.length > 0)).toEqual([]);
  });

  it('shows the title’s own Japanese, only its separators changed', () => {
    for (const p of GRAMMAR_PATTERNS) {
      const plain = patternTitleParts(p.title).pattern;
      const { japanese } = patternHeading(p);
      expect([p.id, japanese === null ? null : stripRuby(japanese)]).toEqual([p.id, plain?.replace(/ \/ |, /g, '・') ?? null]);
    }
  });

  it('gives every pattern one plain English line that starts with a capital', () => {
    for (const p of GRAMMAR_PATTERNS) {
      const { english } = patternHeading(p);
      expect([p.id, english.trim().length > 0, /[[\]]/.test(english), /^[a-z]/.test(english)]).toEqual([p.id, true, false, false]);
    }
  });

  it('keeps the readings that context decides', () => {
    expect(heading('duration')).toEqual({ japanese: '二[に]時間[じかん]・三日[みっか]・|一か月[いっかげつ]', english: 'How long' });
    expect(heading('bun-dake').japanese).toBe('〜分[ぶん]だけ・数[かず]だけ');
    expect(heading('go-de-nan').japanese).toBe('英語[えいご]で何[なん]ですか');
  });

  it('has no Japanese for a title in English alone, and the meaning where a title has no gloss', () => {
    expect(heading('command').japanese).toBeNull();
    expect(heading('giving')).toEqual({ japanese: 'あげる・くれる・もらう', english: expect.stringMatching(/\S/) });
  });
});
