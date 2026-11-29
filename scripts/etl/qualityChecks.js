'use strict';

/**
 * Data-quality checks of a built dict.db, shared by the build's validator (scripts/etl/validate.js), the invariant
 * test (scripts/etl/__tests__/dictInvariants.integration.test.js) and `npm run db:diff`.
 *
 * Two kinds, each a function of a node:sqlite-like database (`prepare(sql).all() / .get()`) returning
 * `{ count, examples }` (at most `EXAMPLES` example strings, common words first where it matters):
 *   - INVARIANTS must be 0: a build that breaks one fails.
 *   - BUDGETS count a known defect (an audit finding) that may only go down: the baseline is
 *     scripts/etl/data/qualityBaseline.json, held by the invariant test.
 *
 * Reads only dict.db (no caches), so any build can be checked.
 */

const fs = require('node:fs');
const path = require('node:path');

const { readingSurfaceForms } = require('./text');

const EXAMPLES = 10;
const EXPECTED_JOYO_COUNT = 2136;

/** Kanji as the audits count them, with the repeat mark 々, 〆 and ヶ (一ヶ月). */
const KANJI_CHAR = /[㐀-䶿一-鿿豈-﫿\u{20000}-\u{2FA1F}々〆ヶ]/u;
const hasKanji = (text) => KANJI_CHAR.test(text);
const toHiragana = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** The conjugation classes utils/conjugation.ts conjugates (verbStems, iAdjectiveForms, naAdjectiveForms). */
const KNOWN_CONJUGATIONS = new Set([
  'v5u', 'v5k', 'v5g', 'v5s', 'v5t', 'v5n', 'v5b', 'v5m', 'v5r',
  'v5k-s', 'v5r-i', 'v5aru', 'v5u-s',
  'v1', 'v1-s', 'vk', 'vs', 'vs-i', 'vs-s', 'vz',
  'adj-i', 'adj-ix', 'adj-na', 'adj-no',
]);

