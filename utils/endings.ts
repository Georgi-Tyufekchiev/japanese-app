import { GRAMMAR_BY_TEXT, MONKA, NOTHING_MUCH, PLEASE_DONT, WITHOUT, NO_WAY, SUBJECT_NO, WITH_LEFT, SO_THAT_IS_WHY, SURE_YOU_DID, type GrammarEntry } from './grammar';
import { isPoliteFormula, type Piece, type WordMatch } from './sentence';

/**
 * How a sentence ends decides what it is, and a beginner trusts it (docs/breakdown.md 7.17): な after a dictionary form
 * forbids, ないで at the end asks someone not to, もんか denies, and a set phrase said on its own is that phrase. Read
 * from the pieces alone, so it is the same with and without the morphological analysis. Pure.
 */

type WordPiece = Extract<Piece, { kind: 'word' }>;

/** What a word does as the last thing said (`Piece.ending`). It is still the dictionary's word; its meaning is this one. */
export const FORBIDS = "don't …!";
export const MUSES = '…, huh';
const SHARES = "…, isn't it";
const MAY_BE = 'might';

const isWord = (p: Piece | undefined): p is WordPiece => p?.kind === 'word';
const isMark = (p: Piece | undefined): boolean => p === undefined || p.kind === 'punctuation';
/** 勉強する, 心配する: a noun written with its する. */
const saidWithSuru = (p: WordPiece): boolean => /(?:する|して|した|しない)$/.test(p.text) && p.match.word.senses.some((s) => s.pos.includes('vs'));
const isVerb = (p: WordPiece): boolean => /^v(?!s$)/.test(p.match.word.conjugation ?? '') || saidWithSuru(p);
const inDictionaryForm = (text: string): boolean => /[うくぐすつぬぶむる]$/.test(text);

/** What happens to one, not what one does: no order and no request is made of these. */
const NOT_DONE_ON_PURPOSE = new Set([
  'ある', '有る', '分かる', 'わかる', '出来る', 'できる', '見える', '聞こえる', '要る', 'かかる', '掛かる', 'なる', '成る', '思う', '困る',
  '助かる', '疲れる', '減る', '混む', '似合う', '済む', '足りる', '違う', 'すぎる', '過ぎる', '降る', '晴れる', '鳴る', '知る', '効く',
]);
/** There is no ordering someone to "be": いるな is "there is …, huh". ここにいて does ask. */
const BE = new Set(['いる', '居る']);
/** A doer named with が or も makes な a remark (気がするな, 腹が立つな), unless the doer is the one spoken to (お前が言うな). */
const SPOKEN_TO = new Set(['お前', 'おまえ', 'あんた', '君', 'きみ', 'てめえ', '貴様']);
/** よく言うな, なかなかやるな: admiration or disbelief, no order. */
const REMARKING = new Set(['よく', '良く', 'なかなか', '中々', '結構', 'けっこう']);
/** What may follow a forbidding な: another particle, or a report of the words. */
const AFTER_ORDER = /^(?:よ|ぞ|って|と)$/;
/** Forms a verb may have and still be the dictionary form of something done on purpose. */
const DONE_STEPS = new Set(['Causative (make / let)', 'Passive', 'てくる: come …ing', 'ていく: go on …ing']);

/** Where the clause that holds piece `i` begins. */
function clauseStart(pieces: readonly Piece[], i: number): number {
  let at = i;
  while (at > 0 && pieces[at - 1].kind !== 'punctuation') at -= 1;
  return at;
}

/** Is が or も said before the verb in its clause, by someone other than the one spoken to? */
function hasDoer(pieces: readonly Piece[], i: number): boolean {
  for (let j = clauseStart(pieces, i) + 1; j < i; j += 1) {
    const p = pieces[j];
    if (p.kind === 'grammar' && (p.grammar.text === 'が' || p.grammar.text === 'も') && !SPOKEN_TO.has(pieces[j - 1].text)) return true;
  }
  return false;
}

