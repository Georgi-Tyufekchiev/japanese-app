/** Matched prompts, never string substitutions. Answers are examples, not grading keys. */
export interface Transformation {
  source: string;
  task: string;
  answer: string;
  why: string;
}

const change = (source: string, task: string, answer: string, why: string): Transformation => ({ source, task, answer, why });

export const transformations: Readonly<Record<string, readonly Transformation[] | undefined>> = {
  dake: [
    change('水を飲みます。', 'Say you drink only water.', '水だけ飲みます。', 'だけ follows the thing you limit. You can also say 水だけを飲みます。'),
    change('本を買いました。', 'Say you bought just one book.', '本を一冊だけ買いました。', 'Putting だけ after 一冊 limits the quantity. 本だけ would limit what you bought.'),
    change('日曜日に休みます。', 'Say Sunday is your only day off.', '日曜日だけ休みます。', 'だけ follows the day you want to single out. Here it limits when you take time off.'),
  ],
  'counter-placement': [
    change('切手を買いました。', 'Say you bought five stamps.', '切手を五枚買いました。', '枚 counts flat things. Keep を after 切手 and put 五枚 before the verb.'),
    change('学生がいます。', 'Say there are three students.', '学生が三人います。', 'が marks the people who are there. 三人 adds how many.'),
    change('りんごを四つ買いました。', 'Ask how many apples the other person bought.', 'りんごをいくつ買いましたか。', 'Replace the number with いくつ and add か to ask the question.'),
  ],
  duration: [
    change('日本語を勉強しました。', 'Say you studied Japanese for two hours.', '日本語を二時間勉強しました。', '二時間 gives a duration. 二時に would tell us the time on the clock.'),
    change('京都に三日いました。', 'Ask how long the other person stayed in Kyoto.', '京都にどのくらいいましたか。', 'どのくらい replaces the duration. に still belongs to 京都.'),
    change('駅で待ちました。', 'Say you waited for half an hour.', '駅で三十分待ちました。', '三十分 goes directly before 待ちました. The place of the action keeps で.'),
  ],
  'gurai-goro': [
    change('七時に起きます。', 'Make the time approximate, around seven.', '七時ごろ起きます。', 'ごろ softens a clock time. 七時ごろに is also possible.'),
    change('七時間寝ました。', 'Say you slept for about seven hours.', '七時間ぐらい寝ました。', '七時間 is an amount of time. ぐらい tells us the amount is approximate.'),
    change('三時ごろ帰ります。', 'Say you will return in about three hours instead.', '三時間ぐらいで帰ります。', '三時 is a clock time. 三時間 is a duration, and で tells us how long it will take.'),
  ],
  'period-ni-kai': [
    change('プールに行きます。', 'Say you go to the pool twice a week.', '週に二回プールに行きます。', '週に sets the period for counting. 二回 counts visits. The second に marks the destination.'),
    change('月に一回映画を見ます。', 'Ask how many times a month the other person watches a film.', '月に何回映画を見ますか。', 'Keep 月に and replace 一回 with 何回. The question is about frequency.'),
    change('一日に三回薬を飲みます。', 'Change the frequency to twice a day.', '一日に二回薬を飲みます。', 'Keep 一日に because the period is still one day. Only the number of times changes.'),
  ],
  'go-de-nan': [
    change('「猫」は英語で何ですか。', 'Ask how to say “cat” in Japanese.', '「cat」は日本語で何ですか。', 'Put the word you know before は and the language you want before で.'),
    change('「朝」は英語で何ですか。', 'Answer with the English word “morning”.', '「朝」は英語で「morning」です。', 'The word you supply replaces 何. Drop the question marker か.'),
    change('「ありがとう」は英語で何ですか。', 'Ask for the Korean expression instead.', '「ありがとう」は韓国語で何ですか。', 'Only the language changes. で marks the language used to express the idea.'),
    change('「本」は英語で「book」です。', 'Turn this into a question asking for the English word.', '「本」は英語で何ですか。', '何 stands where the unknown word goes. Keep the language and add か.'),
  ],
  'sou-desu-ka': [
    change('そうです。', 'You just learned something new. Respond with “I see.”', 'そうですか。', 'With a falling tone this acknowledges new information. そうです confirms a statement.'),
    change('そうですか。', 'Agree with a friend who says the weather is lovely.', 'そうですね。', 'ね signals shared agreement. そうですか can sound like you are taking in new information.'),
  ],
  'wa-topic': [change('私は学生です。', 'Make your older sister the topic.', '姉は学生です。', '姉 means your own older sister here. は makes her the topic and is pronounced わ.')],
  'mo-also': [change('田中さんは先生です。', 'Say that you are a teacher too.', '私も先生です。', 'も takes the place of は to add you to the same group.')],
  'no-possessive': [change('これは本です。', 'Say this book belongs to your friend.', 'これは友達の本です。', 'The owner comes before の and the thing owned follows it.')],
  'ka-question': [change('これは日本語の本です。', 'Ask whether this is a Japanese-language book.', 'これは日本語の本ですか。', 'Keep the word order and add か after です.')],
  desu: [change('学生。', 'Give a polite answer meaning “I’m a student.”', '学生です。', 'です makes the noun a polite statement. The listener already knows who is answering.')],
  janai: [change('私は会社員です。', 'Say you are not a company employee.', '私は会社員じゃありません。', 'Replace です after the noun with じゃありません. ではありません is more formal.')],
  'kore-sore': [change('これは私の傘です。', 'Refer to the umbrella beside your listener instead.', 'それは私の傘です。', 'それ points to something near the other person. これ points to something near you.')],
  'ka-alternative': [change('これは紅茶ですか。', 'Offer two possibilities, black tea or coffee.', 'これは紅茶ですか、コーヒーですか。', 'Each option has its own ですか. The listener can name one of them.')],
  'koko-soko': [change('受付はここです。', 'Point to reception over there, away from both of you.', '受付はあそこです。', 'あそこ points to a place away from both speakers.')],
  'ni-target': [change('朝起きます。', 'Give a specific time, seven in the morning.', '朝七時に起きます。', 'に follows the clock time 七時. 朝 on its own usually needs no particle.')],
  'to-and': [change('パンを買います。', 'Add milk to the shopping list.', 'パンと牛乳を買います。', 'と joins the two items. One を marks the whole list as the object.')],
  'kara-made': [change('九時から働きます。', 'Add a finishing time of five in the afternoon.', '九時から午後五時まで働きます。', 'から marks the start and まで marks the end.')],
  'ne-yo': [change('今日は寒いです。', 'Invite someone standing beside you to agree.', '今日は寒いですね。', 'ね invites a shared reaction to the cold.')],
  masu: [change('毎朝走ります。', 'Say you did not run this morning.', '今朝は走りませんでした。', '今朝は sets this morning apart from your routine. ませんでした gives the polite past negative.')],
  'he-direction': [change('駅はあそこです。', 'Say you are heading to the station instead of pointing out where it is.', '駅へ行きます。', '駅 was the topic. Now it tells us where you are headed, so it takes へ, pronounced え.')],
  'qword-mo': [change('何を食べましたか。', 'Answer that you ate nothing.', '何も食べませんでした。', '何も pairs with a negative verb. You no longer need を here.')],
  'wo-object': [change('お茶があります。', 'Say you will drink the tea.', 'お茶を飲みます。', 'が introduced what was there. With 飲みます, the tea is what you drink, so it takes を.')],
  'de-place': [change('本を読みます。', 'Say that you read at the library.', '図書館で本を読みます。', 'で marks where the reading takes place. を still marks what you read.')],
  masenka: [change('映画を見ます。', 'Invite a friend to watch a film together.', '一緒に映画を見ませんか。', 'ませんか gives the listener room to accept or decline.')],
  'wo-suru': [change('日曜日にテニスをします。', 'Change the activity to studying Japanese.', '日曜日に日本語の勉強をします。', '日本語の勉強 names the activity. をします turns it into something you do.')],
  giving: [change('私は友達に本をあげました。', 'Describe the same gift from the recipient’s viewpoint.', '友達は私から本をもらいました。', 'With もらう the recipient becomes the topic and から identifies the giver.')],
  'mou-mada': [change('もう昼ご飯を食べましたか。', 'Answer briefly that you haven’t yet.', 'いいえ、まだです。', 'まだです leaves the action understood from the question.')],
  adjectives: [change('この店は高いです。', 'Say this shop is not expensive.', 'この店は高くないです。', 'Replace the last い with くない before です.')],
  kedo: [change('この部屋は小さいです。きれいです。', 'Join the ideas as a contrast using けど.', 'この部屋は小さいけど、きれいです。', 'けど links the small size to a positive feature that offsets it.')],
  'totemo-amari': [change('この映画はとても面白いです。', 'Say the film is not very interesting.', 'この映画はあまり面白くないです。', 'あまり goes with the negative 面白くない to soften the criticism.')],
  'ga-subject': [change('私は音楽を聞きます。', 'Say you like music.', '私は音楽が好きです。', '聞きます takes を for what you listen to. With 好きです, が marks what you like. 私は stays the topic.')],
  'kara-node': [change('時間がありません。行きません。', 'Make lack of time the reason using から.', '時間がありませんから、行きません。', 'Put から after the reason and follow it with the decision.')],
  doushite: [change('昨日早く帰りました。', 'Ask why the other person went home early yesterday.', 'どうして昨日早く帰りましたか。', 'どうして asks for the reason. Keep the past ending and add か.')],
  'yoku-zenzen': [change('日本語が少し分かります。', 'Say you understand no Japanese at all.', '日本語が全然分かりません。', '全然 with 分かりません makes the negative emphatic.')],
  'aru-iru': [change('庭に椅子があります。', 'Replace the chair with a cat.', '庭に猫がいます。', 'A living animal takes います. The location still takes に.')],
  'ya-nado': [change('箱の中に本と写真があります。', 'List books and photos as examples among other things.', '箱の中に本や写真などがあります。', 'や leaves the list open. など makes that especially clear.')],
  'position-words': [change('猫は机の上にいます。', 'Move the cat under the desk.', '猫は机の下にいます。', '机の下 names the space below the desk. に marks that space as the location.')],
  'yori-comparison': [change('電車は速いです。', 'Say the train is faster than the bus.', '電車はバスより速いです。', 'より follows the thing used as the comparison point.')],
  'adj-no': [change('赤い傘をください。', 'Ask for the red one without repeating “umbrella”.', '赤いのをください。', 'の stands in for the understood noun. Keep を after it.')],
  superlative: [change('夏が好きです。', 'Say you like summer best among the four seasons.', '四季の中で夏が一番好きです。', '四季の中で sets the group. 一番 marks summer as your top choice.')],
  'qword-ka': [change('何を食べますか。', 'Ask whether the listener would like something to eat.', '何か食べますか。', '何を asks which food. 何か means “something”, so the listener can simply say yes or no.')],
  tai: [change('京都へ行きます。', 'Express your wish to go to Kyoto.', '京都へ行きたいです。', 'Keep the stem 行き and replace ます with たいです.')],
  hoshii: [change('新しい靴を買います。', 'Say you want new shoes, without mentioning buying them.', '新しい靴が欲しいです。', 'が marks the thing you want with 欲しい.')],
  'ni-iku': [change('映画を見ます。', 'Say you are going out to see a film.', '映画を見に行きます。', '見 is the stem of 見ます. に links your purpose to 行きます.')],
};
