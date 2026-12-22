# Database performance: the plan

Planned on 19 November 2026 from a measurement of the hot paths. Steps D0–D6 below; status is in
`docs/work-plan.md` section 3. When the plan is finished, its lasting rules (end of this doc) move into docs/rules.md
constraint 2 and this doc is deleted.

## 1. What was measured

A user.db seeded with about two years of use (1,200 kanji in writing and as cards, 3,500 word cards, 350 My words,
175 English → Japanese cards, 56,600 reviews) against the real `assets/dict.db`, timing the real service functions on
node:sqlite on the PC.
- On the phone every statement is also a JSI round trip to expo-sqlite's thread.
- In Onigi Reader every statement is a message over the runtime port to the offscreen worker.

So **the statement count matters as much as the time**, and the phone will be slower than these figures.

| Path | Time (PC) | Statements | Runs when |
|---|---|---|---|
| `getTodayPlan` | 250 ms | 39 (48 with English → Japanese cards on) | every focus of Today, the widget snapshot |
| `getJourney` | 320 ms | 51 | every focus of Today, the journey pages |
| `getFlashcardQueue` (main) | 75 ms | 12 | Review tab, a session start |
| `replayFlashcardsAfterSync` | 1.9 s | 10,782 | every sync, restore, merge, parameter load, `MEMORY_RULE` bump |
| `replayWritingAfterSync` | 0.65 s | 3,605 | every sync, restore, merge, parameter load |
| `importUserDataFromJson` (11 MB backup) | 3.6 s | 73,817 | every restore, merge and sync |
| `createUserDataSnapshot` | 0.19 s | 17 | fine |
| `getWordKnowledge` (2,000 words), `countKnownWords` | 4 ms, 1 ms | 1 each | fine |

Causes:
- **`date(reviewed_at, 'localtime') = ?`** (30 places in `services/`) can't use an index, so each one reads the whole
  of `review_log`: 10.4 ms per query against 0.18 ms for the same query as a range on `idx_review_log_time`.
- **Today and Journey recompute the same work.** `dueRowsOf` runs 8 times in `getTodayPlan` and 11 times in
  `getJourney`, because `productionPlan`, `productionRoom` and `reviewRoom` each rebuild the due lists, and
  `productionPlan('mine')` recomputes `productionPlan('main')`. Settings are read and JSON-parsed 13–14 times per call.
  The study-days scan runs three times: the streak in `today.ts`, plus two in `journey.ts`, one of which computes
  `date()` twice per row.
- **Replays are N+1**: one `loggedReviews` query, one writing-failure query and one `UPDATE` per card
  (`services/db/flashcards.ts`, `replayWriting` in `services/db/writing.ts`).
- **Import inserts one row per statement** (`services/db/backup.ts`, the loops over `snapshot.*`).

Already fine (no step): the dictionary's indexes and `sqlite_stat1`, no free pages, `knowledgeSql`, and the user.db
indexes for per-card lookups. **No new index is needed.**

## 2. Rules every step keeps

- **Same answers.** Each step changes how a result is computed, never the result. Before changing anything, capture the
  current output on seeded data (queues, plans, every column of `srs_cards` and `writing_progress` after a replay, the
  export after a restore). After the change it must be identical.
- **Shared code.** `services/db` also runs in Onigi Reader and on node:sqlite. Keep to the `Database` interface
  (`dbTypes.ts`); no expo-sqlite-only API (`prepareAsync`, `withExclusiveTransactionAsync`).
- **No module-level caches of learner data or settings.** Onigi Reader has many extension pages over one database, and
  a sync or restore can change data under any of them; a cache in one page goes stale silently. Pass values down within
  one call instead.
- **No schema bump** for this plan: a `USER_MIGRATIONS` entry stops KanjiApp and Onigi Reader linking until both are
  updated (see `memoryRule.ts`).
