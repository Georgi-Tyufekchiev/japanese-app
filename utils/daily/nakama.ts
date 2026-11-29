import type { DailyLevel } from '@/types/daily';

import { adjectiveLinker } from '@/utils/conjugation';

import { isBlockedWord, VAGUE_FOR_MEANING } from './blocklist';
import {
  foldKana,
  inWordPool,
  isExpression,
  isUsuallyKana,
  kanjiOf,
  type DailyKanji,
  type DailyWord,
} from './levels';
import { dayNumber, rotationIndex } from './rotation';
import { createRandom, dailySeed, hashString, NoPuzzleError, type Random } from './seed';

/**
 * 仲間 Nakama (docs/daily-games.md 3.1): 16 words, 4 hidden groups of 4. The checker tests what the learner sees: every
 * label is a predicate over the tile as shown (its kana or kanji, the parts as drawn, JMdict's codes), applied to all
 * 16 tiles, so a word that also fits another group's label rejects the board.
 */

export const NAKAMA_MISTAKES = 4;
/** Boards tried for a day's kinds; the one with the most red herrings wins. */
const BOARD_TRIES = 150;
/** How many sets of kinds are tried before the day's blocks are widened. */
const KIND_ROUNDS = 4;
/** Groups (or words, for single-group kinds) each kind reserves per day from its fixed order. */
const DAY_BLOCK = 4;
const WORD_BLOCK = 7;

export type NakamaKind = 'kanji' | 'reading' | 'part' | 'sound' | 'meaning' | 'naI' | 'ruTrap' | 'transitive';

/** Easiest to trickiest: the order the groups are revealed in and coloured by. */
export const NAKAMA_KINDS: readonly NakamaKind[] = ['kanji', 'reading', 'part', 'sound', 'meaning', 'naI', 'ruTrap', 'transitive'];

/** The level a kind joins at (3.1's table). */
const KIND_FROM: Record<NakamaKind, DailyLevel> = {
  kanji: 5,
  naI: 5,
  reading: 4,
  part: 4,
  meaning: 4,
  ruTrap: 4,
  transitive: 4,
  sound: 3,
};

/** Parts as KanjiVG draws them that make a fair group, with their names. Common strokes (口, 一, 丿) would fit too much. */
export const PART_NAMES: Readonly<Record<string, string>> = {
  氵: 'water',
  亻: 'person',
  扌: 'hand',
  忄: 'heart',
  艹: 'grass',
  '⻌': 'movement',
  宀: 'roof',
  糸: 'thread',
  言: 'words',
  刂: 'knife',
  疒: 'sickness',
  礻: 'altar',
  衤: 'clothing',
  竹: 'bamboo',
  金: 'metal',
  雨: 'rain',
  門: 'gate',
  彳: 'going',
  犭: 'animal',
  貝: 'shell',
  女: 'woman',
  木: 'tree',
  火: 'fire',
  灬: 'fire',
  石: 'stone',
  目: 'eye',
  足: 'foot',
  車: 'vehicle',
  食: 'food',
  馬: 'horse',
  魚: 'fish',
  鳥: 'bird',
  虫: 'insect',
  頁: 'head',
  禾: 'grain',
  米: 'rice',
  田: 'field',
  力: 'power',
  心: 'heart',
  攵: 'strike',
  王: 'king',
};

/** A u-verb ending in -iru / -eru looks like a ru-verb (帰る, 入る, 知る); the same rule as utils/grammarNotes.ts. */
const LOOKS_LIKE_RU_VERB = /[いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ]る$/;

export type NakamaLabel =
  | { kind: 'kanji'; kanji: string }
  | { kind: 'reading'; kanji: string; reading: string }
  | { kind: 'part'; part: string; name: string }
  | { kind: 'sound'; reading: string }
  | { kind: 'meaning'; anchor: number; anchorText: string; gloss: string; members: number[] }
  | { kind: 'naI' }
  | { kind: 'ruTrap' }
  | { kind: 'transitive' };

