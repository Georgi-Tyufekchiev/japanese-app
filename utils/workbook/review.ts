import { group } from './foundations';

// L11–12, Review C and the conversation roundup.
const counter = group(11, 'questions', 'りんごをいくつ買[か]いましたか。|4つ[よっつ]買[か]いました。', 'Match the counter in the reply.');
const duration = group(11, 'questions', '何日[なんにち]会社[かいしゃ]を休[やす]みましたか。|4日[よっか]休[やす]みました。', 'Ask how long, using the unit in the answer.');
const empty = group(11, 'particles', '電車[でんしゃ]で|1時間[いちじかん]かかります。', 'Use × where no particle is needed.');
const often = group(11, 'build', '|1か月[いっかげつ]に何回[なんかい]映画[えいが]を見[み]ますか。', 'Ask how many times per week.');
const count = group(11, 'scene', 'りんごを|4つ[よっつ]買[か]いました。', 'Count what you see in the classroom.');
const story = group(11, 'reading', '切手[きって]を何枚[なんまい]買[か]いますか。|2枚[にまい]買[か]います。', 'Read the passage and complete the question.');
const past = group(12, 'forms', 'きのう・涼[すず]しい → きのうは涼[すず]しかったです。', 'Change the cue to the polite past.');
const noun = group(12, 'forms', 'きのう・いい天気[てんき] → きのうはいい天気[てんき]でした。', 'Change the cue to the polite past.');
const no = group(12, 'forms', '旅行[りょこう]は楽[たの]しかったですか。いいえ、楽[たの]しくなかったです。', 'Answer no in the polite past.');
const change = group(12, 'build', '京都[きょうと]はどうでしたか。とてもきれいでした。', 'Use the cue to build a past-tense reply.');
const compare = group(12, 'questions', '海[うみ]と山[やま]とどちらが好[す]きですか。どちらも好[す]きです。', 'Use the reply to complete the question.');
const talk = group(12, 'conversation', '旅行[りょこう]は楽[たの]しかったですか。はい、楽[たの]しかったです。', 'Complete both turns using the cue.');
const opposite = group(12, 'conversation', 'この傘[かさ]は新[あたら]しいですか。いいえ、古[ふる]いです。', 'Reply with the opposite description.');
const guest = group(12, 'conversation', '海[うみ]と山[やま]とどちらが好[す]きですか。どちらも好[す]きです。', 'Follow the conversation.');

