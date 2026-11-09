'use strict';
/**
 * People's names from JMnedict for the PC reader's breakdown (docs/pc-sources.md V11): a spelling of 2-6 kanji, all
 * in Joyo + Jinmeiyo (々 allowed), or a katakana spelling; people only (surname, given, fem, masc, person); not already a
 * JMdict spelling. One row per spelling with its readings ranked, the likeliest first.
 *
 * JMnedict says nothing about which reading of 佐藤 is usual (さとう, さどう, さいとう...), so the readings are ranked by
 * how many entries have them plus how likely each kanji is to take its share of the reading at that place in a name,
 * learned from all of JMnedict's people names (expectation-maximisation over the ways to cut the reading into one part
 * per kanji). On a hand key of 55 common names the likeliest reading is right 62% of the time, one of the first three
 * 95%: the reader shows a name's furigana as a guess.
 */

const KANJI_NAME = /^[\p{Script=Han}々]{2,6}$/u;
const KATAKANA_NAME = /^[ァ-ヶー]{2,12}$/;
const PEOPLE = new Set(['surname', 'given', 'fem', 'masc', 'person']);
const MAX_READINGS = 4;
const MAX_PART = 5;
const ITERATIONS = 4;
const SMOOTHING = 0.02;

/** A reading's likelihood is its entry count (log) plus this much of the per-kanji alignment score. */
const ALIGNMENT_WEIGHT = 1;

/** The people entries: [{ surface, reading, count, kinds: Set }], one per (spelling, reading). */
function parseNames(xml, isWantedKanji, isWord) {
  const bySpelling = new Map();
  const blocks = xml.matchAll(/<entry>[\s\S]*?<\/entry>/g);
  for (const [block] of blocks) {
    const kinds = [...block.matchAll(/<name_type>&([\w-]+);<\/name_type>/g)].map((m) => m[1]).filter((k) => PEOPLE.has(k));
    if (kinds.length === 0) continue;
    const spellings = [...block.matchAll(/<keb>([^<]+)<\/keb>/g)].map((m) => m[1]);
    const readings = [...block.matchAll(/<reb>([^<]+)<\/reb>/g)].map((m) => m[1]);
    // Katakana names are usually a reading alone (マイケル): the reading is the spelling.
    const candidates = spellings.length > 0 ? spellings : readings;
    for (const surface of candidates) {
      const katakana = KATAKANA_NAME.test(surface);
      if (!katakana && !(KANJI_NAME.test(surface) && Array.from(surface).every((c) => c === '々' || isWantedKanji(c)))) continue;
      if (isWord(surface)) continue;
      const entry = bySpelling.get(surface) ?? { surface, katakana, readings: new Map(), kinds: new Set() };
      for (const kind of kinds) entry.kinds.add(kind);
      if (!katakana) for (const reading of readings) entry.readings.set(reading, (entry.readings.get(reading) ?? 0) + 1);
      bySpelling.set(surface, entry);
    }
  }
  return bySpelling;
}

/** Kanji with 々 repeating the one before it, so 佐々木 learns さ for 佐 twice. */
function kanjiOf(surface) {
  const out = [];
  for (const c of Array.from(surface)) out.push(c === '々' && out.length > 0 ? out[out.length - 1] : c);
  return out;
}

const place = (index, count) => (count === 1 ? 'only' : index === 0 ? 'start' : index === count - 1 ? 'end' : 'mid');

/** Every way to cut `reading` into `parts` non-empty pieces of at most MAX_PART characters. */
function cuts(reading, parts) {
  const chars = Array.from(reading);
  const out = [];
  const walk = (from, left, acc) => {
    if (left === 1) {
      if (chars.length - from >= 1 && chars.length - from <= MAX_PART) out.push([...acc, chars.slice(from).join('')]);
      return;
    }
    for (let size = 1; size <= MAX_PART && from + size <= chars.length - (left - 1); size += 1) {
      walk(from + size, left - 1, [...acc, chars.slice(from, from + size).join('')]);
    }
  };
  walk(0, parts, []);
  return out;
}

/** How likely each kanji is to take each part of a reading at the start, middle or end of a name. */
function learnAlignment(entries) {
  const items = [];
  for (const entry of entries.values()) {
    if (entry.katakana) continue;
    const kanji = kanjiOf(entry.surface);
    for (const [reading, count] of entry.readings) {
      const options = cuts(reading, kanji.length);
      if (options.length > 0) items.push({ kanji, count, options });
    }
  }
  let model = new Map();
  const key = (kanji, at, count, part) => `${kanji}|${place(at, count)}|${part}`;
  const group = (kanji, at, count) => `${kanji}|${place(at, count)}`;
  const probability = (m, kanji, at, count, part) => {
    const total = m.totals.get(group(kanji, at, count)) ?? 0;
    return ((m.counts.get(key(kanji, at, count, part)) ?? 0) + SMOOTHING) / (total + SMOOTHING * 40);
  };
  for (let round = 0; round < ITERATIONS; round += 1) {
    const next = { counts: new Map(), totals: new Map() };
    for (const { kanji, count, options } of items) {
      const weights =
        round === 0
          ? options.map(() => 1)
          : options.map((parts) => parts.reduce((p, part, at) => p * probability(model, kanji[at], at, kanji.length, part), 1));
      const sum = weights.reduce((a, b) => a + b, 0) || 1;
      options.forEach((parts, i) => {
        const share = (count * weights[i]) / sum;
        parts.forEach((part, at) => {
          const k = key(kanji[at], at, kanji.length, part);
          next.counts.set(k, (next.counts.get(k) ?? 0) + share);
          const g = group(kanji[at], at, kanji.length);
          next.totals.set(g, (next.totals.get(g) ?? 0) + share);
        });
      });
    }
    model = next;
  }
  return { model, probability };
}

/** Rows to store: { surface, readings: string[], kinds: string[] }. */
function rankNames(entries) {
  const { model, probability } = learnAlignment(entries);
  const rows = [];
  for (const entry of entries.values()) {
    const kanji = kanjiOf(entry.surface);
    const scored = [...entry.readings].map(([reading, count]) => {
      const options = entry.katakana ? [] : cuts(reading, kanji.length);
      let best = -Infinity;
      for (const parts of options) {
        const logP = parts.reduce((sum, part, at) => sum + Math.log(probability(model, kanji[at], at, kanji.length, part)), 0);
        best = Math.max(best, logP / kanji.length);
      }
      return { reading, score: Math.log(1 + count) + (best === -Infinity ? -10 : ALIGNMENT_WEIGHT * best) };
    });
    scored.sort((a, b) => b.score - a.score || (a.reading < b.reading ? -1 : 1));
    rows.push({
      surface: entry.surface,
      readings: scored.slice(0, MAX_READINGS).map((s) => s.reading),
      kinds: [...entry.kinds].sort(),
    });
  }
  return rows;
}

module.exports = { parseNames, rankNames, cuts, KANJI_NAME, KATAKANA_NAME };
