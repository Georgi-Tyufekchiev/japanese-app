/**
 * Particles, the copula and other grammar pieces the sentence breakdown explains itself: a dictionary
 * gloss of は or でしょう says little to a learner. Entries are matched as written in the sentence.
 */

export type GrammarKind = 'particle' | 'copula' | 'ending' | 'conjunction' | 'greeting';

export interface GrammarEntry {
  text: string;
  /** How it is pronounced when that differs from the spelling (は -> わ). */
  reading?: string;
  kind: GrammarKind;
  /** Short gloss, shown under the piece. */
  meaning: string;
  /** One or two sentences for a beginner. */
  note: string;
}

const entry = (kind: GrammarKind, text: string, meaning: string, note: string, reading?: string): GrammarEntry =>
  reading ? { kind, text, meaning, note, reading } : { kind, text, meaning, note };

export const GRAMMAR: readonly GrammarEntry[] = [
  // Particles
  entry('particle', 'は', 'topic: as for …', 'Marks what the sentence is about. Written は, read わ.', 'わ'),
  entry('particle', 'が', 'subject / but', 'Marks who or what does or is something (猫[ねこ]がいる). Between two clauses it means "but".'),
  entry('particle', 'を', 'object', 'Marks what the action is done to (本[ほん]を読[よ]む). Read お.', 'お'),
  entry('particle', 'に', 'to / at / in (time)', 'Destination (学校[がっこう]に行[い]く), point in time (|7時[しちじ]に), where something exists (家[いえ]にいる), or who receives (友達[ともだち]にあげる).'),
  entry('particle', 'で', 'at / by / with', 'Where an action happens (図書館[としょかん]で勉強[べんきょう]する) or the means (バスで行[い]く).'),
  entry('particle', 'へ', 'towards', 'Direction of movement (東京[とうきょう]へ行[い]く). Written へ, read え.', 'え'),
  entry('particle', 'と', 'and / with / quote', 'Joins nouns completely (AとB), "together with" (友達[ともだち]と), or quotes (…と言[い]う).'),
  entry('particle', 'も', 'also / even', 'Replaces は, が or を: "too" (私[わたし]も). With a negative: "not even".'),
  entry('particle', 'の', "'s / of / one", 'Links nouns (私[わたし]の本[ほん]: my book). At the end of a sentence, a soft question or explanation.'),
  entry('particle', 'から', 'from / because', 'Starting point (|9時[くじ]から), or a reason after a clause (雨[あめ]だから: because it rains).'),
  entry('particle', 'まで', 'until / as far as', 'End point in time or place (|5時[ごじ]まで, 駅[えき]まで).'),
  entry('particle', 'までに', 'by (deadline)', 'No later than (金曜日[きんようび]までに).'),
  entry('particle', 'より', 'than / from', 'Comparison (犬[いぬ]より猫[ねこ]が好[す]き: I like cats more than dogs).'),
  entry('particle', 'や', 'and (among others)', 'Lists examples, not a complete list (本[ほん]やペン).'),
  entry('particle', 'か', 'question / or', 'At the end, makes a question. Between nouns: "or" (お茶[ちゃ]かコーヒー).'),
  entry('conjunction', '後ほど', 'later (polite)', 'A polite “later”, in shops and on the phone (後[のち]ほどご連絡[れんらく]します).', 'のちほど'),
  entry('particle', 'ね', "…, isn't it?", 'Seeks agreement or softens (いい天気[てんき]ですね).'),
  entry('particle', 'よ', 'I tell you', 'Gives new information or emphasis (おいしいよ).'),
  entry('particle', 'よね', '…, right?', 'Checks something you think is true.'),
  entry('particle', 'かな', 'I wonder', 'Wondering out loud (雨[あめ]かな).'),
  entry('particle', 'けど', 'but / and', 'Joins clauses with contrast, often softly trailing off. More formal: けれど / けれども.'),
  entry('particle', 'けれど', 'but', 'Contrast between clauses (a bit more formal than けど).'),
  entry('particle', 'けれども', 'but', 'Contrast between clauses (formal).'),
  entry('particle', 'ので', 'because / so', 'Gives a reason, softer and more polite than から.'),
  entry('particle', 'のに', 'although / in order to', 'Unexpected result (勉強[べんきょう]したのに…: even though I studied…).'),
  entry('particle', 'し', 'and also (reasons)', 'Lists reasons (安[やす]いし、おいしい).'),
  entry('ending', 'ってば', 'I’m telling you!', 'At the end: insisting, a little impatiently (知[し]ってるってば: I know, I told you).'),
  entry('particle', 'って', 'quote / topic (casual)', 'Casual と言[い]う / は: 明日[あした]って何曜日[なんようび]? (as for tomorrow…).'),
  entry('particle', 'でも', 'even / but', 'At the start of a sentence: "but". After a noun: "even" or "… or something" (お茶[ちゃ]でも).'),
  entry('particle', 'だけ', 'only / just', 'Limits to that much (一[ひと]つだけ).'),
  entry('particle', 'しか', 'only (with negative)', 'Always with a negative verb: 一[ひと]つしかない (there is only one).'),
  entry('particle', 'ばかり', 'nothing but / just', 'Only that, often too much of it (遊[あそ]んでばかり).'),
  entry('particle', 'ほど', 'extent / not as … as', 'Degree; with a negative: "not as … as" (前[まえ]ほど寒[さむ]くない).'),
  entry('particle', 'くらい', 'about / to the extent', 'Approximately (|10分[じゅっぷん]くらい). Also ぐらい.'),
  entry('particle', 'ぐらい', 'about', 'Approximately (1時間[いちじかん]ぐらい).'),
  entry('particle', 'など', 'etc. / things like', 'And so on, or softens an example.'),
  entry('particle', 'とか', 'things like (casual)', 'Gives examples casually (映画[えいが]とか).'),
  entry('particle', 'ずつ', 'each / at a time', 'Same amount per unit (一[ひと]つずつ: one each).'),
  entry('particle', 'には', 'to / in (contrast)', 'に plus は: "as for in / to …" (日本[にほん]には山[やま]が多[おお]い). は is read わ.'),
  entry('particle', 'では', 'at / in (contrast)', 'で plus は: "as for at …" (日本[にほん]では…). は is read わ.'),
  entry('particle', 'にも', 'to … too', 'に plus も (彼[かれ]にも: to him too).'),
  entry('particle', 'とは', 'as for / with …', 'と plus は; also defines a word (愛[あい]とは…: love is…).', 'とわ'),
  // Spoken sentence endings
  entry('particle', 'ぞ', 'I tell you (strong)', 'Strong, rough emphasis, mostly in male speech (行[い]くぞ: let us go!).'),
  entry('particle', 'ぜ', 'I tell you (rough)', 'Rough, friendly emphasis, mostly in male speech (やろうぜ: let us do it!).'),
  entry('particle', 'さ', 'you know (casual)', 'Casual softener at the end of a phrase or sentence (だけどさ: but, you know…).'),
  entry('particle', 'よな', '…, right? (casual)', 'Casual よね: checks something you think is true.'),
  entry('particle', 'っけ', 'was it …? (recalling)', 'Asks to remember something (何[なん]だっけ: what was it again?).'),
  // The copula
  entry('copula', 'だ', 'is (plain)', 'Plain "is" after a noun or な-adjective (学生[がくせい]だ). Polite: です.'),
  entry('copula', 'です', 'is (polite)', 'Polite "is" after nouns and adjectives (学生[がくせい]です, 高[たか]いです).'),
  entry('copula', 'でした', 'was (polite)', 'Past of です (学生[がくせい]でした).'),
  entry('copula', 'だった', 'was (plain)', 'Past of だ.'),
  entry('copula', 'じゃない', "isn't (plain)", 'Negative of だ (学生[がくせい]じゃない). Written style: ではない.'),
  entry('copula', 'ではない', "isn't (written)", 'Negative of だ, in writing or formal speech.'),
  entry('copula', 'じゃなかった', "wasn't (plain)", 'Past negative of だ.'),
  entry('copula', 'ではなかった', "wasn't (written)", 'Past negative of だ, formal.'),
  entry('copula', 'じゃありません', "isn't (polite)", 'Polite negative of です (also じゃないです).'),
  entry('copula', 'ではありません', "isn't (formal)", 'Formal negative of です.'),
  entry('copula', 'ですか', 'is it …? (polite)', 'です + か: turns a polite statement into a question (学生[がくせい]ですか).'),
  entry('copula', 'でしょう', 'probably / right?', 'Polite guess (雨[あめ]でしょう), or seeking agreement.'),
  entry('copula', 'だろう', 'probably (plain)', 'Plain form of でしょう.'),
  entry('copula', 'なら', 'if it is / as for', 'Conditional after nouns (明日[あした]なら: if it is tomorrow).'),
  entry('copula', 'である', 'is (written)', 'Literary だ, used in essays and newspapers.'),
  entry('copula', 'っす', 'is (casual です)', 'Clipped です, said by younger speakers, often to seniors (そうっす: yes, that is right).'),
  entry('copula', 'ッス', 'is (casual です)', 'Clipped です written in katakana, said by younger speakers, often to seniors (いいッスね: nice!).'),
  entry('copula', 'じゃん', '…, right? / you know', 'Casual じゃないか: points something out (言[い]ったじゃん: I told you!).'),
  entry('copula', 'じゃないか', "isn't it? / come on", "Points something out or reproaches (約束[やくそく]したじゃないか: you promised, didn't you!)."),
  // Sentence endings and explanations
  entry('ending', 'んです', 'explanation (polite)', 'の + です: explains or asks for an explanation (どうしたんですか: what happened?).'),
  entry('ending', 'のです', 'explanation (formal)', 'Formal んです.'),
  entry('ending', 'んだ', 'explanation (plain)', 'Plain んです (疲[つか]れたんだ: it is that I am tired).'),
  entry('ending', 'のだ', 'explanation (written)', 'Written style んだ.'),
  entry('ending', 'んでしょう', 'it is that, isn’t it', 'んです + でしょう: checks or guesses an explanation (好[す]きなんでしょう: you like it, don’t you?).'),
  entry('ending', 'んでしょ', 'it is that, isn’t it (casual)', 'Casual んでしょう (好[す]きなんでしょ).'),
  entry('ending', 'んだろう', 'it must be that', 'Plain んでしょう: a guess about the reason (忙[いそが]しいんだろう: he must be busy).'),
  entry('ending', 'んだろ', 'it must be that (casual)', 'Casual んだろう, often checking (分[わ]かってんだろ: you know that, right?).'),
  entry('ending', 'んす', 'explanation (casual んです)', 'Clipped んです, said by younger speakers (そうなんすね: so that is how it is).'),
  entry('ending', 'んス', 'explanation (casual んです)', 'Clipped んです in katakana, said by younger speakers (思[おも]ってたんスか: you thought that?).'),
  entry('ending', 'んじゃない', 'isn’t it that', 'Casual んじゃないですか: suggests or softly asks (行[い]くんじゃない?: aren’t you going?).'),
  entry('ending', 'ましょう', "let's", "Let's … (polite volitional), after a verb stem."),
  entry('ending', 'ください', 'please (give)', 'After a noun + を: please give me (水[みず]をください). After a て-form: please do.'),
  entry('ending', 'もん', 'because (casual)', 'Gives a reason, often like an excuse (だって眠[ねむ]いもん: but I am sleepy!).'),
  entry('copula', 'っしょ', '…, right? (casual でしょ)', 'Clipped でしょ: checks or insists (いいっしょ: it is fine, right?).'),
  entry('copula', 'でーす', 'is (polite です, drawn out)', 'です drawn out, a cheerful way to introduce yourself or announce (塚原[つかはら]でーす).'),
  entry('particle', 'ばっか', 'nothing but (casual ばかり)', 'Clipped ばかり: only that, often too much of it (そんなんばっか: nothing but that).'),
  entry('particle', 'っつって', 'saying (casual っていって)', 'Clipped って言[い]って, quoting what someone said or thought (行[い]けよっつって: saying "go on!").'),
  entry('particle', 'っつった', 'said (casual っていった)', 'Clipped って言[い]った (やめろっつった: I said stop).'),
  entry('particle', 'っつってた', 'was saying (casual っていってた)', 'Clipped って言[い]ってた (止[と]まるっつってた: they said it would stop).'),
  entry('particle', 'っつったら', 'speaking of (casual っていったら)', 'Clipped って言[い]ったら: "speaking of …, when you say …" (バッグっつったら: speaking of bags).'),
  // Kansai speech (Osaka, Kyoto, Kobe): や is its だ.
  entry('copula', 'やん', '…, right? (Kansai じゃん)', 'Kansai じゃん: points something out (ええやん: that is nice, isn’t it!).'),
  entry('copula', 'やんか', "…, isn't it? (Kansai じゃないか)", 'Kansai じゃないか: points something out (言[い]うたやんか: I told you!).'),
  entry('copula', 'やんな', '…, right? (Kansai だよね)', 'Kansai だよね: checks something you think is true (そうやんな: that is right, isn’t it?).'),
  entry('copula', 'やろ', 'probably / right? (Kansai だろう)', 'Kansai だろう / でしょ: a guess, or asking for agreement (そうやろ: right?).'),
  entry('copula', 'やねん', 'it is that (Kansai なんだ)', 'Kansai なんだ: explains (好[す]きやねん: I like it, you see).'),
  entry('copula', 'やで', 'is, I tell you (Kansai だよ)', 'Kansai だよ: gives new information (ほんまやで: it is true!).'),
  entry('ending', 'ねん', 'explanation (Kansai のだ)', 'Kansai んだ / のだ after a verb or adjective: explains (知[し]ってるねん: I know, you see).'),
  entry('ending', 'んや', 'explanation (Kansai んだ)', 'Kansai んだ: explains or asks for an explanation (どうしたんや: what happened?).'),
  entry('ending', 'んやろ', 'it must be that (Kansai んだろう)', 'Kansai んだろう: a guess about the reason, often checking (分[わ]かってんやろ: you know, right?).'),
  entry('ending', 'んやったら', 'if it is that (Kansai んだったら)', 'Kansai んだったら: if that is the case (行[い]くんやったら: if you are going).'),
  entry('conjunction', 'せや', 'right / yes (Kansai そうだ)', 'Kansai そうだ: agreeing (せや: right).'),
  entry('conjunction', 'せやけど', 'but (Kansai そうだけど)', 'Kansai そうだけど: "but" at the start of a sentence.'),
  entry('conjunction', 'せやから', 'so (Kansai だから)', 'Kansai だから: "so, that is why".'),
  entry('copula', 'せやな', 'right (Kansai そうだな)', 'Kansai そうだな: agreeing, thinking it over.'),
  entry('copula', 'せやろ', 'right? (Kansai そうだろう)', 'Kansai そうだろう: "see, I told you", asking for agreement.'),
  entry('conjunction', 'そや', 'right / yes (Kansai そうだ)', 'Kansai そうだ, as せや: agreeing (そや: right).'),
  entry('conjunction', 'そやけど', 'but (Kansai そうだけど)', 'Kansai そうだけど, as せやけど.'),
  entry('conjunction', 'そやから', 'so (Kansai だから)', 'Kansai だから, as せやから.'),
  entry('copula', 'そやな', 'right (Kansai そうだな)', 'Kansai そうだな, as せやな.'),
  entry('copula', 'そやろ', 'right? (Kansai そうだろう)', 'Kansai そうだろう, as せやろ.'),
  entry('conjunction', 'せやったら', 'in that case (Kansai そうだったら)', 'Kansai そうだったら / それなら: "if so, then".'),
  entry('conjunction', 'そやったら', 'in that case (Kansai そうだったら)', 'Kansai そうだったら, as せやったら.'),
  entry('ending', 'あかん', 'no good / must not (Kansai だめ)', 'Kansai だめ / いけない: "no good, you must not" (寝[ね]たらあかん: you must not sleep).'),
  entry('ending', 'っぷり', 'the way of …ing (casual ぶり)', 'After a verb stem or a noun, how someone does it, often with gusto (食[く]いっぷり: the way he eats).'),
  // Greetings
  entry('greeting', 'ありがと', 'thanks (casual ありがとう)', 'ありがとう with its last う dropped, between friends.'),
  ...['うっす', 'ういっす', 'おっす', 'おいっす', 'ウッス', 'ウイッス', 'オッス', 'オイッス'].map((text) =>
    entry('greeting', text, 'hey / yes, sir (rough)', 'A rough greeting, mostly between young men (hey, yo); also the answer "yes, sir, understood" (押忍[おす], in martial-arts clubs).'),
  ),
  // Conjunctions at the start of a clause
  entry('conjunction', 'そして', 'and then', 'Joins sentences in sequence.'),
  entry('conjunction', 'それから', 'after that', 'And then / besides.'),
  entry('conjunction', 'しかし', 'however', 'Formal "but" at the start of a sentence.'),
  entry('conjunction', 'だから', 'so / that is why', 'Starts a sentence that follows from the last one.'),
  entry('conjunction', 'でも', 'but', 'Casual "but" at the start of a sentence.'),
  entry('conjunction', 'だって', 'but / because (casual)', 'Starts a reason or a protest (だって忙[いそが]しかったから: but I was busy).'),
  entry('conjunction', 'ところで', 'by the way', 'Changes the subject (ところで、明日[あした]は暇[ひま]ですか: by the way, are you free tomorrow?).'),
  entry('conjunction', 'つまり', 'in other words', 'Restates or sums up what was just said.'),
];