const onPurpose = (p: WordPiece): boolean => !NOT_DONE_ON_PURPOSE.has(p.match.word.word) && !NOT_DONE_ON_PURPOSE.has(p.match.word.reading);

/** Nothing but よ, ね or punctuation after piece `i`, and nothing that trails off (…, 、). */
function closes(pieces: readonly Piece[], i: number): boolean {
  return pieces.slice(i + 1).every((p) => (p.kind === 'punctuation' ? !/[、，,…‥]|\.\./.test(p.text) : /^(?:ね|よ|よね|ねえ)$/.test(p.text)));
}

/** 行くな行くな, 泣くな泣かないで: the same verb said again right after the な. */
const saidAgain = (verb: WordPiece, next: Piece): boolean => isWord(next) && next.match.word.id === verb.match.word.id;

/** Is the な at `i` "don't …!": the dictionary form of something one does, at the end of what is said. */
function forbids(pieces: readonly Piece[], i: number): boolean {
  const verb = pieces[i - 1];
  const next = pieces[i + 1];
  if (!isWord(verb) || !isVerb(verb) || !onPurpose(verb) || BE.has(verb.match.word.word)) return false;
  if (!isMark(next) && !AFTER_ORDER.test(next!.text) && !saidAgain(verb, next!)) return false;
  // 行きたくないな, 来たな: the dictionary form only.
  if (!verb.match.steps.every((s) => DONE_STEPS.has(s)) || !inDictionaryForm(verb.text)) return false;
  if (pieces.slice(clauseStart(pieces, i), i - 1).some((p) => REMARKING.has(p.text))) return false;
  return !hasDoer(pieces, i - 1);
}

/** A predicate that な can only muse on, wherever the line goes on to: 聞きたい, 寒い, 来た, 〜だ. */
const musedOn = (p: Piece | undefined): boolean =>
  (isWord(p) && ((/い$/.test(p.text) && (/^adj-i/.test(p.match.word.conjugation ?? '') || /^(?:Want to|Negative)$/.test(stepsOf(p)[stepsOf(p).length - 1] ?? ''))) || /^(?:Past|だ: is)$/.test(stepsOf(p)[stepsOf(p).length - 1] ?? ''))) ||
  (p?.kind === 'grammar' && /^(?:だ|です|だった|でした|ない|じゃない|よう?だ)$/.test(p.text));

/** Words of the sentence that say it already happened: 昨日映画を見て is a story, not a request. */
const ALREADY = new Set(['昨日', 'きのう', 'さっき', '先週', '去年', 'ゆうべ', '昨夜']);
/** て-forms that report what was done for one or by mistake, never ask. */
const NOT_ASKED = /(?:なくて|てくれて|でくれて|てもらって|てしまって|でしまって|ちゃって|じゃって)$/;

/** Does the て-form at `i` ask for something: 教えて, ちょっと待って, 貸してね, 見てて. */
/** What nobody is asked to do: いつも遅刻して！ complains. */
const MISHAPS = new Set(['遅刻', '寝坊', '失敗', '遅れる', 'サボる', 'さぼる', '散らかす', '寝過ごす', '無駄遣い']);
/** Asked for or complained of: a complaint after また, いつも or ばかり (また忘れて！, 忘れて is a request). */
const BAD_HABITS = new Set(['忘れる', '負ける', '泣く', '怒る', '喧嘩', '壊す', '汚す', '無くす', '失くす', '落とす', '怠ける', '吐く']);

/** いつも遅刻して！ また忘れて！ 文句ばかり言って: a complaint left open, no request. */
export function complainsWithTe(pieces: readonly Piece[], i: number): boolean {
  const verb = pieces[i];
  if (!isWord(verb)) return false;
  const { word } = verb.match.word;
  if (MISHAPS.has(word)) return true;
  const before = pieces.slice(clauseStart(pieces, i), i).map((p) => p.text);
  return /^(?:ばかり|ばっかり|ばっか)$/.test(before[before.length - 1] ?? '') || (BAD_HABITS.has(word) && before.some((t) => /^(?:また|いつも|いっつも|毎回|すぐ)$/.test(t)));
}

