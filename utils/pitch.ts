/**
 * Pitch accent (Tokyo standard) from a downstep position: which morae are high, and the name of the
 * pattern. Accent n: 0 = flat (heiban: low, then high, and a following particle stays high); 1 = high
 * first mora, then low (atamadaka); 2+ = low, high up to mora n, then low (nakadaka; odaka when n is the
 * last mora, so only a following particle drops).
 */

const SMALL_KANA = /^[ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ]$/;

/** Splits a kana reading into morae: きょう -> きょ・う, がっこう -> が・っ・こ・う. */
export function splitMorae(reading: string): string[] {
  const morae: string[] = [];
  for (const ch of reading) {
    if (SMALL_KANA.test(ch) && morae.length > 0) morae[morae.length - 1] += ch;
    else morae.push(ch);
  }
  return morae;
}

export type PitchName = 'heiban' | 'atamadaka' | 'nakadaka' | 'odaka';

export interface PitchPattern {
  morae: string[];
  /** One per mora. */
  high: boolean[];
  /** Whether a particle after the word (が, を) is high. */
  particleHigh: boolean;
  /** Index of the last high mora before the pitch drops, or null for a flat word. */
  dropAfter: number | null;
  name: PitchName;
}

export function pitchPattern(reading: string, accent: number): PitchPattern {
  const morae = splitMorae(reading);
  const count = morae.length;
  const high = morae.map((_, i) => {
    if (accent === 0) return i > 0;
    if (accent === 1) return i === 0;
    return i > 0 && i < accent;
  });
  const name: PitchName =
    accent === 0 ? 'heiban' : accent === 1 ? 'atamadaka' : accent >= count ? 'odaka' : 'nakadaka';
  return {
    morae,
    high,
    particleHigh: accent === 0,
    dropAfter: accent === 0 ? null : Math.min(accent, count) - 1,
    name,
  };
}

export const PITCH_NAMES: Record<PitchName, { japanese: string; english: string }> = {
  heiban: { japanese: '平板', english: 'flat: low, then high; stays high' },
  atamadaka: { japanese: '頭高', english: 'high first, then drops' },
  nakadaka: { japanese: '中高', english: 'rises, then drops inside the word' },
  odaka: { japanese: '尾高', english: 'rises, drops only after the word' },
};
