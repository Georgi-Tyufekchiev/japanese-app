/**
 * The sense that fits this line (docs/breakdown.md 7.8): a word's senses against the line's English. Each sense's
 * gloss words are compared with the English (lower case, stop words out, light stemming); a gloss word counts only
 * when no other sense has it, so words shared by several senses never decide. A sense comes back only when it clearly
 * beats the others; otherwise nothing, and the popup keeps the dictionary's order. Pure and shared; gate:
 * sense-match.parser-eval.js (the Tanaka index's sense numbers on the held-out sentences, at least 90% right).
 */
import { notesOf, withoutNotes } from './glossNotes';


/** What matching needs of a sense: its glosses, and its parts of speech when known (a `Sense` of types/kanji.ts fits). */
export interface SenseGlosses {
  readonly glosses: readonly string[];
  readonly pos?: readonly string[];
}

/**
 * Particles, auxiliaries, copulas and conjunctions: the English does not translate them word for word (が, を, ね, も),
 * so their gloss words in the line are chance.
 */
const FUNCTION_POS = /^(prt|aux|aux-v|aux-adj|cop|conj)$/;

/** A gloss that explains rather than translates ("indicates direct object", "used after a verb"): it never matches. */
const EXPLANATION =
  /^(\([^)]*\) )?(indicates|used|expresses|after|suffix|prefix|particle|nominali[sz]ing|creates|denotes|marks|emphasi[sz]es|emphatic|forms|introduces|follows|precedes|added|placed|refers)\b/i;

/** Words that say nothing about the sense, in glosses or in the English. */
const STOP_WORDS: ReadonlySet<string> = new Set(
  (
    'a an the to of in on at by for from with without into onto out off up down over under about as than then ' +
    'and or but not no nor so if when while because though although ' +
    'be am is are was were been being do does did done doing have has had having ' +
    'i me my mine you your yours he him his she her hers it its we us our ours they them their theirs ' +
    'one oneself ones someone something somebody somewhere anyone anything everyone everything ' +
    'this that these those there here what which who whom whose where why how ' +
    'will would shall should can could may might must ' +
    'very too also just only even all any some each every much many more most such ' +
    'etc eg ie esp usu sb sth wo ca ' +
    // Light verbs: they carry many senses and many sentences ("give him a break" is 与える's, not やる's).
    'make get take give go come put set let keep'
  ).split(' '),
);

/** Irregular forms back to the form a gloss uses ("saw" is "see"). */
const IRREGULAR: Readonly<Record<string, string>> = {
  went: 'go', gone: 'go', saw: 'see', seen: 'see', took: 'take', taken: 'take', made: 'make', got: 'get',
  gotten: 'get', gave: 'give', given: 'give', came: 'come', knew: 'know', known: 'know', thought: 'think',
  told: 'tell', said: 'say', found: 'find', left: 'leave', felt: 'feel', kept: 'keep', held: 'hold',
  brought: 'bring', bought: 'buy', caught: 'catch', taught: 'teach', ran: 'run', wrote: 'write', written: 'write',
  spoke: 'speak', spoken: 'speak', broke: 'break', broken: 'break', chose: 'choose', chosen: 'choose', ate: 'eat',
  eaten: 'eat', drank: 'drink', drunk: 'drink', began: 'begin', begun: 'begin', sang: 'sing', sung: 'sing',
  swam: 'swim', drove: 'drive', driven: 'drive', rode: 'ride', ridden: 'ride', fell: 'fall', fallen: 'fall',
  forgot: 'forget', forgotten: 'forget', stood: 'stand', understood: 'understand', met: 'meet', sent: 'send',
  spent: 'spend', built: 'build', lost: 'lose', won: 'win', paid: 'pay', sold: 'sell', slept: 'sleep', sat: 'sit',
  hung: 'hang', laid: 'lay', lain: 'lie', rose: 'rise', risen: 'rise', grew: 'grow', grown: 'grow', threw: 'throw',
  thrown: 'throw', drew: 'draw', drawn: 'draw', flew: 'fly', flown: 'fly', wore: 'wear', worn: 'wear', tore: 'tear',
  torn: 'tear', hid: 'hide', hidden: 'hide', bit: 'bite', bitten: 'bite', fed: 'feed', led: 'lead', heard: 'hear',
  meant: 'mean', woke: 'wake', woken: 'wake', shook: 'shake', shaken: 'shake', stole: 'steal', stolen: 'steal',
  froze: 'freeze', frozen: 'freeze', fought: 'fight', sought: 'seek', struck: 'strike', stuck: 'stick',
  dug: 'dig', lent: 'lend', bent: 'bend', burnt: 'burn', dealt: 'deal', fled: 'flee', shot: 'shoot', slid: 'slide',
  men: 'man', women: 'woman', children: 'child', feet: 'foot', teeth: 'tooth', mice: 'mouse', lives: 'life',
  wives: 'wife', knives: 'knife', leaves: 'leaf',
};