/** Is the ても at `i` asking leave: before かまいません, 大丈夫 or いい, in a question? */
function mayI(pieces: readonly Piece[], i: number): boolean {
  const next = pieces[i + 1];
  if (!next || !isWord(next) || !/^(?:構う|構いません|大丈夫|いい|良い)$/.test(next.match.word.word)) return false;
  return /(?:か[。？?]*|[？?])$/.test(pieces.slice(i + 1).map((p) => p.text).join(''));
}

/** Does the sentence go on, after a comma, to another request? */
function asksLater(pieces: readonly Piece[], at: number): boolean {
  if (!/^[、,，！!…]/.test(pieces[at + 1]?.text ?? '')) return false;
  const rest = pieces.slice(at + 2).map((p) => p.text).join('');
  return /(?:ないで(?:ね|よ)?|てね?|てよ|ください(?:ね)?|下さい)[。！!…]*$/.test(rest);
}

export function asksWithTe(pieces: readonly Piece[], i: number): boolean {
  const verb = pieces[i];
  if (!isWord(verb) || !isVerb(verb) || !onPurpose(verb) || NOT_ASKED.test(verb.text)) return false;
  const last = verb.match.steps[verb.match.steps.length - 1];
  if (complainsWithTe(pieces, i)) return false;
  if (!/[てで]$/.test(verb.text) || !last || !/^(?:て-form|で: … and)$/.test(last)) return false;
  // 忘れてて: what goes on without one meaning it.
  if (/^(?:忘れ|わすれ)てて$/.test(verb.text)) return false;
  if (!closes(pieces, i) || pieces.some((p) => /[？?]/.test(p.text) || ALREADY.has(p.text))) return false;
  return !pieces.slice(clauseStart(pieces, i), i).some((p) => p.kind === 'grammar' && /^(?:は|が|も)$/.test(p.grammar.text));
}

const asGrammar = (p: Piece, grammar: GrammarEntry, text: string = p.text): Piece => ({
  kind: 'grammar',
  text,
  start: p.start,
  grammar,
  furigana: [{ text }],
  ...('role' in p && p.role ? { role: p.role, pos: p.pos } : {}),
});

/** The dictionary's whole phrase among the words that fit a piece (いただきます beside 頂く, 失礼します beside 失礼する). */
function asPhrase(piece: WordPiece): WordPiece {
  const found: WordMatch | undefined = [piece.match, ...piece.alternatives].find((m) => m.steps.length === 0 && isPoliteFormula(m.word));
  if (!found || found === piece.match) return piece;
  return { ...piece, match: found, alternatives: [piece.match, ...piece.alternatives.filter((m) => m !== found)], settled: true };
}

/** Is the piece what is said, by itself (失礼します。いただきます！)? */
const saidAlone = (pieces: readonly Piece[], i: number): boolean =>
  isMark(pieces[i - 1]) && (isMark(pieces[i + 1]) || /^(?:ね|よ|が)$/.test(pieces[i + 1]!.text));

/** 負けるもんか, 好きなもんか: after a verb as the dictionary has it, or a な. これは誰のものか asks. */
const deniable = (p: Piece | undefined): boolean =>
  isWord(p) && (p.match.steps.includes('な: before a noun') || (isVerb(p) && inDictionaryForm(p.text)));

/** The word with what it does here as its first meaning, shown and never asked; `marked` when it is the sentence's ending. */
function ends(piece: Piece, as: string, marked = true): Piece {
  if (!isWord(piece)) return piece;
  const { word } = piece.match;
  const senses = [{ pos: word.senses[0]?.pos ?? [], glosses: [as], misc: [] }, ...word.senses];
  return { ...piece, match: { ...piece.match, word: { ...word, senses, meaning: as } }, ...(marked ? { ending: as } : {}), settled: true, doubted: true };
}

