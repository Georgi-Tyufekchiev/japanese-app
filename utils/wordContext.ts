import type { Sense, Word } from '@/types/kanji';

import { meansWith, nounBefore } from './collocations';
import { commonName } from './commonNames';
import { NA_ENGLISH } from './naAdjectives';
import { settleEndings } from './endings';
import { asGiven, withLead } from './everydaySense';
import { nanReading } from './grammarReadings';
import { surfaceFurigana, type Piece, type WordMatch } from './sentence';
import { argsOf, living, type Arg } from './songContext';
import { settleNumbers } from './songNumbers';

/**
 * Which word, and which of its meanings, a sentence uses, from the words around it (docs/japanese-quality.md 2). Every
 * breakdown goes through this, so Reels, saved lines, lessons, drills and the breakdown page say the same. What a rule
 * decides is put first among the word's meanings and the piece is `settled`; what no rule decides stays as it was, and
 * is not asked about when the word is one with several everyday meanings (`utils/everydaySense.ts`). Pure.
 */

type WordPiece = Extract<Piece, { kind: 'word' }>;
type Rule = (at: Place) => Ruling | null;
/** The meaning by its number in the dictionary, the gloss it begins with, or `=` and our own words. */
interface Ruling {
  means: number | string;
  match?: WordMatch;
  /** The word is sure and its meaning is not: it is not settled. */
  open?: true;
  /** The likeliest, and no more: shown so, never asked. */
  doubted?: true;
  /** What stands beside it names the very word (かぎ before かける), and so where it is cut. */
  named?: true;
}
interface Place {
  pieces: readonly Piece[];
  i: number;
  piece: WordPiece;
  args: readonly Arg[];
  before: Piece | undefined;
  after: Piece | undefined;
  /** The text from after this piece to the end of its phrase. */
  ahead: string;
  /** Everything before it in the text. */
  said: string;
  steps: string;
}

const HONORIFIC = /^(?:さん|さま|様|くん|君|ちゃん|氏|先生|選手|部長|課長|社長)$/;
const NUMERAL = /[\p{N}一二三四五六七八九十百千万何数]$/u;
const isWord = (p: Piece | undefined): p is WordPiece => p?.kind === 'word';
const stepsOf = (p: Piece | undefined): string => (isWord(p) ? p.match.steps.join(' ') : '');
const candidates = (p: WordPiece): WordMatch[] => [p.match, ...p.alternatives];
const isPredicate = (p: Piece | undefined): boolean => isWord(p) && /^(?:v|adj)/.test(p.match.word.conjugation ?? '');

/** The word with the meaning a rule names first. */
function meaning(word: Word, means: number | string): Word {
  const given = asGiven(word.senses);
  let senses: Sense[];
  if (typeof means === 'string' && means.startsWith('=')) {
    senses = [{ pos: given[0]?.pos ?? [], glosses: means.slice(1).split('; '), misc: [], moved: -1 }, ...given];
  } else {
    const at = typeof means === 'number' ? means : given.findIndex((s) => s.glosses.some((g) => g.startsWith(means)));
    if (at < 0) return word;
    senses = withLead(word.senses, at, typeof means === 'string' ? means : undefined);
  }
  return { ...word, senses, meaning: senses[0]?.glosses.join('; ') ?? word.meaning };
}

/** The piece with the word and meaning a rule names. */
function settle(piece: WordPiece, { means, match = piece.match, open, doubted, named: byName }: Ruling): WordPiece {
  const word = meaning(match.word, means);
  const alternatives = match === piece.match ? piece.alternatives : [piece.match, ...piece.alternatives.filter((m) => m !== match)];
  const { contested, ...rest } = piece;
  return { ...rest, ...(contested && !byName ? { contested } : {}), match: { ...match, word }, alternatives, ...(open ? {} : { settled: true }), ...(doubted ? { doubted } : {}), furigana: match === piece.match ? piece.furigana : surfaceFurigana(word, piece.text) };
}

const CUP = /^(?:いかが|ください|下さい|の[みまもん]?|飲|食べ|たべ|もら|お願|おねが|どう|ちょうだい|頂|欲し|ほし|入れ)/;
/** です, だった, で, になる after いっぱい, or in the piece itself: a state, "full". */
const STATE_AHEAD = /^(?:です|でし|だ|じゃ|で(?!す)|に(?:な|し))/;
const isState = (text: string, ahead: string): boolean => STATE_AHEAD.test(ahead) || /(?:です|でした|だ|だった|で|じゃない)$/.test(text);
/** What is counted in people: 家族は何人ですか. Of anyone else 何人ですか may ask the nationality (なにじん). */
const COUNTED_IN_PEOPLE = /(?:家族|兄弟|きょうだい|姉妹|子供|子ども|こども|人|者|客|生徒|学生|社員|クラス|メンバー|チーム|グループ|人数|人口|全部|合計|みんな|皆|定員|たち|達|会|組)$/;
/** One person pointed at: あの人は, その女の人は. */
const ONE_PERSON = /(?:こ|そ|あ)の(?:男の|女の)?(?:人|ひと|方|かた|子)(?:は|が|も|って)$/;
/** もう + a count: that many more. */
const MORE = '=more; another';
/** What よく is "often" of, and what it is "well" of. */
const OFTEN = new Set('行く 食べる 飲む 会う 来る 遊ぶ 為る する 作る 使う 忘れる 降る 歌う 読む 買う 散歩 テニス 聞く 見る 話す 電話 料理 出かける 旅行 泳ぐ 笑う 泣く 喧嘩'.split(' '));
const WELL = new Set('分かる わかる 出来る できる 似合う 知る 寝る 眠る 考える 見える 聞こえる 覚える 効く 休む 頑張る 切れる 合う 読める 書ける 話せる 洗う 噛む'.split(' '));
const TIMES_BEFORE = /(?:時間|分|年|日|月|週間|秒)$/;
const EVENTS = /^(?:食事|授業|旅行|試験|仕事|会議|結婚|ご飯|テスト|昼ご飯|晩ご飯|朝ご飯|試合|パーティー)$/;
const BY_MEANS = /^(?:行|来|い[くきっ]|き[まて]|作|つく|書|食べ|切|払|帰)/;
/** 声を上げる, 熱を上げる: raised, not given, whoever に is. */
const RAISED = /^(?:熱|声|手|顔|目|頭|値段|給料|速度|スピード|温度|音|音量|悲鳴|歓声|旗|腕|足)$/;
const FOOD = /^(?:料理|食べ物|食べもの|カレー|ラーメン|スープ|キムチ|味|ソース|おかず|味噌|みそ|わさび|唐辛子|とうがらし|鍋|麺|韓国料理|四川料理|タイ料理|インド料理)/;
const EYES = /^(?:目|瞳|視線|眼)$/;
const LIGHTING = /^(?:を?(?:つけ|点け|付け|消)|が?(?:つ[いか]|点[いか]|付[いか]|消え|明る|暗))/;

