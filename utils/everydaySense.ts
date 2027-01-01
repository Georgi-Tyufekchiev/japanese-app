import type { Sense, Word } from '@/types/kanji';

import { meansAlike } from './glossLikeness';
import plainWords from './plainWords.json';

/**
 * Which meaning of a word a beginner should see first, and which words no meaning may be asked of without evidence
 * (docs/japanese-quality.md 3). The dictionary orders meanings by age or breadth, not by everyday use: 肉 "flesh",
 * 曲がる "to bend", 凄い "terrible". Every N5 and N4 word
 * of the lists was read for this, and the N3 ones where the example sentences' translations say another meaning more often.
 * The meanings are the dictionary's own; nothing here is written by hand but the order.
 */

/** `word|reading`: the number of the everyday meaning, or that with the gloss to lead it. */
const EVERYDAY: Readonly<Record<string, number | readonly [number, string]>> = {
  '浴びる|あびる': [0, 'to take (e.g. shower)'],
  '肉|にく': 1,
  '気になる|きになる': [0, 'to bother one'],
  '曲がる|まがる': 1,
  '早い|はやい': 1,
  '大変|たいへん': 3,
  '後|あと': 1,
  '空く|あく': 3,
  '休み|やすみ': 1,
  '休む|やすむ': 1,
  'どうして|どうして': 1,
  '渡す|わたす': 2,
  '起こす|おこす': 1,
  '急行|きゅうこう': 1,
  '下げる|さげる': 1,
  '差し上げる|さしあげる': 1,
  '暫く|しばらく': 1,
  '凄い|すごい': 1,
  'どんどん|どんどん': 1,
  '点|てん': 1,
  '周り|まわり': 1,
  '向かう|むかう': 1,
  '戻る|もどる': 1,
  'チェック|チェック': 1,
  'おかげ|おかげ': 1,
  '為|ため': 1,
  '差す|さす': 5,
  '言葉|ことば': 1,
  '他|ほか': 1,
  '一番|いちばん': 1,
  '運転|うんてん': 1,
  'ただ|ただ': 3,
  '間|あいだ': 2,
  '余り|あまり': 1,
  '最後|さいご': 1,
  '合う|あう': 1,
  '敵|てき': [1, 'enemy'],
  '考え|かんがえ': 1,
  '酷い|ひどい': 2,
  '解く|とく': 2,
  '普段|ふだん': 1,
  '別|べつ': 1,
  '割る|わる': 2,
  '楽しみ|たのしみ': 1,
  '焼く|やく': 1,
  '横|よこ': 3,
  '監督|かんとく': 1,
  '向こう|むこう': 1,
  '聴く|きく': 1,
  '無理|むり': 1,
  '元気|げんき': 1,
  'まあ|まあ': 2,
  '急に|きゅうに': 1,
  'おかしい|おかしい': 1,
  '禁煙|きんえん': 1,
  '博士|はかせ': 1,
  'ソフト|ソフト': 1,
  'ちゃんと|ちゃんと': [1, 'properly'],
  '寄る|よる': 2,
  '大会|たいかい': 1,
  '式|しき': 1,
  '楽|らく': 1,
  '信号|しんごう': 1,
  '手伝い|てつだい': 1,
  '譲る|ゆずる': 1,
  '中止|ちゅうし': 1,
  '無事|ぶじ': 1,
  'テキスト|テキスト': 1,
  '除く|のぞく': 1,
  '電子|でんし': 1,
  '宜しく|よろしく': 1,
  '物理|ぶつり': 1,
  '何とか|なんとか': 1,
  '幸い|さいわい': 2,
  '会計|かいけい': 1,
  '通う|かよう': 1,
  '盛ん|さかん': 1,
  'ご馳走|ごちそう': 0,
  'いけない|いけない': 1,
  '機関|きかん': 1,
  'ぴったり|ぴったり': 3,
  '頂戴|ちょうだい': 2,
  '部|ぶ': 1,
  'ご覧|ごらん': 1,
  '通訳|つうやく': 1,
  '最早|もはや': 1,
  '天|てん': 1,
  '数字|すうじ': 1,
  '防ぐ|ふせぐ': 1,
  '文章|ぶんしょう': 1,
  'しまう|しまう': 2,
  'フロント|フロント': 1,
  'バイキング|バイキング': 1,
  '曲|きょく': [0, 'song'],
  '商品|しょうひん': [0, 'goods'],
  '現在|げんざい': [0, 'now'],
  '勝手に|かってに': [0, 'without asking'],
  '大丈夫|だいじょうぶ': [0, 'all right'],
  '違う|ちがう': [0, 'to be different'],
  '楽しい|たのしい': [0, 'fun'],
  '駅|えき': [0, 'train station'],
  '問題|もんだい': [0, 'problem'],
  '今度|こんど': 1,
  '覚える|おぼえる': [0, 'to remember'],
  '暇|ひま': 4,
  '都合|つごう': [0, 'convenience'],
  '遠慮|えんりょ': 1,
  '残念|ざんねん': [0, 'unfortunate'],
  '無駄|むだ': [0, 'waste'],
  '丈夫|じょうぶ': [0, 'strong'],
  '熱心|ねっしん': [0, 'enthusiastic'],
  'ずっと|ずっと': [0, 'the whole time'],
  'すっかり|すっかり': [0, 'completely'],
  '起こる|おこる': [0, 'to happen'],
  '恥ずかしい|はずかしい': [0, 'embarrassed'],
  '迎える|むかえる': [0, 'to welcome'],
  '形|かたち': [0, 'shape'],
  '厳しい|きびしい': [0, 'strict'],
  '偶然|ぐうぜん': 1,
  '許す|ゆるす': 1,
  'ご飯|ごはん': 1,
  '力|ちから': [0, 'strength'],
  '都市|とし': [0, 'city'],
  '田舎|いなか': [0, 'countryside'],
  '交差点|こうさてん': [0, 'intersection'],
  '就職|しゅうしょく': [0, 'getting a job'],
  '洗濯|せんたく': [0, 'laundry'],
  '訪問|ほうもん': [0, 'visit'],
  '喧嘩|けんか': [0, 'fight'],
  '製品|せいひん': [0, 'product'],
  '品物|しなもの': [0, 'item'],
  '職業|しょくぎょう': [0, 'job'],
  '貯金|ちょきん': [0, 'savings'],
  '漫画|まんが': [0, 'comic'],
  '全員|ぜんいん': [0, 'everyone'],
  '皆さん|みなさん': [0, 'everyone'],
  '二人|ふたり': [0, 'two people'],
  '犯人|はんにん': [0, 'criminal'],
  '上司|じょうし': [0, '(one\'s) boss'],
  '店員|てんいん': [0, 'clerk'],
  '味方|みかた': [0, 'ally'],
  '美味しい|おいしい': [0, 'delicious'],
  '詰らない|つまらない': [0, 'boring'],
  '貧乏|びんぼう': [0, 'poor'],
  '退屈|たいくつ': [0, 'boring'],
  '仕方がない|しかたがない': 1,
  'さようなら|さようなら': [0, 'goodbye'],
  'さあ|さあ': [0, 'come now'],
  '良く|よく': [0, 'well'],
  'かなり|かなり': [0, 'quite'],
  'くらい|くらい': [0, 'about'],
  'いきなり|いきなり': [0, 'suddenly'],
  '突然|とつぜん': [0, 'sudden'],
  '改めて|あらためて': [0, 'again'],
  '以外|いがい': [0, 'except (for)'],
  '用事|ようじ': [0, 'things to do'],
  '調子|ちょうし': 2,
  '格好|かっこう': 1,
  '勘定|かんじょう': 1,
  '裏|うら': [1, 'back'],
  '奥|おく': [0, 'back (of a drawer, one\'s throat, etc.)'],
  '主人|しゅじん': 1,
  '牛|うし': [0, 'cow'],
  '時|じ': [0, 'o\'clock'],
  '得意|とくい': 1,
  '一方|いっぽう': [1, 'on the other hand'],
  'お帰り|おかえり': 1,
  '納得|なっとく': 1,
  '激しい|はげしい': [1, 'intense'],
  '豊か|ゆたか': 1,
  '伝える|つたえる': [0, 'to tell'],
  '探す|さがす': [0, 'to look for'],
  '直す|なおす': [0, 'to fix'],
  '直る|なおる': [0, 'to be fixed'],
  '止む|やむ': [0, 'to stop'],
  '喜ぶ|よろこぶ': [0, 'to be glad'],
  '従う|したがう': [0, 'to follow'],
  '戦う|たたかう': [2, 'to fight'],
  '過ぎる|すぎる': 1,
  'そっくり|そっくり': 1,
  'とりあえず|とりあえず': 1,
  'しっかり|しっかり': 2,
  '立派|りっぱ': [0, 'fine'],
  '非常|ひじょう': 1,
  '機嫌|きげん': [0, 'mood'],
  '成るべく|なるべく': [0, 'if possible'],
  '何も|なにも': [0, 'nothing'],
};