/** のけて！ is 退ける "move aside", 立てて 立てる: nobody is asked to be able to. */
function asksNoAbility(pieces: readonly Piece[], i: number): Piece {
  const piece = pieces[i];
  if (!isWord(piece) || !/^Potential \(can\)$/.test(stepsOf(piece)[0] ?? '') || !asksWithTe(pieces, i)) return piece;
  const other = piece.alternatives.find((m) => m.steps.join('|') === piece.match.steps.slice(1).join('|'));
  return other ? { ...piece, match: other, alternatives: [piece.match, ...piece.alternatives.filter((m) => m !== other)] } : piece;
}

const MADE_TO = 'Made to (causative passive)';

/** Causatives the dictionary also lists as verbs of their own. */
const SHORT_CAUSATIVES = new Set(['待たす', '聞かす', '読ます', '飲ます', '行かす', '言わす', '歩かす', '立たす', '走らす', '働かす', '書かす', '泣かす', '笑わす', '持たす']);
/** させられる is "be made to", never "can make"; 待たされる is 待つ made to, before it is 待たす undergone. */
function madeTo(piece: WordPiece): WordPiece {
  const steps = piece.match.steps;
  const at = steps.indexOf('Causative (make / let)');
  if (at >= 0 && /^(?:Passive|Potential \/ passive)$/.test(steps[at + 1] ?? '')) {
    return { ...piece, match: { ...piece.match, steps: [...steps.slice(0, at), MADE_TO, ...steps.slice(at + 2)] } };
  }
  const other = SHORT_CAUSATIVES.has(piece.match.word.word) && steps[0] === 'Passive' ? piece.alternatives.find((m) => m.steps[0] === MADE_TO) : undefined;
  return other ? { ...piece, match: other, alternatives: [piece.match, ...piece.alternatives.filter((m) => m !== other)] } : piece;
}

/** 私のです, 誰のですか: の ("mine", "whose") and です. The explaining のです needs な after a noun. */
function ownersNo(pieces: Piece[]): Piece[] {
  return pieces.flatMap((p, i) => {
    const before = pieces[i - 1];
    const parts = p.kind === 'grammar' ? /^の(です|だ|でした)$/.exec(p.text) : null;
    const noun = isWord(before) && before.match.steps.length === 0 && /^(?:n|pn)$/.test(before.match.word.senses[0]?.pos[0] ?? '') && !isVerb(before);
    if (!parts || !noun) return [p];
    const no = asGrammar(p, GRAMMAR_BY_TEXT.get('の')!, 'の');
    return [no, { ...asGrammar(p, GRAMMAR_BY_TEXT.get(parts[1])!, parts[1]), start: p.start + 1 }];
  });
}

/** What makes ないで a request said in full. */
export const ASKING_NOT = /^(?:くれ|ください|下さい|ほしい|欲しい|ね)$/;

/** もう来るな: "no more", as before a negative. */
function noMore(pieces: Piece[], at: number): void {
  for (let j = clauseStart(pieces, at); j < at; j += 1) {
    if (pieces[j].text === 'もう') pieces[j] = ends(pieces[j], '(not) any more', false);
  }
}

/** くださいませ: ませ is the polite ending of the request, no word of its own (it is not ませる). */
function politeMase(pieces: readonly Piece[]): Piece[] {
  const out: Piece[] = [];
  for (const piece of pieces) {
    const last = out[out.length - 1];
    if (piece.text === 'ませ' && piece.kind === 'word' && last && /^(?:ください|下さい|なさい|いたし|致し)$/.test(last.text)) out[out.length - 1] = { ...last, text: last.text + 'ませ' };
    else out.push(piece);
  }
  return out;
}

/** Who can be the doer of a passive; for anything else に may well be a place or a time. */
export const DOER = /(?:さん|さま|様|君|くん|ちゃん|先生|親|母|父|兄|姉|弟|妹|友達|彼|彼女|私|僕|俺|みんな|皆|人|子供|上司|部長|店長|警察|犬|猫|蚊|誰か|誰)$/;

