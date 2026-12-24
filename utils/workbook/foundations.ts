import type { Exercise, Skill } from '@/utils/grammarWorkbook';

// Review B and the learner's L6–7 model sentences, exchanges and weekend reading.
// The lesson is the earliest point for the whole exercise, including its example.
export function group(lesson: number, skill: Skill, example: string, instruction: string) {
  return (
    id: string, patternId: string, prompt: string, why: string,
    extras: Partial<Pick<Exercise, 'cue' | 'passage' | 'scene' | 'instruction'>> = {},
  ): Exercise => ({ key: 'w:' + id, lesson, skill, example, instruction, patternId, prompt, why, ...extras });
}

const particles = 'Fill in the missing particles.';
const ask = 'Use the reply to complete the question.';
const reply = 'Complete the exchange.';
const order = 'Put the tiles in order.';
const intro = group(1, 'particles', 'わたしはミラーです。', particles);
const identity = group(1, 'questions', 'お名前[なまえ]は？　ミラーです。', ask);
const possess = group(2, 'particles', 'これはイタリアの靴[くつ]です。', particles);
const time = group(4, 'particles', '昼[ひる]|11時[じゅういちじ]から夜[よる]|10時[じゅうじ]までです。', particles);
const clock = group(4, 'questions', '何時[なんじ]から何時[なんじ]までですか。', ask);
const travel = group(5, 'particles', 'わたしはブラジルから来[き]ました。', particles);
const trip = group(5, 'questions', 'わたしはブラジルから来[き]ました。', ask);
const action = group(6, 'particles', 'わたしは駅[えき]で新聞[しんぶん]を買[か]います。', particles);
const object = group(6, 'questions', '何[なに]を買[か]いますか。かばんを買[か]います。', ask);
const verb = group(6, 'forms', 'お酒[さけ]を飲[の]みますか。いいえ、飲[の]みません。', 'Match the time and the reply.');
const invite = group(6, 'conversation', 'いっしょに京都[きょうと]へ行[い]きませんか。ええ、いいですね。', reply);
const assemble = group(6, 'build', '本[ほん]・読[よ]みます → 本[ほん]を読[よ]みます。', order);
const tools = group(7, 'particles', 'わたしははしでごはんを食[た]べます。', particles);
const gift = group(7, 'conversation', '何[なに]をもらいましたか。花[はな]をもらいました。', reply);
const already = group(7, 'conversation', 'もう切手[きって]を買[か]いましたか。はい、もう買[か]いました。', reply);
const weekend = 'けさ図書館[としょかん]へ行[い]きました。図書館[としょかん]で太郎[たろう]ちゃんに会[あ]いました。いっしょにビデオを見[み]ました。太郎[たろう]ちゃんはスポーツのビデオを借[か]りました。わたしは旅行[りょこう]の本[ほん]を借[か]りました。';
const tomorrow = 'あしたは日曜日[にちようび]です。朝[あさ]、旅行[りょこう]の本[ほん]を読[よ]みます。午後[ごご]、デパートへ行[い]きます。花[はな]を買[か]います。母[はは]の誕生日[たんじょうび]のプレゼントです。';
const read = group(7, 'reading', '何[なに]を買[か]いますか。かばんを買[か]います。', 'Read the diary. Complete the answer.');

