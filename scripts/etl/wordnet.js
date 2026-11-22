'use strict';

const { katakanaToHiragana } = require('./text');

/**
 * Synonyms and antonyms for common verbs and adjectives, from the Japanese WordNet (WN-LMF XML) with
 * English definitions from the Collaborative Interlingual Index (CILI).
 *
 * WordNet groups words into synsets (one meaning each). For a word we keep up to MAX_MEANINGS of its
 * synsets: synonyms are the other members, antonyms the members of directly linked antonym synsets.
 * Synsets are ranked by how well their definition and members match the word's own JMdict glosses,
 * because WordNet's sense counts are too sparse to order meanings on their own.
 *
 * A dictionary word is a member of a synset only through a WordNet entry with its spelling and its reading
 * (上手 じょうず is not WordNet's 上手 うわて; an entry without readings matches nothing), and only a word that
 * conjugates the same way (verb or adjective) is listed: 初 (a noun) is not a synonym of 新しい. Lists are
 * ordered by usefulness (`byUsefulness`), and antonyms are mutual word by word: 古い lists 新しい because
 * 新しい lists 古い (`mutualAntonyms`).
 */

const MAX_MEANINGS = 3;
const MAX_SYNONYMS = 6;
const MAX_ANTONYMS = 4;
/** Weight of matching the word's 1st, 2nd, ... JMdict sense when ranking its synsets. */
const SENSE_WEIGHTS = [4, 2, 1, 0.5];

const STOPWORDS = new Set(
  'the and for with that this from into onto out not but are was were has have had its one ones some any very more most less such than then them they their there which who whom whose what when where how being been use used using make made something someone thing things state quality manner especially usually often also other others way ways cause become get set put take like much many well'.split(
    ' ',
  ),
);

const isKana = (text) => /^[ぁ-ゖァ-ヺー]+$/.test(text);

function decodeXml(text) {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/**
 * Parses WN-LMF XML into its entries (spellings, readings in hiragana, senses) and synset -> {ili, definition,
 * antonyms}. Regex-based: the file is machine-generated with one element per line.
 */
function parseWordnet(xml) {
  /** @type {{spellings: Set<string>, readings: Set<string>, senses: {synset: string, count: number}[]}[]} */
  const entries = [];
  /** @type {Map<string, {ili: string, definition: string, antonyms: string[]}>} */
  const synsets = new Map();
  const synset = (id) => {
    if (!synsets.has(id)) synsets.set(id, { ili: '', definition: '', antonyms: [] });
    return synsets.get(id);
  };

  for (const entry of xml.matchAll(/<LexicalEntry\b[^>]*>([\s\S]*?)<\/LexicalEntry>/g)) {
    const body = entry[1];
    const lemmaMatch = /<Lemma writtenForm="([^"]+)"/.exec(body);
    if (!lemmaMatch) continue;
    // The lemma is sometimes a rare spelling (捷い) with the common ones (早い, 速い) as plain <Form>s;
    // every kanji spelling of the entry is indexed. Kana forms carry a script attribute and are readings.
    const spellings = new Set([decodeXml(lemmaMatch[1])]);
    for (const form of body.matchAll(/<Form writtenForm="([^"]+)"\s*\/>/g)) spellings.add(decodeXml(form[1]));
    const readings = new Set(
      [...body.matchAll(/<Form writtenForm="([^"]+)" script="(?:hira|kana)"/g)].map((m) => katakanaToHiragana(m[1])),
    );
    for (const form of spellings) if (isKana(form)) readings.add(katakanaToHiragana(form));
    const senses = [];
    for (const sense of body.matchAll(/<Sense id="[^"]+" synset="([^"]+)"\s*(?:\/>|>([\s\S]*?)<\/Sense>)/g)) {
      const count = Number(/<Count>(\d+)<\/Count>/.exec(sense[2] ?? '')?.[1] ?? 0);
      const existing = senses.find((s) => s.synset === sense[1]);
      if (existing) existing.count = Math.max(existing.count, count);
      else senses.push({ synset: sense[1], count });
    }
    entries.push({ spellings, readings, senses });
  }

  for (const match of xml.matchAll(/<Synset id="([^"]+)"([^>]*)>([\s\S]*?)<\/Synset>/g)) {
    const info = synset(match[1]);
    info.ili = /ili="([^"]*)"/.exec(match[2])?.[1] ?? '';
    info.definition = decodeXml(/<Definition>([^<]*)<\/Definition>/.exec(match[3])?.[1] ?? '');
    for (const rel of match[3].matchAll(/<SynsetRelation\b([^>]*)\/?>/g)) {
      if (/relType="antonym"/.test(rel[1])) {
        const target = /target="([^"]+)"/.exec(rel[1]);
        if (target) info.antonyms.push(target[1]);
      }
    }
  }
  // Antonymy is mutual, but WordNet often records it on one side only (遅い -> 早い, not back).
  for (const [id, info] of synsets) {
    for (const target of info.antonyms) {
      const other = synsets.get(target);
      if (other && !other.antonyms.includes(id)) other.antonyms.push(id);
    }
  }
  return { entries, synsets };
}

