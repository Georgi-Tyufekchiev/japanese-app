import { conjugate, type ConjugatedForm } from '@/utils/conjugation';

/**
 * Verb forms: a reference page in the Lessons tab. The three verb groups with a model verb each, and a table of the
 * main forms, every cell built by utils/conjugation.ts (never typed by hand), so the page makes no grammar claim of its
 * own: each row names its form and points to its grammar pattern (utils/grammarPatterns.ts). The learner's own verb
 * goes through the same table.
 */

/** A verb the table is built for: its spelling, reading and JMdict conjugation code. */
export interface TableVerb {
  written: string;
  reading: string;
  code: string;
}

/** A model verb of one of the groups. */
export interface ModelVerb extends TableVerb {
  meaning: string;
}

/** A verb group with its model verbs (the names the Words tab uses: `WORD_GROUP_LABELS`). */
export interface VerbGroup {
  title: string;
  verbs: readonly ModelVerb[];
}

export const VERB_GROUPS: readonly VerbGroup[] = [
  { title: 'u-verb', verbs: [{ written: '書く', reading: 'かく', code: 'v5k', meaning: 'to write' }] },
  { title: 'ru-verb', verbs: [{ written: '食べる', reading: 'たべる', code: 'v1', meaning: 'to eat' }] },
  {
    title: 'Irregular',
    verbs: [
      { written: 'する', reading: 'する', code: 'vs-i', meaning: 'to do' },
      { written: '来る', reading: 'くる', code: 'vk', meaning: 'to come' },
    ],
  },
];

/** The model verbs, in table order. */
export const MODEL_VERBS: readonly ModelVerb[] = VERB_GROUPS.flatMap((group) => group.verbs);

/** A row of the forms table: the conjugation key it shows, its name and its grammar pattern. */
export interface VerbFormRow {
  /** `ConjugatedForm.key` in utils/conjugation.ts. */
  key: string;
  name: string;
  patternId: string | null;
}

/** The forms, roughly in Minna no Nihongo order (ます 4, て 14, ない 17, dictionary 18, た 19 … causative 48). */
export const VERB_FORM_ROWS: readonly VerbFormRow[] = [
  { key: 'dictionary', name: 'Dictionary', patternId: null },
  { key: 'masu', name: 'ます', patternId: 'masu' },
  { key: 'te', name: 'て', patternId: 'te-form' },
  { key: 'nai', name: 'ない', patternId: 'nai-ta' },
  { key: 'ta', name: 'た', patternId: 'nai-ta' },
  { key: 'tara', name: 'たら', patternId: 'tara' },
  { key: 'potential', name: 'Potential', patternId: 'potential' },
  { key: 'volitional', name: 'Volitional', patternId: 'volitional' },
  { key: 'imperative', name: 'Command', patternId: 'command' },
  { key: 'ba', name: 'ば', patternId: 'ba' },
  { key: 'passive', name: 'Passive', patternId: 'passive' },
  { key: 'causative', name: 'Causative', patternId: 'causative' },
];

/** Patterns shown here that another reference page covers (て, たら, ば: Connectors, utils/connectors.ts). */
export const VERB_FORMS_ON_ANOTHER_PAGE: readonly string[] = ['te-form', 'tara', 'ba'];

/** The patterns the page points to (each pattern's sheet links back to the page). */
export const VERB_FORM_PATTERN_IDS: readonly string[] = [
  ...new Set(VERB_FORM_ROWS.flatMap((row) => (row.patternId && !VERB_FORMS_ON_ANOTHER_PAGE.includes(row.patternId) ? [row.patternId] : []))),
];

/** Conjugation codes of a verb the table can show (not a noun + する, which the Words tab counts as a noun). */
export const isTableVerb = (code: string | null): code is string => code !== null && /^v/.test(code) && code !== 'vs';

/**
 * A verb's form for each row (`VERB_FORM_ROWS` order); null when the verb's spelling doesn't conjugate (so the table
 * never shows a wrong form).
 */
export function verbFormCells(verb: TableVerb): ConjugatedForm[] | null {
  const forms = new Map(conjugate(verb.written, verb.reading, verb.code).map((form) => [form.key, form]));
  const cells = VERB_FORM_ROWS.map((row) => forms.get(row.key));
  return cells.every((cell): cell is ConjugatedForm => cell !== undefined) ? cells : null;
}
