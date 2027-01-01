import type { Word } from '@/types/kanji';

/**
 * What a verb or adjective is said of, and what it then means (docs/japanese-quality.md 2): a cold is caught (引く), a light
 * turned on, an umbrella held up. Used twice: as evidence for where a sentence is cut and which of the words written alike it
 * has (`utils/sentence.ts`), and for the meaning shown (`utils/wordContext.ts`). A rule is about a kind of phrase, never about
 * one sentence. Pure data.
 */

/** A dictionary word by its spelling and reading, and the meaning: its number in the dictionary, or English of our own. */
export interface Said {
  word: string;
  reading: string;
  /** The gloss it begins with, or `=` and our own words where the dictionary has no such meaning (it keeps six). */
  means: string;
}

interface Collocation {
  nouns: ReadonlySet<string>;
  /** The particles that may join them: を also covers は, も and nothing said. */
  link: string;
  said: readonly Said[];
}

const LIGHTS = '電気 でんき 明かり 灯り あかり ライト ランプ 電灯';
const MACHINES = 'テレビ エアコン クーラー ストーブ 暖房 冷房 ヒーター ラジオ パソコン スイッチ 電源 扇風機 コンピューター ステレオ';
const PLACES_TO = '駅 家 うち 空港 学校 会社 ホテル 病院 東京 京都 大阪 日本 目的地 ここ そこ 町 街 村 国 店 港 頂上 バス停 教室';
const VEHICLES = 'バス 電車 タクシー 車 飛行機 船 自転車 地下鉄 新幹線 バイク 汽車 馬';
const WARES = '値段 物価 家賃 料金 車 時計 靴 服 レストラン 店 料理 ケーキ 切符 チケット 肉 魚 野菜 果物 本 かばん カメラ パソコン テレビ ホテル コーヒー タクシー シャツ 薬';

