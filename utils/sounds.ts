import type { Morpheme } from '@/utils/parse/lattice';
import type { Piece } from '@/utils/sentence';

/**
 * Non-lexical sounds in spoken lines (docs/breakdown.md 7.6.1): gasps, grunts and screams the dictionary has no word for
 * (うっ, くっ, はっ, んー, うう, ギャアアア) and stutters (ど… どうして). Only pieces that are already unknown are judged, and
 * nothing is taken from a word: a sound stays an `unknown` piece, marked `sound`, so it reads as "sound", not as a miss.
 */

const ALL_KANA = /^[ぁ-ゖァ-ヺー]+$/;
const SMALL_VOWELS = 'ぁぃぅぇぉァィゥェォ';
const BIG_VOWELS = 'あいうえおアイウエオ';
/** The small kana of a mora (キャ, レジィ): never the first of a piece inside the same run of kana. */
const SMALL = /[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]/;
/** Where a stutter breaks off before the word starts again (ど… どうして, わ、わたし). */
const STUTTER_BREAK = /^[…‥、,\s]+$/u;
/** Two hiragana that can be a cry standing alone: the second a vowel, わ or a small kana (ぐわ, へえ, ぎゃ, うぉ). */
const CRY_OF_TWO = /^[ぁ-ゖ][あいうえおわぁぃぅぇぉゃゅょゎ]$/;

/**
 * A sound's shape (`isSoundShape`, or up to three morae ending as one does: あちゃー), or one kana, or two with a cry's
 * second kana (`CRY_OF_TWO`; ギャ, ぐわ).
 */
const cryShaped = (text: string) =>
  isSoundShape(text) ||
  (ALL_KANA.test(text) && morae(text) <= 3 && /[っッーんンぁぃぅぇぉァィゥェォ]$/.test(text)) ||
  /^[ぁ-ゖァ-ヺ]$/.test(text) ||
  CRY_OF_TWO.test(text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)));

/** A short laugh: a laughing kana twice or more, perhaps with っ between (ハハ, へへ, ふふっ, ハッハ, アッハハッ). */
const LAUGH = /^(?:[あア][っッ]?)?([はひふへほハヒフヘホ])(?:[っッ]?\1)+[ーっッ]?$/;

const big = (text: string) => text.replace(/[ぁぃぅぇぉァィゥェォ]/g, (c) => BIG_VOWELS[SMALL_VOWELS.indexOf(c)]);
/** Morae: the characters that are not small kana (ちょっ is two, ギャ one). */
const morae = (text: string) => Array.from(text).filter((c) => !SMALL.test(c)).length;

/**
 * Whether the text looks like a sound on its own (without where it stands): ん or っ alone or repeated (ん, っっ, んー);
 * one to three kana ending in っ, ー, ん or a small vowel (うっ, くうっ, げほっ, ちょっ, どぉ); one vowel or ん repeated (うう,
 * ううっ, うぅ, んん); laughter, one kana said over and over (ハハハハッ, うほほ); katakana with a vowel or ー three times
 * over (ギャアアア).
 */
export function isSoundShape(text: string): boolean {
  if (!ALL_KANA.test(text)) return false;
  const chars = Array.from(text);
  if (/^[んン]+[ーっッ]*$/.test(text) || /^[っッ]+$/.test(text)) return true;
  if (chars.length <= 3 && /[っッーんンぁぃぅぇぉァィゥェォ]$/.test(text)) return true;
  if (/^([あいうえおアイウエオんン])\1+[ーっッ]*$/.test(big(text))) return true;
  // Laughter: a kana (with its small kana) said over and over, perhaps after another (ハハハハッ, フフフフッ, フゥフゥフゥ, うほほ).
  // The kana before may come with its small kana, and each time may end in っ (ドゥルルルルル, うっうっ; docs/breakdown.md 7.6.8).
  if (chars.length >= 3 && /^(?:[ぁ-ゖァ-ヺ][ぁぃぅぇぉゃゅょァィゥェォャュョ]?)?([ぁ-ゖァ-ヺ][ぁぃぅぇぉゃゅょァィゥェォャュョーっッ]?)\1+[ーっッぁぃぅぇぉァィゥェォ]*$/.test(text)) return true;
  // A short laugh: a laughing kana twice, perhaps with っ between (ハハ, へへ, ふふっ, ハッハ, アッハハッ).
  if (LAUGH.test(text)) return true;
  return /^[ァ-ヺー]+$/.test(text) && /([アイウエオー])\1{2,}/.test(big(text));
}

