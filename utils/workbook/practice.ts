import { group } from './foundations';

// Extra practice so every pattern of lessons 1–12 has at least six exercises. The words stay within each item's
// lesson and the reasons only repeat the pattern's refresher. Tiles hold only what has one natural order.
const order = 'Put the tiles in order.';
const gap = 'Fill in the missing particle.';
const answer = 'Complete the exchange.';
const question = 'Use the reply to complete the question.';
const form = 'Choose the right form.';
const word = 'Choose the word that fits.';

const build1 = group(1, 'build', 'わたしは会社員[かいしゃいん]です。', order);
const talk1 = group(1, 'conversation', 'お名前[なまえ]は？　ミラーです。', answer);
const form1 = group(1, 'forms', '学生[がくせい] → 学生[がくせい]じゃありません', form);
const build2 = group(2, 'build', 'それはわたしの本[ほん]です。', order);
const part2 = group(2, 'particles', 'これはだれのかばんですか。', gap);
const talk2 = group(2, 'conversation', 'これは辞書[じしょ]ですか。はい、そうです。', answer);
const word2 = group(2, 'forms', 'この本[ほん]　／　これは本[ほん]です。', word);
const build3 = group(3, 'build', '受付[うけつけ]はあそこです。', order);
const talk3 = group(3, 'conversation', '教室[きょうしつ]はどこですか。あそこです。', answer);
const ask3 = group(3, 'questions', '会社[かいしゃ]はどちらですか。東京[とうきょう]です。', question);
const build4 = group(4, 'build', '|12時[じゅうにじ]に寝[ね]ます。', order);
const part4 = group(4, 'particles', '|6時[ろくじ]に起[お]きます。', gap);
const ask4 = group(4, 'questions', '何時[なんじ]に寝[ね]ますか。|11時[じゅういちじ]に寝[ね]ます。', question);
const talk4 = group(4, 'conversation', '今日[きょう]は休[やす]みですよ。', answer);
const form4 = group(4, 'forms', 'きのう・働[はたら]きます → きのう働[はたら]きました。', form);
const build5 = group(5, 'build', '友達[ともだち]と学校[がっこう]へ行[い]きます。', order);
const part5 = group(5, 'particles', '来月[らいげつ]大阪[おおさか]へ行[い]きます。', gap);
const ask5 = group(5, 'questions', 'だれと行[い]きますか。家族[かぞく]と行[い]きます。', question);
const talk5 = group(5, 'conversation', 'どこへ行[い]きますか。駅[えき]へ行[い]きます。', answer);
const build6 = group(6, 'build', 'うちで手紙[てがみ]を書[か]きます。', order);
const part6 = group(6, 'particles', '喫茶店[きっさてん]でコーヒーを飲[の]みます。', gap);
const ask6 = group(6, 'questions', '何[なに]を読[よ]みますか。新聞[しんぶん]を読[よ]みます。', question);
const talk6 = group(6, 'conversation', 'いっしょに帰[かえ]りませんか。ええ、帰[かえ]りましょう。', answer);
const build7 = group(7, 'build', '母[はは]に花[はな]をあげました。', order);
const part7 = group(7, 'particles', '友達[ともだち]に本[ほん]をもらいました。', gap);
const ask7 = group(7, 'questions', '「いす」は英語[えいご]で何[なん]ですか。「chair」です。', question);
const talk7 = group(7, 'conversation', 'もう手紙[てがみ]を書[か]きましたか。いいえ、まだです。', answer);
const build8 = group(8, 'build', '京都[きょうと]はとてもきれいです。', order);
const talk8 = group(8, 'conversation', '寒[さむ]いですね。ええ、そうですね。', answer);
const form8 = group(8, 'forms', '高[たか]い → 高[たか]くないです', form);
const link8 = group(8, 'connect', 'この部屋[へや]は古[ふる]いですが、静[しず]かです。', 'Choose the part that fits.');
const build9 = group(9, 'build', 'わたしは音楽[おんがく]が好[す]きです。', order);
const part9 = group(9, 'particles', 'ミラーさんはテニスが上手[じょうず]です。', gap);
const ask9 = group(9, 'questions', 'どうして帰[かえ]りますか。用事[ようじ]がありますから。', question);
const talk9 = group(9, 'conversation', 'ダンスが好[す]きですか。いいえ、あまり好[す]きじゃありません。', answer);
const word9 = group(9, 'connect', 'わたしは中国語[ちゅうごくご]が少[すこ]しわかります。', word);
const build10 = group(10, 'build', 'いすの下[した]に猫[ねこ]がいます。', order);
const part10 = group(10, 'particles', '部屋[へや]にテーブルやいすなどがあります。', 'Fill in the missing word.');
const talk10 = group(10, 'conversation', 'この近[ちか]くに本屋[ほんや]がありますか。', answer);
const word10 = group(10, 'forms', '庭[にわ]に犬[いぬ]がいます。木[き]があります。', form);
const read10 = group(10, 'reading', 'テーブルの上[うえ]に雑誌[ざっし]があります。', 'Read, then complete the sentence.');
const build11 = group(11, 'build', 'パンを|2つ[ふたつ]だけ買[か]いました。', order);
const part11 = group(11, 'particles', '|1週間[いっしゅうかん]に|1回[いっかい]テニスをします。', 'Fill in the missing word.');
const talk11 = group(11, 'conversation', 'どのくらいいますか。|1週間[いっしゅうかん]います。', answer);
const build12 = group(12, 'build', '飛行機[ひこうき]は電車[でんしゃ]より速[はや]いです。', order);
const ask12 = group(12, 'questions', 'スポーツで何[なに]がいちばんおもしろいですか。', question);
const form12 = group(12, 'forms', '暑[あつ]い → 暑[あつ]かったです', form);
const word12 = group(12, 'connect', 'りんごがいちばん好[す]きです。', word);
const talk12 = group(12, 'conversation', 'どれがいいですか。赤[あか]いのがいいです。', answer);

