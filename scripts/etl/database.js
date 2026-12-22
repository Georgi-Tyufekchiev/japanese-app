'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const { katakanaToHiragana, KANGXI_RADICALS } = require('./text');

/**
 * Dictionary schema version (PRAGMA user_version). The dictionary is read-only reference data;
 * learner data lives in a separate user database (see services/db/userSchema.ts).
 */
const DICTIONARY_SCHEMA_VERSION = 10;

const SCHEMA_SQL = `
CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- id is the kanji's Unicode code point, so it is stable across rebuilds.
CREATE TABLE kanji (
  id            INTEGER PRIMARY KEY,
  literal       TEXT    NOT NULL UNIQUE,
  stroke_count  INTEGER NOT NULL,        -- KanjiVG stroke count (matches stroke_paths)
  grade         INTEGER,                 -- 1-6, 8 = Joyo; 9 = Jinmeiyo
  jlpt          INTEGER,                 -- 5 (N5) .. 1 (N1); NULL if not on a JLPT list
  onyomi        TEXT    NOT NULL,        -- JSON string[] (katakana)
  kunyomi       TEXT    NOT NULL,        -- JSON string[] (hiragana, '.' marks okurigana)
  meanings      TEXT    NOT NULL,        -- JSON string[]
  stroke_paths  TEXT    NOT NULL,        -- JSON string[] of SVG 'd' paths, 109x109 viewBox, in stroke order
  stroke_types  TEXT    NOT NULL,        -- JSON string[] KanjiVG stroke type per stroke (e.g. '㇑', '㇕a')
  stroke_starts TEXT    NOT NULL,        -- JSON [x, y][] start point of each stroke (stroke number placement)
  radical       TEXT    NOT NULL,        -- Kangxi radical character
  radical_number INTEGER NOT NULL,       -- Kangxi radical number 1-214
  radical_name  TEXT    NOT NULL,        -- English name from Unicode (e.g. 'water')
  components    TEXT    NOT NULL,        -- JSON KanjiVG component tree {element, position?, radical?, phonetic?, children}[]
  lookalike_ids TEXT    NOT NULL,        -- JSON number[] of kanji.id, most confusable first
  frequency     INTEGER                  -- newspaper frequency rank (1 = most common)
);
CREATE INDEX idx_kanji_jlpt ON kanji (jlpt, frequency);

-- id = JMdict ent_seq * 100 + kanji-spelling index (99 = kana-only word), stable across rebuilds.
CREATE TABLE words (
  id          INTEGER PRIMARY KEY,
  word        TEXT    NOT NULL,
  reading     TEXT    NOT NULL,          -- hiragana (katakana for katakana-only words)
  furigana    TEXT    NOT NULL,          -- JSON {text, reading?}[] ruby segments
  senses      TEXT    NOT NULL,          -- JSON {pos: string[], glosses: string[], misc: string[]}[]
  jlpt        INTEGER,                   -- estimated: hardest JLPT level among the word's kanji
  rank        INTEGER NOT NULL,          -- JMdict frequency bucket, lower = more common
  conjugation TEXT,                      -- JMdict code deciding how it conjugates (v5k, v1, adj-i, adj-na, vs...)
  usage       INTEGER NOT NULL,          -- occurrences in the Tanaka corpus: how common in everyday sentences
  pitch       TEXT,                      -- JSON number[]: pitch accent downstep positions (0 = flat), most common first (Kanjium)
  core_rank   INTEGER,                   -- 1..1500 for the core vocabulary (most used in the corpus), else NULL
  common      INTEGER NOT NULL,          -- 1 = common word; 0 = less common (search, lists and own flashcards only)
  learn_rank  INTEGER NOT NULL,          -- 1 = the most useful word to learn first (scripts/etl/wordScore.js), every word
  vocab_jlpt  INTEGER,                   -- the word's own level from Waller's lists (5 = N5), NULL when on no list
  kana_usage  INTEGER NOT NULL           -- of usage, the occurrences written without kanji (held-out sentences left out)
);
CREATE INDEX idx_words_word ON words (word);
CREATE INDEX idx_words_reading ON words (reading);
CREATE INDEX idx_words_conjugation ON words (conjugation, rank);
CREATE INDEX idx_words_core ON words (core_rank) WHERE core_rank IS NOT NULL;
CREATE INDEX idx_words_learn ON words (learn_rank);

-- Every spelling and reading of each word's dictionary entry (彼処, あすこ -> あそこ), to match imported words.
CREATE TABLE word_forms (
  form    TEXT    NOT NULL,
  word_id INTEGER NOT NULL REFERENCES words (id),
  PRIMARY KEY (form, word_id)
) WITHOUT ROWID;

-- Binds each kanji in a word to the reading it takes there.
CREATE TABLE word_kanji (
  word_id       INTEGER NOT NULL REFERENCES words (id),
  kanji_id      INTEGER NOT NULL REFERENCES kanji (id),
  position      INTEGER NOT NULL,        -- character index of the kanji in the word
  kanji_reading TEXT,                    -- as listed in kanji.onyomi/kunyomi; NULL for jukujikun
  reading_type  TEXT CHECK (reading_type IN ('on', 'kun')),
  PRIMARY KEY (word_id, kanji_id)
) WITHOUT ROWID;
CREATE INDEX idx_word_kanji_kanji ON word_kanji (kanji_id);

-- Tanaka corpus (Tatoeba) example sentences; id is the Tatoeba Japanese sentence id (an AI-written line: 1,000,000,000 + its word id).
CREATE TABLE sentences (
  id       INTEGER PRIMARY KEY,
  japanese TEXT    NOT NULL,
  english  TEXT    NOT NULL,
  quality  INTEGER NOT NULL,             -- 0-100: how good a line to show a learner (scripts/etl/sentenceScore.js)
  flags    INTEGER NOT NULL              -- a bit per reason: 1 proverb, 2 insult, 4 plain command, 8 fragment, 16 two sentences or dialogue, 32 doubtful English, 64 name, 128 Latin letters or ellipsis, 256 written by an AI (scripts/etl/aiSentences.js; only a word's example)
);

-- Which word follows which in the Tanaka corpus (held-out sentences excluded), for the breakdown's context
-- (utils/sentence.ts). Keys as the breakdown's pieces: a word id, or 'g:' + a grammar-table text.
CREATE TABLE word_bigrams (
  prev  TEXT    NOT NULL,
  next  TEXT    NOT NULL,
  count INTEGER NOT NULL,
  pmi   REAL    NOT NULL,                -- log2 of how much more often than chance; only pairs above chance
  PRIMARY KEY (prev, next)
) WITHOUT ROWID;

CREATE TABLE sentence_words (
  sentence_id INTEGER NOT NULL REFERENCES sentences (id),
  word_id     INTEGER NOT NULL REFERENCES words (id),
  surface     TEXT    NOT NULL,          -- the word as written in the sentence (cloze target)
  PRIMARY KEY (word_id, sentence_id)
) WITHOUT ROWID;

-- Synonyms and antonyms of verbs and adjectives (Japanese WordNet), grouped by meaning.
CREATE TABLE word_meanings (
  word_id INTEGER NOT NULL REFERENCES words (id),
  meaning INTEGER NOT NULL,              -- 0 = most relevant meaning
  gloss   TEXT    NOT NULL,              -- English definition (CILI), else the Japanese WordNet definition
  PRIMARY KEY (word_id, meaning)
) WITHOUT ROWID;

CREATE TABLE word_relations (
  word_id    INTEGER NOT NULL REFERENCES words (id),
  meaning    INTEGER NOT NULL,
  kind       TEXT    NOT NULL CHECK (kind IN ('synonym', 'antonym')),
  related_id INTEGER NOT NULL REFERENCES words (id),
  position   INTEGER NOT NULL,           -- most common related word first
  PRIMARY KEY (word_id, meaning, kind, position)
) WITHOUT ROWID;

-- Intransitive / transitive verb pairs written with the same kanji (開く ↔ 開ける).
CREATE TABLE verb_pairs (
  intransitive_id INTEGER NOT NULL REFERENCES words (id),
  transitive_id   INTEGER NOT NULL REFERENCES words (id),
  PRIMARY KEY (intransitive_id, transitive_id)
) WITHOUT ROWID;
CREATE INDEX idx_verb_pairs_transitive ON verb_pairs (transitive_id);

CREATE VIRTUAL TABLE kanji_fts USING fts5(literal, onyomi, kunyomi, meanings, tokenize='unicode61');
-- Contentless: search reads only its rowids (services/db/words.ts, listSearch.ts), so no second copy of the text is kept
-- (about 11 MB). Its columns read as NULL; join words for the text.
CREATE VIRTUAL TABLE words_fts USING fts5(word, reading, meanings, tokenize='unicode61', content='');
`;

