# Claude handoff · N5 on iPhone

## Prompt for the next session

> Read CLAUDE.md, the N5 Reels section of docs/work-plan.md and docs/claude-reels.md. Check what has landed on main. Take the first open job that you can verify locally, starting with Q3. Keep the dictionary rebuild with the owner. Work through one job, test it, and record the evidence and next step in the handoff. Preserve offline use, existing imports and the Reader UI. Use invented lyrics and keep all learner data local.

## Pick the next job

| Job | Ready when | Deliverable |
|---|---|---|
| Q3 · Quiz and save regression | Now | One repeatable test from a song import through a graded answer |
| D5 · Word evidence | Done | [All 27 word flags settled](n5-word-review.md) from the source page |
| V1 and U2 · Phone checks | Installed iPhone build available | [Two separate results](reels-phone-plan.md) for a returning learner and a fresh install |
| P2 · Startup | [Desktop profile done](reels-phone-plan.md). Phone measurements next | [Timing breakdown](reels-phone-plan.md) followed by one measured improvement if justified |
| D4a · Rebuild verification | Owner supplies a new dictionary build | Audit comparison and example checks below |
| U3 · One UX change | Phone feedback identifies a specific obstacle | One [experiment](reels-phone-plan.md) with a before and after result |

Q3 can proceed while the phone and dictionary work wait. D5 may run in parallel using read-only data. Keep changes to song imports, linking rules and stored formats in one branch at a time. The [original plan](reels-n5-plan.md) contains the reproduction lines. The [mistake register](japanese-mistakes.md) explains the contrasts.

## Q3 · Prove what the learner gets asked and saves

**Started.** The import test “only grades いれたら” now covers a deterministic meaning card, including a doubtful distractor and a clear positive control. It constructs the card from imported pieces. Feed selection, explicit saves, retries and practice writes remain to be tested together.

1. Start in `services/db/__tests__/songImport.integration.test.js`. Run the unchanged 40-line fixture and its 20 seeds. Record actual question count, uncertain targets and wrong IDs. Preserve the existing baseline and coverage floor. Add a separate small fixture so the old comparison stays meaningful.
2. Use このままいる, このままいれたら, これをこのままいれたら, あとは任せた and 雨のあとは晴れ. Include an older format-7 song with manual timing, a new import and one misleading English translation. Use the actual import, gloss fitting and session builders. Check the word panel and choices use the same meaning. The same 後 ID can mean “the rest” or “after”, so assert the displayed text as well as the ID.
3. In `utils/reelsSession.ts`, `utils/reelsQuiz.ts` and `utils/reelsView.ts`, trace what can become a question, a distractor and a bulk save. Exercise a correct answer, a wrong answer and a retry. Trace the write to `services/db/practiceLog.ts` using its integration tests. If the random feed never picks a target, add a deterministic card test and report coverage separately.
4. Require no question, automatic save or practice credit for an unresolved いれたら. Choosing いる or 入れる explicitly must save exactly that ID. A clear control must still generate a question with exactly one accepted choice. Confirm first-try recognition survives reopening and a retry cannot earn it.
5. For each failure, pin the smallest contrasting pair before changing code. Fix one cause at a time. Recheck the original seeds and report skipped targets, retained questions and incorrect feedback. Keep spelling, reading and sense errors separate. Do not count a test with no eligible questions as proof of correctness.

Start with `npx jest --runInBand songImport.integration songBreakdown.integration reelsQuiz reelsSession reelsView practiceLog.integration`. Follow the repository checks in CLAUDE.md before release.

## D5 · Evidence before changing beginner content

**Done** (23 December 2026). Results are in [the word review](n5-word-review.md). The steps are kept for the next flag.

1. Use [the word review](n5-word-review.md) and `scripts/etl/tanos.js`. Trace 私 (わたくし) against わたし first. Then check テープレコーダー, お皿, お酒, おじさん and おばさん. Record source row, written form, reading, intended sense, competing ID and what the app actually shows. Treat the level list as an estimate. Leave an entry open if its source is unavailable.
2. Check the two example gaps separately. For 御飯, compare shared dictionary entry identity, spelling metadata and senses with ご飯 before proposing any fallback. Test a genuine meal example and reject the はん fragment. For 零, require an attested zero reading and meaning. Exclude 例, 礼 and other same-reading words. Leave the card without an example if none is suitable.
3. For any proposed reassignment, add a failing fixture to `scripts/etl/__tests__/tanos.test.js` or the appropriate link test. Preserve the competing entry and test the spelling the learner sees. Compare counts and explain every changed ID. An uncommon tag or usage difference alone never settles a level. Keep uncertain judgments visible.
4. Update the word review with evidence for each decision. Keep source and generated-database changes separate. No silent merges of saved IDs, copied example text or changes to the learner’s review schedule.

## D4a · Verify the owner's rebuild

The owner handles source downloads, relinking and rebuilding locally. The [rebuild checklist](reels-next.md) has the SQL and commands. Before the rebuild, retain the previous audit JSON even if its exit code is 1 for the known rice pair. Use the same review list for both reports. Afterward, require zero confirmed wrong pairs, inspect new risks with `scripts/diffN5Links.js`, verify the full ごはん and genuine ８時半, and check examples that moved into view. Test a real upgrade separately. Leave the item pending until those results exist.

## End each session

Record the starting commit, job, changed files, commands and results, any unchecked device or source dependency and the next open job in `docs/work-plan.md`. Link a reproduction or test for every new confirmed mistake. Keep private lyrics, reports and raw device logs out of git.
