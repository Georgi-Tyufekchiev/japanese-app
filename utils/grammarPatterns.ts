import type { Piece } from '@/utils/sentence';

import { REFRESHERS } from './grammarRefreshers';

/**
 * Grammar patterns for the Grammar section, in course order (≈ JLPT N5 -> N3). Each pattern says how to
 * spot it in a sentence breakdown (utils/sentence.ts), so the app can show real example sentences that
 * contain it and find it in the learner's own sentences.
 *
 * Detection, any of:
 *  - steps:    a word whose conjugation steps include one of these labels (utils/deinflect.ts)
 *  - stepsAll: a word whose steps include all of these (来なくてもいい: Negative and てもいい)
 *  - grammar:  a grammar-table piece with one of these texts (utils/grammar.ts)
 *  - words:    a word whose spelling or reading is one of these
 *  - classes:  a word whose conjugation class (words.conjugation) is one of these
 *  - sequence: consecutive pieces; '@label' matches a word with that step, '%plain' a verb or い-adjective in a
 *              plain form (食べる, 食べた, 高い), '%verb' a verb only, '=text' a piece with exactly that text, anything else a
 *              piece's dictionary reading or spelling, or its text; alternatives split by |
 *              ('%noun' a word that never conjugates, '%any' any piece but punctuation, '%adj' an い-adjective in its dictionary form, '%anyadj' an い- or な-adjective in any form, '%dict' a verb in its dictionary form)
 *  - orSequence: another sequence that counts as well (〜たことない, が dropped in speech); orSequences: more of them
 *              ('%num' a numeral, '%qty' a numeral with its counter in one piece (二つ), '%dur' a length of time (二週間),
 *              '%anyverb' any verb, '%grammar' a grammar-table piece: see QUANTITY_ITEMS and matchesItem)
 *  - notBefore: with a sequence, pieces that must not come right after it (〜と but not 〜と思う)
 *  - notAfter: with a sequence, pieces that must not come right before it (たい + した: 大した split wrongly)
 *  - onlyAfter: with a sequence, the piece right before it must be one of these (し after 安い, not わたし or 買い物をし); '%start': or nothing, a mark before it
 *  - onlyBefore: the same for the piece right after it ('%end': or nothing, a mark after it): a command ends the clause (聞け。 聞けよ), 立て札 does not
 *  - endQuestion: with a sequence, the sequence must end the sentence, followed only by ？ or ? (行くの？)
 *  - choice:   two polite か-questions in one sentence, the first followed by 、 (コーヒーですか、紅茶ですか), neither with a
 *              question word
 *  - notFinal: with a sequence, the sequence must not end the sentence (only 。！？ after it, no 、): the と of 行かないと。
 *              is the "I must" ending, not the conditional
 *  - except:   an item that drops a hit found by steps, words, classes or grammar (はず inside はずす; honorific される)
 *  - atStart:  with a sequence, the sequence must start the sentence or follow punctuation (そうですか, not 合格したそうですね)
 *  - afterQuestionWord: with a sequence, a question word (何, どう, どこ…) must come earlier in the same clause (どうしたらいいですか, not 治ったらいいのに)
 *  - roles:    'が:conj' (text:role, utils/parse/roles.ts): a piece with that text and role is a hit, and one with that text
 *              and another role the analysis is sure of is not, whatever the other keys say. Only the PC reader's breakdown
 *              has roles; without one a piece is decided by the other keys alone, as before.
 *  - onlyRoles: the same, but it never adds a hit: it only removes those the other keys found for the wrong role.
 * `search` lists text that must appear in a sentence for it to be worth breaking down.
 * Examples use ruby bracket syntax (utils/ruby.ts) so they show furigana.
 *
 * Ids are stable keys (the learner's lesson, answers and links use them): never rename one; a duplicate is merged by
 * `MERGED_PATTERNS`, its id kept. The refresher points and the
 * Minna no Nihongo lesson are in utils/grammarRefreshers.ts.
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
    stepsAll?: string[];
    grammar?: string[];
    words?: string[];
    classes?: string[];
    sequence?: string[];
    orSequence?: string[];
    orSequences?: string[][];
    choice?: boolean;
    notBefore?: string[];
    notAfter?: string[];
    onlyAfter?: string[];
    onlyBefore?: string[];
    endQuestion?: boolean;
    notFinal?: boolean;
    except?: string;
    atStart?: boolean;
    afterQuestionWord?: boolean;
    roles?: string[];
    onlyRoles?: string[];
  };
  search: string[];
  /** More text worth searching the corpus and the learner's lines for when pieces carry roles (the PC reader): see `searchTerms`. */
  searchRoles?: string[];
  /** The Minna no Nihongo lesson that teaches it, or null (utils/grammarRefreshers.ts). */
  mnn: number | null;
  /** 2-3 short reminders for the refresher card. */
  points: string[];
  /** "Good to know": exceptions and traps of this pattern alone; empty when none. */
  notes: string[];
}

const p = (pattern: Omit<GrammarPattern, 'mnn' | 'points' | 'notes'>): GrammarPattern => {
  const refresher = REFRESHERS[pattern.id];
  return { ...pattern, mnn: refresher?.mnn ?? null, points: refresher?.points ?? [], notes: refresher?.notes ?? [] };
};

// Parts of the quantity patterns below: the languages 〜語で何ですか names, and the text worth looking for before breaking a line down
// (a sentence needs a number beside the counter, so the search names the number too).
const LANGUAGES = '英語|日本語|中国語|韓国語|朝鮮語|ドイツ語|フランス語|スペイン語|ロシア語|イタリア語|ポルトガル語|ベトナム語|タイ語|外国語';
const TIME_WORDS = '朝|昼|夕方|夜|午前|午後|明け方|月末|月初め|上旬|中旬|下旬|今|昨日|今日|明日|先月|来月|来週|先週|週末|年末|夜中';
const HOW_LONG = 'どのくらい|どれくらい|どのぐらい|どれぐらい';
const LONG_VERBS = 'かかる|掛かる|待つ|続く|住む|滞在|勉強|働く|寝る|保存|歩く|走る|泳ぐ|練習|習う|使う|持つ|いる|居る';
/**
 * Words that follow the と of a quotation however it is built (判断すると発表した, 彼女を味方と見なす): the と quotes, it is not "when" or "and".
 * Left out because they also follow a と that means "and" or "with" (友達と約束した, 人と話す, AとBを伝える).
 */
const QUOTING =
  '判断|判明|確信|断言|公言|白状|言い張る|誓う|思い込む|想定|論じる|結論|推定|推測|見込む|示唆|見なす|みなす|主張|仮定|報じる|反論|断定|名付ける|名づける|見積もる|指摘|警告|予測|告げる|述べる|訴える';
/** More that quote after a verb or adjective: 食べると約束した (a と after a noun may be "with": 友達と約束した). */
const QUOTING_AFTER_PREDICATE = '約束|発表|頼む|頼み込む|せがむ|望む|要求|規定|伺う|命令|命じる|提案|宣言|報道|噂|話す|教える|認める|報告';
/** A piece before から / まで that is not a noun: a predicate or a sentence ending, so the から gives a reason and the まで is "until". */
const NOT_A_PLACE_OR_TIME =
  '!%plain&!@て-form&!@Polite&!@Polite past&!@Polite negative&!@Polite past negative&!@だ: is&!だ|だった|です|でした|でしょう|だろう|である|ではない|じゃない|ます|ました|よ|ね|ん|んだ|なのだ|なんだ|のだ|なの|の';
const DIGITS = [...'一二三四五六七八九十何123456789'];
const COUNTED_SEARCH = ['を', 'が', 'に'].flatMap((particle) => DIGITS.slice(0, 10).concat(DIGITS.slice(11)).map((digit) => particle + digit));
const DURATION_SEARCH = [
  ...DIGITS.flatMap((digit) => ['時間', '週間', 'か月', 'ヶ月', '年間'].map((unit) => digit + unit)),
  'どのくらい',
  'どれくらい',
  'どのぐらい',
  'どれぐらい',
];
const ABOUT_SEARCH = [
  ...['時間', '分', '日', '週間', 'か月', 'ヶ月', '年', '人', 'つ', '円', '個', '本', '回', '度', 'キロ', '歳', '枚', '冊', '台', '杯', '匹'].flatMap((unit) => [unit + 'ぐらい', unit + 'くらい']),
  ...['時', '半', '分', '日', '月', '年', '朝', '昼', '夕方', '夜', '今'].flatMap((unit) => [unit + 'ごろ', unit + '頃']),
];
const FREQUENCY_SEARCH = [...'一二三四五十何12345'].flatMap((digit) => ['回', '度', '日', '時間'].map((unit) => 'に' + digit + unit));

