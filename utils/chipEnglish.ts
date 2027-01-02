import type { Word } from '@/types/kanji';

import { baseGloss, englishForm, ingOf, isSuruUse, participleOf, suruForm } from './formEnglish';
import type { Piece } from './sentence';

/**
 * The few words of English under a phrase of the sentence card: what the phrase says here (docs/breakdown.md 7.17).
 * Two steps: words that say one thing together are one phrase (`chunk`), and the part a phrase plays in its sentence
 * settles its English (`englishByRole`). Where neither knows, the dictionary's meaning stays.
 */

type WordPiece = Extract<Piece, { kind: 'word' }>;

/** One chunk: its English, and what it is called when the parts' own label would be wrong. */
export interface Chunk {
  english: string | null;
  label?: string;
}

const isVerb = (word: Word) => Boolean(word.conjugation?.startsWith('v') && word.conjugation !== 'vs') || /^v[15kz]/.test(word.senses[0]?.pos[0] ?? '');
const isAdjective = (word: Word) => (word.senses[0]?.pos ?? []).some((p) => p === 'adj-i' || p === 'adj-ix');
const first = (word: Word) => word.senses[0]?.glosses[0] ?? word.meaning;

/** The dictionary form in English, no "to": "wait", "contact". */
function plain(piece: WordPiece): string {
  const { word } = piece.match;
  if (isSuruUse(word, piece.text)) return (suruForm(word.word, first(word), []) ?? baseGloss(first(word), false)).replace(/^to /, '');
  return baseGloss(first(word), true).replace(/^to /, '');
}

/** The word's English with some of its steps, "to" and "is" left off; null when the form has no English. */
function formed(piece: WordPiece, steps: readonly string[]): string | null {
  const { word } = piece.match;
  if (steps.length === 0) return plain(piece);
  const said = isSuruUse(word, piece.text) ? suruForm(word.word, first(word), [...steps]) : englishForm(first(word), [...steps], isVerb(word), word.word);
  return said;
}

const isTe = (step: string) => step === 'て-form';
const DIGIT = '一二三四五六七八九';
/** 五百 → 500. */
function numberOf(text: string): number {
  let total = 0;
  let digit = 0;
  for (const c of text) {
    const unit = c === '十' ? 10 : c === '百' ? 100 : c === '千' ? 1000 : 0;
    if (unit) {
      total += (digit || 1) * unit;
      digit = 0;
    } else if (c === '万') {
      total = (total + digit || 1) * 10000;
      digit = 0;
    } else digit = DIGIT.indexOf(c) + 1;
  }
  return total + digit;
}
/** The steps without the て-forms and てる they close with. */
const withoutTe = (steps: readonly string[]) => {
  const out = [...steps];
  while (/^(?:て-form$|てる|ている)/.test(out[out.length - 1] ?? '')) out.pop();
  return out;
};
const AWAY: Readonly<Record<string, string>> = { 外出: 'is out', 出張: 'is away on business', 帰宅: 'is home' };

/** Words said alone that mean what no word of them does. */
const EXPRESSIONS: readonly [RegExp, string][] = [
  [/^(?:よろしく|宜しく)お(?:願|ねが)い/, 'thank you in advance'],
  [/^お手数を?おかけし/, 'sorry for the trouble'],
  [/^お(?:待|ま)たせ(?:いた|致)?し(?:まし)?た/, 'sorry to keep you waiting'],
  [/^失礼(?:いた|致)?しました/, 'I’m sorry'],
  [/^(?:申し訳|もうしわけ)(?:ございません|ありません)/, 'I’m very sorry'],
  [/^(?:なん|何)とかなる/, 'it’ll work out'],
  [/^(?:悪い|わるい)(?:ん)?(?:だ)?けど/, 'sorry, but'],
  [/^いつまで$/, 'until when'],
  [/^(?:こちら|こっち)(?:に|へ)$/, 'here'],
  [/^(?:そちら|そっち)(?:に|へ)$/, 'there'],
  [/^何でも$/, 'anything'],
  [/^二人で$/, 'as two'],
];

