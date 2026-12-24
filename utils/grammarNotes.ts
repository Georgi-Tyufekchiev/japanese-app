import type { Sense } from '@/types/kanji';
import { adverbPartner, isAdverb, type AdverbPartner } from '@/utils/adverbs';
import { adjectiveLinker, conjugate, wordGroup } from '@/utils/conjugation';
import { rubyFromReading } from '@/utils/ruby';

/**
 * Short, beginner-level notes about how a verb or adjective behaves, derived from its JMdict codes:
 * which group it is in and why, irregular forms, transitivity, and other uses (as a noun, with の).
 *
 * The notes are in ruby bracket syntax (utils/ruby.ts): the word's own forms carry the reading the conjugation tables
 * give them (`rubyFromReading`, 食[た]べない), so the screens draw them with furigana (RubyNote / reader RubyText) and
 * anything plain uses `stripRuby`.
 */

interface NoteInput {
  word: string;
  reading: string;
  senses: Sense[];
  conjugation: string | null;
}

/** A form of the word as plain text (for the notes' own tests of it). */
function plainForm(input: NoteInput, key: string): string {
  const found = conjugate(input.word, input.reading, input.conjugation).find((f) => f.key === key);
  if (!found) return '';
  return usuallyKana(input.senses) ? found.reading : found.written;
}

/** A form of the word with its reading from the conjugation (kana when the word is usually written in kana). */
function form(input: NoteInput, key: string): string {
  const found = conjugate(input.word, input.reading, input.conjugation).find((f) => f.key === key);
  if (!found) return '';
  return usuallyKana(input.senses) ? found.reading : rubyFromReading(found.written, found.reading);
}

/** JMdict marks words usually written in kana (分かる -> わかる) with 'uk' on their first sense: the dictionary's first, also when another leads here. */
export function usuallyKana(senses: Sense[]): boolean {
  const first = senses[0]?.moved === undefined ? senses[0] : senses[1];
  return first?.misc.includes('uk') ?? false;
}

/** The form to show for a word: kana when it is usually written in kana. */
export function displayForm(word: { word: string; reading: string; senses: Sense[] }): string {
  return usuallyKana(word.senses) ? word.reading : word.word;
}

/** The form to show for a word with its reading over the kanji (ruby text, utils/ruby.ts); kana when it is usually written in kana. */
export function displayRuby(word: { word: string; reading: string; senses: Sense[] }): string {
  return usuallyKana(word.senses) ? word.reading : rubyFromReading(word.word, word.reading);
}

/** The fixed partner of an adverb (全然 + negative), when one of its senses is an adverb. */
export function partnerOf(input: { reading: string; senses: Sense[] }): AdverbPartner | undefined {
  return input.senses.some((s) => s.pos.includes('adv') || s.pos.includes('adv-to'))
    ? adverbPartner(input.reading)
    : undefined;
}

/** The form to learn, as plain text: a な-adjective with its な (静かな), a の-adjective with its の (普通の). */
export function fullForm(word: { word: string; reading: string; senses: Sense[]; conjugation: string | null }): string {
  return `${displayForm(word)}${adjectiveLinker(word.conjugation)}`;
}

/** A u-verb ending in -iru / -eru looks like a ru-verb (帰る, 入る, 知る). */
const LOOKS_LIKE_RU_VERB = /[いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ]る$/;

export interface WordBadge {
  label: string;
  /** 'warning': a trap to remember; 'info': worth knowing. */
  tone: 'warning' | 'info';
}

/** Short flags for words that break the pattern of their group, shown next to the word. */
export function wordBadges(input: NoteInput): WordBadge[] {
  const { reading, senses, conjugation: code } = input;
  const badges: WordBadge[] = [];
  const firstPos = senses[0]?.pos ?? [];
  if (code === 'adj-na') {
    // By sound: 有名 is read ゆうめい, which looks like an い-adjective in kana.
    if (reading.endsWith('い')) badges.push({ label: 'ends in い · still な', tone: 'warning' });
    if (firstPos[0] === 'n') badges.push({ label: 'also a noun', tone: 'info' });
  }
  if (code === 'adj-no' && firstPos[0] === 'n') badges.push({ label: 'also a noun', tone: 'info' });
  if (code === 'v5r' && LOOKS_LIKE_RU_VERB.test(reading)) badges.push({ label: 'looks like a ru-verb', tone: 'warning' });
  if (
    code === 'vk' ||
    code === 'v5k-s' ||
    code === 'v5r-i' ||
    code === 'v5aru' ||
    code === 'adj-ix' ||
    (code === 'vs-i' && reading === 'する')
  ) {
    badges.push({ label: 'irregular', tone: 'warning' });
  }
  const partner = partnerOf(input);
  if (partner) badges.push({ label: partner.partner, tone: 'info' });
  return badges;
}

/** Notes for a word that doesn't conjugate: adverbs (their fixed partner, と). */
function adverbNotes(input: NoteInput): string[] {
  const notes: string[] = [];
  const partner = partnerOf(input);
  if (partner) notes.push(partner.note);
  if (isAdverb(input.senses) && input.senses[0].pos.includes('adv-to')) {
    notes.push(`Can take と before the verb: ${displayRuby(input)}(と) + verb.`);
  }
  if (notes.length > 0 && usuallyKana(input.senses) && input.word !== input.reading) {
    notes.push(`Usually written in kana: ${input.reading}.`);
  }
  return notes;
}