/** Search text for readings: both kana scripts for on'yomi (users type either), full word + stem for kun'yomi. */
function ftsOnyomi(onyomi) {
  return onyomi.map((on) => `${on} ${katakanaToHiragana(on)}`).join(' ');
}

function ftsKunyomi(kunyomi) {
  return kunyomi
    .map((kun) => {
      const clean = kun.replace(/-/g, '');
      const [stem] = clean.split('.');
      const full = clean.replace('.', '');
      return full === stem ? full : `${full} ${stem}`;
    })
    .join(' ');
}

/**
 * Writes the dictionary to a temporary file, then replaces outputPath with it. `check(tempPath)` (optional) runs on the
 * finished file first; if it throws, outputPath is left as it was.
 */
function writeDictionary(
  outputPath,
  {
    kanjiList,
    radicalNames,
    lookalikes,
    words,
    wordForms,
    wordKanji,
    sentences,
    sentenceWords,
    bigrams,
    wordRelations,
    verbPairs,
    meta,
  },
  { check } = {},
) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const tempPath = `${outputPath}.tmp`;
  fs.rmSync(tempPath, { force: true });

  const db = new DatabaseSync(tempPath);
  db.exec('PRAGMA journal_mode = DELETE;');
  db.exec(SCHEMA_SQL);

  const insertKanji = db.prepare(`
    INSERT INTO kanji (id, literal, stroke_count, grade, jlpt, onyomi, kunyomi, meanings, stroke_paths,
                       stroke_types, stroke_starts, radical, radical_number, radical_name, components,
                       lookalike_ids, frequency)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertKanjiFts = db.prepare(
    'INSERT INTO kanji_fts (rowid, literal, onyomi, kunyomi, meanings) VALUES (?, ?, ?, ?, ?)',
  );
  const insertWord = db.prepare(
    'INSERT INTO words (id, word, reading, furigana, senses, jlpt, rank, conjugation, usage, pitch, core_rank, common, learn_rank, vocab_jlpt, kana_usage) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const insertWordForm = db.prepare('INSERT OR IGNORE INTO word_forms (form, word_id) VALUES (?, ?)');
  const insertWordFts = db.prepare('INSERT INTO words_fts (rowid, word, reading, meanings) VALUES (?, ?, ?, ?)');
  const insertWordKanji = db.prepare(
    'INSERT INTO word_kanji (word_id, kanji_id, position, kanji_reading, reading_type) VALUES (?, ?, ?, ?, ?)',
  );
  const insertSentence = db.prepare('INSERT INTO sentences (id, japanese, english, quality, flags) VALUES (?, ?, ?, ?, ?)');
  const insertSentenceWord = db.prepare(
    'INSERT INTO sentence_words (sentence_id, word_id, surface) VALUES (?, ?, ?)',
  );
  const insertBigram = db.prepare('INSERT INTO word_bigrams (prev, next, count, pmi) VALUES (?, ?, ?, ?)');
  const insertMeaning = db.prepare('INSERT INTO word_meanings (word_id, meaning, gloss) VALUES (?, ?, ?)');
  const insertRelation = db.prepare(
    'INSERT INTO word_relations (word_id, meaning, kind, related_id, position) VALUES (?, ?, ?, ?, ?)',
  );
  const insertVerbPair = db.prepare('INSERT INTO verb_pairs (intransitive_id, transitive_id) VALUES (?, ?)');
  const insertMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');

  db.exec('BEGIN');
  for (const k of kanjiList) {
    insertKanji.run(
      k.id,
      k.literal,
      k.strokeCount,
      k.grade,
      k.jlpt,
      JSON.stringify(k.onyomi),
      JSON.stringify(k.kunyomi),
      JSON.stringify(k.meanings),
      JSON.stringify(k.paths),
      JSON.stringify(k.strokeTypes),
      JSON.stringify(k.startPoints),
      KANGXI_RADICALS[k.radicalNumber - 1],
      k.radicalNumber,
      radicalNames[k.radicalNumber - 1],
      JSON.stringify(k.tree),
      JSON.stringify(lookalikes.get(k.id) ?? []),
      k.frequency,
    );
    insertKanjiFts.run(k.id, k.literal, ftsOnyomi(k.onyomi), ftsKunyomi(k.kunyomi), k.meanings.join(' '));
  }
  for (const w of words) {
    insertWord.run(w.id, w.word, w.reading, JSON.stringify(w.furigana), JSON.stringify(w.senses), w.jlpt, w.rank, w.conjugation, w.usage ?? 0, w.pitch ? JSON.stringify(w.pitch) : null, w.coreRank ?? null, w.common === false ? 0 : 1, w.learnRank, w.vocabJlpt ?? null, w.kanaUsage ?? 0);
    const hiragana = katakanaToHiragana(w.reading);
    const readings = hiragana === w.reading ? w.reading : `${w.reading} ${hiragana}`;
    insertWordFts.run(w.id, w.word, readings, w.senses.flatMap((s) => s.glosses).join(' '));
  }
  for (const f of wordForms) insertWordForm.run(f.form, f.wordId);
  for (const wk of wordKanji) {
    insertWordKanji.run(wk.wordId, wk.kanjiId, wk.position, wk.kanjiReading, wk.readingType);
  }
  for (const s of sentences) insertSentence.run(s.id, s.japanese, s.english, s.quality, s.flags);
  for (const sw of sentenceWords) insertSentenceWord.run(sw.sentenceId, sw.wordId, sw.surface);
  for (const b of bigrams ?? []) insertBigram.run(b.prev, b.next, b.count, b.pmi);
  for (const m of wordRelations.meanings) insertMeaning.run(m.wordId, m.meaning, m.gloss);
  for (const r of wordRelations.relations) insertRelation.run(r.wordId, r.meaning, r.kind, r.relatedId, r.position);
  for (const p of verbPairs) insertVerbPair.run(p.intransitiveId, p.transitiveId);
  for (const [key, value] of Object.entries(meta)) insertMeta.run(key, String(value));
  db.exec('COMMIT');

  db.exec(`
    INSERT INTO kanji_fts (kanji_fts) VALUES ('optimize');
    INSERT INTO words_fts (words_fts) VALUES ('optimize');
    PRAGMA user_version = ${DICTIONARY_SCHEMA_VERSION};
    ANALYZE;
    VACUUM;
  `);
  db.close();

  // A check that throws leaves the old dictionary in place (and the new one at the .tmp path, to look at).
  if (check) check(tempPath);

  fs.rmSync(outputPath, { force: true });
  fs.renameSync(tempPath, outputPath);
}

module.exports = { writeDictionary, DICTIONARY_SCHEMA_VERSION };