/** The words whose meaning hangs on what stands around them otherwise than by a noun and a particle. */
const AMOUNT = /[一二三四五六七八九十百千万0-9０-９](?:[^一二三四五六七八九十]{0,3})$/;

/** 安全な, 安全です, ending a line: the adjective; 安全が, 安全の: the dictionary's noun. */
function asAdjective({ piece, steps, ahead }: Place): Ruling | null {
  const { word } = piece.match;
  if (!Object.hasOwn(NA_ENGLISH, word.word)) return null;
  return /^(?:な|だ|です|でした|に)/.test(steps) || /^(?:な|だ|です|じゃ|に|でした|っ|[。！？!?よね]|$)/.test(ahead) ? { means: `=${NA_ENGLISH[word.word]}` } : null;
}

const RULES: Readonly<Record<string, Rule>> = {
  // すみませんでした is the apology; すみません alone is also "excuse me".
  済みません: ({ after }) => (after?.text === 'でした' ? { means: "I'm sorry" } : null),
  // ただいま said alone is the greeting on coming home; in a sentence it is "right now" (ただいま満席).
  只今: ({ after, ahead, piece }) => (after && after.kind !== 'punctuation' && ahead !== '' && piece.text !== '' && !/^(?:戻|帰|もど|かえ)/.test(ahead) ? { means: 'now' } : null),
  // ことがある: experience after a past, "sometimes" after the dictionary form, else plain "there is" (いいことがある).
  頃: ({ said }) => (/[0-9０-９一二三四五六七八九十百時年月日](?:頃|ころ|ごろ)$/.test(said) || /[0-9０-９一二三四五六七八九十]時$/.test(said) ? { means: '=around' } : null),
  事がある: ({ before }) => {
    if (/Past/.test(stepsOf(before))) return { means: '=to have done it before' };
    const often = isWord(before) && /^v(?!s$)/.test(before.match.word.conjugation ?? '') && /(?:[うくぐすつぬぶむる]|ない)$/.test(before.text);
    return { means: often ? '=there are times (when …)' : '=there is' };
  },
  // 推し: the one you are a fan of, when the stem is a noun (推しが, 私の推し).
  推す: ({ piece, before, after }) => (piece.text === '推し' && (/^(?:が|は|を|の|だ|です)/.test(after?.text ?? '') || before?.text === 'の') ? { means: '=favourite (you are a fan of)' } : null),
  結構: ({ piece, steps, said, after, ahead }) => {
    if (steps.startsWith('な')) return { means: 'splendid' };
    const is = /^(?:です|でした)/.test(steps) || /^(?:です|でした)/.test(ahead) || /です/.test(piece.text);
    if (is) return { means: /いいえ|いえ|いや|もう/.test(said) ? '=no, thank you; enough' : '=fine; all right' };
    return isPredicate(after) ? { means: 'rather' } : null;
  },
  良い: (at) => (/いいえ|いえ、/.test(at.said) && /です/.test(at.steps) ? { means: '=fine; no, thank you' } : ifYouLike(at)),
  いい: (at) => (/いいえ|いえ、/.test(at.said) && /^いいです/.test(at.piece.text) ? { means: '=fine; no, thank you' } : ifYouLike(at)),
  一杯: ({ piece, args, before, ahead }) => {
    if (args.some((a) => a.link !== 'に' && a.names.some((n) => /^(?:お腹|おなか|腹|胸|頭|心|両手|元気)$/.test(n)))) return { means: 'full' };
    const kanji = /一杯/.test(piece.text);
    // 会場は人でいっぱい, バスはもういっぱいだ: full; not もういっぱいで十分 with no word of what
    const what = args.some((a) => /^(?:で|が|は|も|には?)$/.test(a.link) && a.noun !== null);
    if (isState(piece.text, ahead) && what) return { means: 'full' };
    if (before?.text === 'もう' && isState(piece.text, ahead)) return { means: 'full', doubted: true };
    if (before?.text === 'もう' || (kanji && (args.some((a) => /を|も/.test(a.link)) || CUP.test(ahead)))) return { means: 'one cup' };
    return kanji ? null : { means: 'a lot' };
  },
  もう: ({ pieces, i, after, ahead }) => {
    const filled = /^(?:一杯|いっぱい)(.*)$/.exec(ahead);
    if (filled && isState('', filled[1])) return { means: 'already' };
    if (/^(?:一|1|１|二(?!度と)|少し|すこし|ちょっと|ひと|いち|いっ|ふた)/.test(ahead)) return { means: MORE };
    if (/^すぐ/.test(ahead)) return { means: 'soon' };
    if (after === undefined || (after.kind === 'punctuation' && i === 0)) return null;
    let end = i + 1;
    while (end < pieces.length && pieces[end].kind !== 'punctuation') end += 1;
    const last = pieces.slice(i + 1, end);
    const verb = [...last].reverse().find(isPredicate);
    if (last.some((p) => /Negative|not/.test(stepsOf(p)) || (isWord(p) && p.match.word.word === '無い') || /^じゃない/.test(p.text)) && !/ませんか/.test(ahead)) return { means: '=(not) any more' };
    return /Past|past/.test(stepsOf(verb)) || last.some((p) => p.text === 'でした') || /ている|てる/.test(stepsOf(verb)) || /^(?:遅|おそ|結構|けっこう|いい|大丈夫|[\p{N}]+時|時間)/u.test(ahead) ? { means: 'already' } : null;
  },
  // 彼女は何人ですか asks the nationality (なにじん), 兄弟は何人ですか the number: the line alone does not prove which
  何人: ({ piece, args, ahead, said }) => {
    if (!/^(?:です|でし|だ|なの|$)/.test(ahead)) return null;
    const about = args.find((a) => /^(?:は|が|も|って)$/.test(a.link));
    if (!about || (!ONE_PERSON.test(said) && about.names.some((n) => COUNTED_IN_PEOPLE.test(n)))) return null;
    const match = candidates(piece).find((m) => m.word.reading === 'なにじん');
    return { means: 0, doubted: true, ...(match ? { match } : {}) };
  },
  大変: ({ steps, after, ahead, piece }) => (isPredicate(after) && steps === '' ? { means: 'very' } : /^(?:です|でし|だ|な|そう)/.test(ahead) || /(?:です|でした|だ|な|で|に)$/.test(piece.text) || after === undefined || after.kind === 'punctuation' ? { means: 'difficult' } : null),
  良く: ({ after }) => {
    if (!isWord(after)) return null;
    const verb = after.match.word.word;
    if (verb === '似る') return { means: '=closely; very much' };
    if (WELL.has(verb)) return { means: '=well' };
    return OFTEN.has(verb) && !/て-form|Request|Volitional|Command|Past|てください/.test(stepsOf(after)) ? { means: 'frequently' } : null;
  },
  時間: ({ before }) => (before && NUMERAL.test(before.text) ? { means: 'hour' } : null),
  半: ({ before }) => (before && /時$/.test(before.text) ? { means: 'half-past' } : null),
  電気: ({ ahead }) => (LIGHTING.test(ahead) ? { means: '(electric) light' } : null),
  間: ({ piece, before, said }) => {
    // ４日間 is かん; 少しの間, 寝ている間 a time; 木の間 a place
    if (before && /(?:[日年分秒月]|週|時)$/.test(before.text) && before.start + before.text.length === piece.start) {
      const match = candidates(piece).find((m) => m.word.reading === 'かん' && m.steps.length === 0);
      return { means: match ? 'interval' : 'period of time', match };
    }
    if (isPredicate(before)) return { means: 'period of time' };
    return /(?:少し|ちょっと|しばらく|暫く|一瞬|つか|束|長い|休み|留守|夜|昼|[年日分月])の$/.test(said) ? { means: 'period of time' } : null;
  },
  無理: ({ piece }) => (/^[さしす]/.test(piece.text.slice(2)) ? { means: 'to work too hard' } : null),
  ご馳走: ({ piece }) => (/^ご(?:馳走|ちそう)[さしす]/.test(piece.text) ? { means: 0 } : null),
  割る: ({ args }) => (args.some((a) => a.link.startsWith('で') && a.names.some((n) => NUMERAL.test(n))) ? { means: 'to divide' } : null),
  合う: ({ piece, steps, args }) => {
    const match = steps.startsWith('Causative') ? candidates(piece).find((m) => m.word.word === '合わせる') : undefined;
    if (match) return { means: args.some((a) => a.names.some((n) => EYES.test(n))) ? '=to meet (eyes)' : 0, match, open: true };
    return args.some((a) => /^(?:が|も|)$/.test(a.link) && a.names.some((n) => EYES.test(n))) ? { means: '=to meet (of eyes)' } : null;
  },
  熱: ({ piece, ahead }) => (isWord(piece) && piece.match.word.reading === 'ねつ' && /^(?:が|は|も|を)?(?:あり|ある|あっ|出|高|下が|測|計|[\p{N}一二三四五六七八九十]+度)/u.test(ahead) ? { means: 'fever' } : null),
  如何: ({ piece }) => (piece.match.word.reading === 'いかが' ? { means: '=how about …?; how is …?' } : null),
  向かう: ({ args }) => ({ means: args.some((a) => a.names.some((n) => /^(?:鏡|机|壁|画面|パソコン|相手)$/.test(n))) ? 'to face' : 'to go towards' }),
  早い: ({ args, steps, ahead }) => {
    // 早く寝る, 早く起きて: sooner in the day, not quickly
    if (/Adverb/.test(steps) && /^(?:寝|起き|帰|出|来)/.test(ahead)) return { means: '=early' };
    return args.some((a) => a.link.startsWith('より')) ? { means: 'fast' } : null;
  },
  鍵: ({ ahead }) => (/^[をがはも]?(?:か[けか]|掛|閉)/.test(ahead) ? { means: 'lock' } : null),
  // 辛いカレー, カレーが辛い: からい; a feeling is つらい
  辛い: ({ piece, args, ahead }) => {
    const match = FOOD.test(ahead) || args.some((a) => a.names.some((n) => FOOD.test(n))) ? candidates(piece).find((m) => m.word.reading === 'からい') : undefined;
    return match ? { means: 'spicy', match } : null;
  },
  // 彼は冷たい, 私に冷たい: a person, not a thing; not the hand of one (手が冷たい)
  冷たい: ({ args }) => (args[0] && /^(?:に|は|が)$/.test(args[0].link) && living(args[0]) ? { means: '(emotionally) cold' } : null),
  // 若く見える, 元気に見える, 先生に見える
  見える: ({ before, args }) => (/Adverb|に: adverb/.test(stepsOf(before)) || /(?:そう|よう|様)に$/.test(before?.text ?? '') || (args[0]?.link === 'に' && living(args[0])) ? { means: 'to look' } : null),
  青い: ({ ahead }) => (/^信号/.test(ahead) ? { means: 'green' } : null),
  青: ({ said, ahead }) => (/信号[はがも]?$/.test(said) || /^(?:信号|に(?:なっ|変わ))/.test(ahead) ? { means: 'green light' } : null),
  日: ({ piece, ahead, before }) => (piece.match.word.reading === 'にち' ? { means: '=day' } : piece.match.word.reading === 'ひ' && before?.kind !== 'word' && /^[がはも]?(?:沈|昇|のぼ|暮れ|差|射|照|当た)/.test(ahead) ? { means: 'sun' } : null),
  木: ({ piece, ahead }) => (piece.match.word.reading === 'き' && /^(?:で(?:でき|出来|作|つく)|の(?:机|椅子|いす|テーブル|箱|家|床|おもちゃ|スプーン|橋|ドア|匂い))/.test(ahead) ? { means: 'wood' } : null),
  普通: ({ ahead }) => (/^(?:の)?(?:電車|列車)/.test(ahead) ? { means: 'local train' } : null),
  甘い: ({ args }) => (args.some((a) => /^(?:に|には|は|が)$/.test(a.link) && living(a)) ? { means: 'indulgent' } : null),
  // 明るい人 is cheerful, 明るい部屋 light
  明るい: ({ ahead, steps }) => (steps !== '' ? null : /^(?:人|性格|子|女|男|声|笑顔|歌|気持ち|笑い)/.test(ahead) ? { means: 'cheerful' } : /^(?:部屋|所|ところ|場所|光|空|月|星|うち|教室|道|朝|電気)/.test(ahead) ? { means: 'light' } : null),
  近い: ({ ahead }) => (/^(?:将来|うちに|内に|日|未来)/.test(ahead) ? { means: 'close (in time)' } : /^(?:所|ところ|場所|駅|店)/.test(ahead) ? { means: 'near' } : null),
  近く: ({ before, ahead }) => (before && (TIMES_BEFORE.test(before.text) || NUMERAL.test(before.text)) ? { means: 'nearly' } : before?.text === 'の' || /^(?:の|に|で)/.test(ahead) ? { means: 'near' } : null),
  耳: ({ said, ahead }) => (/パンの$/.test(said) ? { means: 'edge' } : /^が?(?:遠|よく|いい|良)/.test(ahead) ? { means: 'hearing' } : /^[がをにもは]?(?:痛|長|大き|小さ|かゆ|塞|ふさ|赤|傾|澄|当)/.test(ahead) ? { means: 'ear' } : null),
  教室: ({ before }) => (isWord(before) && /^(?:お?料理|ピアノ|英会話|書道|水泳|音楽|ダンス|ヨガ|パソコン|絵画|ギター|日本語|英語|テニス|生け花)$/.test(before.text) ? { means: '=class; lessons' } : null),
  代わり: ({ piece, before, ahead }) => (before?.text === 'の' && (/に$/.test(piece.text) || /^に/.test(ahead)) ? { means: '=instead (of)' } : null),
  一緒: ({ piece, before, ahead }) => (before?.text === 'と' || /一緒に$|いっしょに$/.test(piece.text) || /^に/.test(ahead) ? { means: 0 } : null),
  背: ({ ahead }) => (/^[がはもの]?(?:高|低|伸)/.test(ahead) ? { means: 'height' } : null),
  足: ({ ahead }) => (/^[がはもの]?(?:長|短|細|太|きれい|綺麗)/.test(ahead) ? { means: 'leg' } : null),
  成る: ({ args }) => (args.some((a) => a.link.startsWith('に') && a.names.some((n) => /円$/.test(n))) ? { means: '=to come to (an amount)' } : null),
  // 遅くなってすみません, 遅くまで, 遅く起きる; 遅くなる of a thing that moves is a collocation (足が遅い)
  遅い: ({ steps, ahead, before }) => (before?.text === 'もう' || steps.includes('Becomes') || (steps !== '' && /^(?:な[るっり]|まで|来|帰|着|寝|起き)/.test(ahead)) ? { means: 'late' } : null),
  一人: ({ after }) => (after?.text === 'で' ? { means: 'by oneself' } : null),
  上げる: ({ args }) => (args.some((a) => a.link.startsWith('に') && living(a)) && args.some((a) => a.link.startsWith('を') && !a.names.some((n) => RAISED.test(n))) ? { means: 'to give' } : null),
  する: ({ piece, steps, args }) => {
    // できる is a word of its own, not する + can
    const match = /^(?:出来|でき)/.test(piece.text) && steps.startsWith('Potential') ? candidates(piece).find((m) => m.word.word === '出来る') : undefined;
    // 店ができた: something new, which only its noun says
    return match ? { means: 'to be able', match, ...(steps.includes('Past') && args.some((a) => a.link === 'が') ? { open: true } : {}) } : null;
  },
  点: ({ before }) => (before?.text === 'の' || isPredicate(before) || /^(?:その|この|あの|どの|ある|あらゆる|[\p{Script=Han}]+的な)$/u.test(before?.text ?? '') ? { means: 4 } : before && NUMERAL.test(before.text) ? { means: 'mark' } : null),
  失礼: ({ steps }) => (/Polite/.test(steps) ? { means: 'excuse me' } : null),
  年: ({ piece, ahead, before }) => {
    if (before && NUMERAL.test(before.text)) return null;
    const match = candidates(piece).find((m) => m.word.reading === 'とし' && m.steps.length === 0);
    return match && /^(?:を?(?:取|と[っりるら])|[のが]|上|下)/.test(ahead) ? { means: 'age', match } : null;
  },
  前: ({ before, args, piece }) => {
    if (piece.match.word.reading !== 'まえ') return null;
    if (before && TIMES_BEFORE.test(before.text) && args.length > 0 && args[0].link === '') return { means: '=ago; before' };
    if (isPredicate(before) || /^[そこあ]の$/.test(before?.text ?? '')) return { means: 1 };
    if (before?.text !== 'の') return null;
    return { means: args[0]?.names.some((n) => EVENTS.test(n)) ? 1 : 0 };
  },
  今度: ({ pieces, i, ahead }) => {
    const verb = pieces.slice(i + 1).filter(isPredicate).at(-1);
    return ahead.startsWith('の') || (verb && !/Past|past/.test(stepsOf(verb))) ? { means: 'next time' } : null;
  },
  ちょっと: ({ after, ahead, pieces, i }) => {
    if (/^待/.test(ahead)) return { means: 'just a minute' };
    if (!after || after.kind === 'punctuation') return i > 0 && !pieces.slice(i + 1).some((p) => p.kind !== 'punctuation') ? { means: 'thanks, but no' } : null;
    return isPredicate(after) ? { means: 'a little' } : null;
  },
  どうも: ({ ahead, after }) => (/^(?:ありがと|すみません|有難)/.test(ahead) ? { means: 'much' } : !after || after.kind === 'punctuation' ? { means: 'thank you' } : null),
  方: ({ piece, before, after }) => (piece.match.word.reading === 'ほう' && after?.text === 'が' && (before?.text === 'の' || isPredicate(before)) ? { means: '=side (the one that …)' } : null),
  // 山田君 is くん
  君: ({ piece, before }) => {
    const match = before?.kind === 'unknown' && before.name ? candidates(piece).find((m) => m.word.reading === 'くん') : undefined;
    return match ? { means: 0, match } : null;
  },
  色: ({ piece, before }) => {
    const match = before?.text === '何' ? candidates(piece).find((m) => m.word.reading === 'いろ') : undefined;
    return match ? { means: 0, match } : null;
  },
  覚える: ({ steps }) => (/ている|てる/.test(steps) ? { means: '=to remember' } : null),
  持つ: ({ steps }) => (/ている|てる/.test(steps) ? { means: 'to possess' } : null),
  違う: ({ args, said }) => (args.length === 0 && /^(?:いいえ、|いえ、)?$/.test(said) ? { means: '=to be wrong; not so' } : null),
  何と: ({ ahead }) => (/^(?:言|い[いうっ]|読|書|呼|申|答)/.test(ahead) ? { means: '=what (before と: is said, read)' } : null),
  何で: ({ ahead }) => (BY_MEANS.test(ahead) ? { means: 'how?' } : /^(?:来|き|行|い)/.test(ahead) ? { means: '=why?; how (by what)?' } : null),
  // Words written one way and said or meant two ways, told apart by what stands beside them.
  生: (at) => (/^(?:と死|と、死)/.test(at.ahead) ? read(at, 'せい', 'life') : null),
  表: (at) => (/^に出/.test(at.ahead) ? read(at, 'おもて', '=outside') : null),
  額: (at) => {
    if (/^(?:に|の)(?:汗|しわ|傷)/.test(at.ahead)) return read(at, 'ひたい', 'forehead');
    return /(?:金|寄付|予算|被害|貯金)の$/.test(at.said) || /^(?:は|が)(?:多|少な|大き|小さ)/.test(at.ahead) ? { means: '=amount (of money)' } : null;
  },
  空: (at) => (/^(?:の(?:箱|瓶|びん|缶|袋|財布|ペットボトル|容器|皿|コップ)|っぽ)/.test(at.ahead) ? read(at, 'から', '=empty') : null),
  玉: ({ said }) => (/[一二三四五六七八九十百千万0-9０-９]円$/.test(said) ? { means: '=coin' } : null),
  かも知れない: () => ({ means: '=might; maybe' }),
  // 必要ない: said straight after its noun, ない is "not", not "nonexistent"
  無い: ({ before, piece }) => (before?.kind === 'word' && piece.text.startsWith('な') ? { means: '=not; none' } : null),
  // 手伝ってやる: do it for someone
  遣る: ({ before }) => (before && /[てで]$/.test(before.text) ? { means: '=to do (it) for someone' } : null),
  弾: ({ said, ahead }) => (/銃/.test(said) || /^を(?:込|こめ|撃|装)/.test(ahead) ? { means: '=bullet' } : null),
  明ける: ({ said }) => (/夜が$/.test(said) ? { means: '=to dawn; to become light' } : null),
  通う: (at) => (/(?:車|人|バス|電車|トラック)(?:が|は|も)?(?:たくさん|多く|よく|全然)?$/.test(at.said) ? read(at, 'とおる', 'to go by') : null),
  // 夜の公園は人気がない: nobody about, likely; a singer with 人気がない is not popular
  人気: (at) => (/^が?な/.test(at.ahead) && /(?:公園|道|通り|夜|森|路地)/.test(at.said) ? read(at, 'ひとけ', '=sign of people', true) : null),
  かく: ({ said }) => (/汗を$/.test(said) ? { means: '=to perspire (sweat)' } : null),
  大事: ({ steps }) => (/に: adverb/.test(steps) ? { means: '=carefully' } : null),
  本当: ({ steps }) => (/に: adverb/.test(steps) ? { means: '=really' } : null),
  昔: () => ({ means: '=long ago' }),
  // 教えて: asked to tell; a language or a subject is taught.
  教える: ({ pieces, i, piece }) =>
    !pieces.slice(0, i).some((p) => /(?:語|勉強|料理|数学|歌)$/.test(p.text)) && (piece.match.steps.join() === 'て-form' || piece.match.steps.some((s) => /^(?:てもらう|てくれる|てください)/.test(s))) ? { means: '=to tell' } : null,
  帰る: ({ pieces, i }) => (pieces.slice(0, i).some((p) => p.kind === 'grammar' && /^(?:に|へ|まで)$/.test(p.text)) ? null : { means: '=to go home' }),
  聞こえる: ({ pieces, i }) => (/(?:に|ように|く|と)$/.test(pieces[i - 1]?.text ?? '') ? { means: '=to sound' } : { means: '=can hear' }),
  読み方: () => ({ means: '=how to read' }),
  // 君のせい: someone's fault
  せい: ({ before }) => (before?.text === 'の' ? { means: '=fault' } : null),
  彼の人: () => ({ means: '=that person' }),
  勤め: () => ({ means: '=job' }),
  相手: () => ({ means: '=other person' }),
  回: ({ piece }) => (piece.match.word.reading === 'かい' ? { means: '=times' } : null),
  以上: ({ said }) => (AMOUNT.test(said) ? { means: '=or more' } : null),
  以下: ({ said }) => (AMOUNT.test(said) ? { means: '=or less' } : null),
  部長: () => ({ means: '=department head' }),
  まさか: () => ({ means: '=no way' }),
  到底: () => ({ means: '=(not) at all' }),
  何も: ({ ahead }) => (/ない|ません|なかった/.test(ahead) ? { means: '=nothing' } : null),
  頑張る: () => ({ means: '=to do one’s best' }),
  知らせる: () => ({ means: '=to let … know' }),
  起こす: ({ said }) => (/(?:事|こと|問題|事故|騒ぎ|行動)を$/.test(said) ? { means: '=to cause' } : null),
  // 十分かかる, 歩いて十分: minutes, not "enough"
  十分: (at) => (/^(?:かか|掛か)/.test(at.ahead) && /(?:まで|歩いて|なら|で|あと)$/.test(at.said) ? read(at, 'じゅっぷん', '=ten minutes') : null),
  // 後で電話する: "later"; 仕事の後で is "after"
  後: ({ ahead, said, piece }) => (piece.match.word.reading === 'あと' && /^で/.test(ahead) && !/(?:の|た|だ)$/.test(said) ? { means: 'later' } : null),
  でしょう: () => ({ means: '=probably; right?' }),
  でしょうか: () => ({ means: '=I wonder …? (polite)' }),
  // 好きなんだ: explaining. なんだ、君か is another word's job.
  なんだ: ({ before }) => (before && before.kind !== 'punctuation' ? { means: '=the thing is …' } : null),
  仕方なく: () => ({ means: '=reluctantly' }),
  マジ: ({ steps }) => (/で/.test(steps) ? { means: '=seriously' } : null),
  ね: ({ piece, before }) => (!before && /^ね[えぇ]/.test(piece.text) ? { means: '=hey' } : null),
  なんか: ({ before }) => (before?.kind === 'word' ? { means: '=the likes of' } : before ? null : { means: '=somehow; like' }),
  // なんだ、君か: surprise, not the explaining なのだ.
  なのだ: (at) => {
    if (!/^なん(?:だ|です)$/.test(at.piece.text)) return null;
    // なんだ、君か is surprise; 好きなんだ explains
    if (!at.before) return at.after?.kind === 'punctuation' ? (read(at, 'なんだ', '=what; oh') ?? { means: '=what; oh' }) : null;
    return { means: '=the thing is …' };
  },
  仕方ない: ({ steps }) => (/Adverb/.test(steps) ? { means: '=reluctantly' } : null),
  好き: ({ piece }) => (piece.match.word.reading === 'すき' ? { means: '=like' } : null),
  嫌い: ({ piece }) => (piece.match.word.reading === 'きらい' ? { means: '=dislike' } : null),
  邪魔: ({ before, steps }) => (before?.text === 'お' && /Past/.test(steps) ? { means: '=to bother (you)' } : null),
  別: ({ steps }) => (/に: adverb/.test(steps) ? { means: '=not especially' } : null),
  // できるわけない, そんなわけない: no way, not "easy"
  わけない: ({ before }) => (before ? { means: '=no way (that …)' } : null),
  訳ない: ({ before, piece }) => (before && /^わけ/.test(piece.text) ? { means: '=no way (that …)' } : null),
  お決まり: ({ ahead }) => (/^ですか/.test(ahead) ? { means: '=decided' } : null),
  代わる: ({ said }) => (/電話$/.test(said) ? { means: '=to take over (the phone)' } : null),
  様に: ({ before }) => (before?.text.endsWith('ない') ? { means: '=so that' } : null),
  先: ({ said }) => (/(?:ここ|これ|そこ|それ)から$/.test(said) ? { means: '=beyond (this point)' } : null),
  先に: () => ({ means: '=first; before that' }),
  気: ({ before }) => (before?.kind === 'word' && isPredicate(before) ? { means: '=intention (to)' } : null),
  正直: ({ before, after }) => (!before && after?.kind === 'punctuation' ? { means: '=honestly' } : null),
  // おかえり alone is the greeting, not "a return"
  お帰り: ({ before, after }) => (!before && (!after || after.kind === 'punctuation') ? { means: '=welcome back' } : null),
  // 行けません written with 行: can't go, not "must not"
  行けません: ({ piece }) => {
    const match = /^行/.test(piece.text) ? candidates(piece).find((m) => m.word.word === '行く') : undefined;
    if (match) return { means: 'to go', match };
    return /^行/.test(piece.text) ? { means: '=can’t go' } : null;
  },
  下手: ({ piece }) => (piece.match.word.reading === 'へた' ? { means: '=bad at; unskillful' } : null),
};

