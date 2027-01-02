/**
 * A conjugated form in plain English, from the word's gloss and the breakdown's conjugation steps
 * (utils/deinflect.ts): 食べる + Potential → Negative → Past = "couldn't eat". A literal hint for the sentence
 * card, not a translation: 言われた comes out as "was said", where a translation would say "was told".
 * Returns null when a step has no English template, so the card shows nothing rather than something wrong.
 */
import { glossParts } from './glossNotes';
import { SURU_VERBS } from './suruVerbs';


/** English verbs whose past or past participle isn't "+ed". */
const IRREGULAR: Record<string, [past: string, participle: string]> = {
  be: ['was', 'been'],
  become: ['became', 'become'],
  begin: ['began', 'begun'],
  break: ['broke', 'broken'],
  bring: ['brought', 'brought'],
  build: ['built', 'built'],
  buy: ['bought', 'bought'],
  catch: ['caught', 'caught'],
  choose: ['chose', 'chosen'],
  come: ['came', 'come'],
  cut: ['cut', 'cut'],
  do: ['did', 'done'],
  draw: ['drew', 'drawn'],
  drink: ['drank', 'drunk'],
  drive: ['drove', 'driven'],
  eat: ['ate', 'eaten'],
  fall: ['fell', 'fallen'],
  feel: ['felt', 'felt'],
  fight: ['fought', 'fought'],
  find: ['found', 'found'],
  fly: ['flew', 'flown'],
  forget: ['forgot', 'forgotten'],
  forgive: ['forgave', 'forgiven'],
  get: ['got', 'got'],
  give: ['gave', 'given'],
  go: ['went', 'gone'],
  grow: ['grew', 'grown'],
  have: ['had', 'had'],
  hear: ['heard', 'heard'],
  hide: ['hid', 'hidden'],
  hit: ['hit', 'hit'],
  hold: ['held', 'held'],
  hurt: ['hurt', 'hurt'],
  keep: ['kept', 'kept'],
  know: ['knew', 'known'],
  lead: ['led', 'led'],
  leave: ['left', 'left'],
  lend: ['lent', 'lent'],
  let: ['let', 'let'],
  lose: ['lost', 'lost'],
  make: ['made', 'made'],
  mean: ['meant', 'meant'],
  meet: ['met', 'met'],
  pay: ['paid', 'paid'],
  put: ['put', 'put'],
  read: ['read', 'read'],
  ride: ['rode', 'ridden'],
  ring: ['rang', 'rung'],
  rise: ['rose', 'risen'],
  run: ['ran', 'run'],
  say: ['said', 'said'],
  see: ['saw', 'seen'],
  sell: ['sold', 'sold'],
  send: ['sent', 'sent'],
  set: ['set', 'set'],
  shake: ['shook', 'shaken'],
  shine: ['shone', 'shone'],
  shoot: ['shot', 'shot'],
  show: ['showed', 'shown'],
  shut: ['shut', 'shut'],
  sing: ['sang', 'sung'],
  sit: ['sat', 'sat'],
  sleep: ['slept', 'slept'],
  speak: ['spoke', 'spoken'],
  spend: ['spent', 'spent'],
  stand: ['stood', 'stood'],
  steal: ['stole', 'stolen'],
  swim: ['swam', 'swum'],
  take: ['took', 'taken'],
  teach: ['taught', 'taught'],
  tell: ['told', 'told'],
  think: ['thought', 'thought'],
  throw: ['threw', 'thrown'],
  understand: ['understood', 'understood'],
  wake: ['woke', 'woken'],
  wear: ['wore', 'worn'],
  win: ['won', 'won'],
  bear: ['bore', 'borne'],
  bite: ['bit', 'bitten'],
  bind: ['bound', 'bound'],
  bend: ['bent', 'bent'],
  blow: ['blew', 'blown'],
  cast: ['cast', 'cast'],
  cling: ['clung', 'clung'],
  dig: ['dug', 'dug'],
  freeze: ['froze', 'frozen'],
  hang: ['hung', 'hung'],
  lay: ['laid', 'laid'],
  lie: ['lay', 'lain'],
  light: ['lit', 'lit'],
  overcome: ['overcame', 'overcome'],
  quit: ['quit', 'quit'],
  seek: ['sought', 'sought'],
  sew: ['sewed', 'sewn'],
  shed: ['shed', 'shed'],
  sink: ['sank', 'sunk'],
  slide: ['slid', 'slid'],
  spin: ['spun', 'spun'],
  split: ['split', 'split'],
  spread: ['spread', 'spread'],
  stick: ['stuck', 'stuck'],
  strike: ['struck', 'struck'],
  sweep: ['swept', 'swept'],
  swing: ['swung', 'swung'],
  tear: ['tore', 'torn'],
  weave: ['wove', 'woven'],
  weep: ['wept', 'wept'],
  withdraw: ['withdrew', 'withdrawn'],
  write: ['wrote', 'written'],
};

