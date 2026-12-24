import { surfaceFurigana, type Piece, type WordMatch } from './sentence';

/**
 * Words written the same, in a song line (docs/songs.md 11.10): 風 as ふり "swing" and 日 as にち "Sunday" came out of the
 * breakdown's context where かぜ and ひ are meant. For a word sung as the dictionary has it, one that is far more common and
 * spelled just so takes its place; the other stays among the alternatives. Pure.
 */

/** This many times as common in everyday sentences, and at least this common. */
const TIMES = 5;
const ENOUGH = 20;
/** 涙の分だけ: ぶん, though ふん "minute" is the commoner word. */
const LEAVE = new Set(['分']);
/** How these are sung, whatever the everyday sentences count: この日, 抱いて, 止まった, 時を止めて. */
const SUNG: Readonly<Record<string, string>> = { 日: 'ひ', 抱く: 'だく', 止まる: 'とまる', 止める: 'とめる', 風: 'かぜ', 時: 'とき' };
/** その時まで is とき; 非常時, after a noun, is じ. */
const afterNoun = (before: Piece | undefined): boolean => before?.kind === 'word' && before.match.steps.length === 0 && /\p{Script=Han}$/u.test(before.text);
/** 君型, ハート型: "-shaped" is said がた, which the dictionary has only as かた. */
const SHAPED = /^(?:ハート|星|花|月|三日月|君|きみ|キミ|雫|翼|ドーナツ)$/;
/** 夢を抱く is いだく. */
const FELT = /^(?:夢|希望|憧れ|想い|思い|疑問)$/;
const NUMBER = /[\p{N}一二三四五六七八九十百千万何数幾]$/u;

const PICKED = new WeakSet<Piece>();
/** Was this piece's word chosen over the breakdown's by a rule? Then it is not in doubt for having rivals. */
export const pickedByReading = (piece: Piece): boolean => PICKED.has(piece);

/** The piece with another of its readings; the one it had stays among the alternatives. */
export function taking(piece: Piece, match: WordMatch | undefined): Piece {
  if (piece.kind !== 'word' || piece.settled || !match || match === piece.match) return piece;
  const made = { ...piece, match, furigana: surfaceFurigana(match.word, piece.text), alternatives: [piece.match, ...piece.alternatives.filter((m) => m !== match)] };
  PICKED.add(made);
  return made;
}

/** 届けたい is 届ける + たい, not 届く (can) + たい: "want to be able to" is not said this way. */
function plainWant(piece: Piece): Piece {
  if (piece.kind !== 'word') return piece;
  const { steps } = piece.match;
  if (!steps[0]?.startsWith('Potential') || steps[1] !== 'Want to') return piece;
  const plain = piece.alternatives.find((m) => m.steps[0] === 'Want to');
  return taking(piece, plain);
}

/** ビート is the music's, but the vegetable where the line is about food. */
const BEAT = 285786599;
const FOOD = /食|調理|料理|野菜|サラダ|畑|人参/;
const musical = (piece: Piece, all: readonly Piece[]): Piece =>
  piece.kind === 'word' && piece.text === 'ビート' && !all.some((p) => FOOD.test(p.text)) ? taking(piece, piece.alternatives.find((m) => m.word.id === BEAT)) : piece;
const KANA = /^[ぁ-ゖァ-ヺー]+$/;
/** The words of a kana piece whose dictionary form is this one: できる is 出来る, not する + can; ない is 無い, not ある + not. */
const KANA_IS: Readonly<Record<string, string>> = { する: '出来る', 有る: '無い' };
const hasStem = (m: WordMatch): boolean => m.steps.length === 1 && m.steps[0] === 'ます-stem';
/** Verbs with a meaning of their own after another verb's stem: 〜合う "each other", 〜続ける "to keep on". */
const AFTER_STEM = new Set(['合う', '続ける', '始める', '終える', '過ぎる', '出す', '切る', '切れる']);
/** Is this word one that helps the verb right before it: 紡ぎ + あう, 輝き + だす? */
export const helpsVerb = (piece: Piece, before: Piece | undefined): boolean =>
  piece.kind === 'word' && before?.kind === 'word' && joins(before, piece) && hasStem(before.match) && AFTER_STEM.has(piece.match.word.word);

