/**
 * @jest-environment node
 */
const { buildFuriganaSegments, matchReading, parseFurigana } = require('../furigana');
const { jlptLevel } = require('../jlpt');
const { pathStartPoint } = require('../kanjivg');
const { isOneStrokeExtension, lookalikeScore, strokeSignature } = require('../lookalikes');
const { parseIndexToken, parseTanakaCorpus } = require('../sentences');
const { normalizeText, readingSurfaceForms } = require('../text');

const 晴 = { onyomi: ['セイ'], kunyomi: ['は.れる', 'は.れ', 'は.れ-', '-ば.れ', 'は.らす'] };
const 日 = { onyomi: ['ニチ', 'ジツ'], kunyomi: ['ひ', '-び', '-か'] };
const 生 = { onyomi: ['セイ', 'ショウ'], kunyomi: ['い.きる', 'う.まれる', 'う.まれ', 'う.む', 'なま'] };
const 学 = { onyomi: ['ガク'], kunyomi: ['まな.ぶ'] };

describe('readingSurfaceForms', () => {
  it('includes rendaku and gemination variants', () => {
    expect([...readingSurfaceForms('ひ')]).toEqual(expect.arrayContaining(['ひ', 'び', 'ぴ']));
    expect([...readingSurfaceForms('がく')]).toContain('がっ');
    expect([...readingSurfaceForms('にち')]).toContain('にっ');
  });
});

describe('matchReading', () => {
  it.each([
    [日, 'じつ', '', 'ジツ', 'on'],
    [日, 'にっ', '程', 'ニチ', 'on'], // 日程 (gemination)
    [日, 'び', '', 'ひ', 'kun'], // 曜日 (rendaku)
    [学, 'がっ', '校', 'ガク', 'on'], // 学校
    [晴, 'は', 'らす', 'は.らす', 'kun'], // okurigana picks は.らす over は.れる
    [晴, 'は', 'れる', 'は.れる', 'kun'],
    [生, 'う', 'み', 'う.む', 'kun'], // conjugated okurigana (生み)
    [生, 'う', 'まれる', 'う.まれる', 'kun'],
  ])('%#: %j in context', (kanji, rt, following, kanjiReading, readingType) => {
    expect(matchReading(kanji, rt, following)).toEqual({ kanjiReading, readingType });
  });

  it('returns the raw reading with no type when nothing matches', () => {
    expect(matchReading(日, 'たち', '')).toEqual({ kanjiReading: 'たち', readingType: null });
  });
});

describe('furigana', () => {
  const map = parseFurigana(normalizeText('﻿学校|がっこう|0:がっ;1:こう\r\n今日|きょう|0-1:きょう\n晴れる|はれる|0:は\n'));

  it('parses JmdictFurigana lines (BOM and CRLF tolerant)', () => {
    expect(map.get('学校|がっこう')).toEqual([
      { start: 0, end: 0, rt: 'がっ' },
      { start: 1, end: 1, rt: 'こう' },
    ]);
  });

  it('builds ruby segments with kana runs unannotated', () => {
    expect(buildFuriganaSegments('晴れる', 'はれる', map.get('晴れる|はれる'))).toEqual([
      { text: '晴', reading: 'は' },
      { text: 'れる' },
    ]);
  });

  it('keeps jukujikun as one span', () => {
    expect(buildFuriganaSegments('今日', 'きょう', map.get('今日|きょう'))).toEqual([{ text: '今日', reading: 'きょう' }]);
  });

  it('falls back to the whole reading without alignment data', () => {
    expect(buildFuriganaSegments('大人', 'おとな', undefined)).toEqual([{ text: '大人', reading: 'おとな' }]);
  });
});

describe('Tanaka corpus', () => {
  it('parses B-line index tokens', () => {
    expect(parseIndexToken('会う[01]{会えない}~')).toEqual({
      headword: '会う',
      reading: null,
      entSeq: null,
      surface: '会えない',
      checked: true,
    });
    expect(parseIndexToken('で(#2028980)')).toMatchObject({ headword: 'で', entSeq: 2028980 });
    expect(parseIndexToken('彼(かれ)[01]')).toMatchObject({ headword: '彼', reading: 'かれ', surface: '彼' });
  });

  it('links sentences to words, preferring checked examples, and only when the surface form occurs', () => {
    const words = [{ id: 120673000, entSeq: 1206730, word: '学校', reading: 'がっこう', rank: 1 }];
    const corpus = [
      'A: 長い文ですが学校へ行きます。\tLong.#ID=1_2',
      'B: 学校 へ 行く',
      'A: 学校です。\tIt is a school.#ID=3_4',
      'B: 学校~ です',
      'A: 学びます。\tI study.#ID=5_6',
      'B: 学校{学校} 学ぶ{学びます}',
    ].join('\n');
    const { sentences, sentenceWords } = parseTanakaCorpus(corpus, words);
    expect(sentenceWords.map((sw) => sw.sentenceId)).toEqual([3, 1]);
    expect(sentences.map((s) => s.id).sort()).toEqual([1, 3]);
  });
});