export const review = [
  counter('children', 'counter-placement', '子[こ]どもが{何人[なんにん]/何台[なんだい]/何枚[なんまい]}いますか。\n|3人[さんにん]います。', 'Ask how many people with 何人[なんにん].'),
  counter('cars-count', 'counter-placement', '会社[かいしゃ]に自動車[じどうしゃ]が{何台[なんだい]/何枚[なんまい]/何人[なんにん]}ありますか。\n|5台[ごだい]あります。', '台[だい] counts vehicles and machines.'),
  counter('stamps', 'counter-placement', '切手[きって]を{何枚[なんまい]/何人[なんにん]/何台[なんだい]}買[か]いますか。\n|2枚[にまい]買[か]います。', '枚[まい] counts flat things like stamps.'),
  counter('chairs', 'counter-placement', 'いすが{いくつ/いくら/何人[なんにん]}ありますか。\n|3つ[みっつ]あります。', 'いくつ asks for a count. いくら asks for a price.'),
  duration('hours-work', 'duration', '毎日[まいにち]{何時間[なんじかん]/何時[なんじ]/何日[なんにち]}働[はたら]きますか。\n|8時間[はちじかん]働[はたら]きます。', '何時間[なんじかん] asks for a length in hours. 何時[なんじ] asks for a clock time.'),
  duration('weeks', 'duration', '{何週間[なんしゅうかん]/何曜日[なんようび]/何年[なんねん]}旅行[りょこう]しましたか。\n|2週間[にしゅうかん]旅行[りょこう]しました。', '週間[しゅうかん] measures time in weeks.'),
  duration('flight', 'duration', 'ニューヨークから大阪[おおさか]まで飛行機[ひこうき]で{どのくらい/どんな/どこ}かかりますか。\n|12時間[じゅうにじかん]ぐらいかかります。', 'どのくらい with かかります asks how long it takes.', { instruction: 'Ask about the length of the journey.' }),
  empty('week', 'period-ni-kai', '|1週間[いっしゅうかん]{に/を/と}|3回[さんかい]{×/を/が}彼女[かのじょ]に電話[でんわ]をかけます。', 'Put に between the period and frequency. No particle follows the count.', { instruction: 'Say “three times a week”. Use × for no particle.' }),
  empty('years', 'duration', '日本[にほん]{に/を/で}|2年[にねん]{×/に/を}います。', 'Place takes に with います. A duration goes directly before the verb.'),
  empty('apples', 'counter-placement', 'りんご{を/が/で}|5つ[いつつ]{×/に/が}ください。', 'Put を after the object. Leave the quantity unmarked.'),
  often('classes', 'period-ni-kai', '|1週間[いっしゅうかん]{に+何回[なんかい]+日本語[にほんご]を+習[なら]いますか}。\n|3回[さんかい]習[なら]います。', 'に follows the period. 何回[なんかい] asks how many times.', { instruction: 'Ask how often each week. Put the count before the object.' }),
  often('call', 'period-ni-kai', '|1日[いちにち]{に+何回[なんかい]+彼女[かのじょ]に+電話[でんわ]をかけますか}。\n|2回[にかい]かけます。', 'The first に marks the period and the second marks the person called.', { instruction: 'Ask how often each day. Put the count before the person.' }),
  count('students', 'counter-placement', '教室[きょうしつ]に学生[がくせい]が{|2人[ふたり]/|2台[にだい]/|3人[さんにん]}います。', 'There are two students. The special reading of |2人[ふたり] is ふたり.', { scene: 'classroom' }),
  count('computers', 'counter-placement', 'パソコンが{|3台[さんだい]/|3人[さんにん]/|2台[にだい]}あります。', 'Use 台[だい] for each of the three computers.', { scene: 'classroom' }),
  story('family-size', 'counter-placement', '田中[たなか]さんの家族[かぞく]は全部[ぜんぶ]で{何人[なんにん]/何枚[なんまい]/何台[なんだい]}ですか。\n|4人[よにん]です。', 'Count Tanaka, her husband and two children. Read |4人[よにん] as よにん.', { passage: '田中[たなか]さんはご主人[しゅじん]と子[こ]どもが|2人[ふたり]います。' }),
  story('total', 'counter-placement', '全部[ぜんぶ]で{いくら/何枚[なんまい]/何台[なんだい]}ですか。\n|650円[ろっぴゃくごじゅうえん]です。', 'The answer gives a price. いくら asks the cost and 何枚[なんまい] would ask how many stamps.', { passage: '|80円[はちじゅうえん]の切手[きって]を|5枚[ごまい]と|50円[ごじゅうえん]の切手[きって]を|5枚[ごまい]買[か]います。' }),
  story('study-total', 'duration', '全部[ぜんぶ]で{何時間[なんじかん]/何時[なんじ]/何回[なんかい]}勉強[べんきょう]しましたか。\n|48時間[よんじゅうはちじかん]です。', 'The total measures time spent studying. 何回[なんかい] would ask about the number of sessions.', { passage: 'わたしは中国語[ちゅうごくご]を|3か月[さんかげつ]習[なら]いました。|1か月[いっかげつ]に|8回[はっかい]習[なら]いました。|1回[いっかい]は|2時間[にじかん]です。' }),
  past('festival', 'adjectives', 'お祭[まつ]りは{楽[たの]しかったです/楽[たの]しいです/楽[たの]しくなかったです}。', 'Replace the last い with かった and add です.', { cue: '楽[たの]しい' }),
  past('winter', 'adjectives', '去年[きょねん]の冬[ふゆ]は{暖[あたた]かかったです/暖[あたた]かいです/暖[あたた]かくないです}。', '暖[あたた]かい loses just its final い before かった.', { cue: '暖[あたた]かい' }),
  noun('library-closed', 'desu', '図書館[としょかん]は{休[やす]みでした/休[やす]みです/休[やす]みじゃありませんでした}。', '休[やす]み is a noun. Change です to でした.', { cue: '休[やす]み' }),
  noun('park', 'adjectives', '奈良公園[ならこうえん]は{静[しず]かでした/静[しず]かです/静[しず]かじゃありませんでした}。', 'A な-adjective uses でした for the polite past.', { cue: '静[しず]か' }),
  no('weather', 'adjectives', '天気[てんき]はよかったですか。\nいいえ、あまり{よくなかったです/よくないです/よかったです}。', 'The いい family uses よく before なかった. あまり pairs with the negative here.'),
  no('rain', 'janai', 'きのうは雨[あめ]でしたか。\nいいえ、{雨[あめ]じゃありませんでした=雨[あめ]ではありませんでした/雨[あめ]でした/雨[あめ]じゃありません}。', 'Both じゃ and では work. ありませんでした makes a noun negative in the past.'),
  no('exam', 'adjectives', '試験[しけん]は簡単[かんたん]でしたか。\nいいえ、あまり{簡単[かんたん]じゃありませんでした/簡単[かんたん]じゃありません/簡単[かんたん]でした}。', '簡単[かんたん] is a な-adjective. The negative must also be past.'),
  change('hotel', 'adjectives', 'ホテルの部屋[へや]はどうでしたか。\n{とても+すてき+でした}。', 'Put とても before the description. でした carries the past.', { cue: 'すてき・とても' }),
  change('hokkaido', 'totemo-amari', '北海道[ほっかいどう]はどうでしたか。\n{あまり+寒[さむ]く+なかった+です}。', 'After あまり use the negative. 寒[さむ]くなかった is the past negative of 寒[さむ]い.', { cue: '寒[さむ]くない・あまり' }),
  compare('seasons', 'yori-comparison', '夏[なつ]と冬[ふゆ]と{どちら/どこ/どんな}が好[す]きですか。\n冬[ふゆ]のほうが好[す]きです。', 'どちら asks which of two. のほうが names the choice.'),
  compare('cooking', 'superlative', '家族[かぞく]で{だれ/どこ/どう}がいちばん料理[りょうり]が上手[じょうず]ですか。\n父[ちち]がいちばん上手[じょうず]です。', 'で sets the group. だれが asks which person within it.'),
  compare('party', 'superlative', '{何[なに]/だれ/いつ}がいちばんおいしかったですか。\nてんぷらがいちばんおいしかったです。', 'Ask what tasted best with 何[なに]がいちばん.'),
  compare('airport', 'yori-comparison', '空港[くうこう]までバスと電車[でんしゃ]と{どちら/どんな/だれ}が早[はや]いですか。\n電車[でんしゃ]{のほう/より/で}が早[はや]いです。', 'Use どちら for the pair and のほうが after the faster option.'),
  talk('concert-past', 'adjectives', 'コンサートは{よかったですか/いいですか}。\nいいえ、あまり{よくなかったです/よかったです/よくないです}。', 'Both past forms of いい start with よ. あまり sets up a negative reply.', { cue: 'いい・いいえ', instruction: 'Ask about a past concert. Answer no.' }),
  talk('movie', 'adjectives', '映画[えいが]は{どうでしたか/どうですか}。\nとてもよかったです。', 'よかったです describes a past experience. Ask in the past with どうでしたか.', { instruction: 'Match the question to the reply.' }),
  group(12, 'connect', '電車[でんしゃ]のほうが早[はや]いです。', 'Emphasize the difference between the two cities.')('colder', 'yori-comparison',
    'ニューヨークは大阪[おおさか]{より/まで/と}寒[さむ]いですか。\nええ、{ずっと/たくさん/全然[ぜんぜん]}寒[さむ]いです。', 'より marks the city used as the comparison. ずっと makes the difference much greater.'),
  talk('both', 'yori-comparison', 'パンダと象[ぞう]とどちらが好[す]きですか。\n{どちらも/何[なに]も/どちらが}好[す]きです。', 'どちらも refers to both options.', { instruction: 'Say you like both animals.' }),
  opposite('distance', 'adjectives', 'うちは駅[えき]から近[ちか]いですか。\nいいえ、{遠[とお]い/近[ちか]い/軽[かる]い}です。', '遠[とお]い means far, the opposite of 近[ちか]い.'),
  opposite('camera', 'adjectives', 'そのカメラは軽[かる]いですか。\nいいえ、{重[おも]い/軽[かる]い/多[おお]い}です。', 'The opposite of light in weight is 重[おも]い.'),
  guest('coffee', 'yori-comparison', 'コーヒーと紅茶[こうちゃ]と{どちら/だれ/どうして}がいいですか。\nコーヒーを{お願[ねが]いします/どういたしまして/お帰[かえ]りなさい}。', 'どちら offers two choices. をお願[ねが]いします is a polite way to request one.', { instruction: 'Offer a choice, then ask for coffee.' }),
];
