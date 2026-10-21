'use strict';

/**
 * Synonyms and antonyms for common verbs and adjectives, from the Japanese WordNet (WN-LMF XML) with
 * English definitions from the Collaborative Interlingual Index (CILI).
 *
 * WordNet groups words into synsets (one meaning each). For a word we keep up to MAX_MEANINGS of its
 * synsets: synonyms are the other members, antonyms the members of directly linked antonym synsets.
 * Synsets are ranked by how well their definition and members match the word's own JMdict glosses,
 * because WordNet's sense counts are too sparse to order meanings on their own.
 */

const MAX_MEANINGS = 3;
const MAX_SYNONYMS = 6;
const MAX_ANTONYMS = 4;
/** Weight of matching the word's 1st, 2nd, ... JMdict sense when ranking its synsets. */
const SENSE_WEIGHTS = [4, 2, 1, 0.5];

/** JMdict parts of speech that count as verbs and adjectives. */
const VERB_OR_ADJECTIVE = /^(v1|v5|vk|vz|vs-i|adj-i|adj-ix|adj-na)/;

const STOPWORDS = new Set(
  'the and for with that this from into onto out not but are was were has have had its one ones some any very more most less such than then them they their there which who whom whose what when where how being been use used using make made something someone thing things state quality manner especially usually often also other others way ways cause become get set put take like much many well'.split(
    ' ',
  ),
);

function decodeXml(text) {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/**
 * Parses WN-LMF XML into lemma -> senses and synset -> {ili, definition, members, antonyms}.
 * Regex-based: the file is machine-generated with one element per line.
 */
function parseWordnet(xml) {
  /** @type {Map<string, {readings: Set<string>, senses: {synset: string, count: number}[]}>} */
  const lemmas = new Map();
  /** @type {Map<string, {ili: string, definition: string, members: Set<string>, antonyms: string[]}>} */
  const synsets = new Map();
  const synset = (id) => {
    if (!synsets.has(id)) synsets.set(id, { ili: '', definition: '', members: new Set(), antonyms: [] });
    return synsets.get(id);
  };

  for (const entry of xml.matchAll(/<LexicalEntry\b[^>]*>([\s\S]*?)<\/LexicalEntry>/g)) {
    const body = entry[1];
    const lemmaMatch = /<Lemma writtenForm="([^"]+)"/.exec(body);
    if (!lemmaMatch) continue;
    // The lemma is sometimes a rare spelling (捷い) with the common ones (早い, 速い) as plain <Form>s;
    // every kanji spelling of the entry is indexed. Kana forms carry a script attribute.
    const spellings = new Set([decodeXml(lemmaMatch[1])]);
    for (const form of body.matchAll(/<Form writtenForm="([^"]+)"\s*\/>/g)) spellings.add(decodeXml(form[1]));
    const readings = [...body.matchAll(/<Form writtenForm="([^"]+)" script="hira"/g)].map((m) => m[1]);
    const senses = [...body.matchAll(/<Sense id="[^"]+" synset="([^"]+)"\s*(?:\/>|>([\s\S]*?)<\/Sense>)/g)].map(
      (sense) => ({ synset: sense[1], count: Number(/<Count>(\d+)<\/Count>/.exec(sense[2] ?? '')?.[1] ?? 0) }),
    );
    for (const form of spellings) {
      const lemma = lemmas.get(form) ?? { readings: new Set(), senses: [] };
      for (const reading of readings) lemma.readings.add(reading);
      for (const sense of senses) {
        // Two entries can share a spelling and a synset; keep one sense with the higher count.
        const existing = lemma.senses.find((s) => s.synset === sense.synset);
        if (existing) existing.count = Math.max(existing.count, sense.count);
        else lemma.senses.push({ ...sense });
        synset(sense.synset).members.add(form);
      }
      lemmas.set(form, lemma);
    }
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
  return { lemmas, synsets };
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

/**
 * Whether WordNet's entry for a dictionary word's spelling is the same word: same spelling, different
 * reading (上手 じょうず / うわて) is a different word. Entries without kana forms are accepted.
 */
function readsAs(wordnet, word) {
  const lemma = wordnet.lemmas.get(word.word);
  return !!lemma && (lemma.readings.size === 0 || lemma.readings.has(word.reading));
}

function overlaps(a, b) {
  for (const w of a) if (b.has(w)) return true;
  return false;
}

/**
 * @param {{id: number, word: string, reading: string, senses: {pos: string[], glosses: string[]}[], rank: number}[]} words
 * @param {ReturnType<typeof parseWordnet>} wordnet
 * @param {Map<string, string>} cili
 * @returns {{meanings: {wordId: number, meaning: number, gloss: string}[],
 *            relations: {wordId: number, meaning: number, kind: 'synonym' | 'antonym', relatedId: number, position: number}[]}}
 */
function buildWordRelations(words, wordnet, cili) {
  // Most common dictionary word for each spelling (homographs share a spelling).
  const bySpelling = new Map();
  for (const w of words) {
    const best = bySpelling.get(w.word);
    if (!best || w.rank < best.rank || (w.rank === best.rank && w.id < best.id)) bySpelling.set(w.word, w);
  }
  const glossWords = new Map(words.map((w) => [w.id, contentWords(w.senses.flatMap((s) => s.glosses).join(' '))]));

  const meanings = [];
  const relations = [];
  for (const word of words) {
    if (!word.senses.some((s) => s.pos.some((p) => VERB_OR_ADJECTIVE.test(p)))) continue;
    const lemma = wordnet.lemmas.get(word.word);
    if (!lemma || !readsAs(wordnet, word)) continue;

    // The word's own JMdict senses, most important first.
    const ownSenses = word.senses.slice(0, SENSE_WEIGHTS.length).map((s) => contentWords(s.glosses.join(' ')));
    const related = (spellings) =>
      [...new Set(spellings)]
        .filter((s) => s !== word.word)
        .map((s) => bySpelling.get(s))
        .filter((w) => w && w.id !== word.id && readsAs(wordnet, w))
        .sort((a, b) => a.rank - b.rank || a.id - b.id);

    const candidates = [];
    for (const sense of lemma.senses) {
      const info = wordnet.synsets.get(sense.synset);
      if (!info) continue;
      const synonyms = related([...info.members]).slice(0, MAX_SYNONYMS);
      const antonyms = related(info.antonyms.flatMap((a) => [...(wordnet.synsets.get(a)?.members ?? [])])).slice(
        0,
        MAX_ANTONYMS,
      );
      if (synonyms.length + antonyms.length === 0) continue;
      const english = cili.get(info.ili) ?? '';
      const evidence = [contentWords(english), ...synonyms.map((s) => glossWords.get(s.id))];
      // How well this synset matches each of the word's own senses (weighted towards the first sense):
      // the more of its definition and synonyms agree with a sense, the stronger the match, up to 3.
      const match = ownSenses.reduce((sum, own, i) => {
        const agreeing = evidence.filter((e) => overlaps(own, e)).length;
        return sum + (SENSE_WEIGHTS[i] * Math.min(agreeing, 3)) / 3;
      }, 0);
      candidates.push({
        gloss: english || info.definition,
        synonyms,
        antonyms,
        match,
        // Opposites are the rarer, more useful find; prefer meanings that have them.
        score: match + Math.min(sense.count, 10) / 10 + (english ? 0.5 : 0) + (antonyms.length > 0 ? 1 : 0),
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

    kept.forEach((group, meaning) => {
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

module.exports = { buildWordRelations, contentWords, parseCili, parseWordnet };