describe('lookalikes', () => {
  const base = { radicalNumber: 0, phonetic: null, strokeCount: 3, elements: [], literal: '', signature: '' };

  it('treats identical stroke sequences as confusable (土/士)', () => {
    const 土 = { ...base, literal: '土', signature: strokeSignature(['㇐', '㇑a', '㇐']) };
    const 士 = { ...base, literal: '士', signature: strokeSignature(['㇐', '㇑', '㇐']) };
    expect(lookalikeScore(土, 士)).toBeGreaterThanOrEqual(3);
  });

  it('detects one-stroke extensions (日/目)', () => {
    expect(isOneStrokeExtension('㇑㇕㇐㇐', '㇑㇕㇐㇐㇐')).toBe(true);
    expect(isOneStrokeExtension('㇑㇕㇐㇐', '㇑㇕㇐㇐㇐㇐')).toBe(false);
  });

  it('scores shared components by Jaccard similarity (未/末)', () => {
    const 未 = { ...base, literal: '未', strokeCount: 5, elements: ['一', '木'] };
    const 末 = { ...base, literal: '末', strokeCount: 5, elements: ['木', '一'] };
    expect(lookalikeScore(未, 末)).toBeCloseTo(5); // 4 x 1.0 + same radical
  });
});

describe('pathStartPoint', () => {
  it('reads the first move-to coordinate', () => {
    expect(pathStartPoint('M13.75,26.83c0.96,0.96')).toEqual([13.75, 26.83]);
    expect(pathStartPoint('M 52.17 17.37 C')).toEqual([52.17, 17.37]);
  });
});

