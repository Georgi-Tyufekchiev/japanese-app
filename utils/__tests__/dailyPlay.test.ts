import type { HivePuzzle, HiveWord } from '@/utils/daily/hive';
import { hiveBoard, hiveCounts, hiveDone, hiveFinished, hiveSolved, hiveSubmit, newHivePlay, parseHiveResult, toHiveResult } from '@/utils/daily/hivePlay';
import type { DailyKanji } from '@/utils/daily/levels';
import { hiveShare, wadoShare } from '@/utils/daily/share';
import type { WadoDay, WadoPuzzle } from '@/utils/daily/wado';
import {
  kanjiByReading,
  newWadoPlay,
  parseWadoResult,
  toWadoResult,
  wadoFinished,
  wadoGuess,
  wadoHint,
  wadoHintLines,
  wadoNextOpen,
  wadoReveal,
  wadoScore,
  wadoSolved,
} from '@/utils/daily/wadoPlay';

const compound = (partner: string, word: string, reading: string, usage: number, centreFirst = false) => ({
  wordId: usage * 100,
  word,
  reading,
  gloss: '',
  usage,
  partner,
  centreFirst,
});
const puzzle = (centre: string): WadoPuzzle => ({
  centre,
  centreId: centre.codePointAt(0)!,
  meanings: ['bright', 'clear'],
  onyomi: ['メイ'],
  kunyomi: ['あか.るい'],
  compounds: [
    compound('発', '発明', 'はつめい', 40),
    compound('文', '文明', 'ぶんめい', 90),
    compound('白', '明白', 'めいはく', 10, true),
    compound('日', '明日', 'あした', 70, true),
  ],
});
const day: WadoDay = { day: '2026-11-04', level: 4, puzzles: [puzzle('明'), puzzle('問'), puzzle('名')] };

describe('Wadō play', () => {
  it('solves with the right kanji, takes the first character, and ignores kana and repeats', () => {
    const play = newWadoPlay(day);
    expect(wadoGuess(play, 0, 'あ').outcome).toBe('ignored');
    const wrong = wadoGuess(play, 0, '問題');
    expect(wrong.outcome).toBe('wrong');
    expect(wadoGuess(wrong.play, 0, '問').outcome).toBe('ignored');
    const right = wadoGuess(wrong.play, 0, ' 明 ');
    expect(right.outcome).toBe('correct');
    expect(right.play.progress[0]).toMatchObject({ status: 'solved', guesses: ['問'] });
    expect(wadoGuess(right.play, 0, '問').outcome).toBe('ignored');
    expect(play.progress[0].status).toBe('open');
  });

  it('scores 100 minus hints and misses, never under 20, and nothing for a reveal', () => {
    let play = newWadoPlay(day);
    play = wadoGuess(play, 0, '明').play;
    expect(wadoScore(play)).toBe(100);
    play = wadoHint(wadoHint(wadoHint(play, 1), 1), 1);
    expect(play.progress[1].hints).toBe(2);
    for (const k of '一二三四五六七八') play = wadoGuess(play, 1, k).play;
    play = wadoGuess(play, 1, '問').play;
    expect(wadoScore(play)).toBe(100 + 20);
    play = wadoReveal(play, 2);
    expect(wadoScore(play)).toBe(120);
    expect(wadoFinished(play)).toBe(true);
    expect(wadoSolved(play)).toBe(false);
    expect(wadoNextOpen(play)).toBeNull();
  });

  it('is solved only when all three are, and finds the next open puzzle', () => {
    let play = newWadoPlay(day);
    expect(wadoNextOpen(play, 1)).toBe(1);
    play = wadoGuess(play, 1, '問').play;
    expect(wadoNextOpen(play, 1)).toBe(2);
    expect(wadoNextOpen(wadoGuess(play, 2, '名').play, 1)).toBe(0);
    play = wadoGuess(wadoGuess(play, 0, '明').play, 2, '名').play;
    expect(wadoSolved(play) && wadoFinished(play)).toBe(true);
  });

  it('gives the most used compound as the first hint, then the meaning', () => {
    const p = day.puzzles[0];
    expect(wadoHintLines(p, 0)).toEqual([]);
    expect(wadoHintLines(p, 1)).toEqual(['文明 is read ぶんめい']);
    expect(wadoHintLines(p, 2)[1]).toBe('The kanji means bright, clear');
  });

  it('finds kanji by on or kun reading, in katakana or hiragana', () => {
    const k = (literal: string, onyomi: string[], kunyomi: string[]): DailyKanji => ({
      id: literal.codePointAt(0)!,
      literal,
      jlpt: 5,
      onyomi,
      kunyomi,
      meanings: [],
      parts: [],
    });
    const list = [k('明', ['メイ', 'ミョウ'], ['あか.るい', 'あ.ける']), k('名', ['メイ'], ['な']), k('日', ['ニチ'], ['ひ', '-び'])];
    expect(kanjiByReading(list, 'めい')).toEqual(['明', '名']);
    expect(kanjiByReading(list, 'メイ')).toEqual(['明', '名']);
    expect(kanjiByReading(list, 'あか')).toEqual(['明']);
    expect(kanjiByReading(list, 'び')).toEqual(['日']);
    expect(kanjiByReading(list, '')).toEqual([]);
  });

  it('round-trips through the saved result, with the puzzles inside', () => {
    let play = wadoGuess(newWadoPlay(day), 0, '問').play;
    play = wadoGuess(play, 0, '明').play;
    const saved = toWadoResult(play);
    expect(saved).toMatchObject({ solved: false, finished: false, score: 90 });
    expect(parseWadoResult(saved.result)).toEqual(play);
    expect(parseWadoResult('{"v":2}')).toBeNull();
    expect(parseWadoResult('nope')).toBeNull();
  });

  it('shares squares and the score, not the answers', () => {
    let play = newWadoPlay(day);
    play = wadoGuess(play, 0, '明').play;
    play = wadoGuess(wadoHint(play, 1), 1, '問').play;
    play = wadoReveal(play, 2);
    expect(wadoShare(play)).toBe('和同開珎 Wadō · 2026-11-04 · N4\n🟩🟨⬛ 175');
  });
});

