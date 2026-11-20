import type { Word } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';

import {
  RECORD_WORDS,
  SPEAKING_WORDS,
  heardMatches,
  normalizeHeard,
  readingMatches,
  resultLabel,
  skippedResult,
  speakingSummary,
  speakingTally,
  unmetWords,
  type SpeakingResult,
} from '../speakingTest';

const KANA = /^[\p{Script=Hiragana}ー]+$/u;

describe('the speaking test words', () => {
  it('holds about 20 words and phrases, each with a hiragana reading', () => {
    expect(SPEAKING_WORDS.length).toBeGreaterThanOrEqual(36);
    expect(SPEAKING_WORDS.length).toBeLessThanOrEqual(44);
    expect(new Set(SPEAKING_WORDS.map((w) => w.text)).size).toBe(SPEAKING_WORDS.length);
    for (const word of SPEAKING_WORDS) expect(word.reading).toMatch(KANA);
  });

  it('mixes kanji words, kana words, ます verbs and short phrases', () => {
    expect(SPEAKING_WORDS.some((w) => /^\p{Script=Han}+$/u.test(w.text))).toBe(true);
    expect(SPEAKING_WORDS.some((w) => /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(w.text) && w.text.length <= 4)).toBe(true);
    expect(SPEAKING_WORDS.some((w) => w.text.endsWith('ます'))).toBe(true);
    expect(SPEAKING_WORDS.some((w) => w.text === '水をください')).toBe(true);
  });

  it('offers a few of them for recording', () => {
    expect(RECORD_WORDS.length).toBeGreaterThanOrEqual(3);
    expect(RECORD_WORDS.length).toBeLessThanOrEqual(6);
  });

  it('every word matches its own text and reading', () => {
    for (const word of SPEAKING_WORDS) {
      expect(heardMatches(word, word.text)).toBe(true);
      expect(heardMatches(word, word.reading)).toBe(true);
    }
  });
});

describe('heardMatches', () => {
  const word = (text: string) => SPEAKING_WORDS.find((w) => w.text === text)!;

  it('ignores punctuation, spaces, width and katakana', () => {
    expect(normalizeHeard('ミズ。')).toBe('みず');
    expect(heardMatches(word('水'), 'ミズ')).toBe(true);
    expect(heardMatches(word('これは何ですか'), 'これは何ですか？')).toBe(true);
    expect(heardMatches(word('水をください'), '水を ください。')).toBe(true);
    expect(heardMatches(word('テレビ'), 'ﾃﾚﾋﾞ')).toBe(true);
  });

  it('takes the accepted spellings and the alternatives', () => {
    expect(heardMatches(word('水をください'), '水を下さい')).toBe(true);
    expect(heardMatches(word('友達'), '友だち')).toBe(true);
    expect(heardMatches(word('駅'), '液', ['駅'])).toBe(true);
  });

  it('misses another word, a longer line and nothing at all', () => {
    expect(heardMatches(word('水'), '見ず知らず')).toBe(false);
    expect(heardMatches(word('本'), '日本')).toBe(false);
    expect(heardMatches(word('先生'), '')).toBe(false);
    expect(heardMatches(word('先生'), '。')).toBe(false);
  });
});

describe('readingMatches', () => {
  const word = (text: string) => SPEAKING_WORDS.find((w) => w.text === text)!;

  it('matches by sound, whatever the spelling', () => {
    expect(readingMatches(word('分かりません'), ['わかりません'])).toBe(true);
    expect(readingMatches(word('毎朝コーヒーを飲みます'), ['まいあさコーヒーをのみます。'])).toBe(true);
    expect(readingMatches(word('水'), ['みせ'])).toBe(false);
    expect(readingMatches(word('水'), [])).toBe(false);
  });
});

describe('the results', () => {
  const results: SpeakingResult[] = [
    { word: SPEAKING_WORDS[0], heard: 'みず', alternatives: ['水'], ms: 420, matched: true },
    { word: SPEAKING_WORDS[1], heard: '', alternatives: [], ms: 300, matched: false },
    { word: SPEAKING_WORDS[2], heard: null, alternatives: [], ms: null, matched: false, error: 'notOnDevice' },
  ];

  it('counts what was heard right', () => {
    expect(speakingTally(results)).toBe('1 of 3 heard right');
  });

  it('leaves skipped words out of the count and says how many', () => {
    const withSkip = [...results, skippedResult(SPEAKING_WORDS[3])];
    expect(speakingTally(withSkip)).toBe('1 of 3 heard right · 1 skipped');
    expect(resultLabel(withSkip[3])).toBe('skipped');
    expect(resultLabel({ ...results[0], byReading: true })).toBe('match (reading)');
    expect(speakingSummary({ engine: 'E', device: null, date: 'd', results: withSkip })).toContain('\n学生 → skipped\n');
  });

  it('writes plain text: engine, device, each word, heard and time', () => {
    const text = speakingSummary({ engine: 'SpeechTranscriber', device: 'iPhone18,2 · iOS 26.1', date: '2026-11-20', results });
    expect(text.split('\n')).toEqual([
      'KanjiApp speaking test · 2026-11-20',
      'Engine: SpeechTranscriber',
      'Device: iPhone18,2 · iOS 26.1',
      '1 of 3 heard right',
      '',
      '水 → みず [水] · 420 ms · match',
      '本 → (nothing) · 300 ms · miss',
      '先生 → failed (notOnDevice) · miss',
      '',
    ]);
  });
});

describe('unmetWords', () => {
  const word = (id: number, spelling: string, reading = spelling) => ({ id, word: spelling, reading }) as Word;
  const piece = (id: number, spelling: string, text = spelling, reading = spelling): Piece => ({
    kind: 'word',
    text,
    start: 0,
    match: { word: word(id, spelling, reading), steps: [] },
    furigana: [],
    alternatives: [],
  });

  it('lists new and unknown words once, as dictionary forms, and skips the assumed ones', () => {
    const pieces: Piece[] = [
      piece(1, '私'),
      { kind: 'grammar', text: 'は', start: 1, grammar: {} as never, furigana: [] },
      piece(2, '公園'),
      piece(3, '行く', '行きます'),
      piece(2, '公園'),
      { kind: 'unknown', text: 'ポチ', start: 9, furigana: [] },
      { kind: 'unknown', text: '…', start: 11, furigana: [] },
      { kind: 'punctuation', text: '。', start: 12 },
    ];
    const knowledge = new Map([
      [1, 'new' as const],
      [3, 'learning' as const],
    ]);
    expect(unmetWords(pieces, knowledge, new Set(['私']))).toEqual(['公園', 'ポチ']);
  });

  it('takes an assumed word written in kana by its reading (こんにちは matched to 今日は), never a kanji homophone', () => {
    const basics = new Set(['こんにちは', 'そう']);
    expect(unmetWords([piece(1, '今日は', 'こんにちは', 'こんにちは')], new Map(), basics)).toEqual([]);
    expect(unmetWords([piece(2, '層', '層', 'そう')], new Map(), basics)).toEqual(['層']);
  });

  it('never counts the honorific prefix お / ご (お元気 is 元気)', () => {
    const pieces = [piece(1, '御', 'お', 'お'), piece(2, '元気', '元気です', 'げんき'), piece(1, '御', 'ご', 'ご'), piece(3, '家族', '家族', 'かぞく')];
    expect(unmetWords(pieces, new Map([[2, 'known' as const]]))).toEqual(['家族']);
  });
});
