/**
 * A conjugated form in plain English, from the word's gloss and the breakdown's conjugation steps
 * (utils/deinflect.ts): 食べる + Potential → Negative → Past = "couldn't eat". A literal hint for the sentence
 * card, not a translation: 言われた comes out as "was said", where a translation would say "was told".
 * Returns null when a step has no English template, so the card shows nothing rather than something wrong.
 */
import { withoutNotes } from './glossNotes';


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
  if (past) return negative ? `didn't ${verb}` : pastOf(verb);
  return negative ? `don't ${verb}` : verb;
}

/** A word's gloss as an English base form: "to eat (in a meal)" -> "eat". */
export function baseGloss(gloss: string, verb: boolean): string {
  const plain = withoutNotes(gloss, '').replace(/\s+/g, ' ').trim();
  return verb ? plain.replace(/^to /, '') : plain;
}

/** Verbs English does not say as going on: 知っている is "know", not "is knowing". */
const STATE = /^(?:be .+|know|mean|love|like|want|believe|have|resemble|understand|remember|need|belong|contain|hope)(?: |$)/;

/** 一緒に居よう: "let's be", not "let's is". */
const bare = (said: string): string => said.replace(/^is\b/, 'be').replace(/^isn't\b/, "don't be");

/** Labels that only mark politeness or a spoken variant: they don't change the meaning. */
const NO_CHANGE = new Set(['Polite', 'ねえ: not (rough ない)', 'ん: not (casual ない)', 'ます-stem', 'な: before a noun', 'だ: is', 'き: before a noun (old い)']);

/**
 * `gloss` is the word's first gloss ("to eat", "difficult"); `verb` is whether the word is a verb (else an
 * adjective). Steps as the breakdown gives them, from the dictionary form to the text.
 */
export function englishForm(gloss: string, steps: readonly string[], verb: boolean): string | null {
  const base = baseGloss(gloss, verb);
  if (!base) return null;
  let chain: Element[] = verb ? [{ verb: base }] : [{ verb: 'be' }, { verb: base }];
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
        // わかってきた: "came to understand"
        if ('modal' in chain[0] ? chain[0].modal === 'can' : STATE.test(chain[0].verb)) {
          chain = [{ verb: 'come to' }, ...('modal' in chain[0] ? [{ verb: 'be able to' }, ...chain.slice(1)] : chain)];
          break;
        }
        tail += ' and come (back)';
        break;
      case 'ていく':
      case 'てく': {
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
        tail += ' for someone';
        break;
      case 'てください':
        wrap.push((s) => `please ${bare(s)}`);
        break;
      case 'てもいい':
        chain = [{ modal: 'may' }, ...chain];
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
        chain = [{ verb: 'be easy to' }, ...chain];
        break;
      case 'にくい':
        chain = [{ verb: 'be hard to' }, ...chain];
        break;
      case 'そう':
        // 嫌になりそう: "look like it will become unpleasant"
        if (verb || ('verb' in chain[0] && chain[0].verb === 'become')) chain = [{ verb: 'look like it will' }, ...chain];
        else chain = [{ verb: 'look' }, ...chain.slice(1)];
        break;
      case 'Becomes':
        // 言えなくなる: "can't say any more"; 会いたくなる: "come to want to meet"
        if (negative) tail += ' any more';
        else if ('verb' in chain[0] && chain[0].verb === 'want to') chain = [{ verb: 'come to' }, ...chain];
        else if (!verb) chain = [{ verb: 'become' }, ...chain.slice(1)];
        break;
      case 'Command':
        wrap.push((s) => `${bare(s)}!`);
        break;
      case "Let's (polite)":
      case "Let's / I'll":
        wrap.push((s) => `let's ${bare(s)}`);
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
  let text = [finite(first, past, negative), ...rest.map((e) => ('verb' in e ? e.verb : e.modal))].join(' ');
  // 増えてきた: "increased and came (back)"
  text += past ? tail.replace(' and come', ' and came') : tail;
  if (te) text += ' and …';
  for (const w of wrap) text = w(text);
  return text.replace(/\s+/g, ' ').trim();
}
