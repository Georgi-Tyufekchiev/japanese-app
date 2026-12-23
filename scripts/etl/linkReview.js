'use strict';

/**
 * The corrections db:build makes to the lines' word links before storing them (docs/reels-n5-plan.md D3). Pure: lines in,
 * new lines out; `usage`, `kana_usage` and `word_bigrams` are counted before and never change. A line is
 * { id, japanese, english, tokens: [{ word, surface, open?, headword?, from? }] }.
 *
 * 1. `settleNaru`: なる after に, と or く is 成る, whatever the English says.
 *    `settleByEnglish`: an index token that names neither reading nor entry, for a spelling of the list `SETTLED`, takes
 *    the one word the English supports.
 * 2. `dropParticles`: では and じゃ inside a sentence are で + は, not "well then".
 * 3. `applyReviewed`: the pairs confirmed wrong in scripts/auditN5/reviewed.json. It has the last word, also over step 1.
 */

const { stems, plain } = require('../auditN5/text');

const KANA_ONLY = /^[ぁ-ゖー]*$/;
/** The kana a godan verb's ending may turn into, by its dictionary ending. */
const GODAN = { う: 'わいうえおっ', く: 'かきくけこいっ', ぐ: 'がぎぐげごい', す: 'さしすせそ', つ: 'たちつてとっ', ぬ: 'なにぬねのん', ぶ: 'ばびぶべぼん', む: 'まみむめもん', る: 'らりるれろっん' };

/** Is `surface` the form `base` itself, or an inflection of it (by the word's JMdict conjugation class)? */
function inflects(base, surface, conjugation) {
  if (surface === base) return true;
  if (!conjugation) return false;
  if (/^vs/.test(conjugation)) return surface.startsWith(base);
  const stem = base.slice(0, -1);
  if (!stem || !surface.startsWith(stem)) return false;
  const rest = surface.slice(stem.length);
  if (!KANA_ONLY.test(rest)) return false;
  if (/^(v1|vk)/.test(conjugation)) return base.endsWith('る');
  if (/^adj-i/.test(conjugation)) return base.endsWith('い') && /^[くかけさそみ]/.test(rest);
  if (/^v5/.test(conjugation)) return rest !== '' && (GODAN[base.slice(-1)] ?? '').includes(rest[0]);
  return false;
}

const formsOf = (word) => [...new Set([word.word, word.reading, ...(word.forms ?? [])])];

/** Is `surface` one of the word's spellings or readings, or an inflection of one? */
const isFormOf = (word, surface) => formsOf(word).some((form) => inflects(form, surface, word.conjugation));

const keyOf = (sentenceId, wordId) => `${sentenceId}:${wordId}`;

/** The reviewed list by sentence and word. */
const reviewedLinks = (list) => new Map(list.map((r) => [keyOf(r.sentenceId, r.wordId), r]));

/** A form of `word` longer than `surface` that stands in the sentence over it (きれ in きれい), the longest; else null. */
function wholeForm(word, surface, japanese) {
  const covers = (form) => {
    for (let at = japanese.indexOf(form); at >= 0; at = japanese.indexOf(form, at + 1)) {
      for (let k = form.indexOf(surface); k >= 0; k = form.indexOf(surface, k + 1)) if (japanese.startsWith(surface, at + k)) return true;
    }
    return false;
  };
  return formsOf(word).filter((f) => f.length > surface.length && f.includes(surface) && covers(f)).sort((a, b) => b.length - a.length)[0] ?? null;
}

/** The token a confirmed wrong pair becomes, or null when its link is dropped. */
function corrected(token, record, japanese, wordsById) {
  const word = wordsById.get(record.alternativeId);
  if (!word) return null;
  const surface = isFormOf(word, token.surface) ? token.surface : wholeForm(word, token.surface, japanese);
  return surface === null ? null : { word, surface };
}

const changed = (line, tokens) => (tokens.length === line.tokens.length && tokens.every((t, i) => t === line.tokens[i]) ? line : { ...line, tokens });

/**
 * Applies the confirmed pairs (`reviewed` from `reviewedLinks`). A `variant` or `unresolved` pair keeps the word it came
 * with, also when the English had moved it. A dropped link leaves the line's tokens (it is not an unknown word).
 */
function applyReviewed(lines, reviewed, wordsById) {
  return lines.map((line) => {
    const tokens = line.tokens.flatMap((token) => {
      const before = token.from ?? token.word;
      const record = before ? reviewed.get(keyOf(line.id, before.id)) : undefined;
      if (!record) return [token];
      if (record.verdict !== 'wrong') return [token.from ? { ...token, word: token.from, from: undefined } : token];
      const made = corrected(token, record, line.japanese, wordsById);
      return made ? [made] : [];
    });
    return changed(line, tokens);
  });
}

const NARU = 213826099;
const BECOME = 137561000;

/**
 * なる, なっ(た), なり… after に, と or く is "to become", not the literary なる, which stands before a noun after other
 * words (敬虔なる, 永遠なる, 内なる). The English rarely says "become", so it is not asked.
 */
function settleNaru(line, wordsById) {
  const become = wordsById.get(BECOME);
  const tokens = line.tokens.map((token) =>
    become && token.word?.id === NARU && /^な[らりるれろっ]/.test(token.surface) && ['に', 'と', 'く'].some((c) => line.japanese.includes(c + token.surface))
      ? { ...token, word: become, from: token.word }
      : token,
  );
  return changed(line, tokens);
}

/**
 * The only spellings the English decides between, each with the words it may choose among. A general matcher over every
 * shared spelling was wrong about half the time, so a spelling is added here only after its changes have been read.
 */