export const GRAMMAR_PATTERNS: readonly GrammarPattern[] = [
  // ── N5 ───────────────────────────────────────────────────────────────────
  p({
    id: 'wa-topic',
    level: 5,
    group: 'Particles',
    title: 'は — topic',
    meaning: 'as for …',
    formation: 'noun + は',
    note: 'Sets what the sentence is about; the rest says something about it. Written は, read わ.',
    example: { ja: '私[わたし]は学生[がくせい]です。', en: 'I am a student.' },
    detect: { grammar: ['は'] },
    search: ['は'],
  }),
  p({
    id: 'ga-subject',
    level: 5,
    group: 'Particles',
    title: 'が — subject',
    meaning: 'marks who or what does or is',
    formation: 'noun + が',
    note: 'Use が for new information, after question words (誰[だれ]が), and with ある / いる / 好[す]き / 分[わ]かる.',
    example: { ja: '猫[ねこ]がいます。', en: 'There is a cat.' },
    detect: { grammar: ['が'] },
    search: ['が'],
  }),
  p({
    id: 'wo-object',
    level: 5,
    group: 'Particles',
    title: 'を — object',
    meaning: 'what the action is done to',
    formation: 'noun + を + verb',
    note: 'Marks the direct object. Read お.',
    example: { ja: '本[ほん]を読[よ]みます。', en: 'I read a book.' },
    detect: { grammar: ['を'] },
    search: ['を'],
  }),
  p({
    id: 'ni-target',
    level: 5,
    group: 'Particles',
    title: 'に — time, destination, existence',
    meaning: 'at (time) / to / in',
    formation: 'noun + に',
    note: 'A point in time (|7時[しちじ]に), where you go (学校[がっこう]に行[い]く), where something is (部屋[へや]にいる), who receives.',
    example: { ja: '七時[しちじ]に起[お]きます。', en: 'I get up at seven.' },
    detect: { grammar: ['に', 'には'] },
    search: ['に'],
  }),
  p({
    id: 'de-place',
    level: 5,
    group: 'Particles',
    title: 'で — place of action, means',
    meaning: 'at / by / with',
    formation: 'noun + で',
    note: 'Where something happens (図書館[としょかん]で読[よ]む) or how (バスで行[い]く, 日本語[にほんご]で話[はな]す). Compare に: where something is.',
    example: { ja: '図書館[としょかん]で勉強[べんきょう]します。', en: 'I study at the library.' },
    detect: { grammar: ['で', 'では'] },
    search: ['で'],
  }),
  p({
    id: 'he-direction',
    level: 5,
    group: 'Particles',
    title: 'へ — direction',
    meaning: 'towards',
    formation: 'place + へ',
    note: 'Like に for destinations, but stresses the direction. Written へ, read え.',
    example: { ja: '東京[とうきょう]へ行[い]きます。', en: 'I am going to Tokyo.' },
    detect: { grammar: ['へ'] },
    search: ['へ'],
  }),
  p({
    id: 'to-and',
    level: 5,
    group: 'Particles',
    title: 'と — and, with',
    meaning: 'A and B / together with',
    formation: 'noun + と + noun; person + と',
    note: 'Lists things completely (や gives examples). With a person: together with (友達[ともだち]と行[い]く).',
    example: { ja: '友達[ともだち]と映画[えいが]を見[み]ました。', en: 'I watched a movie with a friend.' },
    // と after a predicate quotes or says "when" (走ると, 正しいと思う): this one joins nouns and names who is with you.
    detect: {
      sequence: ['%grammar&と'],
      notAfter: ['%adverb-と', '%plain', '@Polite', '@Polite past', '@Polite negative', '@だ: is', 'だ', 'です', 'である', 'か', 'ます', 'ました'],
      notBefore: ['思う', '言う', 'いう', '呼ぶ', '考える', '信じる', '見なす', '主張', '名付ける', '名づける', QUOTING],
      onlyRoles: ['と:case'],
    },
    search: ['と'],
  }),
  p({
    id: 'mo-also',
    level: 5,
    group: 'Particles',
    title: 'も — also',
    meaning: 'too, also',
    formation: 'noun + も (replaces は, が, を)',
    note: 'With a negative: not even / neither (何[なに]も食[た]べない: eat nothing).',
    example: { ja: '私[わたし]も行[い]きます。', en: 'I am going too.' },
    detect: { grammar: ['も', 'にも'] },
    search: ['も'],
  }),
  p({
    id: 'no-possessive',
    level: 5,
    group: 'Particles',
    title: 'の — of, ’s',
    meaning: 'links two nouns',
    formation: 'noun + の + noun',
    note: 'The first noun describes the second: 私[わたし]の本[ほん] (my book), 日本[にほん]の車[くるま] (a Japanese car).',
    example: { ja: 'これは私[わたし]の本[ほん]です。', en: 'This is my book.' },
    detect: { grammar: ['の'], onlyRoles: ['の:adnominal'] },
    search: ['の'],
  }),
  p({
    id: 'kara-made',
    level: 5,
    group: 'Particles',
    title: 'から / まで — from / until',
    meaning: 'from … to …',
    formation: 'noun + から, noun + まで',
    note: 'Start and end in time or place (九時[くじ]から五時[ごじ]まで). After a clause, から means "because".',
    example: { ja: '駅[えき]から学校[がっこう]まで歩[ある]きます。', en: 'I walk from the station to school.' },
    // から after a noun is "from"; after a clause it is "because" (もう遅いから), which is から-reason's.
    // から / まで after a noun (駅から, 夜まで), not after a predicate: 大変だから (because), 来るまで (until you come). See NOT_A_PLACE_OR_TIME.
    detect: { sequence: [NOT_A_PLACE_OR_TIME, 'から'], orSequence: [NOT_A_PLACE_OR_TIME, '%grammar&まで'], onlyRoles: ['から:case'] },
    search: ['から', 'まで'],
  }),
  p({
    id: 'ka-question',
    level: 5,
    group: 'Particles',
    title: 'か — question',
    meaning: 'turns a sentence into a question',
    formation: 'sentence + か',
    note: 'Polite questions end in ですか / ますか. In speech the か is often dropped and the voice rises.',
    example: { ja: 'これは何[なん]ですか。', en: 'What is this?' },
    detect: { grammar: ['か', 'ですか'] },
    search: ['か'],
  }),
  p({
    id: 'qword-ka',
    level: 5,
    group: 'Questions',
    title: '何か, 誰か, どこか — something, someone, somewhere',
    meaning: 'a question word + か: an unspecified thing, person, place or time',
    formation: '何[なに] / 誰[だれ] / どこ / いつ / どれ + か',
    note: 'Not a question by itself: 何[なに]か食[た]べたい is “I want to eat something”. In a question it is often “anything?”.',
    example: { ja: '何[なに]か飲[の]みませんか。', en: 'Would you like to drink something?' },
    detect: { words: ['何か', 'なにか', '誰か', 'だれか', 'どこか', 'いつか', 'どれか', 'どちらか', 'どっちか'], sequence: ['何|なに|誰|だれ|どこ|いつ|どれ', '=か'] },
    search: ['何か', 'なにか', '誰か', 'だれか', 'どこか', 'いつか', 'どれか'],
  }),
  p({
    id: 'qword-mo',
    level: 5,
    group: 'Questions',
    title: '何も, 誰も, どこも — nothing, no one, nowhere',
    meaning: 'a question word + も, usually with a negative: none at all',
    formation: '何[なに] / 誰[だれ] / どこ / どれ + も + negative',
    note: 'The verb is negative: 何[なに]も食[た]べませんでした (I ate nothing). A particle stays before も: どこへも, 誰[だれ]にも.',
    example: { ja: '今日[きょう]は何[なに]も食[た]べませんでした。', en: 'I ate nothing today.' },
    // Not 誰もが (everyone) or 何もかも (everything); いつも is "always", so いつ is not here.
    detect: { sequence: ['何|なに|誰|だれ|どこ|どれ', '=も'], orSequence: ['何も|なにも|誰も|だれも|どこも|どれも'], notBefore: ['が', 'かも'] },
    search: ['何も', 'なにも', '誰も', 'だれも', 'どこも', 'どれも'],
  }),
  p({
    id: 'ne-yo',
    level: 5,
    group: 'Particles',
    title: 'ね / よ — sentence endings',
    meaning: 'isn’t it? / I tell you',
    formation: 'sentence + ね / よ',
    note: 'ね seeks agreement about something both know; よ gives the listener new information.',
    example: { ja: 'いい天気[てんき]ですね。', en: 'Nice weather, isn’t it?' },
    detect: { grammar: ['ね', 'よ', 'よね'] },
    search: ['ね', 'よ'],
  }),
  p({
    id: 'desu',
    level: 5,
    group: 'Sentence basics',
    title: 'です / だ — is',
    meaning: 'A is B',
    formation: 'noun / な-adjective + です (polite) or だ (plain)',
    note: 'Negative: じゃない / じゃありません; past: でした / だった. い-adjectives take です only for politeness.',
    example: { ja: '田中[たなか]さんは先生[せんせい]です。', en: 'Mr Tanaka is a teacher.' },
    detect: { grammar: ['です', 'だ', 'でした', 'だった', 'ですか'] },
    search: ['です', 'だ'],
  }),
  p({
    id: 'janai',
    level: 5,
    group: 'Sentence basics',
    title: 'じゃない / ではありません — is not',
    meaning: 'A is not B',
    formation: 'noun + じゃない (plain), じゃありません / ではありません (polite)',
    note: 'ではない is the written form. Past: じゃなかった.',
    example: { ja: '私[わたし]は学生[がくせい]じゃありません。', en: 'I am not a student.' },
    detect: {
      grammar: ['じゃない', 'ではない', 'じゃありません', 'ではありません', 'じゃなかった', 'ではなかった'],
    },
    search: ['じゃ', 'ではな', 'ではあ'],
  }),
  p({
    id: 'masu',
    level: 5,
    group: 'Verb forms',
    title: '〜ます — polite verbs',
    meaning: 'polite present / future',
    formation: 'ます-stem + ます / ません / ました / ませんでした',
    note: 'The everyday polite style. 食[た]べる → 食[た]べます, 書[か]く → 書[か]きます.',
    example: { ja: '毎日[まいにち]日本語[にほんご]を勉強[べんきょう]します。', en: 'I study Japanese every day.' },
    detect: { steps: ['Polite', 'Polite negative', 'Polite past', 'Polite past negative'] },
    search: ['ます', 'ませ', 'まし'],
  }),
  p({
    id: 'masenka',
    level: 5,
    group: 'Verb forms',
    title: '〜ませんか / 〜ましょう — invitations',
    meaning: 'won’t you …? / let’s …',
    formation: 'ます-stem + ませんか / ましょう',
    note: '〜ませんか invites politely; 〜ましょう suggests doing it together, or answers yes to an invitation.',
    example: { ja: '一緒[いっしょ]に行[い]きませんか。', en: 'Won’t you come with me?' },
    detect: { steps: ["Let's (polite)"], sequence: ['@Polite negative', 'か'] },
    search: ['ませんか', 'ましょう'],
  }),
  p({
    id: 'nai-ta',
    level: 5,
    group: 'Verb forms',
    title: 'ない / た — plain negative and past',
    meaning: 'doesn’t / did',
    formation: 'ない-form, た-form (like the て-form with た)',
    note: 'The casual forms friends use, and the forms used inside longer sentences. 行[い]かない, 行[い]った, 行[い]かなかった.',
    example: { ja: '昨日[きのう]は何[なに]も食[た]べなかった。', en: 'I didn’t eat anything yesterday.' },
    detect: { steps: ['Negative', 'Past'] },
    search: ['ない', 'なかった', 'た', 'だ'],
  }),
  p({
    id: 'te-form',
    level: 5,
    group: 'て-form',
    title: '〜て — and then',
    meaning: 'links actions in order',
    formation: 'て-form + next clause',
    note: 'The て-form joins verbs and adjectives: 起[お]きて、食[た]べて、出[で]かけた (got up, ate, went out).',
    example: { ja: '朝[あさ]ご飯[はん]を食[た]べて、学校[がっこう]に行[い]きます。', en: 'I eat breakfast and go to school.' },
    // Only a て that links on to more: not ている's or てください's, not a request at the end, not before a helper.
    detect: { sequence: ['$て-form'], notFinal: true, notBefore: ['居る', 'いる', 'おる', 'ある', 'おく', 'しまう', 'みる', '頂く', '貰う', '呉れる', 'くれる', '下さる', '下さい', 'ください', 'ほしい', '欲しい', 'いい'] },
    search: ['て', 'で'],
  }),
  p({
    id: 'te-kudasai',
    level: 5,
    group: 'て-form',
    title: '〜てください — please',
    meaning: 'please do …',
    formation: 'て-form + ください',
    note: 'A polite request. Negative: 〜ないでください (please don’t).',
    example: { ja: 'ちょっと待[ま]ってください。', en: 'Please wait a moment.' },
    // 下さい in kanji is a word of its own after the て-form (教えて 下さい), not one of the てください steps.
    detect: { steps: ['てください: please …'], orSequence: ['@て-form', '下さい'] },
    search: ['てください', 'でください', 'て下さい', 'で下さい'],
  }),
  p({
    id: 'te-iru',
    level: 5,
    group: 'て-form',
    title: '〜ている — ongoing or resulting state',
    meaning: 'is …ing / has …',
    formation: 'て-form + いる',
    note: 'An action in progress (食[た]べている: is eating) or a state that resulted (結婚[けっこん]している: is married). Casual: 〜てる.',
    example: { ja: '雨[あめ]が降[ふ]っています。', en: 'It is raining.' },
    detect: { steps: ['ている: is …ing / has …', 'てる: is …ing (casual ている)', 'てらっしゃる: is …ing, honorific (casual ていらっしゃる)'] },
    search: ['てい', 'でい', 'てる', 'でる'],
  }),
  p({
    id: 'tai',
    level: 5,
    group: 'Wishes',
    title: '〜たい — want to',
    meaning: 'I want to …',
    formation: 'ます-stem + たい (conjugates like an い-adjective)',
    note: 'For your own wishes. 行[い]きたい, 行[い]きたくない, 行[い]きたかった.',
    example: { ja: '日本[にほん]に行[い]きたいです。', en: 'I want to go to Japan.' },
    detect: { steps: ['Want to'] },
    search: ['たい', 'たく', 'たか'],
  }),
  p({
    id: 'hoshii',
    level: 5,
    group: 'Wishes',
    title: '〜がほしい — want something',
    meaning: 'I want (a thing)',
    formation: 'noun + が + ほしい',
    note: 'For things. For actions use 〜たい.',
    example: { ja: '新[あたら]しいパソコンがほしいです。', en: 'I want a new computer.' },
    detect: { words: ['欲しい', 'ほしい'] },
    search: ['ほし', '欲し'],
  }),
  p({
    id: 'adjectives',
    level: 5,
    group: 'Sentence basics',
    title: 'い- and な-adjectives',
    meaning: 'describing things',
    formation: 'い-adj: 高[たか]い, 高[たか]くない, 高[たか]かった; な-adj: 静[しず]かだ, 静[しず]かな部屋[へや], 静[しず]かじゃない',
    note: 'い-adjectives conjugate themselves; な-adjectives take な before a noun and だ / です at the end.',
    example: { ja: '静[しず]かな部屋[へや]で本[ほん]を読[よ]みました。', en: 'I read a book in a quiet room.' },
    detect: { classes: ['adj-i', 'adj-ix', 'adj-na'] },
    search: ['な', 'く'],
  }),
  p({
    id: 'kore-sore',
    level: 5,
    group: 'Pointing words',
    title: 'これ / それ / あれ — this, that',
    meaning: 'this (near me) / that (near you) / that (over there)',
    formation: 'これ・それ・あれ・どれ alone; この・その・あの・どの + noun',
    note: 'こ near the speaker, そ near the listener, あ far from both, ど the question. この before a noun: この本[ほん].',
    example: { ja: 'これは私[わたし]の本[ほん]です。', en: 'This is my book.' },
    detect: { words: ['此れ', 'これ', '其れ', 'それ', '彼れ', 'あれ', 'どれ', '此の', 'この', '其の', 'その', 'あの', 'どの'] },
    search: ['これ', 'それ', 'あれ', 'どれ', 'この', 'その', 'あの', 'どの'],
  }),
  p({
    id: 'koko-soko',
    level: 5,
    group: 'Pointing words',
    title: 'ここ / そこ / あそこ — here, there',
    meaning: 'here / there (near you) / over there',
    formation: 'ここ・そこ・あそこ・どこ; polite こちら・そちら・あちら・どちら',
    note: 'The same こ・そ・あ・ど for places. こちら is also the polite "this person" or "this way".',
    example: { ja: 'トイレはどこですか。', en: 'Where is the toilet?' },
    detect: { words: ['此処', 'ここ', '其処', 'そこ', 'あそこ', '何処', 'どこ', 'こちら', 'そちら', 'あちら', 'どちら'] },
    search: ['ここ', 'そこ', 'どこ', 'こちら', 'そちら', 'あちら', 'どちら'],
  }),
  p({
    id: 'aru-iru',
    level: 5,
    group: 'Sentence basics',
    title: '〜があります / 〜がいます — there is',
    meaning: 'there is …, … is (somewhere)',
    formation: 'place + に + thing + が + ある (things) / いる (people, animals)',
    note: 'ある for things and plants, いる for people and animals. Where it is: 本[ほん]は机[つくえ]の上[うえ]にあります.',
    example: { ja: '机[つくえ]の上[うえ]に本[ほん]があります。', en: 'There is a book on the desk.' },
    detect: { words: ['有る', 'ある', '在る', '居る', 'いる'] },
    search: ['あり', 'ある', 'いる', 'いま'],
  }),
  p({
    id: 'ya-nado',
    level: 5,
    group: 'Particles',
    title: 'や / など — and so on',
    meaning: 'A, B and so on',
    formation: 'noun + や + noun (+ など)',
    note: 'Gives examples from a longer list: 本[ほん]やノートなど. と lists everything.',
    example: { ja: '机[つくえ]の上[うえ]に本[ほん]やペンがあります。', en: 'There are books, pens and so on on the desk.' },
    detect: { grammar: ['や', 'など'] },
    search: ['や', 'など'],
  }),
  p({
    id: 'dake',
    level: 5,
    group: 'Particles',
    title: 'だけ — only',
    meaning: 'only, just',
    formation: 'noun / number + だけ',
    note: 'Limits to that much: 一[ひと]つだけ, 少[すこ]しだけ. しか + a negative also means only, and stresses how little.',
    example: { ja: '水[みず]だけ飲[の]みました。', en: 'I only drank water.' },
    detect: { grammar: ['だけ'] },
    search: ['だけ'],
  }),
  p({
    id: 'yori-comparison',
    level: 5,
    group: 'Comparisons',
    title: 'AはBより〜 — comparison',
    meaning: 'A is more … than B',
    formation: 'A は B より + adjective',
    note: 'Questions: AとBとどちらが…? Answer: Aのほうが….',
    example: { ja: '東京[とうきょう]は大阪[おおさか]より大[おお]きいです。', en: 'Tokyo is bigger than Osaka.' },
    detect: { grammar: ['より'] },
    search: ['より'],
  }),
  p({
    id: 'superlative',
    level: 5,
    group: 'Comparisons',
    title: '〜で一番〜 — the most',
    meaning: 'the most … of a group',
    formation: 'group + (の中[なか])で + 何[なに] / どこ / だれ + が + 一番[いちばん] + adjective',
    note: 'で marks the group you choose from, and a question word as the subject takes が: クラスで誰[だれ]が一番[いちばん]背[せ]が高[たか]いですか. The group can be left out.',
    example: { ja: '果物[くだもの]の中[なか]でりんごが一番[いちばん]好[す]きです。', en: 'Of all fruit, I like apples best.' },
    // 一番 before an い- or な-adjective; 一番の友達 and 一番上 are not it.
    detect: { sequence: ['一番|いちばん|1番', '%anyadj'] },
    search: ['一番', 'いちばん'],
  }),
  p({
    id: 'ni-iku',
    level: 5,
    group: 'Verb forms',
    title: '〜に行く — go to do',
    meaning: 'go (come) in order to …',
    formation: 'ます-stem + に + 行[い]く / 来[く]る',
    note: '映画[えいが]を見[み]に行[い]く (go to see a movie). Also with nouns: 買[か]い物[もの]に行[い]く.',
    example: { ja: '映画[えいが]を見[み]に行[い]きませんか。', en: 'Would you like to go and see a movie?' },
    detect: { sequence: ['@ます-stem', 'に'] },
    search: ['に行', 'に来', 'にい', 'にき'],
  }),

  // ── N4 ───────────────────────────────────────────────────────────────────
  p({
    id: 'kara-node',
    level: 4,
    group: 'Reasons and contrast',
    title: '〜から / 〜ので — because',
    meaning: 'because …, so …',
    formation: 'clause + から / ので (noun, な-adjective + なので)',
    note: 'から is direct, ので softer and politer. The reason comes first: 寒[さむ]いから、窓[まど]を閉[し]めて.',
    example: { ja: '寒[さむ]いので窓[まど]を閉[し]めてください。', en: 'It is cold, so please close the window.' },
    // から after a clause (a plain or polite predicate, or だ / です), not から meaning "from" after a noun.
    detect: {
      grammar: ['ので'],
      // The clause ends in a predicate, the copula or の / んだ (困るんだから, 新人なのだから), then から; 〜だから after a noun counts as well.
      sequence: ['%plain|@Polite|@Polite negative|@Polite past|@Polite past negative|@だ: is|=だ|=だった|=です|=でした|=でしょう|=だろう|=んだ|=なのだ|=なんだ|=のだ', '=から'],
      orSequence: ['%any', '=だから'],
      roles: ['から:conj'],
    },
    search: ['ので', 'から'],
  }),
  p({
    id: 'kedo',
    level: 4,
    group: 'Reasons and contrast',
    title: '〜けど / 〜が — but',
    meaning: 'but, although',
    formation: 'clause + けど / が',
    note: 'けど is casual (けれども formal). Often softens a request: すみませんけど….',
    example: { ja: '高[たか]いけど、おいしいです。', en: 'It is expensive, but tasty.' },
    detect: { grammar: ['けど', 'けれど', 'けれども'], roles: ['が:conj'] },
    search: ['けど', 'けれ'],
    searchRoles: ['ですが', 'ますが', 'だが', 'るが', 'たが'],
  }),
  p({
    id: 'nagara',
    level: 4,
    group: 'Linking actions',
    title: '〜ながら — while',
    meaning: 'doing A while doing B',
    formation: 'ます-stem + ながら',
    note: 'Both actions by the same person; the main action comes last.',
    example: { ja: '音楽[おんがく]を聞[き]きながら勉強[べんきょう]します。', en: 'I study while listening to music.' },
    // Doing two things at once: not しかしながら (しか + しながら) or 生まれながら (by birth).
    detect: { sequence: ['@ながら: while …ing&!生まれる'], notAfter: ['しか'] },
    search: ['ながら'],
  }),
  p({
    id: 'tari',
    level: 4,
    group: 'Linking actions',
    title: '〜たり〜たりする — things like',
    meaning: 'do things like A and B',
    formation: 'た-form + り … た-form + り + する',
    note: 'Gives examples of actions, not a full list.',
    example: { ja: '週末[しゅうまつ]は本[ほん]を読[よ]んだり、映画[えいが]を見[み]たりします。', en: 'On weekends I do things like reading and watching movies.' },
    detect: { steps: ['たり: things like …ing'] },
    search: ['たり', 'だり'],
  }),
  p({
    id: 'naide',
    level: 4,
    group: 'Linking actions',
    title: '〜ないで — without …ing',
    meaning: 'without doing …; not … and instead …',
    formation: 'ない-form + で',
    note: 'Says what you leave out while you do the next thing: 食[た]べないで寝[ね]る (go to sleep without eating).',
    example: { ja: '砂糖[さとう]を入[い]れないで、コーヒーを飲[の]みます。', en: 'I drink coffee without adding sugar.' },
    // Not ないでください / ないでくれ / ないでね (a request, other patterns), a sentence that ends on ないで, or 〜ていないで (stop …ing).
    detect: {
      sequence: ['@Negative&%anyverb&!@ている: is …ing / has …|@てる: is …ing (casual ている)', 'で'],
      notBefore: ['ください', '下さい', 'くれ', 'くれる', 'くれない', 'ちょうだい', 'もらう', 'もらえる', 'もらえない', 'もらえます', 'もらいたい', 'よ', 'ね', 'ほしい', '欲しい', 'いる', 'おく', 'おこう', 'おくれ'],
      notFinal: true,
    },
    search: ['ないで'],
  }),
  p({
    id: 'te-mo-ii',
    level: 4,
    group: 'Permission and obligation',
    title: '〜てもいい — may',
    meaning: 'it’s OK to …, may I …?',
    formation: 'て-form + もいい',
    note: 'As a question it asks permission: 〜てもいいですか.',
    example: { ja: 'このペンを使[つか]ってもいいですか。', en: 'May I use this pen?' },
    detect: { steps: ['てもいい: may …'] },
    search: ['てもいい', 'でもいい'],
  }),
  p({
    id: 'te-wa-ikenai',
    level: 4,
    group: 'Permission and obligation',
    title: '〜てはいけない — must not',
    meaning: 'you must not …',
    formation: 'て-form + はいけない',
    note: 'Prohibition. Casual: 〜ちゃだめ.',
    example: { ja: 'ここで写真[しゃしん]を撮[と]ってはいけません。', en: 'You must not take photos here.' },
    detect: { steps: ['てはいけない: must not …'] },
    search: ['てはいけ', 'ではいけ'],
  }),
  p({
    id: 'nakereba',
    level: 4,
    group: 'Permission and obligation',
    title: '〜なければならない — must',
    meaning: 'have to …',
    formation: 'ない-form without い + ければならない (also なければいけない, なくてはいけない)',
    note: 'Casual: 〜なきゃ, 〜なくちゃ.',
    example: { ja: '早[はや]く起[お]きなければなりません。', en: 'I have to get up early.' },
    // The past is split: しなければ + ならなかった.
    detect: { steps: ['なければならない: must', 'なきゃ: must (casual)', 'なくちゃ: must (casual)'], sequence: ['@Negative&@ば: if', 'なる|成る|いける|いけない'] },
    search: ['なければ', 'なくては', 'なきゃ', 'なくちゃ'],
  }),
  p({
    id: 'potential',
    level: 4,
    group: 'Verb forms',
    title: 'Potential form — can',
    meaning: 'can …, be able to …',
    formation: 'u-verb: 書[か]く → 書[か]ける; ru-verb: 食[た]べる → 食[た]べられる; する → できる; 来[く]る → 来[こ]られる',
    note: 'The object often takes が instead of を: 日本語[にほんご]が話[はな]せる. Also: dictionary form + ことができる.',
    example: { ja: '日本語[にほんご]が少[すこ]し話[はな]せます。', en: 'I can speak a little Japanese.' },
    detect: { steps: ['Potential (can)', 'Potential / passive', 'Potential (can, ら dropped)'], words: ['出来る', 'できる'] },
    search: ['れる', 'れま', 'れな', 'える', 'ける', 'せる', 'てる', 'める', 'できる', 'でき', 'ねる', 'げる'],
  }),
  p({
    id: 'koto-ga-dekiru',
    level: 4,
    group: 'Verb forms',
    title: '〜ことができる — can',
    meaning: 'be able to …',
    formation: 'dictionary form + ことができる',
    note: 'More formal than the potential form.',
    example: { ja: 'ピアノを弾[ひ]くことができます。', en: 'I can play the piano.' },
    detect: { words: ['事が出来る', 'ことができる', '事ができる'], sequence: ['こと', 'が', 'できる'] },
    search: ['ことができ', 'ことが出来', '事が出来'],
  }),
  p({
    id: 'koto-ga-aru',
    level: 4,
    group: 'Verb forms',
    title: '〜たことがある — have done before',
    meaning: 'have the experience of …',
    formation: 'た-form + ことがある',
    note: 'Talks about experience. Present tense + ことがある means "sometimes …".',
    example: { ja: '日本[にほん]へ行[い]ったことがありますか。', en: 'Have you ever been to Japan?' },
    // In speech が is dropped: 見たことない, 行ったことある (docs/breakdown.md 7.5).
    detect: { words: ['事がある', 'ことがある'], sequence: ['こと', 'が', 'ある'], orSequence: ['@Past', 'こと|事', 'ある|有る|無い|ない|@Negative'], notAfter: ['たい'] },
    search: ['ことがあ', '事があ', 'たことな', 'だことな', 'たことあ', 'だことあ', 'た事な', 'た事あ'],
  }),
  p({
    id: 'volitional',
    level: 4,
    group: 'Verb forms',
    title: 'Volitional — let’s, I’ll',
    meaning: 'let’s … / I think I’ll …',
    formation: 'u-verb: 行[い]く → 行[い]こう; ru-verb: 食[た]べる → 食[た]べよう; する → しよう; 来[く]る → 来[こ]よう',
    note: 'Plain form of 〜ましょう. With と思[おも]う: 〜ようと思[おも]う (I am thinking of …).',
    example: { ja: '一緒[いっしょ]に帰[かえ]ろう。', en: 'Let’s go home together.' },
    detect: { steps: ["Let's / I'll"] },
    search: ['よう', 'ろう', 'こう', 'そう', 'とう', 'のう', 'ぼう', 'もう', 'おう', 'ごう'],
  }),
  p({
    id: 'tara',
    level: 4,
    group: 'Conditionals',
    title: '〜たら — if / when',
    meaning: 'if …, when …',
    formation: 'た-form + ら',
    note: 'The most common "if". Also "after": 家[いえ]に帰[かえ]ったら電話[でんわ]する (when I get home I’ll call).',
    example: { ja: '雨[あめ]が降[ふ]ったら、家[いえ]にいます。', en: 'If it rains, I’ll stay home.' },
    detect: { steps: ['たら: if / when'] },
    search: ['たら', 'だら'],
  }),
  p({
    id: 'ba',
    level: 4,
    group: 'Conditionals',
    title: '〜ば — if',
    meaning: 'if …',
    formation: 'u-verb: 行[い]く → 行[い]けば; ru-verb: 食[た]べれば; い-adj: 高[たか]ければ',
    note: 'Focuses on the condition. 〜ばよかった: I should have ….',
    example: { ja: 'もっと勉強[べんきょう]すればよかった。', en: 'I should have studied more.' },
    // ば said fast: 見りゃ, 言やあ.
    detect: { steps: ['ば: if', 'りゃ: if (casual れば)', 'りゃあ: if (casual れば)', 'や: if (casual えば)', 'やあ: if (casual えば)'] },
    search: ['ば', 'りゃ', 'やあ'],
  }),
  p({
    id: 'nara',
    level: 4,
    group: 'Conditionals',
    title: '〜なら — if it’s …',
    meaning: 'if (that’s the case)',
    formation: 'noun / plain form + なら',
    note: 'Takes up what someone said: 日本[にほん]に行[い]くなら、京都[きょうと]がいい (if you’re going to Japan, Kyoto is good).',
    example: { ja: '日本[にほん]に行[い]くなら、京都[きょうと]がいいですよ。', en: 'If you go to Japan, Kyoto is nice.' },
    detect: { grammar: ['なら'], steps: ['なら: if'] },
    search: ['なら'],
  }),
  p({
    id: 'te-shimau',
    level: 4,
    group: 'て-form',
    title: '〜てしまう — completely, regrettably',
    meaning: 'end up …, finish …',
    formation: 'て-form + しまう (casual 〜ちゃう)',
    note: 'Completion (全部[ぜんぶ]食[た]べてしまった) or regret (財布[さいふ]を忘[わす]れてしまった).',
    example: { ja: '電車[でんしゃ]に乗[の]り遅[おく]れてしまいました。', en: 'I missed the train.' },
    detect: { steps: ['てしまう: completely / regrettably', 'ちゃう: completely (casual てしまう)', 'ちまう: completely (rough てしまう)'] },
    search: ['てしま', 'でしま', 'ちゃ', 'じゃっ', 'じゃう', 'ちま', 'じまう', 'じまっ', 'じまえ'],
  }),
  p({
    id: 'te-miru',
    level: 4,
    group: 'て-form',
    title: '〜てみる — try',
    meaning: 'try … (and see)',
    formation: 'て-form + みる',
    note: 'Doing something to see how it is: 食[た]べてみる (try eating it).',
    example: { ja: 'この料理[りょうり]を食[た]べてみてください。', en: 'Please try this dish.' },
    detect: { steps: ['てみる: try …ing'] },
    search: ['てみ', 'でみ'],
  }),
  p({
    id: 'te-oku',
    level: 4,
    group: 'て-form',
    title: '〜ておく — in advance',
    meaning: 'do … beforehand / leave as is',
    formation: 'て-form + おく (casual 〜とく)',
    note: 'Preparing for later: ホテルを予約[よやく]しておく.',
    example: { ja: '旅行[りょこう]の前[まえ]にホテルを予約[よやく]しておきます。', en: 'I’ll book a hotel before the trip.' },
    detect: { steps: ['ておく: in advance', 'とく: in advance (casual ておく)'] },
    search: ['てお', 'でお', 'とく', 'どく', 'とい', 'どい'],
  }),
  p({
    id: 'te-aru',
    level: 4,
    group: 'て-form',
    title: '〜てある — has been done',
    meaning: 'something was done (and stays so)',
    formation: 'transitive verb て-form + ある',
    note: 'The result of someone’s action: 窓[まど]が開[あ]けてある (the window has been opened). Compare 開[ひら]いている.',
    example: { ja: '壁[かべ]に地図[ちず]が貼[は]ってあります。', en: 'A map has been put up on the wall.' },
    detect: { steps: ['てある: has been done'] },
    search: ['てあ', 'であ'],
  }),
  p({
    id: 'giving',
    level: 4,
    group: 'Giving and receiving',
    title: 'あげる / くれる / もらう',
    meaning: 'give / give (to me) / receive',
    formation: 'A は B に X をあげる; A は私[わたし]に X をくれる; 私[わたし]は A に X をもらう',
    note: 'あげる: giving away from me (or my side); くれる: giving to me or my side; もらう: receiving.',
    example: { ja: '母[はは]に花[はな]をあげました。', en: 'I gave my mother flowers.' },
    detect: { words: ['上げる', 'あげる', '呉れる', 'くれる', '貰う', 'もらう'] },
    search: ['あげ', 'くれ', 'もら', '上げ', '貰'],
  }),
  p({
    id: 'te-giving',
    level: 4,
    group: 'Giving and receiving',
    title: '〜てあげる / 〜てくれる / 〜てもらう',
    meaning: 'do a favour / someone does it for me / have someone do it',
    formation: 'て-form + あげる / くれる / もらう',
    note: 'Shows who benefits. 〜てくれませんか and 〜てもらえませんか are polite requests.',
    example: { ja: '母[はは]に料理[りょうり]を教[おし]えてもらいました。', en: 'My mother taught me to cook (for my benefit).' },
    detect: { steps: ['てあげる: … for someone', 'てくれる: someone … for me', 'てもらう: have someone …'] },
    search: ['てあげ', 'てくれ', 'てもら', 'であげ', 'でくれ', 'でもら'],
  }),
  p({
    id: 'sou-looks',
    level: 4,
    group: 'Appearance and guesses',
    title: '〜そう — looks like',
    meaning: 'looks …, seems about to …',
    formation: 'ます-stem / adjective stem + そう (高[たか]そう, 降[ふ]りそう; いい → よさそう)',
    note: 'Based on what you see. Different from plain form + そうだ (I hear that …).',
    example: { ja: '雪[ゆき]が降[ふ]りそうだ。', en: 'It looks like it’s going to snow.' },
    // Not したそうだ (the past + hearsay is parsed as たい + そう), 探し出そうとした (volitional 出そう) or かわいそう.
    detect: { sequence: ['@そう: looks|@そう: looks like it will&!@Want to&!かわいそう|可哀想'], notBefore: ['と', 'とした', 'とする', 'としない', 'としている', 'としていた', 'とします', 'としました'] },
    search: ['そう'],
  }),
  p({
    id: 'deshou',
    level: 4,
    group: 'Appearance and guesses',
    title: '〜でしょう / 〜だろう — probably',
    meaning: 'probably …, … right?',
    formation: 'plain form / noun + でしょう (polite), だろう (plain)',
    note: 'A guess, or seeking agreement with a rising tone (close people only). 〜てもいいでしょうか asks permission politely.',
    example: { ja: '明日[あした]は晴[は]れるでしょう。', en: 'It will probably be sunny tomorrow.' },
    // でしょうか is a dictionary word of its own in the breakdown.
    // 分かったろ: the past's own ろう, clipped (casual ただろう).
    detect: { grammar: ['でしょう', 'だろう'], words: ['でしょうか'], steps: ['たろう: probably …, right? (casual ただろう)'] },
    search: ['でしょう', 'だろう', 'たろ', 'だろ'],
  }),
  p({
    id: 'kamoshirenai',
    level: 4,
    group: 'Appearance and guesses',
    title: '〜かもしれない — might',
    meaning: 'maybe, might …',
    formation: 'plain form / noun + かもしれない (polite: かもしれません)',
    note: 'Less certain than でしょう.',
    example: { ja: '明日[あした]は雨[あめ]が降[ふ]るかもしれません。', en: 'It might rain tomorrow.' },
    detect: { words: ['かも知れない', 'かも知れません', 'かもしれない', 'かもしれません'], sequence: ['かも', '知れる'] },
    search: ['かもし', 'かも知'],
  }),
  p({
    id: 'sugiru',
    level: 4,
    group: 'Degree',
    title: '〜すぎる — too much',
    meaning: 'too …, … too much',
    formation: 'ます-stem / adjective stem + すぎる',
    note: '食[た]べすぎた (ate too much), 高[たか]すぎる (too expensive).',
    example: { ja: 'このかばんは高[たか]すぎます。', en: 'This bag is too expensive.' },
    detect: { steps: ['すぎる: too', 'すぎる: too much'] },
    search: ['すぎ', '過ぎ'],
  }),
  p({
    id: 'yasui-nikui',
    level: 4,
    group: 'Degree',
    title: '〜やすい / 〜にくい — easy / hard to',
    meaning: 'easy to … / hard to …',
    formation: 'ます-stem + やすい / にくい',
    note: 'They conjugate like い-adjectives: 読[よ]みやすくない.',
    example: { ja: 'この本[ほん]は読[よ]みやすいです。', en: 'This book is easy to read.' },
    detect: { steps: ['やすい: easy to', 'にくい: hard to'] },
    search: ['やす', 'にく'],
  }),
  p({
    id: 'hou-ga-ii',
    level: 4,
    group: 'Advice',
    title: '〜ほうがいい — had better',
    meaning: 'you should …',
    formation: 'た-form + ほうがいい; ない-form + ほうがいい',
    note: 'Advice. The past tense is usual for doing something: 寝[ね]たほうがいい.',
    example: { ja: '早[はや]く寝[ね]たほうがいいですよ。', en: 'You’d better go to bed early.' },
    detect: { sequence: ['ほう', 'が', 'いい'], words: ['方がいい', '方が良い'] },
    search: ['ほうがい', '方がい', '方が良', 'ほうが良'],
  }),
  p({
    id: 'tara-ba-ii',
    level: 4,
    group: 'Advice',
    title: '〜たらいいですか — what should I do?',
    meaning: 'what should I do? how should I …?',
    formation: 'question word + た-form + ら + いいですか (rules, customs: ば-form + いいですか)',
    note: 'Asks for advice on a means or a way: 何時[なんじ]に出[で]たらいいですか. For rules and customs: どこに置[お]けばいいですか.',
    example: { ja: '駅[えき]までどうやって行[い]ったらいいですか。', en: 'How should I get to the station?' },
    // A question word first: 治ったらいいのに and さえすればいい are wishes and "all you need", not this.
    detect: { sequence: ['@たら: if / when|@ば: if', 'いい|よい|良い'], afterQuestionWord: true },
    search: ['たらいい', 'たら良い', 'たらよい', 'ばいい', 'ば良い', 'ばよい'],
  }),
  p({
    id: 'tsumori',
    level: 4,
    group: 'Plans',
    title: '〜つもり — intend to',
    meaning: 'plan to …',
    formation: 'dictionary form / ない-form + つもりだ',
    note: 'A firm intention. 〜予定[よてい]だ is for scheduled plans.',
    example: { ja: '来年[らいねん]日本[にほん]に行[い]くつもりです。', en: 'I intend to go to Japan next year.' },
    detect: { words: ['積もり', 'つもり'] },
    search: ['つもり', '積もり'],
  }),
  p({
    id: 'n-desu',
    level: 4,
    group: 'Sentence basics',
    title: '〜んです — explaining',
    meaning: 'it’s that …, you see',
    formation: 'plain form + んです (な-adj / noun + なんです)',
    note: 'Gives or asks for an explanation: どうしたんですか (what happened?).',
    example: { ja: '頭[あたま]が痛[いた]いんです。', en: 'I have a headache (that’s why).' },
    detect: { grammar: ['んです', 'のです', 'んだ', 'のだ'] },
    search: ['んで', 'のです', 'んだ', 'のだ'],
  }),
  p({
    id: 'you-ni-naru',
    level: 4,
    group: 'Change',
    title: '〜ようになる — come to',
    meaning: 'reach the point where …',
    formation: 'dictionary form / potential form + ようになる',
    note: 'A change in ability or habit: 泳[およ]げるようになった (I learned to swim).',
    example: { ja: '日本語[にほんご]が話[はな]せるようになりました。', en: 'I have become able to speak Japanese.' },
    detect: { sequence: ['よう', 'に', 'なる'], words: ['様になる', 'ようになる'] },
    search: ['ようにな', '様にな'],
  }),
  p({
    id: 'koto-ni-suru',
    level: 4,
    group: 'Change',
    title: '〜ことにする — decide to',
    meaning: 'decide to …',
    formation: 'dictionary form / ない-form + ことにする',
    note: '〜ことになる: it has been decided (by others).',
    example: { ja: '毎日[まいにち]走[はし]ることにしました。', en: 'I decided to run every day.' },
    detect: { sequence: ['こと', 'に', 'する'], words: ['事にする', 'ことにする'] },
    search: ['ことにし', 'ことにす', '事にす', '事にし'],
  }),
  p({
    id: 'naru',
    level: 4,
    group: 'Change',
    title: '〜くなる / 〜になる — become',
    meaning: 'become …, get …',
    formation: 'い-adj: 高[たか]い → 高[たか]くなる; な-adj / noun + になる',
    note: '暗[くら]くなった (it got dark), 先生[せんせい]になりたい (I want to become a teacher).',
    example: { ja: '寒[さむ]くなりました。', en: 'It has become cold.' },
    detect: { steps: ['Becomes'], sequence: ['に', 'なる'] },
    search: ['くな', 'にな'],
  }),
  p({
    id: 'passive',
    level: 4,
    group: 'Voice',
    title: 'Passive — is done (to)',
    meaning: 'be …ed (by someone)',
    formation: 'u-verb: 書[か]く → 書[か]かれる; ru-verb: 食[た]べられる; する → される; 来[く]る → 来[こ]られる',
    note: 'The doer takes に. Also the "suffering" passive: 雨[あめ]に降[ふ]られた (I got rained on).',
    example: { ja: '先生[せんせい]に褒[ほ]められました。', en: 'I was praised by the teacher.' },
    // Honorific される (何泊されますか) takes the same form as the passive of a する-verb: the polite ones are left out.
    detect: { steps: ['Passive', 'Potential / passive'], except: 'する&@Polite' },
    search: ['れる', 'れた', 'れま', 'れて'],
  }),
  p({
    id: 'causative',
    level: 4,
    group: 'Voice',
    title: 'Causative — make, let',
    meaning: 'make / let someone …',
    formation: 'u-verb: 書[か]く → 書[か]かせる; ru-verb: 食[た]べさせる; する → させる; 来[く]る → 来[こ]させる',
    note: 'The person made to act takes に (or を). 〜させてください: please let me ….',
    example: { ja: '子供[こども]に野菜[やさい]を食[た]べさせます。', en: 'I make my child eat vegetables.' },
    detect: { steps: ['Causative (make / let)'] },
    search: ['せる', 'せた', 'せま', 'せて', 'させ'],
  }),
  p({
    id: 'command',
    level: 4,
    group: 'Voice',
    title: 'Command form',
    meaning: 'do it! (blunt)',
    formation: 'u-verb: 行[い]く → 行[い]け; ru-verb: 食[た]べろ; する → しろ; 来[く]る → 来[こ]い',
    note: 'Rough and direct: signs, sports, angry speech. Polite: 〜なさい, 〜てください.',
    example: { ja: '早[はや]く起[お]きろ。', en: 'Get up already!' },
    // A bare command ends the clause (聞け。 しろよ。 やめろと言った); a stem before more words is 立て札, かけ忘れた. あれ is that, not ある.
    detect: { steps: ['なさい: do … (instruction)'], sequence: ['@Command&!あれ'], onlyBefore: ['%end', 'よ', 'ね', 'ぞ', 'ぜ', 'な', 'さ', 'や', 'と', 'って'] },
    search: ['ろ', 'け', 'え', 'せ', 'て', 'ね', 'べ', 'め', 'れ', 'げ', 'い', 'なさい'],
  }),

  // ── N3 ───────────────────────────────────────────────────────────────────
  p({
    id: 'causative-passive',
    level: 3,
    group: 'Voice',
    title: 'Causative passive — be made to',
    meaning: 'be made to … (against one’s will)',
    formation: '書[か]かされる / 書[か]かせられる; 食[た]べさせられる; させられる',
    note: 'Combines causative and passive: someone made me do it.',
    example: { ja: '先生[せんせい]に名前[なまえ]を書[か]かされた。', en: 'I was made to write my name by the teacher.' },
    detect: { steps: ['Made to (causative passive)'] },
    search: ['される', 'された', 'させられ', 'かされ', 'まされ', 'らされ', 'たされ', 'わされ'],
  }),
  p({
    id: 'zuni',
    level: 3,
    group: 'Linking actions',
    title: '〜ずに — without',
    meaning: 'without …ing',
    formation: 'ない-form without ない + ずに (する → せずに)',
    note: 'Written and formal version of 〜ないで.',
    example: { ja: '朝[あさ]ご飯[はん]を食[た]べずに出[で]かけた。', en: 'I went out without eating breakfast.' },
    detect: { steps: ['ずに: without …ing', 'ず: not (written style)'] },
    search: ['ずに', 'ず'],
  }),
  p({
    id: 'temo',
    level: 3,
    group: 'Reasons and contrast',
    title: '〜ても — even if',
    meaning: 'even if …, even though …',
    formation: 'て-form + も (い-adj: 高[たか]くても; noun: 雨[あめ]でも)',
    note: 'With question words: 何[なに]を食[た]べても (whatever I eat).',
    example: { ja: '雨[あめ]が降[ふ]っても行[い]きます。', en: 'I’ll go even if it rains.' },
// としても after a noun is "as" (教師としても作家としても), and またしても is "yet again": neither is "even if".
    detect: { sequence: ['@ても: even if …&!=としても'], orSequence: ['%plain|@だ: is|だ|である', '=としても'], notAfter: ['又', 'また'] },
    search: ['ても', 'でも'],
  }),
  p({
    id: 'noni',
    level: 3,
    group: 'Reasons and contrast',
    title: '〜のに — even though',
    meaning: 'although … (with surprise or regret)',
    formation: 'plain form + のに (な-adj / noun + なのに)',
    note: 'Shows that the result is unexpected or disappointing.',
    example: { ja: '勉強[べんきょう]したのに、試験[しけん]に落[お]ちた。', en: 'Even though I studied, I failed the exam.' },
    // Not after a verb in its dictionary form: 作るのに使われる, 見るのに苦労した are "for / in doing" (の + に), not "although".
    detect: { sequence: ['%grammar&のに'], notAfter: ['%dict'], notBefore: ['気づく', '気付く', '役立つ', '苦労する', '慣れる', '驚く'] }, // 気づいたのに is noticing (の + に)
    search: ['のに'],
  }),
  p({
    id: 'tame-ni',
    level: 3,
    group: 'Plans',
    title: '〜ために — in order to',
    meaning: 'for the purpose of …',
    formation: 'dictionary form / noun + の + ために',
    note: 'Only with what you do on purpose; with a state or a potential use ように.',
    example: { ja: '試験[しけん]に合格[ごうかく]するために毎日[まいにち]練習[れんしゅう]している。', en: 'I practise every day to pass the exam.' },
    detect: { words: ['為に', 'ために', '為'] },
    search: ['ため', '為'],
  }),
  // ── Spoken and song Japanese (spike S6) ──────────────────────────────────
  p({
    id: 'te-kuru',
    level: 4,
    group: 'て-form',
    title: '〜てくる — … and come',
    meaning: 'do … and come (here); start to …',
    formation: 'て-form + くる',
    note: 'The action happens, then the person comes here: 忘[わす]れてきた = forgot it and came = left it behind. With a change: it has started (寒[さむ]くなってきた = it has got colder).',
    example: { ja: '財布[さいふ]を家[いえ]に忘[わす]れてきた。', en: 'I left my wallet at home.' },
    detect: { steps: ['てくる: … and come / starts to'] },
    search: ['てくる', 'てきた', 'てきて'],
  }),
  p({
    id: 'te-iku',
    level: 4,
    group: 'て-form',
    title: '〜ていく — … and go',
    meaning: 'do … and go; goes on …ing',
    formation: 'て-form + いく (ゆく in songs and writing)',
    note: 'Movement away, or a change that goes on from now: 消[き]えていく = fades away. ゆく is the same verb as いく, older and softer, common in songs.',
    example: { ja: '鳥[とり]が遠[とお]くへ飛[と]んでいく。', en: 'The bird flies off into the distance.' },
    detect: { steps: ['ていく: … and go / goes on'] },
    search: ['ていく', 'ていった', 'てゆく'],
  }),
  p({
    id: 'nu-negative',
    level: 3,
    group: 'Verb forms',
    title: '〜ぬ — not (older style)',
    meaning: 'not …; does not …',
    formation: 'ない-form without ない + ぬ (知[し]らない → 知[し]らぬ, する → せぬ)',
    note: 'The old negative, the same as ない. It is common in songs, set phrases and period dramas: 知[し]らぬ = 知[し]らない, 言[い]えぬ = 言[い]えない. The ん of わからん, 知[し]らん is the same ぬ, softened.',
    example: { ja: '誰[だれ]も知[し]らぬ道[みち]を行[ゆ]く。', en: 'I walk a road no one knows.' },
    detect: { steps: ['ぬ: not (older style, songs)'] },
    search: ['ぬ'],
  }),
  p({
    id: 'wake-janai',
    level: 3,
    group: 'Reasons and contrast',
    title: '〜わけじゃない — it’s not that …',
    meaning: 'it’s not (exactly) that …',
    formation: 'plain form (noun / な-adjective + な) + わけじゃない / わけではない',
    note: 'Denies a conclusion the listener might draw, softly: 行[い]きたくないわけじゃない = it’s not that I don’t want to go (but …).',
    example: { ja: '嫌[きら]いなわけじゃない。', en: 'It’s not that I dislike it.' },
    detect: { words: ['訳じゃない', 'わけじゃない', '訳ではない', 'わけではない', '訳でもない'] },
    search: ['わけじゃ', 'わけでは', '訳じゃ', '訳では'],
  }),
  p({
    id: 'nante',
    level: 3,
    group: 'Appearance and guesses',
    title: '〜なんて — to think that …',
    meaning: 'to think that …! / things like …',
    formation: 'plain form / noun + なんて',
    note: 'Surprise or disbelief at what came before (often with まさか): あいつが犯人[はんにん]だったなんて = to think he was the culprit! After a noun it can make light of it: 勉強[べんきょう]なんて = studying and such.',
    example: { ja: 'まさか彼[かれ]が来[く]るなんて。', en: 'To think that he would come!' },
    detect: { words: ['なんて', '何て'] },
    search: ['なんて'],
  }),
  p({
    id: 'mama',
    level: 3,
    group: 'Linking actions',
    title: '〜まま — still, as it is',
    meaning: 'with … still so, (left) as it is',
    formation: 'past form / ない form / noun + の + まま',
    note: 'Something stays the same while the rest happens: 想[おも]いを抱[いだ]いたまま = still holding the feelings. 靴[くつ]を履[は]いたまま = with your shoes still on.',
    example: { ja: '電気[でんき]をつけたまま寝[ね]た。', en: 'I fell asleep with the light still on.' },
    detect: { words: ['まま', '儘'] },
    search: ['まま'],
  }),
  p({
    id: 'no-you-ni',
    level: 4,
    group: 'Appearance and guesses',
    title: '〜のように — like …',
    meaning: 'like …, the way … does',
    formation: 'noun + のように (+ verb) / noun + のような (+ noun)',
    note: 'A comparison: 花[はな]のように笑[わら]う = smile like a flower. のような comes before a noun: 夢[ゆめ]のような話[はなし] = a story like a dream.',
    example: { ja: '魚[さかな]のように泳[およ]ぐ。', en: 'He swims like a fish.' },
    detect: { words: ['のように', 'のような'] },
    search: ['のように', 'のような'],
  }),
  p({
    id: 'bun-dake',
    level: 3,
    group: 'Degree',
    title: '〜分だけ / 数だけ — as much as …',
    meaning: 'as much as … / as many as …',
    formation: 'verb (past) + 分[ぶん]だけ; noun + の + 数[かず]だけ',
    note: 'One thing grows with the other: 泣[な]いた分[ぶん]だけ強[つよ]くなれる = you get stronger by as much as you cried. Here だけ is not "only".',
    example: { ja: '練習[れんしゅう]した分[ぶん]だけ上手[じょうず]になる。', en: 'You get better as much as you practise.' },
    detect: { sequence: ['分|数', 'だけ'] },
    search: ['分だけ', '数だけ'],
  }),
  p({
    id: 'dake-wa',
    level: 3,
    group: 'Particles',
    title: '〜だけは — … at least, … of all',
    meaning: 'this one, if nothing else',
    formation: 'noun + だけは',
    note: 'Singles one thing out from everything else: これだけは忘[わす]れないで = don’t forget this, at least. お前[まえ]だけは許[ゆる]さない = you, of all people, I won’t forgive.',
    example: { ja: 'これだけは忘[わす]れないで。', en: 'Don’t forget this, at least.' },
    detect: { sequence: ['=だけ', 'は'] }, // not 丈 (read だけ) in 丈は短め
    search: ['だけは'],
  }),

  // ── Added November 2026: the common patterns a course teaches that were missing ──
  p({
    id: 'no-nominal',
    level: 4,
    group: 'Sentence basics',
    title: '〜の — turning a verb into a noun',
    meaning: 'doing …, the act of …',
    formation: 'plain form + の + が / は / を',
    note: 'Lets a verb stand where a noun goes: 絵[え]を描[えが]くのが好[す]き (I like drawing), 鍵[かぎ]をかけるのを忘[わす]れた (I forgot to lock it).',
    example: { ja: '私[わたし]は絵[え]を描[か]くのが好[す]きです。', en: 'I like drawing.' },
    // A な-adjective before a noun counts too (大変[たいへん]なのは, 好[す]きなのは), and も (見[み]るのも好[す]き).
    detect: { sequence: ['%plain|@な: before a noun', 'の', 'が|は|を|も'] },
    search: ['のが', 'のは', 'のを'],
  }),
  p({
    id: 'wa-ga-adj',
    level: 4,
    group: 'Particles',
    title: 'AはBが〜 — about a part of A',
    meaning: 'A has a B that is …',
    formation: 'N1 は N2 が + い-adjective / な-adjective',
    note: 'N1 is the topic, N2 the part or feature you describe: 妹[いもうと]は目[め]が大[おお]きいです (my sister has big eyes).',
    example: { ja: '姉[あね]は髪[かみ]が長[なが]いです。', en: 'My older sister has long hair.' },
    // は + noun + が + an adjective that ends the clause. Not 好き / 上手 / ほしい (が marks what you like), ない / いい, or a clause inside another (彼は雨が降ると言った).
    detect: {
      sequence: ['=は', '%noun', '=が', '%anyadj&!好き|嫌い|好む|上手|下手|得意|苦手|ほしい|欲しい|怖い|恐い|いい|良い|よい|ない|無い|必要|大好き|大嫌い|可能|不可能|いや|嫌'],
      onlyAfter: ['%noun'],
      onlyBefore: ['%end', 'です', 'でした', 'だ', 'だった', 'ね', 'よ', 'よね', 'な', 'か', 'ですか', 'でしょう', 'だろう', 'の', 'のだ', 'んだ', 'んです', 'のです', 'ので', 'から', 'けど', 'けれど', 'が', 'し', 'て', 'で'],
    },
    search: ['は髪が', 'は背が', 'は目が', 'は手が', 'は足が', 'は耳が', 'は口が', 'は鼻が', 'は顔が', 'は頭が', 'は声が', 'は気が', 'は気分が', 'は機嫌が', 'は視力が', 'は文字が', 'は文法が', 'は雪が', 'は雨が', 'は空気が', 'は調子が', 'は値段が', 'は字が', 'は体が'],
  }),
  p({
    id: 'giving-polite',
    level: 4,
    group: 'Giving and receiving',
    title: 'いただく / くださる / 差し上げる — giving, politely',
    meaning: 'receive (humbly) / give me (honorific) / give (humbly)',
    formation: 'いただく for もらう, くださる for くれる, 差[さ]し上[あ]げる for あげる',
    note: 'The same giving and receiving, at another level, to a superior or someone you have just met: 先生[せんせい]に本[ほん]をいただいた, 先生[せんせい]が本[ほん]をくださった.',
    example: { ja: '先生[せんせい]に辞書[じしょ]をいただきました。', en: 'I received a dictionary from my teacher.' },
    // Not やる: far more often "do" (宿題やる) than "give".
    detect: { words: ['頂く', 'いただく', '戴く', '下さる', 'くださる', '差し上げる', 'さしあげる'] },
    search: ['いただ', '頂', 'くださ', '下さ', '差し上げ'],
  }),
  p({
    id: 'te-itadakemasenka',
    level: 3,
    group: 'Giving and receiving',
    title: '〜ていただけませんか — a very polite request',
    meaning: 'could you please …?',
    formation: 'て-form + いただけませんか / いただけますか',
    note: 'For people you don’t know well and for superiors; more respectful than 〜てもらえませんか.',
    example: { ja: '少[すこ]し待[ま]っていただけませんか。', en: 'Could you please wait a little?' },
    // With the morphological analysis (Onigi Reader) いただけません is 頂く + Potential, not the verb 頂ける.
    detect: {
      sequence: ['@て-form', '頂ける|いただける|戴ける&@Polite|@Polite negative', 'か|ですか|でしょうか'],
      orSequence: ['@て-form', '頂く|いただく|戴く&@Potential (can)|@Potential / passive&@Polite|@Polite negative', 'か|ですか|でしょうか'],
    },
    search: ['いただけ', '頂け', '戴け'],
  }),
  p({
    id: 'keigo-respectful',
    level: 3,
    group: 'Honorifics',
    title: 'お〜になる / いらっしゃる — respectful verbs',
    meaning: 'honorific forms for what the other person does',
    formation: 'お + ます-stem + になる; special verbs いらっしゃる, おっしゃる, 召[め]し上[あ]がる, ご覧[らん]になる, くださる, なさる',
    note: 'For superiors and people you have just met, and for someone who is not there; never about yourself.',
    example: { ja: '先生[せんせい]はもうお帰[かえ]りになりました。', en: 'The teacher has already gone home.' },
    // くださる stays with 〜てください / giving-polite. なされる (Potential) is "be done", not なさる.
    detect: {
      words: ['いらっしゃる', 'おっしゃる', '仰る', '召し上がる', 'なさる', 'ご存じ', 'ご存知', '御存じ', '御存知'],
      except: '@Potential (can)',
      sequence: ['=お|=ご|=御', '%any&!世話|話|姫様|得意先|幾ら|知り合い', 'に', 'なる|成る'],
      // The dictionary joins some of them (お帰り), and お金になる, お金持ちになる, おばあちゃんになる are not honorific: only these stems.
      orSequence: ['=お帰り|=お使い|=お持ち|=お読み|=お話し|=お待ち|=お書き|=お見え|=お戻り|=お聞き|=お乗り|=お座り|=お預け|=お出で|=お召し|=お揃い|=お急ぎ|=お入り|=お休み|=お立ち|=お取り|=お選び|=お決まり|=お渡し|=お着き|=お掛け|=お出かけ|=お越し|=お過ごし|=お飲み|=お食べ|=お会い|=お疲れ|=お亡くなり|=お困り|=お探し|=お変わり|=お忘れ|=お知り|=お尋ね|=お呼び|=お作り|=お泊まり|=お上がり|=お買い|=お見せ|=お買い上げ', 'に', 'なる|成る'],
    },
    search: ['いらっしゃ', 'おっしゃ', '仰', '召し上が', 'なさ', 'ご存じ', 'ご存知', 'ご覧に', 'お帰りに', 'お使いに', 'お持ちに', 'お読みに', 'お話しに', 'お待ちに', 'お書きに', 'お見えに', 'お戻りに', 'お聞きに', 'お乗りに', 'お座りに', 'お預けに'],
  }),
  p({
    id: 'keigo-humble',
    level: 3,
    group: 'Honorifics',
    title: 'お〜する / 申す / 参る — humble verbs',
    meaning: 'humble forms for your own actions',
    formation: 'お / ご + ます-stem + する (いたす more polite); special verbs 申[もう]す, 参[まい]る, 伺[うかが]う, 拝見[はいけん]する, いただく, 差[さ]し上[あ]げる, 存[ぞん]じる, おる',
    note: 'Shows respect to the listener by lowering your own action; never for the listener’s.',
    example: { ja: '荷物[にもつ]をお持[も]ちします。', en: 'I will carry your luggage.' },
    // いただく and 差し上げる are found by giving-polite. 申し分 / 申し開き (申し) and おられる (respectful) are not it.
    detect: {
      words: ['申す', '申し上げる', '拝見', '存じる', '存ずる', '伺う', 'いたす', '致す'],
      except: '=申し',
      sequence: ['=お|=ご|=御', '%any&!や|ど', 'する|いたす|致す'],
      orSequence: ['=おります|=おりました|=おりません|=おりませんでした|=参ります|=参りました|=参りません'],
    },
    search: ['いたし', '致し', '申し', '申す', '参りま', '伺', '拝見', '存じ', 'おります', 'おりま', 'お持ちし', 'お送りし', 'お待ちし', 'お会いし', 'お伝えし', 'お願いし'],
  }),
  p({
    id: 'te-kara',
    level: 5,
    group: 'Time',
    title: '〜てから — after …ing',
    meaning: 'after doing …, then …',
    formation: 'て-form + から',
    note: 'The first action is finished before the second starts: 手[て]を洗[あら]ってから食[た]べる. Also "since": 日本[にほん]に来[き]てから三年[さんねん] (three years since I came to Japan).',
    example: { ja: '宿題[しゅくだい]をしてから、遊[あそ]びます。', en: 'I’ll play after doing my homework.' },
    detect: { sequence: ['$て-form', 'から'] },
    search: ['てから', 'でから'],
  }),
  p({
    id: 'mae-ni',
    level: 5,
    group: 'Time',
    title: '〜前に — before',
    meaning: 'before …',
    formation: 'dictionary form + 前[まえ]に; noun + の + 前[まえ]に',
    note: 'The verb before 前[まえ]に stays in the dictionary form even when the sentence is in the past: 寝[ね]る前[まえ]に読[よ]んだ.',
    example: { ja: '寝[ね]る前[まえ]に歯[は]を磨[みが]きます。', en: 'I brush my teeth before going to bed.' },
    detect: { sequence: ['%plain', '前', 'に'] },
    search: ['前に', 'まえに'],
  }),
  p({
    id: 'ato-de',
    level: 5,
    group: 'Time',
    title: '〜後で — after',
    meaning: 'after …',
    formation: 'た-form + 後[あと]で; noun + の + 後[あと]で',
    note: 'The verb before 後[あと]で is in the た-form even for the future: 仕事[しごと]が終[お]わった後[あと]で行[い]く.',
    example: { ja: '仕事[しごと]が終[お]わった後[あと]で、飲[の]みに行[い]きます。', en: 'After work, I’ll go for a drink.' },
    detect: { sequence: ['@Past', '後', 'で'] },
    search: ['後で', 'あとで'],
  }),
  p({
    id: 'naide-kudasai',
    level: 5,
    group: 'Permission and obligation',
    title: '〜ないでください — please don’t',
    meaning: 'please don’t …',
    formation: 'ない-form + でください',
    note: 'A polite request not to do something. Among friends: 〜ないで.',
    example: { ja: 'ここで写真[しゃしん]を撮[と]らないでください。', en: 'Please don’t take photos here.' },
    detect: { sequence: ['@Negative', 'で', 'ください'], orSequence: ['@Negative', 'で', '下さい'] },
    search: ['ないでくだ', 'ないで下'],
  }),
  p({
    id: 'nakute-mo-ii',
    level: 4,
    group: 'Permission and obligation',
    title: '〜なくてもいい — don’t have to',
    meaning: 'you don’t have to …',
    formation: 'ない-form without い + くてもいい',
    note: 'The opposite of 〜なければならない. Casual: 〜なくていい.',
    example: { ja: '明日[あした]は来[こ]なくてもいいです。', en: 'You don’t have to come tomorrow.' },
    detect: { stepsAll: ['Negative', 'てもいい: may …'] },
    search: ['なくてもい', 'なくてもよ', 'なくても良'],
  }),
  p({
    id: 'to-omou',
    level: 4,
    group: 'Quoting',
    title: '〜と思う — I think',
    meaning: 'I think that …',
    formation: 'plain form + と思[おも]う (noun / な-adjective + だと思[おも]う)',
    note: 'Your own opinion or guess. For someone else: 〜と思[おも]っている. Casual: 〜って思[おも]う.',
    example: { ja: '明日[あした]は雨[あめ]が降[ふ]ると思[おも]います。', en: 'I think it will rain tomorrow.' },
    detect: { sequence: ['と', '思う'] },
    search: ['と思', 'とおも'],
  }),
  p({
    id: 'to-iu',
    level: 4,
    group: 'Quoting',
    title: '〜と言う — say that',
    meaning: 'say (that) …',
    formation: '「words」+ と言[い]う; plain form + と言[い]う',
    note: 'Quotes what someone said. Casual: 〜って.',
    example: { ja: '彼[かれ]は明日[あした]来[く]ると言[い]いました。', en: 'He said he would come tomorrow.' },
    detect: { sequence: ['と', '言う|いう'] },
    search: ['と言', 'とい'],
  }),
  p({
    id: 'to-iu-called',
    level: 4,
    group: 'Quoting',
    title: '〜という — called …, that …',
    meaning: 'called …; the (fact) that …',
    formation: 'noun + という + noun',
    note: 'Names something: 「さくら」という店[みせ] (a shop called Sakura). Also gives content: 来[く]るという話[はなし] (the story that he’s coming).',
    example: { ja: '「さくら」という店[みせ]を知[し]っていますか。', en: 'Do you know a shop called Sakura?' },
    // 何という驚き, いざという時 and a quote that ends the sentence (減ったという) are not "called" or "the fact that".
    detect: { sequence: ['!何|いざ', '=という|=と言う', '!%grammar'] },
    search: ['という', 'と言う'],
  }),
  p({
    id: 'tte',
    level: 3,
    group: 'Quoting',
    title: '〜って — casual quote',
    meaning: '(they) say …; as for …',
    formation: 'plain form / noun + って',
    note: 'The spoken と / という / と言[い]う. At the end: hearsay (来[く]るって = he says he’s coming). After a noun: the topic (日本語[にほんご]って難[むずか]しい).',
    example: { ja: '彼[かれ]、明日[あした]来[く]るって。', en: 'He says he’s coming tomorrow.' },
    detect: { grammar: ['って'] },
    search: ['って'],
  }),
  p({
    id: 'tokoro',
    level: 4,
    group: 'Time',
    title: '〜ところ — about to, in the middle of, just',
    meaning: 'just about to / in the middle of / just did',
    formation: 'dictionary form / 〜ている / た-form + ところだ',
    note: 'Where an action is in time: 出[で]かけるところ (about to go out), 食[た]べているところ (eating right now), 帰[かえ]ったところ (just got home).',
    example: { ja: '今[いま]、家[いえ]に帰[かえ]ったところだ。', en: 'I’ve just got home.' },
    // A place after the verb (行くところがない: nowhere to go) is the noun: が / を / も follow it, not だ.
    detect: { sequence: ['%verb', 'ところ|所'], notBefore: ['が', 'を', 'も'] },
    search: ['ところ'],
  }),
  p({
    id: 'bakari',
    level: 4,
    group: 'Degree',
    title: '〜ばかり — just, nothing but',
    meaning: 'just did / nothing but …',
    formation: 'た-form + ばかり; noun + ばかり; て-form + ばかりいる',
    note: 'After a past form: it has only just happened (it feels recent). After a noun: only that, and too much of it.',
    example: { ja: '日本[にほん]に来[き]たばかりです。', en: 'I’ve only just come to Japan.' },
    detect: { grammar: ['ばかり'] },
    search: ['ばかり'],
  }),
  p({
    id: 'hazu',
    level: 4,
    group: 'Appearance and guesses',
    title: '〜はず — should be, expected',
    meaning: 'it should be …, it’s expected that …',
    formation: 'plain form + はずだ (noun + のはず, な-adjective + なはず)',
    note: 'A conclusion from what you know: もう着[つ]いたはずだ.',
    example: { ja: '彼[かれ]はもう着[つ]いたはずです。', en: 'He should have arrived by now.' },
    // A noun after a plain form / の / な: はず inside はずむ / はずす / はずみ is not it.
    detect: { sequence: ['%plain|の|な|だ|だった', 'はず|筈'], notBefore: ['み', 'む'], words: ['はずがない', 'はずない', '筈がない'] },
    search: ['はず', '筈'],
  }),
  p({
    id: 'rashii',
    level: 4,
    group: 'Appearance and guesses',
    title: '〜らしい — I hear, it seems',
    meaning: 'it seems (from what I heard); typical of',
    formation: 'plain form / noun + らしい',
    note: 'Based on what you heard or read. After a noun it can also mean "typical of": 男[おとこ]らしい, 春[はる]らしい.',
    example: { ja: '明日[あした]は雨[あめ]らしい。', en: 'Apparently it’ll rain tomorrow.' },
    detect: { words: ['らしい'] },
    search: ['らしい', 'らしく', 'らしか'],
  }),
  p({
    id: 'mitai',
    level: 4,
    group: 'Appearance and guesses',
    title: '〜みたい — seems like, like',
    meaning: 'seems like …; like …',
    formation: 'plain form / noun + みたいだ (みたいな + noun, みたいに + verb)',
    note: 'The casual ようだ. 子供[こども]みたい = like a child. Not the same as 見[み]たい (want to see).',
    example: { ja: '彼[かれ]は子供[こども]みたいだ。', en: 'He’s like a child.' },
    detect: { words: ['みたい'] },
    search: ['みたい'],
  }),
  p({
    id: 'you-da',
    level: 4,
    group: 'Appearance and guesses',
    title: '〜ようだ — it seems',
    meaning: 'it seems that …, it looks as if …',
    formation: 'plain form + ようだ (noun + のようだ, な-adjective + なようだ)',
    note: 'A guess from what you notice yourself. More formal than みたい.',
    example: { ja: '誰[だれ]もいないようだ。', en: 'It seems nobody is here.' },
    // ようだ is often split in the breakdown: よう + だ / です / だった / ですか.
    detect: { words: ['ようだ', '様だ', 'ようです', '様です'], sequence: ['よう', 'だ|です|だった|でした|ですか|でしょう|だろう|ではない|ではなかった|じゃない'] },
    search: ['ようだ', 'ようです', '様だ', 'ようでし', 'ようでは', 'ようじゃ'],
  }),
  p({
    id: 'sou-hearsay',
    level: 4,
    group: 'Appearance and guesses',
    title: '〜そうだ — I hear that',
    meaning: 'I hear that …, they say …',
    formation: 'plain form + そうだ / そうです (noun + だそうだ)',
    note: 'Passes on what you heard. Not the そう of 降[ふ]りそう (looks like): that one comes after the ます-stem.',
    example: { ja: '明日[あした]は雨[あめ]だそうです。', en: 'I hear it’ll rain tomorrow.' },
    // したそうだ is parsed as たい + そう ("looks to want"): with the plain form + そう that is the hearsay.
    detect: { sequence: ['%plain|だ', 'そうです|そうだ|そう'], stepsAll: ['Want to', 'そう: looks'] },
    search: ['そうだ', 'そうです'],
  }),
  p({
    id: 'shika-nai',
    level: 4,
    group: 'Degree',
    title: '〜しか〜ない — only',
    meaning: 'only … (and no more)',
    formation: 'noun + しか + negative verb',
    note: 'Always with a negative verb, and stresses how little: 百[ひゃく]円[えん]しかない (I only have 100 yen). だけ is neutral.',
    example: { ja: '百円[ひゃくえん]しかありません。', en: 'I only have 100 yen.' },
    detect: { grammar: ['しか'] },
    search: ['しか'],
  }),
  p({
    id: 'you-ni',
    level: 4,
    group: 'Plans',
    title: '〜ように — so that',
    meaning: 'so that …, in order that …',
    formation: 'dictionary form / ない-form / potential + ように',
    note: 'A goal you can’t do directly: 忘[わす]れないように書[か]く (write it down so as not to forget). With an action you control: ために.',
    example: { ja: '忘[わす]れないようにメモします。', en: 'I’ll make a note so I don’t forget.' },
    // Purpose after a present or ない-form. A simile (うだるように暑い, 死んだように眠る) follows a past form or leads into an adjective.
    detect: { sequence: ['%plain&!@Past', 'ように|様に'], notBefore: ['なる', 'する', '%adj', '見える', '思える', '思われる'] },
    search: ['ように', '様に'],
  }),
  p({
    id: 'you-ni-suru',
    level: 4,
    group: 'Change',
    title: '〜ようにする — make sure to',
    meaning: 'try to …, make a point of …',
    formation: 'dictionary form / ない-form + ようにする',
    note: 'An effort or a habit: 野菜[やさい]を食[た]べるようにしている (I make a point of eating vegetables).',
    example: { ja: '毎日[まいにち]運動[うんどう]するようにしています。', en: 'I make a point of exercising every day.' },
    detect: { sequence: ['ように|様に', 'する'] },
    search: ['ようにし', 'ようにす', '様にし'],
  }),
  p({
    id: 'no-question',
    level: 4,
    group: 'Questions',
    title: 'の？ — a casual question',
    meaning: 'asks in plain speech, with a rising voice',
    formation: 'plain form + の？ (noun / な-adjective + なの？)',
    note: 'Friendly and a little curious, to people close to you: 行[い]くの？ (are you going?). Not used in polite speech.',
    example: { ja: '明日[あした]も行[い]くの？', en: 'Are you going tomorrow too?' },
    detect: { sequence: ['%plain|=な', '=の'], endQuestion: true },
    search: ['の？', 'の?'],
  }),
  p({
    id: 'ka-douka',
    level: 4,
    group: 'Quoting',
    title: '〜かどうか — whether or not',
    meaning: 'whether … (or not)',
    formation: 'plain form / noun + かどうか',
    note: 'An embedded yes-or-no question: 行[い]くかどうか分[わ]からない. With a question word, only か: いつ来[く]るか知[し]らない.',
    example: { ja: '彼[かれ]が来[く]るかどうか分[わ]かりません。', en: 'I don’t know whether he’ll come.' },
    detect: { sequence: ['か', 'どうか'], orSequence: ['かどうか'] }, // かどうか is one word now (a common one)
    search: ['かどうか'],
  }),
  p({
    id: 'hajimeru',
    level: 4,
    group: 'Linking actions',
    title: '〜始める / 〜終わる / 〜続ける — start, finish, keep …ing',
    meaning: 'start to / finish / keep on …',
    formation: 'ます-stem + 始[はじ]める / 出[だ]す / 終[お]わる / 続[つづ]ける',
    note: 'They make a compound verb: 降[ふ]り始[はじ]める (start to fall), 読[よ]み終[お]わる (finish reading), 歩[ある]き続[つづ]ける (keep walking), 泣[な]き出[だ]す (burst into tears).',
    example: { ja: '雨[あめ]が降[ふ]り始[はじ]めた。', en: 'It started to rain.' },
    detect: { sequence: ['@ます-stem', '始める|出す|終わる|終える|続ける'] },
    search: ['始め', '終わ', '続け', '出し', '出す'],
  }),
  p({
    id: 'shi',
    level: 4,
    group: 'Reasons and contrast',
    title: '〜し — and also (reasons)',
    meaning: 'and what’s more (giving reasons)',
    formation: 'plain form + し (polite form too)',
    note: 'Lists reasons or points: 安[やす]いし、近[ちか]いし、いい店[みせ]だ. A single し suggests there are more.',
    example: { ja: 'この店[みせ]は安[やす]いし、近[ちか]いし、便利[べんり]です。', en: 'This shop is cheap, close and handy.' },
    detect: {
      sequence: ['%grammar&し'],
      notBefore: ['も', 'が'], // 必ずしも, 出だしが
      // Only after a predicate or the copula (安いし, 上手だし, 行きますし): not わたし, 買い物をし, 大きくし, 気にし, 〜しい.
      onlyAfter: ['%plain', '@Polite', '@Polite negative', '@Polite past', '@Polite past negative', '@だ: is', '@Becomes', 'だ', 'です', 'でした', 'だった', 'ではない', 'ではなかった', 'じゃない', 'ない', 'ません', 'ました', 'ます', 'まい', 'だろう', 'でしょう', 'ようだ', 'なんだ', 'でなければならない'],
    },
    search: ['し、'],
  }),
  p({
    id: 'to-conditional',
    level: 4,
    group: 'Conditionals',
    title: '〜と — when, whenever (natural result)',
    meaning: 'when …, … then always …',
    formation: 'dictionary form / ない-form + と',
    note: 'What always or naturally follows: 春[はる]になると花[はな]が咲[さ]く, このボタンを押[お]すとドアが開[あ]く. Not for a request or wish after it (use たら).',
    example: { ja: 'このボタンを押[お]すと、ドアが開[あ]きます。', en: 'When you press this button, the door opens.' },
    detect: {
      // Not after a past form (発見したと習った), and not before a verb of saying or thinking (約束すると言った): that と quotes.
      sequence: ["%plain&!@Let's / I'll&!@Past", 'と'],
      notBefore: ['思う', '言う', 'いう', '考える', '聞く', '書く', '信じる', '感じる', '答える', '叫ぶ', '呼ぶ', '願う', '祈る', '決める', '悟る', '知る', '脅す', '分かる', '気付く', '主張する', '確信する', '予想する', '期待する', 'の', 'おり|とおり|通り', 'は', 'も', QUOTING, QUOTING_AFTER_PREDICATE],
      words: ['になると'],
      notFinal: true,
    },
    search: ['と、', 'ると', 'うと', 'くと', 'すと', 'いと'],
  }),
  p({
    id: 'koto-ni-naru',
    level: 4,
    group: 'Change',
    title: '〜ことになる — it has been decided',
    meaning: 'it has been decided that …, it turns out that …',
    formation: 'dictionary form / ない-form + ことになる',
    note: 'A decision made by others or by circumstances: 転勤[てんきん]することになった. 〜ことになっている: it is the rule.',
    example: { ja: '来月[らいげつ]転勤[てんきん]することになった。', en: 'It’s been decided I’ll be transferred next month.' },
    detect: { sequence: ['こと', 'に', 'なる'], words: ['事になる', 'ことになる'] },
    search: ['ことにな', '事にな'],
  }),
  p({
    id: 'te-hoshii',
    level: 4,
    group: 'Wishes',
    title: '〜てほしい — want someone to',
    meaning: 'I want (someone) to …',
    formation: 'person + に + て-form + ほしい',
    note: 'A wish about someone else’s action: 手伝[てつだ]ってほしい. Don’t: 〜ないでほしい.',
    example: { ja: '友達[ともだち]に手伝[てつだ]ってほしい。', en: 'I want my friend to help.' },
    // 欲しい in kanji is a word of its own after the て-form (渡して 欲しい).
    detect: { steps: ['てほしい: want someone to …'], sequence: ['@て-form', '欲しい|ほしい'] },
    search: ['てほし', 'でほし', 'て欲し', 'で欲し'],
  }),
  p({
    id: 'made-ni',
    level: 5,
    group: 'Time',
    title: '〜までに — by (a deadline)',
    meaning: 'by …, before …',
    formation: 'time / dictionary form + までに',
    note: 'A deadline for a one-time action: 五時[ごじ]までに来[き]て. まで is "until": the action goes on up to then.',
    example: { ja: '五時[ごじ]までに来[き]てください。', en: 'Please come by five.' },
    // ご参考までに, 完膚無きまでに, 〜までになった are "to the point of", not a deadline.
    detect: { sequence: ['までに'], notAfter: ['参考', 'ほど', '無い|無き'], notBefore: ['なる'] },
    search: ['までに'],
  }),
  p({
    id: 'toki',
    level: 5,
    group: 'Time',
    title: '〜とき — when',
    meaning: 'when …, at the time …',
    formation: 'plain form / noun + の + とき (な-adjective + なとき)',
    note: 'The tense before とき says the order: 日本[にほん]に行[い]くとき (on the way, before arriving), 日本[にほん]に行[い]ったとき (once there).',
    example: { ja: '子供[こども]のとき、よく川[かわ]で泳[およ]いだ。', en: 'When I was a child, I often swam in the river.' },
    detect: { sequence: ['%plain|の', 'とき|時'] },
    search: ['とき', 'の時', 'る時', 'た時', 'い時', 'な時'],
  }),
  // ── Added November 2026: the points of Minna no Nihongo I (2nd edition) the list was missing ──
  p({
    id: 'sou-desu-ka',
    level: 5,
    group: 'Sentence basics',
    title: 'そうですか / そうですね — I see, that’s right',
    meaning: 'oh, I see / yes, that’s so',
    formation: 'そうですか, そうですね',
    note: 'そうですか shows you have taken in new information; そうですね agrees, or buys a moment to think.',
    example: { ja: 'そうですか。知[し]りませんでした。', en: 'Is that so? I didn’t know.' },
    // With the analysis the breakdown reads the word そうです + か (docs/breakdown.md 6.5); mid-sentence そうですね is hearsay.
    detect: { sequence: ['そう|=そうです', 'ですか|ですね|=か|=ね'], orSequence: ['そうですか|そうですね'], notBefore: ['も'], atStart: true },
    search: ['そうですか', 'そうですね'],
  }),
  p({
    id: 'totemo-amari',
    level: 5,
    group: 'Degree',
    title: 'とても / あまり — very, not very',
    meaning: 'very / (not) much',
    formation: 'とても + adjective; あまり + negative',
    note: 'In this meaning あまり goes with a negative: あまり高[たか]くない (not very expensive). とても is plain "very".',
    example: { ja: 'この料理[りょうり]はあまり辛[から]くないです。', en: 'This dish is not very spicy.' },
    detect: { words: ['とても', 'あまり', '余り'] },
    search: ['とても', 'あまり', '余り'],
  }),
  p({
    id: 'doushite',
    level: 5,
    group: 'Reasons and contrast',
    title: 'どうして — why',
    meaning: 'why, how come',
    formation: 'どうして + sentence',
    note: 'Answer with から: どうして遅[おく]れましたか。— 電車[でんしゃ]が遅[おく]れたからです。 なぜ is the written version.',
    example: { ja: 'どうして遅[おく]れましたか。', en: 'Why were you late?' },
    detect: { words: ['どうして'] },
    search: ['どうして'],
  }),
  p({
    id: 'yoku-zenzen',
    level: 5,
    group: 'Degree',
    title: '少し / たくさん / 全然 — how much',
    meaning: 'a little / a lot / not at all',
    formation: '少[すこ]し, たくさん, だいたい, 全然[ぜんぜん] before the verb',
    note: '全然[ぜんぜん] and あまり go with a negative in the textbook (全然[ぜんぜん]分[わ]からない). たくさん goes before the verb (本[ほん]がたくさんある) or, with の, before a noun (たくさんの本[ほん]).',
    example: { ja: '日本語[にほんご]が少[すこ]し分[わ]かります。', en: 'I understand a little Japanese.' },
    detect: { words: ['少し', 'すこし', '沢山', 'たくさん', '大体', 'だいたい', '全然', 'ぜんぜん'] },
    search: ['少し', 'すこし', 'たくさん', '沢山', 'だいたい', '大体', '全然', 'ぜんぜん'],
  }),
  p({
    id: 'position-words',
    level: 5,
    group: 'Place and position',
    title: 'の上 / の中 / の前 — position words',
    meaning: 'on, in, in front of, next to …',
    formation: 'noun + の + 上[うえ] / 下[した] / 前[まえ] / 後[うし]ろ / 中[なか] / 外[そと] / 隣[となり] / 横[よこ] / 近[ちか]く / 間[あいだ]',
    note: 'The position word is a noun: 机[つくえ]の上[うえ]に本[ほん]がある. Add に for where something is, then ある or いる.',
    example: { ja: '机[つくえ]の上[うえ]に本[ほん]があります。', en: 'There is a book on the desk.' },
    detect: {
      sequence: ['の', '上|うえ|下|した|前|まえ|後ろ|うしろ|中|なか|外|そと|隣|となり|横|よこ|近く|ちかく|間|あいだ'],
    },
    search: ['の上', 'のうえ', 'の下', 'のした', 'の前', 'のまえ', 'の後ろ', 'のうしろ', 'の中', 'のなか', 'の外', 'のそと', 'の隣', 'のとなり', 'の横', 'のよこ', 'の近く', 'の間', 'のあいだ'],
  }),
  p({
    id: 'mou-mada',
    level: 5,
    group: 'Time',
    title: 'もう / まだ — already, still',
    meaning: 'already / not yet, still',
    formation: 'もう + 〜ました; まだ + 〜ていません',
    note: 'もう食[た]べましたか: have you eaten already? Answer はい、もう食[た]べました or いいえ、まだです.',
    example: { ja: 'もう昼[ひる]ご飯[はん]を食[た]べましたか。', en: 'Have you had lunch yet?' },
    detect: { words: ['もう', 'まだ'] },
    search: ['もう', 'まだ'],
  }),
  p({
    id: 'adj-no',
    level: 5,
    group: 'Sentence basics',
    title: 'い-adjective + の — "the … one"',
    meaning: 'the red one, the big one',
    formation: 'い-adjective + の (な-adjective + なの)',
    note: 'の stands for a noun already known: 赤[あか]いのをください (the red one, please). Use it for things; for a person say 人[ひと].',
    example: { ja: '赤[あか]いのをください。', en: 'The red one, please.' },
    detect: { sequence: ['%adj', 'の', 'が|は|を|です|に|も|で|だ'] },
    search: ['いのを', 'いのが', 'いのは', 'いのです', 'いのに', 'いのも', 'いので'],
  }),
  p({
    id: 'mashouka',
    level: 5,
    group: 'Verb forms',
    title: '〜ましょうか — shall I …?',
    meaning: 'shall I …? (an offer)',
    formation: 'ます-stem + ましょうか',
    note: 'Mostly offers help: 手伝[てつだ]いましょうか. Answer お願[ねが]いします (please) or 大丈夫[だいじょうぶ]です (no need).',
    example: { ja: '荷物[にもつ]を持[も]ちましょうか。', en: 'Shall I carry your bags?' },
    detect: { sequence: ["@Let's (polite)", 'か'] },
    search: ['ましょうか'],
  }),
  p({
    id: 'dou-yatte',
    level: 5,
    group: 'Sentence basics',
    title: 'どうやって — how (by what means or steps)',
    meaning: 'how, in what way',
    formation: 'どうやって + verb',
    note: 'Asks the way or the method. Answer with a means (電車[でんしゃ]で行[い]きます) or with the steps in order (電車[でんしゃ]に乗[の]って、次[つぎ]の駅[えき]で降[お]ります).',
    example: { ja: '駅[えき]へはどうやって行[い]きますか。', en: 'How do I get to the station?' },
    detect: { words: ['どうやって'], sequence: ['どう', 'やる|やって'] },
    search: ['どうやって'],
  }),
  p({
    id: 'nakanaka',
    level: 5,
    group: 'Degree',
    title: 'なかなか — not easily, quite',
    meaning: 'not readily (with a negative) / quite',
    formation: 'なかなか + negative',
    note: 'With a negative it means "doesn’t happen easily": なかなか眠[ねむ]れない. Without one it is "quite", mostly positive.',
    example: { ja: '日本語[にほんご]がなかなか上手[じょうず]になりません。', en: 'My Japanese isn’t getting better easily.' },
    detect: { words: ['なかなか', '中々'] },
    search: ['なかなか', '中々'],
  }),
  p({
    id: 'zehi',
    level: 5,
    group: 'Wishes',
    title: 'ぜひ — by all means',
    meaning: 'by all means, definitely',
    formation: 'ぜひ + 〜たい / 〜てください',
    note: 'Adds warmth to a wish or an invitation: ぜひ来[き]てください. Not used for plain facts.',
    example: { ja: 'ぜひ遊[あそ]びに来[き]てください。', en: 'Please do come and visit.' },
    // A longer neighbour can split it as ぜ + ひ (ぜひ遊びに).
    detect: { words: ['是非', 'ぜひ'], sequence: ['ぜ', 'ひ'] },
    search: ['是非', 'ぜひ'],
  }),
  p({
    id: 'demo-example',
    level: 5,
    group: 'Particles',
    title: '〜でも — or something, for example',
    meaning: 'something like …, for example …',
    formation: 'noun + でも',
    note: 'Offers a suggestion without insisting: お茶[ちゃ]でも飲[の]みませんか。 Not the "but" of でも at the start of a sentence.',
    example: { ja: 'お茶[ちゃ]でも飲[の]みませんか。', en: 'How about some tea or something?' },
    detect: { sequence: ['%noun&!何|なに|なん|誰|だれ|どなた|どこ|いつ|どれ|どちら|どっち', '=でも'] }, // 誰でも is "anyone"
    search: ['でも'],
  }),
  p({
    id: 'nai-to',
    level: 4,
    group: 'Permission and obligation',
    title: '〜ないと — I have to … (or else)',
    meaning: 'if I don’t …, (it’s bad); I must …',
    formation: 'ない-form + と (… いけない)',
    note: 'Often ends there: もう行[い]かないと。 The rest, いけない / だめ, is left out. Not 〜ないと思[おも]う.',
    example: { ja: 'もう行[い]かないと。', en: 'I have to be going now.' },
    detect: { sequence: ['@Negative', 'と'], notBefore: ['思う', '言う', 'いう', '考える'] },
    search: ['ないと'],
  }),
  p({
    id: 'noun-modification',
    level: 5,
    group: 'Sentence basics',
    title: 'Verb + noun — "the … that …"',
    meaning: 'the person who …, the book I …',
    formation: 'plain form + noun',
    note: 'The plain form goes right before the noun: 昨日[きのう]買[か]った本[ほん]. The doer takes が or の, not は: 私[わたし]が作[つく]った料理[りょうり].',
    example: { ja: '昨日[きのう]買[か]った本[ほん]はおもしろいです。', en: 'The book I bought yesterday is interesting.' },
    detect: { sequence: ['%verb', '%noun'] },
    search: ['る人', 'た人', 'る物', 'た物', 'る所', 'た所', 'る店', 'た店', 'る本', 'た本', 'る日', 'た日', 'ない人', 'ない物'],
  }),
  p({
    id: 'moshi',
    level: 5,
    group: 'Conditionals',
    title: 'もし — if',
    meaning: 'if, supposing',
    formation: 'もし + 〜たら / 〜ば',
    note: 'Makes it clear the case is only imagined; it adds nothing else: もし雨[あめ]が降[ふ]ったら、行[い]きません.',
    example: { ja: 'もし雨[あめ]が降[ふ]ったら、行[い]きません。', en: 'If it rains, I won’t go.' },
    detect: { words: ['若し', 'もし'] },
    search: ['もし', '若し'],
  }),
  // ── N5, from the learner's Minna no Nihongo I summaries (G5) ──────────────
  p({
    id: 'ka-alternative',
    level: 5,
    group: 'Questions',
    title: 'AですかBですか — A or B?',
    meaning: 'is it A or B? (a choice of two)',
    formation: 'A ですか、B ですか (or A ですか、それとも B ですか)',
    note: 'Two questions in one, ending in か both times. The answer is the option itself, not はい or いいえ.',
    example: { ja: 'お茶[ちゃ]ですか、コーヒーですか。', en: 'Is it tea or coffee?' },
    detect: { choice: true },
    search: ['ですか、', 'ますか、', 'でしたか、', 'ましたか、', 'か、それとも'],
  }),
  p({
    id: 'go-de-nan',
    level: 5,
    group: 'Questions',
    title: '英語で何ですか — how do you say it?',
    meaning: 'what is it in English / Japanese?',
    formation: '「word」は + language + で + 何[なん]ですか',
    note: 'で marks the language: 英語[えいご]で, 日本語[にほんご]で. Ask 「犬[いぬ]」は英語[えいご]で何[なん]ですか and the answer names the word.',
    example: { ja: '「犬[いぬ]」は英語[えいご]で何[なん]ですか。', en: 'What is “犬” in English?' },
    detect: { sequence: [LANGUAGES, 'で|では', '何|なに|なん|何と|なんと'] },
    search: ['語で何', '語でなん', '語でなに', '語では何'],
  }),
  p({
    id: 'counter-placement',
    level: 5,
    group: 'Counting',
    title: '数 + counter — where the number goes',
    meaning: 'three of them, two people',
    formation: 'noun + particle + number + counter + verb',
    note: 'The number and its counter stand before the verb, right after the noun’s particle, with no particle of their own: パンを三[みっ]つ買[か]った.',
    example: { ja: 'コンビニでパンを三[みっ]つ買[か]いました。', en: 'I bought three loaves of bread at the convenience store.' },
    detect: {
      sequence: ['を|が|に', '%qty', '%anyverb'],
      orSequences: [['を|が|に', '%num', '%counter', '%anyverb']],
    },
    search: COUNTED_SEARCH,
  }),
  p({
    id: 'duration',
    level: 5,
    group: 'Time',
    title: '二時間 / 三日 / 一か月 — how long',
    meaning: 'for two hours, three days, a month',
    formation: 'number + 時間[じかん] / 日[にち] / 週間[しゅうかん] / か月[かげつ] / 年[ねん] (no particle) + verb',
    note: 'A length of time is said without a particle: 二[に]時間[じかん]待[ま]ちました. Ask with どのくらい, or with 何[なん] in front of the unit: 何[なん]時間[じかん], 何年[なんねん].',
    example: { ja: '昨日[きのう]は三時間[さんじかん]勉強[べんきょう]しました。', en: 'Yesterday I studied for three hours.' },
    detect: {
      sequence: ['%dur'],
      orSequence: ['%num', '%durunit'],
      // どのくらい asks how long only before the verbs and nouns of time (how big, how many are not this).
      orSequences: [['%num', 'か', '月'], [HOW_LONG, LONG_VERBS], [HOW_LONG, 'の', '時間|期間|間']],
      notBefore: ['に', 'で', 'の', 'は', 'が', 'を', 'も', 'と', 'や', 'へ', 'から', 'まで', 'より', 'ほど', 'ぐらい', 'くらい', 'ずつ', 'しか', 'だけ', 'って', 'には', 'では', 'です', 'ですか', 'だ', 'でした', '分', '前', '後', '後ろ', '目', '中', 'ぶり', '生', '以上', '以内', '以前', '以降', 'ごと', 'おき'],
    },
    search: DURATION_SEARCH,
  }),
  p({
    id: 'gurai-goro',
    level: 5,
    group: 'Time',
    title: 'ぐらい / ごろ — about',
    meaning: 'about an amount / around a time',
    formation: 'amount + ぐらい (くらい); clock time or date + ごろ',
    note: 'ぐらい says how much or how long, roughly: 二[に]時間[じかん]ぐらい. ごろ says when, roughly: 三時[さんじ]ごろ.',
    example: { ja: 'ここから駅[えき]まで十五分[じゅうごふん]ぐらいです。', en: 'It is about fifteen minutes from here to the station.' },
    detect: {
      sequence: ['%amount', 'ぐらい|くらい'],
      orSequence: ['%num', '%amountunit', 'ぐらい|くらい'],
      orSequences: [
        ['%num', 'か', '月', 'ぐらい|くらい'],
        ['%clock', 'ごろ|頃|ころ'],
        ['%num', '%clockunit', 'ごろ|頃|ころ'],
        ['%num', '時', '半', 'ごろ|頃|ころ'],
        [TIME_WORDS, 'ごろ|頃|ころ'],
      ],
    },
    search: ABOUT_SEARCH,
  }),
  p({
    id: 'period-ni-kai',
    level: 5,
    group: 'Time',
    title: '週に二回 — how often',
    meaning: 'twice a week, once a month',
    formation: 'period + に + number + 回[かい] (度[ど], 日[にち])',
    note: 'The period comes first and takes に, then how many times: 一[いっ]か月[かげつ]に二回[にかい], 週[しゅう]に三日[みっか]. Ask with 何回[なんかい].',
    example: { ja: '週[しゅう]に二回[にかい]プールで泳[およ]ぎます。', en: 'I swim at the pool twice a week.' },
    detect: { sequence: ['%period', 'に', '%freq'], orSequence: ['%period', 'に', '%num', '%frequnit'] },
    search: FREQUENCY_SEARCH,
  }),
  p({
    id: 'wo-suru',
    level: 5,
    group: 'Sentence basics',
    title: 'N をします — do, play, hold',
    meaning: 'play a sport or game, hold an event, do a task',
    formation: 'noun + を + します (する)',
    note: 'します stands for the action the noun names: テニスをします (play), パーティーをします (hold), 掃除[そうじ]をします (do). 何[なに]をしますか asks what you do.',
    example: { ja: '夜[よる]は友達[ともだち]とゲームをします。', en: 'In the evening I play games with friends.' },
    detect: { sequence: ['%activity', 'を', 'する'] },
    search: ['をし', 'をす'],
  }),
];

