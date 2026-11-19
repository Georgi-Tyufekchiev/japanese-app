/**
 * A learner with about two years of use, built deterministically for the database budget test and the bench
 * (docs/db-performance.md D0): 1,200 kanji in writing and as cards, 3,500 word cards (350 of them My words), 175
 * English -> Japanese cards and about 56,600 reviews, against the real assets/dict.db.
 *
 * Deterministic: a fixed pseudo-random generator and dates counted back from the fixed `NOW` in the local calendar,
 * so the same rows (and the same local days) come out in any time zone. The memory columns are plausible, not the
 * result of a replay; a replay recomputes them (docs/db-performance.md D3 compares them before and after a change).
 *
 * Every daily rule has rows to act on: reviews today and yesterday (some practice), cards and kanji started today,
 * a failed writing review after a card's last review, a card with fewer logged reviews than its repetition, a word
 * card made again after removal, a kanji with a manual memory and one sent back to New.
 *
 * Only for tests and scripts (CommonJS, no React Native).
 */

/** "Now" for every seeded run: 14:00 local on 19 November 2026. */
const NOW = new Date(2026, 10, 19, 14, 0, 0);

const SIZES = { kanji: 1200, mainWords: 3150, myWords: 350, myWordsUnstarted: 50, production: 175, knownMarks: 40 };
const WINDOW_DAYS = 730;

/** mulberry32: a small seeded generator. */
function makeRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The local date `daysAgo` days before NOW, at the given hour and minute, as an ISO instant. */
function isoAgo(daysAgo, hour, minute) {
  return new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - daysAgo, hour, minute, 0, 0).toISOString();
}

