import { surfaceFurigana, type Piece } from './sentence';

/**
 * Words written the same, in a song line (docs/songs.md 11.10): 風 as ふり "swing" and 日 as にち "Sunday" came out of the
 * breakdown's context where かぜ and ひ are meant. For a word sung as the dictionary has it, one that is far more common and
 * spelled just so takes its place; the other stays among the alternatives. Pure.
 */

/** This many times as common in everyday sentences, and at least this common. */
const TIMES = 5;
const ENOUGH = 20;
/** 涙の分だけ: ぶん, though ふん "minute" is the commoner word. */
const LEAVE = new Set(['分']);
/** How these are sung, whatever the everyday sentences count: この日, 抱いて, 止まった. */
const SUNG: Readonly<Record<string, string>> = { 日: 'ひ', 抱く: 'だく', 止まる: 'とまる', 風: 'かぜ' };
/** 夢を抱く is いだく. */
const FELT = /^(?:夢|希望|憧れ|想い|思い|疑問)$/;
const NUMBER = /[\p{N}一二三四五六七八九十百千万何数幾]$/u;

/** 届けたい is 届ける + たい, not 届く (can) + たい: "want to be able to" is not said this way. */
function plainWant(piece: Piece): Piece {
  if (piece.kind !== 'word') return piece;
  const { steps } = piece.match;
  if (!steps[0]?.startsWith('Potential') || steps[1] !== 'Want to') return piece;
  const plain = piece.alternatives.find((m) => m.steps[0] === 'Want to');
  return plain ? { ...piece, match: plain, furigana: surfaceFurigana(plain.word, piece.text), alternatives: [piece.match, ...piece.alternatives.filter((m) => m !== plain)] } : piece;
}

export function settleReadings(pieces: readonly Piece[]): Piece[] {
  return pieces.map(plainWant).map((piece, i) => {
    if (piece.kind !== 'word' || LEAVE.has(piece.text) || NUMBER.test(pieces[i - 1]?.text ?? '') || !/\p{Script=Han}/u.test(piece.text)) return piece;
    const now = piece.match;
    const sung = now.word.word === '抱く' && FELT.test(pieces[i - 2]?.text ?? '') ? undefined : SUNG[now.word.word];
    if (sung && now.word.reading === sung) return piece;
    const better =
      piece.alternatives.find((m) => sung !== undefined && m.word.word === now.word.word && m.word.reading === sung) ??
      piece.alternatives
        .filter((m) => m.steps.length === now.steps.length && m.word.word !== '' && m.word.common !== false && m.word.usage >= ENOUGH)
        .filter((m) => (m.steps.length > 0 ? m.word.word === now.word.word : m.word.word === piece.text))
        .filter((m) => now.word.common === false || m.word.usage >= TIMES * now.word.usage)
        .sort((a, b) => b.word.usage - a.word.usage)[0];
    if (!better) return piece;
    return { ...piece, match: better, furigana: surfaceFurigana(better.word, piece.text), alternatives: [now, ...piece.alternatives.filter((m) => m !== better)] };
  });
}
