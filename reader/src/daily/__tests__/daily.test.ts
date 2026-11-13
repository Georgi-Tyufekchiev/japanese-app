import { describe, expect, it } from 'vitest';

import type { DailyResult } from '@/types/daily';
import { hiveSubmit, newHivePlay, toHiveResult } from '@/utils/daily/hivePlay';
import { narabekaePlace, narabekaeSubmit, newNarabekaePlay, toNarabekaeResult } from '@/utils/daily/narabekaePlay';
import { newWadoPlay, toWadoResult, wadoGuess } from '@/utils/daily/wadoPlay';

import { toKana } from '../kanaInput';
import { dayTiles, monthMarks, monthRange, playedOnDay, shiftMonth, solvedOn, summarize, tileFor } from '../overview';
import { levelFor, parsePrefs, type DailyPrefs } from '../prefs';

const noon = (day: string) => new Date(`${day}T12:00:00`).toISOString();

const row = (extra: Partial<DailyResult>): DailyResult => ({
  game: 'wado',
  day: '2026-11-04',
  level: 4,
  solved: false,
  score: null,
  result: '{}',
  finishedAt: null,
  updatedAt: noon('2026-11-04'),
  ...extra,
});
const prefs: DailyPrefs = { day: '2026-11-04', auto: 4, levels: { hive: 3 }, relaxed: false };

describe('kana input', () => {
  it('turns romaji into hiragana, keeps typed kana, and waits on half a syllable', () => {
    expect(toKana('nihon')).toBe('にほん');
    expect(toKana('にほん')).toBe('にほん');
    expect(toKana('カタカナ')).toBe('カタカナ');
    expect(toKana('')).toBe('');
    expect(toKana('ky')).toBeNull();
  });
});

describe('preferences', () => {
  it('reads a stored value and drops what is not a level or a game', () => {
    expect(parsePrefs({ day: '2026-11-04', auto: 4, levels: { wado: 2, hive: 9, wordle: 3 } })).toEqual({
      day: '2026-11-04',
      auto: 4,
      levels: { wado: 2 },
      relaxed: false,
    });
    expect(parsePrefs({ day: '2026-11-04', auto: 4, relaxed: true })?.relaxed).toBe(true);
    expect(parsePrefs({ day: '2026-11-04', auto: 7 })).toBeNull();
    expect(parsePrefs(undefined)).toBeNull();
  });

  it('plays a game at the learner’s level, else Auto', () => {
    expect(levelFor(prefs, 'hive')).toBe(3);
    expect(levelFor(prefs, 'wado')).toBe(4);
  });
});

