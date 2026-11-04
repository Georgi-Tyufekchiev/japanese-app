import type { CrosswordGrid } from '@/utils/daily/crosswordFile';
import {
  crosswordCheck,
  crosswordClear,
  crosswordComplete,
  crosswordCorrect,
  crosswordFinished,
  crosswordGiveUp,
  crosswordReveal,
  crosswordScore,
  crosswordSolved,
  crosswordType,
  entriesAt,
  entryCells,
  newCrosswordPlay,
  parseCrosswordResult,
  toCrosswordResult,
} from '@/utils/daily/crosswordPlay';
import { crosswordShare } from '@/utils/daily/share';

// Letters at 0 1 3 5 7 8; blocks at 2 4 6. Down from the corner: ネコ.
const fixed: CrosswordGrid = {
  day: '2026-11-04',
  dict: 'v1',
  size: 3,
  rows: ['ネコ#', 'コ#ト', '#ミチ'],
  entries: [
    { number: 1, direction: 'across', row: 0, col: 0, answer: 'ネコ', wordId: 1, word: '猫', reading: 'ねこ', clue: { kind: 'kanji', text: '猫', gloss: 'cat' } },
    { number: 1, direction: 'down', row: 0, col: 0, answer: 'ネコ', wordId: 2, word: '値子', reading: 'ねこ', clue: { kind: 'meaning', gloss: 'x' } },
  ],
};

describe('Crossword play', () => {
  it('types kana (small ones full size), ignores blocks, non-kana and two letters', () => {
    let play = newCrosswordPlay(fixed, 4);
    play = crosswordType(play, 0, 'ね');
    expect(play.cells[0]).toBe('ネ');
    expect(crosswordType(play, 1, 'ゃ').cells[1]).toBe('ヤ');
    expect(crosswordType(play, 2, 'ネ')).toBe(play);
    expect(crosswordType(play, 1, 'a')).toBe(play);
    expect(crosswordType(play, 1, 'ねこ')).toBe(play);
    expect(crosswordClear(play, 0).cells[0]).toBe('');
  });

  it('finds an entry’s cells and the entries through a cell', () => {
    expect(entryCells(fixed, fixed.entries[0])).toEqual([0, 1]);
    expect(entryCells(fixed, fixed.entries[1])).toEqual([0, 3]);
    expect(entriesAt(fixed, 0)).toHaveLength(2);
    expect(entriesAt(fixed, 1)).toHaveLength(1);
  });

  it('checks mark wrong filled cells until they change, and count each check', () => {
    let play = newCrosswordPlay(fixed, 4);
    play = crosswordType(crosswordType(play, 0, 'ネ'), 1, 'サ');
    play = crosswordCheck(play, [0, 1, 3]);
    expect(play.wrong).toEqual([1]);
    expect(play.checks).toBe(1);
    expect(crosswordType(play, 1, 'コ').wrong).toEqual([]);
  });

  it('reveals a cell, locks it and costs points; the grid is solved when every letter is right', () => {
    let play = newCrosswordPlay(fixed, 4);
    const letters = [0, 1, 3, 5, 7, 8];
    expect(letters.map((i) => fixed.rows[Math.floor(i / 3)][i % 3])).toEqual(['ネ', 'コ', 'コ', 'ト', 'ミ', 'チ']);
    play = crosswordReveal(play, 0);
    expect(crosswordType(play, 0, 'ホ').cells[0]).toBe('ネ');
    for (const [i, k] of [[1, 'コ'], [3, 'コ'], [5, 'ト'], [7, 'ミ']] as const) play = crosswordType(play, i, k);
    expect(crosswordComplete(play)).toBe(false);
    play = crosswordType(play, 8, 'チ');
    expect(crosswordComplete(play)).toBe(true);
    expect(crosswordSolved(play)).toBe(true);
    expect(crosswordCorrect(play)).toBe(6);
    expect(crosswordScore(play)).toBe(6 - 4);
  });

  it('giving up shows everything, ends the game unsolved and scores nothing', () => {
    const play = crosswordGiveUp(newCrosswordPlay(fixed, 4));
    expect(crosswordFinished(play)).toBe(true);
    expect(crosswordSolved(play)).toBe(false);
    expect(crosswordScore(play)).toBe(0);
    expect(crosswordType(play, 0, 'ホ')).toBe(play);
  });

  it('saves with its grid, comes back the same, and shares the shape not the letters', () => {
    let play = newCrosswordPlay(fixed, 4);
    play = crosswordReveal(crosswordType(play, 1, 'コ'), 0);
    const saved = toCrosswordResult(play);
    expect(saved).toMatchObject({ solved: false, finished: false });
    const back = parseCrosswordResult(saved.result)!;
    expect(back.cells).toEqual(play.cells);
    expect(back.revealed).toEqual([0]);
    expect(back.grid.rows).toEqual(fixed.rows);
    expect(back.grid.entries.map((e) => e.answer)).toEqual(['ネコ', 'ネコ']);
    expect(parseCrosswordResult('{"v":1}')).toBeNull();
    expect(crosswordShare(play)).toBe('クロスワード Crossword · 2026-11-04 · N4\n🟨🟩⬛\n🟩⬛🟩\n⬛🟩🟩\n0 of 6, 1 shown');
  });
});