/** 先生に褒められた: with someone it was done by before it, られる is the passive, never "can". */
function byDoer(pieces: readonly Piece[]): Piece[] {
  let doer = false;
  return pieces.map((piece, i): Piece => {
    if (piece.kind === 'punctuation') return piece;
    const before = pieces[i - 1];
    if (piece.kind === 'grammar') {
      if (piece.text === 'に' && before && DOER.test(before.text)) doer = true;
      return piece;
    }
    if (!isWord(piece) || !piece.match.steps.includes('Potential / passive') || !(doer || byAgent(i, pieces))) return piece;
    return { ...piece, match: { ...piece.match, steps: piece.match.steps.map((s) => (s === 'Potential / passive' ? 'Passive' : s)) } };
  });
}

/** 誰々によって, 誰々から: by someone, said earlier in the line. */
const byAgent = (at: number, pieces: readonly Piece[]): boolean =>
  pieces.slice(0, at).some((p, n) => p.kind === 'grammar' && /^(?:によって|から)$/.test(p.text) && DOER.test(pieces[n - 1]?.text ?? ''));

/** Two pieces read as one grammar (な + のに, たまる + か). */
function merged(pieces: Piece[]): Piece[] {
  for (let i = 0; i + 1 < pieces.length; i += 1) {
    const [piece, next, before] = [pieces[i], pieces[i + 1], pieces[i - 1]];
    const linking = GRAMMAR_BY_TEXT.get(next.text);
    if (linking && piece.text === 'な' && /^(?:のに|ので)$/.test(next.text)) pieces.splice(i, 2, asGrammar(piece, linking, piece.text + next.text));
    else if (/^(?:たまる|堪る)$/.test(piece.text) && next.text === 'か' && before && /[てで]$/.test(before.text) && closes(pieces, i + 1)) pieces.splice(i, 2, asGrammar(piece, NO_WAY, `${piece.text}か`));
    // 人気のある歌手, 彼女の描いた絵, 背の高い人: の says who or what does or is it, inside the description.
    else if (piece.text === 'の' && piece.kind === 'grammar' && before?.kind === 'word' && isWord(next) && pieces[i + 2]?.kind === 'word' && describing(next, before)) pieces[i] = asGrammar(piece, SUBJECT_NO);
    else if (piece.text === 'で' && before && /(?:っぱなし|まま)$/.test(before.text)) pieces[i] = asGrammar(piece, WITH_LEFT);
    else if (piece.text === 'で' && before?.text === 'わけ') pieces[i] = asGrammar(piece, SO_THAT_IS_WHY);
  }
  // 起きればよかった: regret
  return pieces.map((p, i) => (isWord(p) && /^(?:よかった|良かった)/.test(p.text) && stepsOf(pieces[i - 1]).some((s) => /^ば/.test(s)) ? ends(p, 'should have … (regret)', true) : p));
}

const stepsOf = (p: Piece | undefined): readonly string[] => (p && isWord(p) ? p.match.steps : []);
/** Nouns of a body or a standing, whose adjective says something of them inside a description (背の高い, 評判のいい). */
const HAD = new Set(['背', '髪', '頭', '目', '足', '鼻', '耳', '声', '色', '心', '気', '仲', '人気', '評判', '値段', '力', '腕', '口', '顔', '首', '手', '胸', '腰', '感じ', '性格', '品']);
/** Is the word after `noun`の a verb, or an adjective said of that noun? (私の赤い車 is "my", not a subject.) */
const describing = (next: WordPiece, noun: WordPiece): boolean =>
  /^(?:ある|ない)$/.test(next.text) || HAD.has(noun.match.word.word) || (isVerb(next) && !/(?:ます-stem|て-form)$/.test(next.match.steps[next.match.steps.length - 1] ?? ''));

const ANYONE: Readonly<Record<string, string>> = { 誰: 'anyone', だれ: 'anyone', 何: 'anything', なん: 'anything' };

export const GO_ON = 'go on, … (casual)';