/** A word on the board, with what the learner can see of it. */
export interface NakamaTile {
  wordId: number;
  word: string;
  reading: string;
  /** As shown: kana when usually written in kana, な after a な-adjective (static 有名な). */
  text: string;
  gloss: string;
  jlpt: number | null;
  /** The kanji of `text`. */
  kanji: string[];
  /** On-readings (hiragana) of the kanji in `text`, as the word reads them. */
  onReadings: { kanji: string; reading: string }[];
  /** The parts as drawn of the kanji in `text`. */
  parts: string[];
  conjugation: string | null;
  /** Mainly a な-adjective (its first sense), not a noun that can take な. */
  mainlyNa: boolean;
  /** Shown as a verb (a する-noun is shown as a noun). */
  verb: boolean;
  vt: boolean;
  vi: boolean;
  /** Synonyms of this word among the board's other words. */
  related: number[];
}

export interface NakamaGroup {
  label: NakamaLabel;
  /** The label as shown after solving ("with 会", "生 read しょう"). */
  text: string;
  /** A short note for the label. */
  note?: string;
  /** Word ids. */
  members: number[];
}

export interface NakamaPuzzle {
  day: string;
  level: DailyLevel;
  /** Easiest to trickiest. */
  groups: NakamaGroup[];
  /** The 16 tiles in the order they are laid out. */
  tiles: NakamaTile[];
  /** Tiles that look as if they belong to another group (分ける beside "分 read ぶん"). */
  herrings: number;
}

/** What one kanji in a word is read as (word_kanji). */
export interface WordKanjiReading {
  kanji: string;
  /** As listed in KANJIDIC: katakana on-readings, kun-readings with '.' before okurigana. */
  reading: string | null;
  type: 'on' | 'kun' | null;
}

export interface SynonymRow {
  wordId: number;
  meaning: number;
  relatedId: number;
}

export interface NakamaData {
  words: readonly DailyWord[];
  kanji: readonly DailyKanji[];
  readings: ReadonlyMap<number, readonly WordKanjiReading[]>;
  synonyms: readonly SynonymRow[];
}

export const isShownVerb = (conjugation: string | null): boolean =>
  conjugation !== null && conjugation.startsWith('v') && conjugation !== 'vs';

const shownText = (w: DailyWord): string =>
  `${isUsuallyKana(w) ? w.reading : w.word}${adjectiveLinker(w.conjugation)}`;

/** Whether a tile fits a label: what the checker applies to every tile and every label. */
export function fitsLabel(tile: NakamaTile, label: NakamaLabel): boolean {
  switch (label.kind) {
    case 'kanji':
      return tile.kanji.includes(label.kanji);
    case 'reading':
      return tile.onReadings.some((r) => r.kanji === label.kanji && r.reading === label.reading);
    case 'part':
      return tile.parts.includes(label.part);
    case 'sound':
      return foldKana(tile.reading) === label.reading;
    case 'meaning':
      return label.members.includes(tile.wordId) || tile.related.some((id) => label.members.includes(id));
    case 'naI':
      return tile.conjugation === 'adj-na' && tile.reading.endsWith('い');
    case 'ruTrap':
      return tile.conjugation === 'v5r' && LOOKS_LIKE_RU_VERB.test(tile.reading);
    case 'transitive':
      return tile.verb && tile.vt;
  }
}

/** A tile in another group that looks as if it fits this label, without fitting it. */
function teases(tile: NakamaTile, label: NakamaLabel): boolean {
  switch (label.kind) {
    case 'reading':
      return tile.kanji.includes(label.kanji);
    case 'naI':
      return tile.conjugation === 'adj-i';
    case 'ruTrap':
      return tile.conjugation === 'v1' && LOOKS_LIKE_RU_VERB.test(tile.reading);
    case 'transitive':
      return tile.verb && tile.vi;
    default:
      return false;
  }
}

export function labelText(label: NakamaLabel): string {
  switch (label.kind) {
    case 'kanji':
      return `with ${label.kanji}`;
    case 'reading':
      return `${label.kanji} read ${label.reading}`;
    case 'part':
      return `${label.part} ${label.name}`;
    case 'sound':
      return `all read ${label.reading}`;
    case 'meaning':
      return `like ${label.anchorText} (${label.gloss})`;
    case 'naI':
      return 'な-adjectives ending in い';
    case 'ruTrap':
      return 'look like る-verbs, but are う-verbs';
    case 'transitive':
      return 'take を (transitive)';
  }
}

