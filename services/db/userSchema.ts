/**
 * Schema of the user database (user.db): everything the learner creates. It is never replaced by a
 * dictionary update. Kanji are referenced by id (= Unicode code point), which is stable across dictionary
 * builds, so no foreign keys cross into the attached dictionary.
 *
 * MIGRATIONS[n] upgrades from version n to n + 1. Append; never edit a shipped migration.
 */
export const USER_MIGRATIONS: readonly string[] = [
  // 0 -> 1
  `
  CREATE TABLE writing_progress (
    kanji_id   INTEGER PRIMARY KEY,
    box        INTEGER NOT NULL CHECK (box BETWEEN 1 AND 5),
    updated_at TEXT    NOT NULL
  );
  CREATE INDEX idx_writing_progress_box ON writing_progress (box);

  CREATE TABLE srs_items (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kanji_id    INTEGER NOT NULL UNIQUE,
    interval    INTEGER NOT NULL DEFAULT 0,   -- days
    repetition  INTEGER NOT NULL DEFAULT 0,
    ease_factor REAL    NOT NULL DEFAULT 2.5,
    due_date    TEXT    NOT NULL              -- ISO 8601 UTC
  );
  CREATE INDEX idx_srs_items_due ON srs_items (due_date);

  -- One row per review, for statistics and SM-2 / Leitner history.
  CREATE TABLE review_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kanji_id    INTEGER NOT NULL,
    mode        TEXT    NOT NULL CHECK (mode IN ('writing', 'flashcard')),
    grade       INTEGER NOT NULL,             -- writing: 0 fail / 1 pass; flashcard: SM-2 quality 0-5
    reviewed_at TEXT    NOT NULL,             -- ISO 8601 UTC
    duration_ms INTEGER
  );
  CREATE INDEX idx_review_log_time ON review_log (reviewed_at);
  CREATE INDEX idx_review_log_kanji ON review_log (kanji_id, reviewed_at);

  CREATE TABLE custom_sentences (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kanji_id    INTEGER NOT NULL,
    sentence_ja TEXT    NOT NULL,
    sentence_en TEXT    NOT NULL DEFAULT '',
    created_at  TEXT    NOT NULL
  );
  CREATE INDEX idx_custom_sentences_kanji ON custom_sentences (kanji_id);

  CREATE TABLE custom_lists (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL,
    created_at TEXT    NOT NULL
  );

  CREATE TABLE kanji_list_items (
    list_id  INTEGER NOT NULL REFERENCES custom_lists (id) ON DELETE CASCADE,
    kanji_id INTEGER NOT NULL,
    added_at TEXT    NOT NULL,
    PRIMARY KEY (list_id, kanji_id)
  );
  `,
  // 1 -> 2: custom sentences become editable
  `
  ALTER TABLE custom_sentences ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';
  UPDATE custom_sentences SET updated_at = created_at;
  `,
  // 2 -> 3: writing reviews record whether a hint (ghost outline, stroke replay) was used; app settings
  `
  ALTER TABLE review_log ADD COLUMN hint_used INTEGER NOT NULL DEFAULT 0;

  CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL                       -- JSON
  );
  `,
  // 3 -> 4: SM-2 flashcards for kanji and words (replaces the never-used per-kanji srs_items);
  // the review log can reference a word instead of a kanji.
  `
  CREATE TABLE srs_cards (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    kind             TEXT    NOT NULL CHECK (kind IN ('kanji', 'word')),
    ref_id           INTEGER NOT NULL,        -- kanji code point or JMdict word id
    repetition       INTEGER NOT NULL DEFAULT 0,
    interval         INTEGER NOT NULL DEFAULT 0,   -- days
    ease_factor      REAL    NOT NULL DEFAULT 2.5,
    due_date         TEXT    NOT NULL,        -- local calendar date YYYY-MM-DD
    lapses           INTEGER NOT NULL DEFAULT 0,
    created_at       TEXT    NOT NULL,        -- ISO 8601 UTC, first review
    last_reviewed_at TEXT,
    UNIQUE (kind, ref_id)
  );
  CREATE INDEX idx_srs_cards_due ON srs_cards (due_date);
  INSERT INTO srs_cards (kind, ref_id, repetition, interval, ease_factor, due_date, created_at)
  SELECT 'kanji', kanji_id, repetition, interval, ease_factor, date(due_date, 'localtime'), due_date FROM srs_items;
  DROP TABLE srs_items;

  CREATE TABLE review_log_v4 (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kanji_id    INTEGER,
    word_id     INTEGER,
    mode        TEXT    NOT NULL CHECK (mode IN ('writing', 'flashcard')),
    grade       INTEGER NOT NULL,             -- writing: 0 fail / 1 pass; flashcard: SM-2 quality 0-5
    reviewed_at TEXT    NOT NULL,
    duration_ms INTEGER,
    hint_used   INTEGER NOT NULL DEFAULT 0,
    CHECK ((kanji_id IS NULL) <> (word_id IS NULL))
  );
  INSERT INTO review_log_v4 (id, kanji_id, mode, grade, reviewed_at, duration_ms, hint_used)
  SELECT id, kanji_id, mode, grade, reviewed_at, duration_ms, hint_used FROM review_log;
  DROP TABLE review_log;
  ALTER TABLE review_log_v4 RENAME TO review_log;
  CREATE INDEX idx_review_log_time ON review_log (reviewed_at);
  CREATE INDEX idx_review_log_kanji ON review_log (kanji_id, reviewed_at);
  CREATE INDEX idx_review_log_word ON review_log (word_id, reviewed_at);
  `,
  // 4 -> 5: a personal note (mnemonic) per kanji
  `
  CREATE TABLE kanji_notes (
    kanji_id   INTEGER PRIMARY KEY,
    note       TEXT    NOT NULL,
    updated_at TEXT    NOT NULL
  );
  `,
  // 5 -> 6: a personal note per word (verbs and adjectives in the Words tab)
  `
  CREATE TABLE word_notes (
    word_id    INTEGER PRIMARY KEY,           -- JMdict word id
    note       TEXT    NOT NULL,
    updated_at TEXT    NOT NULL
  );
  `,
  // 6 -> 7: sentences the learner broke down, most recent first
  `
  CREATE TABLE breakdown_history (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    text       TEXT    NOT NULL UNIQUE,
    created_at TEXT    NOT NULL,
    viewed_at  TEXT    NOT NULL
  );
  CREATE INDEX idx_breakdown_history_viewed ON breakdown_history (viewed_at);
  `,
  // 7 -> 8: lists hold words as well as kanji (a course lesson has both)
  `
  CREATE TABLE word_list_items (
    list_id  INTEGER NOT NULL REFERENCES custom_lists (id) ON DELETE CASCADE,
    word_id  INTEGER NOT NULL,                -- JMdict word id
    added_at TEXT    NOT NULL,
    PRIMARY KEY (list_id, word_id)
  );
  CREATE INDEX idx_word_list_items_word ON word_list_items (word_id);
  `,
  // 8 -> 9: flashcards scheduled with FSRS. Each card's memory (stability, difficulty, state) is rebuilt
  // from its review_log history on the next launch (rebuildFlashcardMemory); repetition, interval and
  // lapses now hold FSRS's reps, scheduled days and lapses, and ease_factor is no longer used.
  `
  ALTER TABLE srs_cards ADD COLUMN stability REAL;
  ALTER TABLE srs_cards ADD COLUMN difficulty REAL;
  ALTER TABLE srs_cards ADD COLUMN state INTEGER;
  `,
  // 9 -> 10: writing reviews scheduled with FSRS too. The box stays as a label derived from stability;
  // each kanji's memory is rebuilt from its writing review history on the next launch (rebuildWritingMemory).
  `
  ALTER TABLE writing_progress ADD COLUMN stability REAL;
  ALTER TABLE writing_progress ADD COLUMN difficulty REAL;
  ALTER TABLE writing_progress ADD COLUMN state INTEGER;
  ALTER TABLE writing_progress ADD COLUMN reps INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE writing_progress ADD COLUMN lapses INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE writing_progress ADD COLUMN last_review TEXT;
  ALTER TABLE writing_progress ADD COLUMN due_date TEXT;          -- local calendar date YYYY-MM-DD
  `,
  // 10 -> 11: practice rounds are logged as reviews too (FSRS learns from them), marked so they don't count
  // as today's reviews or new kanji.
  `
  ALTER TABLE review_log ADD COLUMN practice INTEGER NOT NULL DEFAULT 0;
  `,
  // 11 -> 12: "My words", words the learner picked for flashcards (any dictionary word, also imported
  // ones). Their cards are a deck of their own with its own daily new limit.
  `
  CREATE TABLE my_words (
    word_id  INTEGER PRIMARY KEY,             -- JMdict word id
    added_at TEXT    NOT NULL
  );
  `,
  // 12 -> 13: known-word tracking. Only the learner's own marks; the rest is derived from flashcards
  // (services/db/wordStates.ts).
  `
  CREATE TABLE word_states (
    word_id    INTEGER PRIMARY KEY,           -- JMdict word id
    state      TEXT    NOT NULL CHECK (state IN ('known', 'unknown')),
    updated_at TEXT    NOT NULL
  );
  `,
  // 13 -> 14: syncing two devices (services/db/syncMerge.ts): when each settings area last changed, and
  // what was deleted (so a sync doesn't bring it back).
  `
  ALTER TABLE settings ADD COLUMN updated_at TEXT;
  CREATE TABLE sync_tombstones (
    entity     TEXT NOT NULL,                 -- 'list', 'listKanji', 'myWord', ... (services/db/tombstones.ts)
    key        TEXT NOT NULL,                 -- literal, word id or name, never a row id
    deleted_at TEXT NOT NULL,
    PRIMARY KEY (entity, key)
  );
  `,
  // 14 -> 15: saved lines (docs/pc-reader.md 5.2): lines from videos kept with a word, saved in Onigi Reader.
  `
  CREATE TABLE mined_sentences (
    key          TEXT PRIMARY KEY,            -- utils/savedLines.ts savedLineKey: the same on every device
    text         TEXT NOT NULL,
    translation  TEXT NOT NULL DEFAULT '',
    card         TEXT,                        -- the sentence card made on the PC (JSON)
    word_id      INTEGER,                     -- the word it was saved for; NULL = the line itself
    source_kind  TEXT NOT NULL,               -- youtube | song | netflix | crunchyroll | file | web | text
    source_ref   TEXT NOT NULL,               -- video id, watch id, file name or URL
    source_title TEXT NOT NULL DEFAULT '',
    start_ms     INTEGER,
    end_ms       INTEGER,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  );
  CREATE INDEX idx_mined_sentences_word ON mined_sentences (word_id);
  `,
  // 15 -> 16: the memory a kanji was given by hand (box selector, "I know this kanji", a Compounds miss), as
  // JSON (services/srs/fsrs.ts CardMemory, lastReview = when). Replaying the review log starts from it, so a
  // sync doesn't forget the change (services/db/writing.ts replayWriting).
  `
  ALTER TABLE writing_progress ADD COLUMN manual_memory TEXT;
  `,
  // 16 -> 17: English -> Japanese cards with a memory of their own: a card kind 'wordprod' (srs_cards) and a review
  // mode 'produce' (review_log), both with a word id, so every query for 'word' / 'flashcard' leaves them out
  // unless it asks for them. Both tables are rebuilt for the wider CHECKs.
  `
  CREATE TABLE srs_cards_v17 (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    kind             TEXT    NOT NULL CHECK (kind IN ('kanji', 'word', 'wordprod')),
    ref_id           INTEGER NOT NULL,        -- kanji code point or JMdict word id
    repetition       INTEGER NOT NULL DEFAULT 0,
    interval         INTEGER NOT NULL DEFAULT 0,   -- days
    ease_factor      REAL    NOT NULL DEFAULT 2.5,
    due_date         TEXT    NOT NULL,        -- local calendar date YYYY-MM-DD
    lapses           INTEGER NOT NULL DEFAULT 0,
    created_at       TEXT    NOT NULL,        -- ISO 8601 UTC, first review
    last_reviewed_at TEXT,
    stability        REAL,
    difficulty       REAL,
    state            INTEGER,
    UNIQUE (kind, ref_id)
  );
  INSERT INTO srs_cards_v17 (id, kind, ref_id, repetition, interval, ease_factor, due_date, lapses, created_at, last_reviewed_at, stability, difficulty, state)
  SELECT id, kind, ref_id, repetition, interval, ease_factor, due_date, lapses, created_at, last_reviewed_at, stability, difficulty, state FROM srs_cards;
  DROP TABLE srs_cards;
  ALTER TABLE srs_cards_v17 RENAME TO srs_cards;
  CREATE INDEX idx_srs_cards_due ON srs_cards (due_date);

  CREATE TABLE review_log_v17 (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kanji_id    INTEGER,
    word_id     INTEGER,
    mode        TEXT    NOT NULL CHECK (mode IN ('writing', 'flashcard', 'produce')),
    grade       INTEGER NOT NULL,
    reviewed_at TEXT    NOT NULL,
    duration_ms INTEGER,
    hint_used   INTEGER NOT NULL DEFAULT 0,
    practice    INTEGER NOT NULL DEFAULT 0,
    CHECK ((kanji_id IS NULL) <> (word_id IS NULL))
  );
  INSERT INTO review_log_v17 (id, kanji_id, word_id, mode, grade, reviewed_at, duration_ms, hint_used, practice)
  SELECT id, kanji_id, word_id, mode, grade, reviewed_at, duration_ms, hint_used, practice FROM review_log;
  DROP TABLE review_log;
  ALTER TABLE review_log_v17 RENAME TO review_log;
  CREATE INDEX idx_review_log_time ON review_log (reviewed_at);
  CREATE INDEX idx_review_log_kanji ON review_log (kanji_id, reviewed_at);
  CREATE INDEX idx_review_log_word ON review_log (word_id, reviewed_at);
  `,
  // 17 -> 18: which style a flashcard review was asked in (read, listen, produce, context), for Stats' comparison of
  // them. Null for older reviews and for writing.
  `
  ALTER TABLE review_log ADD COLUMN style TEXT;
  `,
  // 18 -> 19: who wrote a saved line's English: NULL = the video's own track (or the learner), 'ai:<model>' = the
  // local AI on the PC (docs/breakdown.md 5 Q6). Shown with a ✦ and never presented as a human translation.
  `
  ALTER TABLE mined_sentences ADD COLUMN translation_by TEXT;
  `,
  // 19 -> 20: results of the daily games played in Onigi Reader (docs/daily-games.md 7). KanjiApp has no game screens;
  // it keeps and syncs the rows so a restore or a sync through the phone never loses them.
  `
  CREATE TABLE daily_results (
    game        TEXT    NOT NULL,                 -- nakama | wado | hive | chinto | crossword | narabekae
    day         TEXT    NOT NULL,                 -- local date YYYY-MM-DD
    level       INTEGER NOT NULL,                 -- 5 (N5) .. 1 (N1)
    solved      INTEGER NOT NULL,                 -- 1 = won
    score       INTEGER,
    result      TEXT    NOT NULL,                 -- JSON: the puzzle's answers and the learner's moves
    finished_at TEXT,                             -- set once the game is over (won or lost); the first try counts
    updated_at  TEXT    NOT NULL,
    PRIMARY KEY (game, day, level)
  );
  CREATE INDEX idx_daily_results_day ON daily_results (day);
  `,
  // 20 -> 21: the learner's own lesson notes (docs/lesson-and-speaking.md 2.3, utils/lessonNotes.ts): a course
  // lesson's words and example lines, merged in from a file. Lesson content, not the learner's words: nothing but the
  // lesson page and its word review reads them.
  `
  CREATE TABLE lesson_notes (
    preset     TEXT    NOT NULL,              -- CoursePreset.id ('mnn1')
    lesson     INTEGER NOT NULL,
    key        TEXT    NOT NULL,              -- lessonNoteKey(kind, text): the same on every device
    kind       TEXT    NOT NULL CHECK (kind IN ('word', 'line')),
    position   INTEGER NOT NULL,              -- order among the lesson's words, or its lines
    word_id    INTEGER,                       -- words: JMdict word id; lines: NULL
    text       TEXT    NOT NULL,              -- words: as written in the notes; lines: Japanese in bracket syntax
    example    TEXT,                          -- words: the word table's example line (bracket syntax), if any; lines: NULL
    updated_at TEXT    NOT NULL,
    PRIMARY KEY (preset, lesson, key),
    CHECK ((kind = 'word') = (word_id IS NOT NULL)),
    CHECK (kind = 'word' OR example IS NULL)
  );
  `,
  // 21 -> 22: Practice's answers in the formats that have no card (docs/practice.md 5): Readings, Listening, Fill the gap,
  // Compounds. They count for the streak and the journey and bring misses first; they never move FSRS, a box or Tricky
  // kanji (those read review_log only). Flashcard and English -> Japanese answers stay in review_log (practice = 1).
  `
  CREATE TABLE practice_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    format      TEXT    NOT NULL CHECK (format IN ('reading', 'listening', 'cloze', 'compounds')),
    word_id     INTEGER,                  -- the word asked
    kanji_id    INTEGER,                  -- cloze: the hidden kanji; compounds: the kanji written
    correct     INTEGER NOT NULL CHECK (correct IN (0, 1)),
    answered_at TEXT    NOT NULL,         -- ISO 8601 UTC; the day is date(answered_at, 'localtime'), as review_log
    CHECK (word_id IS NOT NULL OR kanji_id IS NOT NULL)
  );
  CREATE INDEX idx_practice_log_time ON practice_log (answered_at);
  CREATE INDEX idx_practice_log_word ON practice_log (word_id, answered_at);
  `,
  // 22 -> 23: when a list got its name (a rename; NULL = created_at), which the sync compares with a tombstone of that
  // name instead of created_at, so a list renamed back, or to a name deleted before, isn't dropped
  // (services/db/syncMerge.ts). And composite tombstone keys joined by the unit separator instead of NUL, which the
  // SQLite drivers cut strings at (services/db/tombstones.ts).
  `
  ALTER TABLE custom_lists ADD COLUMN named_at TEXT;
  UPDATE sync_tombstones SET key = replace(key, char(0), char(31)) WHERE instr(key, char(0)) > 0;
  `,
  // 23 -> 24: the lesson grammar drill's answers (docs/grammar-drill.md): format 'grammar' rows that name a grammar
  // pattern (utils/grammarPatterns.ts id) instead of a word or kanji. They count for the streak, the journey and Today
  // like the other rows. Rebuilt for the wider CHECKs, ids and rows kept as they are.
  `
  CREATE TABLE practice_log_v24 (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    format      TEXT    NOT NULL CHECK (format IN ('reading', 'listening', 'cloze', 'compounds', 'grammar')),
    word_id     INTEGER,                  -- the word asked
    kanji_id    INTEGER,                  -- cloze: the hidden kanji; compounds: the kanji written
    pattern_id  TEXT,                     -- grammar: the pattern drilled
    correct     INTEGER NOT NULL CHECK (correct IN (0, 1)),
    answered_at TEXT    NOT NULL,         -- ISO 8601 UTC; the day is date(answered_at, 'localtime'), as review_log
    CHECK (word_id IS NOT NULL OR kanji_id IS NOT NULL OR pattern_id IS NOT NULL),
    CHECK ((format = 'grammar') = (pattern_id IS NOT NULL))
  );
  INSERT INTO practice_log_v24 (id, format, word_id, kanji_id, correct, answered_at)
  SELECT id, format, word_id, kanji_id, correct, answered_at FROM practice_log;
  DROP TABLE practice_log;
  ALTER TABLE practice_log_v24 RENAME TO practice_log;
  CREATE INDEX idx_practice_log_time ON practice_log (answered_at);
  CREATE INDEX idx_practice_log_word ON practice_log (word_id, answered_at);
  CREATE INDEX idx_practice_log_pattern ON practice_log (pattern_id, answered_at);
  `,
  // 24 -> 25: the words answered in Reels and the gap game (docs/songs.md 13.7), format 'song', so a day with songs is a
  // study day. Rebuilt for the wider CHECK, ids and rows kept as they are.
  `
  CREATE TABLE practice_log_v25 (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    format      TEXT    NOT NULL CHECK (format IN ('reading', 'listening', 'cloze', 'compounds', 'grammar', 'song')),
    word_id     INTEGER,                  -- the word asked
    kanji_id    INTEGER,                  -- cloze: the hidden kanji; compounds: the kanji written
    pattern_id  TEXT,                     -- grammar: the pattern drilled
    correct     INTEGER NOT NULL CHECK (correct IN (0, 1)),
    answered_at TEXT    NOT NULL,         -- ISO 8601 UTC; the day is date(answered_at, 'localtime'), as review_log
    CHECK (word_id IS NOT NULL OR kanji_id IS NOT NULL OR pattern_id IS NOT NULL),
    CHECK ((format = 'grammar') = (pattern_id IS NOT NULL))
  );
  INSERT INTO practice_log_v25 (id, format, word_id, kanji_id, pattern_id, correct, answered_at)
  SELECT id, format, word_id, kanji_id, pattern_id, correct, answered_at FROM practice_log;
  DROP TABLE practice_log;
  ALTER TABLE practice_log_v25 RENAME TO practice_log;
  CREATE INDEX idx_practice_log_time ON practice_log (answered_at);
  CREATE INDEX idx_practice_log_word ON practice_log (word_id, answered_at);
  CREATE INDEX idx_practice_log_pattern ON practice_log (pattern_id, answered_at);
  `,
  // 25 -> 26: portable learner choices for song translations; history is deliberately local-only.
  `
  CREATE TABLE translation_decisions (
    key TEXT PRIMARY KEY, revision TEXT NOT NULL, parent_revision TEXT,
    kind TEXT NOT NULL CHECK (kind IN ('manual','accepted','reset')),
    text TEXT, basis TEXT NOT NULL, dismissed TEXT, original TEXT,
    conflict INTEGER NOT NULL DEFAULT 0, alternative TEXT
  );
  CREATE TABLE translation_decision_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL, revision TEXT NOT NULL,
    decision TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE INDEX idx_translation_decision_history_key ON translation_decision_history(key, id);
  `,
];

export const USER_SCHEMA_VERSION = USER_MIGRATIONS.length;