const STEM_LENGTH = 6;

/**
 * A light stem, the same on both sides (consistency matters more than being a real stem): plural and verb endings
 * off, a doubled last consonant and a final e dropped, so "making", "made" and "make" all give "mak"; then cut to
 * STEM_LENGTH letters, so a noun and its verb meet ("satisfied" and "satisfaction", "appointment" and "appoint").
 */
export function stem(word: string): string {
  let w = IRREGULAR[word] ?? word;
  if (w.length > 4 && /ies$/.test(w)) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && /ied$/.test(w)) w = `${w.slice(0, -3)}y`;
  else if (w.length > 5 && /ing$/.test(w)) w = w.slice(0, -3);
  else if (w.length > 4 && /ed$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 4 && /(s|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && /s$/.test(w) && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (w.length > 3 && /([b-df-hj-np-tv-z])\1$/.test(w)) w = w.slice(0, -1);
  if (w.length > 3 && /e$/.test(w)) w = w.slice(0, -1);
  return w.slice(0, STEM_LENGTH);
}

/** The content words of a text, stemmed: lower case, possessives and stop words out. */
export function contentStems(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/'s\b|n't\b|'(ll|re|ve|d|m)\b/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w) && !/^\d+$/.test(w))
    .map(stem);
}

/** Words in brackets ("to take (e.g. a vacation)") are hints, not the sense itself: they count half. */
const BRACKETED_WEIGHT = 0.5;
/** The best sense needs this much, and this much more than the next one. */
const MIN_SCORE = 1;
const MIN_MARGIN = 1;

/** Each stem of a sense's glosses with its weight: 1 outside brackets, BRACKETED_WEIGHT inside only. */
function senseStems(sense: SenseGlosses): Map<string, number> {
  const weights = new Map<string, number>();
  for (const gloss of sense.glosses) {
    if (EXPLANATION.test(gloss)) continue;
    const bracketed = notesOf(gloss).join(' ');
    const plain = withoutNotes(gloss);
    for (const s of contentStems(bracketed)) weights.set(s, Math.max(weights.get(s) ?? 0, BRACKETED_WEIGHT));
    for (const s of contentStems(plain)) weights.set(s, 1);
  }
  return weights;
}

/**
 * The index of the sense that fits the English, or null when none clearly does (no English, fewer than two senses, a
 * particle or auxiliary, no gloss word of its own in the English, or a tie). `others` are the senses of the line's
 * other words: an English word one of their glosses has is theirs, so it is taken out first (いつもテレビばかり:
 * "always" is いつも's, not ばかり's).
 */
export function matchSense(
  senses: readonly SenseGlosses[],
  english: string | null | undefined,
  others: readonly (readonly SenseGlosses[])[] = [],
): number | null {
  if (!english || senses.length < 2 || (senses[0].pos ?? []).some((p) => FUNCTION_POS.test(p))) return null;
  const line = new Set(contentStems(english));
  for (const other of others) for (const sense of other) for (const s of senseStems(sense).keys()) line.delete(s);
  if (line.size === 0) return null;
  const stems = senses.map(senseStems);
  const owners = new Map<string, number>();
  for (const weights of stems) for (const s of weights.keys()) owners.set(s, (owners.get(s) ?? 0) + 1);
  const scores = stems.map((weights) => {
    let score = 0;
    for (const [s, weight] of weights) if (owners.get(s) === 1 && line.has(s)) score += weight;
    return score;
  });
  let best = 0;
  for (let i = 1; i < scores.length; i += 1) if (scores[i] > scores[best]) best = i;
  const second = Math.max(...scores.filter((_, i) => i !== best));
  return scores[best] >= MIN_SCORE && scores[best] - second >= MIN_MARGIN ? best : null;
}
