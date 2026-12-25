import { shortGloss } from './fittingGloss';
import { meansAlike } from './glossLikeness';
import type { Piece, WordMatch } from './sentence';
import { decideNumber, settleNumbers, type Decision } from './songNumbers';
import { helpsVerb, pickedByReading, taking } from './songReadings';
import { meaningAt } from './songSenses';

/**
 * Which dictionary word, and which meaning, the words around one say it is (docs/songs.md 11.10): いる or 要る, the かける
 * and かかる of what is hung, called, spent or caught. A word the line does not settle is marked doubtful: shown, never
 * graded. No id is made up: a word is only taken from the piece's own candidates. Pure.
 */

type WordPiece = Extract<Piece, { kind: 'word' }>;

const RAIN = 117190000;
const CANDY = 115352099;
const SLOWLY = 159735000;
const KEY = 126049000;
const HOOK = 163296099;
const WRITE = 134395000;
const SCRATCH = 139997099;
const REST = 126932000;
const CUT = 138380000;
const PUT = 146561000;
const IRU = 157798099;
const THAT = 100058099;
const NEEDED = 154664000;
const KAKERU = 120761000;
const BRIDGE = 220896099;
const BET = 144484000;
const DASH = 124472000;
const ARU = 129640000;
const KAKARU = 120759000;
const ILL = 160950099;
const SPAN = 119311000;

const words = (list: string): ReadonlySet<string> => new Set(list.split(' '));

const LIVING = words(
  '私 僕 俺 わたし ぼく おれ 君 キミ きみ あなた 彼 彼女 僕ら 俺ら 彼ら 誰 誰か みんな 皆 自分 人 者 ひと 人間 友達 友人 仲間 子 子供 子ども こども 赤ちゃん 家族 母 父 母親 父親 親 兄 姉 弟 妹 夫 妻 息子 娘 祖母 祖父 恋人 先生 学生 生徒 大人 男 女 男の子 女の子 客 医者 味方 敵 相手 姫 王 神 鬼 天使 妖精 幽霊 動物 ペット 猫 ねこ ネコ 犬 いぬ イヌ 鳥 魚 馬 牛 虫 熊 象 猿 兎 うさぎ 蝶 蛇 鼠 豚 羊 狼 狐 虎 鹿 亀 蛙 蜂 蟻 鯨 イルカ ライオン',
);
const PERSON_END = /(?:さん|ちゃん|くん|君|様|たち|達|人|者)$/;
const NOT_PERSON = /(?:かたち|はたち|模様|同様)$/;
/** 小鳥, 黒猫, 迷子: living by its last kanji; many things end so too (椅子, 帽子, 焼き魚, 精神). */
const LIVING_END = /[鳥猫犬魚馬虫子娘神]$/;
const THINGS = words(
  '様子 椅子 帽子 調子 菓子 お菓子 扇子 障子 餃子 硝子 粒子 団子 冊子 梯子 分子 判子 利子 原子 電子 中性子 素子 因子 種子 胞子 格子 拍子 骨子 茄子 柚子 振り子 焼き鳥 焼き魚 煮魚 竹馬 絵馬 木馬 出馬 精神 失神',
);
const SUFFIX = /^(?:さん|ちゃん|くん|君|様|たち|達)$/;
const WANTED = words('お金 おかね 金 時間 助け 勇気 力 説明 理由 言葉 準備 予約 切符 チケット パスポート 許可 覚悟 約束 証拠 答え 鍵 かぎ カギ 傘 薬 地図 荷物');
const SPELLS = words('魔法 呪文 呪い おまじない');
const SEATS = words('椅子 いす イス ソファ ソファー ベンチ 席');
const ILLNESS = words('風邪 かぜ 病気 病 インフルエンザ 癌 がん ガン 熱病 はしか');
const COSTS = words('時間 お金 金 費用 手間 年月 何分');
const TIME_END = /(?:分|時間|日|年|週間|か月|ヶ月|秒|円)$/;
/** Days and years that end so but are a time when, not a time taken. */
const WHEN = words('自分 気分 部分 今日 昨日 明日 毎日 今年 去年 来年 毎年 誕生日 休日');

