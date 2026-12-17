import * as deinflection from '@/utils/deinflect';
import { breakDownSentence, breakdownTerms, type LookupCache } from '@/utils/sentence';
import type { Word } from '@/types/kanji';

/**
 * The words the breakdown asks the dictionary about (`breakdownTerms`, the fetch step in services/db/breakdown.ts) must cover
 * every term the candidate step then looks up (`breakDownSentence`'s `lookup`): a term missed by the fetch is a word the
 * breakdown silently cannot find. Checked over lines of every kind of rule, with and without a lexicon.
 */

const LINES = [
  // Plain, inflected, casual and Kansai forms.
  '宿題をやった', '食べさせられたくなかった', '勉強しています', '分かんない', '見れない', '思わん', '知らん', '分かんの', '何すんの', '行ってらっしゃい', 'してらっしゃる',
  'そうやったんや', 'ほんまやったら', '書かへん', '行かはる', '持ってく', '待ってっから', '行こか', '書かして', 'しよんねん', '見よる', '痛えな', 'わりいな', 'うるせえ',
  '言ったって仕方ない', '名もなき花', '近う寄れ', '見りゃ分かる', '食いてえ', '暗っ', 'すごっ',
  // Spoken endings.
  '誰選ぶんや', '怒るん？', '頭ん中', '嫌やな', '行くわ', 'いいべ',
  // Emphasis, waves and long marks.
  'なーい', '危なーい', 'いっつも', 'どーして', 'ちょっとぉ', 'おおーっ', '最っ高', 'え～っと', 'サプラ～イズ', 'へえ～', '気い', '目え',
  // Katakana: names, speech, mimetic words.
  'オカン', 'オトンとオカン', 'ナニイッテルンダ', 'ヲ殺ス', 'ウッソ', 'ヤバーい', 'コリッコリ', 'パッて', 'フラッと', 'ガンッて', 'ワンタン', 'テレビ', 'つけっぱ',
  // Noun + する, and several kinds at once.
  '勉強する', '勉強しろ', '心配だった', '日本語を勉強しています。', '昨日、友達と映画を見に行った。',
];

const WORDS: [string, string, string | null][] = [
  ['宿題', 'しゅくだい', null], ['勉強', 'べんきょう', 'vs'], ['心配', 'しんぱい', 'vs'], ['やる', 'やる', 'v5r'], ['食べる', 'たべる', 'v1'], ['分かる', 'わかる', 'v5r'], ['見る', 'みる', 'v1'],
  ['言う', 'いう', 'v5u'], ['行く', 'いく', 'v5k-s'], ['書く', 'かく', 'v5k'], ['お母さん', 'おかあさん', null], ['何', 'なに', null], ['嘘', 'うそ', null], ['気', 'き', null],
];
const lexicon: Word[] = WORDS.map(([word, reading, conjugation], at) => ({
  id: at + 1,
  word,
  reading,
  furigana: [],
  senses: [{ pos: conjugation ? [conjugation] : ['n'], glosses: [word], misc: [] }],
  meaning: word,
  jlpt: null,
  vocabJlpt: null,
  rank: 0,
  conjugation,
  usage: 10,
  pitch: [],
  common: true,
})) as unknown as Word[];

/** The terms the candidate step looks up in a line, with the lexicon given (none: every lookup finds nothing). */
function lookedUp(line: string, words: Word[]): Set<string> {
  const asked = new Set<string>();
  breakDownSentence(line, (term) => {
    asked.add(term);
    return words.filter((w) => w.word === term || w.reading === term);
  });
  return asked;
}

describe('the words to fetch cover the words looked up', () => {
  it.each(LINES)('%s', (line) => {
    const fetched = new Set(breakdownTerms(line));
    for (const words of [[], lexicon]) {
      const missed = [...lookedUp(line, words)].filter((term) => !fetched.has(term));
      expect(missed).toEqual([]);
    }
  });

  it('asks about a text only once whatever the line (the list has no repeats)', () => {
    for (const line of LINES) expect(breakdownTerms(line)).toEqual([...new Set(breakdownTerms(line))]);
  });

  it('deinflects a text once for the fetch and the breakdown that share a cache', () => {
    const spy = jest.spyOn(deinflection, 'deinflect');
    try {
      for (const line of LINES) {
        const cache: LookupCache = new Map();
        spy.mockClear();
        breakdownTerms(line, cache);
        breakDownSentence(line, () => [], undefined, undefined, undefined, undefined, cache);
        const asked = spy.mock.calls.map(([text]) => text);
        // Every text once, though the fetch and the breakdown (and its second pass over katakana) each ask for it.
        expect(asked.length).toBe(new Set(asked).size);
        spy.mockClear();
        breakDownSentence(line, () => [], undefined, undefined, undefined, undefined, cache);
        expect(spy).not.toHaveBeenCalled();
      }
    } finally {
      spy.mockRestore();
    }
  });
});
