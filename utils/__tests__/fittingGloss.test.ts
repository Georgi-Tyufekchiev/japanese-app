import { fitLineGlosses, fittingGloss } from '../fittingGloss';
import type { FeedLine, SongPiece } from '../reelsFeed';

// Invented lines.
describe('fittingGloss', () => {
  const phone = [['carrying something', 'taking something along'], ['mobile phone', 'cell phone']];

  it('takes the first meaning whose words the English has, with the word that fits first', () => {
    expect(fittingGloss([['ship', 'boat', 'vessel']], 'Two boats at sea')).toBe('boat; ship');
    expect(fittingGloss([['to resound'], ['to ring (of a bell)', 'to sound']], 'The bell rang')).toBe('to ring (of a bell); to sound');
    expect(fittingGloss(phone, 'My mobile phone is off')).toBe('mobile phone; cell phone');
  });

  it('is null when nothing fits, or only empty words do', () => {
    expect(fittingGloss(phone, 'I am walking home')).toBeNull();
    expect(fittingGloss([['OK', 'alright']], "It's OK")).toBeNull();
    expect(fittingGloss([['to go']], 'We go on')).toBeNull();
    expect(fittingGloss(phone, '')).toBeNull();
  });
});

describe('fitLineGlosses', () => {
  const word: SongPiece = { surface: '舟', reading: null, kind: 'word', wordId: 1, gloss: 'ship; boat', furigana: [] };
  const line = (i: number): FeedLine => ({ i, tMs: 0, text: '舟', jp: true, repeat: 1, firstIndex: i, pieces: [word] });

  it('changes only the lines that have a translation', () => {
    const lines = [line(0), line(1)];
    const fitted = fitLineGlosses(lines, { 0: 'A small boat' }, new Map([[1, [['ship', 'boat']]]]));
    expect(fitted[0].pieces[0].gloss).toBe('boat; ship');
    expect(fitted[1]).toBe(lines[1]);
  });
});
