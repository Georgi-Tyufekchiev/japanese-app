/**
 * @jest-environment node
 */
const { buildFuriganaSegments, matchReading, parseFurigana } = require('../furigana');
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
