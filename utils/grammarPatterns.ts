import type { Piece } from "@/utils/sentence";

/**
 * Grammar patterns for the Grammar section, in course order (≈ JLPT N5 -> N3). Each pattern says how to
 * spot it in a sentence breakdown (utils/sentence.ts), so the app can show real example sentences that
 * contain it and find it in the learner's own sentences.
 *
 * Detection, any of:
 *  - steps:    a word whose conjugation steps include one of these labels (utils/deinflect.ts)
 *  - grammar:  a grammar-table piece with one of these texts (utils/grammar.ts)
 *  - words:    a word whose spelling or reading is one of these
 *  - classes:  a word whose conjugation class (words.conjugation) is one of these
 *  - sequence: consecutive pieces; '@label' matches a word with that step, anything else matches a
 *              piece's dictionary reading or spelling, or its text
 * `search` lists text that must appear in a sentence for it to be worth breaking down.
 * Examples use ruby bracket syntax (utils/ruby.ts) so they show furigana.
 */

export type PatternLevel = 5 | 4 | 3;

export interface GrammarPattern {
  id: string;
  level: PatternLevel;
  group: string;
  title: string;
  meaning: string;
  formation: string;
  note: string;
  example: { ja: string; en: string };
  detect: {
    steps?: string[];
    grammar?: string[];
    words?: string[];
    classes?: string[];
    sequence?: string[];
  };
  search: string[];
}

const p = (pattern: GrammarPattern) => pattern;

