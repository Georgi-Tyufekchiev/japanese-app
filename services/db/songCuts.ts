import type { Word, WordRow } from '@/types/kanji';
import { deinflect, matchesConjugation } from '@/utils/deinflect';
import { GRAMMAR_BY_TEXT } from '@/utils/grammar';
import { surfaceFurigana, type Piece } from '@/utils/sentence';

import { spellingFurigana } from './breakdown';
import { getDatabase } from './connection';
import { toWord } from './queries';

/**
 * Words of a song line that the breakdown cuts where nobody sings a cut, or takes for another word (docs/songs.md 11.10):
 * ひとり + が as a moth, 傷 + も as "let's hurt", 二歩 as two chess pawns. Every entry was heard wrong in a real line. An entry
 * that is not in the dictionary leaves the line as it was.
 */

/** A word by its spelling and reading in the dictionary; `read` is how the text is read when the dictionary spells it otherwise. */
interface WordCut {
  text: string;
  word: string;
  reading: string;
  read?: string;
  steps?: string[];
  alternative?: Pick<WordCut, 'word' | 'reading' | 'steps'>;
}
/** A particle, a word, or something no dictionary has, which then has no meaning rather than a wrong one. */
type Cut = { text: string; grammar: string } | WordCut | { text: string; unknown: string };
interface Place {
  before: Piece | undefined;
  after: Piece | undefined;
}
interface Miscut {
  /** The pieces' texts; a pattern stands for every form of one word, whose cut then has the text ''. */
  from: readonly (string | RegExp)[];
  to: readonly Cut[];
  when?: (place: Place) => boolean;
}

const isGap = (piece: Piece | undefined): boolean => !piece || piece.kind === 'punctuation';
const atHead = ({ before }: Place): boolean => isGap(before);
const isPredicate = (piece: Piece | undefined): boolean => piece?.kind === 'word' && /^(?:v|adj-i|aux)/.test(piece.match.word.conjugation ?? '');
const word = (text: string, dictionary: string, reading: string, more: Pick<WordCut, 'read' | 'steps' | 'alternative'> = {}): WordCut => ({ text, word: dictionary, reading, ...more });
const say = (text: string): Cut => ({ text, grammar: text });

