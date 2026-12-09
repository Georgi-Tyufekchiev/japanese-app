import { toHiragana, type Morpheme } from '@/utils/parse/lattice';
import type { NameInfo, Piece } from '@/utils/sentence';

/**
 * Names from the morphological analysis (Onigi Reader only; docs/breakdown.md 7.6.1): an unknown piece of two or more kanji
 * or katakana that UniDic covers exactly with people's names (固有名詞 人名) of its own dictionary is a name, read as UniDic reads
 * it. JMnedict's names (utils/names.ts) come first: a piece that already has a name is left alone.
 */

const ALL_KANJI = /^[\p{Script=Han}々〆ヶ]+$/u;
const ALL_KATAKANA = /^[ァ-ヺー・]+$/;

/** What kind of name UniDic says it is: 姓 a surname, 名 a given name, otherwise just a name. */
function kinds(morphemes: readonly Morpheme[]): string[] {
  if (morphemes.length === 1 && morphemes[0].pos[3] === '姓') return ['surname'];
  if (morphemes.length === 1 && morphemes[0].pos[3] === '名') return ['given'];
  return [];
}

/** The name UniDic gives the text from `start` to `end`, if its own people's names cover exactly that. */
export function unidicName(text: string, start: number, morphemes: readonly Morpheme[]): NameInfo | undefined {
  if ((!ALL_KANJI.test(text) && !ALL_KATAKANA.test(text)) || Array.from(text).length < 2) return undefined;
  const end = start + text.length;
  const inside = morphemes.filter((m) => m.start < end && m.start + m.surface.length > start);
  if (inside.length === 0 || inside[0].start !== start) return undefined;
  const last = inside[inside.length - 1];
  if (last.start + last.surface.length !== end) return undefined;
  if (!inside.every((m) => !m.unknown && m.pos[1] === '固有名詞' && m.pos[2] === '人名')) return undefined;
  // Only one morpheme's reading is the name's: pieced together they misread it (憂太 is ゆう + ふとし to UniDic).
  const reading = inside.length === 1 && !ALL_KATAKANA.test(text) ? inside[0].reading : '';
  return { readings: reading ? [toHiragana(reading)] : [], kinds: kinds(inside) };
}

/**
 * The name or place UniDic reads as one proper noun (固有名詞 人名 or 地名) of two kanji or more from `start` to `end`, if
 * one morpheme covers exactly that (那須塩原, 崎陽, 河口): a place is kind `place` (docs/breakdown.md 7.6.8).
 */
export function unidicProperNoun(start: number, end: number, morphemes: readonly Morpheme[]): NameInfo | undefined {
  const m = morphemes.find((x) => x.start === start && x.start + x.surface.length === end);
  if (!m || m.unknown || m.pos[1] !== '固有名詞' || !['人名', '地名'].includes(m.pos[2]) || !ALL_KANJI.test(m.surface) || Array.from(m.surface).length < 2) return undefined;
  const reading = m.reading ? [toHiragana(m.reading)] : [];
  return { readings: reading, kinds: m.pos[2] === '地名' ? ['place'] : kinds([m]) };
}

/**
 * The pieces with every unknown one that UniDic knows as a person's name given that name. Katakana must be a whole run
 * and not follow a kanji (好キダ is 好きだ written in katakana). A katakana run of three letters or more read as a less common
 * kana-only word (ペリー, アラン: docs/breakdown.md 7.6.6) is that name too (7.6.7); not ナン, nor クマ or タチ (熊, 質).
 */
export function withUnidicNames(pieces: readonly Piece[], morphemes: readonly Morpheme[]): Piece[] {
  return pieces.map((piece, at) => {
    const lessCommon =
      piece.kind === 'word' &&
      piece.match.word.common === false &&
      piece.match.steps.length === 0 &&
      piece.match.word.word === piece.text &&
      ALL_KATAKANA.test(piece.text) &&
      Array.from(piece.text).length >= 3;
    if ((piece.kind !== 'unknown' && !lessCommon) || (piece.kind === 'unknown' && piece.name)) return piece;
    const before = pieces[at - 1]?.text.slice(-1) ?? '';
    const after = pieces[at + 1]?.text[0] ?? '';
    if (ALL_KATAKANA.test(piece.text) && (/[ァ-ヺー\p{Script=Han}々]/u.test(before) || /[ァ-ヺー]/.test(after))) return piece;
    const name = unidicName(piece.text, piece.start, morphemes);
    if (!name) return piece;
    return { kind: 'unknown', text: piece.text, start: piece.start, name, furigana: name.readings[0] ? [{ text: piece.text, reading: name.readings[0] }] : [{ text: piece.text }] };
  });
}