/** What a piece is, for matching: its dictionary reading and spelling, or its text. */
function names(piece: Piece): string[] {
  if (piece.kind === 'word') return [piece.match.word.reading, piece.match.word.word, piece.text];
  if (piece.kind === 'grammar') return [piece.grammar.text];
  return [piece.text];
}

/** Steps after which a word is no longer in a plain, sentence-ending form (食べます, 食べて, 食べ…). */
const NOT_PLAIN = new Set([
  'Polite',
  'Polite negative',
  'Polite past',
  'Polite past negative',
  "Let's (polite)",
  'て-form',
  'ます-stem',
  'Command',
  'たら: if / when',
  'ば: if',
  'りゃ: if (casual れば)',
  'りゃあ: if (casual れば)',
  'や: if (casual えば)',
  'やあ: if (casual えば)',
  'Adverb (く)',
  'う: adverb (old く)',
]);

/**
 * A verb or い-adjective in a plain form: 食べる, 食べた, 食べない, 高い (not 勉強 alone: a noun until it conjugates).
 * `verbOnly`: a verb only (いいところ is a nice place, not 〜ところ).
 */
function isPlainPredicate(piece: Piece, verbOnly = false): boolean {
  if (piece.kind !== 'word') return false;
  const c = piece.match.word.conjugation;
  const verb = c !== null && c.startsWith('v') && (c !== 'vs' || piece.text !== piece.match.word.word);
  const adjective = !verbOnly && (c === 'adj-i' || c === 'adj-ix');
  const last = piece.match.steps.at(-1);
  return (verb || adjective) && (last === undefined || !NOT_PLAIN.has(last));
}