const MISCUT: readonly Miscut[] = [
  // The second ま belongs to まま. Keep a genuine まいる (参る) after a complete まま.
  { from: ['この', 'ま', 'まいる'], to: [word('この', 'この', 'この'), word('まま', 'まま', 'まま'), word('いる', 'いる', 'いる')] },
  // Without で, いれたら can also be 入れる with an omitted object. Keep both analyses.
  {
    from: ['この', 'ま', 'まいれたら'],
    to: [
      word('この', 'この', 'この'), word('まま', 'まま', 'まま'),
      word('いれたら', 'いる', 'いる', {
        steps: ['Potential (can)', 'たら: if / when'],
        alternative: { word: '入れる', reading: 'いれる', steps: ['たら: if / when'] },
      }),
    ],
  },
  { from: ['ショー', 'ウィンドウ'], to: [word('ショーウィンドウ', 'ショーウィンドウ', 'ショーウィンドウ')] },
  // あともう少し: もう only adds to あと there
  { from: ['もう', '少し'], to: [word('もう少し', 'もう少し', 'もうすこし')], when: ({ before }) => !/^(?:あと|後)$/.test(before?.text ?? '') },
  { from: ['身体', '中'], to: [word('身体中', '体中', 'からだじゅう', { read: 'からだじゅう' })] },
  { from: ['ひとり', 'きり'], to: [word('ひとりきり', '一人きり', 'ひとりきり')] },
  // the word is 色付ける, not what 色づく "can" do
  { from: ['色づける'], to: [word('色づける', '色付ける', 'いろづける', { read: 'いろづける', steps: [] })] },
  { from: ['ひとりが'], to: [word('ひとり', '一人', 'ひとり'), say('が')] },
  { from: ['な', 'にも', 'かも'], to: [word('なにもかも', '何もかも', 'なにもかも')] },
  { from: ['ふ', 'たり'], to: [word('ふたり', '二人', 'ふたり')] },
  { from: ['なんだか', 'ら'], to: [word('な', 'な', 'な'), say('んだ'), say('から')] },
  { from: ['やり', 'か', 'たで'], to: [word('やりかた', 'やり方', 'やりかた'), say('で')] },
  { from: ['いつ', 'の', 'ま', 'に'], to: [word('いつのまに', 'いつの間にか', 'いつのまにか')] },
  { from: ['魔', '法ってある'], to: [word('魔法', '魔法', 'まほう'), say('って'), word('ある', '有る', 'ある')] },
  { from: ['伏', 'しがちな'], to: [word('伏し', '伏す', 'ふす', { steps: ['ます-stem'] }), word('がちな', 'がち', 'がち', { steps: ['な: before a noun'] })] },
  { from: ['はね'], to: [say('は'), say('ね')], when: ({ before, after }) => before?.kind === 'word' && isGap(after) },
  { from: ['ホラ'], to: [word('ホラ', 'ほら', 'ほら')] },
  { from: ['いっか'], to: [word('いっか', 'いい', 'いい')] },
  { from: ['初めてって'], to: [word('初めて', '初めて', 'はじめて'), say('って')] },
  { from: ['人', '生って'], to: [word('人生', '人生', 'じんせい'), say('って')] },
  { from: ['傷も'], to: [word('傷', '傷', 'きず'), say('も')] },
  { from: ['あれれ'], to: [word('あれれ', 'あらら', 'あらら')] },
  { from: ['あれ', 'から'], to: [word('あれから', 'あれから', 'あれから')] },
  { from: ['ねえ'], to: [word('ねえ', 'ね', 'ね')], when: atHead },
  { from: ['あ', 'した'], to: [word('あした', '明日', 'あした')], when: ({ before, after }) => isGap(before) && after?.kind !== 'grammar' },
  { from: ['だい', 'すき'], to: [word('だいすき', '大好き', 'だいすき')] },
  { from: ['おい', 'で', 'よ'], to: [word('おいで', 'おいで', 'おいで'), say('よ')] },
  { from: ['可愛い', 'くて'], to: [word('可愛いくて', '可愛い', 'かわいい', { steps: ['て-form'] })] },
  { from: ['一つ', '残らず'], to: [word('一つ', '一つ', 'ひとつ'), word('残らず', '残らず', 'のこらず')] },
  { from: ['何', 'も', 'かも'], to: [word('何もかも', '何もかも', 'なにもかも')] },
  { from: ['かけがえ', 'の', 'ない'], to: [word('かけがえのない', 'かけがえのない', 'かけがえのない')] },
  { from: ['当て', 'に', 'ならない'], to: [word('当てにならない', 'あてにならない', 'あてにならない', { read: 'あてにならない' })] },
  { from: ['何', 'でもない'], to: [word('何でもない', 'なんでもない', 'なんでもない', { read: 'なんでもない' })] },
  { from: ['一味', '違う'], to: [word('一味違う', '一味違う', 'ひとあじちがう')] },
  { from: ['見渡す', '限り'], to: [word('見渡す限り', '見渡す限り', 'みわたすかぎり')] },
  { from: ['人', '知れず'], to: [word('人知れず', '人知れず', 'ひとしれず')] },
  { from: ['一', 'か', '八', 'か'], to: [word('一か八か', '一か八か', 'いちかばちか')] },
  { from: ['束', 'の', '間'], to: [word('束の間', '束の間', 'つかのま')] },
  { from: ['それ', 'なり'], to: [word('それなり', 'それなり', 'それなり')] },
  { from: ['思わず'], to: [word('思わず', '思わず', 'おもわず')], when: ({ before }) => before?.text !== 'を' },
  { from: ['勝手に'], to: [word('勝手に', '勝手に', 'かってに')] },
  { from: ['時', 'に'], to: [word('時に', '時に', 'ときに')], when: atHead },
  { from: ['せー', 'の'], to: [word('せーの', 'せえの', 'せえの')] },
  { from: ['位置', 'について'], to: [word('位置', '位置', 'いち'), say('に'), word('ついて', '着く', 'つく')] },
  { from: ['両', '手いっぱい'], to: [word('両手', '両手', 'りょうて'), word('いっぱい', '一杯', 'いっぱい')] },
  { from: ['引き', '寄せ合う'], to: [word('引き寄せ', '引き寄せる', 'ひきよせる', { steps: ['ます-stem'] }), word('合う', '合う', 'あう')] },
  { from: ['乘り', '越えて'], to: [word('乘り越えて', '乗り越える', 'のりこえる', { read: 'のりこえて', steps: ['て-form'] })] },
  { from: ['棲み', 'つく'], to: [word('棲みつく', '住み着く', 'すみつく', { read: 'すみつく', steps: [] })] },
  { from: ['近', '過ぎて'], to: [word('近過ぎて', '近い', 'ちかい', { read: 'ちかすぎて', steps: ['すぎる: too', 'て-form'] })] },
  { from: ['燻', 'んだ'], to: [word('燻んだ', 'くすむ', 'くすむ', { read: 'くすんだ', steps: ['Past'] })] },
  { from: ['止まん', 'なきゃ'], to: [word('止まんなきゃ', '止まる', 'とまる', { read: 'とまんなきゃ', steps: ['Negative', 'ば: if'] })] },
  { from: ['と', 'へ', 'こん', 'で'], to: [say('と'), word('へこんで', '凹む', 'へこむ')] },
  { from: ['こ', 'とできた'], to: [word('こと', '事', 'こと'), word('できた', '出来る', 'できる')] },
  { from: ['イマココ'], to: [word('イマ', '今', 'いま'), word('ココ', 'ここ', 'ここ')] },
  { from: ['スキ'], to: [word('スキ', '好き', 'すき')] },
  { from: ['ココ'], to: [word('ココ', 'ここ', 'ここ')] },
  { from: ['コト'], to: [word('コト', '事', 'こと')] },
  { from: ['トコ'], to: [word('トコ', '所', 'ところ')] },
  { from: ['ラク'], to: [word('ラク', '楽', 'らく')] },
  // not "can play (the piano)" and "can lurk"
  { from: [/^弾け/], to: [word('', '弾ける', 'はじける')] },
  { from: [/^潜め/], to: [word('', '潜める', 'ひそめる')] },
  { from: ['焦らされて'], to: [word('焦らされて', 'じらす', 'じらす', { read: 'じらされて', steps: ['Passive', 'て-form'] })] },
  { from: ['ピース'], to: [word('ピース', 'ピース', 'ピース')], when: ({ before }) => before?.text === 'の' },
  { from: ['重', '低音'], to: [word('重低音', '低音', 'ていおん', { read: 'じゅうていおん' })] },
  { from: ['二歩'], to: [word('二歩', '歩', 'ほ', { read: 'にほ', steps: [] })] },
  { from: ['十本'], to: [word('十本', '十本', 'じっぽん', { read: 'じゅっぽん' })] },
  { from: ['嫌気'], to: [word('嫌気', '嫌気', 'いやき', { read: 'いやけ' })] },
  { from: ['因', 'に'], to: [word('因に', '因みに', 'ちなみに', { read: 'ちなみに' })] },
  { from: ['恵', 'の'], to: [word('恵', '恵み', 'めぐみ', { read: 'めぐみ' }), say('の')] },
  { from: ['陽', 'の'], to: [word('陽', '日', 'ひ', { read: 'ひ' }), say('の')] },
  { from: ['度'], to: [word('度', '度', 'たび')], when: ({ before }) => isPredicate(before) },
  { from: ['分'], to: [word('分', '分', 'ぶん')], when: ({ before }) => isPredicate(before) },
  { from: ['いつ', 'しか'], to: [word('いつしか', 'いつしか', 'いつしか')] },
  { from: ['術'], to: [word('術', 'すべ', 'すべ', { read: 'すべ' })], when: ({ before }) => isPredicate(before) },
  { from: ['際'], to: [word('際', '際', 'きわ', { read: 'ぎわ' })], when: ({ before }) => before?.kind === 'word' && before.match.steps.at(-1) === 'ます-stem' },
  { from: ['街'], to: [word('街', '町', 'まち', { read: 'まち' })], when: ({ before }) => before?.kind !== 'word' },
  { from: ['通り'], to: [word('通り', '通り', 'どおり')], when: ({ before }) => before?.kind === 'word' && before.match.word.conjugation === null },
  { from: ['ところが'], to: [word('ところ', '所', 'ところ'), say('が')], when: ({ before }) => isPredicate(before) || before?.text === 'らしい' },
  { from: ['ポンポン'], to: [word('ポンポン', 'ぽんぽん', 'ぽんぽん')], when: ({ before }) => before?.text === '頭' },
  { from: ['や'], to: [say('や')], when: ({ before }) => before?.kind === 'word' },
  { from: ['の', 'だろう'], to: [say('の'), say('だろう')] },
  { from: ['悪', 'が', 'ったって'], to: [{ text: '悪がったって', unknown: 'わるがったって' }] },
  // 1人, 1歩, 3日 in the digits a lyric is typed in
  ...(['1', '１'] as const).flatMap((one): Miscut[] => [
    { from: [one, '人', 'きり'], to: [word(`${one}人きり`, '一人きり', 'ひとりきり', { read: 'ひとりきり' })] },
    { from: [one, '人'], to: [word(`${one}人`, '一人', 'ひとり', { read: 'ひとり' })] },
    { from: [one, '歩'], to: [word(`${one}歩`, '一歩', 'いっぽ', { read: 'いっぽ' })] },
    { from: [one, '番'], to: [word(`${one}番`, '一番', 'いちばん', { read: 'いちばん' })] },
    { from: [`${one}つ`], to: [word(`${one}つ`, '一つ', 'ひとつ', { read: 'ひとつ' })] },
  ]),
  ...(['2', '２'] as const).flatMap((two): Miscut[] => [
    { from: [two, '人', 'きり'], to: [word(`${two}人きり`, '二人きり', 'ふたりきり', { read: 'ふたりきり' })] },
    { from: [two, '人'], to: [word(`${two}人`, '二人', 'ふたり', { read: 'ふたり' })] },
  ]),
  { from: ['3', '日'], to: [word('3日', '三日', 'みっか', { read: 'みっか' })] },
];