/** よかったら、よければ at the head of a sentence: an offer, not "if it is good". */
const ifYouLike = ({ piece, before }: Place): Ruling | null => (!before && /^(?:よかったら|よければ|良かったら|良ければ)$/.test(piece.text) ? { means: '=all right with you' } : null);

/** The ruling that takes the word read as `reading` from the words that fit the same letters; none when it is not there. */
function read({ piece }: Place, reading: string, means: string, doubted = false): Ruling | null {
  const match = candidates(piece).find((m) => m.word.reading === reading && m.steps.length === piece.match.steps.length);
  return match ? { means, match, ...(doubted ? { doubted: true as const } : {}) } : null;
}

/**
 * ついてくる, ついていく, ついてって: someone follows, but 自信がついてきた is gained and おまけがついてくる comes with something. The
 * word of its own (ついて行く) where it is among those that fit, else 付く, never 吐く.
 */
const GAINED = new Set('自信 力 実力 体力 筋肉 筋力 学力 知識 知恵 色 味 癖 くせ 傷 差 目処 めど 勢い 火 電気 明かり 灯り'.split(' '));
const COMES_WITH = new Set('おまけ オマケ 特典 景品 付録 保証 サラダ スープ 飲み物 ドリンク デザート'.split(' '));
function following(place: Place): Ruling | null {
  const { piece, args } = place;
  const own = (m: WordMatch) => /^(?:ついて行く|付いてくる|ついて来る)$/.test(m.word.word);
  const { steps } = piece.match;
  const attached = /^(?:つ|付)いて/.test(piece.text) && piece.match.word.reading === 'つく' && steps[0] === 'て-form' && /^(?:てく|ていく)/.test(steps[1] ?? '');
  if (!attached && !own(piece.match)) return null;
  const said = (words: ReadonlySet<string>) => args.some((a) => /^(?:が|も|は|)$/.test(a.link) && a.names.some((n) => words.has(n)));
  const attach = candidates(piece).find((m) => m.word.word === '付く' && m.word.reading === 'つく' && /^(?:てく|ていく)/.test(m.steps[1] ?? ''));
  if (said(GAINED)) return attach ? { means: '=to be gained', match: attach } : null;
  if (args.some((a) => a.link.startsWith('を') && !a.names.some((n) => /^(?:後|あと)$/.test(n)))) return null;
  const whole = candidates(piece).find(own);
  if (whole) return { means: said(COMES_WITH) ? 'to come with' : /^Potential/.test(whole.steps[0] ?? '') ? 'to keep up' : 'to follow', match: whole };
  return attach ? { means: 'to follow', match: attach } : null;
}