export const GRAMMAR_PATTERNS: readonly GrammarPattern[] = [
  // ── N5 ───────────────────────────────────────────────────────────────────
  p({
    id: "wa-topic",
    level: 5,
    group: "Particles",
    title: "は — topic",
    meaning: "as for …",
    formation: "noun + は",
    note: "Sets what the sentence is about; the rest says something about it. Written は, read わ.",
    example: { ja: "私[わたし]は学生[がくせい]です。", en: "I am a student." },
    detect: { grammar: ["は"] },
    search: ["は"],
  }),
  p({
    id: "ga-subject",
    level: 5,
    group: "Particles",
    title: "が — subject",
    meaning: "marks who or what does or is",
    formation: "noun + が",
    note: "Use が for new information, after question words (誰が), and with ある / いる / 好き / 分かる.",
    example: { ja: "猫[ねこ]がいます。", en: "There is a cat." },
    detect: { grammar: ["が"] },
    search: ["が"],
  }),
  p({
    id: "wo-object",
    level: 5,
    group: "Particles",
    title: "を — object",
    meaning: "what the action is done to",
    formation: "noun + を + verb",
    note: "Marks the direct object. Read お.",
    example: { ja: "本[ほん]を読[よ]みます。", en: "I read a book." },
    detect: { grammar: ["を"] },
    search: ["を"],
  }),
  p({
    id: "ni-target",
    level: 5,
    group: "Particles",
    title: "に — time, destination, existence",
    meaning: "at (time) / to / in",
    formation: "noun + に",
    note: "A point in time (7時に), where you go (学校に行く), where something is (部屋にいる), who receives.",
    example: { ja: "七時[しちじ]に起[お]きます。", en: "I get up at seven." },
    detect: { grammar: ["に", "には"] },
    search: ["に"],
  }),
  p({
    id: "de-place",
    level: 5,
    group: "Particles",
    title: "で — place of action, means",
    meaning: "at / by / with",
    formation: "noun + で",
    note: "Where something happens (図書館で読む) or how (バスで行く, 日本語で話す). Compare に: where something is.",
    example: {
      ja: "図書館[としょかん]で勉強[べんきょう]します。",
      en: "I study at the library.",
    },
    detect: { grammar: ["で", "では"] },
    search: ["で"],
  }),
  p({
    id: "he-direction",
    level: 5,
    group: "Particles",
    title: "へ — direction",
    meaning: "towards",
    formation: "place + へ",
    note: "Like に for destinations, but stresses the direction. Written へ, read え.",
    example: {
      ja: "東京[とうきょう]へ行[い]きます。",
      en: "I am going to Tokyo.",
    },
    detect: { grammar: ["へ"] },
    search: ["へ"],
  }),
  p({
    id: "to-and",
    level: 5,
    group: "Particles",
    title: "と — and, with",
    meaning: "A and B / together with",
    formation: "noun + と + noun; person + と",
    note: "Lists things completely (や gives examples). With a person: together with (友達と行く).",
    example: {
      ja: "友達[ともだち]と映画[えいが]を見[み]ました。",
      en: "I watched a movie with a friend.",
    },
    detect: { grammar: ["と"] },
    search: ["と"],
  }),
  p({
    id: "mo-also",
    level: 5,
    group: "Particles",
    title: "も — also",
    meaning: "too, also",
    formation: "noun + も (replaces は, が, を)",
    note: "With a negative: not even / neither (何も食べない: eat nothing).",
    example: { ja: "私[わたし]も行[い]きます。", en: "I am going too." },
    detect: { grammar: ["も", "にも"] },
    search: ["も"],
  }),
  p({
    id: "no-possessive",
    level: 5,
    group: "Particles",
    title: "の — of, ’s",
    meaning: "links two nouns",
    formation: "noun + の + noun",
    note: "The first noun describes the second: 私の本 (my book), 日本の車 (a Japanese car).",
    example: { ja: "これは私[わたし]の本[ほん]です。", en: "This is my book." },
    detect: { grammar: ["の"] },
    search: ["の"],
  }),
  p({
    id: "kara-made",
    level: 5,
    group: "Particles",
    title: "から / まで — from / until",
    meaning: "from … to …",
    formation: "noun + から, noun + まで",
    note: 'Start and end in time or place (九時から五時まで). After a clause, から means "because".',
    example: {
      ja: "駅[えき]から学校[がっこう]まで歩[ある]きます。",
      en: "I walk from the station to school.",
    },
    detect: { grammar: ["から", "まで"] },
    search: ["から", "まで"],
  }),
  p({
    id: "ka-question",
    level: 5,
    group: "Particles",
    title: "か — question",
    meaning: "turns a sentence into a question",
    formation: "sentence + か",
    note: "Polite questions end in ですか / ますか. In speech the か is often dropped and the voice rises.",
    example: { ja: "これは何[なん]ですか。", en: "What is this?" },
    detect: { grammar: ["か", "ですか"] },
    search: ["か"],
  }),
  p({
    id: "ne-yo",
    level: 5,
    group: "Particles",
    title: "ね / よ — sentence endings",
    meaning: "isn’t it? / I tell you",
    formation: "sentence + ね / よ",
    note: "ね seeks agreement about something both know; よ gives the listener new information.",
    example: { ja: "いい天気[てんき]ですね。", en: "Nice weather, isn’t it?" },
    detect: { grammar: ["ね", "よ", "よね"] },
    search: ["ね", "よ"],
  }),
  p({
    id: "desu",
    level: 5,
    group: "Sentence basics",
    title: "です / だ — is",
    meaning: "A is B",
    formation: "noun / な-adjective + です (polite) or だ (plain)",
    note: "Negative: じゃない / じゃありません; past: でした / だった. い-adjectives take です only for politeness.",
    example: {
      ja: "田中[たなか]さんは先生[せんせい]です。",
      en: "Mr Tanaka is a teacher.",
    },
    detect: { grammar: ["です", "だ", "でした", "だった", "ですか"] },
    search: ["です", "だ"],
  }),
  p({
    id: "janai",
    level: 5,
    group: "Sentence basics",
    title: "じゃない / ではありません — is not",
    meaning: "A is not B",
    formation:
      "noun + じゃない (plain), じゃありません / ではありません (polite)",
    note: "ではない is the written form. Past: じゃなかった.",
    example: {
      ja: "私[わたし]は学生[がくせい]じゃありません。",
      en: "I am not a student.",
    },
    detect: {
      grammar: [
        "じゃない",
        "ではない",
        "じゃありません",
        "ではありません",
        "じゃなかった",
        "ではなかった",
      ],
    },
    search: ["じゃ", "ではな", "ではあ"],
  }),
  p({
    id: "masu",
    level: 5,
    group: "Verb forms",
    title: "〜ます — polite verbs",
    meaning: "polite present / future",
    formation: "ます-stem + ます / ません / ました / ませんでした",
    note: "The everyday polite style. 食べる → 食べます, 書く → 書きます.",
    example: {
      ja: "毎日[まいにち]日本語[にほんご]を勉強[べんきょう]します。",
      en: "I study Japanese every day.",
    },
    detect: {
      steps: [
        "Polite",
        "Polite negative",
        "Polite past",
        "Polite past negative",
      ],
    },
    search: ["ます", "ませ", "まし"],
  }),
  p({
    id: "masenka",
    level: 5,
    group: "Verb forms",
    title: "〜ませんか / 〜ましょう — invitations",
    meaning: "won’t you …? / let’s …",
    formation: "ます-stem + ませんか / ましょう",
    note: "〜ませんか invites politely; 〜ましょう suggests doing it together, or answers yes to an invitation.",
    example: {
      ja: "一緒[いっしょ]に行[い]きませんか。",
      en: "Won’t you come with me?",
    },
    detect: { steps: ["Let's (polite)"], sequence: ["@Polite negative", "か"] },
    search: ["ませんか", "ましょう"],
  }),
  p({
    id: "nai-ta",
    level: 5,
    group: "Verb forms",
    title: "ない / た — plain negative and past",
    meaning: "doesn’t / did",
    formation: "ない-form, た-form (like the て-form with た)",
    note: "The casual forms friends use, and the forms used inside longer sentences. 行かない, 行った, 行かなかった.",
    example: {
      ja: "昨日[きのう]は何[なに]も食[た]べなかった。",
      en: "I didn’t eat anything yesterday.",
    },
    detect: { steps: ["Negative", "Past"] },
    search: ["ない", "なかった", "た", "だ"],
  }),
  p({
    id: "te-form",
    level: 5,
    group: "て-form",
    title: "〜て — and then",
    meaning: "links actions in order",
    formation: "て-form + next clause",
    note: "The て-form joins verbs and adjectives: 起きて、食べて、出かけた (got up, ate, went out).",
    example: {
      ja: "朝[あさ]ご飯[はん]を食[た]べて、学校[がっこう]に行[い]きます。",
      en: "I eat breakfast and go to school.",
    },
    detect: { sequence: ["@て-form"] },
    search: ["て", "で"],
  }),
  p({
    id: "te-kudasai",
    level: 5,
    group: "て-form",
    title: "〜てください — please",
    meaning: "please do …",
    formation: "て-form + ください",
    note: "A polite request. Negative: 〜ないでください (please don’t).",
    example: {
      ja: "ちょっと待[ま]ってください。",
      en: "Please wait a moment.",
    },
    detect: { steps: ["てください: please …"] },
    search: ["てください", "でください"],
  }),
  p({
    id: "te-iru",
    level: 5,
    group: "て-form",
    title: "〜ている — ongoing or resulting state",
    meaning: "is …ing / has …",
    formation: "て-form + いる",
    note: "An action in progress (食べている: is eating) or a state that resulted (結婚している: is married). Casual: 〜てる.",
    example: { ja: "雨[あめ]が降[ふ]っています。", en: "It is raining." },
    detect: {
      steps: ["ている: is …ing / has …", "てる: is …ing (casual ている)"],
    },
    search: ["てい", "でい", "てる", "でる"],
  }),
  p({
    id: "tai",
    level: 5,
    group: "Wishes",
    title: "〜たい — want to",
    meaning: "I want to …",
    formation: "ます-stem + たい (conjugates like an い-adjective)",
    note: "For your own wishes. 行きたい, 行きたくない, 行きたかった.",
    example: {
      ja: "日本[にほん]に行[い]きたいです。",
      en: "I want to go to Japan.",
    },
    detect: { steps: ["Want to"] },
    search: ["たい", "たく", "たか"],
  }),
  p({
    id: "hoshii",
    level: 5,
    group: "Wishes",
    title: "〜がほしい — want something",
    meaning: "I want (a thing)",
    formation: "noun + が + ほしい",
    note: "For things. For actions use 〜たい.",
    example: {
      ja: "新[あたら]しいパソコンがほしいです。",
      en: "I want a new computer.",
    },
    detect: { words: ["欲しい", "ほしい"] },
    search: ["ほし", "欲し"],
  }),
  p({
    id: "adjectives",
    level: 5,
    group: "Sentence basics",
    title: "い- and な-adjectives",
    meaning: "describing things",
    formation:
      "い-adj: 高い, 高くない, 高かった; な-adj: 静かだ, 静かな部屋, 静かじゃない",
    note: "い-adjectives conjugate themselves; な-adjectives take な before a noun and だ / です at the end.",
    example: {
      ja: "静[しず]かな部屋[へや]で本[ほん]を読[よ]みました。",
      en: "I read a book in a quiet room.",
    },
    detect: { classes: ["adj-i", "adj-ix", "adj-na"] },
    search: ["な", "く"],
  }),
  p({
    id: "yori-comparison",
    level: 5,
    group: "Comparisons",
    title: "AはBより〜 — comparison",
    meaning: "A is more … than B",
    formation: "A は B より + adjective",
    note: "Questions: AとBとどちらが…? Answer: Aのほうが….",
    example: {
      ja: "東京[とうきょう]は大阪[おおさか]より大[おお]きいです。",
      en: "Tokyo is bigger than Osaka.",
    },
    detect: { grammar: ["より"] },
    search: ["より"],
  }),
  p({
    id: "ni-iku",
    level: 5,
    group: "Verb forms",
    title: "〜に行く — go to do",
    meaning: "go (come) in order to …",
    formation: "ます-stem + に + 行く / 来る",
    note: "映画を見に行く (go to see a movie). Also with nouns: 買い物に行く.",
    example: {
      ja: "映画[えいが]を見[み]に行[い]きませんか。",
      en: "Won’t you come to see a movie?",
    },
    detect: { sequence: ["@ます-stem", "に"] },
    search: ["に行", "に来", "にい", "にき"],
  }),

  // ── N4 ───────────────────────────────────────────────────────────────────
  p({
    id: "kara-node",
    level: 4,
    group: "Reasons and contrast",
    title: "〜から / 〜ので — because",
    meaning: "because …, so …",
    formation: "clause + から / ので",
    note: "から is direct, ので softer and politer. The reason comes first: 寒いから、窓を閉めて.",
    example: {
      ja: "寒[さむ]いので窓[まど]を閉[し]めてください。",
      en: "It is cold, so please close the window.",
    },
    detect: { grammar: ["ので"] },
    search: ["ので", "から"],
  }),
  p({
    id: "kedo",
    level: 4,
    group: "Reasons and contrast",
    title: "〜けど / 〜が — but",
    meaning: "but, although",
    formation: "clause + けど / が",
    note: "けど is casual (けれども formal). Often softens a request: すみませんけど….",
    example: {
      ja: "高[たか]いけど、おいしいです。",
      en: "It is expensive, but tasty.",
    },
    detect: { grammar: ["けど", "けれど", "けれども"] },
    search: ["けど", "けれ"],
  }),
  p({
    id: "nagara",
    level: 4,
    group: "Linking actions",
    title: "〜ながら — while",
    meaning: "doing A while doing B",
    formation: "ます-stem + ながら",
    note: "Both actions by the same person; the main action comes last.",
    example: {
      ja: "音楽[おんがく]を聞[き]きながら勉強[べんきょう]します。",
      en: "I study while listening to music.",
    },
    detect: { steps: ["ながら: while …ing"] },
    search: ["ながら"],
  }),
  p({
    id: "tari",
    level: 4,
    group: "Linking actions",
    title: "〜たり〜たりする — things like",
    meaning: "do things like A and B",
    formation: "た-form + り … た-form + り + する",
    note: "Gives examples of actions, not a full list.",
    example: {
      ja: "週末[しゅうまつ]は本[ほん]を読[よ]んだり、映画[えいが]を見[み]たりします。",
      en: "On weekends I do things like reading and watching movies.",
    },
    detect: { steps: ["たり: things like …ing"] },
    search: ["たり", "だり"],
  }),
  p({
    id: "te-mo-ii",
    level: 4,
    group: "Permission and obligation",
    title: "〜てもいい — may",
    meaning: "it’s OK to …, may I …?",
    formation: "て-form + もいい",
    note: "As a question it asks permission: 〜てもいいですか.",
    example: {
      ja: "このペンを使[つか]ってもいいですか。",
      en: "May I use this pen?",
    },
    detect: { steps: ["てもいい: may …"] },
    search: ["てもいい", "でもいい"],
  }),
  p({
    id: "te-wa-ikenai",
    level: 4,
    group: "Permission and obligation",
    title: "〜てはいけない — must not",
    meaning: "you must not …",
    formation: "て-form + はいけない",
    note: "Prohibition. Casual: 〜ちゃだめ.",
    example: {
      ja: "ここで写真[しゃしん]を撮[と]ってはいけません。",
      en: "You must not take photos here.",
    },
    detect: { steps: ["てはいけない: must not …"] },
    search: ["てはいけ", "ではいけ"],
  }),
  p({
    id: "nakereba",
    level: 4,
    group: "Permission and obligation",
    title: "〜なければならない — must",
    meaning: "have to …",
    formation:
      "ない-form without い + ければならない (also なければいけない, なくてはいけない)",
    note: "Casual: 〜なきゃ, 〜なくちゃ.",
    example: {
      ja: "早[はや]く起[お]きなければなりません。",
      en: "I have to get up early.",
    },
    detect: {
      steps: [
        "なければならない: must",
        "なきゃ: must (casual)",
        "なくちゃ: must (casual)",
      ],
    },
    search: ["なければ", "なくては", "なきゃ", "なくちゃ"],
  }),
  p({
    id: "potential",
    level: 4,
    group: "Verb forms",
    title: "Potential form — can",
    meaning: "can …, be able to …",
    formation:
      "u-verb: 書く → 書ける; ru-verb: 食べる → 食べられる; する → できる; 来る → 来られる",
    note: "The object often takes が instead of を: 日本語が話せる. Also: dictionary form + ことができる.",
    example: {
      ja: "日本語[にほんご]が少[すこ]し話[はな]せます。",
      en: "I can speak a little Japanese.",
    },
    detect: {
      steps: ["Potential (can)", "Potential / passive"],
      words: ["出来る", "できる"],
    },
    search: [
      "れる",
      "れま",
      "れな",
      "える",
      "ける",
      "せる",
      "てる",
      "める",
      "できる",
      "でき",
      "ねる",
      "げる",
    ],
  }),
  p({
    id: "koto-ga-dekiru",
    level: 4,
    group: "Verb forms",
    title: "〜ことができる — can",
    meaning: "be able to …",
    formation: "dictionary form + ことができる",
    note: "More formal than the potential form.",
    example: {
      ja: "ピアノを弾[ひ]くことができます。",
      en: "I can play the piano.",
    },
    detect: {
      words: ["事が出来る", "ことができる", "事ができる"],
      sequence: ["こと", "が", "できる"],
    },
    search: ["ことができ", "ことが出来", "事が出来"],
  }),
  p({
    id: "koto-ga-aru",
    level: 4,
    group: "Verb forms",
    title: "〜たことがある — have done before",
    meaning: "have the experience of …",
    formation: "た-form + ことがある",
    note: 'Talks about experience. Present tense + ことがある means "sometimes …".',
    example: {
      ja: "日本[にほん]へ行[い]ったことがありますか。",
      en: "Have you ever been to Japan?",
    },
    detect: {
      words: ["事がある", "ことがある"],
      sequence: ["こと", "が", "ある"],
    },
    search: ["ことがあ", "事があ"],
  }),
  p({
    id: "volitional",
    level: 4,
    group: "Verb forms",
    title: "Volitional — let’s, I’ll",
    meaning: "let’s … / I think I’ll …",
    formation:
      "u-verb: 行く → 行こう; ru-verb: 食べる → 食べよう; する → しよう; 来る → 来よう",
    note: "Plain form of 〜ましょう. With と思う: 〜ようと思う (I am thinking of …).",
    example: {
      ja: "一緒[いっしょ]に帰[かえ]ろう。",
      en: "Let’s go home together.",
    },
    detect: { steps: ["Let's / I'll"] },
    search: [
      "よう",
      "ろう",
      "こう",
      "そう",
      "とう",
      "のう",
      "ぼう",
      "もう",
      "おう",
      "ごう",
    ],
  }),
  p({
    id: "tara",
    level: 4,
    group: "Conditionals",
    title: "〜たら — if / when",
    meaning: "if …, when …",
    formation: "た-form + ら",
    note: 'The most common "if". Also "after": 家に帰ったら電話する (when I get home I’ll call).',
    example: {
      ja: "雨[あめ]が降[ふ]ったら、家[いえ]にいます。",
      en: "If it rains, I’ll stay home.",
    },
    detect: { steps: ["たら: if / when"] },
    search: ["たら", "だら"],
  }),
  p({
    id: "ba",
    level: 4,
    group: "Conditionals",
    title: "〜ば — if",
    meaning: "if …",
    formation: "u-verb: 行く → 行けば; ru-verb: 食べれば; い-adj: 高ければ",
    note: "Focuses on the condition. 〜ばよかった: I should have ….",
    example: {
      ja: "もっと勉強[べんきょう]すればよかった。",
      en: "I should have studied more.",
    },
    detect: { steps: ["ば: if"] },
    search: ["ば"],
  }),
  p({
    id: "nara",
    level: 4,
    group: "Conditionals",
    title: "〜なら — if it’s …",
    meaning: "if (that’s the case)",
    formation: "noun / plain form + なら",
    note: "Takes up what someone said: 日本に行くなら、京都がいい (if you’re going to Japan, Kyoto is good).",
    example: {
      ja: "日本[にほん]に行[い]くなら、京都[きょうと]がいいですよ。",
      en: "If you go to Japan, Kyoto is nice.",
    },
    detect: { grammar: ["なら"], steps: ["なら: if"] },
    search: ["なら"],
  }),
  p({
    id: "te-shimau",
    level: 4,
    group: "て-form",
    title: "〜てしまう — completely, regrettably",
    meaning: "end up …, finish …",
    formation: "て-form + しまう (casual 〜ちゃう)",
    note: "Completion (全部食べてしまった) or regret (財布を忘れてしまった).",
    example: {
      ja: "電車[でんしゃ]に乗[の]り遅[おく]れてしまいました。",
      en: "I missed the train.",
    },
    detect: {
      steps: [
        "てしまう: completely / regrettably",
        "ちゃう: completely (casual てしまう)",
      ],
    },
    search: ["てしま", "でしま", "ちゃ", "じゃっ", "じゃう"],
  }),
  p({
    id: "te-miru",
    level: 4,
    group: "て-form",
    title: "〜てみる — try",
    meaning: "try … (and see)",
    formation: "て-form + みる",
    note: "Doing something to see how it is: 食べてみる (try eating it).",
    example: {
      ja: "この料理[りょうり]を食[た]べてみてください。",
      en: "Please try this dish.",
    },
    detect: { steps: ["てみる: try …ing"] },
    search: ["てみ", "でみ"],
  }),
  p({
    id: "te-oku",
    level: 4,
    group: "て-form",
    title: "〜ておく — in advance",
    meaning: "do … beforehand / leave as is",
    formation: "て-form + おく (casual 〜とく)",
    note: "Preparing for later: ホテルを予約しておく.",
    example: {
      ja: "旅行[りょこう]の前[まえ]にホテルを予約[よやく]しておきます。",
      en: "I’ll book a hotel before the trip.",
    },
    detect: {
      steps: ["ておく: in advance", "とく: in advance (casual ておく)"],
    },
    search: ["てお", "でお", "とく", "どく", "とい", "どい"],
  }),
  p({
    id: "te-aru",
    level: 4,
    group: "て-form",
    title: "〜てある — has been done",
    meaning: "something was done (and stays so)",
    formation: "transitive verb て-form + ある",
    note: "The result of someone’s action: 窓が開けてある (the window has been opened). Compare 開いている.",
    example: {
      ja: "壁[かべ]に地図[ちず]が貼[は]ってあります。",
      en: "A map has been put up on the wall.",
    },
    detect: { steps: ["てある: has been done"] },
    search: ["てあ", "であ"],
  }),
  p({
    id: "giving",
    level: 4,
    group: "Giving and receiving",
    title: "あげる / くれる / もらう",
    meaning: "give / give (to me) / receive",
    formation:
      "A は B に X をあげる; A は私に X をくれる; 私は A に X をもらう",
    note: "あげる: giving away from me (or my side); くれる: giving to me or my side; もらう: receiving.",
    example: {
      ja: "母[はは]に花[はな]をあげました。",
      en: "I gave my mother flowers.",
    },
    detect: {
      words: ["上げる", "あげる", "呉れる", "くれる", "貰う", "もらう"],
    },
    search: ["あげ", "くれ", "もら", "上げ", "貰"],
  }),
  p({
    id: "te-giving",
    level: 4,
    group: "Giving and receiving",
    title: "〜てあげる / 〜てくれる / 〜てもらう",
    meaning: "do a favour / someone does it for me / have someone do it",
    formation: "て-form + あげる / くれる / もらう",
    note: "Shows who benefits. 〜てくれませんか and 〜てもらえませんか are polite requests.",
    example: {
      ja: "母[はは]に料理[りょうり]を教[おし]えてもらいました。",
      en: "My mother taught me to cook (for my benefit).",
    },
    detect: {
      steps: [
        "てあげる: … for someone",
        "てくれる: someone … for me",
        "てもらう: have someone …",
      ],
    },
    search: ["てあげ", "てくれ", "てもら", "であげ", "でくれ", "でもら"],
  }),
  p({
    id: "sou-looks",
    level: 4,
    group: "Appearance and guesses",
    title: "〜そう — looks like",
    meaning: "looks …, seems about to …",
    formation:
      "ます-stem / adjective stem + そう (高そう, 降りそう; いい → よさそう)",
    note: "Based on what you see. Different from plain form + そうだ (I hear that …).",
    example: {
      ja: "雪[ゆき]が降[ふ]りそうだ。",
      en: "It looks like it’s going to snow.",
    },
    detect: { steps: ["そう: looks", "そう: looks like it will"] },
    search: ["そう"],
  }),
  p({
    id: "deshou",
    level: 4,
    group: "Appearance and guesses",
    title: "〜でしょう / 〜だろう — probably",
    meaning: "probably …, … right?",
    formation: "plain form / noun + でしょう (polite), だろう (plain)",
    note: "A guess, or seeking agreement with a rising tone.",
    example: {
      ja: "明日[あした]は晴[は]れるでしょう。",
      en: "It will probably be sunny tomorrow.",
    },
    detect: { grammar: ["でしょう", "だろう"] },
    search: ["でしょう", "だろう"],
  }),
  p({
    id: "kamoshirenai",
    level: 4,
    group: "Appearance and guesses",
    title: "〜かもしれない — might",
    meaning: "maybe, might …",
    formation: "plain form / noun + かもしれない (polite: かもしれません)",
    note: "Less certain than でしょう.",
    example: {
      ja: "明日[あした]は雨[あめ]が降[ふ]るかもしれません。",
      en: "It might rain tomorrow.",
    },
    detect: {
      words: [
        "かも知れない",
        "かも知れません",
        "かもしれない",
        "かもしれません",
      ],
      sequence: ["かも", "知れる"],
    },
    search: ["かもし", "かも知"],
  }),
  p({
    id: "sugiru",
    level: 4,
    group: "Degree",
    title: "〜すぎる — too much",
    meaning: "too …, … too much",
    formation: "ます-stem / adjective stem + すぎる",
    note: "食べすぎた (ate too much), 高すぎる (too expensive).",
    example: {
      ja: "このかばんは高[たか]すぎます。",
      en: "This bag is too expensive.",
    },
    detect: { steps: ["すぎる: too", "すぎる: too much"] },
    search: ["すぎ", "過ぎ"],
  }),
  p({
    id: "yasui-nikui",
    level: 4,
    group: "Degree",
    title: "〜やすい / 〜にくい — easy / hard to",
    meaning: "easy to … / hard to …",
    formation: "ます-stem + やすい / にくい",
    note: "They conjugate like い-adjectives: 読みやすくない.",
    example: {
      ja: "この本[ほん]は読[よ]みやすいです。",
      en: "This book is easy to read.",
    },
    detect: { steps: ["やすい: easy to", "にくい: hard to"] },
    search: ["やす", "にく"],
  }),
  p({
    id: "hou-ga-ii",
    level: 4,
    group: "Advice",
    title: "〜ほうがいい — had better",
    meaning: "you should …",
    formation: "た-form + ほうがいい; ない-form + ほうがいい",
    note: "Advice. The past tense is usual for doing something: 寝たほうがいい.",
    example: {
      ja: "早[はや]く寝[ね]たほうがいいですよ。",
      en: "You’d better go to bed early.",
    },
    detect: {
      sequence: ["ほう", "が", "いい"],
      words: ["方がいい", "方が良い"],
    },
    search: ["ほうがい", "方がい", "方が良", "ほうが良"],
  }),
  p({
    id: "tsumori",
    level: 4,
    group: "Plans",
    title: "〜つもり — intend to",
    meaning: "plan to …",
    formation: "dictionary form / ない-form + つもりだ",
    note: "A firm intention. 〜予定だ is for scheduled plans.",
    example: {
      ja: "来年[らいねん]日本[にほん]に行[い]くつもりです。",
      en: "I intend to go to Japan next year.",
    },
    detect: { words: ["積もり", "つもり"] },
    search: ["つもり", "積もり"],
  }),
  p({
    id: "n-desu",
    level: 4,
    group: "Sentence basics",
    title: "〜んです — explaining",
    meaning: "it’s that …, you see",
    formation: "plain form + んです (な-adj / noun + なんです)",
    note: "Gives or asks for an explanation: どうしたんですか (what happened?).",
    example: {
      ja: "頭[あたま]が痛[いた]いんです。",
      en: "I have a headache (that’s why).",
    },
    detect: { grammar: ["んです", "のです", "んだ", "のだ"] },
    search: ["んで", "のです", "んだ", "のだ"],
  }),
  p({
    id: "you-ni-naru",
    level: 4,
    group: "Change",
    title: "〜ようになる — come to",
    meaning: "reach the point where …",
    formation: "dictionary form / potential form + ようになる",
    note: "A change in ability or habit: 泳げるようになった (I learned to swim).",
    example: {
      ja: "日本語[にほんご]が話[はな]せるようになりました。",
      en: "I have become able to speak Japanese.",
    },
    detect: {
      sequence: ["よう", "に", "なる"],
      words: ["様になる", "ようになる"],
    },
    search: ["ようにな", "様にな"],
  }),
  p({
    id: "koto-ni-suru",
    level: 4,
    group: "Change",
    title: "〜ことにする — decide to",
    meaning: "decide to …",
    formation: "dictionary form / ない-form + ことにする",
    note: "〜ことになる: it has been decided (by others).",
    example: {
      ja: "毎日[まいにち]走[はし]ることにしました。",
      en: "I decided to run every day.",
    },
    detect: {
      sequence: ["こと", "に", "する"],
      words: ["事にする", "ことにする"],
    },
    search: ["ことにし", "ことにす", "事にす", "事にし"],
  }),
  p({
    id: "naru",
    level: 4,
    group: "Change",
    title: "〜くなる / 〜になる — become",
    meaning: "become …, get …",
    formation: "い-adj: 高い → 高くなる; な-adj / noun + になる",
    note: "暗くなった (it got dark), 先生になりたい (I want to become a teacher).",
    example: { ja: "寒[さむ]くなりました。", en: "It has become cold." },
    detect: { steps: ["Becomes"], sequence: ["に", "なる"] },
    search: ["くな", "にな"],
  }),
  p({
    id: "passive",
    level: 4,
    group: "Voice",
    title: "Passive — is done (to)",
    meaning: "be …ed (by someone)",
    formation:
      "u-verb: 書く → 書かれる; ru-verb: 食べられる; する → される; 来る → 来られる",
    note: 'The doer takes に. Also the "suffering" passive: 雨に降られた (I got rained on).',
    example: {
      ja: "先生[せんせい]に褒[ほ]められました。",
      en: "I was praised by the teacher.",
    },
    detect: { steps: ["Passive", "Potential / passive"] },
    search: ["れる", "れた", "れま", "れて"],
  }),
  p({
    id: "causative",
    level: 4,
    group: "Voice",
    title: "Causative — make, let",
    meaning: "make / let someone …",
    formation:
      "u-verb: 書く → 書かせる; ru-verb: 食べさせる; する → させる; 来る → 来させる",
    note: "The person made to act takes に (or を). 〜させてください: please let me ….",
    example: {
      ja: "子供[こども]に野菜[やさい]を食[た]べさせます。",
      en: "I make my child eat vegetables.",
    },
    detect: { steps: ["Causative (make / let)"] },
    search: ["せる", "せた", "せま", "せて", "させ"],
  }),
  p({
    id: "command",
    level: 4,
    group: "Voice",
    title: "Command form",
    meaning: "do it! (blunt)",
    formation: "u-verb: 行く → 行け; ru-verb: 食べろ; する → しろ; 来る → 来い",
    note: "Rough and direct: signs, sports, angry speech. Polite: 〜なさい, 〜てください.",
    example: { ja: "早[はや]く起[お]きろ。", en: "Get up already!" },
    detect: { steps: ["Command", "なさい: do … (instruction)"] },
    search: [
      "ろ",
      "け",
      "え",
      "せ",
      "て",
      "ね",
      "べ",
      "め",
      "れ",
      "げ",
      "い",
      "なさい",
    ],
  }),

  // ── N3 ───────────────────────────────────────────────────────────────────
  p({
    id: "causative-passive",
    level: 3,
    group: "Voice",
    title: "Causative passive — be made to",
    meaning: "be made to … (against one’s will)",
    formation: "書かされる / 書かせられる; 食べさせられる; させられる",
    note: "Combines causative and passive: someone made me do it.",
    example: {
      ja: "先生[せんせい]に名前[なまえ]を書[か]かされた。",
      en: "The teacher made me write my name.",
    },
    detect: { steps: ["Made to (causative passive)"] },
    search: [
      "される",
      "された",
      "させられ",
      "かされ",
      "まされ",
      "らされ",
      "たされ",
      "わされ",
    ],
  }),
  p({
    id: "zuni",
    level: 3,
    group: "Linking actions",
    title: "〜ずに — without",
    meaning: "without …ing",
    formation: "ない-form without ない + ずに (する → せずに)",
    note: "Written and formal version of 〜ないで.",
    example: {
      ja: "朝[あさ]ご飯[はん]を食[た]べずに出[で]かけた。",
      en: "I went out without eating breakfast.",
    },
    detect: { steps: ["ずに: without …ing", "ず: not (written style)"] },
    search: ["ずに", "ず"],
  }),
  p({
    id: "temo",
    level: 3,
    group: "Reasons and contrast",
    title: "〜ても — even if",
    meaning: "even if …, even though …",
    formation: "て-form + も (い-adj: 高くても; noun: 雨でも)",
    note: "With question words: 何を食べても (whatever I eat).",
    example: {
      ja: "雨[あめ]が降[ふ]っても行[い]きます。",
      en: "I’ll go even if it rains.",
    },
    detect: { steps: ["ても: even if …"] },
    search: ["ても", "でも"],
  }),
  p({
    id: "noni",
    level: 3,
    group: "Reasons and contrast",
    title: "〜のに — even though",
    meaning: "although … (with surprise or regret)",
    formation: "plain form + のに (な-adj / noun + なのに)",
    note: "Shows that the result is unexpected or disappointing.",
    example: {
      ja: "勉強[べんきょう]したのに、試験[しけん]に落[お]ちた。",
      en: "Even though I studied, I failed the exam.",
    },
    detect: { grammar: ["のに"] },
    search: ["のに"],
  }),
  p({
    id: "tame-ni",
    level: 3,
    group: "Plans",
    title: "〜ために — in order to",
    meaning: "for the purpose of …",
    formation: "dictionary form / noun + の + ために",
    note: 'The same person controls both actions. Also "because of" after a past form.',
    example: {
      ja: "試験[しけん]に合格[ごうかく]するために毎日[まいにち]練習[れんしゅう]している。",
      en: "I practise every day to pass the exam.",
    },
    detect: { words: ["為に", "ために", "為"] },
    search: ["ため", "為"],
  }),
  // ── Spoken and song Japanese (spike S6) ──────────────────────────────────
  p({
    id: "te-kuru",
    level: 4,
    group: "て-form",
    title: "〜てくる — … and come",
    meaning: "do … and come (here); start to …",
    formation: "て-form + くる",
    note: "The action happens, then the person comes here: 忘れてきた = forgot it and came = left it behind. With a change: it has started (寒くなってきた = it has got colder).",
    example: {
      ja: "財布[さいふ]を家[いえ]に忘[わす]れてきた。",
      en: "I left my wallet at home.",
    },
    detect: { steps: ["てくる: … and come / starts to"] },
    search: ["てくる", "てきた", "てきて"],
  }),
  p({
    id: "te-iku",
    level: 4,
    group: "て-form",
    title: "〜ていく — … and go",
    meaning: "do … and go; goes on …ing",
    formation: "て-form + いく (ゆく in songs and writing)",
    note: "Movement away, or a change that goes on from now: 消えていく = fades away. ゆく is the same verb as いく, older and softer, common in songs.",
    example: {
      ja: "鳥[とり]が遠[とお]くへ飛[と]んでいく。",
      en: "The bird flies off into the distance.",
    },
    detect: { steps: ["ていく: … and go / goes on"] },
    search: ["ていく", "ていった", "てゆく"],
  }),
  p({
    id: "wake-janai",
    level: 3,
    group: "Reasons and contrast",
    title: "〜わけじゃない — it’s not that …",
    meaning: "it’s not (exactly) that …",
    formation: "plain form + わけじゃない / わけではない",
    note: "Denies a conclusion the listener might draw, softly: 行きたくないわけじゃない = it’s not that I don’t want to go (but …).",
    example: {
      ja: "嫌[きら]いなわけじゃない。",
      en: "It’s not that I dislike it.",
    },
    detect: {
      words: [
        "訳じゃない",
        "わけじゃない",
        "訳ではない",
        "わけではない",
        "訳でもない",
      ],
    },
    search: ["わけじゃ", "わけでは", "訳じゃ", "訳では"],
  }),
  p({
    id: "nante",
    level: 3,
    group: "Appearance and guesses",
    title: "〜なんて — to think that …",
    meaning: "to think that …! / things like …",
    formation: "plain form / noun + なんて",
    note: "Surprise or disbelief at what came before (often with まさか): あいつが犯人だったなんて = to think he was the culprit! After a noun it can make light of it: 勉強なんて = studying and such.",
    example: {
      ja: "まさか彼[かれ]が来[く]るなんて。",
      en: "To think that he would come!",
    },
    detect: { words: ["なんて", "何て"] },
    search: ["なんて"],
  }),
  p({
    id: "mama",
    level: 3,
    group: "Linking actions",
    title: "〜まま — still, as it is",
    meaning: "with … still so, (left) as it is",
    formation: "past form / ない form / noun + の + まま",
    note: "Something stays the same while the rest happens: 想いを抱いたまま = still holding the feelings. 靴を履いたまま = with your shoes still on.",
    example: {
      ja: "電気[でんき]をつけたまま寝[ね]た。",
      en: "I fell asleep with the light still on.",
    },
    detect: { words: ["まま", "儘"] },
    search: ["まま"],
  }),
  p({
    id: "no-you-ni",
    level: 4,
    group: "Appearance and guesses",
    title: "〜のように — like …",
    meaning: "like …, the way … does",
    formation: "noun + のように (+ verb) / noun + のような (+ noun)",
    note: "A comparison: 花のように笑う = smile like a flower. のような comes before a noun: 夢のような話 = a story like a dream.",
    example: {
      ja: "魚[さかな]のように泳[およ]ぐ。",
      en: "He swims like a fish.",
    },
    detect: { words: ["のように", "のような"] },
    search: ["のように", "のような"],
  }),
  p({
    id: "bun-dake",
    level: 3,
    group: "Degree",
    title: "〜分だけ / 数だけ — as much as …",
    meaning: "as much as … / as many as …",
    formation: "verb (past) + 分だけ; noun + の + 数だけ",
    note: 'One thing grows with the other: 泣いた分だけ強くなれる = you get stronger by as much as you cried. Here だけ is not "only".',
    example: {
      ja: "練習[れんしゅう]した分[ぶん]だけ上手[じょうず]になる。",
      en: "You get better as much as you practise.",
    },
    detect: { sequence: ["分|数", "だけ"] },
    search: ["分だけ", "数だけ"],
  }),
  p({
    id: "dake-wa",
    level: 3,
    group: "Particles",
    title: "〜だけは — … at least, … of all",
    meaning: "this one, if nothing else",
    formation: "noun + だけは",
    note: "Singles one thing out from everything else: これだけは忘れないで = don’t forget this, at least. お前だけは許さない = you, of all people, I won’t forgive.",
    example: {
      ja: "これだけは忘[わす]れないで。",
      en: "Don’t forget this, at least.",
    },
    detect: { sequence: ["だけ", "は"] },
    search: ["だけは"],
  }),
];