const HAN = /[\p{Script=Han}々]/u;
const KATAKANA = /^[ァ-ヶー]+$/;
/** リンリンリン, タリラン, シャイン: sounds in katakana that no dictionary has, though it knows a bit of them (リン is phosphorus). */
function soundsWhole(pieces: readonly Piece[]): Piece[] {
  const out: Piece[] = [];
  for (let i = 0; i < pieces.length; ) {
    let end = i;
    while (end < pieces.length && pieces[end].kind !== 'punctuation' && KATAKANA.test(pieces[end].text)) end++;
    const run = pieces.slice(i, end);
    const text = run.map((p) => p.text).join('');
    const bits = run.some((p) => p.kind === 'unknown' && p.text.length <= 2) || (run.length > 2 && new Set(run.map((p) => p.text)).size === 1 && run[0].text.length <= 2);
    if (run.length > 1 && bits) {
      out.push({ kind: 'unknown', text, start: run[0].start, furigana: [{ text }] });
      i = end;
    } else {
      out.push(pieces[i]);
      i++;
    }
  }
  return out;
}

function found(pieces: readonly Piece[], i: number): Miscut | undefined {
  return MISCUT.find(({ from, when }) => from.every((text, n) => (typeof text === 'string' ? pieces[i + n]?.text === text : text.test(pieces[i + n]?.text ?? ''))) && (when?.({ before: pieces[i - 1], after: pieces[i + from.length] }) ?? true));
}