/** 嘘つくな, うそばかりついて: a lie is told with the を dropped or another particle in its place as well. */
function lying(place: Place): Ruling | null {
  const { piece, said } = place;
  if (!/^[つ吐]/.test(piece.text) || !/(?:嘘|うそ|ウソ)(?:を|は|も|ばかり|ばっかり|ばっか)?$/.test(said)) return null;
  const match = candidates(piece).find((m) => m.word.word === '吐く' && m.word.reading === 'つく');
  return match ? { means: 'to tell (a lie)', match } : null;
}

/** 聞く is "to ask" of a person (先生に) or a question (…か), when no thing listened to is there. */
function asking({ piece, args, before, steps, ahead }: Place): Ruling | null {
  if (/^(?:聞|き)いた(?:話|噂|うわさ|こと|ところ|とおり|通り|ニュース)/.test(piece.text + ahead)) return null;
  if (!/^[聞訊]|^き[かきくけこい]/.test(piece.text) || args.some((a) => a.link.startsWith('を'))) return null;
  const match = candidates(piece).find((m) => m.word.word === '聞く');
  if (!match) return null;
  const person = args.some((a) => /^に(?:も|は)?$/.test(a.link) && (living(a) || a.names.some((n) => /(?:員|官|者|師|長)$/.test(n))));
  return before?.text === 'と' ? null : person || /か$/.test(before?.text ?? '') ? { means: person && /Past|past/.test(steps) ? '=to ask; to hear (from)' : 'to ask', match } : null;
}