/** CILI Turtle: ili id (e.g. "i1694") -> English definition. */
function parseCili(ttl) {
  const definitions = new Map();
  for (const m of ttl.matchAll(/^<(i\d+)>\s+a\s+<Concept>\s*;\s*skos:definition\s+"((?:[^"\\]|\\.)*)"@en/gm)) {
    definitions.set(m[1], m[2].replace(/\\(.)/g, '$1'));
  }
  return definitions;
}

/** Lower-case content words of English text, for overlap scoring. */
function contentWords(text) {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w)),
  );
}

function overlaps(a, b) {
  for (const w of a) if (b.has(w)) return true;
  return false;
}

/**
 * Most useful first: used most in everyday sentences (`usage`), then the learner's ranking (`learnRank`), then
 * JMdict's frequency bucket. Not the bucket alone: it lists 初 and 新規 before 新しい.
 */
function byUsefulness(a, b) {
  return (
    (b.usage ?? 0) - (a.usage ?? 0) ||
    (a.learnRank ?? Number.MAX_SAFE_INTEGER) - (b.learnRank ?? Number.MAX_SAFE_INTEGER) ||
    a.rank - b.rank ||
    a.id - b.id
  );
}

/**
 * 'verb' or 'adjective' from how a word conjugates (a する noun counts as a verb: 開始 for 始める), null for nouns,
 * adverbs and affixes (初, 大 だい). Relations link words of one class.
 */
function conjugationClass(code) {
  if (!code) return null;
  if (/^adj-/.test(code)) return 'adjective';
  return /^v/.test(code) ? 'verb' : null;
}

/**
 * Makes antonyms mutual between words: whenever A lists B, B lists A, in its meaning that is the opposite of A's.
 * When B doesn't show that meaning it is added (高い's "expensive", for 安い), as one meaning more than MAX_MEANINGS
 * at most; past that, in place of B's last meaning without opposites, or of its last meaning when A is more useful
 * than all that meaning's opposites. When the meaning's list is full, A displaces its least useful opposite if A is
 * more useful; a word with A's spelling (鈍い にぶい, のろい) gives way to the more useful of the two. A word that loses
 * its place and B drop each other; when A can't get a place, A drops B. Mutates `groupsByWord`.
 *
 * @param {Map<number, {synset: string, synonyms: object[], antonyms: object[]}[] & {word: object}>} groupsByWord kept meanings by word id (the array's `word` is the word)
 * @param {(b: object, groupOfA: {synset: string}) => string[]} oppositeSynsets B's synsets that are opposites of A's meaning
 * @param {(b: object, synset: string) => {synset: string, synonyms: object[], antonyms: object[]}} meaningOf B's meaning for a synset
 */
