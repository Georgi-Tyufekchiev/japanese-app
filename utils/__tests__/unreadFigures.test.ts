import { lineStandings, unreadFigures, type FigureLine, type FigurePiece } from '@/utils/unreadFigures';

const at = (kind: FigurePiece['kind'], text: string, extra: Partial<FigurePiece> = {}, start = 0): FigurePiece => ({ kind, text, start, ...extra });
const unknown = (text: string, start = 0) => at('unknown', text, {}, start);
const sound = (text: string) => at('unknown', text, { sound: true });
const guessed = (text: string) => at('unknown', text, { name: { readings: [], kinds: [] } });
const real = (text: string) => at('unknown', text, { name: { readings: ['たなか'], kinds: ['surname'] } });
const word = (text: string, cut?: boolean) => at('word', text, cut ? { cut } : {});
const line = (...pieces: FigurePiece[]): FigureLine => ({ pieces });

describe('honest unread figures (docs/breakdown.md 7.6)', () => {
  it('counts a piece with only a label as no word, and a word or a real name as read', () => {
    expect(lineStandings(line(unknown('あいう')))).toEqual(['unread']);
    expect(lineStandings(line(sound('うっ')))).toEqual(['labelled']);
    expect(lineStandings(line(guessed('あも')))).toEqual(['labelled']);
    expect(lineStandings(line(real('田中')))).toEqual(['read']);
    expect(lineStandings(line(word('夜'), word('夜', true)))).toEqual(['read', 'cut']);
    expect(lineStandings(line(unknown('OK')))).toEqual(['read']);
    expect(lineStandings(line(at('punctuation', '。')))).toEqual(['read']);
  });

  it('a term of the show is labelled only, and the same text elsewhere is unread', () => {
    const terms = new Set(['ヒョンニム']);
    expect(lineStandings(line(unknown('ヒョンニム')), terms)).toEqual(['labelled']);
    expect(lineStandings(line(unknown('ヒョンニム')))).toEqual(['unread']);
    expect(lineStandings(line(unknown('ユンギョル')), terms)).toEqual(['unread']);
    expect(lineStandings(line(unknown('羂'), unknown('索', 1)), new Set(['羂索']))).toEqual(['labelled', 'labelled']);
  });

  it('relabelling an unread piece moves a line from unread to labelled-only and leaves noWord as it was', () => {
    const before = unreadFigures([line(unknown('あいう')), line(word('夜')), line(unknown('えお'))]);
    const after = unreadFigures([line(sound('あいう')), line(word('夜')), line(guessed('えお'))]);
    expect(before).toMatchObject({ lines: 3, unread: 2, labelledOnly: 0, noWord: 2, read: 1 });
    expect(after).toMatchObject({ lines: 3, unread: 0, labelledOnly: 2, noWord: 2, read: 1 });
  });

  it('only reading the piece as a word lowers noWord', () => {
    const read = unreadFigures([line(word('あいう')), line(word('夜')), line(real('田中'))]);
    expect(read).toMatchObject({ unread: 0, labelledOnly: 0, noWord: 0, read: 3 });
  });

  it('a line with an unread piece or a cut word is unread, not also labelled-only; a cut-only line is counted apart', () => {
    const figures = unreadFigures([line(unknown('あ'), sound('うっ')), line(word('夜', true), sound('うっ')), line(sound('うっ'), word('夜')), null]);
    expect(figures).toMatchObject({ lines: 3, unread: 2, cutOnly: 1, labelledOnly: 1, noWord: 3, read: 0 });
  });
});
