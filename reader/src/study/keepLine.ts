import { saveLine } from '@/services/db/savedLines';

import { sentenceRecords, type KnownEnglish } from './sentenceEnglish';

/**
 * Saves a sentence from Breakdown as a line of its own. What is held is read again first, whatever the page shows: a
 * sentence saved meanwhile is left as it is, and a read that fails throws before anything is written. A person's
 * English goes with the line; the AI's (`aiEnglish`) only when there is none.
 */
export async function keepLine(text: string, aiEnglish: () => Promise<KnownEnglish | null>): Promise<void> {
  const held = await sentenceRecords([text]);
  if (held.saved.has(text)) return;
  const english = held.english.get(text) ?? (await aiEnglish());
  await saveLine({
    text,
    translation: english?.translation.slice(0, 500) ?? '',
    translationBy: english?.translationBy ?? null,
    card: null,
    wordId: null,
    sourceKind: 'text',
    sourceRef: 'breakdown',
    sourceTitle: 'Breakdown',
    startMs: null,
    endMs: null,
  });
}
