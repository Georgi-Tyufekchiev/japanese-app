/**
 * What に, で, と, から and まで say in a song line (docs/songs.md 11.10). A dictionary gives them all their meanings at once
 * ("at / by / with"); here the noun before and the verb after decide which one it is, and what the phrase tells about the verb
 * ("says where"). From the real lines of the learner's songs; a pair no rule knows is left open. Pure.
 */

const words = (list: string): ReadonlySet<string> => new Set(list.split(' '));

/** Nouns that say where something is from another thing: 空の下 "under the sky", 心の奥 "deep inside the heart". */
const POSITION: Readonly<Record<string, string>> = {
  中: 'inside', なか: 'inside', 下: 'under', した: 'under', 上: 'on top of', うえ: 'on top of', 前: 'in front of', まえ: 'in front of', 目の前: 'right in front of', そば: 'beside', 側: 'beside', 傍: 'beside', となり: 'next to', 隣: 'next to',
  奥: 'deep inside', 向こう: 'beyond', 外: 'outside', 周り: 'around', まわり: 'around', 後: 'after', あと: 'after', 後ろ: 'behind', 近く: 'near', うち: 'within',
};
/** The same for a reason or a purpose: 君のために "for you". */
const CAUSE: Readonly<Record<string, string>> = { ため: 'for', 為: 'for', ために: 'for', 為に: 'for', せい: 'because of', おかげ: 'thanks to' };
/** The same without a thing before them: 隣にいる "beside (me)". */
const ALONE: Readonly<Record<string, string>> = {
  中: 'inside', 前: 'before', まえ: 'before', 目の前: 'right in front', そば: 'close by', 側: 'close by', 傍: 'close by', 隣: 'right beside', となり: 'right beside', 奥: 'deep inside', 向こう: 'on the other side', 外: 'outside', 近く: 'nearby', 遠く: 'far away',
  後: 'afterwards', あと: 'afterwards', 先: 'ahead', 周り: 'all around', 他: 'else', 間: 'in between', ほか: 'else',
};
const PERSON = words('僕 俺 私 わたし あたし 君 きみ キミ あなた 貴方 彼 彼女 誰 だれ 誰か みんな 皆 人 友達 ママ パパ 二人 ふたり 2人 自分 僕ら 私たち 僕たち 子 恋人 仲間 家族');
/** Places, with the "in", "at" or "on" English has for them. */
const PLACES: Readonly<Record<string, ReadonlySet<string>>> = {
  in: words('心 胸 空 夜空 青空 曇り空 夢 世界 街 町 部屋 海 森 瞳 記憶 未来 過去 雲間 暗闇 闇 人混み 靄 鏡 スキマ 隙間 深み 季節 夏 冬 春 秋 国 教室 雨 風 腕 物語 腕の中 シネマ 彼方 頭 気持ち 光 思い出 日々 時代 手 指先 話 シーン 旋律'),
  at: words('場所 駅 店 学校 家 とこ ところ 居場所 片隅 コーナー ゴール ランチ 待ち合わせ場所 終わり 結末 夜明け 時 瞬間 夜 真夜中 最後 最初 入口 出口'),
  on: words('ステージ 砂浜 砂 水面 道 島 スマホ 窓 ウィンドウ 屋上 日 月曜日 火曜日 水曜日 木曜日 金曜日 土曜日 日曜日 週末 唇 頬 肩 背中 坂 地図'),
};
const TIMES: Readonly<Record<string, string>> = {
  日: 'on the', 夜: 'at', 朝: 'in the', 時: 'at the', とき: 'at the', 瞬間: 'at the', 時間: 'at the', 最後: 'at the', 最初: 'at the', 夜明け: 'at', 季節: 'in the', 夏: 'in', 冬: 'in', 春: 'in', 秋: 'in', 頃: 'at the', 月曜日: 'on', 火曜日: 'on', 水曜日: 'on', 木曜日: 'on', 金曜日: 'on', 土曜日: 'on', 日曜日: 'on',
  週末: 'on', 今日: '', 今: '', 毎日: '', 明日: '', 昨日: '', 今夜: '', いつ: '', 今すぐ: '', これまで: '', 日々: 'in the', 一瞬: 'in an', 同時: 'at the', 過去: 'in the', 未来: 'in the',
};
/** A place or a time told by the word itself: ここで "here". */
const BARE: Readonly<Record<string, string>> = { ここ: 'here', そこ: 'there', あそこ: 'over there', どこ: 'where', 世界中: 'around the world' };
/** What one does something with. */
const MEANS = words('手 指 指先 足 声 大声 言葉 笑顔 光 涙 色 目 瞳 文字 情熱 感情 本音 ポーズ 力 歌 音 メロディー 愛 翼 羽根 電話 ペン 気持ち 想い 魔法 潤い ハート ココロ 心 ガールズトーク あくび reaction glass');
/** で after people and numbers says how many do it: 二人で "just the two". */
const TOGETHER: Readonly<Record<string, string>> = {
  自分: 'by oneself', 独り: 'alone', 一人: 'alone', ひとり: 'alone', 一人きり: 'all alone', ひとりきり: 'all alone', 二人: 'the two together', ふたり: 'the two together', '2人': 'the two together', 二人きり: 'just the two', ふたりきり: 'just the two', みんな: 'all together', 皆: 'all together',
};