export const practice = [
  // は
  talk1('x-wa-country', 'wa-topic', 'カリナさん{は/を/に}インド人[じん]ですか。\nいいえ、インドネシア人[じん]です。', 'は marks what you are talking about. Read it as わ.'),
  build1('x-wa-teacher', 'wa-topic', 'あの人[ひと]{は+大学[だいがく]の+先生[せんせい]+です}。', 'は follows what you are talking about. です ends the sentence.', { instruction: 'Say that person is a university teacher.' }),
  talk1('x-wa-and-you', 'wa-topic', 'わたしは会社員[かいしゃいん]です。サントスさん{は/を/に}？\nわたしも会社員[かいしゃいん]です。', '〜は？ with a rising voice asks the same about someone else.', { instruction: 'Ask the same about Santos.' }),
  part2('x-wa-owner', 'wa-topic', 'これ{は/を/に}だれの傘[かさ]ですか。', 'は marks what you are talking about: this one.'),
  // が
  part9('x-ga-cooking', 'ga-subject', 'わたしは料理[りょうり]{が/を/で}上手[じょうず]じゃありません。', 'With 上手[じょうず], が marks the skill.'),
  part9('x-ga-singer', 'ga-subject', 'だれ{が/を/に}歌[うた]が上手[じょうず]ですか。\nカリナさんが上手[じょうず]です。', 'A question word as subject takes が, and so does the answer.'),
  build9('x-ga-dance', 'ga-subject', 'マリアさんは{ダンス+が+好[す]き+です}。', 'With 好[す]き, が marks the thing liked.', { instruction: 'Say Maria likes dancing.' }),
  part9('x-ga-change', 'ga-subject', 'すみません。細[こま]かいお金[かね]{が/を/へ}ありますか。', 'With あります, が marks what there is or what you have.'),
  // を
  build6('x-wo-cd', 'wo-object', 'うちで{CD+を+聞[き]きます}。', 'を marks the direct object, before the verb.', { instruction: 'Say you listen to CDs at home.' }),
  part6('x-wo-photo', 'wo-object', 'デパートで写真[しゃしん]{を/へ/の}撮[と]りました。', 'を marks what the verb is done to.'),
  ask6('x-wo-juice', 'wo-object', '朝[あさ]、{何[なに]を/どこで/だれと}飲[の]みますか。\nジュースを飲[の]みます。', 'The reply names a drink, marked with を. Ask what with 何[なに]を.'),
  // に
  part4('x-ni-getup', 'ni-target', '毎朝[まいあさ]|6時[ろくじ]{に/で/を}起[お]きます。', 'に marks a point in time.'),
  build4('x-ni-slept', 'ni-target', 'きのうの晩[ばん]{|10時半[じゅうじはん]+に+寝[ね]ました}。', 'に follows the clock time.', { instruction: 'Say you went to bed at half past ten.' }),
  part5('x-ni-date', 'ni-target', '|7月[しちがつ]|2日[ふつか]{に/で/を}日本[にほん]へ来[き]ました。', 'に marks a date as a point in time.'),
  part6('x-ni-meet', 'ni-target', '駅[えき]で先生[せんせい]{に/を/へ}会[あ]いました。', 'The person you meet takes に with 会[あ]います.'),
  // で
  build6('x-de-cafe', 'de-place', 'わたしは{喫茶店[きっさてん]+で+本[ほん]を読[よ]みます}。', 'で follows the place where an action happens.', { instruction: 'Say you read books at a coffee shop.' }),
  part6('x-de-bus', 'de-place', 'バス{で/を/に}うちへ帰[かえ]りました。', 'で marks the means of transport.'),
  // へ
  part5('x-he-hospital', 'he-direction', 'あした病院[びょういん]{へ=に/を/で}行[い]きます。', 'へ marks where you are heading. に works too after 行[い]きます.'),
  part5('x-he-home', 'he-direction', '来週[らいしゅう]国[くに]{へ=に/を/で}帰[かえ]ります。', 'へ marks the destination. に is also possible.'),
  build5('x-he-super', 'he-direction', 'いつも自転車[じてんしゃ]で{スーパー+へ+行[い]きます}。', 'へ follows the place you go to.'),
  talk5('x-he-osaka', 'he-direction', 'いつ大阪[おおさか]{へ=に/を/で}来[き]ましたか。\n|3月[さんがつ]に来[き]ました。', 'へ or に marks the place someone comes to.'),
  ask5('x-he-where', 'he-direction', '{どこへ/いつ/だれと}行[い]きますか。\n郵便局[ゆうびんきょく]へ行[い]きます。', 'The reply names a destination, so ask どこへ.'),
  // と
  part4('x-to-weekend', 'to-and', '休[やす]みは土曜日[どようび]{と/を/に}日曜日[にちようび]です。', 'と joins nouns into a complete list.'),
  part6('x-to-bread', 'to-and', 'パン{と/を/へ}卵[たまご]を食[た]べました。', 'と joins the two nouns: bread and eggs.'),
  build5('x-to-family', 'to-and', 'きのう{家族[かぞく]+と+京都[きょうと]へ行[い]きました}。', 'と follows the person you go with.', { instruction: 'Say you went to Kyoto with your family.' }),
  part5('x-to-alone', 'to-and', '一人[ひとり]{で/と/を}病院[びょういん]へ行[い]きました。', 'Alone is 一人[ひとり]で. と is for the person you go with.', { instruction: 'Say you went by yourself.' }),
  // も
  talk2('x-mo-dictionary', 'mo-also', 'これは辞書[じしょ]です。\nそれ{も/を/へ}辞書[じしょ]ですか。', 'も takes the place of は and means “too”.', { instruction: 'Ask if that one is a dictionary too.' }),
  build1('x-mo-brazil', 'mo-also', 'サントスさんはブラジル人[じん]です。\nマリアさん{も+ブラジル人[じん]+です}。', 'も takes the place of は: Maria too.', { instruction: 'Say Maria is Brazilian too.' }),
  // から・まで
  build4('x-kara-bank', 'kara-made', '銀行[ぎんこう]は{|9時[くじ]から+|3時[さんじ]まで+です}。', 'から marks the start and まで the end.', { instruction: 'Say the bank is open from nine to three.' }),
  part4('x-kara-work', 'kara-made', '毎日[まいにち]|9時[くじ]{から/まで/で}|5時[ごじ]まで働[はたら]きます。', 'から marks the start of the working day.'),
  ask4('x-made-close', 'kara-made', 'デパートは{何時[なんじ]まで/何時[なんじ]から/何曜日[なんようび]}ですか。\n午後[ごご]|8時[はちじ]までです。', 'The reply ends in まで, the closing time. Ask 何時[なんじ]まで.'),
  part5('x-made-walk', 'kara-made', 'うちから駅[えき]{まで/から/で}歩[ある]いて行[い]きます。', 'から marks the start and まで the end, for places too.'),
  // 何も・どこも
  part5('x-qmo-nowhere', 'qword-mo', 'きのうはどこ{へも/へ/でも}行[い]きませんでした。', 'どこへも with a negative means “nowhere”.', { instruction: 'Say you went nowhere.' }),
  build5('x-qmo-sunday', 'qword-mo', 'わたしは日曜日[にちようび]{どこ+へ+も+行[い]きません}。', 'へ stays before も: どこへも with a negative.', { instruction: 'Say you don’t go anywhere on Sundays.' }),
  talk6('x-qmo-drink', 'qword-mo', '何[なに]を飲[の]みましたか。\n何[なに]も{飲[の]みませんでした/飲[の]みました/飲[の]みます}。', '何[なに]も goes with a negative verb.'),
  part5('x-qmo-nobody', 'qword-mo', 'だれ{も/を/の}来[き]ませんでした。', 'だれも with a negative means “no one”.', { instruction: 'Say no one came.' }),
  part6('x-qmo-nothing', 'qword-mo', '日曜日[にちようび]は何[なに]{も/を/に}しませんでした。', '何[なに]も with a negative means “nothing”.', { instruction: 'Say you did nothing on Sunday.' }),
  // ね・よ
  talk4('x-yo-time', 'ne-yo', '今[いま]、|2時[にじ]ですか。\nいいえ、|3時[さんじ]です{よ/か/ね}。', 'よ tells the listener something new.', { instruction: 'Tell them the right time.' }),
  build4('x-yo-holiday', 'ne-yo', 'あしたは{休[やす]み+です+よ}。', 'よ comes after です and gives the listener news.', { instruction: 'Tell a friend who doesn’t know that tomorrow is a holiday.' }),
  // です
  form12('x-desu-cloudy', 'desu', 'きのうは{曇[くも]りでした/曇[くも]りです/曇[くも]りじゃありません}。', 'The past of です is でした.', { cue: '曇[くも]り', instruction: 'Say yesterday was cloudy.' }),
  build12('x-desu-birthday', 'desu', 'きのうは{わたしの+誕生日[たんじょうび]+でした}。', 'でした is the past of です and ends the sentence.', { instruction: 'Say yesterday was your birthday.' }),
  talk1('x-desu-age', 'desu', 'ワンさんは何歳[なんさい]ですか。\n|25歳[にじゅうごさい]{です/ですか/じゃありません}。', 'です ends a polite statement.', { instruction: 'Answer that Wang is 25.' }),
  form12('x-desu-tasty', 'desu', 'きのうの料理[りょうり]は{おいしかったです/おいしいでした/おいしいだ}。', 'An い-adjective makes its own past. It is never いでした.', { cue: 'おいしい', instruction: 'Say yesterday’s food was good.' }),
  // じゃありません
  form1('x-janai-teacher', 'janai', 'わたしは{先生[せんせい]じゃありません=先生[せんせい]ではありません/先生[せんせい]です/先生[せんせい]ですか}。', 'The negative of です is じゃありません. では is the written form.', { cue: '先生[せんせい]', instruction: 'Say you are not a teacher.' }),
  build2('x-janai-umbrella', 'janai', 'これは{わたし+の+傘[かさ]+じゃありません}。', 'じゃありません follows the noun.', { instruction: 'Say this is not your umbrella.' }),
  talk1('x-janai-doctor', 'janai', 'ミラーさんは医者[いしゃ]ですか。\nいいえ、医者[いしゃ]{じゃありません=ではありません/です/ですか}。', 'After いいえ, use the negative of です.'),
  form12('x-janai-past', 'janai', 'きのうは{休[やす]みじゃありませんでした=休[やす]みではありませんでした/休[やす]みでした/休[やす]みです}。', 'じゃありませんでした is the past negative of です.', { cue: '休[やす]み', instruction: 'Say yesterday was not a holiday.' }),
  form8('x-janai-quiet', 'janai', 'この町[まち]は{静[しず]かじゃありません=静[しず]かではありません/静[しず]かくないです/静[しず]かいです}。', '静[しず]か is a な-adjective, so it takes じゃありません.', { cue: '静[しず]か', instruction: 'Say this town is not quiet.' }),
  // ます
  form4('x-masu-tomorrow', 'masu', 'あしたは{働[はたら]きません/働[はたら]きました/働[はたら]きませんでした}。', 'ません also covers the future.', { cue: '働[はたら]きます', instruction: 'Say you will not work tomorrow.' }),
  form4('x-masu-studied', 'masu', 'おととい{勉強[べんきょう]しました/勉強[べんきょう]します/勉強[べんきょう]しません}。', 'おととい is past, so use ました.', { cue: '勉強[べんきょう]します' }),
  // ませんか・ましょう
  talk6('x-masenka-tea', 'masenka', 'いっしょにお茶[ちゃ]を飲[の]みませんか。\nええ、{飲[の]みましょう/飲[の]みませんでした/飲[の]みますか}。', 'Accept an invitation with 〜ましょう.', { instruction: 'Accept the invitation.' }),
  // こそあど
  word2('x-kore-bag', 'kore-sore', 'すみません。{それ/その/どの}はだれのかばんですか。', 'それ stands alone. その needs a noun after it.', { instruction: 'Ask about the bag near the other person.' }),
  build2('x-kore-dictionary', 'kore-sore', '{あの+辞書[じしょ]+は+わたしの+です}。', 'あの goes straight before its noun.', { instruction: 'Say that dictionary over there is yours.' }),
  talk2('x-kore-card', 'kore-sore', 'それは何[なん]ですか。\n{これ/この/どれ}は名刺[めいし]です。', 'What is near you is これ. It stands alone.', { instruction: 'You are holding it. Answer.' }),
  word2('x-kore-notebook', 'kore-sore', '{その/それ/あれ}ノートはわたしのです。', 'その goes before a noun near the listener.', { instruction: 'Point to the notebook beside your listener.' }),
  // ここ・そこ
  ask3('x-koko-country', 'koko-soko', 'お国[くに]は{どちら/どれ/どの}ですか。\nアメリカです。', 'どちら also politely asks which country.'),
  build3('x-koko-canteen', 'koko-soko', '{食堂[しょくどう]+は+どこ+ですか}。', 'どこ asks where. は follows the place you are looking for.', { instruction: 'Ask where the canteen is.' }),
  talk3('x-koko-guest', 'koko-soko', 'エレベーターは{こちら/この/どんな}です。', 'こちら is the polite way to say where something is.', { instruction: 'Politely show a guest the lift.' }),
  talk3('x-koko-toilet', 'koko-soko', 'お手洗[てあら]いはどこですか。\n{あそこです/そうですか/はい、そうです}。', 'どこ asks for a place, so answer with あそこ.'),
  // あります・います
  build10('x-aru-key', 'aru-iru', '机[つくえ]の上[うえ]に{かぎ+が+あります}。', 'A thing takes あります, and が marks it.', { instruction: 'Say there is a key on the desk.' }),
  word10('x-iru-man', 'aru-iru', 'ロビーに男[おとこ]の人[ひと]が{います/あります/です}。', 'People take います.'),
  // や〜など
  part10('x-ya-bag', 'ya-nado', 'かばんの中[なか]にペン{や/で/を}ノートなどがあります。', 'や gives examples from a longer list.'),
  build10('x-ya-room', 'ya-nado', '部屋[へや]に机[つくえ]や{ベッド+など+が+あります}。', 'など closes the examples, before が.'),
  part10('x-ya-fridge', 'ya-nado', '冷蔵庫[れいぞうこ]にビールやジュース{など/を/に}があります。', 'など at the end means “and so on”.'),
  part10('x-ya-station', 'ya-nado', '駅[えき]の近[ちか]くに銀行[ぎんこう]{や/を/で}郵便局[ゆうびんきょく]などがあります。', 'や joins nouns given as examples.'),
  talk10('x-ya-town', 'ya-nado', 'この町[まち]に何[なに]がありますか。\n公園[こうえん]や美術館[びじゅつかん]{などがあります/などがいます/などをします}。', 'など follows the last example. Places and things take あります.'),
  // だけ
  part11('x-dake-student', 'dake', '教室[きょうしつ]に学生[がくせい]が|1人[ひとり]{だけ/も/まで}います。', 'だけ limits the number: just one.', { instruction: 'Say there is just one student.' }),
  build11('x-dake-bread', 'dake', 'わたしは{パン+だけ+食[た]べました}。', 'だけ follows the noun it limits.', { instruction: 'Say you ate nothing but bread.' }),
  // より
  build12('x-yori-cities', 'yori-comparison', '東京[とうきょう]は{大阪[おおさか]+より+大[おお]きい+です}。', 'より follows the thing you compare with.', { instruction: 'Say Tokyo is bigger than Osaka.' }),
  // いちばん
  build12('x-super-soccer', 'superlative', 'スポーツでサッカーが{いちばん+おもしろい+です}。', 'いちばん goes before the adjective: the most.', { instruction: 'Say soccer is the most interesting sport.' }),
  ask12('x-super-month', 'superlative', '|1年[いちねん]で{いつ/どちら/どこ}がいちばん寒[さむ]いですか。\n|2月[にがつ]です。', 'で sets the group. The reply is a month, so ask いつ.'),
  word12('x-super-fruit', 'superlative', '果物[くだもの]の中[なか]でりんごが{いちばん/どちら/どれ}好[す]きです。', 'で marks the group, and いちばん picks the most.', { instruction: 'Say apples are your favourite fruit.' }),
  ask12('x-super-food', 'superlative', '日本料理[にほんりょうり]で{何[なに]/だれ/どこ}がいちばん好[す]きですか。\nすき焼[や]きがいちばん好[す]きです。', 'The reply names a dish. A question word as subject takes が.'),
  // から (reason)
  build9('x-node-taxi', 'kara-node', '{時間[じかん]+が+ありません+から}、タクシーで行[い]きます。', 'The reason comes first and ends in から.', { instruction: 'Give the reason: there is no time.' }),
  // が (but)
  link8('x-kedo-study', 'kedo', '日本語[にほんご]の勉強[べんきょう]は難[むずか]しいです{が/を/の}、おもしろいです。', 'が joins two contrasting sentences.'),
  build8('x-kedo-dorm', 'kedo', '寮[りょう]は古[ふる]いです{が、+きれい+です}。', 'が comes after the first です and means “but”.', { instruction: 'Say the dormitory is old but clean.' }),
  talk8('x-kedo-excuse', 'kedo', 'すみません{が/を/の}、郵便局[ゆうびんきょく]はどこですか。', 'すみませんが softens what you ask next.'),
  link8('x-kedo-job', 'kedo', '仕事[しごと]はおもしろいですが、{忙[いそが]しいです/楽[たの]しいです/おもしろいです}。', 'After が comes something that contrasts with the first part.'),
  talk8('x-kedo-life', 'kedo', '日本[にほん]の生活[せいかつ]はどうですか。\n楽[たの]しいです{が/を/の}、ちょっと忙[いそが]しいです。', 'が links the good side to the other side.'),
  // あげる・もらう
  build7('x-giving-tie', 'giving', '父[ちち]の誕生日[たんじょうび]に{ネクタイ+を+あげました}。', 'あげます is giving from me to someone else.', { instruction: 'Say you gave a tie.' }),
  part7('x-giving-flowers', 'giving', 'わたしはマリアさん{に/を/で}花[はな]をあげました。', 'The receiver takes に with あげます.', { instruction: 'Say you gave Maria flowers.' }),
  part7('x-giving-company', 'giving', 'ミラーさんは会社[かいしゃ]{から/を/へ}時計[とけい]をもらいました。', 'With もらいます, a company or school takes から.'),
  // そうですか・そうですね
  talk2('x-sou-owner', 'sou-desu-ka', 'これは佐藤[さとう]さんの本[ほん]です。\n{そうですか/そうです/違[ちが]います}。', 'そうですか takes in news: “I see”.', { instruction: 'This is news to you. Answer.' }),
  talk2('x-sou-doctor', 'sou-desu-ka', 'ワンさんは医者[いしゃ]ですね。\nはい、{そうです/そうですか/違[ちが]います}。', 'そうです confirms a question about a noun.'),
  build8('x-sou-hot', 'sou-desu-ka', '暑[あつ]いですね。\n{そう+です+ね}。', 'そうですね agrees with the other person.', { instruction: 'Agree about the heat.' }),
  // とても・あまり
  form8('x-amari-film', 'totemo-amari', 'この映画[えいが]はあまり{おもしろくないです=おもしろくありません/おもしろいです}。', 'あまり goes with a negative: “not very”.', { cue: 'おもしろい' }),
  build8('x-totemo-china', 'totemo-amari', '中国[ちゅうごく]は{とても+大[おお]きい+国[くに]+です}。', 'とても goes before the adjective: very.', { instruction: 'Say China is a very big country.' }),
  talk8('x-amari-town', 'totemo-amari', 'わたしの町[まち]は{あまり/たくさん/そして}にぎやかじゃありません。', 'あまり with a negative means “not very”.'),
  // どうして
  ask9('x-why-early', 'doushite', '{どうして/どなた/どれ}早[はや]く帰[かえ]りますか。\n子[こ]どもの誕生日[たんじょうび]ですから。', 'The reply ends in から and gives a reason. Ask why with どうして.'),
  build9('x-why-promise', 'doushite', 'どうして帰[かえ]りますか。\n{約束[やくそく]+が+あります+から}。', 'Answer どうして with a reason ending in から.', { instruction: 'Answer that you have an appointment.' }),
  talk9('x-why-breakfast', 'doushite', 'どうして朝[あさ]ごはんを食[た]べませんでしたか。\n{時間[じかん]がありませんでしたから/はい、そうです/パンを食[た]べました}。', 'どうして asks for a reason, given with から.'),
  talk9('x-why-work', 'doushite', 'どうして日本語[にほんご]を勉強[べんきょう]しますか。\n日本[にほん]の会社[かいしゃ]で働[はたら]きます{から/まで/を}。', 'The answer to どうして ends in から.'),
  ask9('x-why-flowers', 'doushite', '{どうして花[はな]を買[か]いますか/だれに花[はな]をあげますか/どこで花[はな]を買[か]いますか}。\n妻[つま]の誕生日[たんじょうび]ですから。', 'A reply with から gives a reason, so the question is どうして.'),
  // よく・全然
  word9('x-yoku-english', 'yoku-zenzen', 'ワンさんは英語[えいご]が{よく/全然[ぜんぜん]/あまり}わかります。', 'よく with わかります means “well”.', { instruction: 'Say Wang understands English well.' }),
  talk9('x-sukoshi-english', 'yoku-zenzen', '英語[えいご]がわかりますか。\nはい、{少[すこ]し/あまり/どんな}わかります。', '少[すこ]し is “a little”. あまり goes with a negative.'),
  word9('x-takusan-time', 'yoku-zenzen', 'あしたは時間[じかん]が{たくさん/よく/だいたい}あります。', 'たくさん is an amount: plenty of time.'),
  word9('x-zenzen-money', 'yoku-zenzen', '細[こま]かいお金[かね]が{全然[ぜんぜん]/だいたい/とても}ありません。', '全然[ぜんぜん] with a negative means “not at all”.', { instruction: 'Say you have no small change at all.' }),
  talk9('x-zenzen-kanji', 'yoku-zenzen', '漢字[かんじ]がわかりますか。\nいいえ、{全然[ぜんぜん]わかりません/よくわかります/少[すこ]しわかります}。', 'After いいえ comes the negative. 全然[ぜんぜん] means “not at all”.'),
  // 位置
  build10('x-pos-bookshop', 'position-words', '本屋[ほんや]は{銀行[ぎんこう]+の+隣[となり]+に+あります}。', '隣[となり] after a noun and の means next to it.', { instruction: 'Say the bookshop is next to the bank.' }),
  talk10('x-pos-post', 'position-words', '郵便局[ゆうびんきょく]は銀行[ぎんこう]と本屋[ほんや]の{間[あいだ]/中[なか]/上[うえ]}にあります。', 'A と B の間[あいだ] means between A and B.', { instruction: 'The post office has the bank on one side and the bookshop on the other.' }),
  read10('x-pos-under', 'position-words', 'かばんは机[つくえ]の{下[した]/上[うえ]/中[なか]}にあります。', 'The second sentence puts the bag under the desk.', { passage: '机[つくえ]の上[うえ]に辞書[じしょ]があります。机[つくえ]の下[した]にかばんがあります。' }),
  // もう・まだ
  talk7('x-mada-homework', 'mou-mada', '宿題[しゅくだい]は終[お]わりましたか。\nいいえ、{まだです/もうです/もうしました}。これからします。', 'Not yet is まだです.', { instruction: 'Say not yet.' }),
  part11('x-mou-one-more', 'mou-mada', 'すみません。{もう/まだ/よく}|1枚[いちまい]ください。', 'もう before a number means one more.', { instruction: 'Ask for one more.' }),
  // の (one)
  build12('x-adjno-small', 'adj-no', 'すみません。{小[ちい]さい+の+を+ください}。', 'の after an い-adjective means “the … one”.', { instruction: 'Ask for the small one.' }),
  talk12('x-adjno-bags', 'adj-no', '大[おお]きいかばんと小[ちい]さいかばんとどちらがいいですか。\n{大[おお]きいの/大[おお]きいなの/大[おお]きい}がいいです。', 'の stands for the bag. It goes straight after an い-adjective.', { instruction: 'Choose the big one.' }),
  // 〜ですか、〜ですか
  build2('x-ka-book', 'ka-alternative', 'これは{本[ほん]ですか、+雑誌[ざっし]+ですか}。', 'Both halves are questions, so each ends in ですか.', { instruction: 'Ask whether it is a book or a magazine.' }),
  talk2('x-ka-pen', 'ka-alternative', 'それはボールペンですか、シャープペンシルですか。\n{シャープペンシルです/はい、そうです/そうですか}。', 'Answer a choice with the option itself.'),
  part2('x-ka-student', 'ka-alternative', 'カリナさんは先生[せんせい]です{か/の/を}、学生[がくせい]ですか。', 'A choice is two questions: each half ends in か.'),
  // 〜語で
  build7('x-go-thanks', 'go-de-nan', '「Thank you」は{日本語[にほんご]+で+何[なん]+ですか}。', 'The language, then で何[なん]ですか, asks how to say it.'),
  talk7('x-go-dog', 'go-de-nan', '「いぬ」は英語[えいご]で何[なん]ですか。\n{「dog」です/はい、そうです/英語[えいご]です}。', 'Answer in the same frame with the word itself.'),
  ask7('x-go-cat', 'go-de-nan', '{「ねこ」は英語[えいご]で何[なん]ですか/ねこはどこですか/それはだれのねこですか}。\n「cat」です。', 'The reply is an English word, so the question asks 英語[えいご]で.'),
  build7('x-go-goodbye', 'go-de-nan', '「Goodbye」は{日本語[にほんご]+で+「さようなら」+です}。', 'The language takes で, then comes the word.'),
  part7('x-go-chinese', 'go-de-nan', '「ありがとう」は中国語[ちゅうごくご]{で/を/へ}何[なん]ですか。', 'で marks the language.'),
  // 期間
  talk11('x-duration-study', 'duration', 'どのくらい日本語[にほんご]を勉強[べんきょう]しましたか。\n{6か月[ろっかげつ]/|6時[ろくじ]/|6枚[ろくまい]}勉強[べんきょう]しました。', 'どのくらい asks how long. A length of time takes no particle.'),
  // 期間に〜回
  part11('x-period-year', 'period-ni-kai', '|1年[いちねん]{に/を/へ}|1回[いっかい]国[くに]へ帰[かえ]ります。', 'A period with に, then a number with 回[かい], says how often.'),
  build11('x-period-tennis', 'period-ni-kai', '{|1週間[いっしゅうかん]に+|2回[にかい]+テニスをします}。', 'The period with に comes first, then how many times.', { instruction: 'Say you play tennis twice a week.' }),
  talk11('x-period-films', 'period-ni-kai', '|1か月[いっかげつ]に何回[なんかい]映画[えいが]を見[み]ますか。\n{2回[にかい]/|2時間[にじかん]/|2枚[にまい]}見[み]ます。', '何回[なんかい] asks how many times, so answer with 回[かい].'),
  // をします
  build6('x-suru-hanami', 'wo-suru', '京都[きょうと]で{お花見[はなみ]+を+しました}。', 'An event takes をします.', { instruction: 'Say you went blossom viewing.' }),
  part6('x-suru-homework', 'wo-suru', '毎晩[まいばん]宿題[しゅくだい]{を/へ/の}します。', 'A task takes をします.'),
  talk6('x-suru-tomorrow', 'wo-suru', 'あした何[なに]をしますか。\n{テニスをします/テニスをしました/テニスをしませんでした}。', 'The question is about the future, so answer with します.'),
  ask6('x-suru-what', 'wo-suru', '{何[なに]をしましたか/何[なに]をしますか/どこへ行[い]きましたか}。\nサッカーをしました。', 'The reply is in the past: ask 何[なに]をしましたか.'),
];