/** What かける takes: the noun it is done to, and what that makes it. A number is a meaning of 掛ける; text is ours, never graded. */
interface Rule {
  nouns: ReadonlySet<string>;
  id?: number;
  sense?: number;
  text?: string;
  doubt?: true;
}
const KAKERU_WHAT: readonly Rule[] = [
  { nouns: words('橋 虹'), id: BRIDGE },
  { nouns: words('電話'), sense: 3 },
  { nouns: words('眼鏡 めがね メガネ サングラス ネックレス マスク'), sense: 2 },
  { nouns: words('時間 手間 年月 お金 金'), sense: 4 },
  { nouns: words('命 人生 プライド'), id: BET },
  { nouns: SPELLS, text: 'to put (a spell) on' },
  { nouns: words('塩 水 お湯 ソース 醤油 ドレッシング シャワー'), sense: 5 },
  { nouns: words('布団 毛布 カバー'), sense: 1 },
  { nouns: words('服 コート 上着 カレンダー 写真 看板 帽子 カーテン タオル ポスター'), sense: 0 },
  { nouns: words('鍵 かぎ カギ 錠'), text: 'to lock', doubt: true },
  { nouns: words('声'), text: 'to call out (to)', doubt: true },
  { nouns: words('迷惑 心配 苦労 負担'), text: 'to cause (trouble, worry)', doubt: true },
  { nouns: words('音楽 曲 レコード ラジオ エンジン ブレーキ'), text: 'to turn on; to play', doubt: true },
  { nouns: words('腰'), text: 'to sit down', doubt: true },
  { nouns: words('空 夜空 坂 坂道 道 街 草原 野原 宇宙'), id: DASH, doubt: true },
];

/** A noun before a word, with the particles after it ('' when there is none). */
export interface Arg {
  noun: Extract<Piece, { kind: 'word' | 'unknown' }> | null;
  names: readonly string[];
  link: string;
  /** さん, たち said as a piece of its own. */
  suffixed: boolean;
}

const PARTICLES = /^(?:を|が|は|も|に|で|と|へ|の|か|や|まで|から|より|さえ|すら|だけ|しか|こそ|って|ばかり|くらい|ぐらい|など|なんて)+$/;
const isSpace = (piece: Piece): boolean => piece.kind === 'punctuation' && piece.text.trim() === '';
const posOf = (piece: Piece): string => (piece.kind === 'word' ? (piece.match.word.senses[0]?.pos[0] ?? '') : '');
const isAdverb = (piece: Piece): boolean => /^adv/.test(posOf(piece));
const isPredicate = (piece: Piece): boolean => piece.kind === 'word' && (/^(?:v(?!s)|adj-i)/.test(posOf(piece)) || piece.match.steps.length > 0);

/** The nouns said to the word at `i` in its phrase, the nearest first. One behind の belongs to the next noun and is left out. */
export function argsOf(pieces: readonly Piece[], i: number): Arg[] {
  const out: Arg[] = [];
  let link = '';
  let suffixed = false;
  for (let at = i - 1; at >= 0; at--) {
    const piece = pieces[at];
    if (isSpace(piece)) continue;
    if (piece.kind === 'punctuation') break;
    // 子供たち: said as a piece of its own, right after its noun (君 alone is a person, not an ending)
    const held = pieces[at - 1];
    if (SUFFIX.test(piece.text) && (held?.kind === 'word' || held?.kind === 'unknown') && held.start + held.text.length === piece.start) {
      suffixed = true;
      continue;
    }
    if (piece.kind === 'grammar') {
      if (!PARTICLES.test(piece.text)) break;
      link = piece.text + link;
      continue;
    }
    if (isAdverb(piece)) continue;
    if (isPredicate(piece)) break;
    const names = piece.kind === 'word' ? [piece.text, piece.match.word.word] : [piece.text];
    if (!(link === 'の' && out.length > 0)) out.push({ noun: piece, names, link, suffixed });
    link = '';
    suffixed = false;
  }
  return out;
}

const is = (arg: Arg | undefined, list: ReadonlySet<string>): boolean => !!arg && arg.names.some((n) => list.has(n));
export const living = (arg: Arg): boolean =>
  arg.suffixed || is(arg, LIVING) || arg.names.some((n) => PERSON_END.test(n) && !NOT_PERSON.test(n)) ||
  (arg.names.some((n) => LIVING_END.test(n)) && !arg.names.some((n) => THINGS.has(n))) || (arg.noun?.kind === 'unknown' && !!arg.noun.name);