/** Verbs of their own that look like the "can" or passive of another: 照れる is no "can shine", 弾ける no "can play". */
const OWN_VERB = new Set(['照れる', '弾ける', '浮かれる', 'やられる', '振られる', '解ける', '届ける']);
/** What someone waves, when 振られる is not "to be turned down". */
const WAVED = /^(?:手|旗|尻尾)$/;
/**
 * 並べた is 並べる "to line up", not "could stand in line"; 叶えて is "grant", not "can come true". A verb that takes an object
 * and looks like the "can" of one that takes none is meant in the forms "can" hardly has, or when its object stands there.
 */
function ownVerb(piece: Piece, before: Piece | undefined, noun: Piece | undefined): Piece {
  if (piece.kind !== 'word' || !/^(?:Potential|Passive)/.test(piece.match.steps[0] ?? '')) return piece;
  const now = piece.match;
  const pos = now.word.senses[0]?.pos ?? [];
  const takesNone = pos.includes('vi') && !pos.includes('vt');
  const plain = now.steps.length === 1 || /^(?:Negative|ず)/.test(now.steps[1]);
  const own = piece.alternatives.find(
    (m) => m.word.conjugation === 'v1' && m.steps.length === now.steps.length - 1 && (OWN_VERB.has(m.word.word) || (takesNone && m.word.senses[0]?.pos.includes('vt') === true && /\p{Script=Han}/u.test(m.word.word) && (!plain || before?.text === 'を'))),
  );
  if (!own || (own.word.word === '振られる' && WAVED.test(noun?.text ?? ''))) return piece;
  return taking(piece, own);
}

/** つく after these is 吐く: 嘘をつく, ため息をつく. Else it is 付く (手につかない). */
const BREATHED = /^(?:嘘|うそ|ウソ|ため息|溜息|溜め息|息|悪態)$/;
function attachedOrBreathed(piece: Piece, before: Piece | undefined, noun: Piece | undefined): Piece {
  if (piece.kind !== 'word' || !/^つ[かきくけこい]/.test(piece.text)) return piece;
  const breathed = BREATHED.test(before?.text ?? '') || BREATHED.test(noun?.text ?? '');
  const wanted = breathed ? '吐く' : piece.match.word.word === '吐く' ? '付く' : null;
  if (!wanted || piece.match.word.word === wanted) return piece;
  return taking(piece, piece.alternatives.find((m) => m.word.word === wanted));
}
/** とる in kana is 摂る only of food and sleep; of a picture it is 撮る. */
const EATEN = /^(?:食事|朝食|昼食|夕食|朝ごはん|昼ごはん|晩ごはん|ごはん|ご飯|栄養|ビタミン|水分|睡眠|休養)$/;
const FILMED = /^(?:写真|動画|映像|ビデオ)$/;
function takenOrFilmed(piece: Piece, before: Piece | undefined, noun: Piece | undefined): Piece {
  if (piece.kind !== 'word' || !/^と[らりるれろっ]/.test(piece.text)) return piece;
  const said = (list: RegExp): boolean => list.test(before?.text ?? '') || list.test(noun?.text ?? '');
  const wanted = said(FILMED) ? '撮る' : piece.match.word.word === '摂る' && !said(EATEN) ? '取る' : null;
  if (!wanted || piece.match.word.word === wanted || ![piece.match, ...piece.alternatives].some((m) => m.word.word === '取る')) return piece;
  return taking(piece, piece.alternatives.find((m) => m.word.word === wanted && m.steps.length === piece.match.steps.length));
}
const joins = (a: Piece, b: Piece | undefined): boolean => b !== undefined && a.start + a.text.length === b.start;

