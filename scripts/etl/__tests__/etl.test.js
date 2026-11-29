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
      <Form writtenForm="あんか" script="hira" />
      <Sense id="s3" synset="cheap" />
    </LexicalEntry>
    <LexicalEntry id="e3">
      <Lemma writtenForm="平和" partOfSpeech="n" />
      <Form writtenForm="へいわ" script="hira" />
      <Sense id="s4" synset="calm" />
    </LexicalEntry>
    <LexicalEntry id="e4">
      <Lemma writtenForm="高価" partOfSpeech="a" />
      <Form writtenForm="こうか" script="hira" />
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
      <Form writtenForm="おそい" script="hira" />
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
    conjugation: pos.find((p) => /^(adj-|v)/.test(p)) ?? null,
    rank,
  });
  const words = [
    word(1, '安い', 'やすい', [['cheap', 'inexpensive'], ['calm', 'peaceful']], ['adj-i']),
    word(2, '安価', 'あんか', [['low price', 'cheap']], ['adj-na']),
    word(3, '平和', 'へいわ', [['peace', 'calm']], ['adj-na', 'n']),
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
    const fastEntry = wordnet.entries.find((e) => e.spellings.has('早い'));
    expect(fastEntry.readings).toEqual(new Set(['はやい'])); // ハヤイ as hiragana
    expect(fastEntry.spellings.has('ハヤイ')).toBe(false); // kana forms are readings, not spellings
    const fast = word(6, '早い', 'はやい', [['fast']], ['adj-i']);
    const slow = word(7, '遅い', 'おそい', [['slow']], ['adj-i']);
    const { relations } = buildWordRelations([fast, slow], wordnet, new Map());
    expect(relations).toContainEqual({ wordId: 6, meaning: 0, kind: 'antonym', relatedId: 7, position: 0 });
    expect(relations).toContainEqual({ wordId: 7, meaning: 0, kind: 'antonym', relatedId: 6, position: 0 });
  });

  it('makes antonyms mutual when WordNet links only one side', () => {
    expect(parseWordnet(xml).synsets.get('dear').antonyms).toEqual(['cheap']);
  });

  it('skips nouns and homographs with a different reading', () => {
    const noun = word(3, '平和', 'へいわ', [['peace', 'calm']], ['n']);
    const withNoun = [...words.filter((w) => w.id !== 3), noun];
    const { meanings, relations } = buildWordRelations(withNoun, parseWordnet(xml), parseCili(ttl));
    expect(meanings.some((m) => m.wordId === 3)).toBe(false); // a noun gets no relations
    expect(relations.some((r) => r.relatedId === 3)).toBe(false); // and is no one's synonym
    expect(meanings.some((m) => m.wordId === 5)).toBe(false); // 上手 read うわて in WordNet
  });

  it('matches a word only through an entry with its reading', () => {
    // 安価 is in the "cheap" synset, but without a reading the entry matches no word.
    const bare = xml.replace('<Form writtenForm="あんか" script="hira" />', '');
    const { relations } = buildWordRelations(words, parseWordnet(bare), parseCili(ttl));
    expect(relations.some((r) => r.relatedId === 2 || r.wordId === 2)).toBe(false);
  });

  it('finds a word written in kana through the kanji spelling of its entry', () => {
    const kana = { ...word(1, 'やすい', 'やすい', [['cheap']], ['adj-i']), otherSpellings: ['安い'] };
    const { relations } = buildWordRelations([kana, words[1], words[3]], parseWordnet(xml), parseCili(ttl));
    expect(relations).toContainEqual({ wordId: 1, meaning: 0, kind: 'antonym', relatedId: 4, position: 0 });
  });
});

