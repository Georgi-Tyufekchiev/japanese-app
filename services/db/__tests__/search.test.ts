import { escapeLike, ftsLiteralMatch, ftsPrefixMatch, parseSearchQuery } from '../search';

describe('parseSearchQuery', () => {
  it('extracts distinct kanji and ignores everything else', () => {
    expect(parseSearchQuery(' 学校学 ')).toEqual({ kanji: ['学', '校'], readingTokens: [], meaningTokens: [] });
  });

  it('normalizes compatibility ideographs to the unified code point', () => {
    expect(parseSearchQuery('猪').kanji).toEqual(['猪']);
  });

  it('searches meanings and readings for romaji', () => {
    expect(parseSearchQuery('sei')).toEqual({ kanji: [], readingTokens: ['せい'], meaningTokens: ['sei'] });
  });

  it('searches only meanings for English that is not romaji', () => {
    expect(parseSearchQuery('water')).toEqual({ kanji: [], readingTokens: [], meaningTokens: ['water'] });
  });

  it('normalizes katakana readings to hiragana', () => {
    expect(parseSearchQuery('セイ')).toEqual({ kanji: [], readingTokens: ['せい'], meaningTokens: [] });
  });

  it('returns nothing for punctuation-only input', () => {
    expect(parseSearchQuery('!!! ""')).toEqual({ kanji: [], readingTokens: [], meaningTokens: [] });
  });
});

describe('FTS expression builders', () => {
  it('quotes tokens so FTS operators in user input are inert', () => {
    expect(ftsPrefixMatch(['meanings'], ['say "hi"', 'NOT'])).toBe('{meanings} : "say ""hi"""* "NOT"*');
  });

  it('returns null when there is nothing to match', () => {
    expect(ftsPrefixMatch(['reading'], [])).toBeNull();
    expect(ftsLiteralMatch([])).toBeNull();
  });

  it('matches any of several kanji', () => {
    expect(ftsLiteralMatch(['学', '校'])).toBe('literal : ("学" OR "校")');
  });

  it('escapes LIKE wildcards', () => {
    expect(escapeLike('50%_\\')).toBe('50\\%\\_\\\\');
  });
});