/** verb | reading | gloss it begins with (or =own words) | particle | nouns */
const TABLE = `
引く ひく|to catch (a cold)|を|風邪 かぜ カゼ
引く ひく|=to look up (in a dictionary)|を|辞書 じしょ 辞典 字引 単語 言葉
引く ひく|to draw (a line|を|線 図
引く ひく|to draw (a card|を|くじ カード
引く ひく|to draw (attention|を|注意 興味 関心 目 気
弾く ひく|to play|を|ピアノ ギター バイオリン ベース オルガン チェロ 三味線 琴 キーボード ウクレレ ハープ 曲 楽器
点ける つける,付ける つける|=to turn on; to switch on|を|${LIGHTS} ${MACHINES} 火
付ける つける|=to be careful (with 気を)|を|気
付ける つける|=to put on; to wear|を|アクセサリー ネックレス ピアス 指輪 マスク 口紅 香水 リボン ブローチ
消す けす|to turn off|を|${LIGHTS} ${MACHINES}
消す けす|to extinguish|を|火 ろうそく ロウソク タバコ たばこ 煙草 炎
消す けす|to erase|を|字 文字 黒板 絵 名前 線 データ 写真 メール 答え
消す けす|to remove|を|匂い 臭い におい 痛み 跡 記憶
消える きえる|to go out|が|${LIGHTS} 火 炎 テレビ ろうそく
撮る とる|to take (a photograph)|を|写真 しゃしん
撮る とる|to record (audio|を|ビデオ 動画 映画 映像
取る とる|=to grow older (with 年を)|を|年 歳
取る とる|=to get; to take (time off)|を|休み 休暇
取る とる|to get; to obtain|を|免許 免許証 資格 ビザ 賞 点 百点 許可 満点 単位
取る とる|=to take (notes)|を|ノート メモ
取る とる|to take|を|塩 砂糖 本 コップ 皿 お皿 荷物 手 新聞 しょうゆ 醤油 傘 はし 箸
取る とる|=to make contact (with 連絡を)|を|連絡
聞く きく|to ask|を|道 値段 質問 名前 理由 意味 電話番号 番号 住所 予定 わけ 訳 年 年齢 都合 場所
聞く きく|to listen|を|音楽 歌 曲 ラジオ CD ニュース 授業 話 お話 説明 レコード テープ クラシック ジャズ 講義 物語
聞く きく|to hear|を|声 音 物音 鳥
聞く きく|to hear about|を|噂 うわさ
降りる おりる|to alight|を|${VEHICLES}
降りる おりる|to alight|から|${VEHICLES}
降りる おりる|to alight|で|駅 ここ そこ どこ バス停 空港 次
降りる おりる|to descend|を|階段 山 坂 滑り台 エスカレーター
降りる おりる|to descend|に|下 一階 地下
要る いる|to be needed|が|お金 おかね 金 時間 助け 手伝い 許可 ビザ パスポート 予約 傘 勇気 理由 返事 心配 言葉 説明 袋 レシート
降る ふる|to fall|が|雨 あめ 雪 ゆき みぞれ あられ ひょう 大雨 小雨 大雪
浴びる あびる|to take (e.g. shower)|を|シャワー お風呂 風呂
浴びる あびる|=to bask in (sunlight)|を|日光 太陽 光 日差し
浴びる あびる|to dash over oneself|を|水 湯 お湯
差す さす|to hold up (an umbrella|を|傘 かさ 日傘
差す さす|to shine|が|日 光 朝日 夕日 日光 日差し 陽
刺す さす|to sting|が|蚊 蜂 ハチ 虫
刺す さす|to sting|に|蚊 蜂 ハチ 虫
刺す さす|to pierce|で|針 ナイフ 包丁
指す さす|to point|を|方向 方角 人
空く すく|to be hungry|が|お腹 おなか 腹 はら オナカ
空く すく|to become less crowded|が|電車 バス 道 道路 店 レストラン 車内 地下鉄 高速道路 プール
空く あく|to be vacant|が|席 部屋 椅子 いす トイレ 隣 となり 時間 手 予定 会議室 駐車場
空く あく,開く あく|=to have (a hole)|が|穴
開く あく|to open (e.g. doors)|が|ドア 窓 戸 門 箱 ふた 蓋 口 引き出し 扉
開く あく|to open (e.g. business|が|店 銀行 郵便局 スーパー 図書館 デパート 病院
切る きる|to terminate|を|電話
切る きる|to turn off|を|${LIGHTS} ${MACHINES}
切る きる|to cut|を|髪 紙 野菜 肉 木 パン ケーキ 指 爪 りんご トマト 髪の毛 魚 糸 ひも 手
履く はく|to put on|を|靴 くつ 靴下 くつした ズボン スカート パンツ スリッパ ブーツ サンダル 下駄 ジーンズ
被る かぶる|to put on|を|帽子 ぼうし ヘルメット
着る きる|to wear|を|服 シャツ 着物 コート セーター スーツ ドレス 制服 ワンピース 上着 ジャケット パジャマ 浴衣 洋服 Tシャツ 和服
出す だす|to send|を|手紙 はがき 葉書 荷物 メール 年賀状 小包
出す だす|to submit|を|宿題 レポート 書類 答え 願書 作文 論文
出す だす|=to put out (the rubbish)|を|ごみ ゴミ
出す だす|=to run (a fever)|を|熱 ねつ
出す だす|to take out|を|お金 財布 本 ノート 教科書 辞書 パスポート 切符 ペン
出る でる|to leave|を|家 うち 部屋 学校 会社 駅 店 教室 国 町 街 お風呂 風呂 病院 ホテル
出る でる|=to graduate (from)|を|大学 高校 中学 中学校 高等学校
出る でる|=to answer (the phone)|に|電話
出る でる|=to take part (in); to appear (in)|に|会議 授業 試合 テレビ 大会 ドラマ 映画 パーティー
出る でる|=to go outside|に|外
出る でる|to appear|が|熱 咳 せき 涙 鼻水 汗 血 月 星 太陽 虹 声 お釣り おつり 芽
出る でる|to leave (on a journey)|が|バス 電車 船 飛行機
入る はいる|=to take (a bath)|に|お風呂 風呂 おふろ
入る はいる|to join|に|大学 学校 会社 高校 クラブ 部 チーム 中学 小学校 サークル
入る はいる|to enter|に|部屋 店 家 教室 中 喫茶店 レストラン 図書館 うち 建物 病院 プール 海 トイレ
入る はいる|to be contained|が|砂糖 塩 お金 肉 卵 牛乳 お酒 アルコール 荷物
上がる あがる|=to stop (of rain)|が|雨 あめ
上がる あがる|to increase|が|値段 給料 温度 気温 物価 熱 料金 税金
上がる あがる|to rise|を|階段 坂
上がる あがる|to get out (of water)|から|お風呂 風呂 プール
曲がる まがる|to turn|を|角 かど 道 信号 交差点 ここ そこ
曲がる まがる|to turn|に|右 左 みぎ ひだり
曲がる まがる|to turn|へ|右 左 みぎ ひだり
曲がる まがる|to bend|が|腰 背中 木 枝 指 針金 釘
持つ もつ|to possess|を|車 家 お金 子供 兄弟 夢 興味 自信 権利 会社 カメラ パソコン 携帯 意味 希望
持つ もつ|to hold (in|を|かばん 鞄 荷物 傘 手 バッグ 袋 箱 花 旗 はし 箸
やる やる|to give|を|水 えさ 餌
やる やる|to do|を|宿題 仕事 テニス スポーツ サッカー ゲーム バイト アルバイト 野球 練習
点く つく,付く つく|to be turned on|が|${LIGHTS} ${MACHINES}
点く つく|to be lit|が|火
着く つく|to arrive|に|${PLACES_TO}
着く つく|to sit on|に|席 テーブル
経つ たつ|to pass|が|時間 時 とき 月日 年月 日
建つ たつ|to be erected|が|家 ビル 建物 マンション 学校 ホテル
泊まる とまる|to stay|に|ホテル 旅館 民宿 ユースホステル
止まる とまる|to stop (moving)|が|車 電車 バス 時計 エレベーター タクシー 機械 自転車
止める とめる|to park|を|車 自転車 バイク
見る みる|=to have (a dream)|を|夢 ゆめ
開ける あける|to open (a door|を|ドア 窓 箱 戸 ふた 蓋 口 缶 瓶 カーテン 扉 袋 目 門 引き出し
開ける あける|to open (for business|を|店
開ける あける|=to make (a hole)|を|穴
閉める しめる|to close|を|ドア 窓 店 カーテン 戸 ふた 蓋 門 扉 引き出し
締める しめる|to wear (necktie|を|ネクタイ ベルト シートベルト 帯
上げる あげる|to give|を|プレゼント 花 お菓子 チョコレート チョコ お金 本 誕生日プレゼント お土産 おみやげ 時計
上げる あげる|to raise|を|手 顔 旗
上げる あげる|to increase|を|値段 温度 給料 音 スピード
呼ぶ よぶ|to summon|を|タクシー 医者 警察 救急車 店員 警官 お巡りさん
呼ぶ よぶ|to call out|を|名前
高い たかい|expensive|が|${WARES}
高い たかい|high; tall|が|背 山 木 ビル 建物 塔 空 天井 タワー 鼻 所 ところ
高い たかい|high (level)|が|熱 温度 気温 湿度 レベル 人気 可能性
低い ひくい|short|が|背 せ
低い ひくい|low (rank|が|値段 温度 気温 レベル 給料
飲む のむ|=to take (medicine)|を|薬 くすり 錠剤 風邪薬
吸う すう|=to smoke|を|タバコ たばこ 煙草
吸う すう|to breathe|を|息 空気
入れる いれる|=to make (tea, coffee)|を|お茶 コーヒー 紅茶 茶
入れる いれる|to put in|に|かばん 箱 冷蔵庫 ポケット 袋 財布 コーヒー 紅茶 鞄 カップ 中
磨く みがく|=to brush (one's teeth)|を|歯 は
教える おしえる|to tell|を|道 電話番号 名前 住所 時間 場所 答え 番号 理由 秘密 メールアドレス
教える おしえる|to teach|を|英語 日本語 数学 ピアノ 料理 音楽 漢字 中国語 歴史 使い方 フランス語
送る おくる|to send|を|手紙 荷物 メール 写真 プレゼント はがき お金 小包 データ ファイル
送る おくる|to see off|まで|駅 家 空港 うち ホテル
辞める やめる,止める やめる|=to quit|を|会社 仕事 学校 アルバイト バイト 部活
止める やめる|to stop (an activity)|を|タバコ たばこ お酒 煙草 酒
鳴く なく|to make sound|が|鳥 猫 犬 虫 セミ 蝉 小鳥 カエル 蛙 牛 ねこ いぬ とり
泣く なく|to cry|が|赤ちゃん 子供 子ども 妹 弟 人 女の子 男の子 彼女 娘 息子
鳴る なる|to sound|が|電話 ベル 鐘 チャイム 目覚まし 時計 携帯 アラーム
受ける うける|=to take (an exam, a lesson)|を|試験 テスト 授業 レッスン 検査
受ける うける|to receive|を|電話 賞 質問 注文 手紙
掛ける かける|to make (a call)|を|電話 でんわ
掛ける かける|to put on (glasses|を|眼鏡 めがね メガネ サングラス
掛ける かける|=to lock (with 鍵を)|を|鍵 かぎ カギ
掛ける かける|=to call out (to)|を|声
掛ける かける|=to cause (trouble, worry)|を|迷惑 心配 苦労 負担
掛ける かける|=to sit down|に|椅子 いす ソファー ベンチ
掛かる かかる|to take (a resource|が|時間 お金 費用
掛かる かかる|=to be locked (with 鍵が)|が|鍵 かぎ カギ
早い はやい|fast|が|電車 バス 車 足 新幹線 飛行機 地下鉄 スピード 話 流れ 話すの 食べるの 歩くの
貼る はる|to stick|を|切手 きって ポスター 写真 シール 紙
弾む はずむ|to get lively|が|話 会話
渡る わたる|to cross over|を|橋 道 川 海 横断歩道 道路 通り
出来る できる|to come into existence|が|店 お店 駅 ビル 道 建物 橋 公園 学校 病院 ホテル スーパー コンビニ レストラン 工場 会社 デパート 図書館 町 街 穴 傷 虹 影 列 差 時間 隙間
出来る できる|=to make, to get (a friend, partner); to have (a child)|が|友達 友だち ともだち 彼氏 彼女 恋人 子供 子ども 赤ちゃん 仲間 好きな人
出来る できる|=to be ready; to be done|が|ご飯 ごはん 料理 昼ご飯 晩ご飯 朝ご飯 夕飯 準備 用意 支度 食事 宿題
通う かよう|to go to (school|に|学校 会社 大学 高校 中学校 小学校 塾 病院 教室 日本語学校 ジム 幼稚園 図書館
通う かよう|to go to and from|で|${VEHICLES}
通る とおる|to go by|を|道 前 橋 ここ 公園
借りる かりる|to rent|を|部屋 アパート 家 マンション 事務所
借りる かりる|to borrow|を|本 お金 傘 かさ ペン 鉛筆 辞書 ノート CD DVD 消しゴム
吹く ふく|to blow (of the wind)|が|風 かぜ 春風 北風
吹く ふく|to play|を|笛 フルート トランペット ハーモニカ サックス ラッパ 口笛
頼む たのむ|=to order (food, drinks)|を|ビール コーヒー ピザ 料理 ワイン ラーメン 飲み物 お酒 デザート 紅茶 水
落とす おとす|to drop|を|財布 鍵 お金 携帯 コップ お皿 皿 指輪 スマホ 携帯電話 切符 ハンカチ 卵
落とす おとす|to clean off|を|汚れ 化粧 しみ メイク 泥
落とす おとす|to lower|を|スピード 速度 肩 声
拾う ひろう|to pick up|を|ごみ ゴミ 石 貝 貝殻 お金 財布 落ち葉 鍵
拾う ひろう|=to catch (a taxi)|を|タクシー
届ける とどける|to report|に|警察 交番
届ける とどける|to deliver|を|手紙 荷物 花 プレゼント 小包
済む すむ|to finish|が|仕事 宿題 食事 用事 用 授業 準備 手続き
進む すすむ|to be fast|が|時計
進む すすむ|to make progress|が|仕事 工事 準備 勉強 研究 計画 話
進む すすむ|to advance|に|前 右 左 先
明るい あかるい|light|が|部屋 空 外 月 電気 教室 星
詰める つめる|=to move closer together (to make room)|を|席 間 間隔 列
明るい あかるい|cheerful|が|性格 人 彼女 彼 声
暗い くらい|=gloomy; not cheerful|が|性格 人 彼 彼女
暗い くらい|dark|が|部屋 空 外 夜 道 教室 家 場所 所 ところ 森
近い ちかい|near|が|駅 家 学校 会社 うち 海 店
近い ちかい|near|から|駅 家 学校 会社 うち ここ そこ 海 空港
近い ちかい|near|に|駅 家 学校 会社 うち ここ 海
片付ける かたづける|to put in order|を|部屋 机 台所 本 おもちゃ 荷物 服 お皿 テーブル
片付ける かたづける|to finish|を|仕事 宿題 用事
返す かえす|to respond|を|返事 メール 言葉
直る なおる|=to get better; to recover|が|病気 風邪 怪我 けが 熱 傷
見える みえる|to come|が|お客さん お客様 お客さま
重い おもい|serious (|が|病気 罪 責任 けが 怪我 症状
大きい おおきい|loud|が|声 音 テレビの音 音楽
小さい ちいさい|low|が|声 音
青い あおい|pale|が|顔 顔色
落ちる おちる|=to fail (an exam)|に|試験 テスト 大学 入試 面接 受験
落ちる おちる|to come off|が|汚れ しみ 色 化粧 メイク
遅れる おくれる|to be slow|が|時計 腕時計
飛ぶ とぶ|to jump|を|溝 水たまり 柵
昇る のぼる|to ascend|が|太陽 日 朝日 月
叶える かなえる|to grant|を|夢 願い 恋 思い 望み
叶う かなう|to come true|が|夢 願い 恋 思い 望み
乗る のる|=to give advice (with 相談に)|に|相談
乗る のる|to get on (train|に|${VEHICLES}
濃い こい|strong (flavour|が|お茶 味 コーヒー 紅茶
濃い こい|deep (colour)|が|色
濃い こい|thick (consistency)|が|霧 髭 ひげ
深い ふかい|dense (e.g. fog)|が|霧
伸びる のびる|=to grow (longer)|が|髪 背 爪 髪の毛 木
早い はやい|fast|が|時間がたつの たつの 経つの
書く かく|to draw|を|地図 図 図面 線 漫画
止まる とまる|to alight|に|木 枝 花 電線 屋根
咲く さく|to bloom|が|花 桜 さくら バラ 梅
閉まる しまる|to be shut|が|ドア 店 窓 銀行 門 戸 図書館
熱い あつい|hot (to the touch)|が|お茶 コーヒー お湯 スープ お風呂 湯
遅い おそい|slow|が|足 電車 車 バス 歩くの スピード 仕事 船 インターネット
遅い おそい|late|が|時間 夜 帰り 朝 返事
早い はやい|early|が|朝 時間 夜
薄い うすい|thin (of|が|本 紙 肉 板 壁 パソコン 財布
薄い うすい|weak|が|味 お茶 コーヒー スープ
薄い うすい|pale|が|色
悪い わるい|=bad; poor|が|頭 目 体 気分 具合 気持ち 天気 調子 都合
休む やすむ|to be absent|を|学校 仕事 会社 授業 クラス 練習 アルバイト バイト
綺麗 きれい|clean|が|部屋 トイレ 手 水 台所 教室 お皿 空気 川 お手洗い
綺麗 きれい|pretty|が|花 海 景色 星 山 字 写真 着物 女の人 空 桜 夕日 絵 服 声 目 彼女 奥さん 人 月 雪 色 庭
作る つくる|to make|を|料理 ケーキ カレー ご飯 晩ご飯 朝ご飯 昼ご飯 お弁当 サラダ 友達 音楽 本棚
守る まもる|to keep (i.e. a promise)|を|約束 秘密 時間 期限 締め切り
守る まもる|to abide (by the rules)|を|規則 ルール 法律 校則 交通規則 決まり
破る やぶる|to break (e.g. promise)|を|約束
破る やぶる|to break (a record)|を|記録
見る みる|to watch|を|テレビ 映画 番組 ドラマ 試合 アニメ ビデオ
起きる おきる|to occur|が|事故 事件 地震 戦争 問題 火事 爆発
起こる おこる|to occur|が|事故 事件 地震 戦争 問題 火事
起こす おこす|to cause|を|事故 問題 事件 騒ぎ 火事 奇跡 反乱
立てる たてる|to make (plans)|を|計画 予定 プラン 作戦
立てる たてる|to make (a noise)|を|音 物音 声
払う はらう|to pay (e.g. attention)|を|注意 敬意 関心
譲る ゆずる|to give up (e.g. one's seat)|を|席
切れる きれる|to expire (time limit|が|期限 賞味期限 パスポート 定期 免許
打つ うつ|to type|を|メール 文章 電報
出す だす|=to raise (one's voice)|を|声 大声 大きな声
取る とる|=to get (sleep, rest)|を|休憩 休息
掛ける かける|=to spend (time, money)|を|時間 お金
掛ける かける|=to iron|を|アイロン
掛かる かかる|=to get a call|が|電話
付ける つける|=to give (a name)|を|名前
付ける つける|to keep a diary|を|日記
焼く やく|=to bake|を|パン ケーキ クッキー
効く きく|to be effective|が|薬
渇く かわく|=to be thirsty|が|喉 のど
痛む いたむ|to hurt|が|胸 頭 歯 腰
`;

