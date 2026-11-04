import type { ChintoAnswer, ChintoPrompt, ChintoPuzzle } from '@/utils/daily/chinto';
import {
  chintoAbandon,
  chintoAnswer,
  chintoCurrent,
  chintoFinished,
  chintoPick,
  chintoScore,
  chintoSkip,
  chintoSolved,
  chintoWordIds,
  newChintoPlay,
  parseChintoResult,
  sameChintoPrompts,
  toChintoResult,
} from '@/utils/daily/chintoPlay';
import type { NakamaPuzzle, NakamaTile } from '@/utils/daily/nakama';
import {
  mistakesLeft,
  nakamaFinished,
  nakamaSubmit,
  nakamaWon,
  newNakamaPlay,
  parseNakamaResult,
  remainingWords,
  shownGroups,
  toNakamaResult,
} from '@/utils/daily/nakamaPlay';
import { chintoShare, nakamaShare } from '@/utils/daily/share';

const tile = (wordId: number): NakamaTile => ({
  wordId,
  word: `語${wordId}`,
  reading: 'ご',
  text: `語${wordId}`,
  gloss: '',
  jlpt: 5,
  kanji: [],
  onReadings: [],
  parts: [],
  conjugation: null,
  mainlyNa: false,
  verb: false,
  vt: false,
  vi: false,
  related: [],
});
const puzzle: NakamaPuzzle = {
  day: '2026-11-04',
  level: 4,
  herrings: 0,
  tiles: Array.from({ length: 16 }, (_, i) => tile(i + 1)),
  groups: [0, 1, 2, 3].map((g) => ({
    label: { kind: 'kanji' as const, kanji: '会' },
    text: `group ${g}`,
    members: [1, 2, 3, 4].map((n) => g * 4 + n),
  })),
};

describe('Nakama play', () => {
  it('finds a group when its four words are submitted, in any order', () => {
    const { play, outcome } = nakamaSubmit(newNakamaPlay(puzzle), [4, 2, 3, 1]);
    expect(outcome).toBe('correct');
    expect(play.found).toEqual([0]);
    expect(remainingWords(play)).toHaveLength(12);
    expect(play.mistakes).toBe(0);
  });

  it('ignores a set that is not four open words', () => {
    const play = newNakamaPlay(puzzle);
    expect(nakamaSubmit(play, [1, 2, 3]).outcome).toBe('ignored');
    expect(nakamaSubmit(play, [1, 1, 2, 3]).outcome).toBe('ignored');
    expect(nakamaSubmit(play, [1, 2, 3, 99]).outcome).toBe('ignored');
    const found = nakamaSubmit(play, [1, 2, 3, 4]).play;
    expect(nakamaSubmit(found, [1, 2, 3, 5]).outcome).toBe('ignored');
  });

  it('says one away for three of a group, and a mistake costs one of four', () => {
    let play = newNakamaPlay(puzzle);
    const away = nakamaSubmit(play, [1, 2, 3, 5]);
    expect(away.outcome).toBe('oneAway');
    expect(away.play.mistakes).toBe(1);
    play = away.play;
    const wrong = nakamaSubmit(play, [1, 2, 5, 9]);
    expect(wrong.outcome).toBe('wrong');
    expect(mistakesLeft(wrong.play)).toBe(2);
  });

  it('does not charge twice for the same set', () => {
    const first = nakamaSubmit(newNakamaPlay(puzzle), [1, 5, 9, 13]).play;
    const again = nakamaSubmit(first, [13, 9, 5, 1]);
    expect(again.outcome).toBe('repeat');
    expect(again.play.mistakes).toBe(1);
  });

  it('loses on the fourth mistake and shows the groups left, easiest first', () => {
    let play = nakamaSubmit(newNakamaPlay(puzzle), [5, 6, 7, 8]).play;
    const wrongSets = [[1, 2, 9, 10], [3, 4, 11, 12], [1, 3, 13, 14], [2, 4, 15, 16]];
    for (const set of wrongSets) play = nakamaSubmit(play, set).play;
    expect(play.mistakes).toBe(4);
    expect(nakamaFinished(play)).toBe(true);
    expect(nakamaWon(play)).toBe(false);
    expect(shownGroups(play).map((g) => [g.index, g.revealed])).toEqual([[1, false], [0, true], [2, true], [3, true]]);
    expect(nakamaSubmit(play, [1, 2, 3, 4]).outcome).toBe('ignored');
    expect(toNakamaResult(play)).toMatchObject({ solved: false, finished: true, score: 4 });
  });

  it('wins with all four groups, saves with the puzzle inside, and shares colours not words', () => {
    let play = newNakamaPlay(puzzle);
    play = nakamaSubmit(play, [1, 2, 3, 5]).play;
    for (const g of [0, 1, 2, 3]) play = nakamaSubmit(play, [1, 2, 3, 4].map((n) => g * 4 + n)).play;
    expect(nakamaWon(play)).toBe(true);
    const saved = toNakamaResult(play);
    expect(saved).toMatchObject({ solved: true, finished: true, score: 1 });
    expect(parseNakamaResult(saved.result)).toEqual(play);
    expect(parseNakamaResult('{"v":2}')).toBeNull();
    expect(nakamaShare(play)).toBe('仲間 Nakama · 2026-11-04 · N4\n🟩🟩🟩🟦\n🟩🟩🟩🟩\n🟦🟦🟦🟦\n🟨🟨🟨🟨\n🟪🟪🟪🟪\n1 mistake');
  });
});

