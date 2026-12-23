'use strict';

/**
 * Screening checks of the N5 words and their example links (docs/reels-n5-plan.md D1a). Reads only; every finding is a
 * lead for a human, not a proven error. Same database and reviewed list, same result.
 */

const { stems, plain } = require('./text');

const CHECKS = ['n5-homograph', 'n5-register', 'n5-no-example', 'link-surface-missing', 'link-kanji-foreign', 'link-sense', 'link-inside-word', 'link-read-otherwise', 'reviewed-wrong'];
/** The checks about a word, not a link: their verdicts are in reviewedWords.json, since reviewed.json is imported by the app. */
const WORD_CHECKS = new Set(['n5-homograph', 'n5-register', 'n5-no-example']);
const VERDICTS = new Set(['wrong', 'variant', 'unresolved']);
/** JMdict misc codes of a first sense that a beginner's word should not have. Dialect is a separate JMdict field the dictionary does not store. */
const ODD_REGISTER = new Set(['arch', 'obs', 'obsc', 'rare', 'sl', 'net-sl', 'm-sl', 'vulg']);
/** "Far more used": this many times the word's usage, and at least this many uses. */
const USAGE_RATIO = 5;
const USAGE_FLOOR = 20;
/** How far a longer word may start before a surface with kanji, and end after it. */
const READ_BEFORE = 5;
const READ_AFTER = 6;
/** The surface with one of these after it says nothing about how the surface is read (今日は, 外に). */
const PARTICLES = ['は', 'に', 'で', 'の'];
/** First kana of a reading -> its voiced and half-voiced forms (rendaku). */
const VOICED = Object.fromEntries(
  [...'かきくけこさしすせそたちつてとはひふへほ'].map((k, i) => [k, ['がぎぐげござじずぜぞだぢづでどばびぶべぼ'[i], ...('はひふへほ'.includes(k) ? ['ぱぴぷぺぽ'['はひふへほ'.indexOf(k)]] : [])]]),
);

const KANA = /^[ぁ-ゖァ-ヺー]+$/;

const entryOf = (id) => Math.floor(id / 100);
const kanjiOf = (text) => text.match(/[一-龯]/g) ?? [];
const glossesOf = (word) => word.senses.flatMap((s) => s.glosses);
const byNumber = (a, b) => a - b;
const hiragana = (text) => text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));

function parseReviewed(list) {
  if (!Array.isArray(list)) throw new Error('reviewed list: not an array');
  for (const r of list) {
    if (!Number.isInteger(r.sentenceId) || !Number.isInteger(r.wordId) || !VERDICTS.has(r.verdict)) {
      throw new Error(`reviewed list: bad record ${JSON.stringify(r)}`);
    }
  }
  return list;
}

function parseReviewedWords(list) {
  if (!Array.isArray(list)) throw new Error('reviewed words: not an array');
  const seen = new Set();
  for (const r of list) {
    if (!Number.isInteger(r?.wordId) || !WORD_CHECKS.has(r.check) || r.verdict !== 'fine' || typeof r.reason !== 'string' || !r.reason.trim()) {
      throw new Error(`reviewed words: bad record ${JSON.stringify(r)}`);
    }
    const key = `${r.wordId}:${r.check}`;
    if (seen.has(key)) throw new Error(`reviewed words: ${r.wordId} ${r.check} is there twice`);
    seen.add(key);
  }
  return list;
}

function loadWords(db) {
  const words = new Map();
  const sql = 'SELECT id, word, reading, senses, usage, common, conjugation, vocab_jlpt FROM words ORDER BY id';
  for (const row of db.prepare(sql).all()) words.set(row.id, { ...row, senses: JSON.parse(row.senses) });
  return words;
}

function index(words) {
  const byReading = new Map();
  const byEntry = new Map();
  const add = (map, key, value) => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };
  for (const w of words.values()) {
    add(byReading, w.reading, w);
    add(byEntry, entryOf(w.id), w);
  }
  return { byReading, byEntry };
}

/** The other entries with a word of this reading: entry id -> those words, most used first. */
function otherEntries(word, byReading) {
  const entries = new Map();
  const others = (byReading.get(word.reading) ?? []).filter((w) => entryOf(w.id) !== entryOf(word.id));
  for (const w of [...others].sort((a, b) => b.usage - a.usage || a.id - b.id)) {
    const list = entries.get(entryOf(w.id));
    if (list) list.push(w);
    else entries.set(entryOf(w.id), [w]);
  }
  return entries;
}