const hw = (id: number, word: string, reading: string, wide = false): HiveWord => ({
  wordId: id,
  word,
  reading,
  gloss: '',
  usage: 5,
  jlpt: 5,
  wide,
});
const hive: HivePuzzle = {
  day: '2026-11-04',
  level: 4,
  centre: '日',
  centreId: 26085,
  centreMeanings: ['day'],
  outer: ['本', '人', '月', '年', '今', '学'],
  answers: [
    hw(1, '日本', 'にほん'),
    hw(2, '日本人', 'にほんじん', true),
    hw(3, '今日', 'きょう'),
    hw(4, '毎日', 'まいにち'),
    hw(5, '日曜日', 'にちようび', true),
    hw(6, '休日', 'きゅうじつ'),
    hw(7, '本日', 'ほんじつ'),
    hw(8, '一日', 'いちにち'),
    hw(9, '日光', 'にっこう'),
    hw(10, '日々', 'ひび'),
  ],
  bonus: [hw(11, '日の丸', 'ひのまる'), hw(12, '二日', 'ふつか')],
};

describe('Hive play', () => {
  it('finds every word a reading matches, then says again, then none', () => {
    let play = newHivePlay(hive);
    const first = hiveSubmit(play, 'にほん');
    expect(first.outcome).toBe('found');
    expect(first.words.map((w) => w.word)).toEqual(['日本']);
    play = first.play;
    expect(hiveSubmit(play, 'ニホン')).toMatchObject({ outcome: 'again' });
    expect(hiveSubmit(play, 'zzz')).toMatchObject({ outcome: 'none' });
    expect(play.found).toEqual([1]);
  });

  it('counts level words and bonus words apart and ranks by the level words', () => {
    let play = newHivePlay(hive);
    expect(hiveSolved(play)).toBe(false);
    for (const r of ['にほん', 'きょう', 'まいにち']) play = hiveSubmit(play, r).play;
    expect(hiveCounts(play)).toMatchObject({ found: 3, total: 10, bonusFound: 0 });
    expect(hiveSolved(play)).toBe(true);
    play = hiveSubmit(play, 'ひのまる').play;
    expect(hiveCounts(play)).toMatchObject({ found: 3, bonusFound: 1 });
    expect(hiveFinished(play)).toBe(false);
    expect(hiveFinished(hiveDone(play))).toBe(true);
    expect(hiveSubmit(hiveDone(play), 'にちようび').outcome).toBe('none');
  });

  it('finishes by itself when every level word is found, and lists words in order', () => {
    let play = newHivePlay(hive);
    for (const w of hive.answers) play = hiveSubmit(play, w.reading).play;
    expect(hiveFinished(play)).toBe(true);
    expect(hiveBoard(play).every((row) => row.found)).toBe(true);
  });

  it('round-trips through the saved result and shares a bar, not the words', () => {
    let play = newHivePlay(hive);
    for (const r of ['にほん', 'きょう', 'まいにち', 'ひのまる']) play = hiveSubmit(play, r).play;
    const saved = toHiveResult(play);
    expect(saved).toMatchObject({ solved: true, finished: false, score: 4 });
    expect(parseHiveResult(saved.result)).toEqual(play);
    expect(parseHiveResult('{"v":1}')).toBeNull();
    expect(hiveShare(play)).toBe('巣 Hive · 2026-11-04 · N4\n🟨🟨🟨⬜⬜⬜⬜⬜⬜⬜\n一人前 · 3/10 +1✦');
  });
});
