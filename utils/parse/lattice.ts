/**
 * A MeCab-style morphological analyser: a lattice over every dictionary word (plus unknown-word candidates built
 * from char.def / unk.def), cheapest path by word cost + connection cost. Pure and dictionary-agnostic: the data
 * (UniDic) comes through `MorphDictionary`, so the same code runs in Jest, the PC reader and the phone.
 * docs/breakdown.md 6.
 *
 * Connection costs: `cost(previous.rightId, next.leftId)`. BOS and EOS use id 0. Spaces are skipped, not tokens.
 */

export interface LexEntry {
  surface: string;
  leftId: number;
  rightId: number;
  cost: number;
  /** Part of speech joined with '-', empty parts left out: 助詞-格助詞, 動詞-一般. */
  pos: string;
  cType: string;
  cForm: string;
  /** Reading in katakana (UniDic's lForm). */
  kana: string;
  lemma: string;
}

export interface CharClass {
  /** Unknown words are tried even where the dictionary has a match. */
  invoke: boolean;
  /** A run of this class may be one unknown word. */
  group: boolean;
  /** Unknown words of 1..length characters of this class are also tried. */
  length: number;
}

export interface MorphDictionary {
  /** Longest surface in the dictionary, in characters (bounds the substrings looked up). */
  readonly maxSurfaceLength: number;
  /** Entries for each surface (a batch, so a database answers with one query). */
  entries(surfaces: readonly string[]): ReadonlyMap<string, readonly LexEntry[]>;
  cost(rightId: number, leftId: number): number;
  /** The char.def class name of a code point ('DEFAULT' when unmapped). */
  charClass(codePoint: number): string;
  classInfo(name: string): CharClass;
  /** The unk.def entries of a class (surface is empty). */
  unknownEntries(name: string): readonly LexEntry[];
}

export interface Morpheme {
  surface: string;
  /** UTF-16 offset in the text, like Piece.start. */
  start: number;
  /** Part of speech parts: ['助詞', '格助詞']. */
  pos: string[];
  lemma: string;
  /** Hiragana reading ('' when unknown). */
  reading: string;
  cType: string;
  cForm: string;
  unknown: boolean;
}

