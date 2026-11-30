import type { TextProbe } from '@/utils/referenceProbe';

/**
 * Making questions: a reference page in the Lessons tab (reminders, not lessons, like こそあど). Hand-written, in ruby
 * bracket syntax (utils/ruby.ts). The patterns it points to are in utils/grammarPatterns.ts; real sentences come from
 * the corpus and the learner's saved lines (services/db/grammar.ts), found with each item's `probe`.
 */

export interface QuestionWord {
  /** The usual spelling, with the reading when it is written in kanji: 何 / なに. */
  text: string;
  reading: string;
  meaning: string;
  note: string;
  example: { ja: string; en: string };
  probe: TextProbe;
}

export const QUESTION_WORDS: readonly QuestionWord[] = [
  {
    text: '何',
    reading: 'なに',
    meaning: 'what',
    note: 'Read なん before a sound from the た, だ or な rows (何[なん]ですか, 何[なん]の) and before a counter (何時[なんじ]); なに otherwise (何[なに]を食[た]べる).',
    example: { ja: 'これは何[なん]ですか。', en: 'What is this?' },
    probe: { search: ['何'], forms: ['何'] },
  },
  {
    text: '誰',
    reading: 'だれ',
    meaning: 'who',
    note: 'Polite: どなた. As the subject it takes が, not は: 誰[だれ]が来[き]ましたか.',
    example: { ja: 'あの人[ひと]は誰[だれ]ですか。', en: 'Who is that person?' },
    probe: { search: ['誰', 'だれ'], forms: ['誰', 'だれ'] },
  },
  {
    text: 'どこ',
    reading: 'どこ',
    meaning: 'where',
    note: 'Polite: どちら. Where something is, どこにありますか (people and animals: どこにいますか); where it is done, どこで食[た]べますか.',
    example: { ja: 'トイレはどこですか。', en: 'Where is the toilet?' },
    probe: { search: ['どこ'], forms: ['どこ'] },
  },
  {
    text: 'いつ',
    reading: 'いつ',
    meaning: 'when',
    note: 'No に after it: いつ行[い]きますか (not いつに). For a date or a time, 何日[なんにち] and 何時[なんじ].',
    example: { ja: 'いつ日本[にほん]へ行[い]きますか。', en: 'When are you going to Japan?' },
    probe: { search: ['いつ'], forms: ['いつ'] },
  },
  {
    text: 'どうして',
    reading: 'どうして',
    meaning: 'why (also なぜ)',
    note: 'The answer gives a reason with から.',
    example: { ja: 'どうして来[こ]なかったんですか。', en: 'Why didn’t you come?' },
    probe: { search: ['どうして', 'なぜ', '何故'], forms: ['どうして', 'なぜ', '何故'] },
  },
  {
    text: 'どう',
    reading: 'どう',
    meaning: 'how, how about',
    note: 'How something is: 天気[てんき]はどうですか. How to do it: どうやって行[い]きますか.',
    example: { ja: '日本[にほん]の生活[せいかつ]はどうですか。', en: 'How is life in Japan?' },
    probe: { search: ['どう'], forms: ['どう'] },
  },
  {
    text: 'いくら',
    reading: 'いくら',
    meaning: 'how much',
    note: 'For a price or an amount. A count of things is いくつ, of people 何人[なんにん].',
    example: { ja: 'これはいくらですか。', en: 'How much is this?' },
    probe: { search: ['いくら'], forms: ['いくら'] },
  },
  {
    text: 'どれ',
    reading: 'どれ',
    meaning: 'which (of three or more)',
    note: 'Of two, どちら / どっち. Before a noun it is どの: どの本[ほん]ですか. See こそあど.',
    example: { ja: 'あなたの傘[かさ]はどれですか。', en: 'Which one is your umbrella?' },
    probe: { search: ['どれ'], forms: ['どれ'] },
  },
  {
    text: 'どんな',
    reading: 'どんな',
    meaning: 'what kind of',
    note: 'Always before a noun: どんな食[た]べ物[もの]が好[す]きですか. The answer describes the kind.',
    example: { ja: 'どんな音楽[おんがく]が好[す]きですか。', en: 'What kind of music do you like?' },
    probe: { search: ['どんな'], forms: ['どんな'] },
  },
];

