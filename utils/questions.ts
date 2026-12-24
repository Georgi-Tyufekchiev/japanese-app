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
  /** The grammar pattern of the word, when it has one (どうして): the item links to it. */
  patternId?: string;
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
    patternId: 'doushite',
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
    text: 'いくつ',
    reading: 'いくつ',
    meaning: 'how many; how old',
    note: 'Counts things with ひとつ, ふたつ, みっつ…. For age, politely おいくつですか.',
    example: { ja: 'りんごをいくつ買[か]いましたか。', en: 'How many apples did you buy?' },
    probe: { search: ['いくつ'], forms: ['いくつ'] },
  },
  {
    text: '何人・何時',
    reading: 'なんにん・なんじ',
    meaning: 'how many people, what time… (with a counter)',
    note: 'Put a counter after なん: 何人[なんにん], 何時[なんじ], 何曜日[なんようび], 何歳[なんさい]. All the counters are on Counters & numbers.',
    example: { ja: '今[いま]何時[なんじ]ですか。', en: 'What time is it now?' },
    probe: {
      search: ['何人', '何時', '何曜日', '何歳', '何日', '何月', '何年', '何回', '何本', '何枚', '何階', '何分'],
      forms: ['何人', '何時', '何曜日', '何歳', '何日', '何月', '何年', '何回', '何本', '何枚', '何階', '何分'],
    },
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
    text: 'どちら',
    reading: 'どちら',
    meaning: 'which (of two); where (polite)',
    note: 'Casual: どっち. The answer to a choice of two takes のほうが: コーヒーのほうが好[す]きです.',
    example: { ja: 'コーヒーと紅茶[こうちゃ]と、どちらが好[す]きですか。', en: 'Which do you like better, coffee or tea?' },
    probe: { search: ['どちら', 'どっち'], forms: ['どちら', 'どっち'] },
  },
  {
    text: 'どの',
    reading: 'どの',
    meaning: 'which (+ a noun)',
    note: 'Always before a noun: どの人[ひと], どの本[ほん]. On its own it is どれ.',
    example: { ja: '田[た]中[なか]さんはどの人[ひと]ですか。', en: 'Which one is Mr Tanaka?' },
    probe: { search: ['どの'], forms: ['どの'] },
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

/** A way of asking, with the grammar pattern that teaches it (in Minna no Nihongo's lesson order). */
export interface WayToAsk {
  head: string;
  /** The reading of a head written with kanji (〜語で何ですか). */
  reading?: string;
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
    head: '〜か、〜か',
    meaning: 'a choice: A or B?',
    note: 'Ask both with か. The answer is the choice itself, not はい or いいえ.',
    example: { ja: 'バスで行[い]きますか、電車[でんしゃ]で行[い]きますか。', en: 'Are you going by bus or by train?' },
    patternId: 'ka-alternative',
  },
  {
    head: 'ませんか',
    meaning: 'an invitation',
    note: 'Rising voice. 行[い]きませんか is “would you like to go?”. Accept with 行[い]きましょう.',
    example: { ja: '一緒[いっしょ]に行[い]きませんか。', en: 'Would you like to come with me?' },
    patternId: 'masenka',
  },
  {
    head: '〜語で何ですか',
    reading: 'ごでなんですか',
    meaning: 'how do you say it?',
    note: 'で marks the language: 英語[えいご]で, 日本語[にほんご]で. The answer is the word: 「Thank you」です.',
    example: { ja: '「ありがとう」は英語[えいご]で何[なん]ですか。', en: 'What is “ありがとう” in English?' },
    patternId: 'go-de-nan',
  },
  {
    head: 'ましょうか',
    meaning: 'an offer: shall I …?',
    note: 'ます-stem + ましょうか. Accept with お願[ねが]いします. An invitation is ませんか.',
    example: { ja: '窓[まど]を開[あ]けましょうか。', en: 'Shall I open the window?' },
    patternId: 'mashouka',
  },
  {
    head: 'てもいいですか',
    meaning: 'asking permission',
    note: 'て-form + もいいですか. Yes: ええ、いいですよ. No, gently: すみません、ちょっと….',
    example: { ja: '写真[しゃしん]を撮[と]ってもいいですか。', en: 'May I take a photo?' },
    patternId: 'te-mo-ii',
  },
  {
    head: 'どうやって',
    meaning: 'how: the way to do it',
    note: 'Asks the means or the steps. Answer with で (バスで行[い]きます) or with て-forms for steps in order.',
    example: { ja: 'どうやって大学[だいがく]へ行[い]きますか。', en: 'How do you get to the university?' },
    patternId: 'dou-yatte',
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
    head: 'んですか',
    meaning: 'asking for an explanation',
    note: 'Plain form + んですか, about something you have seen or heard (noun / な-adjective + なんですか): どうしたんですか.',
    example: { ja: 'どこへ行[い]くんですか。', en: 'Where are you off to?' },
    patternId: 'n-desu',
  },
  {
    head: 'ていただけませんか',
    meaning: 'a very polite request',
    note: 'て-form + いただけませんか: could you please …? Politer than てください.',
    example: { ja: 'もう一度[いちど]言[い]っていただけませんか。', en: 'Could you say that once more, please?' },
    patternId: 'te-itadakemasenka',
  },
  {
    head: 'かどうか',
    meaning: 'a question inside a sentence',
    note: 'Plain form + かどうか: whether or not. With a question word just か: いつ来[く]るか分[わ]からない.',
    example: { ja: '彼[かれ]が来[く]るかどうか分[わ]かりません。', en: 'I don’t know whether he will come.' },
    patternId: 'ka-douka',
  },
];