/** Verbs whose に is the English object: 君に会う "meet you". */
const OBJECT = words('会う 逢う 出会う 出逢う めぐり逢う 巡り会う 巡り逢う 触れる ふれる 気づく 気付く 似る 勝つ 答える 応える 叶う');
const BECOMES = words('なる 成る');
const INTO = words('変える 変わる 変化する 落ちる 堕ちる 溶ける 溶け込む 入れる 入る 飛び込む 飛び乗る 吸い込む 消える');
const WITH = words('溢れる あふれる 満ちる 満たす 満たされる');
const IN = words('浸る 濡れる ぬれる 隠す 隠れる 残る 閉じ込める 包まれる 浮かぶ 眠る 映る 迷う 戸惑う 染まる 取る 咲く');
const TO = words(
  '届く 届ける 伝える つたえる あげる 送る 贈る 言う 話す 語る 見せる 渡す 行く 来る 向かう 向く 歌う 近づく 近付く 寄る 寄り添う 話しかける 誘う 導く 返す 帰る 戻る 誓う 近寄る 似合う 繋がる つながる 教える 捧げる 与える 慣れる 重ねる',
);
const ON = words('乗る 乗せる 座る');
/** と after what is said or thought. */
const SAYS = words('言う 思う 呼ぶ 聞く 信じる 感じる 叫ぶ 願う 祈る 答える');
const BE = words('いる 居る ある 有る 在る 待つ 住む 立つ 光る 輝く きらめく 煌めく 描く 書く');

export interface ParticlePlace {
  particle: string;
  /** The noun right before it. */
  noun: string;
  /** Something with の stands before the noun: 心の奥. */
  owned: boolean;
  /** The dictionary form of the verb it goes with; null: none in the clause. */
  verb: string | null;
  /** That verb is passive: に is who does it. */
  passive: boolean;
  /** Words that describe it stand before it. */
  described: boolean;
  /** この, あの and the like do. */
  pointed: boolean;
  /** だんだんと, ゆっくりと: it says how, と adds nothing. */
  adverb: boolean;
  /** も follows: 誰にも. */
  also: boolean;
  /** The next phrase's word when it is no verb: と is "and" then. */
  next: string | null;
}

export interface ParticleSays {
  /** The English before the noun; '' when English has none. */
  word: string;
  /** The noun's own English in this place (ここで "here"); then `word` is ''. */
  instead?: string;
  /** What the phrase tells about its verb. */
  tells: string | null;
  /** The translation's own word for it goes first ("on my chest"). */
  open?: true;
}

const TIME_BEFORE = /^(?:後|あと|前|まえ)$/;

/** What A の B says when B only says where it is from A (君の前 "in front of"), or why; null for any other noun, and where English needs the noun (心の奥を). */
export function ownedPlace(noun: string, particle: string | null, owner: string): string | null {
  if (Object.hasOwn(CAUSE, noun)) return /^(?:ため|為)/.test(noun) || (particle !== null && /^[にで]$/.test(particle)) ? CAUSE[noun] : null;
  if (/^(?:中|なか)$/.test(noun) && particle === 'へ') return 'into';
  if (!Object.hasOwn(POSITION, noun) || (particle !== null && !/^(?:に|で|の|は|も|から|じゃ|では)$/.test(particle))) return null;
  if (noun === 'うち' && !Object.hasOwn(TIMES, owner)) return null;
  return /^(?:前|まえ)$/.test(noun) && Object.hasOwn(TIMES, owner) ? 'before' : POSITION[noun];
}

/** "the heart": a thing after "inside", "under" and the rest; people and names go without. */
export const theThing = (english: string, noun: string): string => (PERSON.has(noun) || /^(?:the|my|your|our|his|her|their|this|that|each|every|eternity|all|two|\d)\b|^[A-Z]/.test(english) ? english : `the ${english}`);

const placeWord = (noun: string): string | null => Object.keys(PLACES).find((word) => PLACES[word].has(noun)) ?? null;
const WHEN = 'says when';
const WHERE = 'says where';
const HOW = 'says how';

