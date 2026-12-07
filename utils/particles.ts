import type { Comparison } from '@/utils/connectors';

/**
 * Particles: a reference page in the Lessons tab (reminders, not lessons, like Connectors). The N5–N4 particles grouped
 * by job, each pointing to its grammar pattern (utils/grammarPatterns.ts), and "Which one?" tables for the near
 * neighbours (は・が, に・で, へ・に; the shape of Connectors' `Comparison`). Hand-written, in ruby bracket syntax
 * (utils/ruby.ts); real sentences come from the pattern (corpus and saved lines).
 */

/** A particle on the page: its note, a hand-written example and the grammar pattern it belongs to. */
export interface Particle {
  head: string;
  /** How it is said when it is not as written (は, へ): shown beside the head and spoken. */
  reading?: string;
  meaning: string;
  note: string;
  example: { ja: string; en: string };
  patternId: string;
}

/** Particles that do the same job, and the "Which one?" tables shown at the end of the group. */
export interface ParticleGroup {
  title: string;
  particles: readonly Particle[];
  compare?: readonly Comparison[];
}

export const PARTICLE_GROUPS: readonly ParticleGroup[] = [
  {
    title: 'Who and what',
    particles: [
      {
        head: 'は',
        reading: 'わ',
        meaning: 'as for (the topic)',
        note: 'What the sentence is about; the rest says something about it. Read わ.',
        example: { ja: '兄[あに]は医者[いしゃ]です。', en: 'My older brother is a doctor.' },
        patternId: 'wa-topic',
      },
      {
        head: 'が',
        meaning: 'who or what (the subject)',
        note: 'New information, and after a question word: 誰[だれ]が. Also with ある, いる, 好[す]き and 分[わ]かる.',
        example: { ja: '雨[あめ]が降[ふ]っています。', en: 'It’s raining.' },
        patternId: 'ga-subject',
      },
      {
        head: 'を',
        meaning: 'what the action is done to',
        note: 'The object of the verb. Also the place you go through: 公園[こうえん]を散歩[さんぽ]する. Read お.',
        example: { ja: '毎朝[まいあさ]コーヒーを飲[の]みます。', en: 'I drink coffee every morning.' },
        patternId: 'wo-object',
      },
      {
        head: 'も',
        meaning: 'too, also',
        note: 'Takes the place of は, が and を; after に and で it is added: 東京[とうきょう]にも. With a negative: none (何[なに]も).',
        example: { ja: '妹[いもうと]も猫[ねこ]が好[す]きです。', en: 'My younger sister likes cats too.' },
        patternId: 'mo-also',
      },
    ],
    compare: [
      {
        title: 'は・が',
        heads: ['は', 'が'],
        rows: [
          { label: 'Marks', cells: ['The topic: what we talk about', 'The subject: who or what'] },
          { label: 'Information', cells: ['Already known', 'New, or the answer'] },
          { label: 'After a question word', cells: ['No', 'Yes: 誰[だれ]が, 何[なに]が'] },
        ],
        examples: [
          { ja: '田[た]中[なか]さんは先生[せんせい]です。', en: 'Mr Tanaka is a teacher.' },
          { ja: '誰[だれ]が来[き]ましたか。', en: 'Who came?' },
        ],
      },
    ],
  },
  {
    title: 'Where and when',
    particles: [
      {
        head: 'に',
        meaning: 'at (a time), to, in',
        note: 'A point in time (|7時[しちじ]に), where you go, where something is (いる, ある). Not with 今日[きょう] or 毎日[まいにち].',
        example: { ja: '|10時[じゅうじ]に寝[ね]ます。', en: 'I go to bed at ten.' },
        patternId: 'ni-target',
      },
      {
        head: 'で',
        meaning: 'at (where it happens), by, with',
        note: 'Where an action happens, and the means: バスで, 日本語[にほんご]で, 箸[はし]で.',
        example: { ja: '駅[えき]の前[まえ]で友達[ともだち]を待[ま]ちました。', en: 'I waited for a friend in front of the station.' },
        patternId: 'de-place',
      },
      {
        head: 'へ',
        reading: 'え',
        meaning: 'towards',
        note: 'The direction you go. After 行[い]く, 来[く]る and 帰[かえ]る, に works too. Read え.',
        example: { ja: '来週[らいしゅう]、国[くに]へ帰[かえ]ります。', en: 'I’m going back to my country next week.' },
        patternId: 'he-direction',
      },
      {
        head: 'から・まで',
        meaning: 'from, until',
        note: 'Start and end, in time or place. After a clause, から means “because”.',
        example: { ja: '銀行[ぎんこう]は|9時[くじ]から|3時[さんじ]までです。', en: 'The bank is open from nine to three.' },
        patternId: 'kara-made',
      },
      {
        head: 'までに',
        meaning: 'by (a deadline)',
        note: 'The latest time for a one-time action. まで is “until”: it goes on up to then.',
        example: { ja: '金曜日[きんようび]までにレポートを出[だ]してください。', en: 'Please hand in the report by Friday.' },
        patternId: 'made-ni',
      },
    ],
    compare: [
      {
        title: 'に・で',
        heads: ['に', 'で'],
        rows: [
          { label: 'Place', cells: ['Where something is: いる, ある, 住[す]む', 'Where something happens: 食[た]べる, 働[はたら]く'] },
          { label: 'Also', cells: ['A time: |7時[しちじ]に; the receiver: 友達[ともだち]に', 'The means: バスで, 日本語[にほんご]で'] },
        ],
        examples: [
          { ja: '公園[こうえん]に犬[いぬ]がいます。', en: 'There’s a dog in the park.' },
          { ja: '公園[こうえん]でサッカーをします。', en: 'I play football in the park.' },
        ],
      },
      {
        title: 'へ・に',
        heads: ['へ', 'に'],
        rows: [
          { label: 'With 行[い]く, 来[く]る, 帰[かえ]る', cells: ['The direction: towards', 'The goal: to'] },
          { label: 'Other jobs', cells: ['None', 'A time, where something is, the receiver'] },
          { label: 'Before の', cells: ['Yes: 母[はは]への手紙[てがみ]', 'No'] },
        ],
        examples: [
          { ja: '日本[にほん]へ行[い]きたいです。', en: 'I want to go to Japan.' },
          { ja: '駅[えき]に着[つ]きました。', en: 'I arrived at the station.' },
        ],
      },
    ],
  },
  {
    title: 'Joining nouns',
    particles: [
      {
        head: 'と',
        meaning: 'and, with',
        note: 'Joins nouns and names them all. With a person: together with. Alone is 一人[ひとり]で.',
        example: { ja: 'パンと卵[たまご]を買[か]いました。', en: 'I bought bread and eggs.' },
        patternId: 'to-and',
      },
      {
        head: 'や・など',
        meaning: 'and so on',
        note: 'A few examples from a longer list; など can close it.',
        example: { ja: '休[やす]みの日[ひ]は掃除[そうじ]や洗濯[せんたく]などをします。', en: 'On my days off I clean, do the washing and so on.' },
        patternId: 'ya-nado',
      },
      {
        head: 'の',
        meaning: 'of, ’s',
        note: 'The first noun describes the second: 私[わたし]の本[ほん], 日本[にほん]の車[くるま]. Never after an adjective.',
        example: { ja: 'これは父[ちち]のカメラです。', en: 'This is my father’s camera.' },
        patternId: 'no-possessive',
      },
    ],
  },
  {
    title: 'Only, more than',
    particles: [
      {
        head: 'だけ',
        meaning: 'only, just',
        note: 'Neutral: any verb can follow.',
        example: { ja: 'ひらがなだけ読[よ]めます。', en: 'I can only read hiragana.' },
        patternId: 'dake',
      },
      {
        head: 'しか〜ない',
        meaning: 'only (and no more)',
        note: 'Always with a negative verb; it stresses how little.',
        example: { ja: '財布[さいふ]に|1000円[せんえん]しかありません。', en: 'I only have 1,000 yen in my wallet.' },
        patternId: 'shika-nai',
      },
      {
        head: 'ばかり',
        meaning: 'nothing but; just did',
        note: 'After a noun: only that, and too much of it. After the た-form: it has only just happened.',
        example: { ja: '弟[おとうと]はゲームばかりしています。', en: 'My little brother does nothing but play games.' },
        patternId: 'bakari',
      },
      {
        head: 'より',
        meaning: 'than',
        note: 'A は B より …: A is more … than B. To ask: A と B とどちらが…？',
        example: { ja: '今日[きょう]は昨日[きのう]より暖[あたた]かいです。', en: 'Today is warmer than yesterday.' },
        patternId: 'yori-comparison',
      },
    ],
  },
];

/** Every particle, in page order. */
export const PARTICLES: readonly Particle[] = PARTICLE_GROUPS.flatMap((group) => group.particles);

/** The "Which one?" tables, in page order. */
export const PARTICLE_COMPARISONS: readonly Comparison[] = PARTICLE_GROUPS.flatMap((group) => group.compare ?? []);

/** Patterns shown here that another reference page covers (だけ: Counters & numbers, utils/numberUsage.ts). */
export const PARTICLES_ON_ANOTHER_PAGE: readonly string[] = ['dake'];

/** The patterns the page points to (each pattern's sheet links back to the page). */
export const PARTICLE_PATTERN_IDS: readonly string[] = PARTICLES.map((p) => p.patternId).filter((id) => !PARTICLES_ON_ANOTHER_PAGE.includes(id));
