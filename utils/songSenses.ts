import type { Word } from '@/types/kanji';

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
  /** Something from here to the end of the phrase says no. */
  no: boolean;
  piece: Piece;
}
/** The number of a meaning, or the gloss to begin with; undefined: the dictionary's first. */
type Pick = number | string | undefined;

const steps = (piece: Piece | undefined): string => (piece?.kind === 'word' ? piece.match.steps.join(' ') : '');
const has = (list: string, text: string): boolean => list.split(' ').includes(text);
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
  役: 2,
  受け止める: 1,
  甘える: 1,
  付く: 0,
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
};

const FEELING = '気持ち 想い 思い 感情 本音 本気 愛 苦しみ 悲しみ 痛み 言葉 全て すべて';
const BY_PLACE: Readonly<Record<string, (place: Place) => Pick>> = {
  振り: ({ piece }) => (piece.kind === 'word' && (piece.match.steps.length > 0 || piece.match.word.reading === 'ぶり') ? 0 : 2),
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
  // ひとりじゃない: "not alone", not "not one person"
  一人: ({ ahead }) => (/^.{1,3}?(?:じゃ|では|で|に(?!は)|きり|ぼっち)/.test(ahead) ? 'alone' : undefined),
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
  流す: ({ noun }) => (has('涙 ナミダ なみだ 血', noun) ? 'to shed (blood, tears)' : has('音楽 曲 歌', noun) ? 3 : 0),
  ちらちら: ({ ahead, noun }) => (/雪|花|舞/.test(ahead + noun) ? 0 : 3),
  じりじり: ({ ahead }) => (/焦|焼|太陽/.test(ahead) ? 2 : 0),
  上げる: ({ piece, noun }) => (KANA.test(piece.text) && !has('手 声 顔 腕 音 温度 速度 テンション スピード ボリューム', noun) ? 4 : undefined),
  // the dictionary database keeps six meanings a word; these are its later ones
  掛ける: ({ noun }) => (has('魔法 呪文 呪い おまじない', noun) ? '=to put (a spell) on' : noun === '電話' ? 3 : has('時間 命', noun) ? 4 : noun === '眼鏡' ? 2 : undefined),
  掛かる: ({ noun }) => (has('魔法 呪文 呪い おまじない', noun) ? '=to come under (a spell)' : has('虹 橋 月 霧 雲 靄 カーテン', noun) ? 1 : undefined),
  出る: ({ noun }) => (has('涙 ナミダ 元気 声 勇気 月 星 太陽 虹 答え 言葉 芽', noun) ? 4 : undefined),
  出す: ({ noun }) => (has('勇気 元気 力 答え', noun) ? 1 : noun === '声' ? 5 : undefined),
  向かう: ({ link }) => (link === 'へ' || link === 'へと' || link === 'と' ? 1 : undefined),
  一杯: ({ noun, link }) => (has('胸 頭 心 お腹 おなか 腹 両手 手 元気', noun) && link !== 'に' ? 2 : 4),
  もう: ({ ahead, no }) => (/^もう(?:一|1|１|少し|すこし|ちょっと|ひと|いち|いっ)/.test(ahead) ? 2 : /^もうすぐ/.test(ahead) ? 1 : no ? '(not) any more' : 0),
  中々: ({ no }) => (no ? 1 : 0),
  様に: ({ before, ahead }) => (/(?:Negative|Potential|ず|ん: not)/.test(steps(before)) || (before?.kind === 'word' && /^(?:出来る|見える|聞こえる)$/.test(before.match.word.word)) ? 1 : /祈|願/.test(ahead) ? 3 : 0),
  針: ({ noun }) => (has('時計', noun) ? 3 : undefined),
  // 橋ができる, ここに出来た店
  出来る: ({ noun, link }) => (has('橋 虹 穴 店 列 影 傷 友達 恋人 仲間 道', noun) ? 2 : link === 'に' && has('ここ そこ 街 町 駅 コーナー 隣 近く 心 胸', noun) ? 3 : undefined),
  限り: ({ before }) => (before?.kind === 'word' && before.match.word.conjugation !== null ? 3 : 0),
  外れ: ({ noun, link }) => (noun !== '' && link === '' ? 1 : 0),
  外れる: ({ noun }) => (has('予想 予報 予感 期待', noun) ? 1 : undefined),
  好き: ({ piece, ahead }) => (piece.text === '好きに' && /^好きに(?:し|さ|す|や)/.test(ahead) ? 3 : undefined),
  いい加減: ({ last }) => (last?.text === 'もう' ? 2 : 0),
  負う: ({ noun }) => (has('傷 怪我 痛み', noun) ? 2 : has('責任 罪', noun) ? 1 : 0),
  何とか: ({ noun, before }) => (noun === '' && before?.text !== '、' ? 1 : 0),
  しかない: ({ before }) => (before?.kind === 'word' && !/^v/.test(before.match.word.conjugation ?? '') ? 1 : 0),
  吐く: ({ noun }) => (has('嘘 うそ ウソ', noun) ? 1 : 0),
  ね: ({ before }) => (!before || before.kind === 'punctuation' ? 1 : 0),
  言う: ({ ahead }) => (/^(?:いう|言う)(?:の|名)/.test(ahead) ? undefined : 0),
  乗る: ({ noun }) => (has('波 リズム 風 流れ ビート', noun) ? 'to go with' : undefined),
};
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
  while (isAdverb(pieces[at]) && pieces[at - 1]?.kind === 'grammar') {
    at--;
    skipSpace();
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
  return { noun, link, before: pieces[i - 1], last, ahead: phrase.map((p) => p.text).join(''), no: phrase.some(isNo), piece: pieces[i] };
}

/** The meaning of the word at `i` as sung; `settled` when the line says so, and the translation need not be asked. */
export function sungMeaning(pieces: readonly Piece[], i: number): { text: string; settled: boolean } | null {
  const piece = pieces[i];
  if (piece.kind !== 'word') return null;
  const { word } = piece.match;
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
  const text = meaningAt(word, pick);
  return text ? { text, settled: pick !== undefined } : null;
}

function meaningAt(word: Word, pick: Pick): string {
  if (typeof pick === 'string') {
    const sense = word.senses.find((s) => s.glosses.some((g) => g.startsWith(pick)));
    if (sense) {
      const first = sense.glosses.find((g) => g.startsWith(pick)) ?? pick;
      return shortGloss([first, ...sense.glosses.filter((g) => g !== first)]);
    }
  }
  const glosses = ((typeof pick === 'number' ? word.senses[pick] : undefined) ?? word.senses[0])?.glosses ?? [];
  return glosses.length > 0 ? shortGloss(glosses) : shortGloss([word.meaning]);
}
