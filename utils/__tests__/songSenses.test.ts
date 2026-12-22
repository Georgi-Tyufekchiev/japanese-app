import { shortGloss } from '../fittingGloss';
import { asSung } from '../lineBreakdown';
import { asksMeaning, glossDistractors, mulberry32, type SongPiece } from '../reelsFeed';
import { songLinesFromLrc } from '../songLines';

const word = (surface: string, gloss: string | null, more: Partial<SongPiece> = {}): SongPiece => ({ kind: 'word', surface, reading: null, gloss, ...more }) as SongPiece;

describe('shortGloss', () => {
  it('shows two meanings when they fit, else one, never half a word', () => {
    expect(shortGloss(['sky', 'heaven', 'air'])).toBe('sky; heaven');
    expect(shortGloss(['to be tense (of an atmosphere)', "to strain (e.g. one's nerves)"])).toBe('to be tense (of an atmosphere)');
    expect(shortGloss(['to close (e.g. book, eyes, meeting, shop, etc.)', 'to shut'])).toBe('to close');
    expect(shortGloss(['paper doll to which children pray for fine weather'])).toBe('paper doll to which children pray for…');
    expect(shortGloss([])).toBe('');
  });
});

describe('asksMeaning', () => {
  it('asks a word whose form keeps the meaning', () => {
    expect(asksMeaning(word('光って', 'to shine', { form: 'て-form' }))).toBe(true);
    expect(asksMeaning(word('夜空', 'night sky'))).toBe(true);
  });
  it('does not ask one whose form changes it, a call, or a word without a meaning', () => {
    expect(asksMeaning(word('止まらない', 'to stop', { form: 'Negative' }))).toBe(false);
    expect(asksMeaning(word('会いたい', 'to meet', { form: 'Want to' }))).toBe(false);
    expect(asksMeaning(word('ほら', 'see!; look!'))).toBe(false);
    expect(asksMeaning(word('リンリン', null))).toBe(false);
  });
});

it('the wrong answers of a verb are verbs, and none shares a word with the right one', () => {
  const answer = word('走る', 'to run', { wordId: 1 });
  const others = [word('空', 'sky', { wordId: 2 }), word('駆ける', 'to run; to dash', { wordId: 3 }), word('泣く', 'to cry', { wordId: 4 }), word('歌う', 'to sing', { wordId: 5 }), word('月', 'moon', { wordId: 6 })];
  for (let seed = 1; seed < 9; seed++) expect(glossDistractors(answer, others, mulberry32(seed))?.map((p) => p.gloss).sort()).toEqual(['to cry', 'to sing']);
});

it('says the word as the line has it: not "to stop" for 止まらない', () => {
  expect(asSung(word('止まらない', 'to stop', { form: 'Negative' }))).toMatch(/not|n't/);
  expect(asSung(word('夜空', 'night sky'))).toBe('night sky');
});

it('leaves out who sings a line', () => {
  expect(songLinesFromLrc('[00:01.00][A/B] 星を見る\n[00:03.00][C] 月').map((l) => l.text)).toEqual(['星を見る', '月']);
});