export function settleEndings(pieces: readonly Piece[]): Piece[] {
  const out: Piece[] = merged(ownersNo(byDoer(politeMase(pieces).map((p) => (isWord(p) ? madeTo(p) : p)))));
  for (let i = 0; i < out.length; i += 1) {
    const piece = out[i];
    const before = out[i - 1];
    const last = closes(out, i) && !isMark(before);
    if (piece.text === 'な' && forbids(out, i)) {
      out[i] = ends(piece, FORBIDS);
      noMore(out, i);
    }
    // 食べな, 持っていきな: a casual なさい
    else if (piece.text === 'な' && last && stepsOf(before)[stepsOf(before).length - 1] === 'ます-stem' && before && isWord(before) && isVerb(before)) out[i] = ends(piece, GO_ON);
    else if (/^(?:な|なあ|なぁ)$/.test(piece.text) && (last || musedOn(before))) out[i] = ends(piece, MUSES);
    else if (/^(?:ねえ|ねぇ)$/.test(piece.text) && last) out[i] = ends(piece, SHARES);
    // 誰でも, 誰にでも: no one is asked after
    else if (ANYONE[piece.text] && /^でも$/.test(out[/^[にとへ]$/.test(out[i + 1]?.text ?? '') ? i + 2 : i + 1]?.text ?? '')) out[i] = ends(piece, ANYONE[piece.text], false);
    else if (/^かな[あぁー]+$/.test(piece.text) && last) out[i] = ends(piece, 'I wonder');
    else if (piece.text === 'かも' && last && before!.text !== 'を') out[i] = ends(piece, MAY_BE);
    else if (piece.kind === 'grammar' && piece.text === 'で' && isWord(before) && isVerb(before) && before.text.endsWith('ない') && before.match.steps.includes('Negative') && (closes(out, i) || (ASKING_NOT.test(out[i + 1]?.text ?? '') && closes(out, i + 1)))) {
      out[i] = asGrammar(piece, PLEASE_DONT);
    } else if (piece.kind === 'grammar' && piece.text === 'で' && isWord(before) && isVerb(before) && before.text.endsWith('ない') && before.match.steps.includes('Negative') && !/^(?:は|も|の|す|し)/.test(out[i + 1]?.text ?? '')) {
      // Never the particle で after ない: 怒らないで、気にしないで asks twice; 持たないで出かけた is "without".
      out[i] = asGrammar(piece, asksLater(out, i) ? PLEASE_DONT : WITHOUT);
    } else if (/^(?:何|なん)$/.test(piece.text) && /^でもない$/.test(out[i + 1]?.text ?? '') && isMark(before)) {
      out.splice(i, 2, asGrammar(piece, NOTHING_MUCH, `${piece.text}でもない`));
    } else if (/^(?:嘘|うそ)$/.test(piece.text) && out[i + 1]?.text === 'つけ' && isMark(before) && closes(out, i + 1)) {
      out.splice(i, 2, asGrammar(piece, SURE_YOU_DID, `${piece.text}つけ`));
    } else if (/^(?:もん|もの)$/.test(piece.text) && out[i + 1]?.text === 'か' && deniable(before) && closes(out, i + 1)) {
      out.splice(i, 2, asGrammar(piece, MONKA, `${piece.text}か`));
    } else if (isWord(piece) && saidAlone(out, i)) {
      out[i] = asPhrase(piece);
    }
  }
  return out.map((_, i) => asksNoAbility(out, i)).map((p, i) => {
    // 開けてもかまいませんか: may I?
    if (isWord(p) && /^ても/.test(p.match.steps[p.match.steps.length - 1] ?? '') && mayI(out, i)) return { ...p, teUse: 'may' as const };
    if (!isWord(p) || p.match.steps[p.match.steps.length - 1] !== 'て-form') return p;
    const next = out[i + 1];
    if (next && isWord(next) && /^(?:いい|良い|よい)$/.test(next.match.word.word)) return { ...p, teUse: p.match.steps.includes('Negative') ? ('needless' as const) : ('helped' as const) };
    if (next && isWord(next) && /^(?:居る|おる|いる|遣る)$/.test(next.match.word.word)) return { ...p, teUse: 'helped' as const };
    return asksWithTe(out, i) ? { ...p, teUse: 'asks' as const } : p;
  });
}