/** A way of asking, with the grammar pattern that teaches it. */
export interface WayToAsk {
  head: string;
  meaning: string;
  note: string;
  example: { ja: string; en: string };
  patternId: string;
}

export const WAYS_TO_ASK: readonly WayToAsk[] = [
  {
    head: 'か',
    meaning: 'the polite question',
    note: 'Add か to a polite sentence: です → ですか, ます → ますか. Friends drop it and let the voice rise: 行[い]く？',
    example: { ja: '学生[がくせい]ですか。', en: 'Are you a student?' },
    patternId: 'ka-question',
  },
  {
    head: 'の？',
    meaning: 'casual, asks for an explanation',
    note: 'Plain form + の, voice rising. The polite form is 〜んですか.',
    example: { ja: 'もう食[た]べたの？', en: 'Have you already eaten?' },
    patternId: 'no-question',
  },
  {
    head: 'でしょうか',
    meaning: 'a politer question',
    note: 'Asking permission: 〜てもいいですか → 〜てもいいでしょうか is more polite (座[すわ]ってもいいでしょうか).',
    example: { ja: '駅[えき]はどこでしょうか。', en: 'Where is the station, I wonder?' },
    patternId: 'deshou',
  },
  {
    head: 'ませんか',
    meaning: 'an invitation',
    note: 'Rising voice. 行[い]きませんか is “would you like to go?”. Accept with 行[い]きましょう.',
    example: { ja: '一緒[いっしょ]に行[い]きませんか。', en: 'Would you like to come with me?' },
    patternId: 'masenka',
  },
  {
    head: 'かどうか',
    meaning: 'a question inside a sentence',
    note: 'Plain form + かどうか: whether or not. With a question word just か: いつ来[く]るか分[わ]からない.',
    example: { ja: '彼[かれ]が来[く]るかどうか分[わ]かりません。', en: 'I don’t know whether he will come.' },
    patternId: 'ka-douka',
  },
  {
    head: '何か',
    meaning: 'a question word + か is “some-”',
    note: '何[なに]か, 誰[だれ]か, どこか: something, someone, somewhere. Not a question until ですか follows.',
    example: { ja: '誰[だれ]か来[き]ましたか。', en: 'Did someone come?' },
    patternId: 'qword-ka',
  },
  {
    head: '何も',
    meaning: 'a question word + も is “no-”',
    note: '何[なに]も, 誰[だれ]も, どこも with a negative: nothing, no one, nowhere.',
    example: { ja: '誰[だれ]も来[き]ませんでした。', en: 'Nobody came.' },
    patternId: 'qword-mo',
  },
];

/** A statement and the question made from it. */
export interface StatementToQuestion {
  statement: string;
  question: string;
  how: string;
  patternId: string;
}

export const STATEMENT_TO_QUESTION: readonly StatementToQuestion[] = [
  { statement: '学生[がくせい]です。', question: '学生[がくせい]ですか。', how: 'Add か.', patternId: 'ka-question' },
  {
    statement: 'パンを食[た]べました。',
    question: '何[なに]を食[た]べましたか。',
    how: 'Put a question word where the answer was; the particle stays. Then か.',
    patternId: 'ka-question',
  },
  { statement: '食[た]べたいです。', question: '何[なに]か食[た]べたいですか。', how: 'Add 何[なに]か to ask “anything?”.', patternId: 'qword-ka' },
  { statement: '行[い]きます。', question: '行[い]きませんか。', how: 'ます → ません + か: an invitation.', patternId: 'masenka' },
  { statement: '行[い]く。', question: '行[い]くの？', how: 'Plain form + の, with a rising voice. Casual; the polite form is 〜んですか.', patternId: 'no-question' },
  { statement: '雨[あめ]が降[ふ]るでしょう。', question: '雨[あめ]が降[ふ]るでしょうか。', how: 'でしょう → でしょうか: asks whether it will.', patternId: 'deshou' },
  {
    statement: '彼[かれ]は来[く]る。',
    question: '彼[かれ]が来[く]るかどうか知[し]りたいです。',
    how: 'Inside another sentence: plain form + かどうか.',
    patternId: 'ka-douka',
  },
];

/** Every pattern the page points to (the pattern's sheet links back to the page). */
export const QUESTION_PATTERN_IDS: readonly string[] = [...new Set([...WAYS_TO_ASK, ...STATEMENT_TO_QUESTION].map((item) => item.patternId))];
