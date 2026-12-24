import { group } from './foundations';

// L8–10 adjective substitutions, reasons, dance-school reading and location scenes.
const adj = group(8, 'forms', 'この自転車[じてんしゃ]は新[あたら]しくないです。', 'Make the description negative.');
const modify = group(8, 'forms', '大阪[おおさか]はにぎやかな町[まち]です。', 'Put the adjective before the noun.');
const build = group(8, 'build', '大阪[おおさか]はにぎやかな町[まち]です。', 'Build the description in order.');
const link = group(8, 'connect', '日本[にほん]の食[た]べ物[もの]はおいしいですが、高[たか]いです。', 'Choose the link that fits.');
const degree = group(9, 'connect', 'わたしは日本語[にほんご]が少[すこ]しわかります。', 'Choose the adverb that fits.');
const reason = group(9, 'connect', '時間[じかん]がありませんから、本[ほん]を読[よ]みません。', 'Match the reason to a result.');
const ga = group(9, 'particles', 'わたしはイタリア料理[りょうり]が好[す]きです。', 'Fill in the missing particles.');
const ask = group(9, 'questions', 'どんなスポーツが好[す]きですか。サッカーが好[す]きです。', 'Use the answer to ask the question.');
const dance = '山田[やまだ]さんはダンスが好[す]きです。毎晩[まいばん]ダンスの学校[がっこう]へ行[い]きます。ダンスの先生[せんせい]はきれいな人[ひと]です。山田[やまだ]さんは上手[じょうず]ではありませんが、きれいな先生[せんせい]に習[なら]いますから、毎日[まいにち]楽[たの]しいです。';
const ticket = '先生[せんせい]の誕生日[たんじょうび]にコンサートのチケットをあげました。先生[せんせい]は友達[ともだち]とコンサートへ行[い]きました。山田[やまだ]さんはとても残念[ざんねん]です。';
const read = group(9, 'reading', '○ = matches    × = contradicts', 'Does the statement match the story?');
const location = group(10, 'conversation', 'ロビーに佐藤[さとう]さんがいます。', 'Complete the exchange.');
const place = group(10, 'scene', '銀行[ぎんこう]の前[まえ]にあります。', 'Read the picture and fill the gap.');
const exist = group(10, 'particles', 'あそこにコンビニがあります。', 'Describe what is there.');

