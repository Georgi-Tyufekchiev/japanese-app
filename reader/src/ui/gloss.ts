import { baseGloss, englishForm } from '@/utils/formEnglish';
import { stripRuby } from '@/utils/ruby';
import type { Piece } from '@/utils/sentence';

export type ContentPiece = Exclude<Piece, { kind: 'punctuation' }>;

/** What an unread piece the show says again and again is called (utils/showTerms.ts, docs/breakdown.md 7.6.5). */
export const TERM_LABEL = 'show word';

const isVerb = (conjugation: string | null) => Boolean(conjugation?.startsWith('v') && conjugation !== 'vs');

/**
 * The few words of English for a piece, as the Breakdown page and the overlay show them: a word's form in English
 * (食べられなかった: couldn't eat) or its first gloss, a particle's role.
 */
export function gloss(piece: ContentPiece, isTerm = false): string {
  if (piece.kind === 'unknown') return piece.name ? 'name' : piece.sound ? 'sound' : isTerm ? TERM_LABEL : '?';
  if (piece.kind === 'grammar') return stripRuby(piece.grammar.meaning).split(':')[0];
  const { word, steps } = piece.match;
  const first = word.senses[0]?.glosses[0] ?? word.meaning;
  const verb = isVerb(word.conjugation);
  const formed = steps.length > 0 && word.conjugation ? englishForm(first, steps, verb) : null;
  return formed ?? baseGloss(first, verb);
}