/** What the analysis may call a word that is a noun here: 静か and a counter's suffix stand where a noun does. */
const NOUN_LIKE: ReadonlySet<string> = new Set(['noun', 'pronoun', 'na-adjective', 'suffix']);

/**
 * A word that never conjugates (人, 本, 時): a noun, not a verb or adjective, and not inflected here. With the analysis,
 * an adverb or a conjunction that never conjugates either is not one.
 */
function isNoun(piece: Piece): boolean {
  if (piece.kind !== 'word' || piece.match.word.conjugation !== null || piece.match.steps.length > 0) return false;
  return piece.pos === undefined || NOUN_LIKE.has(piece.pos);
}

interface RoleRules {
  /** Text -> roles that make a hit. */
  hits: Map<string, Set<string>>;
  /** Text -> every role the pattern accepts for it. */
  allowed: Map<string, Set<string>>;
}

const ROLE_RULES = new WeakMap<GrammarPattern, RoleRules | null>();

/** `roles` and `onlyRoles` of a pattern, read once. */
function roleRules(pattern: GrammarPattern): RoleRules | null {
  let rules = ROLE_RULES.get(pattern);
  if (rules === undefined) {
    const { roles = [], onlyRoles = [] } = pattern.detect;
    if (roles.length + onlyRoles.length === 0) rules = null;
    else {
      const hits = new Map<string, Set<string>>();
      const allowed = new Map<string, Set<string>>();
      const put = (map: Map<string, Set<string>>, entry: string) => {
        const [text, role] = entry.split(':');
        map.set(text, (map.get(text) ?? new Set<string>()).add(role));
      };
      for (const entry of roles) {
        put(hits, entry);
        put(allowed, entry);
      }
      for (const entry of onlyRoles) put(allowed, entry);
      rules = { hits, allowed };
    }
    ROLE_RULES.set(pattern, rules);
  }
  return rules;
}