const MANNER: Readonly<Record<string, string>> = { 静か: 'quietly', 上手: 'well', 綺麗: 'neatly, cleanly', 簡単: 'easily', 丁寧: 'carefully, politely', 元気: 'cheerfully', 自由: 'freely', 勝手: 'without asking', 大事: 'with care', 真面目: 'seriously' };

const ANY: Readonly<Record<string, string>> = { 誰: 'anyone', だれ: 'anyone', 何: 'anything', なん: 'anything', どこ: 'anywhere', 何処: 'anywhere', いつ: 'any time' };
const COUNT: Readonly<Record<string, string>> = { 一: 'one', 二: 'two', 三: 'three', 四: 'four', 五: 'five', 六: 'six', 七: 'seven', 八: 'eight', 九: 'nine', 十: 'ten' };
const COUNTED: Readonly<Record<string, string>> = { 年: 'year', 日: 'day', 時間: 'hour', 分: 'minute', 週間: 'week', か月: 'month', ヶ月: 'month', 人: 'person', 回: 'time' };
const counted = (n: string, unit: string) => `${COUNT[n]} ${n === '一' ? unit : unit === 'person' ? 'people' : `${unit}s`}`;

const STARTS: Readonly<Record<string, readonly [verb: string, then: (v: string) => string]>> = {
  忘れる: ['forget', (v) => `to ${v}`],
  始める: ['start', ingOf],
  出す: ['start', ingOf],
  続ける: ['keep', ingOf],
  終わる: ['finish', ingOf],
  終える: ['finish', ingOf],
};

/** The pair a の-description makes that says one thing: 人気のある, 背の高い. */
const DESCRIBED: Readonly<Record<string, string>> = { 人気の有る: 'popular', 人気の無い: 'unpopular, deserted', 背の高い: 'tall', 背の低い: 'short' };

const AGE_NOUNS: Readonly<Record<string, string>> = { 子供: 'as a child', 学生: 'as a student', 赤ちゃん: 'as a baby' };