const rules = new Map<string, Collocation[]>();
for (const line of TABLE.trim().split('\n')) {
  const [words, means, link, nouns] = line.split('|');
  if (!nouns) continue;
  const said = words.split(',').map((w): Said => ({ word: w.split(' ')[0], reading: w.split(' ')[1], means }));
  const rule = { nouns: new Set(nouns.split(' ')), link, said };
  for (const { reading } of said) rules.set(reading, [...(rules.get(reading) ?? []), rule]);
}

/** は, も or nothing may stand for が and を: お腹はすいて, 傘さして. */
const linked = (said: string, wanted: string): boolean => {
  const bare = said.replace(/[はも]$/, '');
  return bare === wanted || (bare === '' && (wanted === 'を' || wanted === 'が')) || (bare === 'が' && wanted === 'を') || (bare === 'の' && wanted === 'が') || (bare === 'へ' && wanted === 'に');
};

/** Whether `noun` + `link` is what this word is said of, by its spelling and reading: evidence for the cut (お腹が|すきました). */
export function saidOf(noun: string, link: string, word: Pick<Word, 'word' | 'reading'>): boolean {
  return (rules.get(word.reading) ?? []).some((r) => r.nouns.has(noun) && linked(link, r.link) && r.said.some((s) => s.word === word.word));
}