/** What a piece is, for matching: its dictionary reading and spelling, or its text. */
function names(piece: Piece): string[] {
  if (piece.kind === "word")
    return [piece.match.word.reading, piece.match.word.word, piece.text];
  if (piece.kind === "grammar") return [piece.grammar.text];
  return [piece.text];
}

/** A sequence item: a piece's name, `@step` for a step label, or alternatives split by | (分|数). */
function matchesItem(item: string, piece: Piece): boolean {
  if (item.includes("|"))
    return item.split("|").some((one) => matchesItem(one, piece));
  if (item.startsWith("@"))
    return piece.kind === "word" && piece.match.steps.includes(item.slice(1));
  return names(piece).includes(item);
}

/** Indexes (into `pieces`) of the pieces where the pattern appears; empty when it doesn't. */
export function findPattern(
  pattern: GrammarPattern,
  allPieces: readonly Piece[],
): number[] {
  const {
    steps = [],
    grammar = [],
    words = [],
    classes = [],
    sequence = [],
  } = pattern.detect;
  const found = new Set<number>();
  const pieces = allPieces
    .map((piece, index) => ({ piece, index }))
    .filter(({ piece }) => piece.kind !== "punctuation");
  pieces.forEach(({ piece, index }, at) => {
    if (piece.kind === "word") {
      if (piece.match.steps.some((s) => steps.includes(s))) found.add(index);
      if (
        words.includes(piece.match.word.word) ||
        words.includes(piece.match.word.reading)
      )
        found.add(index);
      if (
        piece.match.word.conjugation !== null &&
        classes.includes(piece.match.word.conjugation)
      )
        found.add(index);
    }
    if (piece.kind === "grammar" && grammar.includes(piece.grammar.text))
      found.add(index);
    if (sequence.length > 0 && at + sequence.length <= pieces.length) {
      const run = pieces.slice(at, at + sequence.length);
      if (run.every(({ piece: p2 }, i) => matchesItem(sequence[i], p2)))
        run.forEach((r) => found.add(r.index));
    }
  });
  return [...found].sort((a, b) => a - b);
}

export const PATTERN_LEVELS: readonly PatternLevel[] = [5, 4, 3];

export function getPattern(id: string): GrammarPattern | undefined {
  return GRAMMAR_PATTERNS.find((pattern) => pattern.id === id);
}