/** From the dictionary form to the text, as the breakdown would say it. */
function stepsOf(cut: WordCut, dictionary: Word): string[] {
  if (cut.steps) return cut.steps;
  return deinflect(cut.text).find((r) => (r.term === dictionary.word || r.term === dictionary.reading) && matchesConjugation(r.type, dictionary.conjugation))?.steps ?? [];
}

/** The lines with these words cut as they are sung. */
export async function recut(lines: readonly (readonly Piece[])[]): Promise<Piece[][]> {
  const whole = lines.map(soundsWhole);
  const wanted = new Set<string>();
  for (const pieces of whole) {
    for (let i = 0; i < pieces.length; i++) {
      for (const cut of found(pieces, i)?.to ?? []) {
        if (!('word' in cut)) continue;
        wanted.add(cut.word);
        if (cut.alternative) wanted.add(cut.alternative.word);
      }
    }
  }
  const rows = wanted.size === 0 ? [] : await getDatabase().getAllAsync<WordRow>('SELECT * FROM words WHERE word IN (SELECT value FROM json_each(?)) ORDER BY usage DESC', JSON.stringify([...wanted]));
  const words = rows.map(toWord);
  const made = (cut: Cut, start: number): Piece | null => {
    const { text } = cut;
    if ('grammar' in cut) {
      const grammar = GRAMMAR_BY_TEXT.get(cut.grammar);
      return grammar ? { kind: 'grammar', text, start, grammar, furigana: [{ text }] } : null;
    }
    if ('unknown' in cut) return { kind: 'unknown', text, start, furigana: spellingFurigana(text, cut.unknown) };
    const dictionary = words.find((w) => w.word === cut.word && w.reading === cut.reading);
    if (!dictionary) return null;
    const furigana = !HAN.test(text) && !cut.read ? [{ text }] : cut.read ? spellingFurigana(text, cut.read) : surfaceFurigana(dictionary, text);
    const other = cut.alternative;
    const rival = other && words.find((w) => w.word === other.word && w.reading === other.reading);
    if (other && !rival) return null;
    const alternatives = rival && other ? [{ word: rival, steps: other.steps ?? [] }] : [];
    return { kind: 'word', text, start, match: { word: dictionary, steps: stepsOf(cut, dictionary) }, furigana, alternatives };
  };
  return whole.map((pieces) => {
    const out: Piece[] = [];
    for (let i = 0; i < pieces.length; i++) {
      const miscut = found(pieces, i);
      let { start } = pieces[i];
      const cut = miscut?.to.map((c) => {
        const whole = { ...c, text: c.text || pieces[i].text };
        const piece = made(whole, start);
        start += whole.text.length;
        return piece;
      });
      if (!miscut || !cut || cut.some((p) => p === null)) out.push(pieces[i]);
      else {
        out.push(...(cut as Piece[]));
        i += miscut.from.length - 1;
      }
    }
    return out;
  });
}