/** Nouns written alike in kana, by the verb they go with: はしを渡る, はしで食べる. */
const NOUNS = `
はし|橋|渡る 架かる 架ける 造る
はし|箸|食べる 使う 持つ
あめ|雨|降る 止む 降り出す 濡れる
あめ|飴|食べる 舐める なめる
かみ|髪|切る 伸びる 伸ばす 洗う 長い 短い とかす 染める 乾かす
かみ|紙|書く 折る 貼る 破る
はな|花|咲く 散る 枯れる 植える
はな|鼻|かむ 高い 低い
はな|花|買う 摘む 飾る
は|歯|磨く 痛い
かぜ|風邪|引く
かぜ|風|吹く 強い
くも|雲|浮かぶ 流れる
かぎ|鍵|掛かる 掛ける 開ける 開く 閉める 無くす 忘れる 失くす 落とす
`;
const nounsBy = new Map<string, Map<string, string>>();
for (const line of NOUNS.trim().split('\n')) {
  const [kana, noun, verbs] = line.split('|');
  const by = nounsBy.get(kana) ?? new Map<string, string>();
  for (const verb of verbs.split(' ')) by.set(verb, noun);
  nounsBy.set(kana, by);
}
/** The noun a kana word is before this verb or adjective. */
export const nounBefore = (kana: string, predicate: string): string | undefined => nounsBy.get(kana)?.get(predicate);

