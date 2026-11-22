import { rubySpokenText } from '@/utils/ruby';
import { lineFurigana } from '@/utils/sentence';
import { heardTexts, matchHeard, type Heard, type HeardMatch, type VoiceTarget } from '@/utils/voiceMatch';

import { breakDownTexts } from './breakdown';

/**
 * Matching what was heard against the dictionary (docs/speaking.md 3.2, shared from V1): the reading of each text the
 * recogniser wrote, from its breakdown, so another spelling or a homophone still matches by sound.
 */

/** The reading of each text, from its breakdown (blank texts are left out). */
export async function getHeardReadings(texts: readonly string[]): Promise<string[]> {
  const wanted = texts.filter((t) => t.trim() !== '');
  if (wanted.length === 0) return [];
  const breakdowns = await breakDownTexts(wanted);
  return breakdowns.map((b, i) => rubySpokenText(lineFurigana(wanted[i], b.pieces)));
}

/**
 * Whether what was heard is the word: by spelling, else by the readings of what was heard (`byReading`). The
 * breakdown runs only when the spelling misses; if it fails, the answer is the spelling's.
 */
export async function matchHeardWord(expected: VoiceTarget, heard: Heard): Promise<HeardMatch> {
  const spelled = matchHeard(expected, heard);
  if (spelled.matched) return spelled;
  const readings = await getHeardReadings(heardTexts(heard)).catch(() => []);
  return matchHeard(expected, heard, readings);
}