function labelNote(label: NakamaLabel): string | undefined {
  switch (label.kind) {
    case 'naI':
      return 'The い is part of the word, not an ending: they still take な (きれいな花).';
    case 'ruTrap':
      return 'They end in -iru or -eru but conjugate as う-verbs: 帰る → 帰らない, 帰ります.';
    case 'transitive':
      return 'Something is done to an object, marked with を.';
    case 'reading':
      return `Other words with ${label.kanji} on the board read it another way.`;
    default:
      return undefined;
  }
}

/** Problems with a board; empty when every tile fits exactly its own group's label. */
export function checkNakama(puzzle: NakamaPuzzle): string[] {
  const problems: string[] = [];
  if (puzzle.groups.length !== 4) problems.push(`${puzzle.groups.length} groups, not 4`);
  if (puzzle.tiles.length !== 16) problems.push(`${puzzle.tiles.length} tiles, not 16`);
  const texts = new Set(puzzle.tiles.map((t) => t.text));
  if (texts.size !== puzzle.tiles.length) problems.push('two tiles look the same');
  const byId = new Map(puzzle.tiles.map((t) => [t.wordId, t]));
  const owner = new Map<number, number>();
  puzzle.groups.forEach((group, g) => {
    if (group.members.length !== 4) problems.push(`${group.text}: ${group.members.length} words`);
    for (const id of group.members) {
      if (owner.has(id)) problems.push(`${byId.get(id)?.text ?? id} in two groups`);
      owner.set(id, g);
    }
  });
  for (const tile of puzzle.tiles) {
    const own = owner.get(tile.wordId);
    if (own === undefined) {
      problems.push(`${tile.text} in no group`);
      continue;
    }
    puzzle.groups.forEach((group, g) => {
      const fits = fitsLabel(tile, group.label);
      if (g === own && !fits) problems.push(`${tile.text} doesn't fit ${group.text}`);
      if (g !== own && fits) problems.push(`${tile.text} also fits ${group.text}`);
    });
  }
  for (const group of puzzle.groups) {
    if (group.label.kind === 'part') {
      const kanji = group.members.map((id) => byId.get(id)?.kanji.join('') ?? '');
      if (new Set(kanji).size !== kanji.length) problems.push(`${group.text}: the same kanji twice`);
    }
    if (group.label.kind !== 'kanji') continue;
    // "with 研": 研究, 研究者, 研究室 are one idea, not three words.
    const { kanji } = group.label;
    const seen = new Set<string>();
    for (const id of group.members) {
      for (const k of byId.get(id)?.kanji ?? []) {
        if (k === kanji) continue;
        if (seen.has(k)) problems.push(`${group.text}: two words share ${k}`);
        seen.add(k);
      }
    }
  }
  return problems;
}

export function countHerrings(puzzle: Pick<NakamaPuzzle, 'groups' | 'tiles'>): number {
  const owner = new Map<number, number>();
  puzzle.groups.forEach((group, g) => group.members.forEach((id) => owner.set(id, g)));
  let count = 0;
  for (const tile of puzzle.tiles)
    puzzle.groups.forEach((group, g) => {
      if (g !== owner.get(tile.wordId) && teases(tile, group.label)) count += 1;
    });
  return count;
}

/** A group a kind can offer: its label and the words that may fill it. */
interface Candidate {
  key: string;
  label: NakamaLabel;
  words: NakamaTile[];
}

export interface NakamaIndex {
  level: DailyLevel;
  kinds: NakamaKind[];
  /** Each multi-group kind's groups by key, and each single-group kind's one group. */
  candidates: Map<NakamaKind, Candidate[]>;
  synonyms: Map<number, Set<number>>;
}

