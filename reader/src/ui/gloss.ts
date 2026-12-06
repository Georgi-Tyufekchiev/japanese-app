import { baseGloss, englishForm } from '@/utils/formEnglish';
import { stripRuby } from '@/utils/ruby';
import type { Piece } from '@/utils/sentence';

export type ContentPiece = Exclude<Piece, { kind: 'punctuation' }>;

const isVerb = (conjugation: string | null) => Boolean(conjugation?.startsWith('v') && conjugation !== 'vs');

/**
 * The few words of English for a piece, as the Breakdown page and the overlay show them: a word's form in English
 * (食べられなかった: couldn't eat) or its first gloss, a particle's role.
 */
export function gloss(piece: ContentPiece): string {
  if (piece.kind === 'unknown') return piece.name ? 'name' : piece.sound ? 'sound' : '?';
  if (piece.kind === 'grammar') return stripRuby(piece.grammar.meaning).split(':')[0];
  const { word, steps } = piece.match;
  const first = word.senses[0]?.glosses[0] ?? word.meaning;
  const verb = isVerb(word.conjugation);
  const formed = steps.length > 0 && word.conjugation ? englishForm(first, steps, verb) : null;
  return formed ?? baseGloss(first, verb);
}