const VOWEL = /[aeiou]/;
/** One syllable ending consonant-vowel-consonant doubles its consonant: stop -> stopped, run -> running. */
const doubles = (verb: string) => /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(verb) || /^(?:forget|begin|regret|admit|permit|commit|upset|prefer|refer|occur|control)$/.test(verb);

function regularPast(verb: string): string {
  if (verb.endsWith('e')) return `${verb}d`;
  if (/[^aeiou]y$/.test(verb)) return `${verb.slice(0, -1)}ied`;
  if (doubles(verb)) return `${verb}${verb.slice(-1)}ed`;
  return `${verb}ed`;
}

/** Inflects the first word of a phrase ("look at" -> "looked at"). */
function inflectFirst(phrase: string, inflect: (verb: string) => string): string {
  const [first, ...rest] = phrase.split(' ');
  return [inflect(first), ...rest].join(' ');
}

export const pastOf = (phrase: string) => inflectFirst(phrase, (v) => IRREGULAR[v]?.[0] ?? regularPast(v));
export const participleOf = (phrase: string) => inflectFirst(phrase, (v) => IRREGULAR[v]?.[1] ?? regularPast(v));
export const ingOf = (phrase: string) =>
  inflectFirst(phrase, (v) => {
    if (v === 'be' || v === 'see' || v.endsWith('ee')) return `${v}ing`;
    if (v.endsWith('ie')) return `${v.slice(0, -2)}ying`;
    if (v.endsWith('e') && v.length > 2 && VOWEL.test(v.slice(0, -1))) return `${v.slice(0, -1)}ing`;
    if (doubles(v)) return `${v}${v.slice(-1)}ing`;
    return `${v}ing`;
  });

/**
 * The verb chain: the first element carries tense and negation ("can", "be", "want to" or the verb itself),
 * the rest follow in base form. Modals inflect on their own.
 */
type Element = { modal: 'can' | 'must' | 'may' } | { verb: string };

function finite(first: Element, past: boolean, negative: boolean): string {
  if ('modal' in first) {
    if (first.modal === 'can') return past ? (negative ? "couldn't" : 'could') : negative ? "can't" : 'can';
    if (first.modal === 'must') return past ? (negative ? "didn't have to" : 'had to') : negative ? "don't have to" : 'must';
    return past ? (negative ? "wasn't allowed to" : 'was allowed to') : negative ? 'may not' : 'may';
  }
  const verb = first.verb;
  if (verb === 'be' || verb.startsWith('be ')) {
    const rest = verb.slice(2);
    return (past ? (negative ? "wasn't" : 'was') : negative ? "isn't" : 'is') + rest;
  }
  // 来ていない "hasn't come", 忘れてた "had forgotten"
  if (verb.startsWith('have ')) return (past ? (negative ? "hadn't " : 'had ') : negative ? "hasn't " : 'has ') + verb.slice(5);
  if (verb === 'looks') return past ? (negative ? "didn't look" : 'looked') : negative ? "doesn't look" : 'looks';
  if (past) return negative ? `didn't ${verb}` : pastOf(verb);
  return negative ? `don't ${verb}` : verb;
}

