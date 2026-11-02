import type { Word } from '@/types/kanji';
import { applyReadingHints, extractBracketReadings } from '@/utils/readingHints';
import type { Piece } from '@/utils/sentence';

type WordPiece = Extract<Piece, { kind: 'word' }>;

const word = (id: number, text: string, reading: string) => ({ id, word: text, reading }) as unknown as Word;
const wordPiece = (start: number, text: string, reading: string, alternatives: [string, string][] = []): WordPiece => ({
  kind: 'word',
  text,
  start,
  match: { word: word(start + 1, text, reading), steps: [] },
  furigana: [{ text, reading }],
  alternatives: alternatives.map(([t, r], i) => ({ word: word(100 + i, t, r), steps: [] })),
});
const line = (text: string, pieces: Piece[]) => ({ text, pieces });
const first = (l: { pieces: Piece[] }) => l.pieces[0] as WordPiece;

describe('extractBracketReadings', () => {
  it('takes the brackets out and says where each reading sat', () => {
    expect(extractBracketReadings('運命[さだめ]に逆らう')).toEqual({
      text: '運命に逆らう',
      hints: [{ start: 0, end: 2, reading: 'さだめ' }],
    });
    expect(extractBracketReadings('君は本気［マジ］だ').hints).toEqual([{ start: 2, end: 4, reading: 'マジ' }]);
  });

  it('shifts the readings when the text is trimmed', () => {
    expect(extractBracketReadings('  行[ゆ]く ')).toEqual({ text: '行く', hints: [{ start: 0, end: 1, reading: 'ゆ' }] });
  });

  it('leaves text without a usable bracket alone', () => {
    expect(extractBracketReadings(' 私は学生です ')).toEqual({ text: '私は学生です', hints: [] });
    expect(extractBracketReadings('[Chorus] 君が好き')).toEqual({ text: '[Chorus] 君が好き', hints: [] });
    expect(extractBracketReadings('夢[x2]を見る')).toEqual({ text: '夢[x2]を見る', hints: [] });
  });
});

describe('applyReadingHints', () => {
  it('records a sung reading that differs from the dictionary, and not one that does not', () => {
    const l = line('運命に', [wordPiece(0, '運命', 'うんめい')]);
    expect(first(applyReadingHints(l, [{ start: 0, end: 2, reading: 'さだめ' }])).sung).toEqual([
      { text: '運命', reading: 'さだめ', usual: 'うんめい' },
    ]);
    expect(first(applyReadingHints(l, [{ start: 0, end: 2, reading: 'ウンメイ' }])).sung).toBeUndefined();
  });

  it('takes an alternative that reads that way instead of calling it a sung reading', () => {
    const l = line('今日', [wordPiece(0, '今日', 'きょう', [['今日', 'こんにち']])]);
    const piece = first(applyReadingHints(l, [{ start: 0, end: 2, reading: 'こんにち' }]));
    expect(piece.match.word.reading).toBe('こんにち');
    expect(piece.sung).toBeUndefined();
  });

  it('changes only the kanji inside a longer piece, joining kanji the dictionary read one by one', () => {
    const piece: WordPiece = {
      ...wordPiece(0, '永遠に', 'えいえん'),
      furigana: [{ text: '永', reading: 'えい' }, { text: '遠', reading: 'えん' }, { text: 'に' }],
    };
    const out = first(applyReadingHints(line('永遠に', [piece]), [{ start: 0, end: 2, reading: 'とわ' }]));
    expect(out.furigana).toEqual([{ text: '永遠', reading: 'とわ' }, { text: 'に' }]);
    expect(out.sung).toEqual([{ text: '永遠', reading: 'とわ', usual: 'えいえん' }]);
  });

  it('leaves out a reading that cuts through a kanji the dictionary read as one', () => {
    const l = line('運命', [wordPiece(0, '運命', 'うんめい')]);
    expect(applyReadingHints(l, [{ start: 0, end: 1, reading: 'さ' }])).toBe(l);
  });

  it('makes one piece of a name the dictionary split', () => {
    const l = line('山田太郎さん', [wordPiece(0, '山田', 'やまだ'), wordPiece(2, '太郎', 'たろう'), wordPiece(4, 'さん', 'さん')]);
    const { pieces } = applyReadingHints(l, [{ start: 0, end: 4, reading: 'やまだたろう' }]);
    expect(pieces.map((p) => [p.kind, p.text])).toEqual([
      ['unknown', '山田太郎'],
      ['word', 'さん'],
    ]);
  });
});
