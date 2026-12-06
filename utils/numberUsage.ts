import { getPattern } from './grammarPatterns';

/**
 * Numbers in a sentence (the Counters & numbers page's "In a sentence"): where the number and counter go, how long,
 * how often, about and only. Each is a grammar point already on the Lessons tab (Minna no Nihongo 11, the learner's
 * lesson notes); its note and example come from that pattern, so nothing here is new grammar text.
 */
export interface NumberUse {
  patternId: string;
  /** A short case of it, in kana and numbers. */
  head: string;
  reading?: string;
  /** What it does, in a few English words. */
  meaning: string;
  note: string;
  example: { ja: string; en: string };
}

const USES: { patternId: string; head: string; reading?: string; meaning: string }[] = [
  { patternId: 'counter-placement', head: 'りんごを4つ', reading: 'りんごを よっつ', meaning: 'Where the number goes' },
  { patternId: 'duration', head: '2か月', reading: 'にかげつ', meaning: 'How long: no particle' },
  { patternId: 'period-ni-kai', head: '週に2回', reading: 'しゅうに にかい', meaning: 'How often' },
  { patternId: 'gurai-goro', head: 'ぐらい・ごろ', meaning: 'About, around' },
  { patternId: 'dake', head: '1つだけ', reading: 'ひとつだけ', meaning: 'Only' },
];

/** The grammar points the page covers: their sheets point to Counters & numbers (utils/referencePages.ts). */
export const NUMBER_USE_PATTERN_IDS: readonly string[] = USES.map((use) => use.patternId);

export const NUMBER_USES: readonly NumberUse[] = USES.map((use) => {
  const pattern = getPattern(use.patternId);
  if (!pattern) throw new Error(`No grammar pattern ${use.patternId}`);
  return { ...use, note: pattern.note, example: pattern.example };
});