/** Entries by text (でも is both a particle and a conjunction; the first listed wins). */
export const GRAMMAR_BY_TEXT: ReadonlyMap<string, GrammarEntry> = new Map(
  [...GRAMMAR].reverse().map((g) => [g.text, g] as const),
);

/** Longest entry, so the breakdown knows how far to look. */
export const GRAMMAR_MAX_LENGTH = Math.max(...GRAMMAR.map((g) => g.text.length));

/**
 * ヶ (ケ, ヵ) between kanji, outside the table because it only stands there (utils/sentence.ts): the old が "of" in
 * names (霞ヶ関, 亀ヶ谷), or after a number the counter か (三ヶ所). Words that hold it (ヶ月, 一ヶ月) win.
 */
export const KE_OF: GrammarEntry = entry('particle', 'ヶ', "of (in names)", 'The old が "of", kept in place names (霞[かすみ]ヶ関[せき]). Read が.', 'が');
export const KE_COUNTER: GrammarEntry = entry('particle', 'ヶ', 'counter', 'Counts things after a number (三[さん]ヶ所[しょ]: three places). Read か.', 'か');

/**
 * Spoken endings outside the table because they only stand in some places (utils/sentence.ts, "Spoken endings"): ん for の
 * (after a verb, an adjective, な or before 中), Kansai や for だ (before the end or a sentence-final particle), the eastern
 * べ and the sentence-final わ.
 */