/** The gloss without the notes at its start and end; one between words is part of what it says (as (much) as). */
function withoutMarginNotes(gloss: string): string {
  const parts = glossParts(gloss);
  // only "as (much) as": a note on an object ("take (someone) with one") stays out
  const inside = (i: number) => /\bas $/.test(parts[i - 1]?.text ?? '') && /^ as\b/.test(parts[i + 1]?.text ?? '');
  return parts.map((p, i) => (p.note && !inside(i) ? '' : p.text)).join('');
}

/** A word's gloss as an English base form: "to eat (in a meal)" -> "eat". */
export function baseGloss(gloss: string, verb: boolean): string {
  // A "(not)" in front and a note in the middle carry the meaning: "(not) at all", "as (much) as possible".
  if (gloss === '(not) ever') return 'never';
  const not = gloss.startsWith('(not)') ? '(not) ' : '';
  const plain = `${not}${withoutMarginNotes(gloss.slice(not.length)).replace(/\s+/g, ' ').trim()}`;
  // 二枚: "thin, flat things", short of the dictionary's "counter for thin, flat objects"
  if (/^counter for /.test(plain)) return plain.replace(/^counter for /, '').replace(/\bobjects\b/, 'things');
  return verb ? plain.replace(/^to /, '') : plain;
}

/**
 * The form of a する noun as the verb it makes (出発します "depart"); null for a noun with no verb we know, which is
 * then shown as the noun: never "is departure".
 */
export function suruForm(word: string, gloss: string, steps: readonly string[]): string | null {
  const noun = baseGloss(gloss, false);
  const verb = SURU_VERBS.get(word) ?? (gloss.startsWith('to ') ? noun.replace(/^to /, '') : undefined);
  if (verb === undefined) return null;
  return steps.length === 0 ? verb : englishForm(verb, steps, true, word);
}

/** Is this a する noun here: one the dictionary marks so, or one with する on it (失礼します)? */
export const isSuruUse = (word: { word: string; conjugation: string | null }, text: string): boolean =>
  word.conjugation === 'vs' || (SURU_VERBS.has(word.word) && /^(?:し|す|さ|でき)/.test(text.slice(word.word.length)));

/** Adjectives in Japanese that English says with a verb: 好きです "like", never "is liking". */
const AS_VERBS: Readonly<Record<string, string>> = { liking: 'like', like: 'like', wanting: 'want', want: 'want', disliking: 'dislike', dislike: 'dislike' };
/** What they are before a noun (好きな人). */
const BEFORE_NOUN: Readonly<Record<string, string>> = { like: 'liked', want: 'wanted', dislike: 'disliked' };

const ONE_ADVERB = new Set(['seriously', 'carefully', 'really', 'reluctantly', 'not especially']);

/** Verbs whose ている is how things are after it happened, not something going on (開いている "is open"). */
const RESULTS: Readonly<Record<string, string>> = {
  開く: 'be open', 閉まる: 'be closed', 閉じる: 'be closed', 忘れる: 'have forgotten', 来る: 'have come', 行く: 'have gone', 帰る: 'have gone home',
  知る: 'know', 結婚: 'be married', 死ぬ: 'be dead', 着く: 'have arrived', 到着: 'have arrived', 壊れる: 'be broken', 終わる: 'be over', 始まる: 'have started',
  座る: 'be sitting', 立つ: 'be standing', 持つ: 'have', 合う: 'fit', 違う: 'be different', 居る: 'be', 有る: 'be', 住む: 'live', 暮らす: 'live', 消える: 'be gone', 落ちる: 'have fallen', 割れる: 'be cracked', 汚れる: 'be dirty',
  濡れる: 'be wet', 乾く: 'be dry', 晴れる: 'be sunny', 曇る: 'be cloudy', 太る: 'be fat', 痩せる: 'be thin', 疲れる: 'be tired', 起きる: 'be up',
  決まる: 'be decided', 止まる: 'be stopped', 残る: 'be left', 並ぶ: 'be lined up', 倒れる: 'be down', 破れる: 'be torn', 空く: 'be empty',
  混む: 'be crowded', 覚える: 'remember', 似る: 'resemble', 出掛ける: 'be out', 生きる: 'be alive',
};

