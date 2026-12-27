/** Matched prompts, never string substitutions. Answers are examples, not grading keys. Every kanji has its reading. */
export interface Transformation {
  source: string;
  task: string;
  answer: string;
  why: string;
}

const change = (source: string, task: string, answer: string, why: string): Transformation => ({ source, task, answer, why });

export const transformations: Readonly<Record<string, readonly Transformation[] | undefined>> = {
  dake: [
    change('水[みず]を飲[の]みます。', 'Say you drink only water.', '水[みず]だけ飲[の]みます。', 'だけ follows the thing you limit. You can also say 水[みず]だけを飲[の]みます。'),
    change('本[ほん]を買[か]いました。', 'Say you bought just one book.', '本[ほん]を一冊[いっさつ]だけ買[か]いました。', 'Putting だけ after 一冊[いっさつ] limits the quantity. 本[ほん]だけ would limit what you bought.'),
    change('日曜日[にちようび]に休[やす]みます。', 'Say Sunday is your only day off.', '日曜日[にちようび]だけ休[やす]みます。', 'だけ follows the day you want to single out. Here it limits when you take time off.'),
  ],
  'counter-placement': [
    change('切手[きって]を買[か]いました。', 'Say you bought five stamps.', '切手[きって]を五枚[ごまい]買[か]いました。', '枚[まい] counts flat things. Keep を after 切手[きって] and put 五枚[ごまい] before the verb.'),
    change('学生[がくせい]がいます。', 'Say there are three students.', '学生[がくせい]が三人[さんにん]います。', 'が marks the people who are there. 三人[さんにん] adds how many.'),
    change('りんごを四[よっ]つ買[か]いました。', 'Ask how many apples the other person bought.', 'りんごをいくつ買[か]いましたか。', 'Replace the number with いくつ and add か to ask the question.'),
  ],
  duration: [
    change('日本語[にほんご]を勉強[べんきょう]しました。', 'Say you studied Japanese for two hours.', '日本語[にほんご]を二時間[にじかん]勉強[べんきょう]しました。', '二時間[にじかん] gives a duration. 二時[にじ]に would tell us the time on the clock.'),
    change('京都[きょうと]に三日[みっか]いました。', 'Ask how long the other person stayed in Kyoto.', '京都[きょうと]にどのくらいいましたか。', 'どのくらい replaces the duration. に still belongs to 京都[きょうと].'),
    change('駅[えき]で待[ま]ちました。', 'Say you waited for half an hour.', '駅[えき]で三十分[さんじゅっぷん]待[ま]ちました。', '三十分[さんじゅっぷん] goes directly before 待[ま]ちました. The place of the action keeps で.'),
  ],
  'gurai-goro': [
    change('七時[しちじ]に起[お]きます。', 'Make the time approximate, around seven.', '七時[しちじ]ごろ起[お]きます。', 'ごろ softens a clock time. 七時[しちじ]ごろに is also possible.'),
    change('七時間[しちじかん]寝[ね]ました。', 'Say you slept for about seven hours.', '七時間[しちじかん]ぐらい寝[ね]ました。', '七時間[しちじかん] is an amount of time. ぐらい tells us the amount is approximate.'),
    change('三時[さんじ]ごろ帰[かえ]ります。', 'Say you will return in about three hours instead.', '三時間[さんじかん]ぐらいで帰[かえ]ります。', '三時[さんじ] is a clock time. 三時間[さんじかん] is a duration, and で tells us how long it will take.'),
  ],
  'period-ni-kai': [
    change('プールに行[い]きます。', 'Say you go to the pool twice a week.', '週[しゅう]に二回[にかい]プールに行[い]きます。', '週[しゅう]に sets the period for counting. 二回[にかい] counts visits. The second に marks the destination.'),
    change('月[つき]に一回[いっかい]映画[えいが]を見[み]ます。', 'Ask how many times a month the other person watches a film.', '月[つき]に何回[なんかい]映画[えいが]を見[み]ますか。', 'Keep 月[つき]に and replace 一回[いっかい] with 何回[なんかい]. The question is about frequency.'),
    change('一日[いちにち]に三回[さんかい]薬[くすり]を飲[の]みます。', 'Change the frequency to twice a day.', '一日[いちにち]に二回[にかい]薬[くすり]を飲[の]みます。', 'Keep 一日[いちにち]に because the period is still one day. Only the number of times changes.'),
  ],
  'go-de-nan': [
    change('「猫[ねこ]」は英語[えいご]で何[なん]ですか。', 'Ask how to say “cat” in Japanese.', '「cat」は日本語[にほんご]で何[なん]ですか。', 'Put the word you know before は and the language you want before で.'),
    change('「朝[あさ]」は英語[えいご]で何[なん]ですか。', 'Answer with the English word “morning”.', '「朝[あさ]」は英語[えいご]で「morning」です。', 'The word you supply replaces 何[なに]. Drop the question marker か.'),
    change('「ありがとう」は英語[えいご]で何[なん]ですか。', 'Ask for the Korean expression instead.', '「ありがとう」は韓国語[かんこくご]で何[なん]ですか。', 'Only the language changes. で marks the language used to express the idea.'),
    change('「本[ほん]」は英語[えいご]で「book」です。', 'Turn this into a question asking for the English word.', '「本[ほん]」は英語[えいご]で何[なん]ですか。', '何[なに] stands where the unknown word goes. Keep the language and add か.'),
  ],
  'sou-desu-ka': [
    change('そうです。', 'You just learned something new. Respond with “I see.”', 'そうですか。', 'With a falling tone this acknowledges new information. そうです confirms a statement.'),
    change('そうですか。', 'Agree with a friend who says the weather is lovely.', 'そうですね。', 'ね signals shared agreement. そうですか can sound like you are taking in new information.'),
  ],
  'wa-topic': [change('私[わたし]は学生[がくせい]です。', 'Make your older sister the topic.', '姉[あね]は学生[がくせい]です。', '姉[あね] means your own older sister here. は makes her the topic and is pronounced わ.')],
  'mo-also': [change('田中[たなか]さんは先生[せんせい]です。', 'Say that you are a teacher too.', '私[わたし]も先生[せんせい]です。', 'も takes the place of は to add you to the same group.')],
  'no-possessive': [change('これは本[ほん]です。', 'Say this book belongs to your friend.', 'これは友達[ともだち]の本[ほん]です。', 'The owner comes before の and the thing owned follows it.')],
  'ka-question': [change('これは日本語[にほんご]の本[ほん]です。', 'Ask whether this is a Japanese-language book.', 'これは日本語[にほんご]の本[ほん]ですか。', 'Keep the word order and add か after です.')],
  desu: [change('学生[がくせい]。', 'Give a polite answer meaning “I’m a student.”', '学生[がくせい]です。', 'です makes the noun a polite statement. The listener already knows who is answering.')],
  janai: [change('私[わたし]は会社員[かいしゃいん]です。', 'Say you are not a company employee.', '私[わたし]は会社員[かいしゃいん]じゃありません。', 'Replace です after the noun with じゃありません. ではありません is more formal.')],
  'kore-sore': [change('これは私[わたし]の傘[かさ]です。', 'Refer to the umbrella beside your listener instead.', 'それは私[わたし]の傘[かさ]です。', 'それ points to something near the other person. これ points to something near you.')],
  'ka-alternative': [change('これは紅茶[こうちゃ]ですか。', 'Offer two possibilities, black tea or coffee.', 'これは紅茶[こうちゃ]ですか、コーヒーですか。', 'Each option has its own ですか. The listener can name one of them.')],
  'koko-soko': [change('受付[うけつけ]はここです。', 'Point to reception over there, away from both of you.', '受付[うけつけ]はあそこです。', 'あそこ points to a place away from both speakers.')],
  'ni-target': [change('朝[あさ]起[お]きます。', 'Give a specific time, seven in the morning.', '朝[あさ]七時[しちじ]に起[お]きます。', 'に follows the clock time 七時[しちじ]. 朝[あさ] on its own usually needs no particle.')],
  'to-and': [change('パンを買[か]います。', 'Add milk to the shopping list.', 'パンと牛乳[ぎゅうにゅう]を買[か]います。', 'と joins the two items. One を marks the whole list as the object.')],
  'kara-made': [change('九時[くじ]から働[はたら]きます。', 'Add a finishing time of five in the afternoon.', '九時[くじ]から午後[ごご]五時[ごじ]まで働[はたら]きます。', 'から marks the start and まで marks the end.')],
  'ne-yo': [change('今日[きょう]は寒[さむ]いです。', 'Invite someone standing beside you to agree.', '今日[きょう]は寒[さむ]いですね。', 'ね invites a shared reaction to the cold.')],
  masu: [change('毎朝[まいあさ]走[はし]ります。', 'Say you did not run this morning.', '今朝[けさ]は走[はし]りませんでした。', '今朝[けさ]は sets this morning apart from your routine. ませんでした gives the polite past negative.')],
  'he-direction': [change('駅[えき]はあそこです。', 'Say you are heading to the station instead of pointing out where it is.', '駅[えき]へ行[い]きます。', '駅[えき] was the topic. Now it tells us where you are headed, so it takes へ, pronounced え.')],
  'qword-mo': [change('何[なに]を食[た]べましたか。', 'Answer that you ate nothing.', '何[なに]も食[た]べませんでした。', '何[なに]も pairs with a negative verb. You no longer need を here.')],
  'wo-object': [change('お茶[ちゃ]があります。', 'Say you will drink the tea.', 'お茶[ちゃ]を飲[の]みます。', 'が introduced what was there. With 飲[の]みます, the tea is what you drink, so it takes を.')],
  'de-place': [change('本[ほん]を読[よ]みます。', 'Say that you read at the library.', '図書館[としょかん]で本[ほん]を読[よ]みます。', 'で marks where the reading takes place. を still marks what you read.')],
  masenka: [change('映画[えいが]を見[み]ます。', 'Invite a friend to watch a film together.', '一緒[いっしょ]に映画[えいが]を見[み]ませんか。', 'ませんか gives the listener room to accept or decline.')],
  'wo-suru': [change('日曜日[にちようび]にテニスをします。', 'Change the activity to studying Japanese.', '日曜日[にちようび]に日本語[にほんご]の勉強[べんきょう]をします。', '日本語[にほんご]の勉強[べんきょう] names the activity. をします turns it into something you do.')],
  giving: [change('マリアさんはサントスさんに本[ほん]をあげました。', 'Describe the same gift from the recipient’s viewpoint.', 'サントスさんはマリアさんから本[ほん]をもらいました。', 'With もらう the recipient becomes the topic and から identifies the giver.')],
  'mou-mada': [change('もう昼[ひる]ご飯[はん]を食[た]べましたか。', 'Answer briefly that you haven’t yet.', 'いいえ、まだです。', 'まだです leaves the action understood from the question.')],
  adjectives: [change('この店[みせ]は高[たか]いです。', 'Say this shop is not expensive.', 'この店[みせ]は高[たか]くないです。', 'Replace the last い with くない before です.')],
  kedo: [change('この部屋[へや]は小[ちい]さいです。きれいです。', 'Join the ideas as a contrast using けど.', 'この部屋[へや]は小[ちい]さいけど、きれいです。', 'けど links the small size to a positive feature that offsets it.')],
  'totemo-amari': [change('この映画[えいが]はとても面白[おもしろ]いです。', 'Say the film is not very interesting.', 'この映画[えいが]はあまり面白[おもしろ]くないです。', 'あまり goes with the negative 面白[おもしろ]くない to soften the criticism.')],
  'ga-subject': [change('私[わたし]は音楽[おんがく]を聞[き]きます。', 'Say you like music.', '私[わたし]は音楽[おんがく]が好[す]きです。', '聞[き]きます takes を for what you listen to. With 好[す]きです, が marks what you like. 私[わたし]は stays the topic.')],
  'kara-node': [change('時間[じかん]がありません。行[い]きません。', 'Make lack of time the reason using から.', '時間[じかん]がありませんから、行[い]きません。', 'Put から after the reason and follow it with the decision.')],
  doushite: [change('昨日[きのう]早[はや]く帰[かえ]りました。', 'Ask why the other person went home early yesterday.', 'どうして昨日[きのう]早[はや]く帰[かえ]りましたか。', 'どうして asks for the reason. Keep the past ending and add か.')],
  'yoku-zenzen': [change('日本語[にほんご]が少[すこ]し分[わ]かります。', 'Say you understand no Japanese at all.', '日本語[にほんご]が全然[ぜんぜん]分[わ]かりません。', '全然[ぜんぜん] with 分[わ]かりません makes the negative emphatic.')],
  'aru-iru': [change('庭[にわ]に椅子[いす]があります。', 'Replace the chair with a cat.', '庭[にわ]に猫[ねこ]がいます。', 'A living animal takes います. The location still takes に.')],
  'ya-nado': [change('箱[はこ]の中[なか]に本[ほん]と写真[しゃしん]があります。', 'List books and photos as examples among other things.', '箱[はこ]の中[なか]に本[ほん]や写真[しゃしん]などがあります。', 'や leaves the list open. など makes that especially clear.')],
  'position-words': [change('猫[ねこ]は机[つくえ]の上[うえ]にいます。', 'Move the cat under the desk.', '猫[ねこ]は机[つくえ]の下[した]にいます。', '机[つくえ]の下[した] names the space below the desk. に marks that space as the location.')],
  'yori-comparison': [change('電車[でんしゃ]は速[はや]いです。', 'Say the train is faster than the bus.', '電車[でんしゃ]はバスより速[はや]いです。', 'より follows the thing used as the comparison point.')],
  'adj-no': [change('赤[あか]い傘[かさ]をください。', 'Ask for the red one without repeating “umbrella”.', '赤[あか]いのをください。', 'の stands in for the understood noun. Keep を after it.')],
  superlative: [change('夏[なつ]が好[す]きです。', 'Say you like summer best among the four seasons.', '四季[しき]の中[なか]で夏[なつ]が一番[いちばん]好[す]きです。', '四季[しき]の中[なか]で sets the group. 一番[いちばん] marks summer as your top choice.')],
  'qword-ka': [change('何[なに]を食[た]べますか。', 'Ask whether the listener would like something to eat.', '何[なに]か食[た]べますか。', '何[なに]を asks which food. 何[なに]か means “something”, so the listener can simply say yes or no.')],
  tai: [change('京都[きょうと]へ行[い]きます。', 'Express your wish to go to Kyoto.', '京都[きょうと]へ行[い]きたいです。', 'Keep the stem 行[い]き and replace ます with たいです.')],
  hoshii: [change('新[あたら]しい靴[くつ]を買[か]います。', 'Say you want new shoes, without mentioning buying them.', '新[あたら]しい靴[くつ]が欲[ほ]しいです。', 'が marks the thing you want with 欲[ほ]しい.')],
  'ni-iku': [change('映画[えいが]を見[み]ます。', 'Say you are going out to see a film.', '映画[えいが]を見[み]に行[い]きます。', '見[み] is the stem of 見[み]ます. に links your purpose to 行[い]きます.')],
};
