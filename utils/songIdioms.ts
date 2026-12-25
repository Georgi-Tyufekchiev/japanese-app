import { withoutNotes } from './glossNotes';
import type { FuriganaPart, SongPiece } from './reelsFeed';

/**
 * Pieces of a song line that only mean something together (docs/songs.md 11.10): 気を許す is no "spirit" that one "trusts",
 * 電話越しの君 no "phone" and "you over". For the breakdown; the line's own words stay as they are. Pure.
 */

/** Set phrases the dictionary build does not have, by the text of their pieces and the dictionary form of the last one. */
const IDIOMS: Readonly<Record<string, string>> = {
  '気|を|許す': "to let one's guard down",
  '気|が|向く': 'to feel like it',
  '気|に|し過ぎる': 'to worry too much',
  '気|に|しすぎる': 'to worry too much',
  '目|が|合う': 'to make eye contact',
  '目|を|合わせる': 'to look each other in the eye',
  '甘く|見る': 'to underestimate',
  '話|に|花|が|咲く': 'to get into a lively talk',
};
/** The same in one form only. */
const FIXED_IDIOMS: Readonly<Record<string, string>> = { '待ち|に|待った': 'long-awaited', '位置|に|ついて': 'on your marks' };

const partsOf = (piece: SongPiece): FuriganaPart[] => (piece.furigana.length > 0 ? piece.furigana : [{ text: piece.surface, reading: null }]);
const baseParts = (piece: SongPiece): FuriganaPart[] => piece.base ?? partsOf(piece);
const baseOf = (piece: SongPiece): string => baseParts(piece).map((p) => p.text).join('');
const meaningOf = (piece: SongPiece): string => withoutNotes(piece.gloss ?? '').split(/[;,]/)[0].trim();

/** An idiom that begins at `i`, as the phrase of its first piece. */
function idiomAt(pieces: readonly SongPiece[], i: number): SongPiece['phrase'] | null {
  for (const size of [5, 3, 2]) {
    const own = pieces.slice(i, i + size);
    if (own.length < size) continue;
    const last = own[size - 1];
    const before = own.slice(0, -1);
    const start = before.map((p) => p.surface).join('|');
    const fixed = `${start}|${last.surface}`;
    if (Object.hasOwn(FIXED_IDIOMS, fixed)) return { size, base: own.flatMap(partsOf), gloss: FIXED_IDIOMS[fixed] };
    const key = `${start}|${baseOf(last)}`;
    if (last.kind === 'word' && Object.hasOwn(IDIOMS, key)) return { size, base: [...before.flatMap(partsOf), ...baseParts(last)], gloss: IDIOMS[key], ...(last.form ? { form: last.form } : null) };
  }
  return null;
}

/** Two pieces as one word with a meaning of its own; null when they are two. */
function oneWord(a: SongPiece, b: SongPiece): Partial<SongPiece> | null {
  if (a.kind !== 'word' || !a.gloss || a.phrase) return null;
  if (a.form === 'ます-stem' && /^がちな?$/.test(b.surface)) {
    // 伏しがちな目: "downcast eyes"
    return { gloss: baseOf(a) === '伏す' ? 'downcast' : `apt to ${meaningOf(a).replace(/^to /, '')}`, form: b.form, base: [...partsOf(a), { text: 'がち', reading: null }] };
  }
  // 電話 and the other nouns with する count as verbs too
  if (a.form || a.gloss.startsWith('to ') || b.kind !== 'word') return null;
  if (a.surface === '釘' && baseOf(b) === '付ける') return { gloss: 'to nail down', form: b.form, predicate: true, base: [...partsOf(a), ...baseParts(b)] };
  const noun = { form: undefined, base: undefined, predicate: undefined };
  if (b.surface === '越し') return { ...noun, gloss: /^(?:電話|携帯)$/.test(a.surface) ? 'over the phone' : `through the ${meaningOf(a)}` };
  if (b.surface === '感') return { ...noun, gloss: `sense of ${meaningOf(a)}` };
  if (a.surface === '最大' && b.surface === '級') return { ...noun, gloss: 'biggest' };
  if (a.surface === '闇' && /^[堕落]ち$/.test(b.surface)) return { ...noun, gloss: 'turning to the dark side' };
  return null;
}

/** 笑われたって, 空回りしたって: "even if", which the line has as a past and a って. Not 会ったって聞いた, what somebody said. */
function evenIf(pieces: readonly SongPiece[], i: number): SongPiece | null {
  const [verb, tte, next] = [pieces[i], pieces[i + 1], pieces[i + 2]];
  if (verb.kind !== 'word' || !verb.predicate || tte?.surface !== 'って' || !/(?:^| · )Past$/.test(verb.form ?? '')) return null;
  if (next && /^(?:聞|き[いく]|言|い[うっわ]|思|おも|噂|話|こと|事|の$|の?は$|ね$|よ$)/.test(next.surface)) return null;
  return {
    ...verb,
    surface: `${verb.surface}って`,
    reading: verb.reading === null ? null : `${verb.reading}って`,
    furigana: [...partsOf(verb), { text: 'って', reading: null }],
    form: verb.form?.replace(/Past$/, 'たって: even if … (casual ても)'),
  };
}

/** The line's pieces with those that belong together as one. */
export function wholeWords(pieces: readonly SongPiece[]): SongPiece[] {
  const out: SongPiece[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const even = evenIf(pieces, i);
    if (even) {
      out.push(even);
      i++;
      continue;
    }
    const [a, b] = [pieces[i], pieces[i + 1]];
    const one = b ? oneWord(a, b) : null;
    if (one) {
      out.push({ ...a, surface: a.surface + b.surface, reading: a.reading === null && b.reading === null ? null : (a.reading ?? a.surface) + (b.reading ?? b.surface), furigana: [...partsOf(a), ...partsOf(b)], wordId: null, patterns: b.patterns, ...one });
      i++;
      continue;
    }
    const phrase = a.phrase ? null : idiomAt(pieces, i);
    out.push(phrase ? { ...a, phrase } : a);
  }
  return out;
}
