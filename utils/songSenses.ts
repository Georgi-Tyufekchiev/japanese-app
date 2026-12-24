import type { Word } from '@/types/kanji';

import { asGiven } from './everydaySense';
import { shortGloss } from './fittingGloss';
import { katakanaToHiragana } from './kana';
import type { Piece } from './sentence';
import { helpsVerb } from './songReadings';

/**
 * Which of a word's meanings a song line uses, from the words around it (docs/songs.md 11.10). The dictionary puts its
 * oldest or plainest meaning first: 込める "to load (a gun)", 伝わる "to spread (of a rumour)", 振る "to wave". The meanings
 * shown are the dictionary's own. Pure.
 */

interface Place {
  /** The noun this word goes with: 涙 in 涙を流す and 涙流す; '' when there is none. */
  noun: string;
  /** The particle between them, '' when there is none. */
  link: string;
  before: Piece | undefined;
  /** The word or particle before it, over a space: いい加減 after もう. */
  last: Piece | undefined;
  /** The text from this word to the end of its phrase. */
  ahead: string;
  /** The same over the spaces, to the next real punctuation: ジリジリ 心焦がす. */
  beyond: string;
  next: Piece | undefined;
  /** Something from here to the end of the phrase says no. */
  no: boolean;
  piece: Piece;
}
/** The number of a meaning, or the gloss to begin with; undefined: the dictionary's first. */
type Pick = number | string | undefined;

const steps = (piece: Piece | undefined): string => (piece?.kind === 'word' ? piece.match.steps.join(' ') : '');
const has = (list: string, text: string): boolean => list.split(' ').includes(text);
/** The step of a な-word before its noun (`utils/deinflect.ts`). */
const BEFORE_NOUN = 'な: before a noun';
const KANA = /^[ぁ-ゖァ-ヺー]+$/;
const isNo = (piece: Piece): boolean => (piece.kind === 'word' ? /(?:Negative|: not|ずに: without)/.test(steps(piece)) || piece.match.word.word === '無い' : piece.kind === 'grammar' && piece.text.startsWith('じゃない'));

const FIXED: Readonly<Record<string, Pick>> = {
  携帯: 1,
  為: 1,
  素直: 1,
  瞳: 1,
  にやける: 1,
  やっぱ: 3,
  込める: 1,
  ガチガチ: 1,
  言葉: 1,
  声: 0,
  メール: 0,
  壁: 0,
  道しるべ: 0,
  君: '=you',
  心: 'heart',
  大丈夫: '=all right; okay',
  ちゃんと: 'properly',
  何より: '=more than anything',
  成る: 'to become',
  耳: 0,
  一つ: 0,
  教える: 1,
  戻る: 1,
  渡す: 2,
  チェック: 1,
  余韻: 1,
  本命: 1,
  周り: 1,
  足す: 1,
  オープン: 1,
  彷徨う: 'to wander about',
  さまよう: 'to wander about',
  どちら: 1,
  譲る: 2,
  進む: 'to go forward',
  晴れ間: 'interval of clear weather',
  告白: 'declaration of love',
  投稿: 'post (on a blog',
  余裕: 1,
  刺激: 2,
  役: '=role; part',
  受け止める: 1,
  甘える: 1,
  無くなる: 2,
  ちょい: 0,
  まあ: 2,
  ただ: 3,
  フリーズ: 1,
  乗り越える: 1,
  差し込む: 1,
  凹む: 2,
  級: 1,
  三日: 1,
  際: 1,
  時に: 1,
  あらら: 'huh',
  ぽんぽん: 'tap-tap',
  おいで: 1,
  何でもない: 1,
  なんでもない: 1,
  想い: 'feelings',
  奥: '=depths; inner part',
  思い: 'feelings',
  どうして: 1,
  急に: 1,
  独り: 3,
  炭酸: 1,
  ワンチャン: 1,
  映える: 1,
  不思議: 'strange',
  何だか: 'somehow',
  それなり: 'in its own way',
  抑える: 'to control',
  必ず: 'certainly',
  せい: '=fault; because of',
  着信: '=incoming call',
  それでも: '=even so; but still',
  これで: '=with this; now',
  こんなに: '=so much; like this',
  // a call, never "come" (来る)
  さあ: '=come on; now',
  さぁ: '=come on; now',
  育つ: 'to grow',
  結局: 'in the end',
  にじむ: 'to blur',
  其の儘: '=as is; without change',
  何処までも: '=endlessly; to the ends of the earth',
  願い: 'wish',
  願う: 'to wish',
  忙しい: 'busy',
  居場所: 'place where one belongs',
  頑張る: "to do one's best",
  向き合う: 'to face each other',
  四つ葉: '=four-leaf; four-leaf clover',
  てるてる坊主: '=fair-weather paper doll',
};