/** Whether `piece` says one thing with the phrase `before` it, and what. */
export function chunk(before: readonly Piece[], piece: Piece, rest: readonly Piece[]): Chunk | null {
  if (piece.kind !== 'word') return null;
  const head = [...before].reverse().find((p): p is WordPiece => p.kind === 'word');
  if (!head) return null;
  const word = piece.match.word.word;
  const last = before[before.length - 1];
  const own = head.match.word.word;
  const steps = head.match.steps;
  const mine = piece.match.steps;
  const neg = steps.some((s) => /negative/i.test(s));
  const say = (gloss: string) => englishForm(gloss, [...mine], true, '') ?? gloss.replace(/^to /, '');

  if (last.text === 'の' && before.length === 2) {
    const said = DESCRIBED[`${own}の${word}`];
    if (said) return { english: said };
    if (word === '頃' && AGE_NOUNS[own]) return { english: AGE_NOUNS[own], label: 'when' };
  }
  // 雨が降るに決まってる
  if (last.text === 'に' && word === '決まる' && mine.some((s) => /^(?:てる|ている)/.test(s)) && (isVerb(head.match.word) || isAdjective(head.match.word))) {
    return { english: `is bound to ${isAdjective(head.match.word) ? 'be ' : ''}${plain(head)}`, label: 'must be, is bound to …' };
  }
  if (last === head) {
    // 申し訳ございませんが keeps its "but"
    if (own === '申し訳' && rest.some((p, n) => n === 0 && /^(?:が|けど|けれど|けれども)$/.test(p.text))) return null;
    const asks = rest.some((p) => /[?？]/.test(p.text) || (p.kind === 'grammar' && /か$/.test(p.grammar.text)));
    if (asks && steps.some((s) => s.startsWith('ても')) && /^(?:構いません|構わない|かまいません|かまわない)/.test(piece.text + word)) return { english: `may I ${plain(head)}`, label: 'may …? (asking leave)' };
    // となっております
    if (/^(?:となる|成る)$/.test(own) && isTe(steps[steps.length - 1] ?? '') && /^おり/.test(piece.text)) return { english: 'is now', label: 'main verb' };
    // 外出しております
    if (/^(?:居る|いる|おる)$/.test(word) && /^おり/.test(piece.text) && isTe(steps[steps.length - 1] ?? '')) {
      const done = AWAY[own] ?? formed(head, [...steps.slice(0, -1), 'ている: is …ing / has …']);
      if (done) return { english: done, label: 'main verb' };
    }
    if (own === 'もう' && /^(?:一回|一度|1回|１回)$/.test(word)) return { english: 'once more' };
    if (own === 'どう' && piece.text === 'やって') return { english: 'how' };
    if (own === 'ペット' && word === 'ボトル') return { english: 'plastic bottle' };
    const stem = steps[steps.length - 1] === 'ます-stem';
    const doing = isVerb(head.match.word) || isSuruUse(head.match.word, head.text);
    if (stem && isVerb(head.match.word) && Object.hasOwn(STARTS, word) && own !== '思う') {
      const [verb, then] = STARTS[word];
      return { english: `${say(`to ${verb}`)} ${then(plain(head))}` };
    }
    if (/^(?:振り|ふり)をする$/.test(word) && isVerb(head.match.word)) {
      const done = neg ? plain(head).replace(/^can /, '') : plain(head);
      return { english: `${say('to pretend')} ${neg ? 'not ' : ''}to ${done}` };
    }
    // 来なくていい
    if (/^(?:良い|いい)$/.test(word) && neg && isTe(steps[steps.length - 1] ?? '')) {
      return { english: `${mine.includes('Past') ? 'didn’t' : 'don’t'} have to ${plain(head)}`, label: 'no need to …' };
    }
    if (own === 'ずっと' && word === '前') return { english: 'long ago', label: 'when (time)' };
    if (word === '物' && piece.text === 'もの' && steps[steps.length - 1] === 'Past' && isVerb(head.match.word)) return { english: `used to ${plain(head)}`, label: 'how it used to be' };
    if (/^(?:こと|事)にする$/.test(piece.text.startsWith('こと') ? 'ことにする' : word) && /^(?:こと|事)にし/.test(piece.text) && isVerb(head.match.word)) {
      const done = mine.includes('Past') || mine.some((s) => /ている/.test(s));
      return { english: `${done ? 'decided' : 'decide'} to ${plain(head)}`, label: 'main verb' };
    }
    if (word === '事がある' && steps.length === 0 && doing) {
      const past = mine.includes('Past') || mine.includes('Polite past');
      return { english: `sometimes ${past ? (englishForm(`to ${plain(head)}`, ['Past'], true) ?? plain(head)) : plain(head)}`, label: 'main verb' };
    }
    if (word === '事がある' && isAdjective(head.match.word) && steps.length === 0) {
      return { english: `something ${baseGloss(first(head.match.word), false)} happen${mine.includes('Past') || mine.includes('Polite past') ? 'ed' : 's'}`, label: 'main predicate' };
    }
    // 寝ればよかった, 泣けばいい
    const ba = steps.some((s) => /^(?:ば|たら)/.test(s));
    if (ba && /^(?:良い|いい)$/.test(word) && isVerb(head.match.word)) {
      const verb = plain(head);
      if (mine.includes('Past')) return { english: `should have ${participleOf(verb)}`, label: 'should have … (regret)' };
      if (rest[0]?.text === 'のに') {
        const able = steps.some((s) => s.startsWith('Potential'));
        return { english: `wish … ${able ? 'could' : 'would'} ${verb.replace(/^can /, '')}`, label: 'if only … / I wish …' };
      }
      return { english: `should ${verb}`, label: 'should … (a suggestion)' };
    }
    // 手伝ってやる: one favour
    if (/^(?:遣る|やる)$/.test(word) && steps[steps.length - 1] === 'て-form' && isVerb(head.match.word)) return { english: `${plain(head)} (you)`, label: 'main verb' };
    if ((own === '必要' || own === '関係') && /^(?:無い|ない)$/.test(word)) {
      const past = mine.includes('Past');
      return { english: own === '必要' ? (past ? 'there was no need' : 'no need') : past ? 'had nothing to do with' : 'nothing to do with', label: 'main predicate' };
    }
    if (own === '申し訳' && /^(?:ございません|ありません)/.test(piece.text)) return { english: 'I’m very sorry', label: 'set expression' };
    if (word === 'になると' && head.match.word.senses[0]?.pos.includes('n')) return { english: `when it’s ${baseGloss(first(head.match.word), false)}`, label: 'when (it becomes)' };
  }
  return null;
}