/** The piece has a role the pattern does not accept for its text. */
function isVetoed(rules: RoleRules | null, piece: Piece): boolean {
  if (!rules || piece.kind === 'punctuation' || piece.role === undefined) return false;
  const allowed = rules.allowed.get(piece.text);
  return allowed !== undefined && !allowed.has(piece.role);
}

/** The piece has a role the pattern counts as a hit by itself. */
function isRoleHit(rules: RoleRules | null, piece: Piece): boolean {
  return !!rules && piece.kind !== 'punctuation' && piece.role !== undefined && rules.hits.get(piece.text)?.has(piece.role) === true;
}

/** The text to look for before breaking a line down: the pattern's own, and its role-only extras when the analysis is on. */
export function searchTerms(pattern: GrammarPattern, withRoles: boolean): string[] {
  return withRoles && pattern.searchRoles ? [...pattern.search, ...pattern.searchRoles] : pattern.search;
}

// Numbers and the things counted with them, found by a piece's text. The dictionary joins some of them (二つ, 二人, 二週間, 一度) and the
// breakdown splits others (三 + 冊, 三 + 時間, 三 + か + 月), so a pattern lists both shapes.
const NUM = '[0-9０-９〇一二三四五六七八九十百千万何]';
const THING_COUNTER = '[つ人本枚台個冊杯匹羽頭軒箱袋足]';
const KANA_COUNT = '(?:(?:ひと|ふた|み|よ|いつ|む|なな|や|ここの)つ|ひとり|ふたり|とお)';
const LENGTH_UNIT = '(?:時間|週間|年間|日間|か月|ヶ月|ヵ月|カ月|ケ月|年|日|分)';
const FREQUENCY_UNIT = '(?:回|度|日|時間)';
const PERIOD = '(?:日|週間|週|か月|ヶ月|ヵ月|カ月|ケ月|月|年|時間)';
const AMOUNT_UNIT = '(?:時間|週間|年間|日間|か月|ヶ月|ヵ月|カ月|ケ月|年|日|分|秒|人|個|本|枚|台|冊|杯|匹|つ|円|ドル|歳|才|回|度|キロ|メートル|センチ|グラム|リットル|パーセント|倍|%)';
const CLOCK_UNIT = '(?:時半|時|分|日|月|年|半)';