/** て-form + 来る / 行く, where the pair says more than "and come": by the verb they are written on. */
const COMING: Readonly<Record<string, string>> = {
  帰る: 'come back', 返る: 'come back', 戻る: 'come back', 出る: 'come out', 入る: 'come in', 持つ: 'bring', 連れる: 'bring along', 行く: 'go and come back',
  買う: 'go and buy', 忘れる: 'leave behind', 歩く: 'come walking', 走る: 'come running', 飛ぶ: 'come flying', 降る: 'start to fall', 増える: 'start to increase',
  分かる: 'come to understand', 遣る: 'come along', 送る: 'send over',
};
const GOING: Readonly<Record<string, string>> = {
  帰る: 'go back', 出る: 'go out', 入る: 'go in', 持つ: 'take', 連れる: 'take', 付く: 'keep up', 飛ぶ: 'fly away', 遣る: 'get by', 生きる: 'go on living',
};

const THERE_IS: Readonly<Record<string, readonly string[]>> = {
  'there are times': ['there are times', 'there were times', 'it never happens', 'it never happened'],
  'there is': ['there is', 'there was', 'there isn’t', 'there wasn’t'],
};

/** Intransitive verbs in the passive: what happened to someone (雨に降られる "be rained on"). */
const SUFFERED: Readonly<Record<string, string>> = { 怒る: 'be scolded', 降る: 'get rained on', 笑う: 'be laughed at', 待つ: 'be waited for', 話す: 'be talked to' };
/** Intransitive verbs whose passive (something happens to someone) has no English passive: the plain verb stands. */
const PLAIN_PASSIVE = new Set(['行く', '死ぬ', '泣く', '来る', '住む', '起こる', '座る', '走る', '歩く', '帰る', '戻る', '泳ぐ', '着く', '進む', '終わる', '立つ', '勝つ', '違う', '向かう', '働く']);
/** What nobody chooses to do: its よう is "will probably", its やすい "tends to". */
const HAPPENS = new Set(['驚く', '起こる', '生まれる', '分かる', '困る', '降る', '出来る', '有る', '無い', '死ぬ', '落ちる', '壊れる', '忘れる', '聞こえる', '見える']);

/** Verbs English does not say as going on: 知っている is "know", not "is knowing". */
const STATE = /^(?:be .+|know|mean|love|like|dislike|want|believe|have|resemble|understand|remember|need|belong|contain|hope)(?: |$)/;