function mutualAntonyms(groupsByWord, oppositeSynsets, meaningOf) {
  const worklist = [];
  const queue = (word, group) => {
    for (const other of group.antonyms) worklist.push([word, group, other]);
  };
  for (const groups of groupsByWord.values()) for (const group of groups) queue(groups.word, group);
  // Two words stop listing each other.
  const unlink = (x, y) => {
    for (const group of groupsByWord.get(x.id) ?? []) group.antonyms = group.antonyms.filter((w) => w.id !== y.id);
    for (const group of groupsByWord.get(y.id) ?? []) group.antonyms = group.antonyms.filter((w) => w.id !== x.id);
  };

  while (worklist.length > 0) {
    const [a, groupOfA, b] = worklist.shift();
    // Skip a link dropped meanwhile, or listed in a meaning that has since been replaced.
    if (!groupOfA.antonyms.includes(b) || !groupsByWord.get(a.id)?.includes(groupOfA)) continue;
    const groupsOfB = groupsByWord.get(b.id) ?? Object.assign([], { word: b });
    if (groupsOfB.some((g) => g.antonyms.some((w) => w.id === a.id))) continue;

    const opposites = oppositeSynsets(b, groupOfA);
    let groupOfB = groupsOfB.find((g) => opposites.includes(g.synset));
    if (!groupOfB) {
      let at = groupsOfB.length <= MAX_MEANINGS ? groupsOfB.length : groupsOfB.findLastIndex((g) => g.antonyms.length === 0);
      if (at < 0 && byUsefulness(a, groupsOfB[groupsOfB.length - 1].antonyms[0]) < 0) at = groupsOfB.length - 1;
      if (opposites.length === 0 || at < 0) {
        unlink(a, b);
        continue;
      }
      const replaced = groupsOfB[at];
      groupOfB = meaningOf(b, opposites[0]);
      groupsOfB[at] = groupOfB;
      for (const other of replaced?.antonyms ?? []) {
        if (!groupsOfB.some((g) => g.antonyms.some((w) => w.id === other.id))) unlink(other, b);
      }
      groupsByWord.set(b.id, groupsOfB);
      queue(b, groupOfB);
      if (groupOfB.antonyms.some((w) => w.id === a.id)) continue;
    }
    // Two words with one spelling would look like one word listed twice.
    const twin = groupOfB.antonyms.find((w) => w.word === a.word);
    if (twin) {
      if (byUsefulness(a, twin) > 0) {
        unlink(a, b);
        continue;
      }
      unlink(twin, b);
    }
    if (groupOfB.antonyms.length >= MAX_ANTONYMS) {
      const weakest = groupOfB.antonyms[groupOfB.antonyms.length - 1];
      if (byUsefulness(a, weakest) > 0) {
        unlink(a, b);
        continue;
      }
      unlink(weakest, b);
    }
    groupOfB.antonyms = [...groupOfB.antonyms, a].sort(byUsefulness);
  }
}

/**
 * @param {{id: number, entSeq?: number, word: string, reading: string, conjugation?: string | null, otherSpellings?: string[],
 *          senses: {pos: string[], glosses: string[]}[], rank: number, usage?: number, learnRank?: number}[]} words
 * @param {ReturnType<typeof parseWordnet>} wordnet
 * @param {Map<string, string>} cili
 * @returns {{meanings: {wordId: number, meaning: number, gloss: string}[],
 *            relations: {wordId: number, meaning: number, kind: 'synonym' | 'antonym', relatedId: number, position: number}[]}}
 */