describe('wordnet relation order and mutual antonyms', () => {
  const { buildWordRelations, byUsefulness, parseWordnet } = require('../wordnet');
  const entry = (id, spelling, reading, ...synsets) =>
    `<LexicalEntry id="${id}"><Lemma writtenForm="${spelling}" partOfSpeech="a" />` +
    `<Form writtenForm="${reading}" script="hira" />` +
    synsets.map((s, i) => `<Sense id="${id}-${i}" synset="${s}" />`).join('') +
    '</LexicalEntry>';
  const synset = (id, ...antonyms) =>
    `<Synset id="${id}" ili=""><Definition>${id}</Definition>` +
    antonyms.map((a) => `<SynsetRelation target="${a}" relType="antonym" />`).join('') +
    '</Synset>';
  const word = (id, spelling, reading, usage, gloss, conjugation = 'adj-i') => ({
    id,
    word: spelling,
    reading,
    senses: [{ pos: [conjugation ?? 'n'], glosses: [gloss] }],
    conjugation,
    rank: 1,
    usage,
    learnRank: id,
  });

  it('orders by usage, then the learner ranking, then the JMdict bucket', () => {
    const a = { id: 1, rank: 5, usage: 10, learnRank: 9 };
    const b = { id: 2, rank: 1, usage: 2, learnRank: 1 };
    const c = { id: 3, rank: 1, usage: 2, learnRank: 4 };
    expect([c, b, a].sort(byUsefulness).map((w) => w.id)).toEqual([1, 2, 3]);
  });

  it('lists the most used synonyms first and leaves out words of another class', () => {
    const xml = [
      entry('e1', '新しい', 'あたらしい', 'new'),
      entry('e2', '新規', 'しんき', 'new'),
      entry('e3', '新た', 'あらた', 'new'),
      entry('e4', '初', 'はつ', 'new'),
      synset('new'),
    ].join('\n');
    const words = [
      word(1, '新しい', 'あたらしい', 300, 'new'),
      word(2, '新規', 'しんき', 2, 'new', 'adj-na'),
      word(3, '新た', 'あらた', 43, 'new', 'adj-na'),
      word(4, '初', 'はつ', 50, 'new', null), // a noun
    ];
    const { relations } = buildWordRelations(words, parseWordnet(xml), new Map());
    expect(relations.filter((r) => r.wordId === 1).map((r) => r.relatedId)).toEqual([3, 2]);
  });

  it('makes antonyms mutual between words even when the cap would cut the reverse', () => {
    // 古い's "old" meaning has five opposites: the four most used are kept (新しい first), and each lists 古い back.
    const xml = [
      entry('e1', '古い', 'ふるい', 'old'),
      entry('e2', '新しい', 'あたらしい', 'new'),
      entry('e3', '新た', 'あらた', 'new'),
      entry('e4', '新鮮', 'しんせん', 'new'),
      entry('e5', '新規', 'しんき', 'new'),
      entry('e6', '清新', 'せいしん', 'new'),
      synset('old', 'new'),
      synset('new'),
    ].join('\n');
    const words = [
      word(1, '古い', 'ふるい', 200, 'old'),
      word(3, '新た', 'あらた', 43, 'new', 'adj-na'),
      word(4, '新鮮', 'しんせん', 46, 'new', 'adj-na'),
      word(5, '新規', 'しんき', 2, 'new', 'adj-na'),
      word(6, '清新', 'せいしん', 1, 'new', 'adj-na'),
      word(2, '新しい', 'あたらしい', 300, 'new'),
    ];
    const { relations } = buildWordRelations(words, parseWordnet(xml), new Map());
    const antonyms = relations.filter((r) => r.kind === 'antonym');
    expect(antonyms.filter((r) => r.wordId === 1).map((r) => r.relatedId)).toEqual([2, 4, 3, 5]);
    for (const r of antonyms) {
      expect(antonyms).toContainEqual(expect.objectContaining({ wordId: r.relatedId, relatedId: r.wordId }));
    }
    expect(antonyms.some((r) => r.wordId === 6 || r.relatedId === 6)).toBe(false);
  });

  it('lets a more useful opposite displace the least useful one, which then drops the word too', () => {
    // 高い's "dear" meaning lists four opposites by usage; 安い, linked from its own "cheap" meaning only, is the
    // most used: it takes a place, and the least used opposite and 高い stop listing each other.
    const xml = [
      entry('e1', '高い', 'たかい', 'dear'),
      entry('e2', '格安', 'かくやす', 'cheap'),
      entry('e3', '安価', 'あんか', 'cheap'),
      entry('e4', '廉価', 'れんか', 'cheap'),
      entry('e5', '安上がり', 'やすあがり', 'cheap'),
      entry('e6', '安い', 'やすい', 'cheap2'),
      synset('dear', 'cheap'),
      synset('cheap'),
      synset('cheap2', 'dear'),
    ].join('\n');
    const words = [
      word(1, '高い', 'たかい', 500, 'expensive'),
      word(2, '格安', 'かくやす', 9, 'cheap', 'adj-na'),
      word(3, '安価', 'あんか', 8, 'cheap', 'adj-na'),
      word(4, '廉価', 'れんか', 2, 'cheap', 'adj-na'),
      word(5, '安上がり', 'やすあがり', 7, 'cheap', 'adj-na'),
      word(6, '安い', 'やすい', 400, 'cheap'),
    ];
    const { relations } = buildWordRelations(words, parseWordnet(xml), new Map());
    const antonyms = relations.filter((r) => r.kind === 'antonym');
    expect(antonyms.filter((r) => r.wordId === 1).map((r) => r.relatedId)).toEqual([6, 2, 3, 5]);
    expect(antonyms.filter((r) => r.wordId === 6).map((r) => r.relatedId)).toEqual([1]);
    expect(antonyms.some((r) => r.wordId === 4 || r.relatedId === 4)).toBe(false);
  });

  it('adds the opposite meaning to a word that did not show it', () => {
    // 遅い's own synsets rank "late" first; 早い's "fast" lists 遅い, so 遅い lists 早い in its "slow" meaning.
    const xml = [
      entry('e1', '早い', 'はやい', 'fast'),
      entry('e2', '遅い', 'おそい', 'late', 'slow'),
      entry('e3', '鈍い', 'のろい', 'slow'),
      entry('e4', '遅め', 'おそめ', 'late'),
      synset('fast', 'slow'),
      synset('slow'),
      synset('late'),
    ].join('\n');
    const words = [
      word(1, '早い', 'はやい', 100, 'fast'),
      word(2, '遅い', 'おそい', 80, 'late'),
      word(3, '鈍い', 'のろい', 5, 'slow'),
      word(4, '遅め', 'おそめ', 3, 'late', 'adj-na'),
    ];
    const { relations } = buildWordRelations(words, parseWordnet(xml), new Map());
    expect(relations).toContainEqual(expect.objectContaining({ wordId: 1, kind: 'antonym', relatedId: 2 }));
    expect(relations).toContainEqual(expect.objectContaining({ wordId: 2, kind: 'antonym', relatedId: 1 }));
    expect(relations).toContainEqual(expect.objectContaining({ wordId: 2, kind: 'synonym', relatedId: 4 })); // its own meaning stays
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
    // Its reading is marked common but its only kanji spelling is not one the app has: the kana word is common
    // (it was a less common word until the build kept the reading JMdict ranks).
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
    // Ranked by JMdict, but not common (news2), and its kanji is not one the app has: a less common kana word.
    entry(
      10,
      '<k_ele><keb>擽る</keb></k_ele>',
      '<r_ele><reb>くすぐす</reb><re_pri>news2</re_pri></r_ele>',
      '<sense><pos>&v5r;</pos><gloss>x</gloss></sense>',
    ),
    // A: every kanji spelling is search-only (いけない), the reading is common: the kana word is common.
    entry(
      20,
      '<k_ele><keb>開けない</keb><ke_inf>&sK;</ke_inf></k_ele>',
      '<r_ele><reb>あけない</reb><re_pri>ichi1</re_pri></r_ele>',
      '<sense><pos>&exp;</pos><pos>&adj-i;</pos><gloss>no good</gloss></sense>',
    ),
    // B: the common kanji spelling uses a kanji the app lacks (嘘), so no kanji word is kept: the kana word is common.
    entry(
      21,
      '<k_ele><keb>嘘</keb><ke_pri>ichi1</ke_pri></k_ele>',
      '<r_ele><reb>うそ</reb><re_pri>ichi1</re_pri></r_ele>',
      '<sense><pos>&n;</pos><gloss>lie</gloss></sense>',
    ),
    // C: only an uncommon kanji spelling, the reading is common: that word is common, under the id it already had.
    entry(
      22,
      '<k_ele><keb>開き</keb></k_ele>',
      '<r_ele><reb>ひらき</reb><re_pri>spec1</re_pri></r_ele>',
      '<sense><pos>&n;</pos><gloss>opening</gloss></sense>',
    ),
    // C, the spelling read otherwise than the common reading: the kana word is common, the spelling's row stays as it was.
    entry(
      23,
      '<k_ele><keb>開派</keb></k_ele>',
      '<r_ele><reb>かいは</reb></r_ele><r_ele><reb>カイハ</reb><re_pri>spec1</re_pri></r_ele>',
      '<sense><pos>&n;</pos><gloss>x</gloss></sense>',
    ),
    // A common kanji spelling and a common reading: one word, no kana duplicate.
    entry(
      24,
      '<k_ele><keb>開ける</keb><ke_pri>ichi1</ke_pri></k_ele>',
      '<r_ele><reb>ひらける</reb><re_pri>ichi1</re_pri></r_ele>',
      '<sense><pos>&v1;</pos><gloss>x</gloss></sense>',
    ),
  ].join('\n');
  const words = parseJmdictWords(xml, (ch) => ch === '開', new Map([['開け閉め', 3]]));
  const common = words.filter((w) => w.common);

  it('adds one less common word per ranked or corpus-used entry, avoiding irregular spellings', () => {
    expect(words.filter((w) => !w.common).map((w) => [w.id, w.word, w.reading, w.rank])).toEqual([
      [801, '開け閉め', 'あけしめ', 50],
      [1099, 'くすぐす', 'くすぐす', 50], // ranked, but not common, and its kanji is not one the app has
      [2300, '開派', 'かいは', 50], // read otherwise than the common reading: stays as it was
    ]);
    expect(words.find((w) => w.id === 801).forms).toEqual(['開閉', '開け閉め', 'あけしめ']);
  });

  it('adds unranked, unused words that inflect or attach, and spoken nouns with kana in them', () => {
    const open = [
      // A verb: kept without rank, corpus count or accent.
      entry(10, '<k_ele><keb>開き合う</keb></k_ele>', '<r_ele><reb>ひらきあう</reb></r_ele>', '<sense><pos>&v5u;</pos><gloss>x</gloss></sense>'),
      // A noun with kana in it that Kanjium lists: kept; the same not listed: left out.
      entry(11, '<k_ele><keb>開け口</keb></k_ele>', '<r_ele><reb>あけぐち</reb></r_ele>', '<sense><pos>&n;</pos><gloss>x</gloss></sense>'),
      entry(12, '<k_ele><keb>開け場</keb></k_ele>', '<r_ele><reb>あけば</reb></r_ele>', '<sense><pos>&n;</pos><gloss>x</gloss></sense>'),
      // A noun all in the app's kanji, though listed: left out (the breakdown splits it into kanji words).
      entry(13, '<k_ele><keb>開開開</keb></k_ele>', '<r_ele><reb>かいかいかい</reb></r_ele>', '<sense><pos>&n;</pos><gloss>x</gloss></sense>'),
      // A noun with a kanji the app doesn't have, listed: kept.
      entry(14, '<k_ele><keb>開縷</keb></k_ele>', '<r_ele><reb>かいる</reb></r_ele>', '<sense><pos>&n;</pos><gloss>x</gloss></sense>'),
      // An expression and an archaic verb: left out.
      entry(15, '<k_ele><keb>開けが有る</keb></k_ele>', '<r_ele><reb>あけがある</reb></r_ele>', '<sense><pos>&exp;</pos><pos>&v5r-i;</pos><gloss>x</gloss></sense>'),
      entry(16, '<k_ele><keb>開く</keb></k_ele>', '<r_ele><reb>ひらく</reb></r_ele>', '<sense><pos>&v4k;</pos><pos>&v5k;</pos><misc>&arch;</misc><gloss>x</gloss></sense>'),
    ].join('\n');
    const accents = new Set(['開け口', '開開開', '開縷']);
    const kept = parseJmdictWords(open, (ch) => ch === '開', new Map(), new Map(), accents);
    expect(kept.map((w) => [w.id, w.word, w.common])).toEqual([
      [1000, '開き合う', false],
      [1100, '開け口', false],
      [1400, '開縷', false],
    ]);
  });

  it('adds common words written in kana, with id ent_seq * 100 + 99', () => {
    expect(common.map((w) => [w.id, w.word, w.conjugation])).toEqual([
      [100, '開く', 'v5k'],
      [299, 'する', 'vs-i'],
      [399, 'しんどい', 'adj-i'],
      [499, 'くすぐる', 'v5r'],
      [599, 'らしい', null],
      [699, 'ちょっと', null],
      [799, 'テレビ', null],
      [2099, 'あけない', null],
      [2199, 'うそ', null],
      [2200, '開き', null],
      [2399, 'カイハ', null],
      [2400, '開ける', 'v1'],
    ]);
  });

  it('keeps the kana word common when no kanji spelling of its entry is a common word', () => {
    const entryWords = (seq) => words.filter((w) => w.entSeq === seq).map((w) => [w.id, w.word, w.common]);
    expect(entryWords(4)).toEqual([[499, 'くすぐる', true]]); // the kanji is not one the app has
    expect(entryWords(20)).toEqual([[2099, 'あけない', true]]); // A: search-only spellings
    expect(entryWords(21)).toEqual([[2199, 'うそ', true]]); // B: a common spelling in a kanji the app lacks
    expect(entryWords(22)).toEqual([[2200, '開き', true]]); // C: uncommon spelling, common reading, its own id
    expect(entryWords(23)).toEqual([
      [2399, 'カイハ', true],
      [2300, '開派', false],
    ]); // C: the spelling is read otherwise, so its row stays as it was
    expect(entryWords(24)).toEqual([[2400, '開ける', true]]); // a common kanji spelling: no kana duplicate
  });

  it('picks the conjugation class from the first sense, verbs and adjectives before する nouns', () => {
    const senses = (...pos) => [{ pos, glosses: ['x'], misc: [] }];
    expect(conjugationCode(senses('n', 'vs', 'vt'))).toBe('vs');
    expect(conjugationCode(senses('adj-na', 'n', 'vs'))).toBe('adj-na');
    expect(conjugationCode(senses('v1', 'vt'))).toBe('v1');
    expect(conjugationCode(senses('adj-ix'))).toBe('adj-ix');
    expect(conjugationCode(senses('n'))).toBeNull();
  });

  it("gives a prefix or suffix no な-adjective or する class, but keeps a verb's", () => {
    const senses = (...pos) => [{ pos, glosses: ['x'], misc: [] }];
    expect(conjugationCode(senses('pref', 'adj-na', 'n'))).toBeNull(); // 大 だい
    expect(conjugationCode(senses('suf', 'adj-na'))).toBeNull(); // 的
    expect(conjugationCode(senses('suf', 'v1'))).toBe('v1'); // 兼ねる: 書きかねる is undone
    expect(conjugationCode(senses('adj-na', 'suf'))).toBe('adj-na'); // 豊か
    expect(conjugationCode(senses('adj-no', 'adj-na', 'n', 'n-suf'))).toBe('adj-na'); // 同様
  });
});

describe('word forms', () => {
  const { buildWordForms, parseJmdictWords, readingRestrictions, readingSound } = require('../jmdict');
  const entry = (seq, kanji, readings) =>
    `<entry><ent_seq>${seq}</ent_seq>${kanji}${readings}<sense><pos>&n;</pos><gloss>x</gloss></sense></entry>`;
  const xml = [
    // One stored spelling; a variant spelling without a row; a reading restricted to that variant; a no-kanji reading.
    entry(
      30,
      '<k_ele><keb>開</keb><ke_pri>ichi1</ke_pri></k_ele><k_ele><keb>閉</keb></k_ele>',
      '<r_ele><reb>ひらき</reb><re_pri>ichi1</re_pri></r_ele>' +
        '<r_ele><reb>あき</reb><re_restr>閉</re_restr></r_ele>' +
        '<r_ele><reb>カイ</reb><re_nokanji/></r_ele>',
    ),
    // Two stored spellings: the unrestricted reading goes to the main word, the restricted one to its own spelling.
    entry(
      31,
      '<k_ele><keb>開け</keb><ke_pri>ichi1</ke_pri></k_ele><k_ele><keb>閉け</keb><ke_pri>ichi1</ke_pri></k_ele>',
      '<r_ele><reb>あけ</reb></r_ele><r_ele><reb>しめ</reb><re_restr>閉け</re_restr><re_pri>ichi1</re_pri></r_ele>',
    ),
    // A kana-only word stands for every reading, restricted or not.
    entry(
      32,
      '<k_ele><keb>擽っ</keb></k_ele>',
      '<r_ele><reb>あっ</reb><re_pri>spec1</re_pri></r_ele>' +
        '<r_ele><reb>えっ</reb><re_restr>擽っ</re_restr></r_ele>' +
        '<r_ele><reb>アッ</reb><re_nokanji/></r_ele>',
    ),
    // No restrictions: every form goes to the word.
    entry(33, '<k_ele><keb>開閉</keb><ke_pri>ichi1</ke_pri></k_ele>', '<r_ele><reb>かいへい</reb><re_pri>ichi1</re_pri></r_ele><r_ele><reb>あけしめ</reb></r_ele>'),
    // A no-kanji reading that is another reading in katakana stands for the spelling (ダメ for 駄目).
    entry(34, '<k_ele><keb>開め</keb><ke_pri>ichi1</ke_pri></k_ele>', '<r_ele><reb>だめ</reb><re_pri>ichi1</re_pri></r_ele><r_ele><reb>ダメ</reb><re_nokanji/></r_ele>'),
  ].join('\n');
  const words = parseJmdictWords(xml, (ch) => ch === '開' || ch === '閉');
  const forms = buildWordForms(words).map((f) => [f.form, f.wordId]);

  it('sends a reading only to a word whose spelling it reads, else to the kana-only word, else nowhere', () => {
    expect(words.map((w) => [w.id, w.word, w.reading])).toEqual([
      [3000, '開', 'ひらき'],
      [3100, '開け', 'あけ'],
      [3101, '閉け', 'しめ'],
      [3299, 'あっ', 'あっ'],
      [3300, '開閉', 'かいへい'],
      [3400, '開め', 'だめ'],
    ]);
    expect(forms).toEqual([
      ['開', 3000],
      ['閉', 3000], // a variant spelling: to the word it shares ひらき with
      ['ひらき', 3000], // あき (read only as 閉) and カイ (no kanji) are left out: no kana-only word
      ['開け', 3100],
      ['閉け', 3101],
      ['あけ', 3100],
      ['しめ', 3101], // not the main word 開け: しめ reads only 閉け
      ['擽っ', 3299],
      ['あっ', 3299],
      ['えっ', 3299],
      ['アッ', 3299],
      ['開閉', 3300],
      ['かいへい', 3300],
      ['あけしめ', 3300],
      ['開め', 3400],
      ['だめ', 3400],
      ['ダメ', 3400],
    ]);
  });

  it('hears a long vowel, a small vowel or づ written either way as the same reading, and nothing else', () => {
    const same = (a, b) => readingSound(a) === readingSound(b);
    expect([same('ケータイ', 'けいたい'), same('ビミョー', 'びみょう'), same('プーたろう', 'プータロー'), same('ウオール', 'ウォール'), same('すこしづつ', 'すこしずつ')]).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
    expect([same('が', 'え'), same('デムパ', 'でんぱ'), same('は', 'はね')]).toEqual([false, false, false]);
  });

  it('lists every reading of the entries that restrict one, from the XML, for the build check', () => {
    expect(readingRestrictions(xml).map((r) => [r.entSeq, r.reading, r.restr.join('/'), r.nokanji])).toEqual([
      [30, 'ひらき', '', false],
      [30, 'あき', '閉', false],
      [30, 'カイ', '', true],
      [31, 'あけ', '', false],
      [31, 'しめ', '閉け', false],
      [32, 'あっ', '', false],
      [32, 'えっ', '擽っ', false],
      [32, 'アッ', '', true],
      [34, 'だめ', '', false],
      [34, 'ダメ', '', true],
    ]);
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

  it('reads the first sense only', () => {
    expect(conjugationCode([s('n'), s('n'), s('adj-na')])).toBeNull(); // 神: "god", later "god-tier"
    expect(conjugationCode([s('adv'), s('adj-na')])).toBeNull(); // 余り
    expect(conjugationCode([s('n'), s('vs')])).toBeNull(); // a later する use doesn't count
  });

  it('takes a later な-adjective sense only when the corpus writes the word with な', () => {
    const { parseJmdictWords } = require('../jmdict');
    const noun = (seq, kanji, kana) =>
      `<entry><ent_seq>${seq}</ent_seq><k_ele><keb>${kanji}</keb><ke_pri>ichi1</ke_pri></k_ele>` +
      `<r_ele><reb>${kana}</reb><re_pri>ichi1</re_pri></r_ele>` +
      '<sense><pos>&n;</pos><gloss>x</gloss></sense><sense><pos>&adj-na;</pos><gloss>y</gloss></sense></entry>';
    const xml = [noun(1, '暇', 'ひま'), noun(2, '神', 'かみ')].join('\n');
    const words = parseJmdictWords(xml, () => true, new Map(), new Map([['暇', 11]]));
    expect(words.map((w) => [w.word, w.conjugation])).toEqual([
      ['暇', 'adj-na'], // 暇な時
      ['神', null],
    ]);
  });

  it('counts the index tokens written with な, leaving out the held-out sentences', () => {
    const { countAttributiveNa } = require('../sentences');
    const line = (n) => `A: 暇な時。\tWhen free.#ID=${n}_${n}\nB: 暇{暇な} 時`;
    // The 1st indexed sentence (of every 50) is held out.
    expect(countAttributiveNa([line(1), line(2), line(3)].join('\n') + '\n').get('暇')).toBe(2);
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