const alternative = (w) => ({ id: w.id, word: w.word, reading: w.reading, gloss: w.senses[0]?.glosses.join('; ') ?? '', usage: w.usage });
const sortAlternatives = (list) => list.map(alternative).sort((a, b) => b.usage - a.usage || a.id - b.id);

function finding(reason, word, link, alternatives, evidence) {
  return {
    reason,
    wordId: word.id,
    word: word.word,
    reading: word.reading,
    ...(link ? { sentenceId: link.sentence_id, surface: link.surface, japanese: link.japanese, english: link.english } : {}),
    alternatives,
    evidence,
  };
}

function checkHomograph(word, { byReading, byEntry }) {
  const own = byEntry.get(entryOf(word.id));
  const usage = Math.max(...own.map((w) => w.usage));
  const meaning = new Set(own.flatMap(glossesOf).flatMap((g) => stems(g)));
  const found = [];
  const why = [];
  for (const list of otherEntries(word, byReading).values()) {
    const top = list[0];
    const dominant = top.usage >= USAGE_FLOOR && top.usage >= USAGE_RATIO * usage;
    const unrelated = word.id % 100 === 99 && top.usage > usage && !list.flatMap(glossesOf).flatMap((g) => stems(g)).some((s) => meaning.has(s));
    if (!dominant && !unrelated) continue;
    found.push(top);
    why.push(`${top.id} used ${top.usage}${dominant ? ', far more' : ''}${unrelated ? ', no shared gloss word' : ''}`);
  }
  if (found.length === 0) return null;
  return finding('n5-homograph', word, null, sortAlternatives(found), `own entry used ${usage}; ${why.sort().join('; ')}`);
}

function checkRegister(word) {
  const misc = (word.senses[0]?.misc ?? []).filter((m) => ODD_REGISTER.has(m));
  const reasons = [...(misc.length ? [`first sense marked ${misc.join(', ')}`] : []), ...(word.common ? [] : ['not a common word'])];
  return reasons.length ? finding('n5-register', word, null, [], reasons.join('; ')) : null;
}

function checkKanji(word, link, spellings, { byEntry }, entryForms, allWords) {
  const missing = kanjiOf(link.surface).filter((k) => !spellings.some((s) => s.includes(k)));
  if (missing.length === 0) return null;
  const entry = entryForms(word.id);
  const same = kanjiOf(link.surface).every((k) => entry.some((s) => s.includes(k)));
  // Words of other entries with the same reading that are written with the missing kanji.
  const others = same ? [] : allWords.filter((w) => w.reading === word.reading && entryOf(w.id) !== entryOf(word.id) && missing.every((k) => w.word.includes(k)));
  const evidence = `${missing.join('')} is in no spelling of the linked word; ${same ? 'another spelling of the same entry has it' : 'no spelling of the same entry has it'}`;
  return finding('link-kanji-foreign', word, link, sortAlternatives(others), evidence);
}

/** Kana surfaces only: a written kanji already says which entry is meant. */
function checkSense(word, link, { byReading, byEntry }) {
  if (kanjiOf(link.surface).length > 0) return null;
  const said = new Set(stems(link.english));
  const shared = (list) => [...new Set(list.flatMap(glossesOf).flatMap((g) => stems(plain(g))).filter((s) => said.has(s)))].sort();
  // The linked entry is read with its bracketed notes ("to build (a bridge)"), so that it is not flagged for them.
  if (byEntry.get(entryOf(word.id)).flatMap(glossesOf).flatMap((g) => stems(g)).some((s) => said.has(s))) return null;
  const inflected = link.surface !== word.reading && link.surface !== word.word;
  const found = [];
  const why = [];
  for (const list of otherEntries(word, byReading).values()) {
    // An inflected surface can only come from a word that conjugates the same way.
    const fitting = inflected ? list.filter((w) => w.conjugation === word.conjugation) : list;
    const words = shared(fitting);
    if (words.length === 0) continue;
    found.push(fitting[0]);
    why.push(`${fitting[0].id}: ${words.join(', ')}`);
  }
  if (found.length === 0) return null;
  return finding('link-sense', word, link, sortAlternatives(found), `English shares words only with another entry (${why.sort().join('; ')})`);
}

/** Kana spellings and readings of the common words the corpus uses: text -> words. */
function kanaWords(words) {
  const found = new Map();
  for (const w of words) {
    if (!w.common || w.usage < USAGE_FLOOR) continue;
    for (const text of new Set([w.word, w.reading])) {
      if (!KANA.test(text)) continue;
      if (!found.has(text)) found.set(text, []);
      found.get(text).push(w);
    }
  }
  return found;
}

