import { baseGloss, englishForm, isSuruUse, suruForm } from '@/utils/formEnglish';
import { stripRuby } from '@/utils/ruby';
import type { Piece } from '@/utils/sentence';

export type ContentPiece = Exclude<Piece, { kind: 'punctuation' }>;

/** What an unread piece the show says again and again is called (utils/showTerms.ts, docs/breakdown.md 7.6.5). */
export const TERM_LABEL = 'show word';

/** A particle's one meaning where its role is known; others keep the table's. */
const BY_ROLE: Readonly<Record<string, string>> = {
  'が:case': 'subject',
  'が:conj': 'but',
  'と:conj': 'when / if',
  'から:case': 'from',
  'から:conj': 'because',
  'で:copula': 'is …, and',
};

const isVerb = (conjugation: string | null) => Boolean(conjugation?.startsWith('v') && conjugation !== 'vs');

/**
 * The few words of English for a piece, as the Breakdown page and the overlay show them: a word's form in English
 * (食べられなかった: couldn't eat) or its first gloss, a particle's role.
 */
export function gloss(piece: ContentPiece, isTerm = false): string {
  if (piece.kind === 'unknown') return piece.name ? 'name' : piece.sound ? 'sound' : isTerm ? TERM_LABEL : '?';
  // が, と, から and で say what they do on this line, where the analysis settles it.
  if (piece.kind === 'grammar') return (piece.role && BY_ROLE[`${piece.grammar.text}:${piece.role}`]) || stripRuby(piece.grammar.meaning).split(':')[0];
  // What a sentence's last word does there (な, よかった after ば) is what it says.
  if (piece.ending) return piece.ending;
  const { word, steps } = piece.match;
  const first = word.senses[0]?.glosses[0] ?? word.meaning;
  const verb = isVerb(word.conjugation);
  // お and ご before a word: the dictionary's "honorific/polite/humble prefix", short.
  if (word.word === '御' && /^(?:お|ご|御)$/.test(piece.text)) return `polite ${piece.text === 'ご' ? 'go' : 'o'}-`;
  // A する noun says its verb, or stays the noun: never "is departure".
  const noun = isSuruUse(word, piece.text);
  const plain = noun ? (suruForm(word.word, first, []) ?? baseGloss(first, false)) : baseGloss(first, verb);
  // しなくていい: nobody has to.
  if (piece.teUse === 'needless') return `not have to ${plain.replace(/^to /, '')}`;
  if (piece.teUse === 'may') return `may ${noun ? plain : baseGloss(first, verb)}`;
  if (piece.teUse) {
    const said = noun ? plain : (englishForm(first, steps.slice(0, -1), verb, word.word) ?? plain);
    return piece.teUse === 'asks' ? `please ${said.replace(/^is\b/, 'be')}` : said;
  }
  if (noun && steps.length > 0) {
    return suruForm(word.word, first, steps) ?? `${steps.some((s) => /Negative|negative/.test(s)) ? 'not: ' : ''}${baseGloss(first, false)}`;
  }
  // 欲しい, 好き with nothing on them are verbs in English too
  const asVerb = /^(?:wanting|liking|disliking)\b/.test(baseGloss(first, false));
  const formed = (steps.length > 0 || asVerb) && word.conjugation ? englishForm(first, steps, verb, word.word) : null;
  return formed ?? baseGloss(first, verb);
}
