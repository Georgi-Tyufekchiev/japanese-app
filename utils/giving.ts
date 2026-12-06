/**
 * Giving & receiving: a reference page in the Lessons tab (reminders, not lessons, like Making questions). Hand-written,
 * in ruby bracket syntax (utils/ruby.ts). The patterns it points to are in utils/grammarPatterns.ts (`giving`,
 * `giving-polite`, `te-giving`); real sentences come from the corpus and the learner's saved lines, found by the
 * item's pattern among the sentences that contain one of its `search` spellings.
 */

/** One verb of the direction diagram: which way the thing goes between my side and the others. */
export interface GivingDirection {
  verb: string;
  meaning: string;
  /** My side's end of the arrow, with its particle in the sentence. */
  mine: string;
  /** The other end. */
  other: string;
  /** The thing comes to my side (くれる, もらう); otherwise it goes away from it (あげる). */
  toMe: boolean;
}

export const DIRECTION_SIDES = { mine: 'Me, my side', other: 'Others' } as const;

export const DIRECTIONS: readonly GivingDirection[] = [
  { verb: 'あげる', meaning: 'give', mine: '私[わたし]は', other: '友達[ともだち]に', toMe: false },
  { verb: 'くれる', meaning: 'give me', mine: '私[わたし]に', other: '友達[ともだち]が', toMe: true },
  { verb: 'もらう', meaning: 'receive', mine: '私[わたし]は', other: '友達[ともだち]に・から', toMe: true },
];

/** The line under the diagram. */
export const DIRECTION_NOTE = 'My side: me, my family, my group. Between two others, あげる.';

/** A giving verb on the page: its note, a hand-written example and the grammar pattern it belongs to. */
export interface GivingVerb {
  head: string;
  /** The reading of a head written with kanji (差し上げる). */
  reading?: string;
  meaning: string;
  note: string;
  example: { ja: string; en: string };
  patternId: 'giving' | 'giving-polite' | 'te-giving';
  /**
   * Spellings a real sentence must contain to be shown under this verb (the pattern finds all three verbs of its
   * group, so the sentences are narrowed to this one). None: the pattern doesn't detect the verb (やる), no sentences.
   */
  search?: string[];
}

export const GIVING_VERBS: readonly GivingVerb[] = [
  {
    head: 'あげる',
    meaning: 'give (from my side)',
    note: 'The giver takes は or が, the receiver に.',
    example: { ja: '友達[ともだち]に誕生日[たんじょうび]のプレゼントをあげました。', en: 'I gave my friend a birthday present.' },
    patternId: 'giving',
    search: ['あげ', '上げ'],
  },
  {
    head: 'くれる',
    meaning: 'give (to me, my side)',
    note: 'The giver takes が. 私[わたし]に is usually left out.',
    example: { ja: '姉[あね]がこのかばんをくれました。', en: 'My sister gave me this bag.' },
    patternId: 'giving',
    search: ['くれ', '呉れ'],
  },
  {
    head: 'もらう',
    meaning: 'receive',
    note: 'The giver takes に or から. From a school or a company, only から.',
    example: { ja: '父[ちち]に時計[とけい]をもらいました。', en: 'I got a watch from my father.' },
    patternId: 'giving',
    search: ['もら', '貰'],
  },
];

export const POLITE_VERBS: readonly GivingVerb[] = [
  {
    head: '差し上げる',
    reading: 'さしあげる',
    meaning: 'あげる, humbly',
    note: 'I give to a superior.',
    example: { ja: '先生[せんせい]に花[はな]を差[さ]し上[あ]げました。', en: 'I gave my teacher flowers.' },
    patternId: 'giving-polite',
    search: ['差し上げ', 'さしあげ'],
  },
  {
    head: 'くださる',
    meaning: 'くれる, respectfully',
    note: 'A superior gives to me. The ます-form is くださいます.',
    example: { ja: '先生[せんせい]が本[ほん]をくださいました。', en: 'My teacher gave me a book.' },
    patternId: 'giving-polite',
    search: ['くださっ', 'くださいま', 'くださる', '下さっ', '下さいま', '下さる'],
  },
  {
    head: 'いただく',
    meaning: 'もらう, humbly',
    note: 'I receive from a superior, with に or から.',
    example: { ja: '社長[しゃちょう]からお菓子[かし]をいただきました。', en: 'I received some sweets from the company president.' },
    patternId: 'giving-polite',
    search: ['いただ', '頂', '戴'],
  },
  {
    head: 'やる',
    meaning: 'give (downward)',
    note: 'To an animal, a plant or someone younger.',
    example: { ja: '毎朝[まいあさ]花[はな]に水[みず]をやります。', en: 'I water the flowers every morning.' },
    patternId: 'giving-polite',
  },
];

export const FAVOUR_VERBS: readonly GivingVerb[] = [
  {
    head: 'てあげる',
    meaning: 'do something for someone',
    note: 'Not to a superior’s face: it can sound pushy. Offer with 〜ましょうか.',
    example: { ja: '弟[おとうと]に本[ほん]を読[よ]んであげました。', en: 'I read a book to my little brother.' },
    patternId: 'te-giving',
    search: ['てあげ', 'であげ'],
  },
  {
    head: 'てくれる',
    meaning: 'someone does something for me',
    note: 'Says it was a kindness to me. 〜てくれませんか asks for one.',
    example: { ja: '友達[ともだち]が駅[えき]まで送[おく]ってくれました。', en: 'A friend took me to the station.' },
    patternId: 'te-giving',
    search: ['てくれ', 'でくれ'],
  },
  {
    head: 'てもらう',
    meaning: 'have someone do something for me',
    note: 'The doer takes に. 〜てもらえませんか asks politely.',
    example: { ja: '田中[たなか]さんに写真[しゃしん]を撮[と]ってもらいました。', en: 'I had Mr Tanaka take a photo for me.' },
    patternId: 'te-giving',
    search: ['てもら', 'でもら'],
  },
];

/** One event said from one side: who gives to whom, the sentence, and why the verb fits. */
export interface GiverView {
  /** Giver → receiver, in ruby bracket syntax. */
  flow: string;
  ja: string;
  en: string;
  how: string;
}

export const GIVER_VIEWS: readonly GiverView[] = [
  {
    flow: '田中[たなか]さん → 私[わたし]',
    ja: '田中[たなか]さんが私[わたし]に本[ほん]をくれました。',
    en: 'Mr Tanaka gave me a book.',
    how: 'Said from the giver: to me, so くれる.',
  },
  {
    flow: '田中[たなか]さん → 私[わたし]',
    ja: '私[わたし]は田中[たなか]さんに本[ほん]をもらいました。',
    en: 'I got a book from Mr Tanaka.',
    how: 'The same book, said from me: もらう. から works too.',
  },
  {
    flow: '私[わたし] → 田中[たなか]さん',
    ja: '私[わたし]は田中[たなか]さんに本[ほん]をあげました。',
    en: 'I gave Mr Tanaka a book.',
    how: 'Now I am the giver: あげる. Never あげる for what comes to me.',
  },
];

/** The patterns the page points to (each pattern's sheet links back to the page). */
export const GIVING_PATTERN_IDS: readonly string[] = [...new Set([...GIVING_VERBS, ...POLITE_VERBS, ...FAVOUR_VERBS].map((verb) => verb.patternId))];