/** A count and its counter: 二杯 is two cupfuls, not two sake cups. */
function counted({ piece, before }: Place): Ruling | null {
  if (!before || before.kind === 'punctuation' || !/^[\p{N}一二三四五六七八九十百千万何数]+$/u.test(before.text) || before.start + before.text.length !== piece.start) return null;
  if (/^[日分月人年度時]$/.test(piece.text) || (piece.text === '色' && before.text === '何')) return null;
  for (const match of candidates(piece)) {
    const at = match.steps.length === 0 ? asGiven(match.word.senses).findIndex((s) => s.pos.includes('ctr')) : -1;
    if (at >= 0) return { means: at, match };
  }
  return null;
}

/** 四日 is the fourth of the month, and with these four days. */
function daysLong({ piece, ahead }: Place): Ruling | null {
  if (!/^[二三四五六七八九十]日$/.test(piece.text) || !/^(?:間|後|前|ほど|くらい|ぐらい|以上|目|かか|も)/.test(ahead)) return null;
  const at = asGiven(piece.match.word.senses).findIndex((s) => s.glosses.some((g) => /days$/.test(g)));
  return at < 0 ? null : { means: at };
}

/** 何 is なん before です, だ, の, と and a counter, else なに. */
function readWhat(piece: WordPiece, said: string, ahead: string): Piece {
  const reading = /^(?:に|な[いくけ])/.test(ahead) ? 'なに' : nanReading(said, ahead);
  // before a noun it may be a counter's (何曲): only a particle after it says なに
  if (piece.match.word.reading === reading || (reading === 'なに' && !/^(?:[をがもかにへ]|$)/.test(ahead))) return piece;
  const match = piece.alternatives.find((m) => m.word.word === '何' && m.word.reading === reading && m.steps.length === 0);
  return match ? settle(piece, { means: 'what', match }) : piece;
}

