import type { Sense } from '@/types/kanji';

/** Learner-facing names for JMdict part-of-speech codes. Godan (v5*) codes are handled separately. */
const POS_LABELS: Record<string, string> = {
  'adj-i': 'い-adjective',
  'adj-ix': 'い-adjective (いい/よい)',
  'adj-na': 'な-adjective',
  'adj-no': 'takes の',
  'adj-t': 'taru adjective',
  'adj-f': 'before nouns',
  'adj-pn': 'pre-noun adjectival',
  'adj-ku': 'ku-adjective (archaic)',
  'adj-nari': 'archaic adjective',
  'adj-shiku': 'archaic adjective',
  n: 'noun',
  'n-suf': 'noun suffix',
  'n-pref': 'noun prefix',
  pn: 'pronoun',
  num: 'number',
  ctr: 'counter',
  v1: 'ru-verb (ichidan)',
  'v1-s': 'ru-verb (くれる)',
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
  'v2h-k': 'nidan verb (archaic)',
  'v2h-s': 'nidan verb (archaic)',
  'v2k-s': 'nidan verb (archaic)',
  'v2m-s': 'nidan verb (archaic)',
  'v2n-s': 'nidan verb (archaic)',
  'v2r-s': 'nidan verb (archaic)',
  v4b: 'yodan verb (archaic)',
  v4k: 'yodan verb (archaic)',
  v4r: 'yodan verb (archaic)',
  v4s: 'yodan verb (archaic)',
  v4t: 'yodan verb (archaic)',
  vn: 'archaic verb',
  vr: 'archaic verb',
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

/** Labels of the adjective classes (words.conjugation) and of the sense code that says a noun takes の. */
const ADJECTIVE_LABELS: ReadonlySet<string> = new Set([
  'な-adjective',
  'の-adjective',
  'い-adjective',
  'い-adjective (いい/よい)',
  'takes の',
]);

/**
 * The name of a word's own class (words.conjugation), for the type line. 'adj-no' is "の-adjective" here
 * (as a sense code it only says a noun can take の, "takes の").
 */
function classLabel(code: string): string {
  return code === 'adj-no' ? 'の-adjective' : posLabel(code);
}

/**
 * What kind of word this is: e.g. "な-adjective · noun" or "ru-verb (ichidan) · transitive". It follows the
 * word's class (the form the headword shows: 暇な is a な-adjective), and the first sense's part of speech
 * adds to it. Without a class it is the first sense's alone. Empty when the dictionary gives no part of speech.
 */
export function wordType(senses: Sense[], conjugation: string | null = null): string {
  const labels = posLabels(senses[0]?.pos ?? []);
  if (!conjugation) return labels.join(' · ');
  const own = classLabel(conjugation);
  // Another adjective class in the first sense loses to the word's own (の, too, when the class says it).
  const rest = labels.filter((l) => l === own || !ADJECTIVE_LABELS.has(l) || (l === 'takes の' && conjugation !== 'adj-no'));
  if (rest.includes(own)) return rest.join(' · ');
  // 暇 starts as a noun: the class leads, and the "also a noun" badge (utils/grammarNotes.ts) says the rest.
  const startsAsNoun = senses[0]?.pos[0] === 'n';
  return [own, ...rest.filter((l) => !(startsAsNoun && l === 'noun'))].join(' · ');
}