/** What the word means there: the word to take (the first of the rule's that `has`) and the meaning; undefined when no rule knows. */
export function meansWith(noun: readonly string[], link: string, reading: string, has: (said: Said) => boolean): Said | undefined {
  for (const rule of rules.get(reading) ?? []) {
    if (!linked(link, rule.link) || !noun.some((n) => rule.nouns.has(n))) continue;
    const said = rule.said.find(has);
    if (said) return said;
  }
  return undefined;
}

const LINK_AT_END = /^(.*?)(からは|までは|には|では|にも|でも|から|まで|を|が|は|も|に|で|の|へ|)$/su;
/** Is this word what the text before it says: 傘を|さした is 差す, おなかが|すいた is 空く? */
export function saidAfter(before: string, word: Pick<Word, 'word' | 'reading'>): boolean {
  if (!rules.has(word.reading)) return false;
  const [, said, link] = LINK_AT_END.exec(before) ?? [];
  if (!said) return false;
  // 夜遅く, 年取った: one word
  if (link === '' && /\p{Script=Han}$/u.test(said)) return false;
  for (let from = Math.max(0, said.length - 8); from < said.length; from++) {
    // 香水を is no 水を
    if (/^[\p{Script=Han}ァ-ヺー]/u.test(said.slice(from)) && /[\p{Script=Han}ァ-ヺー]$/u.test(said.slice(0, from))) continue;
    if (saidOf(said.slice(from), link, word)) return true;
  }
  return false;
}