/** The dictionary's noun for a kana piece: はしを渡る is 橋, はしで食べる 箸; かみを is no form of かむ. */
function nounOf(pieces: readonly Piece[], i: number): Piece {
  const [piece, link, verb] = [pieces[i], pieces[i + 1], pieces[i + 2]];
  if (!isWord(piece) || piece.settled || !/^[ぁ-ゖ]+$/.test(piece.text) || link?.kind !== 'grammar' || !/^[をがでにはも]$/.test(link.text)) return piece;
  const noun = isWord(verb) ? nounBefore(piece.text, verb.match.word.word) : undefined;
  const plain = candidates(piece).filter((m) => m.steps.length === 0);
  const said = noun === undefined ? undefined : plain.find((m) => m.word.word === noun);
  if (said) return settle(piece, { means: 0, match: said, named: true });
  const stem = piece.match.steps.at(-1) === 'ます-stem' && /^[をが]$/.test(link.text);
  const best = stem ? plain.find((m) => m.word.common !== false && m.word.conjugation === null) : undefined;
  return best ? { ...piece, match: best, furigana: surfaceFurigana(best.word, piece.text), alternatives: candidates(piece).filter((m) => m !== best) } : piece;
}

const ALL_KANJI = /^[\p{Script=Han}々]+$/u;
/** 葛西さん cut as 葛 + 西: single kanji in a row before さん are a name nobody here can read. */
function joinUnreadNames(pieces: readonly Piece[]): Piece[] {
  const out: Piece[] = [];
  for (const piece of pieces) {
    if (/^(?:さん|くん|ちゃん|様|氏)$/.test(piece.text)) {
      let from = out.length;
      const single = (p: Piece | undefined): boolean => !!p && ALL_KANJI.test(p.text) && ((isWord(p) && p.text.length === 1 && p.match.steps.length === 0) || (p.kind === 'unknown' && !p.name));
      while (single(out[from - 1])) from--;
      const run = out.slice(from);
      const text = run.map((p) => p.text).join('');
      const counted = from > 0 && NUMERAL.test(out[from - 1].text);
      if (!counted && run.length >= 2 && text.length <= 4 && !NUMERAL.test(text[0]) && !/[屋達方]$/.test(text)) out.splice(from, run.length, { kind: 'unknown', text, start: run[0].start, furigana: [{ text }], name: { readings: [], kinds: [] } });
    }
    out.push(piece);
  }
  return out;
}

