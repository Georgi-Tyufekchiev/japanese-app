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
  group(1, 'particles', 'わたしも学生[がくせい]です。', particles)('too', 'mo-also',
    'ミラーさんは会社員[かいしゃいん]です。\nグプタさん{も/の/か}会社員[かいしゃいん]です。', 'も takes the place of は and means “too”.', { instruction: 'Say Gupta is a company employee too.' }),
  group(1, 'conversation', 'わたしも学生[がくせい]です。', reply)('neither', 'mo-also',
    'わたしは学生[がくせい]じゃありません。\nわたしも学生[がくせい]{じゃありません/です}。', 'も with a negative means “not either”, so the verb stays negative.', { instruction: 'Say you are not a student either.' }),
  intro('topic', 'wa-topic', 'わたし{は/の/か}ジョゼ・サントスです。', 'は marks the person being introduced. Read it as わ.'),
  identity('person', 'ka-question', 'あの人[ひと]は{だれ/何[なん]/わたし}ですか。\nミラーさんです。', 'The reply names a person. Ask who with だれ.'),
  group(1, 'conversation', '初[はじ]めまして。ミラーです。', 'Ask a stranger’s name politely.')('name', 'ka-question',
    '{失礼[しつれい]ですが/どうぞ/いらっしゃいませ}、お名前[なまえ]は？\nミラーです。', '失礼[しつれい]ですが softens the question. は leaves the rest of the question understood.'),
  group(1, 'build', 'わたしはミラーです。', order)('self', 'desu',
    'わたし{は+ジョゼ・サントス+です}。', 'Put は after the topic and です after your name.'),
  group(2, 'forms', 'これはイタリアの靴[くつ]です。', 'Choose the form that goes before a noun.')('this', 'kore-sore',
    '{この/これ}傘[かさ]はタワポンさんのですか。', 'この comes before a noun. これ stands on its own.'),
  group(2, 'build', 'この傘[かさ]はタワポンさんのですか。', order)('shoes', 'no-possessive',
    'これは{イタリア+の+靴[くつ]+です}。', 'の links the origin to the item.', { instruction: 'Describe the shoes as Italian.' }),
  possess('umbrella', 'no-possessive', 'この傘[かさ]はタワポンさん{の/か/は}ですか。', 'の stands in for the thing belonging to the owner.'),
  possess('airline', 'no-possessive', 'ブラジルエアー{の/は/か}社員[しゃいん]です。', 'Put the company before の and the job after it.', { instruction: 'Say “an employee of Brazil Air”.' }),
  group(2, 'conversation', 'そうですか。知[し]りませんでした。', reply)('i-see', 'sou-desu-ka',
    'それは雑誌[ざっし]ですか。\nいいえ、手帳[てちょう]です。\n{そうですか/そうです/いいえ、違[ちが]います}。', 'You have just learned something new: そうですか, “I see”.', { instruction: 'Show that you have understood.' }),
  group(2, 'conversation', 'これは本[ほん]ですか。はい、そうです。', reply)('thats-right', 'sou-desu-ka',
    'これは日本語[にほんご]の本[ほん]ですか。\nはい、{そうです/そうですか}。', 'そうです confirms a question about a noun. With か it is “I see”.', { instruction: 'Answer yes.' }),
  group(2, 'questions', 'お茶[ちゃ]ですか、コーヒーですか。コーヒーです。', 'Complete the choice of two.')('one-or-seven', 'ka-alternative',
    'これは「|9[きゅう]」ですか、「|7[なな]」{ですか/です}。\n「|9[きゅう]」です。', 'Both halves are questions, so both end in ですか.'),
  group(2, 'conversation', '「|9[きゅう]」ですか、「|7[なな]」ですか。「|9[きゅう]」です。', reply)('which-drink', 'ka-alternative',
    'お茶[ちゃ]ですか、コーヒーですか。\n{コーヒーです/はい、そうです/いいえ、違[ちが]います}。', 'Answer a choice with the one it is, never with はい or いいえ.'),
  group(3, 'questions', '受付[うけつけ]はどこですか。あそこです。', ask)('toilet', 'koko-soko',
    'すみません。トイレは{どこ/だれ/いつ}ですか。\nあちらです。', 'あちら, “over there”, answers どこ, “where”.'),
  group(3, 'conversation', '受付[うけつけ]はどこですか。あそこです。', reply)('stairs', 'koko-soko',
    'エレベーターはどこですか。\n{あそこ/あの/どこ}です。', 'あそこ points to a place over there. あの needs a noun after it, and どこ asks.', { instruction: 'Point to where it is.' }),
  group(3, 'questions', 'これはイタリアの靴[くつ]です。', ask)('origin', 'no-possessive',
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
  group(4, 'conversation', 'いい天気[てんき]ですね。', reply)('check-time', 'ne-yo',
    '会議[かいぎ]は|3時[さんじ]からです。\n|3時[さんじ]からです{ね/よ}。\nはい、そうです。', 'ね checks what you just heard. よ would tell the other person something new.', { instruction: 'Repeat the time to check it.' }),
  group(4, 'conversation', 'いい天気[てんき]ですね。', reply)('hard-work', 'ne-yo',
    '毎日[まいにち]|10時[じゅうじ]まで働[はたら]きます。\n大変[たいへん]です{ね/よ}。', 'ね shares the other person’s feeling. よ would tell them something they don’t know.', { instruction: 'Show sympathy.' }),
  group(5, 'conversation', '次[つぎ]の駅[えき]ですよ。', reply)('next-train', 'ne-yo',
    'この電車[でんしゃ]は京都[きょうと]へ行[い]きますか。\nいいえ、行[い]きません。次[つぎ]の電車[でんしゃ]です{よ/ね/か}。', 'よ gives the listener information they don’t have.', { instruction: 'Tell a stranger which train to take.' }),
  group(5, 'particles', '東京[とうきょう]にも行[い]きました。', particles)('osaka-too', 'mo-also',
    'きのう京都[きょうと]へ行[い]きました。大阪[おおさか]{へも/もへ/がも}行[い]きました。', 'も comes after へ. It only takes the place of は, が and を.', { instruction: 'Say you went to Osaka too.' }),
  travel('train', 'he-direction', '電車[でんしゃ]{で/を/に}会社[かいしゃ]{へ=に/で/と}行[い]きました。', 'で marks transport. Both へ and に can mark the destination.'),
  trip('arrival', 'ka-question', 'カリナさん、{いつ/だれ/どこ}日本[にほん]へ来[き]ましたか。\n去年[きょねん]来[き]ました。', '去年[きょねん] answers a question about when. Use いつ without a particle.'),
  trip('company', 'to-and', '{だれ/どこ/いつ}と神戸[こうべ]へ行[い]きますか。\n友達[ともだち]と行[い]きます。', 'と follows the person you go with. だれと asks who that is.'),
  trip('transport', 'ka-question', '{何[なん]/いつ/だれ}で行[い]きますか。\n地下鉄[ちかてつ]で行[い]きます。', 'The reply names a means of transport. 何[なん]で asks how you get there.'),
  travel('bed', 'ni-target', '|12時[じゅうにじ]{に/で/と}寝[ね]ました。', 'に places the action at a specific clock time.'),
  action('dinner', 'wo-object', 'きのう友達[ともだち]{と/を/へ}お酒[さけ]{を/に/で}飲[の]みました。', 'と marks your companion and を marks what you drank.', { instruction: 'You drank with a friend yesterday.' }),
  action('egg-too', 'mo-also', 'けさパンを食[た]べました。卵[たまご]{も/に/で}食[た]べました。', 'も takes the place of を: eggs too.', { instruction: 'Say you ate eggs too.' }),
  group(6, 'conversation', '夜[よる]は友達[ともだち]とゲームをします。', reply)('do-what', 'wo-suru',
    '日曜日[にちようび]に何[なに]を{しますか/行[い]きますか}。\n友達[ともだち]とテニスを{します/行[い]きます}。', '何[なに]をしますか asks what you do. A sport takes をします.'),
  group(6, 'build', 'テニスをします。', order)('soccer', 'wo-suru',
    'きのう友達[ともだち]と{サッカー+を+しました}。', 'Name the sport, then をします. しました is the past.', { instruction: 'Say you played soccer with a friend.' }),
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
  tools('email', 'de-place', 'メール{で/に/を}レポート{を/へ/で}送[おく]りました。', 'で marks the means of sending it. を marks what you sent.'),
  tools('english', 'go-de-nan', '「さようなら」は英語[えいご]{で/へ/を}何[なん]ですか。', 'Use the language followed by で to ask how to say something in it.'),
  tools('letter', 'ni-target', 'わたしはきのう彼女[かのじょ]{に=へ/で/を}手紙[てがみ]{を/に/で}書[か]きました。', 'Both に and へ can mark the addressee. を marks what you wrote.', { instruction: 'You wrote a letter to her yesterday.' }),
  tools('souvenir', 'giving', 'わたしは友達[ともだち]{に=から/で/を}お土産[みやげ]{を/に/へ}もらいました。', 'With もらいました the giver can take に or から. The gift takes を.'),
  gift('necktie', 'giving', 'そのネクタイ、すてきですね。\nこれですか。誕生日[たんじょうび]に彼女[かのじょ]に{もらいました/あげました}。', 'The wearer received the tie, so use もらいました.', { instruction: 'Explain that she gave you the tie.' }),
  gift('card', 'mou-mada', 'もう宿題[しゅくだい]を{しました/します}か。\nいいえ、まだです。', 'もう asks if it is already done, so the verb is in the past.', { instruction: 'Ask whether the homework is done.' }),
  group(7, 'questions', '花[はな]をもらいました。', ask)('giver', 'giving',
    '{だれ/どこ/いつ}にプレゼントをもらいましたか。\n彼[かれ]にもらいました。', 'With もらいました, だれに asks who the gift came from.'),
  already('lunch', 'mou-mada', '{もう/まだ}昼[ひる]ごはんを食[た]べましたか。\nいいえ、{まだ/もう}です。{これから/きのう}食[た]べます。', 'もう asks if it has happened yet. まだです means “not yet”. これから points forward.', { instruction: 'Ask if lunch is over. Say you’re about to eat.' }),
  already('christmas', 'mou-mada', 'もうクリスマスカードを書[か]きましたか。\nはい、{もう/まだ}書[か]きました。', 'もう with the past verb confirms it is already done.'),
  already('parcel', 'mou-mada', 'もう荷物[にもつ]を送[おく]りましたか。\nいいえ、{まだです/もう送[おく]りました}。きょうの午後[ごご]、送[おく]ります。', 'The afternoon plan is still ahead, so the reply is まだです.'),
  already('lunch-plan', 'masenka', 'もう昼[ひる]ごはんを食[た]べましたか。\nいいえ、まだです。\nこれから食[た]べます。いっしょに食[た]べ{ませんか/ましたか}。', 'ませんか invites the other person along. ましたか would ask if they ate.', { instruction: 'Invite the other person to eat with you.' }),
  read('library', 'de-place', 'どこで太郎[たろう]ちゃんに会[あ]いましたか。\n{図書館[としょかん]/デパート/駅[えき]}で会[あ]いました。', 'The second sentence gives the meeting place with で.', { passage: weekend }),
  read('borrow', 'wa-topic', '太郎[たろう]ちゃんは何[なに]を借[か]りましたか。\n{スポーツのビデオ/旅行[りょこう]の本[ほん]}を借[か]りました。', 'は names who each sentence is about. The narrator borrowed the travel book.', { passage: weekend }),
  read('present', 'no-possessive', 'だれの誕生日[たんじょうび]のプレゼントですか。\n{母[はは]/友達[ともだち]/先生[せんせい]}の誕生日[たんじょうび]のプレゼントです。', 'The final sentence links the birthday to the narrator’s mother with の.', { passage: tomorrow }),
  read('when-read', 'masu', 'いつ旅行[りょこう]の本[ほん]を読[よ]みますか。\n{あしたの朝[あさ]/きのうの朝[あさ]/あしたの午後[ごご]}、読[よ]みます。', 'ます also covers plans, so あした fits. The department store comes in the afternoon.', { passage: tomorrow }),
];
