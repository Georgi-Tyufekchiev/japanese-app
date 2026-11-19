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
const 分 = { onyomi: ['ブン', 'フン', 'ブ'], kunyomi: ['わ.ける', 'わ.け', 'わ.かれる', 'わ.かる', 'わ.かつ'] };
const 来 = { onyomi: ['ライ', 'タイ'], kunyomi: ['く.る', 'きた.る', 'きた.す', 'き.たす', 'き.たる', 'き', 'こ'] };
const 出 = { onyomi: ['シュツ', 'スイ'], kunyomi: ['で.る', '-で', 'だ.す', '-だ.す', 'い.でる', 'い.だす'] };
const 下 = { onyomi: ['カ', 'ゲ'], kunyomi: ['した', 'しも', 'もと', 'さ.げる', 'さ.がる', 'くだ.る', 'くだ.り', 'くだ.す', '-くだ.す', 'くだ.さる', 'お.りる'] };
const 合 = { onyomi: ['ゴウ', 'ガッ', 'カッ'], kunyomi: ['あ.う', '-あ.う', 'あ.い', 'あい-', '-あ.い', '-あい', 'あ.わす', 'あ.わせる', '-あ.わせる'] };
const 居 = { onyomi: ['キョ', 'コ'], kunyomi: ['い.る', '-い', 'お.る'] };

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
    [分, 'わ', 'かり', 'わ.かる', 'kun', true], // 分かり: a one-kana okurigana (わ.け) is not a match for any hiragana
    [分, 'わ', 'かれ', 'わ.かれる', 'kun', true],
    [来, 'き', 'る', 'き', 'kun'], // 出来る: き.たす, き.たる and き tie at 0 without okurigana
    [出, 'で', 'かける', 'で.る', 'kun', true], // 出かける, not the suffix -で
    [出, 'で', '', '-で', 'kun'], // 家出: the suffix form
    [出, 'で', 'た', 'で.る', 'kun'],
    [出, 'で', '迎え', 'で.る', 'kun', true], // 出迎え: -で loses a point at the start of a word
    [下, 'くだ', 'さい', 'くだ.さる', 'kun', true], // 下さい
    [合, 'あ', 'わせ', 'あ.わせる', 'kun'], // 組み合わせ
    [合, 'あい', '', '-あい', 'kun'], // 場合: あい- is a prefix and loses a point at the end
    [居, 'い', '間', 'い.る', 'kun', true], // 居間: -い loses a point at the start
  ])('%#: %j in context', (kanji, rt, following, kanjiReading, readingType, atStart = false) => {
    expect(matchReading(kanji, rt, following, atStart)).toEqual({ kanjiReading, readingType });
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

  it('links sentences to words, preferring lines in the length band, and only when the surface form occurs', () => {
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
    // The id is the second number of #ID=x_y.
    // The 13-character line (in the 8-30 band) comes before the 5-character one, checked or not.
    expect(sentenceWords.map((sw) => sw.sentenceId)).toEqual([2, 4]);
    expect(sentences.map((s) => s.id).sort()).toEqual([2, 4]);
  });

  it('counts every line for usage but stores neither violence nor a near-duplicate', () => {
    const word = { id: 100, entSeq: 1, word: '学校', reading: 'がっこう', rank: 1 };
    const corpus = [
      'A: 彼は学校で殺された。\tHe was killed at school.#ID=1_1',
      'B: 学校',
      'A: 私は毎日学校へ行きます。\tI go to school every day.#ID=2_2',
      'B: 学校',
      'A: 私は毎日学校へ行きますよ。\tI go to school every day, you know.#ID=3_3',
      'B: 学校',
    ].join('\n');
    const { sentences, usage, stats } = parseTanakaCorpus(corpus, [word]);
    expect(usage.get(100)).toBe(3);
    expect(stats.violence).toBe(1);
    expect(stats.duplicates).toBe(1);
    // Line 1 is filtered; lines 2 and 3 differ by a final よ, so one is kept (the shorter of the same quality).
    expect(sentences.map((s) => s.id)).toEqual([2]);
    expect(sentences[0]).toMatchObject({ quality: expect.any(Number), flags: expect.any(Number) });
  });

  it('keeps 12 sentences for a word at N5-N4 by its own level and 4 for the rest', () => {
    const easy = { id: 100, entSeq: 1, word: '学校', reading: 'がっこう', rank: 1, vocabJlpt: 5 };
    const other = { id: 200, entSeq: 2, word: '学者', reading: 'がくしゃ', rank: 1, vocabJlpt: 2 };
    const lines = (n, make, tag) =>
      Array.from({ length: n }, (_, k) => [`A: ${make(k)}\tYesterday number ${k} came.#ID=${tag + k}_${tag + k}`, `B: ${tag === 100 ? '学校' : '学者'}`]).flat();
    const corpus = [
      ...lines(15, (k) => `昨日とても学校に${k}人来ました。`, 100),
      ...lines(6, (k) => `昨日とても学者に${k}回会いました。`, 200),
    ].join('\n');
    const { sentenceWords } = parseTanakaCorpus(corpus, [easy, other]);
    expect(sentenceWords.filter((sw) => sw.wordId === 100)).toHaveLength(12);
    expect(sentenceWords.filter((sw) => sw.wordId === 200)).toHaveLength(4);
  });

  it('keys a sentence on its own number, not the one shared by sentences with the same English', () => {
    const words = [
      { id: 100, entSeq: 1, word: '買う', reading: 'かう', rank: 1 },
      { id: 200, entSeq: 2, word: '侮辱', reading: 'ぶじょく', rank: 1 },
    ];
    const corpus = [
      'A: 彼は私を絶えず侮辱して怒らせた。\tHis constant insults aroused my anger.#ID=283963_105539',
      'B: 侮辱{侮辱して}~',
      'A: 彼が絶えず侮辱したので私の怒りをかった。\tHis constant insults aroused my anger.#ID=283963_119699',
      'B: 買う{かった}~',
    ].join('\n');
    const { sentences, sentenceWords } = parseTanakaCorpus(corpus, words);
    expect(sentences.map((s) => s.id).sort()).toEqual([105539, 119699]);
    const text = new Map(sentences.map((s) => [s.id, s.japanese]));
    expect(sentenceWords).toEqual(
      expect.arrayContaining([
        { sentenceId: 105539, wordId: 200, surface: '侮辱して' },
        { sentenceId: 119699, wordId: 100, surface: 'かった' },
      ]),
    );
    for (const sw of sentenceWords) expect(text.get(sw.sentenceId)).toContain(sw.surface);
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

describe('JMdict words', () => {
  const { conjugationCode, parseJmdictWords } = require('../jmdict');
  const entry = (seq, kanji, readings, senses) => `<entry><ent_seq>${seq}</ent_seq>${kanji}${readings}${senses}</entry>`;
  const xml = [
    // A common kanji spelling: listed as before, with its conjugation class.
    entry(
      1,
      '<k_ele><keb>開く</keb><ke_pri>ichi1</ke_pri></k_ele>',
      '<r_ele><reb>あく</reb><re_pri>ichi1</re_pri></r_ele>',
      '<sense><pos>&v5k;</pos><pos>&vi;</pos><gloss>to open</gloss></sense>',
    ),
    // No common kanji spelling, usually kana: a kana-only word.
    entry(
      2,
      '<k_ele><keb>為る</keb></k_ele>',
      '<r_ele><reb>する</reb><re_pri>ichi1</re_pri></r_ele>',
      '<sense><pos>&vs-i;</pos><misc>&uk;</misc><gloss>to do</gloss></sense>',
    ),
    // No kanji at all.
    entry(3, '', '<r_ele><reb>しんどい</reb><re_pri>spec1</re_pri></r_ele>', '<sense><pos>&adj-i;</pos><gloss>tired</gloss></sense>'),
    // Usually written with its (uncommon) kanji: skipped.
    entry(
      4,
      '<k_ele><keb>擽る</keb></k_ele>',
      '<r_ele><reb>くすぐる</reb><re_pri>spec2</re_pri></r_ele>',
      '<sense><pos>&v5r;</pos><gloss>to tickle</gloss></sense>',
    ),
    // Kana-only grammar pieces and other words are kept; grammar pieces get no conjugation class.
    entry(5, '', '<r_ele><reb>らしい</reb><re_pri>spec1</re_pri></r_ele>', '<sense><pos>&adj-i;</pos><pos>&suf;</pos><gloss>seeming</gloss></sense>'),
    entry(6, '', '<r_ele><reb>ちょっと</reb><re_pri>ichi1</re_pri></r_ele>', '<sense><pos>&adv;</pos><gloss>a little</gloss></sense>'),
    entry(7, '', '<r_ele><reb>テレビ</reb><re_pri>gai1</re_pri></r_ele>', '<sense><pos>&n;</pos><gloss>television</gloss></sense>'),
    // Not ranked by JMdict, but used in the example corpus: a less common word, with its usable spelling.
    entry(
      8,
      '<k_ele><keb>開閉</keb><ke_inf>&oK;</ke_inf></k_ele><k_ele><keb>開け閉め</keb></k_ele>',
      '<r_ele><reb>あけしめ</reb></r_ele>',
      '<sense><pos>&n;</pos><gloss>opening and shutting</gloss></sense>',
    ),
    // Neither ranked nor used: left out.
    entry(9, '<k_ele><keb>開開</keb></k_ele>', '<r_ele><reb>かいかい</reb></r_ele>', '<sense><pos>&n;</pos><gloss>x</gloss></sense>'),
  ].join('\n');
  const words = parseJmdictWords(xml, (ch) => ch === '開', new Map([['開け閉め', 3]]));
  const common = words.filter((w) => w.common);

  it('adds one less common word per ranked or corpus-used entry, avoiding irregular spellings', () => {
    expect(words.filter((w) => !w.common).map((w) => [w.id, w.word, w.reading, w.rank])).toEqual([
      [499, 'くすぐる', 'くすぐる', 50], // ranked, but its kanji is not one the app has
      [801, '開け閉め', 'あけしめ', 50],
    ]);
    expect(words.find((w) => w.id === 801).forms).toEqual(['開閉', '開け閉め', 'あけしめ']);
  });

  it('adds common words written in kana, with id ent_seq * 100 + 99', () => {
    expect(common.map((w) => [w.id, w.word, w.conjugation])).toEqual([
      [100, '開く', 'v5k'],
      [299, 'する', 'vs-i'],
      [399, 'しんどい', 'adj-i'],
      [599, 'らしい', null],
      [699, 'ちょっと', null],
      [799, 'テレビ', null],
    ]);
  });

  it('picks the conjugation class from the first sense, verbs and adjectives before する nouns', () => {
    const senses = (...pos) => [{ pos, glosses: ['x'], misc: [] }];
    expect(conjugationCode(senses('n', 'vs', 'vt'))).toBe('vs');
    expect(conjugationCode(senses('adj-na', 'n', 'vs'))).toBe('adj-na');
    expect(conjugationCode(senses('v1', 'vt'))).toBe('v1');
    expect(conjugationCode(senses('adj-ix'))).toBe('adj-ix');
    expect(conjugationCode(senses('n'))).toBeNull();
  });
});

describe('verb pairs', () => {
  const { buildVerbPairs, kunreiRomaji, leadingKanji } = require('../verbPairs');
  let nextId = 1;
  const verb = (word, reading, conjugation, transitivity) => ({
    id: nextId++,
    word,
    reading,
    conjugation,
    senses: [{ pos: [conjugation, transitivity] }],
  });
  const verbs = [
    verb('開く', 'あく', 'v5k', 'vi'),
    verb('開ける', 'あける', 'v1', 'vt'),
    verb('壊れる', 'こわれる', 'v1', 'vi'),
    verb('壊す', 'こわす', 'v5s', 'vt'),
    verb('出る', 'でる', 'v1', 'vi'),
    verb('出す', 'だす', 'v5s', 'vt'),
    verb('変わる', 'かわる', 'v5r', 'vi'),
    verb('変える', 'かえる', 'v1', 'vt'),
    verb('消える', 'きえる', 'v1', 'vi'),
    verb('消す', 'けす', 'v5s', 'vt'),
    // Same kanji, both transitive: not a pair.
    verb('見る', 'みる', 'v1', 'vt'),
    verb('見せる', 'みせる', 'v1', 'vt'),
    // Same reading pattern, different kanji: not a pair.
    verb('明く', 'あく', 'v5k', 'vi'),
  ];
  const byId = new Map(verbs.map((v) => [v.id, v.word]));
  const pairs = buildVerbPairs(verbs).map((p) => `${byId.get(p.intransitiveId)}↔${byId.get(p.transitiveId)}`);

  it('pairs intransitive and transitive verbs written with the same kanji', () => {
    expect(pairs).toEqual(['開く↔開ける', '壊れる↔壊す', '出る↔出す', '変わる↔変える', '消える↔消す']);
  });

  it('romanizes readings in Kunrei style', () => {
    expect(kunreiRomaji('たつ')).toBe('tatu');
    expect(kunreiRomaji('きって')).toBe('kitte');
    expect(kunreiRomaji('しゃべる')).toBe('syaberu');
    expect(kunreiRomaji('カタ')).toBeNull();
  });

  it('takes the leading kanji run', () => {
    expect(leadingKanji('片付ける')).toBe('片付');
    expect(leadingKanji('する')).toBe('');
  });
});

describe('conjugation class from later senses', () => {
  const { conjugationCode } = require('../jmdict');
  const s = (...pos) => ({ pos, glosses: ['x'], misc: [] });

  it('takes a な-adjective use from a later sense, but not for adverbs', () => {
    expect(conjugationCode([s('n'), s('n'), s('adj-na')])).toBe('adj-na'); // 暇
    expect(conjugationCode([s('adv'), s('adj-na')])).toBeNull(); // 余り
    expect(conjugationCode([s('n'), s('vs')])).toBeNull(); // a later する use doesn't count
  });
});

describe('core vocabulary', () => {
  const { buildCoreRanks } = require('../core');
  const w = (id, word, usage, pos = ['n']) => ({ id, entSeq: Math.floor(id / 100), word, usage, rank: 30, senses: [{ pos }] });

  it('ranks the most used words, one spelling per entry, leaving out grammar', () => {
    const ranks = buildCoreRanks(
      [
        w(100, '分かる', 50, ['v5r']),
        w(101, '解る', 5, ['v5r']), // another spelling of the same entry
        w(200, '学校', 80),
        w(300, 'は', 900, ['prt']),
        w(400, 'ですか', 300, ['exp']),
        w(500, 'ね', 400, ['int']), // a single kana
        w(600, '珍品', 0),
      ],
      10,
    );
    expect([...ranks]).toEqual([
      [200, 1],
      [100, 2],
    ]);
  });
});