describe('tiles and the calendar', () => {
  const wado = (() => {
    const play = wadoGuess(
      newWadoPlay({
        day: '2026-11-04',
        level: 4,
        puzzles: ['明', '問', '名'].map((centre) => ({ centre, centreId: 1, meanings: [], onyomi: [], kunyomi: [], compounds: [] })),
      }),
      0,
      '明',
    ).play;
    return toWadoResult(play);
  })();

  it('summarises a Wadō result as marks and points, and a Hive result as rank and count', () => {
    expect(summarize(row({ result: wado.result, score: wado.score }))).toBe('✓ · · · 100');
    const hive = {
      day: '2026-11-04',
      level: 4 as const,
      centre: '日',
      centreId: 1,
      centreMeanings: [],
      outer: [],
      answers: [1, 2, 3].map((n) => ({ wordId: n, word: `日${n}`, reading: `にち${n}`, gloss: '', usage: 1, jlpt: 5, wide: false })),
      bonus: [],
    };
    const play = hiveSubmit(newHivePlay(hive), 'にち1').play;
    expect(summarize(row({ game: 'hive', result: toHiveResult(play).result }))).toBe('一人前 · 1 / 3');
    expect(summarize(row({ game: 'crossword', solved: true }))).toBe('solved');
  });

  it('sums up Narabekae: sentences done while open, stars and orders when finished', () => {
    const item = (n: number) => ({ sentenceId: n, text: 'あいうえ', english: null, patternId: null, before: '', after: '', chunks: ['あ', 'い', 'う', 'え'], answer: [0, 1, 2, 3], star: 1 });
    let play = newNarabekaePlay({ day: '2026-11-04', level: 4, items: [item(1), item(2)] });
    for (const c of [0, 1, 2, 3]) play = narabekaePlace(play, c);
    play = narabekaeSubmit(play).play;
    const open = toNarabekaeResult(play);
    expect(summarize(row({ game: 'narabekae', result: open.result }))).toBe('1 of 2');
    for (const c of [3, 2, 1, 0]) play = narabekaePlace(play, c);
    play = narabekaeSubmit(play).play;
    const done = toNarabekaeResult(play);
    expect(summarize(row({ game: 'narabekae', result: done.result, finishedAt: noon('2026-11-04') }))).toBe('★ 1/2 · in order 1');
  });

  it('gives each game a tile at its level, with a state', () => {
    const results = [row({}), row({ game: 'hive', level: 4, solved: true }), row({ game: 'hive', level: 3, solved: true, finishedAt: '2026-11-04T09:00:00.000Z' })];
    const tiles = dayTiles(results, '2026-11-04', prefs);
    expect(tiles.map((t) => t.game)).toHaveLength(6);
    expect(tiles.find((t) => t.game === 'wado')).toMatchObject({ level: 4, state: 'open' });
    // Hive is played at N3 by choice: its N4 row is another puzzle.
    expect(tiles.find((t) => t.game === 'hive')).toMatchObject({ level: 3, state: 'solved' });
    expect(tiles.find((t) => t.game === 'nakama')).toMatchObject({ state: 'new', summary: '' });
    expect(tileFor('wado', 4, row({ finishedAt: 'x' })).state).toBe('over');
  });

  it('counts the games solved on a day once however many levels', () => {
    const results = [
      row({ solved: true }),
      row({ solved: true, level: 5 }),
      row({ game: 'hive', solved: true }),
      row({ game: 'chinto' }),
      row({ day: '2026-11-03', game: 'nakama', solved: true, updatedAt: noon('2026-11-03') }),
      // An earlier day's puzzle that waited, played today: today's.
      row({ day: '2026-11-01', game: 'crossword', solved: true, finishedAt: noon('2026-11-04') }),
    ];
    expect(solvedOn(results, '2026-11-04')).toBe(3);
    expect(monthMarks(results).get('2026-11-04')).toEqual({ played: 4, solved: 3 });
    expect(monthMarks(results).get('2026-11-03')).toEqual({ played: 1, solved: 1 });
    expect(monthMarks(results).get('2026-11-01')).toBeUndefined();
  });

  it('puts a tile on the puzzle that waited, with how many come after it', () => {
    const results = [
      row({ game: 'nakama', day: '2026-11-01', finishedAt: noon('2026-11-01'), updatedAt: noon('2026-11-01') }),
      row({ game: 'chinto', day: '2026-11-02', updatedAt: noon('2026-11-02') }),
    ];
    const tiles = dayTiles(results, '2026-11-04', { ...prefs, levels: {} });
    expect(tiles.find((t) => t.game === 'nakama')).toMatchObject({ day: '2026-11-02', waiting: 2, state: 'new' });
    expect(tiles.find((t) => t.game === 'chinto')).toMatchObject({ day: '2026-11-02', waiting: 2, state: 'open' });
    expect(tiles.find((t) => t.game === 'wado')).toMatchObject({ day: '2026-11-04', waiting: 0 });
  });

  it('lists what was played on a calendar day, a puzzle that waited included, in the order of the games', () => {
    const results = [
      row({ game: 'crossword', day: '2026-11-01', finishedAt: noon('2026-11-04') }),
      row({ game: 'nakama', level: 5 }),
      row({ game: 'nakama', level: 4 }),
      row({ game: 'hive', day: '2026-11-03', updatedAt: noon('2026-11-03') }),
    ];
    expect(playedOnDay(results, '2026-11-04').map((r) => `${r.game} ${r.level} ${r.day}`)).toEqual([
      'nakama 5 2026-11-04',
      'nakama 4 2026-11-04',
      'crossword 4 2026-11-01',
    ]);
    expect(playedOnDay(results, '2026-11-02')).toEqual([]);
  });

  it('steps between months', () => {
    expect(shiftMonth('2026-11-04', -1)).toBe('2026-10-01');
    expect(shiftMonth('2026-01-31', -1)).toBe('2025-12-01');
    expect(shiftMonth('2026-12-15', 1)).toBe('2027-01-01');
  });

  it('finds the month of a day', () => {
    expect(monthRange('2026-11-04')).toEqual({ from: '2026-11-01', to: '2026-11-30', days: 30 });
    expect(monthRange('2028-02-10').days).toBe(29);
  });
});