/** A kana surface of 2+ letters that only occurs inside longer kana words (きれ in きれい): a part, not the word. */
function checkInside(word, link, kana, longest) {
  const { surface, japanese } = link;
  if (surface.length < 2 || !KANA.test(surface)) return null;
  const around = new Map();
  for (let at = japanese.indexOf(surface); at >= 0; at = japanese.indexOf(surface, at + 1)) {
    let covered = false;
    for (let start = Math.max(0, at + surface.length - longest); start <= at; start += 1) {
      for (let end = at + surface.length; end <= Math.min(japanese.length, start + longest); end += 1) {
        if (end - start <= surface.length) continue;
        const text = japanese.slice(start, end);
        for (const w of kana.get(text) ?? []) {
          if (entryOf(w.id) === entryOf(word.id)) continue;
          covered = true;
          around.set(w.id, [w, text]);
        }
      }
    }
    if (!covered) return null;
  }
  if (around.size === 0) return null;
  const texts = [...new Set([...around.values()].map(([, text]) => text))].sort();
  return finding('link-inside-word', word, link, sortAlternatives([...around.values()].map(([w]) => w)), `the surface only stands inside ${texts.join(', ')}`);
}

/** Spellings with kanji of every word, indexed once: text -> words. */
function writtenWords(db, words) {
  const found = new Map();
  for (const { form, word_id: id } of db.prepare('SELECT form, word_id FROM word_forms ORDER BY word_id, form').all()) {
    const word = words.get(id);
    if (!word || !/[一-龯々]/.test(form)) continue;
    if (!found.has(form)) found.set(form, []);
    found.get(form).push(word);
  }
  return found;
}

/** The ways the linked reading can sound inside a longer word. */
function soundsOf(word, surface) {
  let reading = hiragana(word.reading);
  if (surface !== word.word) {
    // An inflected surface: without the okurigana the word and its reading share.
    let shared = 0;
    while (shared < Math.min(word.word.length, reading.length) && /[ぁ-ん]/.test(word.word.at(-1 - shared)) && word.word.at(-1 - shared) === reading.at(-1 - shared)) shared += 1;
    reading = reading.slice(0, reading.length - shared) || reading;
  }
  const sounds = [reading, ...(VOICED[reading[0]] ?? []).map((first) => first + reading.slice(1))];
  return [...sounds, ...sounds.filter((s) => s.length > 1 && /[ちつくき]$/.test(s)).map((s) => `${s.slice(0, -1)}っ`)];
}

/** A surface with kanji that only stands inside longer words read without the linked reading (南 in 南下). */
function checkReading(word, link, written) {
  const { surface, japanese } = link;
  if (kanjiOf(surface).length === 0) return null;
  const sounds = soundsOf(word, surface);
  const around = new Map();
  const named = new Set();
  for (let at = japanese.indexOf(surface); at >= 0; at = japanese.indexOf(surface, at + 1)) {
    const after = at + surface.length;
    let covered = false;
    for (let start = Math.max(0, at - READ_BEFORE); start <= at; start += 1) {
      for (let end = after; end <= Math.min(japanese.length, after + READ_AFTER); end += 1) {
        const text = japanese.slice(start, end);
        if (text === surface || PARTICLES.some((p) => text === surface + p)) continue;
        const others = (written.get(text) ?? []).filter((w) => entryOf(w.id) !== entryOf(word.id));
        if (others.length === 0 || others.some((w) => sounds.some((s) => hiragana(w.reading).includes(s)))) continue;
        covered = true;
        for (const w of others) {
          around.set(w.id, w);
          named.add(`${text} (${w.reading})`);
        }
      }
    }
    if (!covered) return null;
  }
  if (around.size === 0) return null;
  return finding('link-read-otherwise', word, link, sortAlternatives([...around.values()]), `the surface only stands inside ${[...named].sort().join(', ')}`);
}

const compare = (a, b) =>
  byNumber(CHECKS.indexOf(a.reason), CHECKS.indexOf(b.reason)) || a.wordId - b.wordId || (a.sentenceId ?? 0) - (b.sentenceId ?? 0) || (a.surface ?? '').localeCompare(b.surface ?? '', 'ja');

