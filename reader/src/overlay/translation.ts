import type { SentenceBreakdown } from '@/services/db/breakdown';

import { contextAt, type LineContext } from '../ai/context';
import type { About } from '../ai/prepare';
import { useLyrics } from '../lyrics/store';
import { player } from './player';

/**
 * What the AI is told about a line: its neighbours and the title. A line's card and "Translate lines" are both fed from
 * here (the button gets the title and takes the texts from the same lines), so the card finds the batch's answer.
 */
export function translationAbout(): About {
  const song = useLyrics.getState().song;
  return { title: song?.title ?? player()?.source().title ?? null, song: !!song };
}

export function cardContext(lines: readonly (SentenceBreakdown | null)[], index: number): LineContext | null {
  const { title, song } = translationAbout();
  return contextAt(
    lines.map((line) => line?.text),
    index,
    title,
    song,
  );
}
