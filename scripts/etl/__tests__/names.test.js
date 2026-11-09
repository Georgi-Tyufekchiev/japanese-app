/**
 * @jest-environment node
 */
const { cuts, parseNames, rankNames } = require('../names');

const entry = (spelling, reading, types) =>
  `<entry><ent_seq>1</ent_seq>${spelling ? `<k_ele><keb>${spelling}</keb></k_ele>` : ''}<r_ele><reb>${reading}</reb></r_ele>` +
  `<trans>${types.map((t) => `<name_type>&${t};</name_type>`).join('')}<trans_det>x</trans_det></trans></entry>\n`;

const isKanji = (c) => '田中山佐藤高橋大寒美咲木'.includes(c);

describe('cuts', () => {
  it('lists every way to give each kanji one or more kana', () => {
    expect(cuts('たなか', 2)).toEqual([
      ['た', 'なか'],
      ['たな', 'か'],
    ]);
    expect(cuts('さ', 2)).toEqual([]);
  });
});

describe('parseNames', () => {
  const xml =
    entry('田中', 'たなか', ['surname']) +
    entry('田中', 'たなた', ['surname']) +
    entry('佐藤', 'さとう', ['surname', 'place']) +
    entry('大寒', 'おさむ', ['given']) + // a JMdict word
    entry('東京', 'とうきょう', ['place']) + // not a person
    entry('田', 'た', ['surname']) + // one kanji
    entry('田中学', 'ばつ', ['surname']) + // 学 is outside the kanji set
    entry(null, 'マイケル', ['masc']) + // a reading alone: katakana name
    entry(null, 'たなか', ['surname']); // hiragana alone: not offered
  const names = parseNames(xml, isKanji, (s) => s === '大寒');

  it('keeps people with 2-6 known kanji, or a katakana name, and not words', () => {
    expect([...names.keys()].sort()).toEqual(['マイケル', '佐藤', '田中'].sort());
  });

  it('counts the entries behind each reading and keeps only the person types', () => {
    expect([...names.get('田中').readings]).toEqual([
      ['たなか', 1],
      ['たなた', 1],
    ]);
    expect([...names.get('佐藤').kinds]).toEqual(['surname']);
    expect(names.get('マイケル').katakana).toBe(true);
  });
});

describe('rankNames', () => {
  it('puts the reading most entries give first, and learns which kana a kanji takes', () => {
    // 田 is read だ at the end in many names, た at the start: the model prefers たなか over たなた
    // when the counts tie, because 中 is か-less in the rest of the data.
    const xml = [
      ...Array.from({ length: 6 }, () => entry('田中', 'たなか', ['surname'])),
      entry('田中', 'たなた', ['surname']),
      ...Array.from({ length: 3 }, () => entry('山田', 'やまだ', ['surname'])),
      ...Array.from({ length: 3 }, () => entry('中山', 'なかやま', ['surname'])),
      entry('美咲', 'みさき', ['fem']),
    ].join('');
    const rows = rankNames(parseNames(xml, isKanji, () => false));
    const byName = new Map(rows.map((r) => [r.surface, r]));
    expect(byName.get('田中').readings).toEqual(['たなか', 'たなた']);
    expect(byName.get('山田').readings).toEqual(['やまだ']);
    expect(byName.get('美咲').kinds).toEqual(['fem']);
  });

  it('gives katakana names no readings', () => {
    const rows = rankNames(parseNames(entry(null, 'マイケル', ['masc']), isKanji, () => false));
    expect(rows).toEqual([{ surface: 'マイケル', readings: [], kinds: ['masc'] }]);
  });
});