function tileFor(w: DailyWord, data: NakamaData, kanjiByLiteral: Map<string, DailyKanji>): NakamaTile {
  const text = shownText(w);
  const kanji = kanjiOf(text);
  const shown = new Set(kanji);
  const onReadings = (data.readings.get(w.id) ?? [])
    .filter((r) => r.type === 'on' && r.reading !== null && shown.has(r.kanji))
    .map((r) => ({ kanji: r.kanji, reading: foldKana(r.reading!) }));
  const parts = [...new Set(kanji.flatMap((k) => kanjiByLiteral.get(k)?.parts ?? [k]))].sort();
  return {
    wordId: w.id,
    word: w.word,
    reading: w.reading,
    text,
    gloss: w.gloss,
    jlpt: w.jlpt,
    kanji,
    onReadings,
    parts,
    conjugation: w.conjugation,
    // 大 (だい) is first a prefix and 大抵 first an adverb, though both can take な; 大量 is a の-adjective.
    mainlyNa: w.conjugation === 'adj-na' && w.firstPos[0] === 'adj-na' && !w.firstPos.includes('adv') && !w.firstPos.includes('pref'),
    verb: isShownVerb(w.conjugation),
    vt: w.pos.includes('vt'),
    vi: w.pos.includes('vi'),
    related: [],
  };
}

/** Verb, い-adjective, な-adjective or anything else (nouns, adverbs). */
const family = (t: NakamaTile): string =>
  t.verb ? 'verb' : t.conjugation === 'adj-i' ? 'adj-i' : t.conjugation === 'adj-na' ? 'adj-na' : 'other';

const atLevel = (tiles: readonly NakamaTile[], level: DailyLevel) => tiles.some((t) => t.jlpt === level);

function groupsBy(tiles: readonly NakamaTile[], keysOf: (t: NakamaTile) => string[]): Map<string, NakamaTile[]> {
  const map = new Map<string, NakamaTile[]>();
  for (const t of tiles)
    for (const key of keysOf(t)) {
      let list = map.get(key);
      if (!list) map.set(key, (list = []));
      list.push(t);
    }
  return map;
}