/** The part-of-speech codes utils/partOfSpeech.ts names (POS_LABELS; godan v5* codes are named by pattern). */
function posLabelCodes() {
  const source = fs
    .readFileSync(path.join(__dirname, '..', '..', 'utils', 'partOfSpeech.ts'), 'utf8')
    .replace(/\r\n/g, '\n');
  const block = source.match(/const POS_LABELS[^{]*\{([\s\S]*?)\n\};/);
  if (!block) throw new Error('POS_LABELS not found in utils/partOfSpeech.ts');
  const codes = new Set();
  for (const m of block[1].matchAll(/^\s*(?:'([^']+)'|([\w-]+))\s*:/gm)) codes.add(m[1] ?? m[2]);
  return codes;
}

/** Morae of a kana reading (small ゃ, ァ... join the mora before). */
function moraCount(reading) {
  return [...reading].filter((c) => !/[ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ]/.test(c)).length;
}

const wordLabel = (w, extra) =>
  `${w.word}${w.reading && w.reading !== w.word ? `【${w.reading}】` : ''} ${w.id}${w.common === 0 ? ' (less common)' : ''}${extra ? ` ${extra}` : ''}`;

/** Collects matches: common words first in the examples. */
function collector() {
  const hits = [];
  return {
    add(w, extra) {
      hits.push({ common: w.common ?? 1, text: wordLabel(w, extra) });
    },
    addText(text) {
      hits.push({ common: 1, text });
    },
    result() {
      const sorted = [...hits].sort((a, b) => b.common - a.common);
      return { count: hits.length, examples: sorted.slice(0, EXAMPLES).map((h) => h.text) };
    },
  };
}

/** Per-database memo, so a run over every check reads each table once. */
const memo = new WeakMap();
function cached(db, key, make) {
  let entry = memo.get(db);
  if (!entry) memo.set(db, (entry = new Map()));
  if (!entry.has(key)) entry.set(key, make());
  return entry.get(key);
}

const allWords = (db) =>
  cached(db, 'words', () =>
    db.prepare('SELECT id, word, reading, furigana, senses, conjugation, pitch, common, usage, vocab_jlpt FROM words').all(),
  );
const allKanji = (db) =>
  cached(db, 'kanji', () =>
    new Map(
      db
        .prepare('SELECT id, literal, onyomi, kunyomi, grade FROM kanji')
        .all()
        .map((k) => [k.id, { ...k, on: JSON.parse(k.onyomi), kun: JSON.parse(k.kunyomi) }]),
    ),
  );
const parsedFurigana = (w) => {
  try {
    const f = JSON.parse(w.furigana);
    return Array.isArray(f) && f.every((s) => s && typeof s.text === 'string') ? f : null;
  } catch {
    return null;
  }
};
const parsedSenses = (w) => {
  try {
    return JSON.parse(w.senses);
  } catch {
    return [];
  }
};

/** The example corpus as one text, as the adjective audits scanned it (.private/audit-adjectives/corpus.js). */
const corpusText = (db) =>
  cached(db, 'corpus', () =>
    db
      .prepare('SELECT japanese FROM sentences ORDER BY id')
      .all()
      .map((r) => r.japanese)
      .join('\n'),
  );

const HAN = /\p{Script=Han}/u;
const KANA = /[\u3040-\u30ff]/u;

/** Uses of `form` in the corpus on a word boundary, counted by each test of the next characters. */
function countUses(text, form, tests) {
  const counts = tests.map(() => 0);
  let i = 0;
  while ((i = text.indexOf(form, i)) !== -1) {
    const prev = text[i - 1] ?? '';
    const boundaryOk = HAN.test(form[0]) ? !HAN.test(prev) : !(KANA.test(prev) && KANA.test(form[0]));
    if (boundaryOk) {
      const next = text.slice(i + form.length, i + form.length + 4);
      tests.forEach((test, t) => {
        if (test(next)) counts[t] += 1;
      });
    }
    i += 1;
  }
  return counts;
}
// X + な before a noun or なの / なん(だ); not ない / なく / なら (verb stems and nouns take those too), なんて / など.
const NA_NEXT = (s) => s[0] === 'な' && !/^な[らいくかけさしがぜ]/.test(s) && !/^なんて|^など/.test(s);
const NO_NEXT = (s) => s[0] === 'の';
const SURU_NEXT = (s) => /^(する|し[たてまなよ]|さ[せれ]|すれ|しろ|せよ)/.test(s);

/** Corpus な / の / する counts of every word with a な-adjective sense or class. */
const naUseCounts = (db) =>
  cached(db, 'naUses', () => {
    const text = corpusText(db);
    const out = [];
    for (const w of allWords(db)) {
      const senses = parsedSenses(w);
      const pos = new Set(senses.flatMap((s) => s.pos ?? []));
      if (!pos.has('adj-na') && w.conjugation !== 'adj-na') continue;
      const uk = (senses[0]?.misc ?? []).includes('uk');
      const forms = [...new Set([w.word, uk || w.word === w.reading ? w.reading : null].filter(Boolean))].filter(
        (f) => f.length >= 2 || HAN.test(f),
      );
      let na = 0;
      let no = 0;
      let suru = 0;
      for (const f of forms) {
        const [n, o, s] = countUses(text, f, [NA_NEXT, NO_NEXT, SURU_NEXT]);
        na += n;
        no += o;
        // する counted on the written word only (.private/audit-adjectives/suru.js).
        if (f === w.word) suru = s;
      }
      if (!forms.includes(w.word)) suru = countUses(text, w.word, [SURU_NEXT])[0];
      out.push({ w, senses, na, no, suru });
    }
    return out;
  });

// ---------------------------------------------------------------------------------------------------------------
// Invariants

function furiganaMalformed(db) {
  const c = collector();
  for (const w of allWords(db)) if (!parsedFurigana(w)) c.add(w, w.furigana.slice(0, 60));
  return c.result();
}

function furiganaText(db) {
  const c = collector();
  for (const w of allWords(db)) {
    const f = parsedFurigana(w);
    if (f && f.map((s) => s.text).join('') !== w.word) c.add(w, f.map((s) => s.text).join('|'));
  }
  return c.result();
}

/** Reading concatenation differs beyond katakana / hiragana script. */
function furiganaReading(db) {
  const c = collector();
  for (const w of allWords(db)) {
    const f = parsedFurigana(w);
    if (!f) continue;
    const reading = f.map((s) => s.reading ?? s.text).join('');
    if (reading !== w.reading && toHiragana(reading) !== toHiragana(w.reading)) c.add(w, `-> ${reading}`);
  }
  return c.result();
}

/** Reading concatenation differs only in kana script (a katakana segment in a hiragana reading). */
function furiganaReadingScript(db) {
  const c = collector();
  for (const w of allWords(db)) {
    const f = parsedFurigana(w);
    if (!f) continue;
    const reading = f.map((s) => s.reading ?? s.text).join('');
    if (reading !== w.reading && toHiragana(reading) === toHiragana(w.reading)) c.add(w, `-> ${reading}`);
  }
  return c.result();
}

function furiganaKanjiWithoutReading(db) {
  const c = collector();
  for (const w of allWords(db)) {
    for (const s of parsedFurigana(w) ?? []) if (s.reading === undefined && hasKanji(s.text)) c.add(w, s.text);
  }
  return c.result();
}

function furiganaEmptyReading(db) {
  const c = collector();
  for (const w of allWords(db)) {
    for (const s of parsedFurigana(w) ?? []) if (s.reading === '' || s.reading === null) c.add(w, s.text);
  }
  return c.result();
}

/** A word_kanji row whose word or kanji is missing, or whose kanji isn't the word's character at `position`. */
function wordKanjiConsistency(db) {
  const c = collector();
  const words = new Map(allWords(db).map((w) => [w.id, w]));
  const kanji = allKanji(db);
  for (const r of db.prepare('SELECT word_id, kanji_id, position FROM word_kanji').all()) {
    const w = words.get(r.word_id);
    const k = kanji.get(r.kanji_id);
    if (!w) c.addText(`word_kanji ${r.word_id}/${r.kanji_id}: no such word`);
    else if (!k) c.add(w, `kanji ${r.kanji_id}: no such kanji`);
    else if (w.id % 100 === 99) c.add(w, `kana-only word with a ${k.literal} row`);
    else if ([...w.word][r.position] !== k.literal) c.add(w, `${k.literal} not at ${r.position}`);
  }
  return c.result();
}

/** A kanji of a word's spelling (one in the kanji table) without its word_kanji row. */
function wordKanjiMissing(db) {
  const c = collector();
  const kanji = allKanji(db);
  const rows = new Set(db.prepare('SELECT word_id, kanji_id FROM word_kanji').all().map((r) => `${r.word_id}:${r.kanji_id}`));
  for (const w of allWords(db)) {
    if (w.id % 100 === 99) continue;
    for (const ch of new Set(w.word)) {
      const id = ch.codePointAt(0);
      if (kanji.has(id) && !rows.has(`${w.id}:${id}`)) c.add(w, ch);
    }
  }
  return c.result();
}

/** A typed reading that isn't in its kanji's reading list. */
function wordKanjiReadingListed(db) {
  const c = collector();
  const kanji = allKanji(db);
  const rows = db
    .prepare(
      `SELECT w.id, w.word, w.reading, w.common, wk.kanji_id, wk.kanji_reading, wk.reading_type
         FROM word_kanji wk JOIN words w ON w.id = wk.word_id WHERE wk.reading_type IS NOT NULL`,
    )
    .all();
  for (const r of rows) {
    const k = kanji.get(r.kanji_id);
    if (!k) continue;
    const list = r.reading_type === 'on' ? k.on : k.kun;
    if (!list.includes(r.kanji_reading)) c.add(r, `${k.literal} ${r.reading_type} ${r.kanji_reading}`);
  }
  return c.result();
}

/** Pitch: a JSON array of whole numbers from 0 to the reading's morae, at least one. */
function pitchWellFormed(db) {
  const c = collector();
  for (const w of allWords(db)) {
    if (w.pitch === null) continue;
    let p;
    try {
      p = JSON.parse(w.pitch);
    } catch {
      c.add(w, w.pitch);
      continue;
    }
    const morae = moraCount(w.reading);
    if (!Array.isArray(p) || p.length === 0 || !p.every((n) => Number.isInteger(n) && n >= 0 && n <= morae)) {
      c.add(w, `${w.pitch} (${morae} morae)`);
    }
  }
  return c.result();
}

function wordFormsOrphans(db) {
  const c = collector();
  for (const r of db
    .prepare('SELECT f.form, f.word_id FROM word_forms f LEFT JOIN words w ON w.id = f.word_id WHERE w.id IS NULL')
    .all()) {
    c.addText(`${r.form} -> ${r.word_id}`);
  }
  return c.result();
}

/** A sentence_words row whose sentence or word is missing, or whose surface isn't in the sentence. */
function sentenceWordsSurface(db) {
  const c = collector();
  const rows = db
    .prepare(
      `SELECT sw.sentence_id, sw.word_id, sw.surface, s.japanese, w.word
         FROM sentence_words sw LEFT JOIN sentences s ON s.id = sw.sentence_id LEFT JOIN words w ON w.id = sw.word_id`,
    )
    .all();
  for (const r of rows) {
    if (r.japanese === null) c.addText(`sentence ${r.sentence_id}: missing (word ${r.word_id})`);
    else if (r.word === null) c.addText(`word ${r.word_id}: missing (sentence ${r.sentence_id})`);
    else if (!r.surface || !r.japanese.includes(r.surface)) c.addText(`${r.word} ${r.word_id}: "${r.surface}" not in ${r.sentence_id} ${r.japanese}`);
  }
  return c.result();
}

/** Synonyms and antonyms: never the word itself nor another spelling of its entry, never a missing word. */
function wordRelationsSelf(db) {
  const c = collector();
  const rows = db
    .prepare(
      `SELECT r.word_id, r.related_id, r.kind, w.word, x.word AS other
         FROM word_relations r LEFT JOIN words w ON w.id = r.word_id LEFT JOIN words x ON x.id = r.related_id
        WHERE w.id IS NULL OR x.id IS NULL OR r.word_id / 100 = r.related_id / 100`,
    )
    .all();
  for (const r of rows) c.addText(`${r.word ?? r.word_id} ${r.kind} ${r.other ?? r.related_id}`);
  return c.result();
}

/** Verb pairs: two existing words of different entries. */
function verbPairsConsistency(db) {
  const c = collector();
  const rows = db
    .prepare(
      `SELECT p.intransitive_id AS a, p.transitive_id AS b, w.word, x.word AS other
         FROM verb_pairs p LEFT JOIN words w ON w.id = p.intransitive_id LEFT JOIN words x ON x.id = p.transitive_id
        WHERE w.id IS NULL OR x.id IS NULL OR p.intransitive_id / 100 = p.transitive_id / 100`,
    )
    .all();
  for (const r of rows) c.addText(`${r.word ?? r.a} / ${r.other ?? r.b}`);
  return c.result();
}

/** How far the Joyo kanji (grades 1-8) are from 2136. */
function joyoCount(db) {
  const n = db.prepare('SELECT COUNT(*) AS n FROM kanji WHERE grade BETWEEN 1 AND 8').get().n;
  return { count: Math.abs(n - EXPECTED_JOYO_COUNT), examples: n === EXPECTED_JOYO_COUNT ? [] : [`${n} Joyo kanji`] };
}

function conjugationKnown(db) {
  const c = collector();
  for (const w of allWords(db)) if (w.conjugation !== null && !KNOWN_CONJUGATIONS.has(w.conjugation)) c.add(w, w.conjugation);
  return c.result();
}

// ---------------------------------------------------------------------------------------------------------------
// Budgets

/** Part-of-speech codes in senses with no learner-facing label (shown raw): one per word and code. */
function posUnlabelled(db) {
  const labels = posLabelCodes();
  const c = collector();
  for (const w of allWords(db)) {
    const codes = new Set(parsedSenses(w).flatMap((s) => s.pos ?? []));
    for (const p of codes) if (!labels.has(p) && !/^v5/.test(p)) c.add(w, p);
  }
  return c.result();
}

/** One furigana segment over a word that mixes kanji and kana: no alignment was found (audit c1). */
function fallbackWholeWord(db) {
  const c = collector();
  for (const w of allWords(db)) {
    const f = parsedFurigana(w);
    if (f && f.length === 1 && f[0].reading !== undefined && [...w.word].some((ch) => !hasKanji(ch))) c.add(w);
  }
  return c.result();
}

/** A kanji's reading in a word that isn't matched to its on / kun list (audit c2, jukujikun excluded). */
function kanjiReadingUntyped(db) {
  const c = collector();
  const kanji = allKanji(db);
  const rows = db
    .prepare(
      `SELECT w.id, w.word, w.reading, w.common, wk.kanji_id, wk.kanji_reading
         FROM word_kanji wk JOIN words w ON w.id = wk.word_id
        WHERE wk.reading_type IS NULL AND wk.kanji_reading IS NOT NULL`,
    )
    .all();
  for (const r of rows) c.add(r, `${kanji.get(r.kanji_id)?.literal}:${r.kanji_reading}`);
  return c.result();
}

/** On'yomi chosen where a kun'yomi with its okurigana fits the word (audit c2c). */
function onyomiWhereKunFits(db) {
  const c = collector();
  const kanji = allKanji(db);
  const rows = db
    .prepare(
      `SELECT w.id, w.word, w.reading, w.common, w.furigana, wk.kanji_id, wk.position, wk.kanji_reading
         FROM word_kanji wk JOIN words w ON w.id = wk.word_id WHERE wk.reading_type = 'on'`,
    )
    .all();
  for (const r of rows) {
    const k = kanji.get(r.kanji_id);
    const f = parsedFurigana(r);
    if (!k || !f) continue;
    let pos = 0;
    let segmentReading = null;
    for (const s of f) {
      const len = [...s.text].length;
      if (pos === r.position && len === 1) segmentReading = s.reading;
      pos += len;
    }
    if (!segmentReading) continue;
    const following = [...r.word].slice(r.position + 1).join('');
    const kun = k.kun.find((reading) => {
      const [stem, okurigana = ''] = reading.replace(/-/g, '').split('.');
      return okurigana && following.startsWith(okurigana) && readingSurfaceForms(stem).has(segmentReading);
    });
    if (kun) c.add(r, `${k.literal} on ${r.kanji_reading}, kun ${kun}`);
  }
  return c.result();
}

/**
 * A less common kana-only word given a Waller (TANOS) level while another kana-only word of the same spelling
 * exists: the level was meant for one of them (audit c4c, measured from dict.db alone).
 */
function tanosRareKanaHomonym(db) {
  const c = collector();
  const bySpelling = new Map();
  for (const w of allWords(db)) {
    if (w.id % 100 !== 99) continue;
    const list = bySpelling.get(w.word) ?? [];
    list.push(w);
    bySpelling.set(w.word, list);
  }
  for (const list of bySpelling.values()) {
    if (list.length < 2) continue;
    for (const w of list) if (w.common === 0 && w.vocab_jlpt !== null) c.add(w, `N${w.vocab_jlpt}`);
  }
  return c.result();
}

/** Common words without a pitch accent (audit c5b). */
function commonNullPitch(db) {
  const c = collector();
  for (const w of allWords(db)) if (w.common === 1 && w.pitch === null) c.add(w);
  return c.result();
}

/** な-adjectives the corpus writes with の (の ≥ 5 and ≥ 5 × な): shown as Xな but used as Xの. */
function noDominantNa(db) {
  const c = collector();
  for (const r of naUseCounts(db)) {
    if (r.w.conjugation === 'adj-na' && r.no >= 5 && r.no >= 5 * r.na) c.add(r.w, `な${r.na} の${r.no}`);
  }
  return c.result();
}

/** Common な-adjectives whose first sense is a する verb the corpus uses as one (する ≥ 5 and ≥ 3 × な). */
function suruDominantNa(db) {
  const c = collector();
  for (const r of naUseCounts(db)) {
    if (r.w.conjugation !== 'adj-na' || r.w.common !== 1) continue;
    if (!(r.senses[0]?.pos ?? []).includes('vs')) continue;
    if (r.suru >= 5 && r.suru >= 3 * r.na) c.add(r.w, `な${r.na} する${r.suru}`);
  }
  return c.result();
}

/** Words with a な-adjective sense, no conjugation class, and corpus な ≥ 5 (大変-type). */
function naUnclassified(db) {
  const c = collector();
  for (const r of naUseCounts(db)) {
    if (r.w.conjugation === null && r.senses.some((s) => (s.pos ?? []).includes('adj-na')) && r.na >= 5) {
      c.add(r.w, `な${r.na}`);
    }
  }
  return c.result();
}

/** Less common kana-only words the corpus uses 20+ times: a proxy for common words demoted by mistake. */
function demotedKanaCommon(db) {
  const c = collector();
  const words = allWords(db)
    .filter((w) => w.id % 100 === 99 && w.common === 0 && w.usage >= 20)
    .sort((a, b) => b.usage - a.usage);
  for (const w of words) c.add(w, `usage ${w.usage}`);
  return c.result();
}

const INVARIANTS = {
  furiganaMalformed,
  furiganaText,
  furiganaReading,
  furiganaKanjiWithoutReading,
  furiganaEmptyReading,
  wordKanjiConsistency,
  wordKanjiMissing,
  wordKanjiReadingListed,
  pitchWellFormed,
  wordFormsOrphans,
  sentenceWordsSurface,
  wordRelationsSelf,
  verbPairsConsistency,
  joyoCount,
  conjugationKnown,
};

const BUDGETS = {
  furiganaReadingScript,
  posUnlabelled,
  fallbackWholeWord,
  kanjiReadingUntyped,
  onyomiWhereKunFits,
  tanosRareKanaHomonym,
  commonNullPitch,
  noDominantNa,
  suruDominantNa,
  naUnclassified,
  demotedKanaCommon,
};

/** Runs a set of checks: { name: { count, examples } }. */
function runChecks(db, checks) {
  const out = {};
  for (const [name, check] of Object.entries(checks)) out[name] = check(db);
  return out;
}

module.exports = { INVARIANTS, BUDGETS, runChecks, KNOWN_CONJUGATIONS, EXPECTED_JOYO_COUNT, posLabelCodes };