/** Items of a sequence that are decided by a piece's text alone. */
const QUANTITY_ITEMS: Record<string, RegExp> = {
  '%num': new RegExp(`^${NUM}+$`),
  '%qty': new RegExp(`^(?:${NUM}+${THING_COUNTER}|${KANA_COUNT})$`),
  '%counter': new RegExp(`^${THING_COUNTER}$`),
  '%dur': new RegExp(`^${NUM}+${LENGTH_UNIT}$`),
  '%durunit': new RegExp(`^${LENGTH_UNIT}$`),
  '%period': new RegExp(`^${NUM}*${PERIOD}$`),
  '%freq': new RegExp(`^${NUM}+${FREQUENCY_UNIT}$`),
  '%frequnit': new RegExp(`^${FREQUENCY_UNIT}$`),
  '%amount': new RegExp(`^(?:${NUM}+${AMOUNT_UNIT}|${KANA_COUNT})$`),
  '%amountunit': new RegExp(`^${AMOUNT_UNIT}$`),
  '%clock': new RegExp(`^${NUM}+${CLOCK_UNIT}$`),
  '%clockunit': new RegExp(`^${CLOCK_UNIT}$`),
};

/** Nouns before をする / をしている that are looks, a pretence, something worn or a feeling, not something done: 髪をしている (has hair), ふりをする (pretends), 指輪をしている (wears one). */
const NOT_AN_ACTIVITY: ReadonlySet<string> = new Set([
  '目', 'め', '顔', 'かお', '髪', 'かみ', '姿', 'すがた', '声', 'こえ', '形', 'かたち', '色', 'いろ', '身なり', 'みなり', '格好', 'かっこう', '服装', 'ふくそう',
  '体つき', 'からだつき', '表情', 'ひょうじょう', '口調', 'くちょう', 'ふり', '振り', '振', '様子', 'ようす', '体', 'からだ', '体格', 'たいかく', '態度', 'たいど', '顔つき', '顔立ち', '顔付き', '目つき', 'かおつき', 'かおだち', 'めつき', '指輪', 'ネクタイ', 'イヤリング', 'ピアス', 'マフラー', 'ベルト', 'ネックレス', 'ブレスレット', 'マスク', '腕時計', 'めがね', '眼鏡', '手袋', '思い', 'おもい',
]);