/** 一緒に居よう: "let's be", not "let's is". */
const bare = (said: string): string => said.replace(/^is\b/, 'be').replace(/^isn't\b/, "don't be");

/** Labels that only mark politeness or a spoken variant: they don't change the meaning. */
const NO_CHANGE = new Set(['Polite', 'ねえ: not (rough ない)', 'ん: not (casual ない)', 'ます-stem', 'な: before a noun', 'だ: is', 'き: before a noun (old い)']);

/**
 * `gloss` is the word's first gloss ("to eat", "difficult"); `verb` is whether the word is a verb (else an
 * adjective). Steps as the breakdown gives them, from the dictionary form to the text.
 */
export function englishForm(gloss: string, steps: readonly string[], verb: boolean, word = ''): string | null {
  let base = baseGloss(gloss, verb);
  if (!base) return null;
  const asVerb = verb ? undefined : AS_VERBS[base];
  if (asVerb) {
    if (steps.includes('な: before a noun')) return BEFORE_NOUN[asVerb];
    base = asVerb;
    verb = true;
  }
  // マジで, 丁寧に said as one English adverb: no "is … and".
  if (ONE_ADVERB.has(base) && steps.length === 1 && /^(?:で|に)/.test(steps[0])) return base;
  // ことがある: "there are times", never "don't there are times"
  if (Object.hasOwn(THERE_IS, base)) {
    const past = steps.some((s) => /past|Past/.test(s));
    const not = steps.some((s) => /negative|Negative/.test(s));
    return steps.every((s) => /^(?:Past|Polite|Polite past|Negative|Polite negative|Polite past negative)$/.test(s)) ? THERE_IS[base][(past ? 1 : 0) + (not ? 2 : 0)] : base;
  }
  // いけない "must not", 方がいい "had better": no adjective to put "is" before
  if (!verb && /^(?:must|had better|cannot|can’t|can't|should|want to)\b/.test(base)) return steps.every((s) => NO_CHANGE.has(s)) ? base : null;
  // 下手な人: the adjective alone, no "is".
  if (!verb && steps.length === 1 && steps[0] === 'な: before a noun') return base;
  // 聞こえる "can hear": the "can" takes the negative and the past as any other does
  let chain: Element[] = verb && base.startsWith('can ') ? [{ modal: 'can' }, { verb: base.slice(4) }] : verb ? [{ verb: base }] : [{ verb: 'be' }, { verb: base }];
  let past = false;
  let negative = false;
  let tail = '';
  /** Applied to the finished phrase, innermost first: "please %", "if %". */
  const wrap: ((s: string) => string)[] = [];
  /** A て-form waiting for a helper (ている, てしまう...); if none follows, it means "… and". */
  let te = false;

  const headIng = () => {
    const [first, ...rest] = chain;
    if (!('verb' in first)) return null;
    return [ingOf(first.verb), ...rest.map((e) => ('verb' in e ? e.verb : e.modal))].join(' ');
  };
  const baseText = () => chain.map((e) => ('verb' in e ? e.verb : e.modal)).join(' ');

  for (const [n, step] of steps.entries()) {
    const label = step.includes(': ') && step !== 'ねえ: not (rough ない)' ? step.split(':')[0] : step;
    if (step !== 'て-form' && te && !/^(て|で|ちゃ|じゃ|ちま|じま|と|ど)/.test(label)) {
      // The て-form was followed by something that isn't a helper.
      return null;
    }
    if (te && /^(て|で|ちゃ|じゃ|ちま|じま|と|ど)/.test(label)) te = false;
    if (NO_CHANGE.has(step)) continue;
    switch (label) {
      case 'Polite negative':
      case 'Negative':
        negative = true;
        break;
      case 'Polite past':
      case 'Past':
        past = true;
        break;
      case 'Polite past negative':
        past = true;
        negative = true;
        break;
      case 'て-form':
      case 'で':
        te = true;
        break;
      case 'Potential (can)':
      case 'Potential (can, ら dropped)':
        chain = [{ modal: 'can' }, ...chain];
        break;
      case 'Potential / passive':
      case 'Passive': {
        if (label === 'Potential / passive') {
          chain = [{ modal: 'can' }, ...chain];
          break;
        }
        const [first, ...rest] = chain;
        if (PLAIN_PASSIVE.has(word) && chain.length === 1) break;
        const suffered = Object.hasOwn(SUFFERED, word) && chain.length === 1 ? SUFFERED[word] : undefined;
        if (suffered) {
          chain = [{ verb: suffered }];
          break;
        }
        // "be angry" or "get angry" in the passive doesn't read as English.
        if (!('verb' in first) || /^(be|get|become)( |$)/.test(first.verb)) return null;
        chain = [{ verb: 'be' }, { verb: participleOf(first.verb) }, ...rest];
        break;
      }
      case 'Causative (make / let)':
        chain = [{ verb: 'make someone' }, ...chain];
        break;
      case 'Made to (causative passive)':
        chain = [{ verb: 'be made to' }, ...chain];
        break;
      case 'Want to':
        chain = [{ verb: 'want to' }, ...chain];
        break;
      case 'てほしい':
        chain = [{ verb: 'want someone to' }, ...chain];
        break;
      case 'ている':
      case 'てる':
      case 'てらっしゃる': {
        // 遊べてない: "hasn't been able to play"
        if ('modal' in chain[0] && chain[0].modal === 'can') {
          if (steps.includes('Potential / passive')) {
            // 考えられている "is thought": with ている the shared form is the passive
            const [, held, ...rest] = chain;
            if (!held || !('verb' in held) || /^(be|get|become)( |$)/.test(held.verb)) return null;
            chain = PLAIN_PASSIVE.has(word) ? [held, ...rest] : [{ verb: 'be' }, { verb: participleOf(held.verb) }, ...rest];
            if (!PLAIN_PASSIVE.has(word)) break;
          } else {
            chain = [{ verb: 'have been able to' }, ...chain.slice(1)];
            break;
          }
        }
        if (Object.hasOwn(RESULTS, word) && chain.length === 1) {
          chain = [{ verb: RESULTS[word] }];
          break;
        }
        if ('verb' in chain[0] && chain[0].verb === 'live') {
          chain = [{ verb: 'be alive' }, ...chain.slice(1)];
          break;
        }
        if ('verb' in chain[0] && STATE.test(chain[0].verb)) break;
        const ing = headIng();
        if (!ing) return null;
        chain = [{ verb: 'be' }, { verb: ing }];
        break;
      }
      case 'てある': {
        const [first, ...rest] = chain;
        if (!('verb' in first)) return null;
        chain = [{ verb: 'have been' }, { verb: participleOf(first.verb) }, ...rest];
        break;
      }
      case 'てしまう':
      case 'ちゃう':
      case 'ちまう': {
        // 許せちゃう: "can forgive"; 投げちゃえ: "just throw!", 恋しちゃおう: "let's just fall in love"
        if ('modal' in chain[0]) break;
        if (/^(?:Command|Let's)/.test(steps[n + 1] ?? '')) {
          wrap.push((s) => `just ${bare(s)}`);
          break;
        }
        const ing = headIng();
        if (!ing) return null;
        chain = [{ verb: 'end up' }, { verb: ing }];
        break;
      }
      case 'てみる': {
        const ing = headIng();
        if (!ing) return null;
        chain = [{ verb: 'try' }, { verb: ing }];
        break;
      }
      case 'ておく':
      case 'とく':
        tail += ' in advance';
        break;
      case 'てくる':
        // 電話がかかってきた: "got a call", no "and came"
        if (word === '掛かる' && 'verb' in chain[0] && /call/.test(chain[0].verb)) break;
        // 生まれてきた "was born": nothing comes
        if (word === '生まれる') break;
        if (Object.hasOwn(COMING, word) && chain.length === 1) {
          chain = [{ verb: COMING[word] }];
          break;
        }
        // ついてきた: "followed"; 自信がついてきた: "was gained"
        if (/^(?:follow|be gained)$/.test(base) && word === '付く') break;
        // わかってきた: "came to understand"
        if ('modal' in chain[0] ? chain[0].modal === 'can' : STATE.test(chain[0].verb)) {
          chain = [{ verb: 'come to' }, ...('modal' in chain[0] ? [{ verb: 'be able to' }, ...chain.slice(1)] : chain)];
          break;
        }
        tail += ' and come (back)';
        break;
      case 'ていく':
      case 'てく': {
        // ついてって: "follow"; ついていけない stays "can't keep up"
        if (base === 'follow' && word === '付く' && !steps.some((s) => s.startsWith('Potential'))) break;
        if (Object.hasOwn(GOING, word) && chain.length === 1) {
          chain = [{ verb: GOING[word] }];
          break;
        }
        if ('modal' in chain[0]) break;
        // 消えていく: "go on disappearing"
        const ing = headIng();
        if (!ing) return null;
        chain = [{ verb: 'go on' }, { verb: ing }];
        break;
      }
      case 'てもらう':
        chain = [{ verb: 'have someone' }, ...chain];
        break;
      case 'てくれる':
        tail += ' for me';
        break;
      case 'てあげる':
      case 'てやる':
        tail += ' for someone';
        break;
      case 'てください':
        wrap.push((s) => `please ${bare(s)}`);
        break;
      case 'てもいい':
        // 急がなくてもいい: "don't have to hurry", never "may not"
        chain = [{ modal: negative ? 'must' : 'may' }, ...chain];
        break;
      case 'てはいけない':
        chain = [{ modal: 'must' }, ...chain];
        negative = !negative;
        if (negative) {
          // "must not", not "don't have to".
          wrap.push((s) => s.replace(/^don't have to/, 'must not'));
        }
        break;
      case 'ても':
      case 'たって':
        wrap.push((s) => `even if … ${s}`);
        break;
      case 'ちゃ':
        wrap.push((s) => `if … ${s}`);
        break;
      case 'なければならない':
      case 'なきゃ':
      case 'なくちゃ':
        negative = false;
        chain = [{ modal: 'must' }, ...chain];
        break;
      case 'ずに':
        wrap.push(() => `without ${headIng() ?? `being able to ${chain.slice(1).map((e) => ('verb' in e ? e.verb : e.modal)).join(' ')}`}`);
        break;
      case 'ず':
      case 'ぬ':
      case 'ざる':
        negative = true;
        break;
      case 'ながら':
        wrap.push(() => `while ${headIng() ?? baseText()}`);
        break;
      case 'なさい':
        wrap.push((s) => `${s}!`);
        break;
      case 'すぎる':
        tail += verb ? ' too much' : '';
        if (!verb) chain = [{ verb: 'be too' }, ...chain.slice(1)];
        break;
      case 'やすい':
        chain = [{ verb: HAPPENS.has(word) ? 'tend to' : 'be easy to' }, ...chain];
        break;
      case 'にくい':
        chain = [{ verb: 'be hard to' }, ...chain];
        break;
      case 'そう':
        // 嫌になりそう: "look like it will become unpleasant"
        if (verb || ('verb' in chain[0] && chain[0].verb === 'become')) chain = [{ verb: 'look like it will' }, ...chain];
        else chain = [{ verb: 'looks' }, ...chain.slice(1)];
        break;
      case 'Becomes':
        // 言えなくなる: "can't say any more"; 会いたくなる: "come to want to meet"
        if (negative) tail += ' any more';
        else if (asVerb) chain = [{ verb: 'come to' }, ...chain];
        else if ('verb' in chain[0] && chain[0].verb === 'want to') chain = [{ verb: 'come to' }, ...chain];
        else if (!verb) chain = [{ verb: 'become' }, ...chain.slice(1)];
        break;
      case 'Command':
        // 下さい: "please", not "give!"
        wrap.push((s) => (/^(?:下さる|くださる)$/.test(word) ? 'please' : `${bare(s).replace(/^is\b/, 'be')}!`));
        break;
      case "Let's (polite)":
      case "Let's / I'll":
        wrap.push((s) => (HAPPENS.has(word) ? `will probably ${bare(s)}` : `let's ${bare(s)}`));
        break;
      case 'たら':
      case 'ば':
      case 'りゃ':
      case 'りゃあ':
      case 'や':
      case 'やあ':
      case 'なら':
        wrap.push((s) => `if … ${s}`);
        break;
      case 'たり':
        wrap.push(() => `things like ${headIng() ?? baseText()}`);
        break;
      default:
        return null;
    }
  }

  const [first, ...rest] = chain;
  let text = [finite(first, past, negative), ...rest.map((e) => ('verb' in e ? e.verb : e.modal))].join(' ').replace(/^(can|can't|could|couldn't) be able to /, '$1 ').replace(/\bbeen been\b/, 'been');
  // 増えてきた: "increased and came (back)"
  text += past ? tail.replace(' and come', ' and came') : tail;
  if (te) text += ' and …';
  for (const w of wrap) text = w(text);
  return text.replace(/\s+/g, ' ').trim();
}