- **Checks**: those of `work-plan.md` section 1, including the reader's (`reader:test`, `reader:typecheck`,
  `reader:lint` from PowerShell, then `npm run build` in `reader/`), since the shared services change. These suites
  must pass unchanged: `sync.integration.test.js`, `backupRoundTrip.integration.test.js`,
  `queries.integration.test.js`, `journey.integration.test.js`.

## 3. Steps

Order: D0 first. Then D1 → D2 → D3 in sequence (they share `flashcards.ts`, `today.ts`, `journey.ts`, `writing.ts`).
D4 (`backup.ts`) and D5 can run in parallel with them. D6 is optional, after the rest.

### D0. The budget test and the bench (Sonnet · medium)

The measurement above, kept in the repo so every step can show its before and after.
- `services/db/__testSupport__/seedLearner.js`: seeds the data of section 1 deterministically, using a fixed
  pseudo-random generator and dates relative to a fixed `now`. Include reviews on "today" and yesterday, cards created
  today, and writing reviewed today, so every daily rule has rows to act on.
- `services/db/__tests__/dbBudget.integration.test.js`:
  - wraps the node database to count statements, then asserts a **statement budget** per path: the numbers of the
    table in section 1 to start;
  - each later step lowers its own path's budget to what it reached;
  - counts statements only, never times, so it is not flaky.
- `scripts/db-bench.js` with `npm run db:bench`: the same seed, printing time and statements per path. It is not part
  of `npm test`.
- Done when: the budget test passes at today's numbers and `db:bench` prints the table.

**As built (19 November 2026).**
- Files: `services/db/__testSupport__/seedLearner.js` (the seed and `countStatements`), `budgetPaths.js` (the paths, shared
  by the test and the bench), `services/db/__tests__/dbBudget.integration.test.js`, `services/db/__eval__/db.bench.js`
  and `scripts/db-bench.js` (`npm run db:bench`, `DB_BENCH_REPEAT=5` for more runs; Jest does the work because the
  services are TypeScript).
- The seed: 56,893 reviews, 4,875 cards (1,200 kanji, 3,150 main-deck and 350 My words word cards, 175 English → Japanese),
  1,200 kanji in writing, with the special cases of D3 step 4 (a manual memory, a Back to New tombstone, a failed
  writing review after the card's last review, a card with fewer logged reviews than its repetition, a word card made
  again after removal) and the daily rows (reviews today and yesterday, some practice, cards and kanji started today).
  `NOW` is 19 November 2026 14:00 local, and every date is counted from it in the local calendar, so the seed is the
  same in any time zone. Its memory columns are plausible, not replayed.
