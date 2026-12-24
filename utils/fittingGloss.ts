import type { FeedLine, SongPiece } from './reelsFeed';

/**
 * Which of a word's dictionary meanings a song line uses (docs/songs.md 11.10): 携帯 is "carrying" first in the dictionary,
 * but "mobile phone" in a line whose English says "phone". A meaning is taken when all its own words stand in the line's
 * translation; else the dictionary's first stays. The words shown are always the dictionary's. Pure.
 */

/** Words that say nothing about which meaning it is. */
const EMPTY = new Set(
  'a an the to be is am are was were of in on at by for with and or not no it its one ones oneself someone somebody something somewhere sb sth do does did have has had get got go come make take up out off as from that this so very my your his her our their i you he she we they me him us them ok okay'.split(' '),
);
/** Verbs whose forms no rule gives. */
const IRREGULAR: Readonly<Record<string, string>> = {
  rang: 'ring', rung: 'ring', saw: 'see', seen: 'see', fell: 'fall', fallen: 'fall', felt: 'feel', knew: 'know', known: 'know', thought: 'think', told: 'tell', said: 'say',
  sang: 'sing', sung: 'sing', ran: 'run', began: 'begin', begun: 'begin', broke: 'break', broken: 'break', held: 'hold', kept: 'keep', left: 'leave', lost: 'lose', met: 'meet',
  found: 'find', forgot: 'forget', forgotten: 'forget', heard: 'hear', shone: 'shine', slept: 'sleep', stood: 'stand', woke: 'wake', woken: 'wake', wrote: 'write', written: 'write',
  gave: 'give', given: 'give', chose: 'choose', chosen: 'choose', caught: 'catch', drew: 'draw', drawn: 'draw', flew: 'fly', flown: 'fly', hid: 'hide', hidden: 'hide', eyes: 'eye',
  feet: 'foot', children: 'child', men: 'man', women: 'woman', lives: 'life', dying: 'die', lying: 'lie',
};

/** One English word without its ending, so "rings", "ringing" and "ring" are the same. */
function stem(word: string): string {
  const w = IRREGULAR[word] ?? word;
  if (w.length <= 3) return w;
  const cut = w.replace(/(?:'s|ies|ied)$/, (end) => (end === "'s" ? '' : 'y')).replace(/(?:ing|ed|es|s)$/, '');
  const base = cut.length >= 3 ? cut : w;
  // running -> run, hope / hoping -> hop
  return base.replace(/([b-df-hj-km-np-tv-z])\1$/, '$1').replace(/e$/, '');
}

/** The words of an English text that carry its meaning, each without its ending. */
export const stems = (text: string): string[] =>
  (text.toLowerCase().replace(/[’`]/g, "'").match(/[a-z][a-z']*/g) ?? []).filter((w) => !EMPTY.has(w)).map(stem);

const plain = (gloss: string): string => gloss.replace(/\([^)]*\)/g, ' ');

/** The longest gloss shown under a word. */
const GLOSS_MAX = 40;
/** Two glosses if they fit, else the first, else the first without its bracketed notes: never a word cut in half unless one gloss is that long. */
export function shortGloss(glosses: readonly string[]): string {
  const [first = '', second] = glosses;
  const both = second === undefined ? first : `${first}; ${second}`;
  if (both.length <= GLOSS_MAX) return both;
  if (first.length <= GLOSS_MAX) return first;
  const bare = plain(first).replace(/\s+/g, ' ').replace(/\s+([,;.])/g, '$1').trim();
  if (bare !== '' && bare.length <= GLOSS_MAX) return bare;
  const text = bare || first;
  return `${text.slice(0, text.lastIndexOf(' ', GLOSS_MAX - 1))}…`;
}

/** The gloss to show: the fitting meaning with the word that fits first, at most two; null when none fits the English. `taken`: English that other words of the line say. */
export function fittingGloss(senses: readonly (readonly string[])[], english: string, taken: ReadonlySet<string> = new Set()): string | null {
  const said = new Set(stems(english).filter((s) => !taken.has(s)));
  if (said.size === 0) return null;
  for (const glosses of senses) {
    const fits = glosses.find((g) => {
      const own = stems(plain(g));
      return own.length > 0 && own.every((s) => said.has(s));
    });
    if (fits) return shortGloss([fits, ...glosses.filter((g) => g !== fits)]);
  }
  return null;
}

/** A song's lines with each word's meaning as the line's translation has it; lines without one stay as they are. */
export function fitLineGlosses(lines: readonly FeedLine[], translation: Readonly<Record<number, string>>, senses: ReadonlyMap<number, readonly (readonly string[])[]>): FeedLine[] {
  return lines.map((line) => {
    const english = translation[line.i];
    if (!english || line.pieces.length === 0) return line;
    let changed = false;
    // "hearts" is 心 in 心の奥, so it is not a meaning of 奥 as well.
    const words = stems(english);
    const saidBy = new Map<string, number>();
    for (const piece of line.pieces) {
      if (piece.kind !== 'word' || piece.wordId == null || !piece.gloss) continue;
      const own = stems(plain(piece.gloss.split(';')[0]));
      if (own.length > 0 && own.every((s) => words.includes(s))) for (const s of own) if (words.indexOf(s) === words.lastIndexOf(s) && !saidBy.has(s)) saidBy.set(s, piece.wordId);
    }
    const pieces = line.pieces.map((piece): SongPiece => {
      const own = piece.kind === 'word' && !piece.settled && piece.wordId != null ? senses.get(piece.wordId) : undefined;
      const taken = new Set([...saidBy].filter(([, id]) => id !== piece.wordId).map(([s]) => s));
      const gloss = own ? fittingGloss([[...(piece.gloss ?? '').split('; ')], ...own], english, taken) : null;
      if (!gloss || (gloss === piece.gloss && !piece.open)) return piece;
      changed = true;
      const { open: _open, ...sure } = piece;
      return { ...sure, gloss };
    });
    return changed ? { ...line, pieces } : line;
  });
}
