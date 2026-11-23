import type { CardStyle, Flashcard } from '@/types/review';

import { conjugate } from './conjugation';
import type { HeardMatch, VoiceTarget } from './voiceMatch';

/**
 * Cards answered aloud (docs/speaking.md 4.2, 5.4): which flashcards get the microphone, what saying them is matched
 * against, and the line the back opens with. Nothing heard is graded: the learner still rates the card.
 */

/** How long a card listens at most (a pause after speech ends it sooner). */
export const CARD_LISTEN_SECONDS = 6;

const KANJI = /[\p{Script=Han}々〆]/u;

/**
 * What the learner says for this card, or null when it gets no microphone: a word's English -> Japanese card, and a
 * word's reading card written with kanji (a kana word's reading is on the card already, as it is with the reading
 * shown on the front). Kanji cards, introductions, listening and context cards have none.
 */
export function cardVoiceTarget(
  card: Pick<Flashcard, 'kind' | 'label' | 'reading' | 'conjugation' | 'produce' | 'intro'>,
  style: CardStyle,
  { readingOnFront = false }: { readingOnFront?: boolean } = {},
): VoiceTarget | null {
  if (card.kind !== 'word' || card.intro || !card.reading) return null;
  if (style === 'read') {
    if (readingOnFront || !KANJI.test(card.label)) return null;
  } else if (style !== 'produce') {
    return null;
  }
  // Its forms count as the word (食べます for 食べる), written and in kana.
  const forms = conjugate(card.label, card.reading, card.conjugation).flatMap((form) => [form.written, form.reading]);
  return { text: card.label, reading: card.reading, accept: [...new Set(forms)] };
}

/** Punctuation the recogniser puts around what was said. */
const EDGE_PUNCTUATION = /^[\s。、．，.,！？!?]+|[\s。、．，.,！？!?]+$/gu;

/** The back's first line: "Heard: 食べます · same word", or "Heard: 食べ物" when it is another word. */
export function heardLine(transcript: string, match: HeardMatch): string {
  const heard = transcript.replace(EDGE_PUNCTUATION, '');
  return match.matched ? `Heard: ${heard} · same word` : `Heard: ${heard}`;
}

/** Whether the recogniser wrote anything at all (nothing heard leaves the card as it was). */
export const heardAnything = (transcript: string): boolean => transcript.replace(EDGE_PUNCTUATION, '') !== '';
