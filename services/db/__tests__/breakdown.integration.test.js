/**
 * The sentence breakdown against the built dictionary: how sentences split into words (with the
 * dictionary word each piece was matched to), grammar pieces and unknown parts. When tuning the scoring
 * in utils/sentence.ts, keep these passing. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

/** "piece=dictionary word" for words, "piece" for grammar, "piece=?" for unknown; punctuation dropped. */
function summary(breakdown) {
  return breakdown.pieces
    .filter((p) => p.kind !== 'punctuation')
    .map((p) => p.text + (p.kind === 'word' ? `=${p.match.word.word}` : p.kind === 'unknown' ? '=?' : ''))
    .join(' ');
}

describeIfBuilt('sentence breakdown', () => {
  const breakdown = require('../breakdown');
  const queries = require('../queries');
  const writing = require('../writing');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it.each([
    ['私は学生です。', '私=私 は 学生=学生 です'],
    ['今日はいい天気ですね。', '今日=今日 は いい=いい 天気=天気 です ね'],
    ['日本語を勉強しています。', '日本語=日本語 を 勉強しています=勉強'],
    ['昨日、友達と映画を見ました。', '昨日=昨日 友達=友達 と 映画=映画 を 見ました=見る'],
    ['この本はとても面白かったです。', 'この=この 本=本 は とても=とても 面白かったです=面白い'],
    ['東京に行きたいです。', '東京=東京 に 行きたいです=行く'],
    ['雨が降っているから、家にいます。', '雨=雨 が 降っている=降る から 家=家 に います=いる'],
    ['静かな部屋で本を読みました。', '静かな=静か 部屋=部屋 で 本=本 を 読みました=読む'],
    ['食べられなかった', '食べられなかった=食べる'],
    ['先生に名前を書かされた。', '先生=先生 に 名前=名前 を 書かされた=書く'],
    ['ちょっと待ってください。', 'ちょっと=ちょっと 待ってください=待つ'],
    // Words only written in kana that conjugate are in the dictionary without a priority tag (scripts/etl/jmdict.js).
    ['胸がときめく。', '胸=胸 が ときめく=ときめく'],
    ['ときめきが高まる。', 'ときめき=ときめく が 高まる=高まる'],
    ['心がときめいている。', '心=心 が ときめいている=ときめく'],
    // Adverbs, mimetic words and adjectival nouns written in kana are in too (scripts/etl/jmdict.js), and katakana
    // used as a style for a hiragana word finds it (トキメキ), but a katakana word of its own stays itself.
    ['しっとり歩く。', 'しっとり=しっとり 歩く=歩く'],
    ['ありきたりでも構わない。', 'ありきたりでも=ありきたり 構わない=構う'],
    ['トキメキが止まらない。', 'トキメキ=ときめく が 止まらない=止まる'],
    ['トキメキだけ感じる。', 'トキメキ=ときめく だけ 感じる=感じる'],
    // Only a whole katakana run: a name's fragment must not turn into a hiragana word (カタリナ -> かたり + ナ).
    ['カタリナは学生です。', 'カタリナ=? は 学生=学生 です'],
    ['好きなんでしょう。', '好きな=好き んでしょう'],
    ['私の名前はジョンです。', '私=私 の 名前=名前 は ジョン=? です'],
    ['毎朝コーヒーを飲みながら新聞を読む。', '毎朝=毎朝 コーヒー=コーヒー を 飲みながら=飲む 新聞=新聞 を 読む=読む'],
    ['日本に来てから三年になります。', '日本=日本 に 来て=来る から 三年=三年 に なります=成る'],
    ['これは何ですか。', 'これ=これ は 何=何 ですか'],
    ['もう宿題をしてしまった。', 'もう=もう 宿題=宿題 を してしまった=する'],
    ['彼は来なかった。', '彼=彼 は 来なかった=来る'],
    ['分かりません', '分かりません=分かる'],
    ['テレビを見たり、音楽を聞いたりします。', 'テレビ=テレビ を 見たり=見る 音楽=音楽 を 聞いたり=聞く します=する'],
    ['窓が開いている。', '窓=窓 が 開いている=開く'],
    ['ドアを開けてもいいですか。', 'ドア=ドア を 開けてもいい=開ける ですか'],
    ['この店のラーメンは安くておいしいので、よく来ます。', 'この=この 店=店 の ラーメン=ラーメン は 安くて=安い おいしい=美味しい ので よく=良く 来ます=来る'],
    ['明日は雨が降るかもしれません。', '明日=明日 は 雨=雨 が 降る=降る かもしれません=かも知れません'],
    ['早く起きなければならない。', '早く=早く 起きなければならない=起きる'],
    ['日本へ行ったことがありますか。', '日本=日本 へ 行った=行く ことがあります=事がある か'],
    ['もっと勉強すればよかった。', 'もっと=もっと 勉強すれば=勉強 よかった=いい'],
    ['彼女は歌が上手です。', '彼女=彼女 は 歌=歌 が 上手です=上手'],
    ['電車に乗り遅れてしまいました。', '電車=電車 に 乗り遅れてしまいました=乗り遅れる'],
    ['子供の時、よく公園で遊んだ。', '子供=子供 の 時=時 よく=良く 公園=公園 で 遊んだ=遊ぶ'],
    ['何を食べたいですか。', '何=何 を 食べたいです=食べる か'],
    ['あそこにいる人は誰ですか。', 'あそこ=あそこ に いる=いる 人=人 は 誰=誰 ですか'],
    ['会議は三時から始まる予定です。', '会議=会議 は 三時=三時 から 始まる=始まる 予定=予定 です'],
    ['母に料理を教えてもらいました。', '母=母 に 料理=料理 を 教えてもらいました=教える'],
    ['このペンを使ってもいいですか。', 'この=この ペン=ペン を 使ってもいい=使う ですか'],
    ['寒いので窓を閉めてください。', '寒い=寒い ので 窓=窓 を 閉めてください=閉める'],
    ['まだ決めていません。', 'まだ=未だ 決めていません=決める'],
    ['試験に合格するために毎日練習している。', '試験=試験 に 合格する=合格 ために=為に 毎日=毎日 練習している=練習'],
    ['お腹が空いた。', 'お腹=お腹 が 空いた=空く'],
    ['すみません、トイレはどこですか。', 'すみません=済みません トイレ=トイレ は どこ=何処 ですか'],
    ['彼はいつも遅れて来る。', '彼=彼 は いつも=何時も 遅れて=遅れる 来る=来る'],
    // A compound verb: 読む's stem + 終わる (context from the corpus' word pairs).
    ['昨日買った本はもう読み終わった。', '昨日=昨日 買った=買う 本=本 は もう=もう 読み=読む 終わった=終わる'],
    // ほうがいい in kana is the set phrase, as the corpus indexes it (the pattern 〜ほうがいい finds both).
    ['早く寝たほうがいいですよ。', '早く=早く 寝た=寝る ほうがいいです=方がいい よ'],
    ['猫が好きじゃない。', '猫=猫 が 好きじゃない=好き'],
    ['一緒に映画を見に行きませんか。', '一緒に=一緒に 映画=映画 を 見=見る に 行きません=行く か'],
    // Ten minutes (十 + 分), not 十分 "enough".
    ['駅から歩いて十分ぐらいです。', '駅=駅 から 歩いて=歩く 十=十 分=分 ぐらい です'],
    ['雪が降りそうだ。', '雪=雪 が 降りそうだ=降る'],
    ['漢字を覚えるのは難しい。', '漢字=漢字 を 覚える=覚える の は 難しい=難しい'],
    // Less common words where the common ones can't explain the text, and other spellings (嘘 for うそ).
    ['ペンキを塗った。', 'ペンキ=ペンキ を 塗った=塗る'],
    ['彼は善人だ。', '彼=彼 は 善人=善人 だ'],
    ['あの時嘘をついてごめんなさい。', 'あの=あの 時=時 嘘=嘘 を ついて=吐く ごめんなさい=ごめんなさい'],
    // Spoken Japanese.
    ['もう食べられないって言ったじゃん。', 'もう=もう 食べられない=食べる って 言った=言う じゃん'],
    ['何してんの？', '何=何 してん=する の'],
    ['そんなこと知らねえよ。', 'そんな=そんな こと=事 知らねえ=知る よ'],
    ['逃げちゃダメだ。', '逃げちゃダメ=逃げる だ'],
    ['ひとりで歩いてゆく。', 'ひとりで=一人で 歩いてゆく=歩く'],
    // Spoken forms (docs/breakdown.md 7.4): past + って "even if", but the past quoted keeps its って; rough い-adjectives;
    // んない for らない; emphasis joined to the word before.
    ['そんなこと言ったって、しょうがないじゃん。', 'そんな=そんな こと=事 言ったって=言う しょうがない=しょうがない じゃん'],
    ['泣いたって笑ったって明日は来る', '泣いたって=泣く 笑ったって=笑う 明日=明日 は 来る=来る'],
    ['どう考えたってわかりませんわ。', 'どう=どう 考えたって=考える わかりません=分かる わ=わ'],
    ['健は僕に９５点を取ったって言っていた。', '健=? は 僕=僕 に ９５=? 点=点 を 取った=取る って 言っていた=言う'],
    ['今、日付変更線越えたって。', '今=今 日付変更線=日付変更線 越えた=越える って'],
    ['やっと一段落したって感じだね。', 'やっと=やっと 一段落した=一段落 って 感じ=感じ だ ね'],
    ['うるせえな、わかってるって。', 'うるせえ=煩い な=な わかってる=分かる って'],
    ['あいつ、マジでうぜー。', 'あいつ=あいつ マジで=マジ うぜー=ウザイ'],
    ['腹減った、なんか食いてえ。', '腹=腹 減った=減る なんか=なんか 食いてえ=食う'],
    ['お前みてえなやつ。', 'お前=お前 みてえ=みたい な=な やつ=奴'],
    ['何言ってんのかさっぱりわかんない。', '何=何 言ってん=言う の か さっぱり=さっぱり わかんない=分かる'],
    ['わかんなかった。', 'わかんなかった=分かる'],
    ['なんとかなんないの？', 'なんとか=何とか なんない=成る の'],
    ['あんないい人。', 'あんな=あんな いい=いい 人=人'],
    ['つまんない映画だった。', 'つまんない=つまんない 映画=映画 だった'],
    // The ら-less potential (ichidan verbs and 来る in kanji), ん for ない, てらっしゃる; words and the explanatory ん unchanged.
    ['信じれないこと', '信じれない=信じる こと=事'],
    ['もうここにも来れなくなるのね', 'もう=もう ここ=ここ にも 来れなくなる=来る の ね'],
    ['これなら食べれます。', 'これ=これ なら 食べれます=食べる'],
    ['手紙を書ける。', '手紙=手紙 を 書ける=書く'],
    ['誰も来てくれない。', '誰=誰 も 来てくれない=来る'],
    ['何見んの？', '何=何 見ん=見る の'],
    ['じっとしていれない。', 'じっとしていれない=じっと'],
    ['道だと思わんか？', '道=道 だ と 思わん=思う か'],
    ['そんなこと知らんかった。', 'そんな=そんな こと=事 知らんかった=知る'],
    ['何もせんで帰った。', '何も=何も せん=する で 帰った=帰る'],
    ['やかんでお湯を沸かす。', 'やかん=やかん で お湯=お湯 を 沸かす=沸かす'],
    ['皆さん、こんにちは。', '皆さん=皆さん こんにちは=今日は'],
    ['明日行くんだ。', '明日=明日 行く=行く んだ'],
    ['もう食べません。', 'もう=もう 食べません=食べる'],
    ['何をしてらっしゃるの？', '何=何 を してらっしゃる=する の'],
    ['申し訳ございません。', '申し訳=申し訳 ございません=ございます'],
    ['すごいっ！', 'すごいっ=凄い'],
    ['行くぞっ！', '行く=行く ぞっ'],
    ['ただいまー。', 'ただいまー=只今'],
    // A long て-form is a request drawn out, not a rough たい (that is only after a godan verb's stem).
    ['助けてー！', '助けてー=助ける'],
    ['早くしてー', '早く=早く してー=する'],
    ['帰りてえ。', '帰りてえ=帰る'],
    // A less common compound verb that is its two common parts (stem + verb in the same form) stands for them; not on する's し
    // nor with the helpers of the 〜始める pattern.
    ['心を撃ち抜かないで', '心=心 を 撃ち抜かない=撃ち抜く で'],
    ['愛しあいましょう', '愛しあいましょう=愛しあう'],
    ['僕の手を振り払う', '僕=僕 の 手=手 を 振り払う=振り払う'],
    ['雨が降り出した。', '雨=雨 が 降り=降る 出した=出す'],
    ['曲を演奏し始めた。', '曲=曲 を 演奏し=演奏 始めた=始める'],
    // Another reading of a kana word counts as less common (おまんま, not お + まんま = まま); drawn out it is the word (ねー, ねえ).
    // おまんまの食い上げ is the idiom's noun (7.6.8: a dictionary noun mixing kanji and kana is not cut).
    ['奴はおまんま食い上げだよ', '奴=奴 は おまんま=おまんま 食い上げ=食い上げ だ よ'],
    ['そうだねー', 'そうだ=そうだ ねー=ね'],
    ['好きですねえ。', '好きです=好き ねえ=ね'],
    ['彼女とっても機嫌がいいですよ。', '彼女=彼女 とっても=とても 機嫌=機嫌 が いいです=いい よ'],
    // An い-adjective in kana as it stands keeps its weight (よい よい); conjugated it stays behind a verb (扱った).
    ['よいよい　それでは失礼するぞ', 'よい=良い よい=良い それでは=それでは 失礼する=失礼 ぞ'],
    ['生徒を公平にあつかった。', '生徒=生徒 を 公平に=公平 あつかった=扱う'],
    // ヶ between kanji: "of" in names, the counter after a number; words that hold it win.
    ['亀ヶ谷坂', '亀=亀 ヶ 谷=谷 坂=坂'],
    ['霞ケ関に行く', '霞=霞 ケ 関=関 に 行く=行く'],
    ['一ヶ月かかる', '一ヶ月=一ヶ月 かかる=掛かる'],
    // Song Japanese: the old ～ぬ negative (also せぬ, こぬ), ゆく forms, and いぬ / きぬ staying nouns.
    ['誰も知らぬ道を行く。', '誰も=誰も 知らぬ=知る 道=道 を 行く=行く'],
    ['もう戻れぬ。', 'もう=もう 戻れぬ=戻る'],
    ['何もせぬまま。', '何も=何も せぬ=する まま=まま'],
    ['消えてゆく。', '消えてゆく=消える'],
    ['ゆこう。', 'ゆこう=行く'],
    ['いぬがはしる。', 'いぬ=いぬ が はしる=走る'],
    ['きぬのふく。', 'きぬ=絹 の ふく=拭く'],
    ['諦めるのはまだ早いぞ。', '諦める=諦める の は まだ=未だ 早い=早い ぞ'],
    // Words the corpus mostly writes in kana (`kana_usage`) though JMdict has no "usually kana" note on them: not や + んだ
    // + ら, か + ま + いません, 切る + いる. 綺麗's uses are counted for its entry (the index writes it 奇麗).
    ['雨がやんだら外出するかもしれない', '雨=雨 が やんだら=止む 外出する=外出 かもしれない=かも知れない'],
    ['ラジオをつけてもかまいませんか', 'ラジオ=ラジオ を つけても=点ける かまいません=構いません か'],
    ['この花、すごくきれいだよ', 'この=この 花=花 すごく=凄い きれいだ=綺麗 よ'],
    // Spoken and old forms from watched lines (docs/breakdown.md 7.6.3): ちまう; ば said fast, behind a word of its own
    // (そりゃ); past + ろ; ざるを得ない; the old き and う of い-adjectives; め after a noun; emphasis inside a word; a kana
    // word the corpus uses where known pieces would tile the kana (か + がん + で); a spelling with kana mixed in (見いだす).
    ['潰れちまえよ!!', '潰れちまえ=潰れる よ'],
    ['術式 出す前に殺されてりゃ世話ないよ', '術式=術式 出す=出す 前=前 に 殺されてりゃ=殺す 世話=世話 ない=無い よ'],
    ['そりゃそうだ', 'そりゃ=それは そうだ=そうだ'],
    ['これで分かったろ', 'これで=これで 分かったろ=分かる'],
    ['併用せざるを得なくなってる', '併用=併用 せざるを得なくなってる=する'],
    ['薄刃とおぼしき娘が現れました', '薄刃=薄刃 と おぼしき=思しい 娘=娘 が 現れました=現れる'],
    ['ああ 薄刃め…', 'ああ=ああ 薄刃=薄刃 め=め'],
    ['危なーい!!', '危なーい=危ない'],
    ['いっつも狼さん!!', 'いっつも=何時も 狼=狼 さん=さん'],
    ['結び直しますからかがんでください', '結び=結び 直します=直す から かがんでください=かがむ'],
    ['私にとってかけがえのない宝物です', '私=私 にとって=に取って かけがえ=かけがえ の ない=有る 宝物=宝物 です'],
    ['２人で見いだしていこう', '２人=２人 で 見いだしていこう=見いだす'],
    // A second show's lines (docs/breakdown.md 7.6.4): ないといけない after the verb; たり after a negative past; a wave dash
    // as ー, shown as written; っす / んス; speech written in katakana, read only where hiragana reads it (not Korean).
    ['急に職場に戻らないといけなくて', '急に=急に 職場=職場 に 戻らないといけなくて=戻る'],
    ['送ったメッセージ見てなかったり', '送った=送る メッセージ=メッセージ 見てなかったり=見る'],
    ['サプラ～イズ！', 'サプラ～イズ=サプライズ'],
    ['え～っと… ず～っと見てた', 'え～っと=えっと ず～っと=ずっと 見てた=見る'],
    ['5000メートルいきま～す', '5000=? メートル=メートル いきま～す=行く'],
    ['３～６ｔ', '３=? ６ｔ=?'],
    ['そう思ってたんスか', 'そう=そう 思ってた=思う んス か'],
    ['いいッスね', 'いい=いい ッス ね'],
    ['ウイッス', 'ウイッス'],
    ['何故 我々ヲ殺ス？', '何故=何故 我々=我々 ヲ 殺ス=殺す'],
    ['ナニイッテルンダソンナワケナイダロウ', 'ナニ=何 イッテル=言う ンダ ソンナ=そんな ワケナイ=わけない ダロウ'],
    ['ヒョンニム', 'ヒョンニム=?'],
    // A Kansai show (docs/breakdown.md 7.6.7): ん for の and る said as ん; Kansai や, へん, とる, はる, なあかん; the clipped
    // volitional, short causative and てく; っしょ, っつって, ばっか, らしい / っぽい as suffix adjectives; a nickname before
    // ちゃん is a name; a long ー after hiragana; a katakana run whole rather than a lone kana unknown.
    ['そんなんばっか', 'そんな=そんな ん ばっか'],
    ['そんな怒るん？', 'そんな=そんな 怒る=怒る ん'],
    ['ちょっとさ聞こえんのよ', 'ちょっと=ちょっと さ 聞こえん=聞こえる の よ'],
    ['人のバッグ触んなよ', '人=人 の バッグ=バッグ 触ん=触る な=な よ'],
    ['誰選ぶんや', '誰=誰 選ぶ=選ぶ んや'],
    ['それ分からんやんか', 'それ=それ 分からん=分かる やんか'],
    ['タイプやわ', 'タイプ=タイプ や わ'],
    ['ここでいいべ', 'ここ=ここ で いい=いい べ'],
    ['そこの芯はぶれへんかってん', 'そこ=そこ の 芯=芯 は ぶれへんかってん=ぶれる'],
    ['テレビ見ーひんから', 'テレビ=テレビ 見ーひん=見る から'],
    ['何しとるん', '何=何 しとる=する ん'],
    ['こう言わなあかんやん', 'こう=こう 言わなあかん=言う やん'],
    ['家庭科室行こか', '家庭科=家庭科 室=室 行こ=行く か'],
    ['一緒に行ってあげよっか', '一緒に=一緒に 行ってあげよっ=行く か'],
    ['書かしてくださいよ', '書かしてください=書く よ'],
    ['見舞いにおせち持ってっただけ', '見舞い=見舞い に おせち=お節 持ってった=持つ だけ'],
    ['可愛いっしょ', '可愛い=可愛い っしょ'],
    ['もっといけよっつって', 'もっと=もっと いけ=いける よ っつって'],
    ['夏らしくていいですね', '夏=夏 らしくて=らしい いいです=いい ね'],
    ['リキッドっぽくて', 'リキッド=リキッド っぽくて=っぽい'],
    ['暗っ', '暗っ=暗い'],
    ['なんだ おめえ', 'なんだ=なのだ おめえ=お前'],
    ['うち つーちゃん ツボ', 'うち=家 つー=? ちゃん=ちゃん ツボ=ツボ'],
    ['お母さんと赤ちゃんと皆さん', 'お母さん=お母さん と 赤ちゃん=赤ちゃん と 皆さん=皆さん'],
    // The clipped volitional not over a command or て-form + よ, nor a kana word written in kanji (よお, おもろ).
    ['風呂 入れよ!!', '風呂=風呂 入れ=入る よ'],
    ['笑ってよ', '笑って=笑う よ'],
    ['頑張れよ', '頑張れ=頑張る よ'],
    ['しゃべろか', 'しゃべろ=喋る か'],
    ['乾杯しよ', '乾杯しよ=乾杯'],
    ['真ん中指定するの おもろ', '真ん中=真ん中 指定する=指定 の お=御 もろ=もろ'],
    // やがる after the ます-stem, てる as てっ before から, る as ん before な, the adjective's stem with っ in kana.
    ['皆が俺を見やがる', '皆=皆 が 俺=俺 を 見やがる=見る'],
    ['待ってっから', '待ってっ=待つ から'],
    ['せっかくなら頑張んなよ', 'せっかく=折角 なら 頑張ん=頑張る な=な よ'],
    ['うまっ！', 'うまっ=上手い'],
    ['カッコイイっしょ', 'カッコイイ=カッコイイ っしょ'],
    ['そうやで', 'そう=そう やで'],
    // The eastern べ only after a verb's or adjective's kana or だ.
    ['指べ', '指=指 べ=?'],
    // A fifth show (docs/breakdown.md 7.6.8): emphasis っ and ー inside a word; mimetics with ッ; a word said twice, a long
    // loanword and a mixed noun kept whole; a counter after a digit; Kansai よる, あかん, せやったら, へんく; といで, rough え and
    // -いい, かろう, くって, volitional + っと, っぷり, っつったら; a cry the dictionary knows with its っ or a vowel drawn out.
    ['ウッソ', 'ウッソ=ウソ'],
    ['ヤッバいな', 'ヤッバい=ヤバい な=な'],
    ['最っ高', '最っ高=最高'],
    ['危ねっ', '危ねっ=危ない'],
    ['ピリッとして', 'ピリッとして=ピリッと'],
    ['チャッチャッと', 'チャッチャッと=ちゃっちゃと'],
    ['ついつい食べた', 'ついつい=ついつい 食べた=食べる'],
    ['そこそこいい', 'そこそこ=そこそこ いい=いい'],
    ['ミートボールとワンタン', 'ミートボール=ミートボール と ワンタン=ワンタン'],
    ['だし巻き卵', 'だし巻き卵=だし巻き卵'],
    ['２か月前', '２=? か月=か月 前=前'],
    ['時間しよるやん', '時間=時間 しよる=する やん'],
    ['寝たらあかん', '寝たら=寝る あかん'],
    ['せやったら行こ', 'せやったら 行こ=行く'],
    ['見えへんくなる', '見えへんくなる=見える'],
    ['分からんくて', '分からんくて=分かる'],
    ['帰っといで', '帰っといで=帰る'],
    ['痛えな', '痛え=痛い な=な'],
    ['わりい！', 'わりい=悪い'],
    ['高かろう', '高かろう=高い'],
    ['買いに行こうっと', '買い=買う に 行こう=行く っと'],
    ['いい食べっぷり', 'いい=いい 食べ=食べる っぷり'],
    ['バッグっつったら', 'バッグ=バッグ っつったら'],
    ['早くって', '早くって=早い'],
    ['おおっ', 'おおっ=おお'],
    ['あらっ', 'あらっ=あら'],
    ['もう～う～っ', 'もう～う～っ=もう'],
  ])('%s', async (sentence, expected) => {
    expect(summary(await breakdown.breakDownText(sentence))).toBe(expected);
  });

  // Sounds in spoken lines (docs/breakdown.md 7.6.1): only pieces that were already unknown, nothing taken from a word; real
  // misses stay unknown. Small kana stay with their mora (レジィ), a small vowel draws out the word before (ちょっとぉ).
  it.each([
    ['うっ！', 'うっ=sound'],
    ['ど… どうして？', 'ど=sound どうして=どうして'],
    ['ハッ…フフフッ', 'ハッ=sound フフフッ=フフフッ'],
    ['あの… 旦那様ん？', 'あの=あの 旦那様=旦那様 ん=sound'],
    ['部屋ん中', '部屋=部屋 ん 中=中'],
    ['ハハ…', 'ハハ=sound'],
    ['ハハハハハ…', 'ハハハハハ=sound'],
    ['ははは', 'ははは=sound'],
    ['まあ 近う寄れ', 'まあ=まあ 近う=近い 寄れ=寄る'],
    ['レジィと同じ', 'レジィ=? と 同じ=同じ'],
    ['ちょっとぉ!!', 'ちょっとぉ=ちょっと'],
    ['うう… う…', 'うう=sound う=sound'],
    ['ぎゃ！', 'ぎゃ=sound'],
    // 7.6.8: a laugh with っ, a stutter with small kana or っ, a katakana laugh before hiragana, a lone cry mora.
    ['ハッハ', 'ハッハ=sound'],
    ['ドゥルルルルル', 'ドゥルルルルル=sound'],
    ['うっうっ', 'うっうっ=sound'],
    ['ハハッいってらっしゃい', 'ハハッ=sound いってらっしゃい=行ってらっしゃい'],
    ['ギョ？', 'ギョ=sound'],
  ])('sounds: %s', async (sentence, expected) => {
    const { pieces } = await breakdown.breakDownText(sentence);
    const shown = pieces
      .filter((p) => p.kind !== 'punctuation')
      .map((p) => p.text + (p.kind === 'word' ? `=${p.match.word.word}` : p.kind === 'unknown' ? (p.sound ? '=sound' : '=?') : ''))
      .join(' ');
    expect(shown).toBe(expected);
  });

  it('explains conjugations step by step, with furigana for the conjugated form', async () => {
    const [piece] = (await breakdown.breakDownText('食べられなかった')).pieces;
    expect(piece.match.steps).toEqual(['Potential / passive', 'Negative', 'Past']);
    expect(piece.furigana).toEqual([{ text: '食', reading: 'た' }, { text: 'べられなかった' }]);
    const [kuru] = (await breakdown.breakDownText('来なかった')).pieces;
    expect(kuru.furigana[0]).toEqual({ text: '来', reading: 'こ' });
    const [kimasu] = (await breakdown.breakDownText('来ます')).pieces;
    expect(kimasu.furigana[0]).toEqual({ text: '来', reading: 'き' });
  });

  it('takes the readings a lyric gives in brackets, and keeps what the dictionary read', async () => {
    const plain = await breakdown.breakDownText('運命[さだめ]に逆らって');
    // The brackets leave the text, so offsets are in the plain text.
    expect(plain.text).toBe('運命に逆らって');
    const [fate] = plain.pieces;
    expect(fate).toMatchObject({ kind: 'word', text: '運命', start: 0 });
    expect(fate.furigana).toEqual([{ text: '運命', reading: 'さだめ' }]);
    expect(fate.match.word.reading).toBe('うんめい');
    expect(fate.sung).toEqual([{ text: '運命', reading: 'さだめ', usual: 'うんめい' }]);
    // A reading over the kanji of a conjugated word (行[ゆ]く, 永遠[とわ]に): only those kanji change.
    const [go] = (await breakdown.breakDownText('行[ゆ]くよ')).pieces;
    expect(go.furigana).toEqual([{ text: '行', reading: 'ゆ' }, { text: 'く' }]);
    const [forever] = (await breakdown.breakDownText('永遠[とわ]に')).pieces;
    expect(forever.furigana).toEqual([{ text: '永遠', reading: 'とわ' }, { text: 'に' }]);
    const [serious] = (await breakdown.breakDownText('本気[マジ]だよ')).pieces;
    expect(serious.furigana[0]).toEqual({ text: '本気', reading: 'マジ' });
    expect(serious.sung).toEqual([{ text: '本気', reading: 'マジ', usual: 'ほんき' }]);
    // The usual reading given again is not a different way of singing it.
    const [alive] = (await breakdown.breakDownText('生[い]きて')).pieces;
    expect(alive.sung).toBeUndefined();
    // A bracket with no kanji before it stays text.
    expect(summary(await breakdown.breakDownText('[Chorus] 君が好き'))).toContain('君=君');
  });

  it('reads the old adverb 近う as ちこう', async () => {
    const { pieces } = await breakdown.breakDownText('近う寄れ');
    expect(pieces[0].furigana).toEqual([{ text: '近', reading: 'ちこ' }, { text: 'う' }]);
  });

  it('explains particles from the grammar table', async () => {
    const pieces = (await breakdown.breakDownText('私は学生です')).pieces;
    expect(pieces[1]).toMatchObject({ kind: 'grammar', grammar: { text: 'は', reading: 'わ', kind: 'particle' } });
  });

  it('offers other words for the same text', async () => {
    const [piece] = (await breakdown.breakDownText('開く')).pieces;
    expect([piece.match.word, ...piece.alternatives.map((a) => a.word)].map((w) => w.reading)).toEqual(
      expect.arrayContaining(['あく', 'ひらく']),
    );
  });

  it('guesses furigana for kanji outside any known word and reports writing progress', async () => {
    await writing.setLeitnerStatus('猫'.codePointAt(0), 3);
    const result = await breakdown.breakDownText('猫と彁');
    expect(result.kanji['猫']).toMatchObject({ literal: '猫', box: 3 });
    const unknown = result.pieces.find((p) => p.kind === 'unknown');
    expect(unknown.text).toBe('彁');
  });

  it('says where each piece starts in UTF-16 units, past characters that take two', async () => {
    const text = '😀𠮟られた学生';
    const { pieces } = await breakdown.breakDownText(text);
    for (const piece of pieces) expect(text.slice(piece.start, piece.start + piece.text.length)).toBe(piece.text);
    expect(pieces.at(-1)).toMatchObject({ text: '学生', start: 7 });
  });

  it('keeps a short history, most recent first, without duplicates', async () => {
    const at = (minute) => new Date(2026, 9, 23, 12, minute);
    await breakdown.addToBreakdownHistory('私は学生です', at(1));
    await breakdown.addToBreakdownHistory('猫が好き', at(2));
    await breakdown.addToBreakdownHistory('  私は学生です ', at(3));
    const history = await breakdown.getBreakdownHistory();
    expect(history.map((h) => h.text)).toEqual(['私は学生です', '猫が好き']);
    await breakdown.deleteFromBreakdownHistory(history[1].id);
    expect((await breakdown.getBreakdownHistory()).map((h) => h.text)).toEqual(['私は学生です']);

    const backup = require('../backup');
    const snapshot = await backup.createUserDataSnapshot();
    mockDb = createNodeDatabase();
    expect((await backup.importUserDataFromJson(JSON.stringify(snapshot))).breakdownHistory).toBe(1);
    expect((await breakdown.getBreakdownHistory()).map((h) => h.text)).toEqual(['私は学生です']);
  });
});