export const NN_NO: GrammarEntry = entry(
  'particle',
  'ん',
  'explanation / one (casual の)',
  'Spoken の: explains or asks (怒[おこ]るん？: are you angry?), "one, thing" (そんなん: that sort of thing), or "of" before 中[なか] (頭[あたま]ん中[なか]).',
);
export const KANSAI_YA: GrammarEntry = entry('copula', 'や', 'is (Kansai だ)', 'Kansai だ (ほんまや: it is true; 誰[だれ]や: who is it?).');
export const EASTERN_BE: GrammarEntry = entry(
  'copula',
  'べ',
  "right? / let's (eastern べ: だろう / しよう)",
  'The べ of Kanto and Tohoku speech (from べし): a guess or "right?" (いいべ: it is fine, right?), or "let us" after a verb (行[い]くべ).',
);
export const FINAL_WA: GrammarEntry = entry(
  'particle',
  'わ',
  'emphasis (sentence end)',
  'Ends a sentence with emphasis: in Kansai said by everyone (帰[かえ]るわ: I am off home), elsewhere soft, mostly women (素敵[すてき]だわ).',
);
/** っと after the volitional, deciding to oneself (行こうっと), placed by utils/sentence.ts (docs/breakdown.md 7.6.8). */
export const VOLITIONAL_TTO: GrammarEntry = entry(
  'particle',
  'っと',
  "I think I'll … (to oneself)",
  'After the volitional, deciding something to yourself (買[か]いに行[い]こうっと: I think I will go and buy some).',
);