/** Katakana to hiragana (ー and the rest stay). */
export function toHiragana(text: string): string {
  return text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/**
 * UniDic has no entry for these ASCII marks (only the full-width ones), so they are looked up as the full-width
 * form. Same length in UTF-16, so offsets still line up; the morpheme keeps the text as written.
 */
const FULL_WIDTH: Record<string, string> = { ',': '，', ';': '；', '-': '－', '"': '＂', "'": '＇' };

interface Node {
  start: number;
  end: number;
  entry: LexEntry;
  unknown: boolean;
  total: number;
  previous: Node | null;
}

const MAX_GROUP = 1024;

/**
 * Every substring of the text that could be a dictionary word, as `analyse` looks it up (full-width forms of the
 * marks UniDic only has so; no spaces inside). A database-backed dictionary fetches exactly these before analysing.
 */
export function candidateSurfaces(text: string, dict: Pick<MorphDictionary, 'maxSurfaceLength' | 'charClass'>): Set<string> {
  const chars = Array.from(text.normalize('NFC')).map((ch) => FULL_WIDTH[ch] ?? ch);
  const isSpace = chars.map((ch) => dict.charClass(ch.codePointAt(0) ?? 0) === 'SPACE');
  const surfaces = new Set<string>();
  for (let s = 0; s < chars.length; s += 1) {
    if (isSpace[s]) continue;
    let surface = '';
    for (let e = s; e < Math.min(chars.length, s + dict.maxSurfaceLength); e += 1) {
      if (isSpace[e]) break;
      surface += chars[e];
      surfaces.add(surface);
    }
  }
  return surfaces;
}

export function analyse(text: string, dict: MorphDictionary): Morpheme[] {
  const written = Array.from(text.normalize('NFC'));
  const chars = written.map((ch) => FULL_WIDTH[ch] ?? ch);
  const n = chars.length;
  if (n === 0) return [];
  const offsets = [0];
  for (const ch of chars) offsets.push(offsets[offsets.length - 1] + ch.length);
  const classes = chars.map((ch) => dict.charClass(ch.codePointAt(0) ?? 0));
  const isSpace = classes.map((c) => c === 'SPACE');

  // Every substring that could be a word, looked up in one batch.
  const surfaces = candidateSurfaces(text, dict);
  const found = dict.entries([...surfaces]);

  const bos: Node = {
    start: 0,
    end: 0,
    entry: { surface: '', leftId: 0, rightId: 0, cost: 0, pos: 'BOS', cType: '', cForm: '', kana: '', lemma: '' },
    unknown: false,
    total: 0,
    previous: null,
  };
  const endingAt: Node[][] = Array.from({ length: n + 1 }, () => []);
  endingAt[0].push(bos);

  /** The nodes that may come right before a node starting at `s` (spaces in between are skipped). */
  const before = (s: number): Node[] => {
    const out: Node[] = [];
    for (let p = s; ; p -= 1) {
      out.push(...endingAt[p]);
      if (p === 0 || !isSpace[p - 1]) break;
    }
    return out;
  };

  const connect = (node: Node, preds: readonly Node[]): void => {
    let best: Node | null = null;
    let bestTotal = Infinity;
    for (const pred of preds) {
      const total = pred.total + dict.cost(pred.entry.rightId, node.entry.leftId);
      if (total < bestTotal) {
        bestTotal = total;
        best = pred;
      }
    }
    if (best) {
      node.total = bestTotal + node.entry.cost;
      node.previous = best;
      endingAt[node.end].push(node);
    }
  };

  for (let s = 0; s < n; s += 1) {
    if (isSpace[s]) continue;
    const preds = before(s);
    let hasWord = false;
    let surface = '';
    const made: Node[] = [];
    for (let e = s; e < Math.min(n, s + dict.maxSurfaceLength); e += 1) {
      if (isSpace[e]) break;
      surface += chars[e];
      for (const entry of found.get(surface) ?? []) {
        hasWord = true;
        made.push({ start: s, end: e + 1, entry, unknown: false, total: 0, previous: null });
      }
    }
    const info = dict.classInfo(classes[s]);
    if (!hasWord || info.invoke) {
      let run = 1;
      while (s + run < n && classes[s + run] === classes[s] && run < MAX_GROUP) run += 1;
      const lengths = new Set<number>();
      if (info.group) lengths.add(run);
      for (let k = 1; k <= info.length && k <= run; k += 1) lengths.add(k);
      if (lengths.size === 0) lengths.add(1);
      for (const length of lengths) {
        for (const entry of dict.unknownEntries(classes[s])) {
          made.push({
            start: s,
            end: s + length,
            entry: { ...entry, surface: written.slice(s, s + length).join('') },
            unknown: true,
            total: 0,
            previous: null,
          });
        }
      }
    }
    for (const node of made) connect(node, preds);
  }

  // EOS: the cheapest way to finish (EOS has left id 0).
  let last: Node | null = null;
  let lastTotal = Infinity;
  for (const pred of before(n)) {
    const total = pred.total + dict.cost(pred.entry.rightId, 0);
    if (total < lastTotal) {
      lastTotal = total;
      last = pred;
    }
  }
  const out: Morpheme[] = [];
  for (let node = last; node && node !== bos; node = node.previous) {
    const { entry } = node;
    out.unshift({
      surface: node.unknown ? entry.surface : written.slice(node.start, node.end).join(''),
      start: offsets[node.start],
      pos: entry.pos === '' ? [] : entry.pos.split('-'),
      lemma: entry.lemma,
      reading: toHiragana(entry.kana),
      cType: entry.cType,
      cForm: entry.cForm,
      unknown: node.unknown,
    });
  }
  return out;
}