const takenTime = (arg: Arg): boolean => is(arg, COSTS) || arg.names.some((n) => TIME_END.test(n) && !WHEN.has(n));

/** The words written alike a rule may choose among, the piece's own first. */
const candidates = (piece: WordPiece): WordMatch[] => [piece.match, ...piece.alternatives];
const potential = (m: WordMatch): boolean => (m.steps[0] ?? '').startsWith('Potential');
/** The candidate with this id, in its plainest form. */
const candidate = (piece: WordPiece, id: number): WordMatch | undefined => {
  const found = candidates(piece).filter((m) => m.word.id === id);
  return found.find((m) => !potential(m)) ?? found[0];
};
const KANJI = /\p{Script=Han}/u;
const KANA = /^[ぁ-ゖァ-ヺー]+$/;

/** いる "to be there" or 要る "to need". */
function exists(pieces: readonly Piece[], i: number): Decision {
  const family = [IRU, NEEDED];
  const args = argsOf(pieces, i);
  const subjects = args.filter((a) => /^(?:が|は|も|の|でも)?$/.test(a.link));
  const subject = subjects.find((a) => a.link === 'が') ?? subjects.find((a) => living(a) || is(a, WANTED));
  let at = i - 1;
  while (at >= 0 && isSpace(pieces[at])) at--;
  const before = pieces[at];
  const steps = before?.kind === 'word' ? before.match.steps : [];
  const joined = !!before && (steps.at(-1) === 'て-form' || /(?:まま|ずに)$/.test(before.text) || steps.some((s) => s.startsWith('ずに')));
  const placed = before?.kind === 'grammar' && /^(?:に|で(?!も)|と|へ)/.test(before.text);
  const wanted = !!subject && is(subject, WANTED) && !living(subject);
  if (joined) return { id: IRU, doubt: false };
  // neither is done to anything: a を says it is another word (魚を…|かいました)
  if (args.some((a) => a.link.includes('を'))) return { doubt: true, family };
  if (placed) return wanted ? { doubt: true, family } : { id: IRU, doubt: false };
  if (subject && living(subject)) return { id: IRU, doubt: false };
  if (wanted) return { id: NEEDED, doubt: false };
  if (before && isAdverb(before)) return { id: IRU, doubt: false };
  return { doubt: true, family };
}

const KAKERU_FAMILY = [KAKERU, BRIDGE, BET, DASH];
function hangs(pieces: readonly Piece[], i: number): Decision {
  const args = argsOf(pieces, i);
  const what = args.find((a) => a.link.includes('を')) ?? args.find((a) => a.link === '');
  const onto = args.filter((a) => a.link.includes('に'));
  const unsure: Decision = { doubt: true, family: KAKERU_FAMILY };
  if (pieces.some((p, at) => at < i && p.kind === 'word' && !KANJI.test(p.text) && !!candidate(p, HOOK) && onHook(pieces, at))) return { id: KAKERU, sense: 0, doubt: false };
  if (is(what, words('絵'))) return onto.length > 0 ? { id: KAKERU, sense: 0, doubt: false } : { id: KAKERU, sense: 0, doubt: true, family: KAKERU_FAMILY };
  const rule = KAKERU_WHAT.find((r) => is(what, r.nouns));
  if (rule) return { id: rule.id ?? KAKERU, sense: rule.sense, text: rule.text, doubt: !!rule.doubt, family: KAKERU_FAMILY };
  if (onto.some((a) => is(a, SPELLS))) return { id: KAKERU, text: 'to put (a spell) on', doubt: false };
  if (!args.some((a) => a.link.includes('を')) && onto.some((a) => is(a, SEATS))) return { id: KAKERU, text: 'to sit down', doubt: true, family: KAKERU_FAMILY };
  return unsure;
}