/** The one meaning of the particle here, or null when no rule is sure of it. */
export function particleSays({ particle, noun, owned, described, pointed, adverb, also, verb, passive, next }: ParticlePlace): ParticleSays | null {
  const time = Object.hasOwn(TIMES, noun) ? (pointed ? '' : TIMES[noun]) : undefined;
  const after = TIME_BEFORE.test(noun);
  const whom = PERSON.has(noun);
  if (particle === 'と' && verb && !whom && SAYS.has(verb)) return { word: '', tells: 'says what' };
  if (particle === 'と' && adverb) return { word: '', tells: HOW };
  if (particle === 'へ' && owned && /^(?:中|なか)$/.test(noun)) return { word: '', tells: 'says where to' };
  if (particle === 'で' && /^[こそあ]?の?まま$/.test(noun)) return { word: '', instead: 'just as it is', tells: HOW };
  if (particle === 'に' && also && noun === '誰') return { word: '', instead: 'anyone', tells: 'says who' };
  if (particle === 'に' && verb === 'する') return { word: '', tells: 'what it becomes' };
  if (particle === 'に' && verb === '聞こえる') return { word: '', tells: 'what it sounds like' };
  if (particle === 'に' && verb === '見える') return { word: '', tells: 'what it looks like' };
  if (particle === 'に' || particle === 'で') {
    if (particle === 'に' && verb && BECOMES.has(verb)) return { word: '', tells: 'what it becomes' };
    if (Object.hasOwn(CAUSE, noun) && owned) return { word: '', tells: /^(?:ため|為)/.test(noun) ? 'says what for' : 'says why' };
    if (Object.hasOwn(POSITION, noun) && owned) return { word: '', tells: after || noun === 'うち' ? WHEN : WHERE };
    if (!described && Object.hasOwn(ALONE, noun)) return { word: '', instead: ALONE[noun], tells: after ? WHEN : WHERE };
    if (Object.hasOwn(BARE, noun)) return { word: '', instead: BARE[noun], tells: WHERE };
  }
  switch (particle) {
    case 'に': {
      if (passive && PERSON.has(noun)) return { word: 'by', tells: 'says who does it' };
      if (time !== undefined && !(verb && INTO.has(verb))) return { word: time, tells: WHEN, open: true };
      if (verb && OBJECT.has(verb)) return { word: '', tells: whom ? 'says whom' : 'says what' };
      if (verb === '染まる' && whom) return { word: 'by', tells: 'says what with' };
      if (verb && /^(?:ひとつ|一つ|1つ|１つ)$/.test(noun) && /^(?:重ねる|重なる|溶ける|繋がる|つながる)$/.test(verb)) return { word: 'into', tells: 'what it becomes' };
      if (verb && /^(?:かかる|掛かる)$/.test(verb) && noun === '魔法') return { word: 'under', tells: WHERE };
      if (verb && ON.has(verb)) return { word: 'on', tells: WHERE };
      if (verb && INTO.has(verb)) return { word: 'into', tells: 'what it turns or goes into' };
      if (verb && WITH.has(verb)) return { word: 'with', tells: 'what it is full of' };
      if (PERSON.has(noun)) return { word: 'to', tells: 'says to whom' };
      const place = placeWord(noun);
      if (verb && (IN.has(verb) || (place && BE.has(verb)))) return { word: place ?? 'in', tells: WHERE, open: true };
      if (verb && TO.has(verb)) return { word: 'to', tells: 'says where to' };
      return place ? { word: place, tells: WHERE, open: true } : null;
    }
    case 'で': {
      if (verb && WITH.has(verb)) return { word: 'with', tells: 'what it is full of' };
      if (verb && /^(?:いい|良い|よい)$/.test(verb)) return { word: '', tells: 'says what is fine' };
      if (described && noun === '自分') return { word: 'as', tells: HOW };
      if (Object.hasOwn(TOGETHER, noun)) return { word: '', instead: TOGETHER[noun], tells: HOW };
      if (time !== undefined) return { word: time, tells: noun === '一瞬' ? HOW : WHEN };
      if (/^(?:メール|電話)$/.test(noun)) return { word: 'by', tells: HOW };
      if (MEANS.has(noun)) return { word: 'with', tells: HOW };
      if (/^(?:姿|やりかた|やり方)$/.test(noun)) return { word: 'in', tells: HOW };
      const place = placeWord(noun);
      if (place) return { word: place, tells: WHERE, open: true };
      return verb && /^(?:いる|居る)$/.test(verb) ? { word: 'as', tells: HOW } : null;
    }
    case 'と':
      if (next && !PERSON.has(noun) && !/^(?:同じ|一緒|別|裏腹)/.test(next)) return { word: 'and', tells: null };
      if (verb === '違う') return { word: 'from', tells: null };
      if (next?.startsWith('同じ')) return { word: 'as', tells: null };
      return PERSON.has(noun) ? { word: 'with', tells: 'says with whom' } : null;
    case 'から':
      if (Object.hasOwn(BARE, noun)) return { word: 'from', instead: BARE[noun], tells: 'says where from' };
      return { word: 'from', tells: time !== undefined ? 'says since when' : 'says where from' };
    case 'まで':
      if (Object.hasOwn(BARE, noun)) return { word: 'up to', instead: BARE[noun], tells: 'says how far' };
      return time !== undefined || noun === '朝' ? { word: 'until', tells: 'says until when' } : placeWord(noun) ? { word: 'all the way to', tells: 'says how far' } : null;
    case 'へ':
      if (Object.hasOwn(BARE, noun)) return { word: 'to', instead: BARE[noun], tells: 'says where to' };
      return { word: 'to', tells: PERSON.has(noun) ? 'says to whom' : 'says where to' };
    default:
      return null;
  }
}