/** The generator's index for a level, built once (`services/db/dailyPools.ts`). */
export function buildNakamaIndex(data: NakamaData, level: DailyLevel): NakamaIndex {
  const kanjiByLiteral = new Map(data.kanji.map((k) => [k.literal, k]));
  // One tile per text as shown (中 なか and 中 ちゅう look the same): the most used.
  const byText = new Map<string, { w: DailyWord; tile: NakamaTile }>();
  for (const w of data.words) {
    if (!inWordPool(w, level) || isExpression(w) || isBlockedWord(w.word)) continue;
    const tile = tileFor(w, data, kanjiByLiteral);
    if ([...tile.text].length < 2 && tile.kanji.length === 0) continue;
    const seen = byText.get(tile.text);
    if (!seen || w.usage > seen.w.usage || (w.usage === seen.w.usage && w.id < seen.w.id)) byText.set(tile.text, { w, tile });
  }
  const tiles = [...byText.values()].map((x) => x.tile).sort((a, b) => a.wordId - b.wordId);
  const tileIds = new Set(tiles.map((t) => t.wordId));
  const tileById = new Map(tiles.map((t) => [t.wordId, t]));

  const synonyms = new Map<number, Set<number>>();
  const link = (a: number, b: number) => {
    let set = synonyms.get(a);
    if (!set) synonyms.set(a, (set = new Set()));
    set.add(b);
  };
  for (const s of data.synonyms) {
    if (!tileIds.has(s.wordId) || !tileIds.has(s.relatedId) || s.wordId === s.relatedId) continue;
    link(s.wordId, s.relatedId);
    link(s.relatedId, s.wordId);
  }

  const candidates = new Map<NakamaKind, Candidate[]>();
  // Only groups that can be filled at all (a 4-clique of synonyms, four different kanji for a part), so a day's block
  // isn't wasted on them.
  const fillable = (c: Candidate) =>
    [0, 1, 2, 3, 4].some((seed) => chooseMembers(c, level, new Set(), createRandom(seed), synonyms) !== null);
  const keep = (kind: NakamaKind, list: Candidate[]) => {
    const fair = list.filter((c) => c.words.length >= 4 && atLevel(c.words, level) && (SINGLE_GROUP.has(kind) || fillable(c)));
    if (fair.length > 0 && level <= KIND_FROM[kind]) candidates.set(kind, fair.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)));
  };

  const withinLevel = (k: string) => (kanjiByLiteral.get(k)?.jlpt ?? 0) >= level;
  keep(
    'kanji',
    [...groupsBy(tiles.filter((t) => [...t.text].length >= 2), (t) => t.kanji.filter(withinLevel))].map(([k, words]) => ({
      key: k,
      label: { kind: 'kanji', kanji: k },
      words,
    })),
  );
  const readingGroups = groupsBy(tiles, (t) => t.onReadings.map((r) => `${r.kanji}:${r.reading}`));
  const readingsPerKanji = new Map<string, number>();
  for (const key of readingGroups.keys()) {
    const k = key.split(':')[0];
    readingsPerKanji.set(k, (readingsPerKanji.get(k) ?? 0) + 1);
  }
  keep(
    'reading',
    [...readingGroups]
      .filter(([key]) => (readingsPerKanji.get(key.split(':')[0]) ?? 0) >= 2 || hasKunToo(key, tiles))
      .map(([key, words]) => {
        const [kanji, reading] = key.split(':');
        return { key, label: { kind: 'reading', kanji, reading }, words };
      }),
  );
  keep(
    'part',
    [...groupsBy(tiles.filter((t) => t.kanji.length === 1), (t) => t.parts.filter((p) => p in PART_NAMES))].map(
      ([part, words]) => ({ key: part, label: { kind: 'part', part, name: PART_NAMES[part] }, words }),
    ),
  );
  keep(
    'sound',
    [...groupsBy(tiles.filter((t) => t.kanji.length > 0), (t) => [foldKana(t.reading)])].map(([reading, words]) => ({
      key: reading,
      label: { kind: 'sound', reading },
      words,
    })),
  );
  const meaningGroups = new Map<string, { anchor: number; ids: Set<number> }>();
  for (const s of data.synonyms) {
    if (!tileIds.has(s.wordId) || !tileIds.has(s.relatedId) || s.wordId === s.relatedId) continue;
    const key = `${s.wordId}:${s.meaning}`;
    let group = meaningGroups.get(key);
    if (!group) meaningGroups.set(key, (group = { anchor: s.wordId, ids: new Set([s.wordId]) }));
    group.ids.add(s.relatedId);
  }
  // Each member of a synset anchors a copy of it (広める, 広げる, 広まる): keep one of the sets sharing 3 words.
  const kept: Set<number>[] = [];
  keep(
    'meaning',
    [...meaningGroups]
      .filter(([, { ids }]) => {
        if (kept.some((set) => [...ids].filter((id) => set.has(id)).length >= 3)) return false;
        kept.push(ids);
        return true;
      })
      .map(([key, { anchor, ids }]) => {
      const a = tileById.get(anchor)!;
      const words = [...ids].map((id) => tileById.get(id)!);
      return {
        key,
        label: { kind: 'meaning', anchor, anchorText: a.text, gloss: a.gloss, members: [] },
        words,
      };
    }),
  );
  keep('naI', [
    { key: 'naI', label: { kind: 'naI' }, words: tiles.filter((t) => t.mainlyNa && fitsLabel(t, { kind: 'naI' })) },
  ]);
  keep('ruTrap', [{ key: 'ruTrap', label: { kind: 'ruTrap' }, words: tiles.filter((t) => fitsLabel(t, { kind: 'ruTrap' })) }]);
  keep('transitive', [
    { key: 'transitive', label: { kind: 'transitive' }, words: tiles.filter((t) => t.verb && t.vt && !t.vi) },
  ]);
  return { level, kinds: NAKAMA_KINDS.filter((k) => candidates.has(k)), candidates, synonyms };
}

/** A kanji whose on-reading group also has words reading it with a kun-reading: the label is still worth reading. */
function hasKunToo(key: string, tiles: readonly NakamaTile[]): boolean {
  const kanji = key.split(':')[0];
  return tiles.some((t) => t.kanji.includes(kanji) && !t.onReadings.some((r) => r.kanji === kanji));
}

const SINGLE_GROUP: ReadonlySet<NakamaKind> = new Set(['naI', 'ruTrap', 'transitive']);