const KAKARU_FAMILY = [KAKARU, ILL, SPAN];
function catches(pieces: readonly Piece[], i: number, piece: WordPiece): Decision {
  const args = argsOf(pieces, i);
  const to = args.find((a) => a.link.includes('に'));
  if (is(to, ILLNESS)) return { id: ILL, doubt: false, family: KAKARU_FAMILY };
  if (is(to, SPELLS)) return { id: KAKARU, text: 'to come under (a spell)', doubt: false };
  const subjects = args.filter((a) => /^(?:が|は|も|の|でも)?$/.test(a.link));
  const subject = subjects.find((a) => a.link === 'が') ?? subjects[0];
  const hung = (sense: number): Decision => ({ id: KAKARU, sense, doubt: false, family: KAKARU_FAMILY });
  const unsure = (text?: string): Decision => ({ id: text ? KAKARU : undefined, text, doubt: true, family: KAKARU_FAMILY });
  if (!subject) return unsure();
  if (takenTime(subject)) return hung(0);
  if (is(subject, words('橋 虹'))) return candidate(piece, SPAN) ? { id: SPAN, doubt: false, family: KAKARU_FAMILY } : hung(1);
  if (is(subject, words('月 霧 雲 靄 カーテン 絵 服'))) return hung(1);
  if (is(subject, words('エンジン'))) return hung(4);
  if (is(subject, words('電話'))) return unsure('to come in (a phone call)');
  if (is(subject, words('鍵 かぎ カギ'))) return unsure('to be locked');
  return unsure();
}

const BEING = /^(?:あった|あって|ある)$/;
/** Time words that stand with no particle and are not what is there. */
const THEN = words('今日 昨日 明日 今 毎日 今年 去年 前');
/** ある is never 会う. あった and あって are too, after a person or with no noun; else something is there (いいことあった). */
function being(pieces: readonly Piece[], i: number): Decision {
  const piece = pieces[i] as WordPiece;
  if (piece.text === 'ある') return { id: ARU, doubt: false };
  const args = argsOf(pieces, i).filter((a) => !(a.link === '' && is(a, THEN)));
  const met = args.some((a) => /^(?:に|と)?$/.test(a.link) && living(a));
  if (args.length > 0 && !met) return { id: ARU, doubt: false };
  return { doubt: true, family: [ARU, ...candidates(piece).filter((m) => m.word.common !== false).map((m) => m.word.id)] };
}

/** The particles and the copula that follow "that", never the command "be!". */
const AFTER_THAT = /^(?:は|が|も|を|に|の|ほど|だけ)/;
const MAYBE_AFTER_THAT = /^(?:から|って|です|だ)/;
/** あれは, あれを: the pronoun, where the breakdown takes it for 有る "be!". 光あれ and 力あれって stay. */
function thatOne(pieces: readonly Piece[], i: number): boolean {
  const piece = pieces[i] as WordPiece;
  const after = pieces[i + 1];
  if (piece.text !== 'あれ') return false;
  if (after?.text === 'きり') return true;
  if (piece.match.word.id !== ARU || after?.kind !== 'grammar') return false;
  if (AFTER_THAT.test(after.text)) return true;
  return MAYBE_AFTER_THAT.test(after.text) && !argsOf(pieces, i).some((a) => /が|は|も/.test(a.link));
}

const RAIN_VERB = words('降る ふる 止む やむ 上がる あがる 濡れる ぬれる 降り出す 降りだす');
const RAIN_AFTER_NO = /^(?:音|日|中|夜|朝|匂い|臭い|におい|粒|しずく|雫|よう)/;
const RAIN_BEFORE = words('冷たい 激しい 強い');
const CANDY_VERB = words('食べる たべる 舐める なめる 嘗める 噛む かむ 咬む 配る 買う もらう 貰う あげる 上げる くれる 呉れる');
const CANDY_BEFORE = words('甘い 丸い');
const namesOf = (piece: Piece | undefined): readonly string[] => (piece?.kind === 'word' ? [piece.text, piece.match.word.word] : []);
const some = (piece: Piece | undefined, list: ReadonlySet<string>): boolean => namesOf(piece).some((n) => list.has(n));

/** あめ in kana: rain, far the commoner, or a sweet. The verb after it, the noun after の or the adjective before it says. */
function rainOrCandy(pieces: readonly Piece[], i: number): Decision {
  const rain: Decision = { id: RAIN, doubt: false };
  const candy: Decision = { id: CANDY, doubt: false };
  let at = i + 1;
  while (pieces[at] && (isSpace(pieces[at]) || pieces[at].kind === 'grammar')) at++;
  const verb = pieces[at];
  const noun = pieces[i + 1]?.text.startsWith('の') ? pieces[i + 1].text.slice(1) + (pieces[i + 2]?.text ?? '') : '';
  let held = i - 1;
  while (held >= 0 && isSpace(pieces[held])) held--;
  if (some(verb, RAIN_VERB) || /^(?:打たれ|うたれ)/.test(verb?.text ?? '') || RAIN_AFTER_NO.test(noun) || some(pieces[held], RAIN_BEFORE)) return rain;
  if (some(verb, CANDY_VERB) || /^(?:味|袋)/.test(noun) || some(pieces[held], CANDY_BEFORE)) return candy;
  return { id: RAIN, doubt: true, family: [RAIN, CANDY] };
}