const answer = (id: number, text: string, score: number, forms: string[]): ChintoAnswer => ({
  wordId: id,
  word: text,
  reading: forms[0],
  text,
  gloss: `gloss ${id}`,
  usage: 100 - score,
  score,
  forms,
});
const prompt = (n: number): ChintoPrompt => ({
  kind: 'kanji',
  key: `kanji:${n}`,
  text: `a word with ${n}`,
  answers: [
    answer(n * 10 + 1, '関心', 10, ['かんしん', '関心']),
    answer(n * 10 + 4, '会社', 25, ['かいしゃ', '会社']),
    answer(n * 10 + 2, '感心', 40, ['かんしん', '感心']),
    answer(n * 10 + 3, '歓心', 100, ['かんしん', '歓心']),
  ],
});
const chinto: ChintoPuzzle = { day: '2026-11-04', level: 4, prompts: [1, 2, 3, 4, 5, 6, 7].map(prompt) };

describe('Chintō play', () => {
  it('scores the most common word an answer finds, by spelling or reading, and offers the others', () => {
    const play = newChintoPlay(chinto, false);
    const { play: next, outcome } = chintoAnswer(play, chinto.prompts[0], 0, 'kanshin');
    expect(outcome).toBe('scored');
    expect(next.rounds[0].chosen).toMatchObject({ text: '関心', score: 10 });
    expect(next.rounds[0].alternatives.map((a) => a.text)).toEqual(['感心', '歓心']);
    expect(chintoAnswer(play, chinto.prompts[0], 0, '会社').play.rounds[0].chosen?.score).toBe(25);
  });

  it('a miss changes nothing but its count; empty input is ignored', () => {
    const play = newChintoPlay(chinto, false);
    const miss = chintoAnswer(play, chinto.prompts[0], 0, 'neko');
    expect(miss.outcome).toBe('miss');
    expect(miss.play.rounds[0]).toMatchObject({ status: 'open', misses: 1 });
    expect(chintoAnswer(play, chinto.prompts[0], 0, '  ').outcome).toBe('ignored');
  });

  it('"Did you mean…" switches to another word and its score, and keeps the choice reversible', () => {
    const scored = chintoAnswer(newChintoPlay(chinto, false), chinto.prompts[0], 0, 'かんしん').play;
    const picked = chintoPick(scored, 0, 13);
    expect(picked.rounds[0].chosen).toMatchObject({ wordId: 13, score: 100 });
    expect(picked.rounds[0].alternatives.map((a) => a.wordId).sort()).toEqual([11, 12]);
    expect(chintoPick(picked, 0, 11).rounds[0].chosen?.wordId).toBe(11);
    expect(chintoPick(scored, 0, 999)).toBe(scored);
  });

  it('plays seven prompts, a pass or a timeout scores nothing, and four answers make the day solved', () => {
    let play = newChintoPlay(chinto, true);
    expect(chintoCurrent(play)).toBe(0);
    for (let i = 0; i < 3; i++) play = chintoAnswer(play, chinto.prompts[i], i, '感心').play;
    play = chintoSkip(play, 3, 'passed');
    play = chintoSkip(play, 4, 'timeout');
    expect(chintoSolved(play)).toBe(false);
    play = chintoAnswer(play, chinto.prompts[5], 5, '会社').play;
    expect(chintoCurrent(play)).toBe(6);
    expect(chintoFinished(play)).toBe(false);
    play = chintoAnswer(play, chinto.prompts[6], 6, '歓心').play;
    expect(chintoCurrent(play)).toBeNull();
    expect(chintoFinished(play)).toBe(true);
    expect(chintoSolved(play)).toBe(true);
    expect(chintoScore(play)).toBe(40 * 3 + 25 + 100);
  });

  it('saves a compact result and resumes only against the same prompts', () => {
    let play = newChintoPlay(chinto, true);
    play = chintoAnswer(play, chinto.prompts[0], 0, 'かんしん').play;
    const saved = toChintoResult(play);
    expect(saved).toMatchObject({ solved: false, finished: false, score: 10 });
    expect(saved.result.length).toBeLessThan(4000);
    const back = parseChintoResult(saved.result)!;
    expect(back).toEqual(play);
    expect(sameChintoPrompts(back, chinto)).toBe(true);
    expect(sameChintoPrompts(back, { ...chinto, prompts: chinto.prompts.slice().reverse() })).toBe(false);
    expect(chintoFinished(chintoAbandon(back))).toBe(true);
    expect(parseChintoResult('{"v":1,"prompts":[],"rounds":[]}')).toBeNull();
  });

  it('lists the words to save once, the learner’s own first, and shares squares by rarity', () => {
    let play = newChintoPlay(chinto, false);
    play = chintoAnswer(play, chinto.prompts[0], 0, '歓心').play;
    play = chintoAnswer(play, chinto.prompts[1], 1, '感心').play;
    play = chintoAnswer(play, chinto.prompts[2], 2, '関心').play;
    expect(chintoWordIds(play).slice(0, 3)).toEqual([13, 11, 22]);
    expect(new Set(chintoWordIds(play)).size).toBe(chintoWordIds(play).length);
    expect(chintoShare(play)).toBe('珍答 Chintō · 2026-11-04 · N4\n🟪🟩⬜⬛⬛⬛⬛ 150');
  });
});
