import type { Morpheme } from '@/utils/parse/lattice';

/**
 * Part of speech and particle roles for the pieces of a breakdown, read from the morphological analysis
 * (docs/breakdown.md 6.5). The mapping is a table keyed by UniDic's own tags: nothing here is a rule about Japanese,
 * and a piece the analysis does not cover simply gets nothing, so everything falls back to what it did before.
 */

/** A coarse part of speech, in the words the app shows. */
export type CoarsePos =
  | 'noun'
  | 'pronoun'
  | 'verb'
  | 'adjective'
  | 'na-adjective'
  | 'adverb'
  | 'prenoun'
  | 'conjunction'
  | 'interjection'
  | 'prefix'
  | 'suffix'
  | 'particle'
  | 'auxiliary'
  | 'symbol'
  | 'other';

/**
 * What a particle (or the copula) does, from UniDic's second level:
 * 格助詞 `case` (を, に, が as subject, と "with", から "from"; の is `adnominal`), 接続助詞 `conj` (て, が "but",
 * から "because", と "when"), 係助詞 `topic` (は, も), 副助詞 `focus` (だけ, しか), 準体助詞 `nominaliser` (行くのが),
 * 終助詞 `final` (ね, よ, か), and だ / です `copula`.
 */
export type ParticleRole = 'case' | 'conj' | 'topic' | 'focus' | 'adnominal' | 'nominaliser' | 'final' | 'copula';

const POS: Readonly<Record<string, CoarsePos>> = {
  名詞: 'noun',
  代名詞: 'pronoun',
  動詞: 'verb',
  形容詞: 'adjective',
  形状詞: 'na-adjective',
  副詞: 'adverb',
  連体詞: 'prenoun',
  接続詞: 'conjunction',
  感動詞: 'interjection',
  接頭辞: 'prefix',
  接尾辞: 'suffix',
  助詞: 'particle',
  助動詞: 'auxiliary',
  記号: 'symbol',
  補助記号: 'symbol',
  空白: 'symbol',
};

const PARTICLE_ROLES: Readonly<Record<string, ParticleRole>> = {
  格助詞: 'case',
  接続助詞: 'conj',
  係助詞: 'topic',
  副助詞: 'focus',
  準体助詞: 'nominaliser',
  終助詞: 'final',
};

/** The coarse part of speech of a UniDic part-of-speech list (['助詞', '格助詞'], or GSD's xpos split on '-'). */
export function coarsePos(pos: readonly string[]): CoarsePos {
  return POS[pos[0]] ?? 'other';
}

/** The role of a particle or copula morpheme, or undefined for anything else (and for words the analysis guessed). */
export function particleRole(m: Pick<Morpheme, 'pos' | 'surface' | 'lemma'> & { unknown?: boolean }): ParticleRole | undefined {
  if (m.unknown) return undefined;
  if (m.pos[0] === '助詞') {
    const role = PARTICLE_ROLES[m.pos[1]];
    // UniDic files the linking の with the case particles; what it does is join two nouns.
    return role === 'case' && m.surface === 'の' ? 'adnominal' : role;
  }
  if (m.pos[0] === '助動詞' && (m.lemma === 'だ' || m.lemma === 'です')) return 'copula';
  return undefined;
}

/** Short labels for the app, in English ("な-adjective" and "い-adjective", never romaji). */
export const POS_LABELS: Readonly<Record<CoarsePos, string>> = {
  noun: 'noun',
  pronoun: 'pronoun',
  verb: 'verb',
  adjective: 'い-adjective',
  'na-adjective': 'な-adjective',
  adverb: 'adverb',
  prenoun: 'word before a noun',
  conjunction: 'conjunction',
  interjection: 'interjection',
  prefix: 'prefix',
  suffix: 'suffix',
  particle: 'particle',
  auxiliary: 'auxiliary',
  symbol: 'symbol',
  other: '',
};

/** What a particle is doing in this sentence, for the label under a grammar piece. */
export const ROLE_LABELS: Readonly<Record<ParticleRole, string>> = {
  case: 'case particle: marks what a word does in the clause',
  conj: 'joins two clauses',
  topic: 'topic / emphasis particle',
  focus: 'limiting particle',
  adnominal: 'links two nouns',
  nominaliser: 'turns the clause before it into a noun',
  final: 'sentence-ending particle',
  copula: 'copula: is / to be',
};

/** What `annotatePieces` reads and adds; the breakdown's `Piece` has these as optional fields. */
interface Annotatable {
  kind: string;
  start: number;
  text: string;
  pos?: CoarsePos;
  role?: ParticleRole;
  cut?: true;
}

/**
 * Whether a piece's start or end falls inside a morpheme (not on the edge between two), so the analysers disagree;
 * `agrees` excuses a morpheme the breakdown splits without being wrong.
 */
function isCut(piece: { start: number; text: string }, morphemes: readonly Morpheme[], agrees: (m: Morpheme) => boolean): boolean {
  const end = piece.start + piece.text.length;
  const inside = (at: number) => {
    const m = morphemes.find((x) => x.start <= at && at < x.start + x.surface.length);
    return m !== undefined && m.start !== at && !agrees(m);
  };
  if (inside(piece.start)) return true;
  // The end is cut when the morpheme holding the piece's last character goes on past it.
  const last = morphemes.find((x) => x.start <= end - 1 && end - 1 < x.start + x.surface.length);
  return last !== undefined && last.start + last.surface.length > end && !agrees(last);
}

/**
 * Gives every piece the part of speech of its head morpheme: the first one in it, passing over a prefix when something
 * follows inside the piece (お茶 is a noun, 真最中 too). For words and grammar pieces whose head is a particle or the
 * copula it also gives the role. A piece that begins inside a morpheme takes the one it begins in. A word piece whose
 * start or end falls inside a morpheme gets `cut` (7.6), unless `splitAgrees` says that morpheme's pieces are a right
 * split of it (7.6.4). Punctuation and pieces no morpheme covers are left as they are.
 */
export function annotatePieces<T extends Annotatable>(
  pieces: readonly T[],
  morphemes: readonly Morpheme[],
  splitAgrees: (morpheme: Morpheme, inside: readonly T[]) => boolean = () => false,
): T[] {
  const agrees = (m: Morpheme) => {
    const end = m.start + m.surface.length;
    return splitAgrees(m, pieces.filter((p) => p.kind !== 'punctuation' && p.start < end && p.start + p.text.length > m.start));
  };
  return pieces.map((piece) => {
    if (piece.kind === 'punctuation') return piece;
    const end = piece.start + piece.text.length;
    let at = -1;
    for (let i = 0; i < morphemes.length; i += 1) {
      const m = morphemes[i];
      if (m.start <= piece.start && piece.start < m.start + m.surface.length) {
        at = i;
        break;
      }
      if (m.start > piece.start) break;
    }
    if (at < 0) return piece;
    let head = morphemes[at];
    // お茶, 真最中: the prefix is not what the piece is, if a morpheme of the piece follows it.
    for (let i = at; i + 1 < morphemes.length && head.pos[0] === '接頭辞' && morphemes[i + 1].start < end; i += 1) head = morphemes[i + 1];
    const role = piece.kind === 'unknown' ? undefined : particleRole(head);
    const analysed = role ? { ...piece, pos: coarsePos(head.pos), role } : { ...piece, pos: coarsePos(head.pos) };
    return piece.kind === 'word' && isCut(piece, morphemes, agrees) ? { ...analysed, cut: true as const } : analysed;
  });
}