/** 段々 "gradually", or "steps" when a particle makes it a thing (段々を上る). */
function steps(pieces: readonly Piece[], i: number): Decision {
  const after = pieces[i + 1]?.kind === 'grammar' ? pieces[i + 1].text : '';
  const stairs = /^[にをのが]/.test(after) && !(after === 'に' && isPredicate(pieces[i + 2] ?? pieces[i]));
  return { id: SLOWLY, sense: stairs ? 1 : 0, doubt: false, written: true };
}

const HANGING = words('掛ける かける 吊るす つるす 引っ掛ける 引っかける');
/** かぎに服をかける: it is hung on a hook. */
function onHook(pieces: readonly Piece[], i: number): boolean {
  if (!pieces[i + 1]?.text.startsWith('に')) return false;
  for (let at = i + 2; at < pieces.length && (pieces[at].kind !== 'punctuation' || isSpace(pieces[at])); at++) {
    if (some(pieces[at], HANGING) || /^(?:かけ|掛け)/.test(pieces[at].text)) return true;
  }
  return false;
}
/** かぎ in kana: a key, a lock (かぎをかける), or a hook something is hung on. */
function keyOrHook(pieces: readonly Piece[], i: number): Decision {
  if (onHook(pieces, i)) return { id: HOOK, sense: 0, doubt: false };
  const locks = pieces[i + 1]?.text === 'を' && /^(?:かけ|掛け)/.test(pieces[i + 2]?.text ?? '');
  return { id: KEY, sense: locks ? 1 : 0, doubt: false };
}

/** What is written, drawn or scratched: かく is 書く, "to draw" being its second meaning, or 掻く. */
const KAKU: readonly (readonly [ReadonlySet<string>, number, number])[] = [
  [words('絵 図 漫画 イラスト 似顔絵'), WRITE, 1],
  [words('字 手紙 名前 文 文字 詩 歌詞 日記 小説 メモ 答え'), WRITE, 0],
  [words('汗'), SCRATCH, 1],
  [words('頭 背中'), SCRATCH, 0],
];
function writing(pieces: readonly Piece[], i: number): Decision | null {
  const what = argsOf(pieces, i).find((a) => a.link.includes('を'));
  const hit = what && KAKU.find(([list]) => is(what, list));
  return hit ? { id: hit[1], sense: hit[2], doubt: false } : null;
}

const MORE_NEXT = /^(?:少し|ちょっと|[0-9０-９]|[一二三四五六七八九十百千数何半](?=[分秒時日週月年回度人歩つ個本枚]))/;
/** あと三分, あと少し: that much more is left. */
function moreLeft(pieces: readonly Piece[], i: number): boolean {
  const rest = pieces.slice(i + 1).filter((p) => !isSpace(p));
  const next = rest[0]?.text === 'もう' ? rest[1] : rest[0];
  return !!next && MORE_NEXT.test(next.text);
}

/** ひとりきり, あれきり: nothing but that. */
const ONLY_AFTER = words('ひとり ふたり 一人 二人 これ それ あれ');
const onlyAfter = (pieces: readonly Piece[], i: number): boolean => ONLY_AFTER.has(pieces[i - 1]?.text ?? '');

/**
 * A kana いれる the breakdown takes for 要る, which has no potential in use: いる said casually ("can be") or 入れる.
 * `services/db/songWords.ts` adds いる to its candidates.
 */
export const saysCanBe = (piece: Piece): boolean =>
  piece.kind === 'word' && piece.text.startsWith('いれ') && candidates(piece).some((m) => m.word.id === NEEDED && !!m.steps[0]?.startsWith('Potential'));