const pretence: (place: Place) => Pick = ({ piece }) => (piece.kind === 'word' && (piece.match.steps.length > 0 || piece.match.word.reading === 'ぶり') ? 0 : 2);
const tooMuch: (place: Place) => Pick = ({ ahead }) => (/^(?:無理|ムリ|むり)[はをも]?[しせすさ]/.test(ahead) ? 4 : /^(?:無理|ムリ|むり)に/.test(ahead) ? 2 : /^(?:無理|ムリ|むり)(?:な|[はもが](?:な|あ))/.test(ahead) ? 0 : 1);
const past: (place: Place) => Pick = ({ noun }) => (has('海 山 川 峠 国境 壁 丘 橋', noun) ? 0 : 'to go beyond');
/** 私らしい is always "like me"; 少年らしい at the end may be "it seems he is a boy". */
const SELF = /^(?:自分|私|わたし|あたし|僕|ぼく|俺|おれ|君|きみ|キミ|あなた|アナタ)(?:たち|達|ら)?$|^(?:たち|達|ら)$/;
const HEART = /心|ハート|胸|想い|思い|感情|気持ち|不安/;
const FEELING = '気持ち 想い 思い 感情 本音 本気 愛 苦しみ 悲しみ 痛み 言葉 全て すべて';
const BY_PLACE: Readonly<Record<string, (place: Place) => Pick>> = {
  // そう思う "in that way"; そう、二人なら agrees: "that's right"
  そう: ({ ahead, beyond }) => (/^そう(?:思|想|言|いう|いえ|いっ|信|願|見え|感|呼|し|す|な|やっ|簡|も|と|かも)/.test(ahead) || /^そう(?:思|想)/.test(beyond) ? undefined : "=that's right; yes"),
  // 胸を張る is the chest; 胸の奥, 胸のリズム the heart
  胸: ({ ahead }) => (/^胸(?:を張|に(?:飛び込|顔|抱)|を?叩|元)/.test(ahead) ? 0 : 2),
  躍る: ({ noun }) => (has('胸 心 ハート', noun) ? 2 : 0),
  付く: ({ noun }) => (has('整理 決心 話 けり 決着', noun) ? '=to be settled' : 0),
  溺れる: ({ noun }) => (has('水 海 川 プール 池', noun) ? 0 : 1),
  波打つ: ({ noun, ahead }) => (has('海 岸 砂浜', noun) || /岸|浜/.test(ahead) ? 0 : 'to heave'),
  いいね: ({ next }) => (/^[のをがは]$/.test(next?.text ?? '') ? 1 : 0),
  流れる: ({ noun }) => (has('時間 時 とき 日々 月日 季節', noun) ? '=to go by; to pass' : 'to flow'),
  元気: ({ ahead }) => (/^元気で(?:い|ね|は|や)/.test(ahead) ? 'well' : 0),
  // 君のひとつひとつが
  一つ一つ: ({ next }) => (/^[がをはの]$/.test(next?.text ?? '') ? '=every little thing; one by one' : 0),
  突然: ({ next }) => (/^(?:の|な|だ|だった)$/.test(next?.text ?? '') || steps(next).startsWith('な') ? 0 : '=suddenly; all of a sudden'),
  ドキドキ: ({ next }) => (/^[はがをも]$/.test(next?.text ?? '') ? '=pounding heart; racing heart' : undefined),
  回り: ({ last }) => (last?.text === '周り' ? '=going round' : 0),
  // 霧も晴れ
  晴れ: ({ noun, link }) => (/^[がも]$/.test(link) && has('霧 空 雨 雲 心', noun) ? '=clearing up' : 0),
  // トキメキ: the noun, not "beat fast"
  ときめく: ({ piece }) => (steps(piece) === 'ます-stem' ? '=flutter of the heart; heartbeat' : undefined),
  後: ({ piece, before, ahead }) => {
    if (piece.kind !== 'word' || piece.match.word.reading !== 'あと') return undefined;
    if (before?.text === 'の' && /^(?:あと|後)は晴れ/.test(ahead)) return 'after';
    return /^(?:あと|後)は(?:(?:私|僕|俺|君|あなた)に)?任せ/.test(ahead) ? 'the rest' : undefined;
  },
  振り: pretence,
  // フリ is a headword of its own spelling
  ふり: pretence,
  無理: tooMuch,
  むり: tooMuch,
  越える: past,
  超える: past,
  伸ばす: ({ noun }) => (has('髪 爪 ひげ', noun) ? 0 : 2),
  伝わる: ({ noun }) => (has('噂 うわさ', noun) ? 0 : 3),
  取り合う: ({ noun }) => (has('手', noun) ? 0 : 1),
  握る: ({ noun }) => (has('鍵 カギ 答え', noun) ? 1 : 0),
  舞う: ({ noun }) => (has('空 花びら 雪 風 蝶 桜', noun) ? 1 : 0),
  吐き出す: ({ noun }) => (has(FEELING, noun) ? 3 : 1),
  ぶつける: ({ noun }) => (has(FEELING, noun) ? 2 : 0),
  ぶつかる: ({ noun }) => (has('壁 困難', noun) ? 1 : 2),
  埋まる: ({ noun }) => (has('雪 砂 土', noun) ? 0 : 3),
  埋める: ({ noun }) => (has('雪 砂 土 顔', noun) ? 0 : 2),
  装う: ({ piece }) => (piece.kind === 'word' && piece.match.word.reading === 'よそおう' ? 1 : undefined),
  差す: ({ noun }) => (has('傘 かさ', noun) ? 5 : has('嫌気 魔', noun) ? 4 : 0),
  打つ: ({ noun }) => (has('胸 心', noun) ? 3 : undefined),
  重ねる: ({ noun }) => (has('日々 時 時間 年 年月 日', noun) ? 1 : 0),
  抜け出す: ({ ahead }) => (/ループ/.test(ahead) ? 3 : 0),
  浮かぶ: ({ noun }) => (has('君 顔 笑顔 姿 思い出 涙 言葉', noun) ? 'to appear' : undefined),
  // なろうとも
  とも: ({ before }) => (/Let's/.test(steps(before)) ? 1 : undefined),
  // 違って見える, 眩しく見える; not 近すぎて見えない
  見える: ({ before, link }) => (link === 'に' || /(?:Adverb|に: adverb)/.test(steps(before)) || steps(before) === 'て-form' ? 1 : 0),
  // 手遅れになる前に, その前に; 一歩前へ, 前を見て; 鏡の前
  前: ({ before, last, ahead }) =>
    /^[そこあ]の$/.test(before?.text ?? '') || (before?.kind === 'word' && before.match.word.conjugation !== null) ? 1 : /^(?:前|まえ)(?:へ|を)/.test(ahead) || last?.text.endsWith('歩') ? 3 : 0,
  許す: ({ piece, noun }) => (noun === '気' ? 4 : /Potential/.test(steps(piece)) ? 1 : 0),
  所: ({ before }) => (before?.kind === 'word' && /^(?:らしい|似る|好き|いい|良い)$/.test(before.match.word.word) ? 4 : 0),
  日: ({ piece }) => (piece.text === '陽' ? 1 : 0),
  // 重なり合うたび
  日々: ({ ahead }) => (/^日々の/.test(ahead) ? 0 : 1),
  // 挫けた分わかる, 涙の分だけ
  分: ({ piece }) => (piece.kind === 'word' && piece.match.word.reading === 'ぶん' ? 'just as much as' : undefined),
  // ひとりじゃない: "not alone", not "not one person"; ひとり泣いてる
  一人: ({ ahead, next, link, before }) => (link === 'の' || before?.text === '誰' ? undefined : /^.{1,3}?(?:じゃ|では|で|に(?!は)|きり|ぼっち|が(?:味気|寂し|さみし|さびし|淋し|怖|こわ|嫌|いや))/.test(ahead) || (link === '' && next?.kind === 'word' && /^v/.test(next.match.word.conjugation ?? '') && !/^(?:いる|居る)$/.test(next.match.word.word)) ? 'alone' : undefined),
  // 友達じゃいられない
  居る: ({ piece }) => (steps(piece).includes('Potential') ? 'to stay' : undefined),
  // 誰よりも光る
  誰: ({ ahead }) => (ahead.startsWith('誰より') ? '=anyone' : undefined),
  何: ({ ahead }) => (ahead.startsWith('何より') ? '=anything' : undefined),
  度: ({ piece, before }) => (piece.kind === 'word' && piece.match.word.reading === 'たび' && before?.kind === 'word' && before.match.word.conjugation !== null ? '=each time; every time' : undefined),
  以上: ({ before }) => (/^[こそあ]れ$/.test(before?.text ?? '') ? 1 : 0),
  焼き付ける: ({ noun }) => (has('記憶 胸 心 目 瞳 脳裏', noun) ? 1 : 0),
  解ける: ({ noun }) => (has('謎 問題 答え クイズ', noun) ? 0 : has('魔法 呪い 夢', noun) ? 2 : 1),
  刻む: ({ noun }) => (has('時 リズム 鼓動', noun) ? 2 : 3),
  クール: ({ ahead }) => (/ふり|フリ/.test(ahead) ? 1 : 2),
  先: ({ ahead }) => (ahead.startsWith('先に立た') ? 2 : 3),
  先に: ({ link, before }) => (link === 'の' || steps(before) !== '' ? 'ahead (of)' : 0),
  張る: ({ noun }) => (noun === '胸' ? 4 : noun === '氷' ? 2 : 1),
  // 涙を流す, 流した涙
  流す: ({ noun, ahead }) => (has('涙 ナミダ なみだ 血', noun) || /^流(?:した|す|してる|していた)(?:涙|ナミダ)/.test(ahead) ? 'to shed (blood, tears)' : has('音楽 曲 歌', noun) ? 3 : 0),
  ちらちら: ({ ahead, noun }) => (/雪|花|舞/.test(ahead + noun) ? 0 : 3),
  じりじり: ({ beyond }) => (/焦|焼|太陽/.test(beyond) ? 2 : 0),
  上げる: ({ piece, noun }) => (KANA.test(piece.text) && !has('手 声 顔 腕 音 温度 速度 テンション スピード ボリューム', noun) ? 4 : undefined),
  出る: ({ noun }) => (has('涙 ナミダ 元気 やる気 熱 声 勇気 月 星 太陽 虹 答え 言葉 芽', noun) ? 4 : undefined),
  出す: ({ noun }) => (has('勇気 元気 力 答え', noun) ? 1 : noun === '声' ? 5 : undefined),
  向かう: ({ link }) => (link === 'へ' || link === 'へと' || link === 'と' ? 1 : undefined),
  一杯: ({ noun, link }) => (has('胸 頭 心 お腹 おなか 腹 両手 手 元気', noun) && link !== 'に' ? 2 : 4),
  もう: ({ ahead, no }) => (/^もう(?:一|1|１|少し|すこし|ちょっと|ひと|いち|いっ(?!ぱい(?:です|でし|だ|で|に)))/.test(ahead) ? '=more; another' : /^もうすぐ/.test(ahead) ? 1 : no ? '(not) any more' : 0),
  // なかなか直せない: "can't easily"; the dictionary's "by no means" has the "not" in it already
  中々: ({ no }) => (no ? '=(not) easily' : 0),
  様に: ({ before, ahead }) => (/(?:Negative|Potential|ず|ん: not)/.test(steps(before)) || (before?.kind === 'word' && /^(?:出来る|見える|聞こえる)$/.test(before.match.word.word)) ? 1 : /祈|願/.test(ahead) ? 3 : 0),
  針: ({ noun }) => (has('時計', noun) ? 3 : undefined),
  // 橋ができる, ここに出来た店
  出来る: ({ noun, link }) => (has('橋 穴 店 道', noun) ? 3 : has('虹 列 影 傷 友達 恋人 仲間', noun) ? 2 : link === 'に' && has('ここ そこ 街 町 駅 コーナー 隣 近く 心 胸', noun) ? 3 : undefined),
  限り: ({ before }) => (before?.kind === 'word' && before.match.word.conjugation !== null ? 3 : 0),
  外れ: ({ noun, link }) => (noun !== '' && link === '' ? 1 : 0),
  外れる: ({ noun }) => (has('予想 予報 予感 期待', noun) ? 1 : undefined),
  好き: ({ piece, ahead }) => (piece.text === '好きに' && /^好きに(?:し|さ|す|や)/.test(ahead) ? 3 : undefined),
  いい加減: ({ last }) => (last?.text === 'もう' ? 2 : 0),
  負う: ({ noun }) => (has('傷 怪我 痛み', noun) ? 2 : has('責任 罪', noun) ? 1 : 0),
  何とか: ({ noun, before }) => (noun === '' && before?.text !== '、' ? 1 : 0),
  しかない: ({ last }) => (last?.kind === 'word' && !/^v/.test(last.match.word.conjugation ?? '') ? 1 : 0),
  吐く: ({ noun }) => (has('嘘 うそ ウソ', noun) ? 1 : 0),
  ね: ({ before }) => (!before || before.kind === 'punctuation' ? 1 : 0),
  言う: ({ ahead }) => (/^(?:いう|言う)(?:の|名)/.test(ahead) ? undefined : 0),
  乗る: ({ noun }) => (has('波 リズム 風 流れ ビート', noun) ? 'to go with' : undefined),
  ゴール: ({ beyond }) => (/^ゴール(?:を)?(?:決め|奪)|^ゴールキーパー|シュート/.test(beyond) ? 0 : 3),
  // 何が起きても
  起きる: ({ noun }) => (has('何 何か なにか 何も なにも こと 事 奇跡 事件 事故 出来事 変化 地震 問題 トラブル', noun) ? 2 : undefined),
  // 笑えるよう; not 夢のような
  様: ({ piece, before, ahead }) => (piece.text === 'よう' && /(?:Negative|Potential)/.test(steps(before)) && !/^よう(?:な|に|で|だ|さ|じゃ)/.test(ahead) ? '=so that; in order that' : undefined),
  // 自分らしい, not 帰るらしい
  らしい: ({ before, ahead }) =>
    SELF.test(before?.text ?? '') || (before?.kind === 'word' && before.match.word.conjugation === null && !/^らしい(?:ね|よ|わ|の)*$/.test(ahead)) ? 'typical of' : undefined,
  他: ({ ahead }) => (/^(?:他|ほか)の/.test(ahead) ? 1 : undefined),
  // 変わらないでほしい
  欲しい: ({ before }) => (steps(before).endsWith('て-form') || /(?:て|で)$/.test(before?.text ?? '') ? 1 : 0),
  // 完璧じゃなきゃ, それがなきゃ
  なきゃ: ({ before, ahead }) => (/(?:じゃ|で|く)$/.test(before?.text ?? '') ? (/^なきゃ(?:ね|な|よ)?$/.test(ahead) ? 2 : 1) : 0),
  抱え込む: ({ noun }) => (has('膝 ひざ 頭 荷物 枕', noun) ? 0 : 1),
  熱い: ({ noun, beyond }) => (has('胸 心 ハート 想い 思い 気持ち 視線', noun) || /^熱い?(?:胸|心|ハート|想い|思い|気持ち|視線|まなざし|眼差し|キス)/.test(beyond) ? 1 : 0),
  深い: ({ piece }) => (steps(piece).includes('Adverb') ? '=deep; deeply' : undefined),
  // 楽になる "at ease", 楽だ "easy"
  楽: ({ noun, ahead }) => (noun === '気' || /^(?:楽|ラク|らく)(?:に|な(?:姿勢|生活|服|気))/.test(ahead) ? 0 : 1),
  実際: ({ ahead, last }) => (ahead.startsWith('実際の') || last?.text === 'と' ? 0 : 2),
  良く: ({ next }) => (/^似(?!合)/.test(next?.text ?? '') ? '=closely; very much' : undefined),
  直す: ({ noun, beyond }) => (has('癖 クセ くせ 間違い', noun) || /癖|クセ|間違い/.test(beyond) ? 'to correct' : undefined),
  羽: ({ piece, ahead }) => (piece.kind === 'word' && piece.match.word.reading === 'はね' && /^羽を?(?:つけ|付け|広げ|伸ば|生)/.test(ahead) ? 1 : undefined),
  羽根: ({ ahead }) => (/^羽根を?(?:つけ|付け|広げ|伸ば|生)/.test(ahead) ? 1 : undefined),
  羽ばたく: ({ noun }) => (has('鳥 小鳥 蝶 羽 翼', noun) ? 0 : 1),
  荒れる: ({ noun, ahead }) => (has('心 生活 暮らし', noun) || /^荒れ(?:る|た)(?:日々|心|生活)/.test(ahead) ? 4 : undefined),
  渦巻く: ({ noun, ahead }) => (HEART.test(noun + ahead) ? 1 : 0),
  傾く: ({ noun }) => (has('心 気持ち 方 ほう', noun) ? 3 : undefined),
  揺らぐ: ({ noun, last }) => (has('炎 火 花 木 水面 波 景色', noun) || /^(?:ゆらゆら|と)$/.test(last?.text ?? '') ? 0 : 1),
  弾む: ({ noun, ahead }) => (has('会話 声', noun) || /心|胸|期待/.test(noun + ahead) ? 'to get lively' : undefined),
  // 一人アガったり: so written, it is the feeling that rises
  あがる: ({ piece }) => (piece.text.startsWith('アガ') ? '=to get excited' : undefined),
  背伸び: ({ ahead }) => (/^背伸び(?:を)?し/.test(ahead) ? undefined : 1),
  アウト: ({ noun, ahead }) => (has('ボール', noun) ? 0 : /^アウト[にを]/.test(ahead) ? 1 : 5),
  空回り: ({ noun }) => (has('エンジン タイヤ 車輪', noun) ? 0 : 1),
  あざ: ({ noun, last, ahead }) => (/^あざ笑/.test(ahead) ? '=mockingly' : last?.text === '生まれつきの' || noun === '生まれつき' ? 0 : 1),
  // 悩んでる暇ない
  暇: ({ before }) => (before?.kind === 'word' && before.match.word.conjugation !== null ? 1 : undefined),
  家: ({ ahead }) => (ahead.startsWith('うちの') ? '=our; my (family)' : undefined),
  でしょう: ({ piece }) => (piece.text === 'でしょ' ? 1 : undefined),
  表: ({ piece, ahead }) => (piece.kind === 'word' && piece.match.word.reading === 'おもて' && /^表[とも]裏/.test(ahead) ? '=front; the visible side' : undefined),
  裏: ({ last, noun }) => (noun === '表' || last?.text === '表' ? '=back; the hidden side' : undefined),
  // 伏しがちな目
  伏す: ({ ahead }) => (ahead.startsWith('伏しがち') ? '=to look down (of eyes)' : undefined),
  // 釘付け: the breakdown has it as two words
  釘: ({ ahead }) => (/^釘[付づ]け/.test(ahead) ? '=nailed down; glued (to)' : undefined),
  // ハート型
  型: ({ before }) => (/^(?:ハート|星|花|月|三日月|君|きみ|キミ|雫|翼|ドーナツ)$/.test(before?.text ?? '') ? '=-shaped' : undefined),
};
/** The noun a な-word is, where the line has the describing word: 憂鬱な is "gloomy", not "gloom". */
const DESCRIBING: Readonly<Record<string, string>> = { 憂鬱: 'gloomy; melancholy', 優美: 'graceful; elegant', 自由: 'free', 弱虫: 'cowardly', 孤独: 'lonely', 幸せ: 'happy' };
/** 強さ, 寂しさ: the noun of an adjective, which the dictionary has only as the adjective. */
const NESS: Readonly<Record<string, string>> = {
  寂しい: 'loneliness', 優しい: 'kindness; tenderness', 切ない: 'heartache', 危うい: 'danger', 強い: 'strength', 美しい: 'beauty', 怖い: 'fear', 弱い: 'weakness', 愛しい: 'love; dearness',
  嬉しい: 'joy', 楽しい: 'fun; joy', 悲しい: 'sadness', 苦しい: 'pain; suffering', 悔しい: 'frustration', 恋しい: 'longing', 温かい: 'warmth', 暖かい: 'warmth', 冷たい: 'coldness', 深い: 'depth', 高い: 'height', 速い: 'speed', 甘い: 'sweetness', 眩しい: 'brightness; glare', 儚い: 'fleetingness', 大きい: 'size', 長い: 'length', 重い: 'weight', 辛い: 'hardship; pain', 痛い: 'pain', 素直: 'honesty', 大切: 'importance', 静か: 'quietness',
};
/** The verbs that help another verb (輝きだす, 伝えきれず, 溶け切った): meanings past the six that the database keeps. */
const HELPING: Readonly<Record<string, string>> = { 出す: 'to start ...; to begin to ...', 切る: 'to finish ...; ... completely', 切れる: 'to be able to ... completely' };

const PARTICLE = /^(?:を|が|は|も|に|へ|の|と|へと)$/;
const isAdverb = (piece: Piece | undefined): boolean => piece?.kind === 'word' && /^adv/.test(piece.match.word.senses[0]?.pos[0] ?? '');
const isGap = (piece: Piece | undefined): boolean => !piece || (piece.kind === 'punctuation' && piece.text.trim() !== '');

function placeOf(pieces: readonly Piece[], i: number): Place {
  let at = i - 1;
  let link = '';
  const skipSpace = () => {
    while (pieces[at]?.kind === 'punctuation' && pieces[at].text.trim() === '') at--;
  };
  skipSpace();
  const last = pieces[at];
  // 言葉がまた出ない: the noun stands before the adverb
  while (isAdverb(pieces[at])) {
    const adverb = at--;
    skipSpace();
    if (pieces[at]?.kind === 'grammar') continue;
    at = adverb;
    break;
  }
  while (pieces[at]?.kind === 'grammar' && PARTICLE.test(pieces[at].text)) {
    link = pieces[at].text + link;
    at--;
    skipSpace();
  }
  const noun = pieces[at]?.kind === 'word' && !isGap(pieces[at]) ? pieces[at].text : '';
  let end = i;
  while (end < pieces.length && pieces[end].kind !== 'punctuation') end++;
  const phrase = pieces.slice(i, end);
  let stop = end;
  while (stop < pieces.length && !isGap(pieces[stop])) stop++;
  const textOf = (part: readonly Piece[]): string => part.map((p) => p.text.trim()).join('');
  return { noun, link, before: pieces[i - 1], last, ahead: phrase.map((p) => p.text).join(''), beyond: textOf(pieces.slice(i, stop)), next: pieces[i + 1], no: phrase.some(isNo), piece: pieces[i] };
}

/** The meaning of the word at `i` as sung; `settled` when the line says so, and the translation need not be asked. */
export function sungMeaning(pieces: readonly Piece[], i: number): { text: string; settled: boolean } | null {
  const piece = pieces[i];
  if (piece.kind !== 'word') return null;
  const { word } = piece.match;
  if (piece.settled && !helpsVerb(piece, pieces[i - 1])) return { text: shortGloss(word.senses[0]?.glosses ?? [word.meaning]), settled: true };
  if (helpsVerb(piece, pieces[i - 1])) {
    const known = HELPING[word.word];
    if (known) return { text: known, settled: true };
    const sense = word.senses.find((s) => s.pos.includes('aux-v') || (word.word === '過ぎる' && s.pos.includes('suf')));
    if (sense) return { text: shortGloss(sense.glosses), settled: true };
  }
  if (steps(piece).startsWith('さ:') && NESS[word.word]) return { text: NESS[word.word], settled: true };
  // チラチラ is in the tables as ちらちら
  const key = Object.hasOwn(BY_PLACE, word.word) || Object.hasOwn(FIXED, word.word) ? word.word : katakanaToHiragana(word.word);
  const by = Object.hasOwn(BY_PLACE, key) ? BY_PLACE[key] : undefined;
  const pick = by ? by(placeOf(pieces, i)) : Object.hasOwn(FIXED, key) ? FIXED[key] : undefined;
  if (typeof pick === 'string' && pick.startsWith('=')) return { text: pick.slice(1), settled: true };
  if (DESCRIBING[word.word] && /^(?:な: before a noun|で: … and)$/.test(steps(piece))) return { text: DESCRIBING[word.word], settled: true };
  if (steps(piece) === BEFORE_NOUN && pick === undefined) {
    // 自然な: "natural", not "nature"
    const describes = asGiven(word.senses).findIndex((s) => s.pos.includes('adj-na'));
    if (describes > 0) return { text: meaningAt(word, describes), settled: true };
  }
  const text = meaningAt(word, pick);
  return text ? { text, settled: pick !== undefined } : null;
}

export function meaningAt(word: Word, pick: Pick): string {
  if (typeof pick === 'string') {
    const sense = word.senses.find((s) => s.glosses.some((g) => g.startsWith(pick)));
    if (sense) {
      const first = sense.glosses.find((g) => g.startsWith(pick)) ?? pick;
      return shortGloss([first, ...sense.glosses.filter((g) => g !== first)]);
    }
  }
  const glosses = ((typeof pick === 'number' ? asGiven(word.senses)[pick] : undefined) ?? word.senses[0])?.glosses ?? [];
  return glosses.length > 0 ? shortGloss(glosses) : shortGloss([word.meaning]);
}
