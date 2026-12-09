import { isTermShape, showTerms, termPieceIndexes, unreadStretches, type TermLine, type TermPiece } from '@/utils/showTerms';

/** A line from "text:kind" parts laid end to end (u unknown, n name, s sound, w word, p punctuation). */
function line(...parts: string[]): TermLine {
  let start = 0;
  const pieces: TermPiece[] = parts.map((part) => {
    const [text, kind] = part.split(':');
    const piece: TermPiece = { kind: kind === 'w' ? 'word' : kind === 'p' ? 'punctuation' : 'unknown', text, start, ...(kind === 'n' ? { name: {} } : {}), ...(kind === 's' ? { sound: true } : {}) };
    start += text.length;
    return piece;
  });
  return { pieces };
}

describe('the show\'s own words (docs/breakdown.md 7.6.5)', () => {
  it('takes katakana of two or more and kanji met in two different cues', () => {
    const terms = showTerms([line('ヒョンニム:u', 'は:w'), line('おい:w', 'ヒョンニム:u'), line('羂:u', '索:u', 'が:w'), line('羂索:u'), line('堯:u'), line('堯:u')]);
    expect([...terms].sort()).toEqual(['ヒョンニム', '堯', '羂索'].sort());
  });

  it('needs two different cues, not two pieces in one', () => {
    expect(showTerms([line('ユンギョル:u', 'と:w', 'ユンギョル:u')]).size).toBe(0);
    expect(showTerms([line('ユンギョル:u'), null]).size).toBe(0);
  });

  it('never counts sounds, words, or a single kana', () => {
    const lines = [line('ギャア:s'), line('ギャア:s'), line('ニ:u'), line('ニ:u'), line('う:u'), line('う:u'), line('ほし:w'), line('ほし:w')];
    expect(showTerms(lines).size).toBe(0);
  });

  it('leaves out hiragana, Latin text, the end of a longer word and laughter', () => {
    expect(isTermShape('ヒョンニム')).toBe(true);
    expect(isTermShape('ひょん')).toBe(false);
    expect(isTermShape('ey')).toBe(false);
    expect(isTermShape('ーー')).toBe(false);
    expect(isTermShape('ッス')).toBe(false);
    expect(isTermShape('ハハハハッ')).toBe(false);
    expect(isTermShape('チャッチャッ')).toBe(false);
    expect(isTermShape('ジャジャ')).toBe(false);
    expect(isTermShape('堯')).toBe(true);
  });

  it('does not take katakana stuck to a word written beside it (元 + カノ, バケット + リスト)', () => {
    const lines = [line('元:w', 'カノ:u', 'が:w'), line('元:w', 'カノ:u'), line('バケット:u', 'リスト:w'), line('バケット:u', 'リスト:w')];
    expect(showTerms(lines).size).toBe(0);
    // Apart from a word, the same text is a term.
    expect(showTerms([line('カノ:u', 'が:w'), line('の:w', 'カノ:u')]).has('カノ')).toBe(true);
  });

  it('takes a name met once, and finds a term stuck to a word in another cue (7.6.8)', () => {
    const lines = [line('エルヴィス:n', '・:p', 'プレスリー:n'), line('エルヴィス:u', 'サンド:w')];
    const terms = showTerms(lines);
    expect([...terms].sort()).toEqual(['エルヴィス', 'プレスリー'].sort());
    expect([...termPieceIndexes(lines[1]!.pieces, terms)]).toEqual([0]);
    // A name not of a term's shape (hiragana) is no term.
    expect(showTerms([line('みゆ:n')]).size).toBe(0);
  });

  it('gives the pieces of a line that are terms, a stretch of neighbours as one', () => {
    const l = line('羂:u', '索:u', 'が:w', '来る:w');
    expect(unreadStretches(l.pieces)).toEqual([{ text: '羂索', indexes: [0, 1] }]);
    expect([...termPieceIndexes(l.pieces, new Set(['羂索']))]).toEqual([0, 1]);
    expect(termPieceIndexes(l.pieces, new Set(['堯'])).size).toBe(0);
    expect(termPieceIndexes(l.pieces, undefined).size).toBe(0);
  });
});
