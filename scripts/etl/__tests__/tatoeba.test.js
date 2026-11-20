/**
 * The Tatoeba export parsers (docs/tatoeba.md 2), on small made-up exports in the real formats.
 *
 * @jest-environment node
 */
const {
  addReview,
  linksByJapanese,
  nativeUsers,
  parseBase,
  parseEnglishSentences,
  parseIndices,
  parseJapaneseSentences,
  parseLinks,
  parseReviewLine,
  parseReviews,
  parseSkillLevels,
  parseTags,
  reviewTally,
} = require('../tatoeba');

const tsv = (...rows) => rows.map((r) => r.join('\t')).join('\n') + '\n';

describe('parseJapaneseSentences', () => {
  it('reads id, text, owner and dates, with \\N as null', () => {
    const text = tsv(
      ['10', 'jpn', '猫がいます。', 'alice', '2008-01-26 18:04:24', '2010-07-02 00:11:07'],
      ['11', 'jpn', '犬もいます。', 'bob', '\\N', '\\N'],
      ['12', 'jpn', '孤児の文。', '\\N', '\\N', '\\N'],
    );
    expect(parseJapaneseSentences(text)).toEqual([
      { id: 10, text: '猫がいます。', owner: 'alice', added: '2008-01-26 18:04:24', modified: '2010-07-02 00:11:07' },
      { id: 11, text: '犬もいます。', owner: 'bob', added: null, modified: null },
      { id: 12, text: '孤児の文。', owner: null, added: null, modified: null },
    ]);
  });

  it('accepts Windows line ends and skips blank lines, other languages and bad ids', () => {
    const text = '10\tjpn\tA。\tx\t\\N\t\\N\r\n\r\n11\teng\tB\tx\t\\N\t\\N\r\nabc\tjpn\tC。\tx\t\\N\t\\N\r\n12\tjpn\t\tx\t\\N\t\\N\r\n';
    expect(parseJapaneseSentences(text).map((s) => s.id)).toEqual([10]);
    expect(parseJapaneseSentences(text)[0].text).toBe('A。');
  });
});

describe('parseEnglishSentences', () => {
  const text = tsv(['1', 'eng', 'Hello.'], ['2', 'eng', 'Cats, dogs.'], ['3', 'fra', 'Bonjour.'], ['4', 'eng', 'Bye.']);

  it('returns id -> text for English lines', () => {
    expect([...parseEnglishSentences(text)]).toEqual([[1, 'Hello.'], [2, 'Cats, dogs.'], [4, 'Bye.']]);
  });

  it('keeps only the wanted ids when given a set or a map', () => {
    expect([...parseEnglishSentences(text, new Set([2, 3]))]).toEqual([[2, 'Cats, dogs.']]);
    expect([...parseEnglishSentences(text, new Map([[4, 1]])).keys()]).toEqual([4]);
  });
});

describe('links', () => {
  const links = parseLinks(tsv(['10', '1'], ['10', '5'], ['11', '2'], ['x', '3'], ['12']));

  it('parses Japanese-English pairs in file order', () => {
    expect(links).toEqual([
      { jpn: 10, eng: 1 },
      { jpn: 10, eng: 5 },
      { jpn: 11, eng: 2 },
    ]);
  });

  it('groups the English ids of each Japanese sentence', () => {
    expect([...linksByJapanese(links)]).toEqual([[10, [1, 5]], [11, [2]]]);
  });
});

describe('parseTags', () => {
  it('lists the tags of each sentence, lower case, once', () => {
    const tags = parseTags(tsv(['10', 'Proverb'], ['10', 'proverb'], ['10', '@needs native check'], ['11', 'maths'], ['12', '\\N'], ['x', 'a']));
    expect([...tags]).toEqual([
      [10, ['proverb', '@needs native check']],
      [11, ['maths']],
    ]);
  });
});

describe('skill levels', () => {
  const levels = parseSkillLevels(
    tsv(['jpn', '5', 'alice', ''], ['jpn', '3', 'bob', ''], ['jpn', '\\N', 'carol', ''], ['jpn', '5', '\\N', ''], ['eng', '5', 'dave', ''], ['jpn', '2', 'bob', 'x']),
  );

  it('maps users to their Japanese level, leaving out unknown levels and users', () => {
    expect([...levels]).toEqual([['alice', 5], ['bob', 3]]);
  });

  it('finds the native speakers (level 5)', () => {
    expect([...nativeUsers(new Map([['a', 5], ['b', 4], ['c', 5]]))]).toEqual(['a', 'c']);
  });
});

describe('parseBase', () => {
  it('maps a sentence to 0 (original) or the id it was translated from, leaving unknown ones out', () => {
    const base = parseBase(tsv(['10', '\\N'], ['11', '0'], ['12', '777'], ['x', '3'], ['13', '-4']));
    expect([...base]).toEqual([[11, 0], [12, 777]]);
  });
});

describe('parseIndices', () => {
  it('reads the index line of each Japanese sentence, null when it has none', () => {
    const text = '10\t1\t私 は 猫(ねこ){猫}\n11\t2\n12\t3\t\\N\n';
    expect(parseIndices(text)).toEqual([
      { jpn: 10, eng: 1, tokens: '私 は 猫(ねこ){猫}' },
      { jpn: 11, eng: 2, tokens: null },
      { jpn: 12, eng: 3, tokens: null },
    ]);
  });
});

describe('reviews', () => {
  const line = (user, id, correctness) => `${user}\t${id}\t${correctness}\t2015-08-10 19:43:57\t2015-08-10 19:43:57`;

  it('parses a line, refusing others', () => {
    expect(parseReviewLine(line('alice', 10, 1))).toEqual({ user: 'alice', id: 10, correctness: 1 });
    expect(parseReviewLine(`${line('bob', 11, -1)}\r`)).toEqual({ user: 'bob', id: 11, correctness: -1 });
    expect(parseReviewLine(line('bob', 11, 2))).toBeNull();
    expect(parseReviewLine(line('bob', 'x', 1))).toBeNull();
    expect(parseReviewLine('')).toBeNull();
  });

  it('tallies the reviews of the wanted ids, with who said not ok', () => {
    const text = [
      line('alice', 10, 1),
      line('bob', 10, 1),
      line('carol', 10, -1),
      line('dave', 10, 0),
      line('alice', 99, 1), // an English or other sentence: not wanted
      line('erin', 11, -1),
      'garbage',
      '',
    ].join('\n');
    const tally = parseReviews(text, new Set([10, 11]));
    expect([...tally.keys()]).toEqual([10, 11]);
    expect(tally.get(10)).toEqual({ up: 2, down: 1, unsure: 1, downBy: ['carol'] });
    expect(tally.get(11)).toEqual({ up: 0, down: 1, unsure: 0, downBy: ['erin'] });
  });

  it('adds one review at a time, ignoring null and unwanted', () => {
    const tally = reviewTally();
    addReview(tally, null, new Set([1]));
    addReview(tally, { user: 'a', id: 2, correctness: 1 }, new Set([1]));
    expect(tally.size).toBe(0);
    addReview(tally, { user: 'a', id: 1, correctness: 1 }, new Set([1]));
    expect(tally.get(1).up).toBe(1);
  });
});