/** YYYY-MM-DD of the local date `days` from `daysAgo` days before NOW (negative `days` = earlier). */
function localDateAhead(daysAgo, days) {
  const d = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - daysAgo + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function boxOf(stability) {
  const { boxForStability } = require('../../srs/writingSchedule');
  return boxForStability(stability);
}

/**
 * The review days of one card: `count` reviews with growing gaps, the last one `lastAgo` days ago.
 * Returns { days: daysAgo[] (oldest first), nextGap } where nextGap is the interval it was left with.
 */
function schedule(random, count, { lastAgo = null, due = false } = {}) {
  const gaps = [];
  for (let i = 0; i < count - 1; i += 1) gaps.push(Math.max(1, Math.round(1.7 ** i * (0.8 + 0.4 * random()))));
  const nextGap = Math.max(1, Math.round(1.7 ** (count - 1) * (0.8 + 0.4 * random())));
  const span = gaps.reduce((a, b) => a + b, 0);
  let last = lastAgo;
  if (last === null) {
    // Mostly not due yet; a few overdue (the backlog every real deck has).
    const u = due || random() < 0.025 ? 1 + 0.5 * random() : random() * 0.9;
    last = Math.floor(nextGap * u);
  }
  last = Math.max(0, Math.min(last, WINDOW_DAYS - span));
  const days = [];
  let ago = last + span;
  days.push(ago);
  for (const gap of gaps) {
    ago -= gap;
    days.push(ago);
  }
  return { days, nextGap };
}

const GRADES = [4, 4, 4, 4, 4, 4, 4, 3, 3, 1, 1, 1, 5, 5];
const STYLES = ['read', 'read', 'read', 'listen', 'context', null];

/** A hour/minute for each review, so a day's reviews have times (never 00:00-06:59: no day boundary tricks). */
function clock(random) {
  return [7 + Math.floor(random() * 15), Math.floor(random() * 60)];
}

/**
 * Seeds `db` (the Database of __testSupport__/nodeDatabase.js) and returns what it made.
 * @param {{ runAsync: Function, getAllAsync: Function, execAsync: Function }} db
 */
async function seedLearner(db) {
  const random = makeRandom(20261119);
  const pick = (list) => list[Math.floor(random() * list.length)];

  // ---- who is learning what -------------------------------------------------------------------------------
  const kanjiIds = (
    await db.getAllAsync('SELECT id FROM kanji ORDER BY frequency IS NULL, frequency, id LIMIT ?', SIZES.kanji)
  ).map((r) => r.id);
  const started = JSON.stringify(kanjiIds);
  const candidates = (
    await db.getAllAsync(
      `SELECT w.id FROM words w
        WHERE w.common = 1
          AND EXISTS (SELECT 1 FROM word_kanji k WHERE k.word_id = w.id)
          AND NOT EXISTS (SELECT 1 FROM word_kanji k WHERE k.word_id = w.id
                           AND k.kanji_id NOT IN (SELECT value FROM json_each(?)))
        ORDER BY w.usage DESC, w.id`,
      started,
    )
  ).map((r) => r.id);
  const mainWords = candidates.slice(0, SIZES.mainWords);
  const mainSet = new Set(mainWords);
  const myPool = (
    await db.getAllAsync('SELECT id FROM words WHERE common = 1 AND usage > 0 ORDER BY id')
  )
    .map((r) => r.id)
    .filter((id) => !mainSet.has(id) && id % 7 === 0);
  const myWords = myPool.slice(0, SIZES.myWords);
  const myUnstarted = myPool.slice(SIZES.myWords, SIZES.myWords + SIZES.myWordsUnstarted);
  if (kanjiIds.length < SIZES.kanji || mainWords.length < SIZES.mainWords || myWords.length < SIZES.myWords) {
    throw new Error('The dictionary is too small for the seed (rebuild it with npm run db:build).');
  }

  const log = []; // [kanji_id, word_id, mode, grade, reviewed_at, duration_ms, hint_used, practice, style]
  const cards = []; // srs_cards rows
  const progress = []; // writing_progress rows
  const tombstones = [];

  const stamp = (daysAgo) => {
    const [h, m] = clock(random);
    return isoAgo(daysAgo, h, m);
  };
  const reviewGrades = (count, lastGrade) => {
    const grades = [];
    for (let i = 0; i < count; i += 1) grades.push(i === 0 ? 4 : pick(GRADES));
    if (lastGrade !== undefined) grades[count - 1] = lastGrade;
    return grades;
  };
  const memoryOf = (grades, nextGap) => {
    const lapses = grades.filter((g) => g === 1).length;
    return { stability: nextGap * 0.9 + 0.5, difficulty: 3 + 6 * random(), lapses };
  };

  // ---- flashcards: kanji cards, word cards, My words, English -> Japanese ---------------------------------
  const addCard = ({ kind, refId, count, lastAgo, due, mode = 'flashcard', todayMarks, logOnly, createdAtIndex, repetition }) => {
    const { days, nextGap } = schedule(random, count, { lastAgo, due });
    const stamps = days.map(stamp);
    // Reviews on the same local day are sorted by their clock time.
    const grades = reviewGrades(count);
    const practiceLast = todayMarks?.practice === true;
    stamps.forEach((at, i) => {
      log.push([
        kind === 'kanji' ? refId : null,
        kind === 'kanji' ? null : refId,
        mode,
        grades[i],
        at,
        1500 + Math.floor(random() * 6000),
        0,
        practiceLast && i === count - 1 ? 1 : 0,
        mode === 'produce' ? null : pick(STYLES),
      ]);
    });
    if (logOnly) return { stamps, grades, nextGap };
    const memory = memoryOf(grades, nextGap);
    const lastDay = days[days.length - 1];
    const createdAt = createdAtIndex === undefined ? stamps[0] : stamps[createdAtIndex];
    cards.push({
      kind,
      ref_id: refId,
      repetition: repetition ?? count,
      interval: nextGap,
      due_date: localDateAhead(lastDay, nextGap),
      lapses: memory.lapses,
      created_at: createdAt,
      last_reviewed_at: stamps[stamps.length - 1],
      stability: memory.stability,
      difficulty: memory.difficulty,
      state: 2,
    });
    return { stamps, grades, nextGap };
  };

  const reviewCount = (i, high) => (random() < 0.15 ? high - 3 : high - (i % 3 === 0 ? 1 : 0));

  // Kanji cards (11 reviews each; the 5 newest were started today).
  kanjiIds.forEach((id, i) => {
    const newToday = i >= SIZES.kanji - 5;
    let lastAgo = null;
    let practice = false;
    if (newToday) lastAgo = 0;
    else if (i % 60 === 7) lastAgo = 0;
    else if (i % 50 === 9) lastAgo = 1;
    if (i % 60 === 7 && i % 120 === 7) practice = true;
    addCard({
      kind: 'kanji',
      refId: id,
      count: newToday ? 1 : reviewCount(i, 11),
      lastAgo: i % 97 === 4 ? Math.max(lastAgo ?? 0, 3) : lastAgo,
      todayMarks: { practice },
    });
  });

  // Word cards of the main deck (10 reviews each; the 6 newest were started today; a few special ones).
  mainWords.forEach((id, i) => {
    const newToday = i >= SIZES.mainWords - 6;
    let lastAgo = null;
    if (newToday || i % 50 === 0) lastAgo = 0;
    else if (i % 40 === 1) lastAgo = 1;
    const count = newToday ? 1 : reviewCount(i, 10);
    const options = { kind: 'word', refId: id, count, lastAgo, todayMarks: { practice: i % 150 === 0 } };
    if (!newToday && i % 700 === 11) options.repetition = count + 4; // fewer logged reviews than the card has had
    if (!newToday && i % 600 === 13) {
      options.createdAtIndex = 3; // made again after removal: its first reviews don't count
      options.repetition = count - 3;
    }
    addCard(options);
  });

  // My words (10 reviews each; the 3 newest started today).
  myWords.forEach((id, i) => {
    const newToday = i >= SIZES.myWords - 3;
    addCard({
      kind: 'word',
      refId: id,
      count: newToday ? 1 : reviewCount(i, 10),
      lastAgo: newToday || i % 45 === 0 ? 0 : i % 35 === 1 ? 1 : null,
    });
  });

  // English -> Japanese: 175 cards of the oldest, best-known main-deck words, 6 produce reviews each. Never on the day
  // of the word's reading review (so not the words reviewed today or yesterday, nor the special ones above).
  mainWords
    .slice(0, 400)
    .filter((_, i) => i % 50 !== 0 && i % 40 !== 1 && i % 700 !== 11 && i % 600 !== 13 && i % 150 !== 0)
    .slice(0, SIZES.production)
    .forEach((id, i) => {
      addCard({ kind: 'wordprod', refId: id, count: 6, lastAgo: i % 40 === 2 ? 1 : 2 + (i % 12), mode: 'produce' });
    });

  // ---- writing --------------------------------------------------------------------------------------------
  kanjiIds.forEach((id, i) => {
    const newToday = i >= SIZES.kanji - 5;
    const failedAfterCard = i % 97 === 4;
    const backToNew = !newToday && i % 173 === 6;
    const manual = !newToday && i % 131 === 2;
    let lastAgo = null;
    if (newToday || i % 80 === 3) lastAgo = 0;
    else if (i % 70 === 5) lastAgo = 1;
    else if (failedAfterCard) lastAgo = 1;
    const count = newToday ? 1 : reviewCount(i, 10);
    const total = backToNew ? count + 3 : count;
    const { days, nextGap } = schedule(random, total, { lastAgo });
    const stamps = days.map(stamp);
    const grades = [];
    for (let k = 0; k < total; k += 1) grades.push(k === 0 ? 1 : pick([1, 1, 1, 1, 1, 1, 2, 0, 0]));
    if (failedAfterCard) grades[total - 1] = 0;
    const practiceLast = i % 80 === 3 && i % 160 === 3;
    stamps.forEach((at, k) => {
      log.push([id, null, 'writing', grades[k], at, 8000 + Math.floor(random() * 25000), k % 9 === 4 ? 1 : 0, practiceLast && k === total - 1 ? 1 : 0, null]);
    });
    const live = backToNew ? grades.slice(3) : grades;
    if (backToNew) {
      // Back to New between the third and fourth review; what is left of the log starts the memory again.
      const between = new Date((Date.parse(stamps[2]) + Date.parse(stamps[3])) / 2).toISOString();
      tombstones.push(['writing', String.fromCodePoint(id), between]);
    }
    const memory = memoryOf(live, nextGap);
    const lastDay = days[days.length - 1];
    const lastFail = live[live.length - 1] === 0;
    progress.push({
      kanji_id: id,
      box: boxOf(memory.stability),
      updated_at: stamps[stamps.length - 1],
      stability: memory.stability,
      difficulty: memory.difficulty,
      state: 2,
      reps: live.length,
      lapses: live.filter((g) => g === 0).length,
      last_review: stamps[stamps.length - 1],
      due_date: localDateAhead(lastDay, lastFail ? 1 : nextGap),
      manual_memory: manual
        ? JSON.stringify({
            stability: 6,
            difficulty: 5.5,
            state: 2,
            reps: 3,
            lapses: 0,
            lastReview: new Date(Date.parse(stamps[0]) - 86400000).toISOString(),
          })
        : null,
    });
  });

  // ---- other learner data ---------------------------------------------------------------------------------
  const knownIds = [...mainWords.slice(3000, 3000 + SIZES.knownMarks), ...myUnstarted.slice(0, 10)];

  // ---- write it in bulk (json_each) ---------------------------------------------------------------------
  const chunks = (rows, size) => {
    const out = [];
    for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
    return out;
  };
  await db.execAsync('BEGIN');
  log.sort((a, b) => (a[4] < b[4] ? -1 : a[4] > b[4] ? 1 : 0));
  for (const rows of chunks(log, 5000)) {
    await db.runAsync(
      `INSERT INTO review_log (kanji_id, word_id, mode, grade, reviewed_at, duration_ms, hint_used, practice, style)
       SELECT value->>'$[0]', value->>'$[1]', value->>'$[2]', value->>'$[3]', value->>'$[4]', value->>'$[5]',
              value->>'$[6]', value->>'$[7]', value->>'$[8]' FROM json_each(?) ORDER BY key`,
      JSON.stringify(rows),
    );
  }
  for (const rows of chunks(cards, 2000)) {
    await db.runAsync(
      `INSERT INTO srs_cards (kind, ref_id, repetition, interval, due_date, lapses, created_at, last_reviewed_at, stability, difficulty, state)
       SELECT value->>'kind', value->>'ref_id', value->>'repetition', value->>'interval', value->>'due_date',
              value->>'lapses', value->>'created_at', value->>'last_reviewed_at', value->>'stability',
              value->>'difficulty', value->>'state' FROM json_each(?) ORDER BY key`,
      JSON.stringify(rows),
    );
  }
  for (const rows of chunks(progress, 2000)) {
    await db.runAsync(
      `INSERT INTO writing_progress (kanji_id, box, updated_at, stability, difficulty, state, reps, lapses, last_review, due_date, manual_memory)
       SELECT value->>'kanji_id', value->>'box', value->>'updated_at', value->>'stability', value->>'difficulty',
              value->>'state', value->>'reps', value->>'lapses', value->>'last_review', value->>'due_date',
              value->>'manual_memory' FROM json_each(?) ORDER BY key`,
      JSON.stringify(rows),
    );
  }
  const addedAt = isoAgo(400, 9, 0);
  await db.runAsync(
    `INSERT INTO my_words (word_id, added_at)
     SELECT value, strftime('%Y-%m-%dT%H:%M:%fZ', ?, '+' || key || ' seconds') FROM json_each(?) ORDER BY key`,
    addedAt,
    JSON.stringify([...myWords, ...myUnstarted]),
  );
  await db.runAsync(
    `INSERT INTO word_states (word_id, state, updated_at)
     SELECT value, CASE WHEN key < ? THEN 'known' ELSE 'unknown' END, ? FROM json_each(?)`,
    SIZES.knownMarks,
    isoAgo(30, 9, 0),
    JSON.stringify(knownIds),
  );
  for (const [entity, key, at] of tombstones) {
    await db.runAsync('INSERT INTO sync_tombstones (entity, key, deleted_at) VALUES (?, ?, ?)', entity, key, at);
  }
  await db.execAsync('COMMIT');

  return {
    now: NOW,
    kanjiIds,
    mainWords,
    myWords,
    myUnstarted,
    counts: {
      reviews: log.length,
      cards: cards.length,
      writing: progress.length,
      tombstones: tombstones.length,
      productionCards: cards.filter((c) => c.kind === 'wordprod').length,
    },
  };
}

/**
 * Wraps a Database so every statement is counted (a transaction's BEGIN and COMMIT included, as each is a round trip
 * on the phone and over the reader's port). `count()` is the number since the last `reset()`.
 */
function countStatements(db) {
  let n = 0;
  const wrap = (name) => (...args) => {
    n += 1;
    return db[name](...args);
  };
  const counted = { ...db };
  for (const name of ['getAllAsync', 'getFirstAsync', 'runAsync', 'execAsync']) counted[name] = wrap(name);
  return {
    db: counted,
    count: () => n,
    reset: () => {
      n = 0;
    },
  };
}

module.exports = { NOW, SIZES, seedLearner, countStatements, isoAgo, localDateAhead };