/** 休まずに, このままで, 笑って: what いれる "can be" follows. */
const STAYING = /(?:て|で|ずに|まま|じゃ|でも|ても)$/;
/** に a place is where one is, as often as where a thing goes. */
const PLACES = words('ここ そこ あそこ どこ そば 傍 側 隣 近く 一緒');
function canBeOrPut(pieces: readonly Piece[], i: number): Decision {
  const args = argsOf(pieces, i);
  const object = args.some((a) => a.link.includes('を'));
  const last = pieces[i - 1]?.text ?? '';
  // お茶をお湯でいれる: with what, not as what
  const staying = STAYING.test(last) && !(object && last === 'で');
  if (staying || (last === 'と' && args.some((a) => a.link.includes('と') && living(a)))) return { id: IRU, doubt: false };
  if (!candidate(pieces[i] as WordPiece, PUT)) return { id: IRU, doubt: true, family: [IRU] };
  const into = args.some((a) => a.link.includes('に') && !living(a) && !is(a, PLACES));
  return object || into ? { id: PUT, doubt: false } : { id: PUT, doubt: true, family: [PUT, IRU] };
}

/** What a rule here says of the piece at `i`; null when no rule is about it, or it only helps the verb before it. */
function decide(pieces: readonly Piece[], i: number): Decision | null {
  const piece = pieces[i];
  if (piece?.kind !== 'word' || piece.settled || helps(pieces, i)) return null;
  const has = (id: number): boolean => !!candidate(piece, id);
  const kana = !KANJI.test(piece.text);
  const number = decideNumber(pieces, i);
  if (number) return number;
  if ((piece.text === 'あと' || piece.text === '後') && has(REST) && moreLeft(pieces, i)) return { id: REST, sense: 3, doubt: false, written: true };
  if (piece.text === 'きり' && has(CUT) && onlyAfter(pieces, i)) return { id: CUT, text: 'just; only', doubt: false };
  if (kana && (piece.match.word.id === SCRATCH || piece.match.word.id === WRITE)) {
    const written = writing(pieces, i);
    if (written) return written;
  }
  if (piece.text === '段々' && has(SLOWLY)) return steps(pieces, i);
  if (piece.text === 'あめ' && has(RAIN) && has(CANDY)) return rainOrCandy(pieces, i);
  if (kana && has(KEY) && has(HOOK)) return keyOrHook(pieces, i);
  if (has(THAT) && thatOne(pieces, i)) return { id: THAT, doubt: false };
  // 友達じゃいられない: 要る has no such form
  if (kana && piece.text.startsWith('いられ') && has(IRU)) return { id: IRU, doubt: false };
  if (BEING.test(piece.text) && has(ARU) && /^v/.test(posOf(piece)) && !pickedByReading(piece)) return being(pieces, i);
  if (piece.text === 'いれたら' && pieces[i - 1]?.text === 'まま' && has(IRU) && has(PUT)) {
    const object = argsOf(pieces, i).some((a) => a.link.includes('を'));
    return object ? { id: PUT, doubt: false } : { id: IRU, doubt: true, family: [IRU, PUT] };
  }
  if (kana && saysCanBe(piece)) return canBeOrPut(pieces, i);
  if (kana && has(IRU) && has(NEEDED)) return exists(pieces, i);
  if (has(KAKERU) && (kana || piece.match.word.id === KAKERU)) return hangs(pieces, i);
  if (has(KAKARU) && (kana || piece.match.word.id === KAKARU)) return catches(pieces, i, piece);
  return null;
}

/** 走りかける, 紡ぎあう: the verb after another's stem says no word of its own. */
function helps(pieces: readonly Piece[], i: number): boolean {
  const [before, piece] = [pieces[i - 1], pieces[i]];
  if (helpsVerb(piece, before)) return true;
  return before?.kind === 'word' && before.start + before.text.length === piece.start && before.match.steps.join() === 'ます-stem' && !KANJI.test(piece.text);
}

/** Did a rule here take this very word? Then a set phrase does not make it another. */
export const ruledWord = (pieces: readonly Piece[], i: number): boolean => {
  const piece = pieces[i];
  return piece?.kind === 'word' && decide(pieces, i)?.id === piece.match.word.id;
};

/**
 * The pieces with the dictionary word the words around say (a word written with kanji keeps its own, a number's aside),
 * and numbers read with their counters.
 */
export function settleContext(pieces: readonly Piece[]): Piece[] {
  const settled = pieces.map((piece, i, all) => {
    if (piece.kind !== 'word') return piece;
    const ruling = decide(all, i);
    const id = ruling && (ruling.written || !KANJI.test(piece.text)) ? ruling.id : undefined;
    return id === undefined || id === piece.match.word.id ? piece : taking(piece, candidate(piece, id));
  });
  return settleNumbers(settled);
}