const QUESTION_WORDS = new Set(['何', 'なに', 'なん', '誰', 'だれ', 'どなた', 'どこ', 'いつ', 'どれ', 'どちら', 'どっち', 'どう', 'どの', 'どんな', 'どのくらい', 'いくら', 'いくつ', 'なぜ', 'どうして', 'どうやって']);

/** A question word (何, どこ, どうやって…). */
function isQuestionWord(piece: Piece): boolean {
  return piece.kind === 'word' && (QUESTION_WORDS.has(piece.match.word.word) || QUESTION_WORDS.has(piece.match.word.reading) || piece.text.startsWith('何'));
}

/** A question word stands before piece `at` in the same clause (back to the punctuation before it). */
function questionWordBefore(pieces: readonly Piece[], at: number): boolean {
  for (let j = at - 1; j >= 0 && pieces[j].kind !== 'punctuation'; j--) if (isQuestionWord(pieces[j])) return true;
  return false;
}

/**
 * "Is it A or B?": a polite か-question, 、, then another that ends the sentence (コーヒーですか、紅茶ですか), with or without それとも.
 * A question word in either part makes it two questions, not a choice (何ですか、誰ですか). Returns the two か pieces.
 */
function findChoiceQuestions(allPieces: readonly Piece[]): number[] {
  const isQuestionEnd = (piece: Piece) => piece.kind === 'grammar' && (piece.grammar.text === 'か' || piece.grammar.text === 'ですか');
  const isComma = (piece: Piece | undefined) => piece?.kind === 'punctuation' && /^[、,，]$/.test(piece.text);
  const asks = isQuestionWord;
  const found: number[] = [];
  for (let i = 0; i < allPieces.length; i++) {
    if (!isQuestionEnd(allPieces[i]) || !isComma(allPieces[i + 1])) continue;
    // The first part runs back to the start of the sentence or the punctuation before it.
    let from = i - 1;
    while (from >= 0 && allPieces[from].kind !== 'punctuation') from--;
    const first = allPieces.slice(from + 1, i);
    if (first.length === 0 || first.some(asks)) continue;
    // The second part runs to the next か, which must end the sentence.
    let to = i + 2;
    while (to < allPieces.length && allPieces[to].kind !== 'punctuation' && !isQuestionEnd(allPieces[to])) to++;
    if (to >= allPieces.length || !isQuestionEnd(allPieces[to])) continue;
    const second = allPieces.slice(i + 2, to).filter((piece) => piece.text !== 'それとも');
    if (second.length === 0 || second.some(asks)) continue;
    const rest = allPieces.slice(to + 1);
    if (!rest.every((piece) => piece.kind === 'punctuation' && !isComma(piece))) continue;
    found.push(i, to);
  }
  return found;
}

