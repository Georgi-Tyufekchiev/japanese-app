/**
 * The words' search index as the ETL writes it (scripts/etl/database.js): contentless, so it answers with row ids alone
 * and keeps no second copy of the text.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const { writeDictionary } = require('../database');

const word = (id, spelling, reading, glosses) => ({
  id,
  word: spelling,
  reading,
  furigana: [{ text: spelling }],
  senses: [{ pos: [], glosses, misc: [] }],
  jlpt: null,
  rank: 1,
  conjugation: null,
  learnRank: id,
});

describe('words_fts', () => {
  let dir;
  let db;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dict-'));
    const file = path.join(dir, 'dict.db');
    writeDictionary(file, {
      kanjiList: [],
      radicalNames: [],
      lookalikes: new Map(),
      words: [
        word(100, '食べる', 'たべる', ['to eat']),
        word(200, '食べ物', 'たべもの', ['food']),
        word(300, 'コーヒー', 'コーヒー', ['coffee']),
      ],
      wordForms: [],
      wordKanji: [],
      sentences: [],
      sentenceWords: [],
      bigrams: [],
      wordRelations: { meanings: [], relations: [] },
      verbPairs: [],
      meta: {},
    });
    db = new DatabaseSync(file, { readOnly: true });
  });
  afterAll(() => {
    db?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  // As services/db/words.ts and listSearch.ts ask it.
  const search = (match) =>
    db
      .prepare('SELECT w.word FROM words w WHERE w.id IN (SELECT rowid FROM words_fts WHERE words_fts MATCH ?) ORDER BY w.id')
      .all(match)
      .map((r) => r.word);

  it('finds words by the start of their reading, in either kana, and by meaning', () => {
    expect(search('reading : "たべ"*')).toEqual(['食べる', '食べ物']);
    expect(search('reading : "こーひ"*')).toEqual(['コーヒー']);
    expect(search('meanings : "eat"*')).toEqual(['食べる']);
    expect(search('meanings : "たべ"*')).toEqual([]);
  });

  it('keeps no copy of the text', () => {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'words_fts%'").all();
    expect(tables.map((t) => t.name)).not.toContain('words_fts_content');
    expect(db.prepare('SELECT word, reading, meanings FROM words_fts WHERE rowid = 100').get()).toEqual({
      word: null,
      reading: null,
      meanings: null,
    });
  });
});