/** A word in kana that the dictionary spells in several ways: つぎ is 次, not 注ぎ; すき is 好き, not a spade. */
function kanaWord(piece: Piece, before: Piece | undefined, after: Piece | undefined): Piece {
  if (piece.kind !== 'word') return piece;
  const now = piece.match;
  // 紡ぎあう, 伝えきれず: the verb's stem, not the noun or a command
  if (after?.kind === 'word' && joins(piece, after) && (now.steps[0] === 'Command' || (now.steps.length === 0 && AFTER_STEM.has(after.match.word.word)))) {
    const stem = piece.alternatives.find(hasStem);
    if (stem) return taking(piece, stem);
  }
  if (!KANA.test(piece.text)) return piece;
  // 休まずにいれる: can be, not "to be needed"
  if (now.word.word === '要る' && /^(?:Potential|Passive)/.test(now.steps[0] ?? '')) return taking(piece, piece.alternatives.find((m) => m.word.word === 'いる' && m.steps.length === now.steps.length));
  // 距離とっても: 取っても, not とても "very"
  if (piece.text === 'とっても' && (before?.text === '距離' || before?.text === 'を')) return taking(piece, piece.alternatives.find((m) => m.word.word === '取る'));
  if (piece.text.startsWith('なくな')) return taking(piece, piece.alternatives.find((m) => m.word.word === '無くなる'));
  // 目と目あった: eyes meet
  if (before?.text === '目' && /^あ[っいうわえお]/.test(piece.text)) return taking(piece, piece.alternatives.find((m) => m.word.word === '合う'));
  if (piece.text.startsWith('でき') || piece.text.startsWith('な')) {
    const own = KANA_IS[now.word.word];
    if (own && /^(?:Potential|Negative)/.test(now.steps[0] ?? '')) return taking(piece, piece.alternatives.find((m) => m.word.word === own));
  }
  // そう at the head of a phrase is "that way", not "it seems"
  if (piece.text === 'そう' && (!before || before.kind === 'punctuation')) return taking(piece, piece.alternatives.find((m) => m.word.senses[0]?.pos.includes('adv')));
  // きり "only" and たび "every time" are common words themselves
  if (now.word.usage >= ENOUGH || (now.word.common !== false && now.steps.length === 0)) return piece;
  return taking(
    piece,
    piece.alternatives
      .filter((m) => m.steps.length === 0 && m.word.reading === piece.text && m.word.common !== false && m.word.usage >= Math.max(ENOUGH, TIMES * now.word.usage))
      .sort((a, b) => b.word.usage - a.word.usage)[0],
  );
}

export function settleReadings(pieces: readonly Piece[]): Piece[] {
  return pieces.map(plainWant).map((piece, i, all) => takenOrFilmed(musical(piece, all), all[i - 1], all[i - 2])).map((piece, i, all) => attachedOrBreathed(ownVerb(kanaWord(piece, all[i - 1], all[i + 1]), all[i - 1], all[i - 2]), all[i - 1], all[i - 2])).map((piece, i) => {
    if (piece.kind !== 'word' || LEAVE.has(piece.text) || NUMBER.test(pieces[i - 1]?.text ?? '') || !/\p{Script=Han}/u.test(piece.text)) return piece;
    const now = piece.match;
    if (piece.text === '型' && SHAPED.test(pieces[i - 1]?.text ?? '')) return { ...piece, furigana: [{ text: '型', reading: 'がた' }] };
    if (piece.text === '時' && afterNoun(pieces[i - 1])) return piece;
    const sung = now.word.word === '抱く' && FELT.test(pieces[i - 2]?.text ?? '') ? undefined : SUNG[now.word.word];
    if (sung && now.word.reading === sung) return piece;
    const better =
      piece.alternatives.find((m) => sung !== undefined && m.word.word === now.word.word && m.word.reading === sung) ??
      piece.alternatives
        .filter((m) => m.steps.length === now.steps.length && m.word.word !== '' && m.word.common !== false && m.word.usage >= ENOUGH)
        .filter((m) => (m.steps.length > 0 ? m.word.word === now.word.word : m.word.word === piece.text))
        .filter((m) => now.word.common === false || m.word.usage >= TIMES * now.word.usage)
        .sort((a, b) => b.word.usage - a.word.usage)[0];
    return taking(piece, better);
  });
}