function buildWordRelations(words, wordnet, cili) {
  const entriesBySpelling = new Map();
  for (const entry of wordnet.entries) {
    for (const spelling of entry.spellings) {
      if (!entriesBySpelling.has(spelling)) entriesBySpelling.set(spelling, []);
      entriesBySpelling.get(spelling).push(entry);
    }
  }
  // A word's WordNet entries: its spelling (a kana word: or a kanji spelling of its entry) with its reading.
  const entriesOf = (word) => {
    const reading = katakanaToHiragana(word.reading);
    const spellings = word.word === word.reading ? [word.word, ...(word.otherSpellings ?? [])] : [word.word];
    const found = new Set();
    for (const spelling of spellings) {
      for (const entry of entriesBySpelling.get(spelling) ?? []) if (entry.readings.has(reading)) found.add(entry);
    }
    return [...found];
  };

  /** synset -> the dictionary words in it, one per spelling (the most useful). */
  const synsetWords = new Map();
  /** word id -> its WordNet senses. */
  const sensesOf = new Map();
  for (const word of words) {
    const senses = [];
    for (const entry of entriesOf(word)) {
      for (const sense of entry.senses) {
        const existing = senses.find((s) => s.synset === sense.synset);
        if (existing) existing.count = Math.max(existing.count, sense.count);
        else senses.push({ ...sense });
      }
    }
    if (senses.length === 0) continue;
    sensesOf.set(word.id, senses);
    for (const { synset } of senses) {
      if (!synsetWords.has(synset)) synsetWords.set(synset, new Map());
      const bySpelling = synsetWords.get(synset);
      const best = bySpelling.get(word.word);
      if (!best || byUsefulness(word, best) < 0) bySpelling.set(word.word, word);
    }
  }
  const glossWords = new Map(words.map((w) => [w.id, contentWords(w.senses.flatMap((s) => s.glosses).join(' '))]));

  /** Members of the synsets that may be listed for `word`: other words that conjugate like it, most useful first. */
  const related = (word, synsetIds) => {
    const cls = conjugationClass(word.conjugation);
    const found = new Map();
    for (const id of synsetIds) {
      for (const other of synsetWords.get(id)?.values() ?? []) {
        if (other.word === word.word || other.id === word.id) continue;
        if (word.entSeq !== undefined && other.entSeq === word.entSeq) continue;
        if (conjugationClass(other.conjugation) !== cls) continue;
        const best = found.get(other.word);
        if (!best || byUsefulness(other, best) < 0) found.set(other.word, other);
      }
    }
    return [...found.values()].sort(byUsefulness);
  };
  const meaningOf = (word, synset) => {
    const info = wordnet.synsets.get(synset);
    const english = cili.get(info?.ili) ?? '';
    return {
      synset,
      gloss: english || info?.definition || '',
      english,
      synonyms: related(word, [synset]).slice(0, MAX_SYNONYMS),
      antonyms: related(word, info?.antonyms ?? []).slice(0, MAX_ANTONYMS),
    };
  };

  /** @type {Map<number, any[]>} */
  const groupsByWord = new Map();
  for (const word of words) {
    // Verbs and adjectives; a する noun only as another word's opposite (終了 for 始める, through mutualAntonyms).
    if (!conjugationClass(word.conjugation) || word.conjugation === 'vs') continue;
    const senses = sensesOf.get(word.id);
    if (!senses) continue;

    // The word's own JMdict senses, most important first.
    const ownSenses = word.senses.slice(0, SENSE_WEIGHTS.length).map((s) => contentWords(s.glosses.join(' ')));
    const candidates = [];
    for (const sense of senses) {
      if (!wordnet.synsets.has(sense.synset)) continue;
      const meaning = meaningOf(word, sense.synset);
      if (meaning.synonyms.length + meaning.antonyms.length === 0) continue;
      const evidence = [contentWords(meaning.english), ...meaning.synonyms.map((s) => glossWords.get(s.id))];
      // How well this synset matches each of the word's own senses (weighted towards the first sense):
      // the more of its definition and synonyms agree with a sense, the stronger the match, up to 3.
      const match = ownSenses.reduce((sum, own, i) => {
        const agreeing = evidence.filter((e) => overlaps(own, e)).length;
        return sum + (SENSE_WEIGHTS[i] * Math.min(agreeing, 3)) / 3;
      }, 0);
      candidates.push({
        ...meaning,
        match,
        // Opposites are the rarer, more useful find; prefer meanings that have them.
        score:
          match + Math.min(sense.count, 10) / 10 + (meaning.english ? 0.5 : 0) + (meaning.antonyms.length > 0 ? 1 : 0),
      });
    }
    if (candidates.length === 0) continue;
    candidates.sort((a, b) => b.score - a.score);
    // A synset matching none of the word's senses is usually another word with the same spelling
    // (開ける read ひらける, 入る read いる); keep such synsets only when nothing matches.
    const eligible = candidates[0].match > 0 ? candidates.filter((c) => c.match > 0) : candidates;
    const kept = [];
    const shown = new Set();
    for (const candidate of eligible) {
      if (kept.length === MAX_MEANINGS) break;
      // WordNet splits some words into many near-identical synsets; skip one that adds no new word.
      const ids = [...candidate.synonyms, ...candidate.antonyms].map((w) => w.id);
      if (ids.every((id) => shown.has(id))) continue;
      ids.forEach((id) => shown.add(id));
      kept.push(candidate);
    }
    // Keep an opposite when the word has one (早い: its "fast ↔ 遅い" synset has few synonyms, so it
    // ranks below several near-identical "quick" synsets).
    const withOpposite = eligible.find((c) => c.antonyms.length > 0);
    if (withOpposite && !kept.some((c) => c.antonyms.length > 0)) {
      if (kept.length === MAX_MEANINGS) kept.pop();
      kept.push(withOpposite);
    }
    kept.word = word;
    groupsByWord.set(word.id, kept);
  }

  mutualAntonyms(
    groupsByWord,
    (b, groupOfA) =>
      (wordnet.synsets.get(groupOfA.synset)?.antonyms ?? []).filter((s) =>
        [...(synsetWords.get(s)?.values() ?? [])].some((w) => w.id === b.id),
      ),
    meaningOf,
  );

  const meanings = [];
  const relations = [];
  for (const word of words) {
    const groups = (groupsByWord.get(word.id) ?? []).filter((g) => g.synonyms.length + g.antonyms.length > 0);
    groups.forEach((group, meaning) => {
      meanings.push({ wordId: word.id, meaning, gloss: group.gloss });
      group.synonyms.forEach((w, position) =>
        relations.push({ wordId: word.id, meaning, kind: 'synonym', relatedId: w.id, position }),
      );
      group.antonyms.forEach((w, position) =>
        relations.push({ wordId: word.id, meaning, kind: 'antonym', relatedId: w.id, position }),
      );
    });
  }
  return { meanings, relations };
}

module.exports = { buildWordRelations, byUsefulness, contentWords, mutualAntonyms, parseCili, parseWordnet };