type Unknown = Extract<Piece, { kind: 'unknown' }>;
const isEdge = (piece: Piece | undefined): piece is Extract<Piece, { kind: 'punctuation' }> | undefined =>
  piece === undefined || piece.kind === 'punctuation';
const isKanji = (text: string) => /^[\p{Script=Han}々〆]/u.test(text);

/** Whether UniDic tags exactly this span as interjections (感動詞): its morphemes start and end where the piece does. */
function taggedInterjection(piece: Unknown, morphemes: readonly Morpheme[]): boolean {
  const end = piece.start + piece.text.length;
  const inside = morphemes.filter((m) => m.start < end && m.start + m.surface.length > piece.start);
  return (
    inside.length > 0 &&
    inside[0].start === piece.start &&
    inside[inside.length - 1].start + inside[inside.length - 1].surface.length === end &&
    inside.every((m) => m.pos[0] === '感動詞')
  );
}

/** Whether an unknown piece at `at` is a sound, judged with the pieces around it. */
function isSound(pieces: readonly Piece[], at: number, morphemes: readonly Morpheme[] | undefined): boolean {
  const piece = pieces[at] as Unknown;
  // UniDic's interjections that are words (ほな "well then", さあ) are not sounds: only those with a sound's shape.
  if (morphemes && taggedInterjection(piece, morphemes) && cryShaped(piece.text)) return true;
  if (!ALL_KANA.test(piece.text)) return false;
  const before = pieces[at - 1];
  const after = pieces[at + 1];
  // ん straight after a verb or adjective is the explanatory ん (洗濯してるん？), not a sound (旦那様ん？ is one).
  if (/^[んン]$/.test(piece.text) && before?.kind === 'word') {
    const { word, steps } = before.match;
    if (steps.length > 0 || (word.conjugation !== null && word.conjugation !== 'vs')) return false;
  }
  // A sound stands apart: before punctuation or the end, or at the start of the line (or after punctuation) when no
  // word follows it straight away (はっ薄刃 is one, こっから is not; 部屋ん中 and いかないんだろ keep their ん unknown).
  // A laugh in katakana opening a line before hiragana stands apart too (ハハッいってらっしゃい).
  const apart =
    isEdge(after) ||
    (isEdge(before) && (after.kind === 'unknown' || isKanji(after.text) || (LAUGH.test(piece.text) && /^[ァ-ヺー]+$/.test(piece.text) && /^[ぁ-ゖ]/.test(after.text))));
  // Three kana only at the start (げほっ, ハハッ喜んで), and a small vowel only after one kana (どぉ): レジィ, るせぇ and
  // 好キダッ are not sounds.
  const length = Array.from(piece.text).length;
  const fits = length < 3 || (isEdge(before) && !/[ぁぃぅぇぉァィゥェォ]$/.test(piece.text));
  if (apart && fits && isSoundShape(piece.text)) return true;
  // One or two hiragana standing alone (う!!, ぐわ!!, ぎゃ！, へえ); katakana alone is more often a name (レジィ!!). Two only
  // with a cry's second kana, a vowel, わ or a small kana: ほな ("well then", Kansai) and other words cut short are not.
  if (isEdge(before) && isEdge(after) && (length === 1 ? /^[ぁ-ゖ]$/ : CRY_OF_TWO).test(piece.text)) return true;
  // A katakana mora with its small kana alone (ギョ？, ギャ！) is a cry too.
  if (isEdge(before) && isEdge(after) && /^[ァ-ヺ][ャュョァィゥェォ]$/.test(piece.text)) return true;
  // A stutter: ど… どうして.
  if (morae(piece.text) <= 2 && after?.kind === 'punctuation' && STUTTER_BREAK.test(after.text)) {
    let next = at + 1;
    while (pieces[next]?.kind === 'punctuation' && STUTTER_BREAK.test(pieces[next].text)) next += 1;
    if (pieces[next] && pieces[next].kind !== 'punctuation' && pieces[next].text.startsWith(piece.text)) return true;
  }
  // One kana opening a cry the dictionary half knows (う + おおーっ, ぐ + おっ), on its own between punctuation.
  if (Array.from(piece.text).length === 1 && isEdge(before) && after && after.kind !== 'punctuation' && /[っッー]$/.test(after.text)) {
    return isEdge(pieces[at + 2]);
  }
  return false;
}

/** The pieces with every unknown one that is a sound marked `sound` (names are left alone). */
export function markSounds(pieces: readonly Piece[], morphemes?: readonly Morpheme[]): Piece[] {
  return pieces.map((piece, at) =>
    piece.kind === 'unknown' && !piece.name && isSound(pieces, at, morphemes) ? { ...piece, sound: true as const } : piece,
  );
}