/** A rival is at least this common in everyday sentences, and at most this many times rarer than the word taken. */
const ENOUGH = 20;
const TIMES = 12;
const NEVER = words('そう じゃ なんて なんか かな かしら なんだ いつか うち せい');
/** A word in kana that another common word is written like, with nothing to choose by. */
function rivalled(pieces: readonly Piece[], i: number, piece: WordPiece): { doubt: boolean; options: WordMatch[] } {
  const none = { doubt: false, options: [] };
  if (piece.settled || !KANA.test(piece.text) || NEVER.has(piece.text) || helps(pieces, i) || pickedByReading(piece)) return none;
  const now = piece.match;
  // つき as the stem of 付く is no surer than 月 as it stands; 帰り and 帰る come to the same
  const asSimple = (m: WordMatch): boolean => m.steps.length === now.steps.length || (m.steps.length < now.steps.length && !meansAlike(m.word.meaning, now.word.meaning));
  // 犬をかいました may be 買う or 飼う; ここまできた is no 着る, which is done to something, and nothing is named
  const args = argsOf(pieces, i);
  const object = args.some((a) => a.link.includes('を'));
  const unnamed = args.length > 0 && args.every((a) => a.link !== '' && !/[をはも]/.test(a.link));
  const fits = ({ word }: WordMatch): boolean => {
    if (!/^v/.test(word.conjugation ?? '') || !/^v/.test(now.word.conjugation ?? '')) return true;
    const does = word.senses.some((s) => s.pos.includes('vt'));
    const happens = word.senses.some((s) => s.pos.includes('vi'));
    return object ? does || !happens : unnamed ? happens || !does : true;
  };
  const rivals = piece.alternatives.filter((m) => m.word.id !== now.word.id && fits(m) && m.word.common !== false && asSimple(m) && m.word.usage >= ENOUGH && m.word.usage * TIMES >= now.word.usage);
  return rivals.length > 0 ? { doubt: true, options: [now, ...rivals] } : none;
}

export interface Context {
  /** The meaning the line says, when it is not the one `sungMeaning` gives. */
  text?: string;
  /** A rule here chose the word or its meaning. */
  ruled: boolean;
  /** The words around it say which word it is, and so where it is cut: かぎ before かける. A sense alone does not. */
  named?: true;
  doubt: boolean;
  /** The words it may be (one per dictionary word, the piece's own first, at most 3); only with `doubt`. */
  options: WordMatch[];
  /** The word wanted is not offered: the piece's own word is a guess, not to be shown or saved. */
  unnamed?: true;
}

/** The meaning and the doubt of the word at `i`, after `settleContext`. */
export function contextMeaning(pieces: readonly Piece[], i: number): Context | null {
  const piece = pieces[i];
  if (piece?.kind !== 'word') return null;
  const ruling = decide(pieces, i);
  if (!ruling) {
    const found = rivalled(pieces, i, piece);
    return found.doubt ? { ruled: false, doubt: true, options: distinct(found.options) } : null;
  }
  // the word wanted is not this one (kanji, or no such candidate): leave it, and say nothing for sure
  const other = ruling.id !== undefined && ruling.id !== piece.match.word.id;
  const doubt = ruling.doubt || other;
  const sense = ruling.sense === undefined ? undefined : meaningAt(piece.match.word, ruling.sense);
  const family = (ruling.family ?? []).flatMap((id) => (id === piece.match.word.id ? [] : (candidate(piece, id) ?? [])));
  const options = doubt ? distinct([piece.match, ...family]) : [];
  // a word written with kanji is the word written; a kana one with no other to offer is only a guess
  const unnamed = doubt && !KANJI.test(piece.text) && options.length < 2 && (other || !!ruling.family);
  return { text: other ? undefined : ruling.text ? shortGloss([ruling.text]) : sense, ruled: !doubt, ...(!doubt && ruling.id !== undefined ? { named: true as const } : {}), doubt, options, ...(unnamed ? { unnamed } : {}) };
}

function distinct(matches: readonly WordMatch[]): WordMatch[] {
  const seen = new Set<number>();
  return matches.filter((m) => !seen.has(m.word.id) && !!seen.add(m.word.id)).slice(0, 3);
}