/** A column of the question word + か / も / でも table. */
export interface QuestionWordParticle {
  key: 'ka' | 'mo' | 'demo';
  head: string;
  meaning: string;
  /** The grammar pattern of the column, when it has one. */
  patternId?: string;
}

export const QWORD_PARTICLES: readonly QuestionWordParticle[] = [
  { key: 'ka', head: '〜か', meaning: 'some-', patternId: 'qword-ka' },
  { key: 'mo', head: '〜も', meaning: 'no- (+ negative)', patternId: 'qword-mo' },
  { key: 'demo', head: '〜でも', meaning: 'any-' },
];

/** One question word with か, も and でも: a form in ruby bracket syntax and its English. */
export interface QuestionWordForms {
  word: string;
  forms: Record<QuestionWordParticle['key'], { ja: string; en: string }>;
}

export const QWORD_TABLE: readonly QuestionWordForms[] = [
  {
    word: '何',
    forms: { ka: { ja: '何[なに]か', en: 'something' }, mo: { ja: '何[なに]も', en: 'nothing' }, demo: { ja: '何[なん]でも', en: 'anything' } },
  },
  {
    word: '誰',
    forms: { ka: { ja: '誰[だれ]か', en: 'someone' }, mo: { ja: '誰[だれ]も', en: 'no one' }, demo: { ja: '誰[だれ]でも', en: 'anyone' } },
  },
  {
    word: 'どこ',
    forms: { ka: { ja: 'どこか', en: 'somewhere' }, mo: { ja: 'どこも', en: 'nowhere' }, demo: { ja: 'どこでも', en: 'anywhere' } },
  },
  {
    word: 'いつ',
    forms: { ka: { ja: 'いつか', en: 'some day' }, mo: { ja: 'いつも', en: 'always' }, demo: { ja: 'いつでも', en: 'any time' } },
  },
];

/** The line under the table. */
export const QWORD_TABLE_NOTE = 'With も the verb is negative, but いつも is “always”. 何[なに]か and 何[なに]も, but 何[なん]でも.';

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

/** Answering a yes-or-no or a question-word question. */
export interface Answering {
  question: string;
  /** One or two answers (yes, then no). */
  answers: readonly string[];
  how: string;
}

export const ANSWERING: readonly Answering[] = [
  {
    question: '学生[がくせい]ですか。',
    answers: ['はい、学生[がくせい]です。', 'いいえ、学生[がくせい]じゃありません。'],
    how: 'はい is yes, いいえ is no. ええ is a less formal yes.',
  },
  {
    question: 'それは辞書[じしょ]ですか。',
    answers: ['はい、そうです。', 'いいえ、そうじゃありません。'],
    how: 'For a noun, そうです stands for the answer. For a verb, say the verb: 行[い]きますか → はい、行[い]きます.',
  },
  {
    question: '何[なに]を食[た]べましたか。',
    answers: ['パンを食[た]べました。'],
    how: 'A question word gets no はい or いいえ: answer with the thing.',
  },
  {
    question: '行[い]かないんですか。',
    answers: ['はい、行[い]きません。', 'いいえ、行[い]きます。'],
    how: 'To a negative question, はい agrees with it: “right, I’m not going”. いいえ: “no, I am going”.',
  },
];

/** Every pattern the page points to (the pattern's sheet links back to the page). */
export const QUESTION_PATTERN_IDS: readonly string[] = [
  ...new Set(
    [...QUESTION_WORDS, ...WAYS_TO_ASK, ...QWORD_PARTICLES, ...STATEMENT_TO_QUESTION].flatMap((item) => (item.patternId ? [item.patternId] : [])),
  ),
];