/** A verb in any form, not a する-noun standing as a noun (質問 in 二つ質問をした). */
function isVerbForm(piece: Piece): boolean {
  if (piece.kind !== 'word') return false;
  const c = piece.match.word.conjugation;
  return c !== null && c.startsWith('v') && (c !== 'vs' || piece.text !== piece.match.word.word);
}

/** An い-adjective in its plain dictionary form (赤い), not 赤く or 赤くない. */
function isPlainAdjective(piece: Piece): boolean {
  if (piece.kind !== 'word') return false;
  const c = piece.match.word.conjugation;
  return (c === 'adj-i' || c === 'adj-ix') && piece.match.steps.length === 0;
}

/** An い- or な-adjective in any form (高い, 高く, 好きです). */
function isAdjectiveForm(piece: Piece): boolean {
  if (piece.kind !== 'word') return false;
  const c = piece.match.word.conjugation;
  return c === 'adj-i' || c === 'adj-ix' || c === 'adj-na';
}

/** A sequence item: a piece's name, `@step` for a step label, `%plain`, `%noun`, `=text`, or alternatives split by | (分|数). */
/** An adverb that takes と (the dictionary's adv-to words, and mimetic ones): さんさんと, 堂々と, はっきりと. */
export function saidWithTo(piece: Piece): boolean {
  if (piece.kind !== 'word' || piece.match.steps.length > 0) return false;
  return piece.match.word.senses?.some((s) => s.pos.includes('adv-to') || (s.pos.includes('adv') && s.misc?.includes('on-mim'))) === true;
}

function matchesItem(item: string, piece: Piece): boolean {
  // `a&!b|c`: every part must hold; a part with ! holds when none of its alternatives match.
  if (item.includes('&')) return item.split('&').every((part) => matchesItem(part, piece));
  if (item.startsWith('!')) return !matchesItem(item.slice(1), piece);
  if (item.includes('|')) return item.split('|').some((one) => matchesItem(one, piece));
  if (item.startsWith('@')) return piece.kind === 'word' && piece.match.steps.includes(item.slice(1));
  // The form the word ends in (輝いている has a て inside it and ends in ている).
  if (item.startsWith('$')) return piece.kind === 'word' && piece.match.steps[piece.match.steps.length - 1] === item.slice(1);
  if (item === '%adverb-と') return saidWithTo(piece);
  if (item === '%plain') return isPlainPredicate(piece);
  if (item === '%verb') return isPlainPredicate(piece, true);
  if (item === '%dict') return isVerbForm(piece) && piece.kind === 'word' && piece.match.steps.length === 0;
  if (item === '%noun') return isNoun(piece);
  if (item === '%adj') return isPlainAdjective(piece);
  if (item === '%anyadj') return isAdjectiveForm(piece);
  if (item === '%anyverb') return piece.kind === 'word' && isVerbForm(piece);
  if (item === '%grammar') return piece.kind === 'grammar';
  if (item === '%any') return piece.kind !== 'punctuation';
  if (item === '%activity') return isNoun(piece) && !names(piece).some((name) => NOT_AN_ACTIVITY.has(name));
  const quantity = QUANTITY_ITEMS[item];
  if (quantity) return piece.kind !== 'punctuation' && quantity.test(piece.text);
  // Emphasis joined to a piece (行くのっ？, utils/sentence.ts) does not change what it is.
  if (item.startsWith('=')) return piece.text.replace(/[っッー]+$/, '') === item.slice(1) || piece.text === item.slice(1);
  return names(piece).includes(item);
}

/** Nothing but punctuation follows piece `last`, and it includes a question mark (行くの？). */
function endsAsQuestion(pieces: readonly Piece[], last: number): boolean {
  const rest = pieces.slice(last + 1);
  return rest.length > 0 && rest.every((p2) => p2.kind === 'punctuation') && rest.some((p2) => /[？?]/.test(p2.text));
}

/** Nothing follows piece `last` but sentence-ending punctuation (no comma: 行かないと、遅れる goes on). */
function endsSentence(pieces: readonly Piece[], last: number): boolean {
  return pieces.slice(last + 1).every((p2) => p2.kind === 'punctuation' && !/[、，,]/.test(p2.text));
}

/** A sentence mark (。！？) lies between two neighbouring items of a run: they belong to two sentences, not one pattern. */
function splitBySentenceMark(allPieces: readonly Piece[], run: readonly { index: number }[]): boolean {
  for (let i = 1; i < run.length; i++) {
    for (let j = run[i - 1].index + 1; j < run[i].index; j++) if (/[。！？!?]/.test(allPieces[j].text)) return true;
  }
  return false;
}

/**
 * Is a match no more than the particle and verb of a set phrase (気に+なる is no "become")? The card and a line's
 * grammar list leave it out; a match that reaches outside the phrase, or is on the verb's form, stays.
 */
export function insideSetPhrase(pattern: GrammarPattern, pieces: readonly Piece[], indexes: readonly number[]): boolean {
  const idiomAt = (i: number): string | undefined => {
    const piece = pieces[i];
    return piece?.kind === 'word' ? piece.idiom : undefined;
  };
  /** Is `i` the particle between the noun and verb of one phrase? */
  const link = (i: number) => idiomAt(i - 1) !== undefined && idiomAt(i - 1) === idiomAt(i + 1);
  const verb = (i: number) => idiomAt(i) !== undefined && idiomAt(i - 2) === idiomAt(i);
  return indexes.length > 0 && indexes.every((i) => link(i) || verb(i)) && (indexes.some(link) || !pattern.detect.steps);
}

/** Indexes (into `pieces`) of the pieces where the pattern appears; empty when it doesn't. */
export function findPattern(pattern: GrammarPattern, allPieces: readonly Piece[]): number[] {
  const { steps = [], stepsAll = [], grammar = [], words = [], classes = [], sequence = [], orSequence = [], orSequences = [], choice = false, notBefore = [], notAfter = [], onlyAfter = [], onlyBefore = [], endQuestion = false, notFinal = false, except, atStart = false, afterQuestionWord = false } = pattern.detect;
  const rules = roleRules(pattern);
  const found = new Set<number>();
  const pieces = allPieces.map((piece, index) => ({ piece, index })).filter(({ piece }) => piece.kind !== 'punctuation');
  pieces.forEach(({ piece, index }, at) => {
    if (isRoleHit(rules, piece)) found.add(index);
    if (!isVetoed(rules, piece) && !(except !== undefined && matchesItem(except, piece))) {
      if (piece.kind === 'word') {
        if (piece.match.steps.some((s) => steps.includes(s))) found.add(index);
        if (stepsAll.length > 0 && stepsAll.every((s) => piece.match.steps.includes(s))) found.add(index);
        if ((words.includes(piece.match.word.word) || words.includes(piece.match.word.reading))) found.add(index);
        if (piece.match.word.conjugation !== null && classes.includes(piece.match.word.conjugation)) found.add(index);
      }
      if (piece.kind === 'grammar' && grammar.includes(piece.grammar.text)) found.add(index);
    }
    for (const seq of [sequence, orSequence, ...orSequences]) {
      if (seq.length === 0 || at + seq.length > pieces.length) continue;
      const run = pieces.slice(at, at + seq.length);
      const next = pieces[at + seq.length]?.piece;
      const before = pieces[at - 1]?.piece;
      // A sentence mark or comma next to the run ends the clause as much as the end of the line does.
      const startsClause = before === undefined || allPieces[run[0].index - 1].kind === 'punctuation';
      const endsClause = next === undefined || allPieces[run[run.length - 1].index + 1]?.kind === 'punctuation';
      const blocked =
        (next !== undefined && notBefore.some((item) => matchesItem(item, next))) ||
        (before !== undefined && notAfter.some((item) => matchesItem(item, before))) ||
        (onlyAfter.length > 0 && !(startsClause ? onlyAfter.includes('%start') : before !== undefined && onlyAfter.some((item) => matchesItem(item, before)))) ||
        (onlyBefore.length > 0 && !(endsClause ? onlyBefore.includes('%end') : next !== undefined && onlyBefore.some((item) => matchesItem(item, next))));
      const ends = !endQuestion || endsAsQuestion(allPieces, run[run.length - 1].index);
      const final = notFinal && endsSentence(allPieces, run[run.length - 1].index);
      const starts = !atStart || run[0].index === 0 || allPieces[run[0].index - 1].kind === 'punctuation';
      const asked = !afterQuestionWord || questionWordBefore(allPieces, run[0].index);
      if (!blocked && !final && ends && starts && asked && !splitBySentenceMark(allPieces, run) && !run.some((r) => isVetoed(rules, r.piece)) && run.every(({ piece: p2 }, i) => matchesItem(seq[i], p2))) {
        run.forEach((r) => found.add(r.index));
      }
    }
  });
  if (choice) for (const index of findChoiceQuestions(allPieces)) found.add(index);
  return [...found].sort((a, b) => a - b);
}

export const PATTERN_LEVELS: readonly PatternLevel[] = [5, 4, 3];

/**
 * Ids of patterns that were the same as another one and are now part of it. An id is a stable key, so a link, a song line
 * read earlier, an old grammar answer or a game file that names one still opens the pattern it became; no list shows it.
 */
const MERGED_PATTERNS: Readonly<Record<string, string>> = { 'doko-ka': 'qword-ka' };

/** The id a pattern goes by today (a merged one's is the pattern it became). */
export const canonicalPatternId = (id: string): string => MERGED_PATTERNS[id] ?? id;

/** The pattern of an id, a merged one's included. */
export function getPattern(id: string): GrammarPattern | undefined {
  const current = canonicalPatternId(id);
  return GRAMMAR_PATTERNS.find((pattern) => pattern.id === current);
}

/** "≈ N4 · MNN 26 · Linking actions": where the pattern sits, by JLPT level and by the learner's textbook. */
export const patternPlace = (pattern: GrammarPattern): string =>
  [`≈ N${pattern.level}`, pattern.mnn !== null ? `MNN ${pattern.mnn}` : null, pattern.group].filter(Boolean).join(' · ');

/** Minna no Nihongo I and II: lessons 1-50. */
export const MNN_LESSONS = 50;

/** The patterns a Minna no Nihongo lesson teaches, in their order in the list. */
export const lessonPatterns = (lesson: number): GrammarPattern[] => GRAMMAR_PATTERNS.filter((p) => p.mnn === lesson);

/** Patterns the book doesn't teach (songs, shows, N3), N5 first. */
export const patternsNotInBook = (): GrammarPattern[] =>
  GRAMMAR_PATTERNS.filter((p) => p.mnn === null).sort((a, b) => b.level - a.level);

/** Every pattern in course order: by lesson, then those the book doesn't teach. */
export function courseOrder(): GrammarPattern[] {
  const inBook = GRAMMAR_PATTERNS.filter((p) => p.mnn !== null).sort((a, b) => a.mnn! - b.mnn!);
  return [...inBook, ...patternsNotInBook()];
}

let courseOrdered: readonly GrammarPattern[] | null = null;

/**
 * The patterns a broken-down line uses, in course order (by lesson, then those the book doesn't teach): the one answer
 * for a line's grammar, on the phone's line page and in Onigi Reader's word popup and Study.
 */
export function patternsInLine(pieces: readonly Piece[]): GrammarPattern[] {
  courseOrdered ??= courseOrder();
  return courseOrdered.filter((pattern) => {
    const indexes = findPattern(pattern, pieces);
    return indexes.length > 0 && !insideSetPhrase(pattern, pieces, indexes);
  });
}

/** The patterns before and after one in course order, for a pattern page's Previous / Next. */
export function patternNeighbours(id: string): { previous: GrammarPattern | null; next: GrammarPattern | null } {
  const order = courseOrder();
  const index = order.findIndex((p) => p.id === canonicalPatternId(id));
  if (index < 0) return { previous: null, next: null };
  return { previous: order[index - 1] ?? null, next: order[index + 1] ?? null };
}

const JAPANESE = /[぀-ヿ㐀-鿿〜]/;

/**
 * A pattern's title split into the Japanese it is about and its short English gloss ("は — topic"), so the Japanese
 * can lead in Mincho. A title in English alone ("Command form") has no pattern part.
 */
export function patternTitleParts(title: string): { pattern: string | null; gloss: string | null } {
  const [head, ...rest] = title.split(' — ');
  const gloss = rest.length > 0 ? rest.join(' — ') : null;
  return JAPANESE.test(head) ? { pattern: head, gloss } : { pattern: null, gloss: title };
}
