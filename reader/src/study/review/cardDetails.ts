import { getCardExample, type CardExample } from '@/services/db/cardExample';
import { getCustomSentences, getKanjiDetails, getWordDetails } from '@/services/db/queries';
import type { CustomSentence, KanjiDetails, WordDetails } from '@/types/kanji';
import type { Flashcard } from '@/types/review';
import { spokenReadings } from '@/utils/reviewPrompt';
import { politeVerb } from '@/utils/wordReview';

/** What a card's back shows, loaded with the same queries as KanjiApp's FlashcardBack. */
export type CardDetails =
  | { kind: 'kanji'; kanji: KanjiDetails; sentences: CustomSentence[] }
  | { kind: 'word'; word: WordDetails; example: CardExample | null };

export async function loadCardDetails(card: Flashcard): Promise<CardDetails | null> {
  if (card.kind === 'kanji') {
    const kanji = await getKanjiDetails(card.label);
    return kanji ? { kind: 'kanji', kanji, sentences: await getCustomSentences(kanji.id) } : null;
  }
  const word = await getWordDetails(card.refId);
  return word ? { kind: 'word', word, example: await getCardExample(word.sentences, word.id) } : null;
}

/** What 🔊 says: the word (in the ます form when shown so), or a kanji's first on and kun reading. */
export function spokenText(card: Flashcard, details: CardDetails | null, politeVerbs: boolean): string | null {
  if (card.kind === 'word') {
    const polite = politeVerbs && card.reading ? politeVerb({ ...card, word: card.label, reading: card.reading }) : null;
    return polite?.reading ?? card.reading ?? card.label;
  }
  return details?.kind === 'kanji' ? spokenReadings(details.kanji) : null;
}