export function grammarNotes(input: NoteInput): string[] {
  const { reading, senses, conjugation: code } = input;
  const group = wordGroup(code);
  if (!group || !code) return adverbNotes(input);
  const pos = new Set(senses.flatMap((s) => s.pos));
  const firstPos = senses[0]?.pos ?? [];
  const shown = displayRuby(input);
  const notes: string[] = [];

  switch (group) {
    case 'u-verb':
      if (code === 'v5k-s') notes.push(`Irregular て-form: ${form(input, 'te')}, ${form(input, 'ta')} (not ～いて).`);
      else if (code === 'v5r-i') notes.push(`Its negative is simply ない (not あらない): ない, なかった.`);
      else if (code === 'v5aru') {
        notes.push(`Honorific verb: the polite form and the command drop the ら-row: ${form(input, 'masu')}, ${form(input, 'imperative')}.`);
      } else if (code === 'v5u-s') notes.push(`Old-style て-form: ${form(input, 'te')}.`);
      else if (LOOKS_LIKE_RU_VERB.test(reading)) {
        notes.push(`Ends in ～${reading.slice(-2)} like a ru-verb, but it is a u-verb: ${form(input, 'nai')}, ${form(input, 'masu')}.`);
      } else {
        notes.push(`u-verb (godan): the last kana changes row — ${form(input, 'nai')}, ${form(input, 'masu')}, ${form(input, 'te')}.`);
      }
      break;
    case 'ru-verb':
      if (code === 'vz') notes.push(`Literary ～ずる verb; today it conjugates like ～じる: ${form(input, 'nai')}, ${form(input, 'te')}.`);
      else notes.push(`ru-verb (ichidan): drop る and add the ending — ${form(input, 'nai')}, ${form(input, 'masu')}, ${form(input, 'te')}.`);
      if (code === 'v1-s') notes.push(`Its command form is ${form(input, 'imperative')}.`);
      break;
    case 'irregular':
      notes.push(`Irregular: the reading of 来 changes — こない, きます, くれば, こられる.`);
      break;
    case 'suru-verb':
      if (reading === 'する') notes.push('Irregular: します, しない, して. "Can do" is a different verb: できる.');
      else if (code === 'vs-s' && !plainForm(input, 'nai').endsWith('しない')) {
        // 愛する: a few of these lean on the u-verb forms (conjugation.ts GODAN_LEANING_SURU).
        notes.push(`A する verb that leans on the u-verb forms: ${form(input, 'masu')}, ${form(input, 'nai')} (not ～しない).`);
      } else notes.push(`Conjugates like する: ${form(input, 'masu')}, ${form(input, 'nai')}.`);
      break;
    case 'suru-noun':
      if (isAdverb(senses)) notes.push(`An adverb that also becomes a verb with する: ${shown}する.`);
      else notes.push(`A noun that becomes a verb with する: ${shown}する. You can also say ${shown}をする.`);
      break;
    case 'i-adjective':
      if (code === 'adj-ix') notes.push(`Conjugates from よい: ${form(input, 'kunai')}, ${form(input, 'katta')} (never いくない).`);
      else notes.push(`い-adjective: replace the final い — ${form(input, 'kunai')}, ${form(input, 'katta')}, ${form(input, 'kute')}.`);
      notes.push(`Goes straight before a noun: ${shown} + noun.`);
      break;
    case 'na-adjective':
      if (reading.endsWith('い')) notes.push(`Ends in い but is a な-adjective: ${form(input, 'na')}, ${form(input, 'janai')} (not ～くない).`);
      notes.push(`Takes な before a noun (${form(input, 'na')} + noun) and だ / です at the end of a sentence.`);
      if (pos.has('adj-no')) notes.push(`Can also take の before a noun: ${shown}の + noun.`);
      break;
    case 'no-adjective':
      notes.push(`Takes の before a noun (${shown}の + noun); it doesn't conjugate.`);
      break;
  }

  if (code === 'vs' && pos.has('adj-na')) notes.push(`Also a な-adjective: ${shown}な.`);
  if (group !== 'suru-noun' && group !== 'i-adjective' && group !== 'na-adjective' && group !== 'no-adjective') {
    if (firstPos.includes('vt')) notes.push('Transitive: acts on something, marked with を (ドアを開[あ]ける).');
    else if (firstPos.includes('vi')) notes.push('Intransitive: no object; it tells what happens, not who did it (ドアが開[あ]く).');
  }
  if (group === 'na-adjective' || group === 'i-adjective' || group === 'no-adjective') {
    if (code !== 'vs' && pos.has('vs')) notes.push(`Also a する verb: ${shown}する.`);
    if (firstPos.includes('n')) notes.push('Also used as a noun.');
  }
  const partner = partnerOf(input);
  if (partner) notes.push(partner.note);
  if (usuallyKana(senses) && input.word !== reading) notes.push(`Usually written in kana: ${reading}.`);
  return notes;
}