/** 森さん, 石川先生: a common family name before an honorific is the person. */
function named(pieces: readonly Piece[], i: number): Piece | null {
  const [piece, after] = [pieces[i], pieces[i + 1]];
  if (!isWord(piece) || piece.match.steps.length > 0 || !after || after.kind === 'punctuation' || !HONORIFIC.test(after.text)) return null;
  const name = commonName(piece.text);
  return name ? { kind: 'unknown', text: piece.text, start: piece.start, furigana: [{ text: piece.text, reading: name.readings[0] }], name } : null;
}

/** The pieces with the word and the meaning the words around them say. */
export function settleWords(pieces: readonly Piece[]): Piece[] {
  const joined = joinUnreadNames(pieces);
  const people = joined.map((_, i) => named(joined, i) ?? nounOf(joined, i));
  let said = '';
  const text = people.map((p) => p.text).join('');
  const settled = people.map((piece, i, all) => {
    const before = said;
    said += piece.text;
    if (!isWord(piece)) return piece;
    const rest = text.slice(said.length);
    if (piece.text === '何') return readWhat(piece, before, rest);
    const place: Place = { pieces: all, i, piece, args: argsOf(all, i), before: all[i - 1], after: all[i + 1], ahead: rest.split(/[、。！？!?\s]/)[0], said: before, steps: stepsOf(piece) };
    const ruling = ruled(place);
    return ruling ? settle(piece, ruling) : piece;
  });
  return settleEndings(settleNumbers(settled));
}