/** Runs every check. `db` is an open node:sqlite DatabaseSync; `reviewed` and `reviewedWords` the parsed reviewed lists. */
function audit(db, reviewed = [], reviewedWords = []) {
  parseReviewed(reviewed);
  const fineWords = new Set(parseReviewedWords(reviewedWords).map((r) => `${r.wordId}:${r.check}`));
  const words = loadWords(db);
  const allWords = [...words.values()];
  const maps = index(words);
  const n5 = allWords.filter((w) => w.vocab_jlpt === 5);
  const links = db
    .prepare(
      `SELECT l.sentence_id, l.word_id, l.surface, s.japanese, s.english FROM sentence_words l
       JOIN words w ON w.id = l.word_id LEFT JOIN sentences s ON s.id = l.sentence_id
       WHERE w.vocab_jlpt = 5 ORDER BY l.word_id, l.sentence_id`,
    )
    .all();

  const formsOfWord = db.prepare('SELECT form FROM word_forms WHERE word_id = ?');
  const formsOfEntry = db.prepare('SELECT form FROM word_forms WHERE word_id BETWEEN ? AND ?');
  const entryForms = (id) => {
    const low = entryOf(id) * 100;
    return [...formsOfEntry.all(low, low + 99).map((r) => r.form), ...maps.byEntry.get(entryOf(id)).map((w) => w.word)];
  };

  const findings = [];
  const add = (f) => f && findings.push(f);
  const linked = new Set(links.map((l) => l.word_id));
  for (const word of n5) {
    add(checkHomograph(word, maps));
    add(checkRegister(word));
    if (!linked.has(word.id)) add(finding('n5-no-example', word, null, [], 'no linked sentence'));
  }
  const spellings = new Map();
  const kana = kanaWords(allWords);
  const longest = Math.max(0, ...[...kana.keys()].map((text) => text.length));
  const written = writtenWords(db, words);
  for (const link of links) {
    const word = words.get(link.word_id);
    let own = spellings.get(word.id);
    if (!own) spellings.set(word.id, (own = [word.word, ...formsOfWord.all(word.id).map((r) => r.form)]));
    if (link.japanese === null || !link.japanese.includes(link.surface)) {
      add(finding('link-surface-missing', word, link, [], link.japanese === null ? 'the sentence does not exist' : 'the surface is not in the sentence'));
      if (link.japanese === null) continue;
    }
    add(checkKanji(word, link, own, maps, entryForms, allWords));
    add(checkSense(word, link, maps));
    add(checkInside(word, link, kana, longest));
    add(checkReading(word, link, written));
  }

  // Confirmed pairs are looked up directly, so they stay checked when the word leaves N5 or no check finds them.
  const pair = db.prepare(
    `SELECT l.sentence_id, l.word_id, l.surface, s.japanese, s.english FROM sentence_words l
     LEFT JOIN sentences s ON s.id = l.sentence_id WHERE l.sentence_id = ? AND l.word_id = ?`,
  );
  const verdicts = new Map();
  for (const r of reviewed) {
    verdicts.set(`${r.sentenceId}:${r.wordId}`, r.verdict);
    if (r.verdict !== 'wrong') continue;
    const link = pair.get(r.sentenceId, r.wordId);
    const word = words.get(r.wordId);
    if (!link || !word) continue;
    const other = words.get(r.alternativeId);
    add(finding('reviewed-wrong', word, link, other ? [alternative(other)] : [], r.reason ?? 'confirmed wrong'));
  }

  findings.sort(compare);
  for (const f of findings) {
    if (f.sentenceId === undefined) {
      f.status = fineWords.has(`${f.wordId}:${f.reason}`) ? 'fine' : 'open';
      continue;
    }
    const verdict = verdicts.get(`${f.sentenceId}:${f.wordId}`);
    f.status = verdict === 'wrong' ? 'wrong' : verdict === 'variant' ? 'fine' : 'open';
  }

  const summary = CHECKS.map((check) => {
    const own = findings.filter((f) => f.reason === check);
    const count = (status) => own.filter((f) => f.status === status).length;
    return { check, total: own.length, open: count('open'), fine: count('fine'), wrong: count('wrong') };
  });
  const totals = {
    n5Words: n5.length,
    n5SharedReading: n5.filter((w) => otherEntries(w, maps.byReading).size > 0).length,
    sentenceLinks: links.length,
    sentences: new Set(links.map((l) => l.sentence_id)).size,
  };
  return { totals, summary, findings, confirmedWrong: findings.filter((f) => f.reason === 'reviewed-wrong').length };
}

module.exports = { CHECKS, audit, parseReviewed, parseReviewedWords };