/**
 * A kind with fewer groups than a week has days is used at most once a week (homophones at N3: たつ, ひ), and a
 * single-group kind with few words every third day (the る-verb trap has 9 words at N4), so they don't come back daily.
 */
function allowedToday(index: NakamaIndex, kind: NakamaKind, day: string): boolean {
  const list = index.candidates.get(kind) ?? [];
  const phase = dayNumber(day) + hashString(`${kind}|${index.level}`);
  if (SINGLE_GROUP.has(kind)) return (list[0]?.words.length ?? 0) >= 4 * 7 || phase % 3 === 0;
  return list.length >= 7 || phase % 7 === 0;
}

/** The groups (or, for a single-group kind, the words) a kind offers on a day: its next block in a fixed order. */
function dayOffer(index: NakamaIndex, kind: NakamaKind, day: string, widen: number): Candidate[] {
  const list = index.candidates.get(kind)!;
  const key = `nakama|${index.level}|${kind}`;
  if (SINGLE_GROUP.has(kind)) {
    const { words, label } = list[0];
    const n = Math.min(words.length, WORD_BLOCK * widen);
    const step = dayNumber(day) * WORD_BLOCK;
    const picked = Array.from({ length: n }, (_, j) => words[rotationIndex(words.length, step + j, key)]);
    return [{ key: kind, label, words: picked }];
  }
  const n = Math.min(list.length, DAY_BLOCK * widen);
  const step = dayNumber(day) * DAY_BLOCK;
  return Array.from({ length: n }, (_, j) => list[rotationIndex(list.length, step + j, key)]);
}

/** Four words for a group, none already on the board; one at the level itself; for "with X", no shared second kanji. */
function chooseMembers(
  candidate: Candidate,
  level: DailyLevel,
  taken: ReadonlySet<string>,
  random: Random,
  synonyms: ReadonlyMap<number, ReadonlySet<number>>,
): NakamaTile[] | null {
  const pool = random.shuffle(candidate.words.filter((t) => !taken.has(t.text)));
  const { label } = candidate;
  if (label.kind === 'meaning') {
    // The anchor and three of its synonyms, every two of the four synonyms of each other (WordNet's links are loose:
    // 入る ~ 生きる ~ ある through different senses).
    const anchor = pool.find((t) => t.wordId === label.anchor);
    if (!anchor) return null;
    if (VAGUE_FOR_MEANING.has(anchor.text)) return null;
    const linked = (a: NakamaTile, b: NakamaTile) => synonyms.get(a.wordId)?.has(b.wordId) ?? false;
    // One part of speech: いただく, 食べる and 食事 aren't four of a kind.
    const rest = pool.filter(
      (t) => t !== anchor && linked(t, anchor) && family(t) === family(anchor) && !VAGUE_FOR_MEANING.has(t.text),
    );
    for (let i = 0; i < rest.length; i += 1)
      for (let j = i + 1; j < rest.length; j += 1) {
        if (!linked(rest[i], rest[j])) continue;
        for (let k = j + 1; k < rest.length; k += 1) {
          if (!linked(rest[i], rest[k]) || !linked(rest[j], rest[k])) continue;
          const chosen = [anchor, rest[i], rest[j], rest[k]];
          if (atLevel(chosen, level)) return chosen;
        }
      }
    return null;
  }
  const chosen: NakamaTile[] = [];
  const others = new Set<string>();
  // One at the level first, so a group at N3 isn't all N5 words.
  const ordered = [...pool.filter((t) => t.jlpt === level).slice(0, 1), ...pool];
  for (const t of ordered) {
    if (chosen.includes(t)) continue;
    if (label.kind === 'kanji') {
      const second = t.kanji.filter((k) => k !== label.kanji);
      if (second.some((k) => others.has(k))) continue;
      second.forEach((k) => others.add(k));
    }
    // "足 foot" as 足, 足す, 足る, 足りる is one kanji, not a part they share.
    if (label.kind === 'part') {
      if (others.has(t.kanji[0])) continue;
      others.add(t.kanji[0]);
    }
    chosen.push(t);
    if (chosen.length === 4) break;
  }
  return chosen.length === 4 && atLevel(chosen, level) ? chosen : null;
}