/**
 * Words with two or more meanings a beginner meets, where only the words around say which. Shown with their first meaning;
 * asked only when a rule (`utils/wordContext.ts`) or the line's translation settles it.
 */
const OPEN = new Set(
  `結構 早い 大変 後 差す 空く 開く 上げる 上がる 余り 受ける 出す 出る 取る 掛ける 掛かる 引く 付く 付ける 持つ 聞く 聴く 降りる 下りる 先 前 方 電気 消す 休み 遅い 薄い 高い 低い
  どうも 締める 合う 以上 内 打つ 移る おいでになる おかしい 起こす 起きる 表 折る 気 研究室 今度 盛ん 下げる しっかり 過ぎる 滑る 立てる 楽しみ 為 適当 点 無くなる 熱 別 参る 焼く 寄る
  曲がる 良く やる 当たる 切れる 切る 通す 回す 当てる 引き出す 引っ張る 込む 抜く 抜ける 指す 刺す 所 様 コート 一杯 ちょっと もう 分 度 上 中 間 年 点く 着く 入る 入れる 教える 覚える
  元気 楽 無理 注意 割る 許す 守る しまう ただ まあ`.split(/\s+/),
);
/** Their first meaning is the plain one, though a translation words it otherwise ("the man" for 人, "phone" for 電話). */
const PLAIN = new Set(`人 する 分かる 有る ある いる 物 事 この その あの これ それ あれ ここ そこ 彼 彼女 私 電話 アパート とても 家 ご飯 話 言葉 他 どちら こちら 殆ど 普通 習慣 汽車 乗る 時 目 手 足 駅 子供 大きい 小さい
  あなた 貴方 きっと 輝く 初めて 笑う 最後 触れる 道 届く 姿 絶対 来る 行く 包む 繋ぐ 関係 響く 寂しい 考える 約束 動く 覚悟 本気 頭 並べる すぐ 溶かす 祈る 送る 味方 悩む 押す 外す 傷つく 飾る 崩れる 沈む
  迷い 儚い 回る 切ない 本当 浮かぶ 身 弱気 お願い 重なる
  本 成る 置く 犬 悪い 降る 寝る 面白い 体 一つ 口 暇 返す 初め 始め 教室 いいえ コップ 詰らない 煩い 昼 撮る お兄さん お祖父さん
  ポスト 危ない 不味い 曇る 曇り 縦 交番 温い 貼る 御飯 円い 僕 見える 危険 時代 大抵 喜ぶ はっきり 力 故障 負ける 代わり 捨てる 卒業 具合 周り 
  そろそろ 入院 留守 別れる 技術 見物 かむ 虫 遠慮 取り替える 暮れる 急行 毛 テキスト お土産 レジ 乗り物 ご覧になる 直る お嬢さん お見舞い 特急 スクリーン
  味噌 固い 任せる 問題 鍵`.split(/\s+/));