/** What the sentence card knows of a phrase. */
export interface Chip {
  text: string;
  label: string;
  english: string | null;
  role: string;
}

interface Said {
  chip: Chip;
  pieces: readonly Piece[];
  head: WordPiece | null;
}

/** Verbs nobody is invited to do: 分からない？ asks, it does not invite. */
const NO_INVITING = new Set(['分かる', '出来る', '聞こえる', '見える', '要る', '有る', '居る', '知る', '思う', '困る', '疲れる', '違う', '足りる']);
const GRATEFUL = /^(?:有難う|有り難う|ありがとう|ご免なさい|ごめんなさい|御免|ご免|ごめん|済みません)/;
const GLAD = /^(?:良かった|よかった|嬉し|うれし|安心)/;

const QUOTING = new Set('言う 云う 思う 考える 聞く 答える 約束 決める 決心 呼ぶ 書く 伝える 話す 叫ぶ 頼む 要求 誓う 信じる 感じる する'.split(' '));

/** The English each phrase has by the part it plays; sets `english` and now and then a truer label. */
export function englishByRole(said: readonly Said[], all: readonly Piece[]): void {
  const marked = all.some((p) => p.kind === 'punctuation' && /[?？]/.test(p.text));
  const hasSubject = all.some((p) => p.kind === 'grammar' && /^(?:は|が)$/.test(p.text));
  const asks = marked || all.some((p) => p.kind === 'grammar' && /か$/.test(p.grammar.text));
  const denied = all.some((p) => (p.kind === 'word' && p.match.steps.some((s) => /negative/i.test(s))) || (p.kind === 'grammar' && /ない|ません/.test(p.grammar.text)));
  said.forEach(({ chip, pieces, head }, at) => {
    const text = pieces.map((p) => p.text).join('');
    const expression = EXPRESSIONS.find(([shape]) => shape.test(text));
    if (expression) {
      chip.english = expression[1];
      return;
    }
    const count = /^([一二三四五六七八九十])(年|日|時間|分|週間|か月|ヶ月|人|回)(?:に|で|も|は)?$/.exec(text);
    if (count && !chip.english) chip.english = counted(count[1], COUNTED[count[2]]);
    const next = said[at + 1];
    const after = next ? next.pieces.map((p) => p.text).join('') : '';
    const prior = said[at - 1]?.chip.text ?? '';
    const coin = /^([一二三四五六七八九十百千万]+)円玉(?:を|は|が|も)?$/.exec(text);
    if (coin) chip.english = `${numberOf(coin[1])}-yen coin`;
    const things = /^([一二三四五六七八九十])(?:本|枚|個|匹|冊|台|杯|つ)(?:を|は|が|も)?$/.exec(text);
    if (things && !chip.english) chip.english = COUNT[things[1]];
    if (/^ご来店/.test(text)) chip.english = 'your visit';
    if (/^お手数を/.test(prior) && /^おかけ/.test(text)) {
      chip.english = 'sorry for the trouble';
      chip.label = 'set expression';
      return;
    }
    if (/^お先に/.test(prior) && /^失礼し/.test(text)) {
      chip.english = 'excuse me for leaving first';
      said[at - 1].chip.english = 'before you';
      return;
    }
    // てから五年になる
    const years = /^([一二三四五六七八九十])(年|日|時間|週間|か月|ヶ月)に$/.exec(text);
    if (years && next?.head?.match.word.word === '成る' && said.slice(0, at).some((s) => /て(?:から)?$/.test(s.chip.text))) {
      chip.english = counted(years[1], COUNTED[years[2]]);
      next.chip.english = 'it has been';
      chip.label = 'how long';
    }
    const grammar = pieces.filter((p) => p.kind === 'grammar').map((p) => p.grammar.text);
    // そうだ of hearsay, and what is said of the other side
    if (/^そう(?:だ|です)(?:よ|ね)?$/.test(text) && at > 0) {
      chip.english = 'I hear';
      chip.label = 'hearsay';
      return;
    }
    if (/^みたい(?:だ|です)?(?:よ|ね)?$/.test(text)) chip.english = 'it seems';
    if (/^らしい(?:です)?(?:よ|ね)?$/.test(text)) chip.english = 'apparently';
    if (/^(?:だろ|だろう|でしょ|でしょう)(?:ね|よ)?$/.test(text)) chip.english = marked ? 'right?' : 'probably';
    if (prior === '席を' && /^(?:外|はず)し/.test(text)) {
      chip.english = 'is away from one’s desk';
      said[at - 1].chip.english = 'desk';
    }
    // まだ返ってこない
    if (prior === 'まだ' && /^(?:返って|帰って|戻って)こない$/.test(text)) chip.english = 'hasn’t come back';
    if (!head) return;
    const { word, steps } = head.match;
    const verb = isVerb(word);
    // 食べられる by itself: nothing says which of the two it is
    if (all.length === 1 && steps[0] === 'Potential / passive' && steps.length <= 2 && /^(?:|Polite|Negative|Past)$/.test(steps[1] ?? '') && chip.english) {
      const undergone = englishForm(word.senses[0]?.glosses[0] ?? '', ['Passive', ...steps.slice(1)], true, word.word);
      if (undergone && /^(?:is|isn't|was|wasn't) /.test(undergone)) chip.english = `${chip.english} / ${undergone}`;
    }
    // 海が見える "can see"; 若く見える "look"
    if (word.word === '見える' && chip.english === 'be seen') chip.english = 'can see';

    // 誰でも "anyone", never "who"
    const any = /^(誰|だれ|何|なん|どこ|何処|いつ)でも$/.exec(text);
    if (any) chip.english = ANY[any[1]];
    // 毎日行っている: a habit, not "has gone"
    if (/^(?:行く|来る)$/.test(word.word) && withoutTe(steps.filter((s) => s !== 'Polite')).length === 0 && steps.some((s) => /^(?:てる|ている)/.test(s)) && said.slice(0, at).some((s) => /^(?:毎|いつも|よく)/.test(s.chip.text)))
      chip.english = plain(head);
    if (denied && /^(?:何|誰)も$/.test(text)) chip.english = word.word === '何' ? 'nothing' : 'nobody';
    if (denied && text === '誰にも') {
      chip.english = 'no one';
      chip.label = '(to) anyone';
    }
    const denial = pieces.find((p) => p.kind === 'grammar' && /^(?:isn't|wasn't)/.test(p.grammar.meaning));
    if (denial?.kind === 'grammar' && chip.english && word.senses[0]?.pos.some((p) => /^(?:n|n-.*|pn|adj-na|adj-no)$/.test(p)) && !/^(?:物|事|の|所|処|何処ろ|どころ)$/.test(word.word) && !/^(?:isn’t|isn't|don’t|don't|not|wasn’t)/.test(chip.english)) {
      // 子供じゃない: never the noun alone
      const not = denial.grammar.meaning.startsWith('wasn') ? 'wasn’t' : 'isn’t';
      const adjective = word.senses[0]?.pos.some((p) => p === 'adj-na');
      chip.english = word.word === 'せい' ? `${not} … fault` : `${not}${adjective || /^(?:a|an|the|one’s|one's|some|\()\b/i.test(chip.english) ? '' : ' (a)'} ${chip.english}`;
    }
    // 行くと, 急がないと: a plain form before と, and nothing said or thought after it (〜と言う, 取ろうと決心)
    const heard = next?.head?.kind === 'word' ? next.head.match.word.word : '';
    if (verb && grammar.includes('と') && chip.label.startsWith('when / if') && steps.every((s) => s === 'Negative' || s === 'Polite') && !QUOTING.has(heard) && !/(?:成る|なる)$|^(?:因る|寄る|よる)$/.test(word.word)) {
      chip.english = steps.includes('Negative') ? `if … don’t ${plain(head)}` : `when … ${plain(head)}`;
    }
    // 手を貸してくれて
    const hand = prior === '手を' && word.word === '貸す' && head.idiom === undefined;
    if (hand) said[at - 1].chip.english = 'hand';
    // 分かるようになってきた, 返ってこない
    if (word.word === '様になる' && steps.some((s) => s.startsWith('てくる'))) chip.english = 'have come to';
    // 来たばかり
    if (verb && grammar.includes('ばかり') && steps.includes('Past')) {
      const done = formed(head, ['Past']);
      if (done) chip.english = `just ${done}`;
    }
    // 聴いたことある？
    if (/^(?:有る|無い|ある|ない|或)$/.test(word.word) && said[at - 1]?.chip.label.startsWith('the experience')) {
      const past = steps.includes('Past') || steps.includes('Polite past');
      const never = word.word === '無い' || word.word === 'ない' || steps.some((s) => /negative/i.test(s));
      chip.english = asks ? 'have you ever …?' : never ? `${past ? 'had' : 'have'} never` : `${past ? 'had' : 'have'} before`;
      return;
    }
    if (text === 'それで' && /^(?:いい|良い|よい|大丈夫|かまわな|かまいません|構)/.test(after)) {
      chip.english = 'with that';
      chip.label = 'with that';
    }
    if (/^(?:明日|今日|あした|きょう)は$/.test(prior) && word.word === '休む') chip.english = steps.includes('Past') ? 'took the day off' : 'take the day off';
    if (text === '速く') chip.english = 'quickly';
    else if (/^(?:早|はや)く$/.test(text)) chip.english = /^(?:寝る|起きる|帰る|出る|来る)$/.test(next?.head?.match.word.word ?? '') ? 'early' : 'early / quickly';
    if (steps[0] === 'に: adverb') chip.english = MANNER[word.word] ?? chip.english;
    if (/^よく$/.test(text) && next?.head) chip.english = /^(?:出来る|分かる|知る|寝る|似合う|頑張る)$/.test(next.head.match.word.word) ? 'well' : next.chip.label === 'how it used to be' ? 'often' : 'often / well';
    const closing = !next || next.chip.role === 'ending';
    if (/^(?:誰|だれ)の$/.test(text) && next && /^かな/.test(after)) {
      chip.english = 'whose';
      chip.label = 'whose';
    }
    if (word.word === '思う' && steps[steps.length - 1] === 'Past' && grammar.includes('より')) {
      chip.english = 'than I thought';
      chip.label = 'compared with what I expected';
    }
    if (grammar.includes('だけ') && grammar.includes('で') && verb) {
      chip.english = `just by ${ingOf(plain(head))}`;
      return;
    }
    if (word.word === '死ぬ' && steps.some((s) => s.startsWith('そう'))) chip.english = 'about to die';
    else if (word.word === '泣く' && steps.some((s) => s.startsWith('そう'))) chip.english = 'about to cry';
    if (/^(?:居る|いる)$/.test(word.word) && steps.length === 0 && closing && prior.endsWith('が')) chip.english = 'is here / there';
    if (/^(?:有る|ある)$/.test(word.word)) {
      const past = steps.includes('Past') || steps.includes('Polite past');
      if (past && prior.endsWith('が')) chip.english = 'there was';
      else if (steps.length === 0 && asks && closing) chip.english = 'is there …?';
    }
    // 毎日料理する: the verb, not "cooking"
    if (isSuruUse(word, head.text) && steps.length === 0 && /(?:する)$/.test(text)) chip.english = plain(head);
    if (!chip.english && chip.label === 'adverb (how)') chip.english = baseGloss(first(word), false).replace(/^to /, '');

    const te = isTe(steps[steps.length - 1] ?? '');
    const nextWord = next?.head?.match.word.word ?? '';
    // 手伝ってくれてありがとう, 会えてよかった
    if (te && GRATEFUL.test(after) && verb) {
      const forMe = steps.some((s) => s.startsWith('てくれる'));
      // the noun of a set phrase stays: "for lending me a hand"
      const did = (head.idiom ?? plain(head)).replace(/^to | for me$/g, '');
      const doing = `${ingOf(did)}${hand ? ' a hand' : ''}`;
      chip.english = `for ${forMe ? doing.replace(/^\S+/, '$& me') : doing}`;
      return;
    }
    if (te && (GLAD.test(after) || nextWord === '嬉しい')) {
      const done = formed(head, [...steps.slice(0, -1), 'Past']);
      if (done) chip.english = done;
      return;
    }
    const favour = steps.find((s) => /^て(?:くれる|もらう)/.test(s));
    // the phone reads いただけます as 頂ける
    const itadaku = /^頂(?:く|ける)$/.test(word.word) || pieces.some((p) => p.kind === 'word' && /^頂(?:く|ける)$/.test(p.match.word.word));
    if ((favour || itadaku) && (asks || closing)) {
      const doing = pieces.find((p): p is WordPiece => p.kind === 'word' && (isVerb(p.match.word) || isSuruUse(p.match.word, p.text)) && !/^頂(?:く|ける)$/.test(p.match.word.word)) ?? head;
      // a する noun with no verb of its own in English is left as it is
      if (isSuruUse(doing.match.word, doing.text) && suruForm(doing.match.word.word, first(doing.match.word), []) === null) return;
      const v = plain(doing);
      if (favour?.startsWith('てもらう') && steps.includes('Past') && v === 'cut') chip.english = /^髪/.test(text) ? 'had hair cut' : 'had it cut';
      else if (asks && (itadaku || (favour?.startsWith('てもらう') && steps.some((s) => /Potential/.test(s))))) chip.english = `could you ${v}`;
      else if (asks && favour?.startsWith('てくれる') && !steps.includes('Past')) {
        chip.english = steps.some((s) => /Negative|negative/.test(s)) ? `won’t you ${v}?` : `will you ${v}?`;
      }
      return;
    }
    // 開けてもいいですか
    if (asks && steps.some((s) => s.startsWith('てもいい') || s.startsWith('てもよい'))) {
      chip.english = `may I ${plain(head)}`;
      return;
    }
    if (steps.some((s) => s.startsWith('ても')) && /^(?:かまいません|構いません|大丈夫|かまわない)/.test(after) && asks) {
      chip.english = `may I ${plain(head)}`;
      return;
    }
    // 言って, 待ってて: asking
    if (chip.label.startsWith('ends in the て-form') && verb) {
      const done = formed(head, withoutTe(steps));
      if (done) chip.english = done.replace(/^is (?=\w+ing\b)/, 'be ').replace(/^to /, '');
      return;
    }
    // 飲まない？ 寒くない？
    if (marked && closing && steps.length === 1 && steps[0] === 'Negative' && !grammar.includes('の')) {
      if (isAdjective(word)) chip.english = `isn’t it ${baseGloss(first(word), false)}?`;
      else if (verb && !hasSubject) chip.english = `${NO_INVITING.has(word.word) ? 'don’t' : 'won’t'} you ${plain(head)}?`;
      return;
    }
    // 行けば勝てたのに, 雨がやめばいいのに
    if (grammar.includes('のに')) {
      const before = said[at - 1]?.head;
      if (before && before.match.steps.some((s) => /^(?:ば|たら)/.test(s))) {
        if (/^(?:良い|いい)$/.test(word.word)) {
          chip.english = 'I wish';
          said[at - 1].chip.english = `it would ${plain(before)}`;
        } else if (steps.includes('Past')) {
          const done = formed(head, steps.filter((s) => s !== 'Past'));
          if (done) chip.english = done.replace(/^can /, 'could have ').replace(/could have (\w+)/, (_, v: string) => `could have ${participleOf(v)}`);
          chip.label = 'if only …';
        }
      }
    }
  });
}