/**
 * The kinds of a board: always a "with X" group (the easy way in), then three different kinds taken in turn from a fixed
 * order, so each kind comes up as often as the others (`round` moves on when no board can be made of them).
 */
function chooseKinds(index: NakamaIndex, day: string, round: number): NakamaKind[] {
  const others = index.kinds.filter((k) => k !== 'kanji');
  const kinds: NakamaKind[] = index.kinds.includes('kanji') ? ['kanji'] : [];
  const start = dayNumber(day) * 3 + round;
  for (let j = 0; j < others.length && kinds.length < 4; j += 1) {
    const kind = others[rotationIndex(others.length, start + j, `nakama-kinds|${index.level}`)];
    if (allowedToday(index, kind, day)) kinds.push(kind);
  }
  const multi = index.kinds.filter((k) => !SINGLE_GROUP.has(k) && allowedToday(index, k, day));
  for (let j = 0; kinds.length < 4 && multi.length > 0; j += 1) kinds.push(multi[(start + j) % multi.length]);
  return kinds;
}

function tryBoard(index: NakamaIndex, day: string, kinds: NakamaKind[], seed: number, widen: number): NakamaPuzzle | null {
  const random = createRandom(seed);
  if (kinds.length < 4) return null;
  const taken = new Set<string>();
  const usedKeys = new Set<string>();
  const groups: { label: NakamaLabel; tiles: NakamaTile[] }[] = [];
  for (const kind of kinds) {
    const offer = random.shuffle(dayOffer(index, kind, day, widen)).filter((c) => !usedKeys.has(c.key));
    let placed = false;
    for (const candidate of offer) {
      const members = chooseMembers(candidate, index.level, taken, random, index.synonyms);
      if (!members) continue;
      usedKeys.add(candidate.key);
      members.forEach((t) => taken.add(t.text));
      const label: NakamaLabel =
        candidate.label.kind === 'meaning' ? { ...candidate.label, members: members.map((t) => t.wordId) } : candidate.label;
      groups.push({ label, tiles: members });
      placed = true;
      break;
    }
    if (!placed) return null;
  }
  groups.sort(
    (a, b) =>
      NAKAMA_KINDS.indexOf(a.label.kind) - NAKAMA_KINDS.indexOf(b.label.kind) ||
      (labelText(a.label) < labelText(b.label) ? -1 : 1),
  );
  const boardIds = new Set(groups.flatMap((g) => g.tiles.map((t) => t.wordId)));
  const tiles = random.shuffle(groups.flatMap((g) => g.tiles)).map((t) => ({
    ...t,
    related: [...(index.synonyms.get(t.wordId) ?? [])].filter((id) => boardIds.has(id)).sort((a, b) => a - b),
  }));
  const puzzleGroups: NakamaGroup[] = groups.map((g) => ({
    label: g.label,
    text: labelText(g.label),
    note: labelNote(g.label),
    members: g.tiles.map((t) => t.wordId),
  }));
  const puzzle: NakamaPuzzle = { day, level: index.level, groups: puzzleGroups, tiles, herrings: 0 };
  if (checkNakama(puzzle).length > 0) return null;
  puzzle.herrings = countHerrings(puzzle);
  return puzzle;
}

/**
 * The day's board at the index's level: of a few hundred seeded boards the checker accepts, the one with the most red
 * herrings (the first such). When the day's blocks give none, they are widened.
 */
export function generateNakama(index: NakamaIndex, day: string): NakamaPuzzle {
  let seed = 0;
  for (const widen of [1, 3, 10])
    for (let round = 0; round < KIND_ROUNDS; round += 1) {
      const kinds = chooseKinds(index, day, round);
      let best: NakamaPuzzle | null = null;
      for (let attempt = 0; attempt < BOARD_TRIES; attempt += 1) {
        seed += 1;
        const board = tryBoard(index, day, kinds, dailySeed(day, 'nakama', index.level, seed), widen);
        if (board && (!best || board.herrings > best.herrings)) best = board;
      }
      if (best) return best;
    }
  throw new NoPuzzleError('nakama', day, index.level);
}