export const foundations = [
  intro('topic', 'wa-topic', 'わたし{は/の/か}ジョゼ・サントスです。', 'は marks the person being introduced. Read it as わ.'),
  identity('person', 'ka-question', 'あの人[ひと]は{だれ/何[なん]/わたし}ですか。\nミラーさんです。', 'The reply names a person. Ask who with だれ.'),
  group(1, 'conversation', '初[はじ]めまして。ミラーです。', 'Ask a stranger’s name politely.')('name', 'wa-topic',
    '{失礼[しつれい]ですが/どうぞ/いらっしゃいませ}、お名前[なまえ]は？\nミラーです。', '失礼[しつれい]ですが softens the question. は leaves the rest of the question understood.'),
  group(1, 'build', 'わたしはミラーです。', order)('self', 'desu',
    'わたし{は+ジョゼ・サントス+です}。', 'Put は after the topic and です after your name.'),
  group(2, 'forms', 'これはイタリアの靴[くつ]です。', 'Choose the form that goes before a noun.')('this', 'kore-sore',
    '{この/これ}傘[かさ]はタワポンさんのですか。', 'この comes before a noun. これ stands on its own.'),
  group(2, 'build', 'この傘[かさ]はタワポンさんのですか。', order)('shoes', 'no-possessive',
    'これは{イタリア+の+靴[くつ]+です}。', 'の links the origin to the item.', { instruction: 'Describe the shoes as Italian.' }),
  possess('umbrella', 'no-possessive', 'この傘[かさ]はタワポンさん{の/か/は}ですか。', 'の stands in for the thing belonging to the owner.'),
  possess('airline', 'no-possessive', 'ブラジルエアー{の/は/か}社員[しゃいん]です。', 'Put the company before の and the job after it.', { instruction: 'Say “an employee of Brazil Air”.' }),
  group(3, 'questions', 'これはイタリアの靴[くつ]です。', ask)('origin', 'koko-soko',
    '{どこ/だれ/いくら}のワインですか。\n日本[にほん]のです。', 'どこの asks about the place of origin here.'),
  group(3, 'conversation', 'これはイタリアの靴[くつ]です。', 'Ask where the wine is from. Then buy it.')('wine', 'kore-sore',
    'いらっしゃいませ。\n{どこ/いくら/だれ}のワインですか。\n日本[にほん]のです。|2,000円[にせんえん]です。\nじゃ、{これ/この}をください。', 'どこの asks the origin. これ can stand alone before を.'),
  group(3, 'build', 'これはイタリアの靴[くつ]です。', order)('wine-origin', 'no-possessive',
    'どこのワインですか。\n{日本[にほん]+の+です}。', 'の stands in for the wine that was just mentioned.', { instruction: 'Say the wine is from Japan.' }),
  group(3, 'questions', '日本[にほん]のです。', ask)('phone', 'ka-question',
    '「あすか」の電話番号[でんわばんごう]は{何番[なんばん]/だれ/どこ}ですか。\n|5275[ごにいななご]の|2725[にいななにいご]です。', '何番[なんばん] asks for a number such as a telephone number.'),
  time('hours', 'kara-made', '会社[かいしゃ]の昼休[ひるやす]みは|12時[じゅうにじ]{から/に/まで}|1時[いちじ]{まで/に/から}です。', 'から marks the start and まで marks the end.', { instruction: 'Lunch runs from noon until one.' }),
  clock('now', 'ka-question', '今[いま]、{何時[なんじ]/何曜日[なんようび]/だれ}ですか。\n|8時[はちじ]|50分[ごじゅっぷん]です。', '何時[なんじ] asks for the time on the clock.'),
  clock('day-off', 'ka-question', '休[やす]みは{何曜日[なんようび]/何時[なんじ]/だれ}ですか。\n日曜日[にちようび]です。', 'Sunday answers which day of the week.'),
  group(4, 'build', '昼[ひる]|11時[じゅういちじ]から夜[よる]|10時[じゅうじ]までです。', 'Build the lunch break from noon to one.')('noon', 'kara-made',
    '会社[かいしゃ]の昼休[ひるやす]みは|12時[じゅうにじ]{から+|1時[いちじ]+まで+です}。', 'Use から after the opening time and まで after the closing time.'),
  travel('train', 'he-direction', '電車[でんしゃ]{で/を/に}会社[かいしゃ]{へ=に/で/と}行[い]きました。', 'で marks transport. Both へ and に can mark the destination.'),
  trip('arrival', 'ka-question', 'カリナさん、{いつ/だれ/どこ}日本[にほん]へ来[き]ましたか。\n去年[きょねん]来[き]ました。', '去年[きょねん] answers a question about when. Use いつ without a particle.'),
  trip('company', 'to-and', '{だれ/どこ/いつ}と神戸[こうべ]へ行[い]きますか。\n友達[ともだち]と行[い]きます。', 'と follows the person you go with. だれと asks who that is.'),
  trip('transport', 'ka-question', '{何[なん]/いつ/だれ}で行[い]きますか。\n地下鉄[ちかてつ]で行[い]きます。', 'The reply names a means of transport. 何[なん]で asks how you get there.'),
  travel('bed', 'ni-target', '|12時[じゅうにじ]{に/で/と}寝[ね]ました。', 'に places the action at a specific clock time.'),
  action('dinner', 'wo-object', 'きのう友達[ともだち]{と/を/へ}お酒[さけ]{を/に/で}飲[の]みました。', 'と marks your companion and を marks what you drank.', { instruction: 'You drank with a friend yesterday.' }),
  action('canteen', 'de-place', '食堂[しょくどう]{で/へ/を}肉[にく]{と/に/で}野菜[やさい]{を/に/へ}食[た]べました。', 'The place of an action takes で. と joins both foods into the object marked by を.'),
  action('nothing', 'qword-mo', 'けさ何[なに]{も/を/で}食[た]べませんでした。', '何[なに]も with a negative verb means nothing.', { instruction: 'Say you ate nothing this morning.' }),
  object('where-buy', 'de-place', '{どこ/だれ/いつ}でそのかばんを買[か]いましたか。\nメキシコで買[か]いました。', 'The answer gives a place where something happened, so ask どこで.'),
  object('breakfast', 'wo-object', '毎朝[まいあさ]{何[なに]/どこ/いつ}を食[た]べますか。\nパンと卵[たまご]を食[た]べます。', 'The reply names the food. Ask what with 何[なに]を.'),
  verb('paper', 'masu', '毎朝[まいあさ]新聞[しんぶん]を読[よ]み{ます/ました}か。\nいいえ、読[よ]み{ません/ます/ました}。', 'A current habit uses ます. The negative reply ends in ません.', { instruction: 'Ask about a current habit. Answer no.' }),
  verb('television', 'masu', 'きのうテレビを見[み]{ました/ます}か。\nはい、見[み]{ました/ませんでした/ます}。', 'きのう puts both the question and the yes reply in the past.'),
  verb('last-night', 'masu', 'きのうの晩[ばん]テレビを見[み]ましたか。\nいいえ、見[み]{ませんでした/ません/ました}。', 'The polite past negative ends in ませんでした.'),
  invite('tennis', 'masenka', 'あしたテニスをし{ませんか/ましたか/ました}。\nええ、いいですね。', '〜ませんか invites someone to do something together.', { instruction: 'Invite a friend to play tennis tomorrow.' }),
  invite('meeting', 'masenka', 'じゃ、あした|10時[じゅうじ]に駅[えき]で会[あ]い{ましょう/ました/ませんでした}。\nわかりました。', '〜ましょう proposes a plan for both speakers.', { instruction: 'Suggest meeting at ten tomorrow.' }),
  invite('tomorrow', 'masenka', 'あした、いっしょに京都[きょうと]へ行[い]き{ませんか/ましたか}。\nあしたですか。あしたは{ちょっと/どうぞ}……。\nそうですか。\nすみません。', 'An invitation ends in ませんか. A trailing ちょっと signals hesitation or a soft refusal.', { instruction: 'Invite a friend, then politely decline.', cue: 'あした' }),
  assemble('newspaper', 'wo-object', 'わたしは駅[えき]で{新聞[しんぶん]+を+買[か]います}。', 'Put を between the thing you buy and the verb.'),
  assemble('break', 'masenka', '{ちょっと+休[やす]み+ましょう}。', 'Attach ましょう to the same stem as ます.', { instruction: 'Build “Let’s take a short break”.', cue: '休[やす]みます' }),
  tools('email', 'de-place', 'メール{で/に/から}レポート{を/へ/で}送[おく]りました。', 'で marks the means of sending it. を marks what you sent.'),
  tools('english', 'go-de-nan', '「さようなら」は英語[えいご]{で/へ/を}何[なん]ですか。', 'Use the language followed by で to ask how to say something in it.'),
  tools('letter', 'ni-target', 'わたしはきのう彼女[かのじょ]{に=へ/で/を}手紙[てがみ]{を/に/で}書[か]きました。', 'Both に and へ can mark the addressee. を marks what you wrote.', { instruction: 'You wrote a letter to her yesterday.' }),
  tools('souvenir', 'giving', 'わたしは友達[ともだち]{に=から/で/を}お土産[みやげ]{を/に/へ}もらいました。', 'With もらいました the giver can take に or から. The gift takes を.'),
  gift('necktie', 'giving', 'そのネクタイ、すてきですね。\nこれですか。誕生日[たんじょうび]に彼女[かのじょ]に{もらいました/あげました}。', 'The wearer received the tie, so use もらいました.', { instruction: 'Explain that she gave you the tie.' }),
  gift('card', 'wo-suru', 'もう宿題[しゅくだい]を{しました/します}か。\nいいえ、まだです。', '宿題[しゅくだい]をします means to do homework.', { instruction: 'Ask whether the homework is done.' }),
  group(7, 'questions', '花[はな]をもらいました。', ask)('giver', 'giving',
    '{だれ/どこ/いつ}にプレゼントをもらいましたか。\n彼[かれ]にもらいました。', 'With もらいました, だれに asks who the gift came from.'),
  already('lunch', 'mou-mada', '{もう/まだ}昼[ひる]ごはんを食[た]べましたか。\nいいえ、{まだ/もう}です。{これから/きのう}食[た]べます。', 'もう asks if it has happened yet. まだです means “not yet”. これから points forward.', { instruction: 'Ask if lunch is over. Say you’re about to eat.' }),
  already('christmas', 'mou-mada', 'もうクリスマスカードを書[か]きましたか。\nはい、{もう/まだ}書[か]きました。', 'もう with the past verb confirms it is already done.'),
  already('parcel', 'mou-mada', 'もう荷物[にもつ]を送[おく]りましたか。\nいいえ、{まだです/もう送[おく]りました}。きょうの午後[ごご]、送[おく]ります。', 'The afternoon plan is still ahead, so the reply is まだです.'),
  already('lunch-plan', 'masenka', 'もう昼[ひる]ごはんを食[た]べましたか。\nいいえ、{まだです/もう食[た]べました}。\nこれから食[た]べます。いっしょに食[た]べ{ませんか/ましたか}。', 'まだです leaves the meal open. The final ませんか invites the other person along.', { instruction: 'Say you haven’t eaten yet, then invite the other person.' }),
  read('library', 'de-place', 'どこで太郎[たろう]ちゃんに会[あ]いましたか。\n{図書館[としょかん]/デパート/駅[えき]}で会[あ]いました。', 'The second sentence gives the meeting place with で.', { passage: weekend }),
  read('borrow', 'wo-object', '太郎[たろう]ちゃんは何[なに]を借[か]りましたか。\n{スポーツのビデオ/旅行[りょこう]の本[ほん]}を借[か]りました。', 'Follow the topic before は. The narrator borrowed the travel book.', { passage: weekend }),
  read('present', 'no-possessive', 'だれの誕生日[たんじょうび]のプレゼントですか。\n{母[はは]/友達[ともだち]/先生[せんせい]}の誕生日[たんじょうび]のプレゼントです。', 'The final sentence links the birthday to the narrator’s mother with の.', { passage: tomorrow }),
  read('when-read', 'masu', 'いつ旅行[りょこう]の本[ほん]を読[よ]みますか。\n{あしたの朝[あさ]/きのうの朝[あさ]/あしたの午後[ごご]}、読[よ]みます。', 'The writer plans to read in the morning. The department store comes in the afternoon.', { passage: tomorrow }),
];