- The budget test counts statements (BEGIN and COMMIT included) per path and checks the paths' answers against
  `fixtures/dbBudgetCapture.json` (plans, journey, both queues, replay counts, knowledge, the import's result).
  The capture is the "same answers" proof of D1, D2 and D4: it must not change. `UPDATE_DB_CAPTURE=1 npx jest dbBudget`
  rewrites it, only if an answer is meant to change. It does not hold the `srs_cards` / `writing_progress` columns after a
  replay (D3 captures those itself, before it changes anything).
- Measured on this PC (median of 3) and the budgets set to them:

| Path | Time (ms) | Statements (budget) |
|---|---|---|
| `getTodayPlan` | 121 | 39 |
| `getTodayPlan`, English → Japanese off | 62 | 22 |
| `getTodayPlan`, review limit 100 | 153 | 48 |
| `getJourney` | 138 | 42 |
| `getFlashcardQueue` main / mine | 24 / 52 | 13 / 19 |
| `replayFlashcardsAfterSync` | 1,204 | 10,952 |
| `replayWritingAfterSync` | 321 | 3,605 |
| `createUserDataSnapshot` | 154 | 17 |
| `importUserDataFromJson` (the seed's backup) | 2,383 | 74,387 |
| `getWordKnowledge` (2,000 words), `countKnownWords` | 3.5, 1.5 | 1, 1 |

  Statement counts match section 1 (39, 48 with a review limit, 13); times are lower because the seed's tables are a
  little smaller than the measured user.db. `getJourney` took 51 statements there and 42 here.

### D1. Local days as time ranges (Sonnet · medium)

1. **Check the timestamps first.**
   - Every writer of `review_log.reviewed_at` uses `toISOString()`: `flashcards.ts` (around line 818) and
     `writing.ts` (around line 291).
   - The import (`backup.ts`, `requireString(entry, 'reviewedAt')` in `backupFormat.ts`) takes any string.
   - The range form is only equivalent for values shaped `YYYY-MM-DDTHH:MM:SS.sssZ`.
   - Add the GLOB check `reviewed_at NOT GLOB '????-??-??T??:??:??.???Z'` to the seeded tests. If anything other than
     a `toISOString()` value can reach the table (old backups, older app versions, the PC), normalize it with
     `new Date(x).toISOString()` in `parseBackupSnapshot`. That way both sides of every merge and sync see the same
     string, and the sync merge never sees one review as two.
   - Also add a one-off `UPDATE review_log SET reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', reviewed_at)` for
     non-matching rows at startup, flagged in `device_state` like `applyMemoryRuleOnce`.
2. **Add the helper** `localDayBounds(day: string): { start: string; end: string }` to `services/srs/dates.ts`.
   - It returns the ISO instants of local midnight on `day` and on the next day, built with `new Date(y, m - 1, d)` and
     `new Date(y, m - 1, d + 1)`, which handles daylight saving.
   - Unit-test it on a 23-hour and a 25-hour day, with a fixed `TZ` (see how the Jest config sets `TZ`, or skip that
     case).
3. **Rewrite every `date(<column>, 'localtime') = / != / < / >= ?`** on `review_log.reviewed_at`,
   `srs_cards.created_at` and `srs_cards.last_reviewed_at` as a range.
   - Find them with `grep -rn localtime services`.
   - Include `notWrittenToday` and `notReviewedToday` (the second becomes `NOT (x >= ? AND x < ?)`, keeping its
     `IS NULL` case) and `countNewToday`, `countReviewedToday`, `countProductionReviewedToday`.
   - Also `getTodayPlan`'s done counts, the writing counts in `writing.ts` (around lines 95–113) and `journey.ts`
     (`< today` becomes `< start`).
   - Leave as they are:
     - `WRITING_DUE_DATE_SQL` and the `due_date` compares: dates against dates on the small `writing_progress` table;
     - the optimizer's `LAG` in `fsrsParameters.ts`, which needs every row anyway;
     - the old migrations.
   - The `DISTINCT date(...)` study-days query stays, because it needs every day (D2 runs it once).
4. Prove that the new queries give the same answers as the old. In a test, run the old and the new SQL side by side over
   the D0 seed for several `now` values (a normal day, just after midnight, just before midnight) and compare the rows.
- Done when: `grep localtime services` lists only the kept ones, the side-by-side test passes, and the D0 budgets still
  pass (statement counts don't change in this step; `db:bench` times should fall).

**As built (19 November 2026).**
- `localDayBounds(day)` and `inLocalDay(column, day)` in `services/srs/dates.ts` (tests: `services/srs/__tests__/dates.test.ts`).
  `inLocalDay` returns `(col >= 'start' AND col < 'end')` with the bounds written into the SQL text, which they can be
  because they are digits and punctuation from `localDayBounds`; so no query's parameter list grew and no statement
  count changed. The ranges replace `date(x, 'localtime') = / != / < / >=` in `flashcards.ts` (`notWrittenToday` and
  `notReviewedToday` now take the day, `countNewToday`, `countReviewedToday`, `countProductionReviewedToday`, the
  production queries, practice, slipping, mixed review, `getFlashcardDueCount`), `writing.ts` (`countNewToday`,
  `countReviewedToday`; their `now` is an ISO string, so the day is `localDateString(new Date(now))`), `today.ts` (the
  done counts) and `journey.ts` (`< start`, `>= start`).
- Timestamps: the writers all use `toISOString()`; the import was the one way in. `normalizeTimestamp`
  (`backupFormat.ts`) puts a review's `reviewedAt` and a card's `createdAt` / `lastReviewedAt` in that shape in
  `parseBackupSnapshot` (a zone-less value is UTC, as SQLite read it), so restore, merge and sync see one string. For rows
  already stored, `normalizeTimestampsOnce` (`services/db/timestamps.ts`, run from `startup.ts`, flag `timestampsIso` in
  `device_state`) converts the non-matching ones once. The seed has none (checked with the GLOB in
  `localDays.integration.test.js`).
- The side-by-side test is `services/db/__tests__/localDays.integration.test.js`: the old and the new SQL over the D0
  seed for the days around three `now` values (14:00, 00:00:30, 23:59:30) and every third day back two years; it also
  Zone runs (`TZ=Pacific/Auckland`, `TZ=America/Los_Angeles`) are skipped on Windows, where the override doesn't reach SQLite (D5); the default zone is the check. The budgets and the capture are unchanged.
- `localtime` that stays in `services/`:
  - the `DISTINCT date(reviewed_at, 'localtime')` study-days queries: `today.ts` (the streak) and `journey.ts` (both, the
    count and the recent days), which D2 runs once;
  - `WRITING_DUE_DATE_SQL` (`writingSchedule.ts`) and its uses in `writing.ts` and `queries.ts` (`due_date` against dates
    on `writing_progress`);
  - the optimizer's `LAG` in `fsrsParameters.ts`;
  - the old migrations: `userSchema.ts`, `legacyImport.ts`.
- `db:bench` (median of 3, ms, statements the same): `getTodayPlan` 130 → 86, with a review limit 166 → 95,
  `getJourney` 148 → 84, `getFlashcardQueue` main 25 → 10.5, mine 56 → 28.

### D2. Today and Journey compute each thing once (Sonnet · high)

1. **Settings once per call**: `getTodayPlan` reads the flashcard and writing settings once and passes them to
   everything below it.
   - Give internal helpers that read settings themselves (`flashcardScheduling`, `productionPlan`, `reviewRoom`…) an
     optional settings argument.
   - No module-level cache (section 2).
2. **Due rows once per call**: a small internal "flashcard day" built once per `getTodayPlan`. It holds:
   - `dueRowsOf('main')` and `dueRowsOf('mine')`;
   - `countReviewedToday`, `countProductionReviewedToday`, and `countNewToday` per deck.
   - `getFlashcardQueue(settings, now, deck, day?)` takes it as an optional last argument and builds it itself when
     it's missing, so other callers are unchanged.
   - `productionPlan('mine')` takes the main deck's plan instead of recomputing it.
3. **Study days once**: one `SELECT DISTINCT date(reviewed_at, 'localtime') AS day FROM review_log ORDER BY day DESC`
   (no `LIMIT`), from which come:
   - the streak (`computeStreak`);
   - `studyDaysBefore` (days before today);
   - `studiedYesterday` and `studiedToday`.
   - `getJourney` gets these from the plan's call, not from two more scans. Keep the public shapes of `TodayPlan` and
     `JourneyData`. If the days must travel, use an internal function both call.
4. **Only if the budget still shows it**: when a caller only counts due cards, select only the columns the count and the
   limits need, not `senses`, `furigana` and the saved-line subquery.
- Done when the budgets are met: `getTodayPlan` at most about 15 statements, and `getJourney` at most `getTodayPlan` + 2.
  Every Today and Review number on the seed is unchanged, compared with the D0 capture.

**As built (19 November 2026).**
- `flashcardDay(settings, now, parameters?)` in `flashcards.ts`: the per-call "flashcard day" (`FlashcardDay`). Lazy,
  each thing computed once however many helpers ask: `scheduling()` (FSRS parameters read once), `dueRows(deck)`,
  `newToday(deck)` (both decks in one statement), `reviewedToday('flashcard' | 'all')` (one grouped statement for both),
  `producedToday()`, `productionPlan(deck)` (the mine deck takes the main deck's from the day). `getFlashcardQueue(settings,
  now, deck, day?)` builds its own when none is passed, so other callers are unchanged; `getProductionPracticeQueue`
  makes one too. `productionRoom`, `reviewRoom` and `productionPlan` now take the day instead of settings and `today`.
- Settings once: `getTodayPlanWithStudyDays` (`today.ts`) reads the writing, flashcard and FSRS settings once and passes
  them down (`getWritingQueue(..., known)` takes `{ settings, parameters }`; `getNewKanji` takes the source's clause).
  No module-level cache.
- Study days once: `getStudyDays()` (`today.ts`, no `LIMIT`) feeds the streak and, through `getTodayPlanWithStudyDays`,
  `getJourneyFacts(now, plan, studyDays?)` (`studyDaysBefore` = days before today, `studiedYesterday`, `studiedToday`).
  `getTodayPlan` and `getJourneyFacts` keep their shapes; a caller of `getJourneyFacts` without the days (the widget,
  Onigi Reader's Today) reads them with one scan instead of two. The streak is no longer capped at 1,000 days.
- Statements: `getTodayPlan` 39 → 16, English → Japanese off 22 → 11, review limit 100 48 → 16, `getJourney` 42 → 17
  (the plan + the `ui` settings), `getFlashcardQueue` main 13 → 9, mine 19 → 11; the budgets are lowered to them. The
  capture is unchanged. Not merged (it would only save a statement or two): the three settings reads, the two decks'
  due-row queries, the production queries per deck.
- `db:bench` (median of 3, ms, statements): `getTodayPlan` 86 → 68, review limit 95 → 68, `getJourney` 84 → 66,
  `getFlashcardQueue` main 10.5 → 9.7, mine 28 → 27.5.

### D3. Replays in bulk (Sonnet · high; the memories are the learner's history, so check closely)

1. **Flashcards** (`replayFlashcardsAfterSync`, `rebuildFlashcardMemory`):
   - One query: `SELECT kanji_id, word_id, mode, grade, reviewed_at FROM review_log WHERE mode IN ('flashcard', 'produce')
     ORDER BY reviewed_at, id`.
   - Group the rows in JavaScript by card exactly as `loggedReviews` does:
     - a kanji card: every `flashcard` review of the kanji;
     - a word card: its `flashcard` reviews with `reviewed_at >= created_at`;
     - a `wordprod` card: its `produce` reviews with `reviewed_at >= created_at`;
     - always in the order `reviewed_at, id`.
   - Keep `loggedReviews` as the one definition, by making the grouping its bulk twin and testing them against each
     other.
   - The writing failures: one query for `kanji_id, reviewed_at` of `mode = 'writing' AND grade = 0`, with the "latest
     failure after the card's last review" worked out in JavaScript.
2. **Writing** (`replayWriting`, `replayWritingAfterSync`, `rebuildWritingMemory`): the same pattern for the writing
   reviews and for `writingResetAtSql`. Read `replayWriting` (around line 495 of `writing.ts`) first: it keeps
   `manual_memory`, the Back to New tombstone and the "box changed by hand" rule, and the bulk form must keep all three.
3. **Writes**:
   - One `UPDATE … FROM (SELECT … FROM json_each(?))` per chunk of about 500 cards, instead of one `UPDATE` per card.
   - `UPDATE … FROM` needs SQLite 3.33 and `->>` needs 3.38. Check `SELECT sqlite_version()` on expo-sqlite (SDK 58),
     node:sqlite and Onigi Reader's sqlite-wasm. If any is older, use `json_extract` and a correlated form.
   - `saveProgress` in `writing.ts` may write more than memory columns, so match it exactly.
4. Prove that the replays still give the same memories: after a replay on the D0 seed, every column of `srs_cards` and
   `writing_progress` is identical before and after the change. Include a card with fewer logged reviews than
   `repetition`, a word card re-made after removal, a kanji with a manual memory, one with a Back to New tombstone, and
   a writing failure after the card's last review.
- Done when: each replay runs in fewer than 10 statements on the seed, and the equality test and
  `sync.integration.test.js` pass.

**As built (19 November 2026).**
- The proof is `services/db/__tests__/replayBulk.integration.test.js`. `__testSupport__/perCardReplays.js` is the old
  per-card code ported verbatim (it was checked by running the test against the unchanged services first: old code
  against the port, equal). The test restores the seed's `srs_cards` and `writing_progress` before each run, runs the
  port, restores, runs the bulk replay, and compares every column and its SQLite type, the return values, and that the
  replay changed rows at all. Scenarios: `replayFlashcardsAfterSync`, `replayWritingAfterSync`, both rebuilds with
  `recompute`, both rebuilds of rows without a memory (with cards and kanji that have no log, boxes 1 and 5, a
  hand-changed box, a kanji with no due date), a few such rows (each reads its own log), and a sync replay after a
  restore. On top of the seed's cases (manual memory, Back to New, failure after the card's last review, fewer logged
  reviews than the repetition, a card made again) it adds a manual memory made after and before a Back to New, a hand
  changed box after the last review and a kanji with more reps than log. The grouping is tested against its twin:
  `loggedReviewsByCard` against `loggedReviews` for every card, `loggedWritingReviews` against the per-kanji query.
  Zone runs are not a check on Windows: an override doesn't reach SQLite, so `localDays` and `dbBudget` skip under it (D5).
- One read of the flashcard and produce log, grouped by card in JavaScript (`loggedReviewsByCard`, the twin of
  `loggedReviews`, which stays the definition and is exported for the test); the writing failures in one grouped
  `MAX(reviewed_at)` query (the same as "latest failure after the card's last review"); the writing log in one query
  (`loggedWritingReviews`), each kanji's reviews after its replay start filtered in JavaScript; the Back to New moment
  comes with the progress rows (`writingResetAtSql` as a column), so the SQL of the rule is unchanged. Fewer than 25
  cards or kanji read their own log, so a launch that rebuilds one card does not read the whole log.
- Writes go through `updateRowsInBulk` (`services/db/bulkUpdate.ts`): `WITH v(...) AS (VALUES (?, ...), ...) UPDATE ...
  FROM v WHERE key = v.k`, with bound values rather than `json_each`, so a REAL arrives exactly as a per-row UPDATE
  would bind it (SQLite parses JSON numbers itself). At most 4,000 rows and 30,000 values per statement (the limit is
  32,766 on all three SQLites), so the seed's 4,875 cards take two statements. `saveProgress` stays for single reviews;
  the bulk form writes the same nine columns, never `manual_memory`.
- SQLite versions: expo-sqlite 58.0.14 bundles 3.53.3, the reader's `@sqlite.org/sqlite-wasm` 3.53.4, node:sqlite 3.54.0;
  all have `UPDATE ... FROM` (3.33) and a 32,766-variable limit (checked on the wasm build with a 3,300-row statement).
  `flashcardSchedulings()` reads the settings and parameters once for both kinds of card.
- Statements: `replayFlashcardsAfterSync` 10,952 → 9 (settings and parameters 2, BEGIN, cards, log, failures, 2 updates,
  COMMIT), `replayWritingAfterSync` 3,605 → 7; the budgets are lowered to them. The capture is unchanged.
- `db:bench` (median of 3, ms): `replayFlashcardsAfterSync` 1,374 → 1,126, `replayWritingAfterSync` 354 → 259. On node the
  time is mostly FSRS itself (about 48,000 reviews replayed in JavaScript); the saving is the statements, which on the
  phone and over the reader's port cost far more than here.

### D4. Import in bulk (Sonnet · medium; can run beside D1–D3)

- In `importUserDataFromJson` (`backup.ts`), replace each per-row loop with chunked
  `INSERT INTO <table> (…) SELECT … FROM json_each(?) ORDER BY key`, in chunks of about 2,000 rows.
  - Start with `review_log` (the bulk of a backup), then the other tables over a few hundred rows.
  - `ORDER BY key` keeps the array order, so the new ids follow the backup's order as now.
- Do the resolving in JavaScript first, and pass only what to insert:
  - `resolveRef` / `resolve` (literal → kanji id);
  - the skipped rows;
  - `hintUsed ? 1 : 0`, `practice ? 1 : 0`, `Math.round(grade)`.
- Keep the counts in `result` correct (count the rows passed, not `changes` of an `INSERT OR IGNORE`, unless that is
  what the code counted before).
- Done when: `backupRoundTrip.integration.test.js` and `sync.integration.test.js` pass unchanged, and the import of the
  seed's backup takes fewer than 100 statements (a budget in D0's test).

**As built (19 November 2026).**
- `insertRowsInBulk` (`services/db/bulkInsert.ts`, the twin of `updateRowsInBulk`): `<INSERT | INSERT OR REPLACE |
  INSERT OR IGNORE> INTO t (cols) VALUES (?, ...), (?, ...)` with bound values (not `json_each`), at most 4,000 rows and
  30,000 values per statement, in the array's order (so `review_log` ids follow the backup, a later row replaces an
  earlier one and an earlier one wins with `OR IGNORE`, as one statement per row did).
- Bulk now: `writing_progress`, `srs_cards`, `review_log`, `custom_sentences`, list items (per list), `kanji_notes`,
  `word_notes`, `breakdown_history`, `mined_sentences`, `daily_results`, `my_words`, `word_states`, `settings`,
  `sync_tombstones`. Resolving, skipping and the `? 1 : 0` / `Math.round` conversions are done in JavaScript first, and
  the counts in `result` are still the rows passed. Each list's own `INSERT INTO custom_lists` stays one statement
  (its new id is needed); validation, upgrades and the replays after the import are untouched.
- The import's budget in `dbBudget` is 43 statements (74,387 before; that includes the rebuilds and the flashcard replay
  that follow, already bulk since D3); the capture is unchanged. `db:bench`: `importUserDataFromJson` 2,453 ms /
  63,444 statements -> 1,520 ms / 43.

### D5. Small ones (Haiku · low; any time)

- `services/db/database.ts`: add `PRAGMA synchronous = NORMAL;` to the WAL line.
  - In WAL mode this can't corrupt the database; at worst a power cut loses the last commit.
  - Today every review commit waits for a full flush.
  - Phone only: Onigi Reader's opfs-sahpool setup is its own (`reader/src/db/open.ts`). Leave it unless a reader step
    measures it.
- `setWordsKnown` (`wordStates.ts`): one `INSERT … SELECT … FROM json_each(?) ON CONFLICT … DO UPDATE` inside
  `runInTransactionAsync`, instead of two statements per word.
- Done when: the tests pass, plus a budget line for `setWordsKnown` (100 words in at most 2 statements).

**As built (19 November 2026).**
- `PRAGMA synchronous = NORMAL` is on the phone's WAL line (`services/db/database.ts`); Onigi Reader is untouched.
- `setWordsKnown` is one `INSERT … SELECT … FROM json_each(?) WHERE true ON CONFLICT … DO UPDATE` in
  `runInTransactionAsync`; same rows and timestamps. Budget `setWordsKnown (100 words)`: 3 statements (BEGIN, INSERT,
  COMMIT), not 2, because the transaction counts. The path restores the marks it changed. The capture is unchanged.
- `services/db/__testSupport__/zoneCheck.js`: `sqliteAgreesWithJsZone()` compares SQLite's `'localtime'` with JS's for two
  fixed instants. When they differ (a `TZ=` override on Windows), `localDays` is skipped and dbBudget's capture test is
  skipped; the budgets still run. In the default zone nothing is skipped.
- Zone runs are checked only in the default zone on Windows (see the notes in D1 and D3).

### D6. Spikes, optional (Opus · medium; each needs a build installed by the learner)

- **`dict.db` without the copy**: the phone keeps it twice, about 40 MB in the bundle plus 40 MB in `Documents/SQLite`.
  - Try `ATTACH` straight from the bundle path as `file:<path>?mode=ro&immutable=1`. This needs URI filenames enabled
    in expo-sqlite's build, which is unknown.
  - Keep the copy as the fallback when the attach fails.
  - Only worth it if the learner cares about the space, and only if it is confirmed on the device.
- **A contentless `words_fts`** (in the ETL since 22 December 2026, `scripts/etl/database.js`; in `dict.db` from the next
  `npm run db:build`): it held an 11 MB copy of the words' text that no query reads. The committed `dict.db` rewritten
  this way went from 92.9 to 82.1 MB with the same search results.
  - No schema bump: the queries (`rowid IN (… MATCH ?)`) are the same on the old table and the new one.
  - `kanji_fts` keeps its text: it is small.
  - Left: after that rebuild, a word search in kana, romaji and English on the installed app.
- Done when: a short note of the result goes into this doc, and the change is made only if it holds on the device.

### D7. The lesson page (19 November 2026)

- `getLessonPage` (lesson 11, the busiest) took 54 statements and about 1.8 s on node: a corpus search and a breakdown per
  pattern. Now 12 statements and about 0.9 s cold (`getLessonPage (lesson 11)` in `budgetPaths.js`, budget 12 in
  `dbBudget.integration.test.js`, answer in the capture). Details: docs/lesson-and-speaking.md 2.1.
- The candidates of a corpus search are kept per database (`clearCorpusCandidates`): they come from the read-only
  dictionary, never from learner data, so this is not the settings cache the rules below forbid.

### D8. Repeated work on the phone (24 November 2026)

- The Review tab's queues come from `getReviewQueues` (`services/db/reviewQueues.ts`): one `flashcardDay`, the settings,
  FSRS parameters and the writing day's counts (`writingDayCounts`) read once, the slipping count from the queues
  built: 14 statements, 22-23 before. Review settings reload the queues once when the sheet closes; the Practice sheet
  saves only changed choices and reloads nothing.
- `getExtraNewFlashcards` selects the new cards alone (2, was 11); `buildPracticeSession` fetches only the chosen
  formats' pools, once (9 and 5, were 14 and 18).
- Corpus breakdowns are kept per database by sentence id (`breakDownCorpus`, at most `CORPUS_BREAKDOWNS_KEPT`): the
  pieces come from the dictionary alone; the kanji boxes are read again at use. A word page or pattern page seen
  again takes 3 statements (6 and 5) and breaks nothing down. Budgets in `dbBudget.integration.test.js`.

### D9. A sync stores only what changed (24 November 2026)

- `mergeAndApply` no longer deletes every user table and inserts it again, nor replays every card and kanji: it stores
  the difference (`services/db/syncDiff.ts`; docs/sync.md, "How it works") and replays the kanji and cards it touched.
  The full rewrite stays as the fallback (`store: 'replace'`) and as the reference the tests compare it with.
- On the seed, a peer adding five reviews and a note: 103 statements, 132,926 rows written, 3.8 s before; 78
  statements, 16 rows, 2.2 s after (`mergeAndApply (a peer adds 5 reviews)` in `budgetPaths.js`, budget 78; the full
  rewrite's path, 107, beside it). `db:bench` now prints the rows each path writes.
- Not done: the three snapshot reads (54 statements) stay; the one inside the transaction is what keeps a change made
  during the sync.

## 4. When the plan is finished

Move these rules into docs/rules.md 2, then delete this doc and its line in `docs/README.md`:
- Match a local day with `localDayBounds` ranges, never with `date(column, 'localtime') = ?`, on `review_log` and
  `srs_cards`.
- A path that touches every card (replays, import) reads in bulk and writes in chunks, never one statement per card or
  per row; `dbBudget.integration.test.js` holds the budgets.
- No module-level caches of settings or learner data (Onigi Reader's many pages, sync, restore).