// How a sentence ends (utils/endings.ts): placed there by what is before them, never looked up by their letters.
export const PLEASE_DONT: GrammarEntry = entry('ending', 'で', "please don't …", '〜ないで at the end asks someone not to (気[き]にしないで). Short for 〜ないでください.');
export const WITHOUT: GrammarEntry = entry('ending', 'で', 'without … ing', '〜ないで before more words: without doing it, or, with a request after it, don’t … and (傘[かさ]を持[も]たないで出[で]かけた).');
export const NO_WAY: GrammarEntry = entry('ending', 'たまるか', 'no way!', '〜てたまるか: a strong “never” (負[ま]けてたまるか: like I’d lose!).');
export const SUBJECT_NO: GrammarEntry = entry('particle', 'の', 'subject (in a description)', 'Inside words that describe a noun, の can mark the subject, like が (人気[にんき]のある歌手[かしゅ]: a singer who is popular).');
export const WITH_LEFT: GrammarEntry = entry('ending', 'で', 'with … left so', 'After っぱなし or まま: the state something was left in (窓[まど]を開[あ]けっぱなしで寝[ね]た).');
export const SO_THAT_IS_WHY: GrammarEntry = entry('ending', 'で', 'so, that’s why', 'そういうわけで: “so, for that reason”.');
export const MONKA: GrammarEntry = entry('ending', 'もんか', 'no way!', 'A strong “never”: 負[ま]けるもんか means I will not lose. Also ものか.');
export const NOTHING_MUCH: GrammarEntry = entry('ending', '何でもない', 'it’s nothing', 'Said to brush something aside (ううん、何[なん]でもない: no, it’s nothing).');
export const SURE_YOU_DID: GrammarEntry = entry('ending', '嘘つけ', 'yeah, right!', 'Said to someone you do not believe. 嘘[うそ] is a lie.');