describe('KanjiVG component tree', () => {
  const { parseKanjiVg } = require('../kanjivg');
  const xml = `<kanji id="kvg:kanji_0885b">
<g id="kvg:0885b" kvg:element="衛">
  <g id="kvg:0885b-g1" kvg:element="行" kvg:part="1" kvg:position="kamae" kvg:radical="general">
    <path id="kvg:0885b-s1" kvg:type="㇒" d="M1,1"/>
  </g>
  <g id="kvg:0885b-g2" kvg:element="韋" kvg:phon="韋"><path id="kvg:0885b-s2" kvg:type="㇐" d="M2,2"/></g>
  <g id="kvg:0885b-g3" kvg:element="行" kvg:part="2"><path id="kvg:0885b-s3" kvg:type="㇑" d="M3,3"/></g>
</g>
</kanji>`;

  it('marks radical and phonetic, merges split parts, and keeps stroke order', () => {
    const glyph = parseKanjiVg(xml, new Set(['衛'])).get('衛');
    expect(glyph.tree).toEqual([
      { element: '行', position: 'kamae', radical: true, children: [] },
      { element: '韋', phonetic: true, children: [] },
    ]);
    expect(glyph.strokeTypes).toEqual(['㇒', '㇐', '㇑']);
    expect(glyph.startPoints).toEqual([
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
  });
});

describe('Kangxi radical names', () => {
  const { parseKangxiRadicalNames } = require('../unicode');

  it('reads all 214 names from UnicodeData.txt lines', () => {
    const lines = Array.from({ length: 214 }, (_, i) => {
      const name = i === 84 ? 'WATER' : `R${i + 1}`;
      return `${(0x2f00 + i).toString(16).toUpperCase()};KANGXI RADICAL ${name};So;0;ON;;;;;N;;;;;`;
    });
    const names = parseKangxiRadicalNames(['0041;LATIN CAPITAL LETTER A;Lu', ...lines].join('\n'));
    expect(names).toHaveLength(214);
    expect(names[84]).toBe('water');
  });

  it('fails loudly when names are missing', () => {
    expect(() => parseKangxiRadicalNames('2F00;KANGXI RADICAL ONE;So')).toThrow(/missing 213/);
  });
});

describe('jlptLevel', () => {
  it('prefers the modern level', () => {
    expect(jlptLevel(4, 4, 30)).toBe(4);
  });

  it('estimates missing levels from the pre-2010 list', () => {
    expect(jlptLevel(null, 4, 24)).toBe(5); // 分
    expect(jlptLevel(undefined, 3, 500)).toBe(4);
    expect(jlptLevel(null, 2, 105)).toBe(3); // 的
    expect(jlptLevel(null, 2, 1176)).toBe(2); // 畑
    expect(jlptLevel(null, 2, null)).toBe(2);
    expect(jlptLevel(null, 1, 1245)).toBe(1); // 寿
  });

  it('leaves kanji on neither list without a level', () => {
    expect(jlptLevel(null, null, 100)).toBeNull();
  });
});

describe('wordnet relations', () => {
  const { buildWordRelations, parseCili, parseWordnet } = require('../wordnet');

  const xml = `
<LexicalResource>
  <Lexicon id="wnja">
    <LexicalEntry id="e1">
      <Lemma writtenForm="安い" partOfSpeech="a" />
      <Form writtenForm="やすい" script="hira" />
      <Sense id="s1" synset="calm">
        <Count>3</Count>
      </Sense>
      <Sense id="s2" synset="cheap" />
    </LexicalEntry>
    <LexicalEntry id="e2">
      <Lemma writtenForm="安価" partOfSpeech="a" />
      <Sense id="s3" synset="cheap" />
    </LexicalEntry>
    <LexicalEntry id="e3">
      <Lemma writtenForm="平和" partOfSpeech="n" />
      <Sense id="s4" synset="calm" />
    </LexicalEntry>
    <LexicalEntry id="e4">
      <Lemma writtenForm="高価" partOfSpeech="a" />
      <Sense id="s5" synset="dear" />
    </LexicalEntry>
    <LexicalEntry id="e5">
      <Lemma writtenForm="上手" partOfSpeech="a" />
      <Form writtenForm="うわて" script="hira" />
      <Sense id="s6" synset="dear" />
    </LexicalEntry>
    <LexicalEntry id="e6">
      <Lemma writtenForm="捷い" partOfSpeech="a" />
      <Form writtenForm="ハヤイ" script="kana" />
      <Form writtenForm="早い" />
      <Form writtenForm="はやい" script="hira" />
      <Sense id="s7" synset="quick" />
    </LexicalEntry>
    <LexicalEntry id="e7">
      <Lemma writtenForm="遅い" partOfSpeech="a" />
      <Sense id="s8" synset="slow" />
    </LexicalEntry>
    <Synset id="quick" ili="" partOfSpeech="a">
      <Definition>速度が大きい</Definition>
      <SynsetRelation target="slow" relType="antonym" />
    </Synset>
    <Synset id="slow" ili="" partOfSpeech="a">
      <Definition>速度が小さい</Definition>
    </Synset>
    <Synset id="cheap" ili="i1" partOfSpeech="a">
      <Definition>安い</Definition>
      <SynsetRelation target="dear" relType="antonym" />
    </Synset>
    <Synset id="calm" ili="" partOfSpeech="a">
      <Definition>穏やかな</Definition>
    </Synset>
    <Synset id="dear" ili="i2" partOfSpeech="a">
      <Definition>高い</Definition>
    </Synset>
  </Lexicon>
</LexicalResource>`;
  const ttl = `<i1>\ta\t<Concept> ;\n\tskos:definition\t"relatively low in price"@en ;\n\tdc:source\tpwn30:1 .\n<i2>\ta\t<Concept> ;\n\tskos:definition\t"having a high price"@en .\n`;
  const word = (id, text, reading, glosses, pos, rank = 1) => ({
    id,
    word: text,
    reading,
    senses: glosses.map((g) => ({ pos, glosses: g })),
    rank,
  });
  const words = [
    word(1, '安い', 'やすい', [['cheap', 'inexpensive'], ['calm', 'peaceful']], ['adj-i']),
    word(2, '安価', 'あんか', [['low price', 'cheap']], ['adj-na']),
    word(3, '平和', 'へいわ', [['peace', 'calm']], ['n']),
    word(4, '高価', 'こうか', [['high price', 'expensive']], ['adj-na']),
    word(5, '上手', 'じょうず', [['skillful']], ['adj-na']),
  ];

  it('reads CILI definitions', () => {
    expect(parseCili(ttl).get('i1')).toBe('relatively low in price');
  });

  it('ranks the meaning matching the first sense first, with direct antonyms', () => {
    const { meanings, relations } = buildWordRelations(words, parseWordnet(xml), parseCili(ttl));
    const forCheap = meanings.filter((m) => m.wordId === 1);
    expect(forCheap.map((m) => m.gloss)).toEqual(['relatively low in price', '穏やかな']);
    expect(relations.filter((r) => r.wordId === 1 && r.meaning === 0)).toEqual([
      { wordId: 1, meaning: 0, kind: 'synonym', relatedId: 2, position: 0 },
      { wordId: 1, meaning: 0, kind: 'antonym', relatedId: 4, position: 0 },
    ]);
  });

  it('finds words that WordNet lists as another spelling of a rarer lemma', () => {
    const wordnet = parseWordnet(xml);
    expect(wordnet.lemmas.get('早い').readings).toEqual(new Set(['はやい']));
    expect(wordnet.lemmas.has('ハヤイ')).toBe(false); // kana forms are readings, not spellings
    const fast = { id: 6, word: '早い', reading: 'はやい', senses: [{ pos: ['adj-i'], glosses: ['fast'] }], rank: 1 };
    const slow = { id: 7, word: '遅い', reading: 'おそい', senses: [{ pos: ['adj-i'], glosses: ['slow'] }], rank: 1 };
    const { relations } = buildWordRelations([fast, slow], wordnet, new Map());
    expect(relations).toContainEqual({ wordId: 6, meaning: 0, kind: 'antonym', relatedId: 7, position: 0 });
  });

  it('makes antonyms mutual when WordNet links only one side', () => {
    expect(parseWordnet(xml).synsets.get('dear').antonyms).toEqual(['cheap']);
  });

  it('skips nouns and homographs with a different reading', () => {
    const { meanings } = buildWordRelations(words, parseWordnet(xml), parseCili(ttl));
    expect(meanings.some((m) => m.wordId === 3)).toBe(false); // noun
    expect(meanings.some((m) => m.wordId === 5)).toBe(false); // 上手 read うわて in WordNet
  });
});