/** Counted in the example sentences: their translations nearly always say the first meaning (`scripts/plain-words.js`). */
const COUNTED: ReadonlySet<number> = new Set(plainWords);

const key = (word: Pick<Word, 'word' | 'reading'>): string => `${word.word}|${word.reading}`;
const pickOf = (word: Pick<Word, 'word' | 'reading'>): { sense: number; gloss?: string } | null => {
  const pick = Object.hasOwn(EVERYDAY, key(word)) ? EVERYDAY[key(word)] : undefined;
  if (pick === undefined) return null;
  return typeof pick === 'number' ? { sense: pick } : { sense: pick[0], gloss: pick[1] };
};

/** The meanings in the dictionary's own order. */
export function asGiven(senses: readonly Sense[]): readonly Sense[] {
  const [lead, ...rest] = senses;
  if (lead?.moved === undefined) return senses;
  const { moved, ...sense } = lead;
  return moved < 0 ? rest : [...rest.slice(0, moved), sense, ...rest.slice(moved)];
}

/** The meanings with the one numbered `at` in the dictionary first, led by the gloss that begins with `gloss`. */
export function withLead(senses: readonly Sense[], at: number, gloss?: string): Sense[] {
  const given = asGiven(senses);
  const lead = given[at];
  if (!lead) return [...senses];
  const first = gloss === undefined ? undefined : lead.glosses.find((g) => g.startsWith(gloss));
  const glosses = first === undefined ? lead.glosses : [first, ...lead.glosses.filter((g) => g !== first)];
  return [{ ...lead, glosses, ...(at > 0 ? { moved: at } : {}) }, ...given.filter((_, n) => n !== at)];
}

/** The dictionary's meanings in the order a beginner should see them. */
export function everydayFirst(word: Pick<Word, 'word' | 'reading'>, senses: Sense[]): Sense[] {
  const pick = pickOf(word);
  return pick ? withLead(senses, pick.sense, pick.gloss) : senses;
}

/** On the list read by hand. */
export const isListedPlain = (word: Pick<Word, 'word'>): boolean => PLAIN.has(word.word);

/**
 * The word's first meaning is what it means nearly always, so it may be asked with nothing around to prove it: it has one
 * meaning, its meanings come to the same, or the example sentences bear it out. Not known is not plain.
 */
export function meaningIsPlain(word: Pick<Word, 'id' | 'word' | 'senses'>): boolean {
  const [first, ...others] = word.senses;
  if (others.length === 0 || PLAIN.has(word.word)) return true;
  if (OPEN.has(word.word)) return false;
  return COUNTED.has(word.id) || others.every((s) => meansAlike(s.glosses.join('; '), first.glosses.join('; ')));
}