export const descriptions = [
  adj('dictionary', 'adjectives', 'この辞書[じしょ]は{よくないです=よくありません/いいです}。', 'いい changes to よい before it becomes よくない.', { cue: 'いい' }),
  adj('busy', 'adjectives', 'ミラーさんは{忙[いそが]しくないです=忙[いそが]しくありません/忙[いそが]しいです}。', 'Replace the final い with くない, then add です.', { cue: '忙[いそが]しい' }),
  adj('clean', 'adjectives', 'ワンさんの部屋[へや]は{きれいじゃありません=きれいではありません/きれいです}。', 'きれい is a な-adjective even though it ends in い. Both polite negatives work.', { cue: 'きれい' }),
  modify('milk', 'adjectives', '{冷[つめ]たい/冷[つめ]たいな/冷[つめ]たく}牛乳[ぎゅうにゅう]を飲[の]みました。', 'An い-adjective keeps its い before a noun.', { cue: '冷[つめ]たい' }),
  modify('famous', 'adjectives', '{有名[ゆうめい]な/有名[ゆうめい]/有名[ゆうめい]の}人[ひと]に会[あ]いました。', '有名[ゆうめい] takes な directly before a noun.', { cue: '有名[ゆうめい]' }),
  modify('present-gift', 'adjectives', '{すてきな/すてき/すてきの}プレゼントをもらいました。', 'すてき needs な before the thing being described.', { cue: 'すてき' }),
  build('fuji', 'adjectives', '富士山[ふじさん]は{きれい+な+山[やま]+です}。', 'きれい takes な when it modifies 山[やま].', { cue: '山[やま]・きれい' }),
  build('station', 'adjectives', '東京駅[とうきょうえき]は{大[おお]きい+駅[えき]+です}。', '大[おお]きい goes straight before the noun.', { cue: '駅[えき]・大[おお]きい' }),
  build('nara', 'adjectives', '奈良[なら]はどんな町[まち]ですか。\n{静[しず]か+な+町[まち]+です}。', 'どんな asks what kind of town. Put な between 静[しず]か and 町[まち].', { cue: '町[まち]・静[しず]か' }),
  link('cars', 'kedo', '日本[にほん]の車[くるま]は高[たか]いです{が/と/の}、いいです。', 'が after です joins two contrasting descriptions.', { instruction: 'Say the cars are expensive but good.' }),
  link('subway', 'adjectives', '日本[にほん]の地下鉄[ちかてつ]は便利[べんり]です。{そして/と/の}、きれいです。', 'そして adds another description in a new sentence. と joins nouns.', { instruction: 'Add a second positive description.' }),
  group(8, 'conversation', 'いい天気[てんき]ですね。そうですね。', 'Complete the exchange.')('cold-today', 'sou-desu-ka',
    'きょうは寒[さむ]いですね。\n{そうですね/そうですか/いいえ、違[ちが]います}。', 'そうですね agrees with something you both know. そうですか is for news.', { instruction: 'Agree about the weather.' }),
  group(8, 'conversation', '次[つぎ]の駅[えき]ですよ。', 'Complete the exchange.')('hot-tea', 'ne-yo',
    'いただきます。\nあ、そのお茶[ちゃ]は熱[あつ]いです{よ/ね}。', 'よ warns someone about something they haven’t noticed.', { instruction: 'Warn a guest about to drink.' }),
  link('cat-or-dog', 'ka-alternative', 'あれは猫[ねこ]ですか、{それとも/そして/でも}犬[いぬ]ですか。\n犬[いぬ]です。', 'それとも, “or”, can link the two questions.', { instruction: 'Ask if it is a cat or a dog.' }),
  degree('kanji', 'yoku-zenzen', 'マリアさんは漢字[かんじ]が{全然[ぜんぜん]/だいたい/とても}わかりません。', '全然[ぜんぜん] with a negative verb expresses “not at all”.', { instruction: 'Say Maria understands no kanji at all.' }),
  degree('bread', 'totemo-amari', 'このパンは{とても/たくさん/あまり}おいしいです。', 'とても intensifies the positive adjective. たくさん is about quantity.', { instruction: 'Say the bread is very good.' }),
  degree('studies', 'totemo-amari', '日本語[にほんご]の勉強[べんきょう]はどうですか。\n{あまり/少[すこ]し}難[むずか]しくないですが、漢字[かんじ]の勉強[べんきょう]は{とても/たくさん}大変[たいへん]です。', 'あまり with a negative means “not very”. とても strengthens the second description.'),
  reason('cold', 'kara-node', '寒[さむ]いですから、{熱[あつ]いコーヒーを飲[の]みます/銀行[ぎんこう]は休[やす]みです/毎週[まいしゅう]します}。', '寒[さむ]い gives a reason to choose a hot drink.', { instruction: 'Finish with what you drink.' }),
  reason('cash', 'kara-node', 'お金[かね]がありませんから、{何[なに]も買[か]いません/毎週[まいしゅう]します/銀行[ぎんこう]は休[やす]みです}。', 'After から comes the result. 何[なに]も with 買[か]いません means buying nothing.', { instruction: 'Finish with a shopping decision.' }),
  reason('tennis-week', 'kara-node', 'テニスが好[す]きですから、{毎週[まいしゅう]します/銀行[ぎんこう]は休[やす]みです/何[なに]も買[か]いません}。', 'します refers back to tennis. 毎週[まいしゅう] says how often.', { instruction: 'Finish with how often you play.' }),
  ga('language', 'ga-subject', 'わたしはタイ語[ご]{が/で/に}わかりません。', 'With わかります, が marks what is understood. It also works in the negative.'),
  ga('karaoke', 'kara-node', '歌[うた]{が/で/に}下手[へた]です{から/を/の}、カラオケが嫌[きら]いです。', 'が marks the skill. から turns the first clause into the reason.'),
  ga('appointment', 'ga-subject', '日曜日[にちようび]、友達[ともだち]{と/を/で}約束[やくそく]{が/で/に}あります。', '友達[ともだち]と means with a friend. が marks the arrangement that exists.'),
  ask('why', 'doushite', '{どうして/だれ/どんな}あの店[みせ]でワインを買[か]いますか。\n安[やす]いですから。', 'The answer ends in から and gives a reason. Ask why with どうして.'),
  ask('personality', 'adjectives', '松本[まつもと]さんの奥[おく]さんは{どんな/どう/だれ}人[ひと]ですか。\n親切[しんせつ]な人[ひと]です。', 'Before a noun, use どんな to ask for a description.'),
  ask('study', 'adjectives', '日本語[にほんご]の勉強[べんきょう]は{どう/どんな/だれ}ですか。\nおもしろいです。', 'Use どうですか to ask how something is. どんな needs a noun.'),
  read('skill', 'adjectives', '山田[やまだ]さんはダンスが上手[じょうず]です。\n{×/○}', '上手[じょうず]ではありません is the negative of 上手[じょうず]です: Yamada is not good at dancing.', { passage: dance }),
  read('enjoy', 'kara-node', '山田[やまだ]さんは毎日[まいにち]楽[たの]しいです。\n{○/×}', 'The last sentence gives the reason before から, then says every day is fun.', { passage: dance }),
  read('concert', 'to-and', '先生[せんせい]は友達[ともだち]とコンサートへ行[い]きました。\n{○/×}', '友達[ともだち]と identifies the person who went with the teacher.', { passage: ticket }),
  location('machine', 'aru-iru', '自動販売機[じどうはんばいき]はどこに{あります/います}か。\n|2階[にかい]に{あります/います}。', 'The machine is an object. Both speakers use あります.'),
  location('meeting-room', 'aru-iru', 'ミラーさんはどこに{います/あります}か。\n会議室[かいぎしつ]に{います/あります}。', 'Use います for a person in both the question and reply.'),
  location('garden', 'aru-iru', '庭[にわ]にだれがいますか。\nだれも{いません/ありません}。猫[ねこ]が{います/あります}。', 'だれもいません means no one is there. The cat also takes います.'),
  exist('shop', 'aru-iru', 'あそこ{に/で/を}コンビニ{が/に/で}あります。', 'に marks where the shop is. が identifies what is there.'),
  exist('box', 'ya-nado', '箱[はこ]の中[なか]に何[なに]がありますか。\n古[ふる]い手紙[てがみ]{や/に/で}写真[しゃしん]などがあります。', 'や and など give examples from a longer list.'),
  place('between', 'position-words', 'サントスさんとマリアさんの{間[あいだ]/上[うえ]/下[した]}にテレーザちゃんがいます。', 'A と B の間[あいだ] means between A and B.', { scene: 'family' }),
  place('cat', 'position-words', '棚[たな]の{上[うえ]/下[した]/中[なか]}に猫[ねこ]が{います/あります}。', 'The cat is on top of the shelf. An animal takes います.', { scene: 'shelf' }),
  place('under', 'position-words', '猫[ねこ]の{下[した]/上[うえ]/中[なか]}に棚[たな]が{あります/います}。', 'Start from the cat. The shelf is below it and takes あります.', { scene: 'shelf' }),
];