const SETTLED = {
  辛い: [136585000, 136586000], // からい spicy, つらい painful
  床: [134937000, 134938000], // とこ bed, ゆか floor
  空: [124528000, 124529000], // から empty, そら sky
  額: [120750000, 120751000], // がく sum or frame, ひたい forehead
  かぎ: [163296099, 126049000], // hook, 鍵 key
  なる: [213826099, 137561000], // literary なる, 成る become
  くま: [213181099, 124685000], // corner, 熊 bear
  一行: [283377400, 157602000], // いっこう party, いちぎょう line
  レバー: [114572099, 285513899], // liver, lever
  ダイヤ: [107686099, 285566099], // diamond, timetable
  コート: [104900099, 284217499], // coat, court
  フォーク: [111011099, 284817199], // fork, folk
  シリアル: [106296099, 286096099], // serial, cereal
  シート: [105945099, 285134899], // seat, sheet
  カラー: [103850099, 285315199], // colour, collar
  ライター: [113788099, 284412199], // lighter, writer
};

/** Gloss words that say nothing about which word it is, beyond those `stems` leaves out ("I see" is a gloss of なる). */
const STOP = new Set(stems('thing person people one someone something way used being etc see called'));
/** Only a word's first meanings say which word it is: a late one matches almost any sentence. */
const SENSES = 2;

const glossStemsOf = (word, senses = Infinity) =>
  new Set(word.senses.slice(0, senses).flatMap((s) => s.glosses).flatMap((g) => stems(plain(g))).filter((s) => !STOP.has(s)));

const HAN = /\p{Script=Han}/u;

/** Is the word, somewhere in the sentence, kanji against kanji with its neighbour: a part of a compound (金額)? */
function inCompound(japanese, surface) {
  for (let at = japanese.indexOf(surface); at >= 0; at = japanese.indexOf(surface, at + 1)) {
    const end = at + surface.length;
    if (HAN.test(surface[0]) && HAN.test(japanese[at - 1] ?? '')) return true;
    if (HAN.test(surface.at(-1)) && HAN.test(japanese[end] ?? '')) return true;
  }
  return false;
}

/** The word the English supports for one open token, or null to keep what is there. */
function supported(token, line, wordsById) {
  const list = SETTLED[token.headword ?? token.surface];
  if (!list?.includes(token.word.id) || inCompound(line.japanese, token.surface)) return null;
  const fitting = list.map((id) => wordsById.get(id)).filter((w) => w && (w.id === token.word.id || isFormOf(w, token.surface)));
  const said = new Set(stems(line.english));
  const glosses = fitting.map((word) => ({ word, all: glossStemsOf(word), first: glossStemsOf(word, SENSES) }));
  const hits = glosses.filter((g) => [...g.first].some((s) => said.has(s) && !glosses.some((other) => other !== g && other.all.has(s))));
  return hits.length === 1 && hits[0].word.id !== token.word.id ? hits[0].word : null;
}

/** The line with every listed `open` token on the word its English supports (`from` keeps the word it had). */
function settleByEnglish(line, wordsById) {
  const tokens = line.tokens.map((token) => {
    const word = token.open && token.word ? supported(token, line, wordsById) : null;
    return word ? { ...token, word, from: token.from ?? token.word } : token;
  });
  return changed(line, tokens);
}

/** The "well then" entries では and じゃ are linked to (でも has the particle senses, so it stays). */
const CONJUNCTIONS = new Map([
  ['では', 100845099],
  ['じゃ', 100590099],
]);
const CLAUSE_START = /[。、！？!?「」『』（(\s]/;

const startsClause = (japanese, surface) => {
  for (let at = japanese.indexOf(surface); at >= 0; at = japanese.indexOf(surface, at + 1)) {
    if (at === 0 || CLAUSE_START.test(japanese[at - 1])) return true;
  }
  return false;
};

/** The line without the links of a では or じゃ that never starts a clause in it. */
function dropParticles(line) {
  return changed(
    line,
    line.tokens.filter((t) => !(t.word && CONJUNCTIONS.get(t.surface) === t.word.id && !startsClause(line.japanese, t.surface))),
  );
}

/**
 * The three steps in order over `lines`. `words`: the dictionary's words; `reviewed`: from `reviewedLinks`. Returns
 * { lines, counts: { naru, english, particles, replaced, dropped } } (links changed or dropped by each step).
 */
function correctLinks(lines, { words, reviewed }) {
  const wordsById = new Map(words.map((w) => [w.id, w]));
  const counts = { naru: 0, english: 0, particles: 0, replaced: 0, dropped: 0 };
  const made = lines.map((line) => {
    const verbs = settleNaru(line, wordsById);
    const settled = settleByEnglish(verbs, wordsById);
    const bare = dropParticles(settled);
    const [done] = applyReviewed([bare], reviewed, wordsById);
    counts.naru += verbs.tokens.filter((t) => t.from).length;
    counts.english += settled.tokens.filter((t, i) => t !== verbs.tokens[i]).length;
    counts.particles += settled.tokens.length - bare.tokens.length;
    counts.dropped += bare.tokens.length - done.tokens.length;
    // A token a `variant` pair put back keeps its `from` key, so it is not counted as replaced.
    counts.replaced += done.tokens.filter((t) => !bare.tokens.includes(t) && !('from' in t)).length;
    return done;
  });
  return { lines: made, counts };
}

module.exports = { SETTLED, applyReviewed, correctLinks, dropParticles, isFormOf, reviewedLinks, settleByEnglish, settleNaru };
