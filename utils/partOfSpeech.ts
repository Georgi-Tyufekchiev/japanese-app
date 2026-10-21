import type { Sense } from '@/types/kanji';

/** Learner-facing names for JMdict part-of-speech codes. Godan (v5*) codes are handled separately. */
const POS_LABELS: Record<string, string> = {
  'adj-i': 'i-adjective',
  'adj-ix': 'i-adjective (いい/よい)',
  'adj-na': 'na-adjective',
  'adj-no': 'takes の',
  'adj-t': 'taru adjective',
  'adj-f': 'before nouns',
  'adj-pn': 'pre-noun adjectival',
  'adj-ku': 'ku-adjective (archaic)',
  n: 'noun',
  'n-suf': 'noun suffix',
  'n-pref': 'noun prefix',
  pn: 'pronoun',
  num: 'number',
  ctr: 'counter',
  v1: 'ru-verb (ichidan)',
  'v5k-s': 'u-verb (行く)',
  'v5r-i': 'u-verb (irregular)',
  v5aru: 'u-verb (-aru)',
  vk: 'irregular verb (来る)',
  vs: 'する verb',
  'vs-s': 'する verb',
  'vs-i': 'する verb',
  'vs-c': 'す verb',
  vz: 'ずる verb',
  'v2a-s': 'nidan verb (archaic)',
  v4b: 'yodan verb (archaic)',
  vt: 'transitive',
  vi: 'intransitive',
  adv: 'adverb',
  'adv-to': 'adverb (と)',
  exp: 'expression',
  int: 'interjection',
  conj: 'conjunction',
  prt: 'particle',
  suf: 'suffix',
  pref: 'prefix',
  aux: 'auxiliary',
  'aux-v': 'auxiliary verb',
  'aux-adj': 'auxiliary adjective',
  cop: 'copula',
  unc: 'unclassified',
};

/** "adj-na" -> "na-adjective", "v5r" -> "u-verb (godan)"; unknown codes are returned unchanged. */
export function posLabel(code: string): string {
  return POS_LABELS[code] ?? (/^v5/.test(code) ? 'u-verb (godan)' : code);
}

/** Readable labels for a list of codes, without duplicates (vs and vs-i are both "する verb"). */
export function posLabels(codes: string[]): string[] {
  return [...new Set(codes.map(posLabel))];
}

/**
 * What kind of word this is, from its first sense: e.g. "na-adjective · noun" or
 * "ru-verb (ichidan) · transitive". Empty when the dictionary gives no part of speech.
 */
export function wordType(senses: Sense[]): string {
  return posLabels(senses[0]?.pos ?? []).join(' · ');
}