function ruled(place: Place): Ruling | null {
  const { piece, args } = place;
  const count = counted(place) ?? daysLong(place);
  if (count) return count;
  const readings = new Set(candidates(piece).map((m) => m.word.reading));
  let subject = false;
  for (const arg of args) {
    // 彼女はたいしたこともなく: the nearer noun is what it is said of
    // 金|物を: the first half of a noun in two pieces is not what the word is said of
    if (arg.link === '' && arg.noun && args.some((a) => a.noun && a.noun !== arg.noun && a.noun.start === arg.noun!.start + arg.noun!.text.length && a.link !== '')) continue;
    // 時計は五分遅れている: a length of time is no subject
    if (/^(?:が|は|も|)$/.test(arg.link) && !(arg.link === '' && arg.names.some((n) => TIMES_BEFORE.test(n) || NUMERAL.test(n)))) {
      if (subject && arg.link !== '') continue;
      subject = true;
    }
    let best: Ruling | undefined;
    for (const reading of readings) {
      let match: WordMatch | undefined;
      const hit = meansWith(arg.names, arg.link, reading, (said) => {
        match = candidates(piece).find((m) => m.word.reading === said.reading && m.word.word === said.word && m.steps.length <= piece.match.steps.length);
        return match !== undefined;
      });
      // かなえられた is 叶える, not a form of a form of 叶う
      if (hit && match && (!best?.match || match.steps.length < best.match.steps.length)) best = { means: hit.means, match, named: true };
    }
    if (best) return best;
  }
  // 重い病気: of the noun it describes, unless it has a subject of its own (背が高い人)
  const { after, steps } = place;
  if (steps === '' && isWord(after) && !isPredicate(after) && piece.match.word.conjugation?.startsWith('adj') && !args.some((a) => a.link === 'が')) {
    const hit = meansWith([after.text, after.match.word.word], 'が', piece.match.word.reading, (said) => said.word === piece.match.word.word);
    if (hit) return { means: hit.means };
  }
  const rule = Object.hasOwn(RULES, piece.match.word.word) ? RULES[piece.match.word.word] : undefined;
  return lying(place) ?? following(place) ?? rule?.(place) ?? asAdjective(place) ?? asking(place);
}
