# Claude handoff · N5 on iPhone

See [the remaining iPhone plans](reels-roadmap.md) for dependencies, acceptance criteria and the four U3 options.

## Next session

> Check main and the N5 Reels section in docs/work-plan.md. Read CLAUDE.md and docs/reels-roadmap.md. Pick one job whose prerequisites are available. Leave source downloads and dictionary generation to the owner. Use invented lyrics and keep learner data local. Record what was verified and what remains pending.

The [roadmap](reels-roadmap.md) sets the order for D4a, V1, U2, P2 and the four U3 proposals. Use the [phone protocol](reels-phone-plan.md) for measurements and the [comparison sequence](reels-next.md) for the owner's candidate. Q3, D5 and [D6](n5-link-review.md) are complete in code. Keep the following results as regression references.

## Q3 · Prove what the learner gets asked and saves

**Done** (23 December 2026). `components/__tests__/reelsChain.integration.test.tsx` runs the real import, feed, screen and writes on a real database; only the network and native modules are stand-ins.

- 40-line fixture, 20 seeds: 103 questions, no uncertain answer, no wrong ID. New 18-line song, 20 seeds: 114 questions, none on a doubtful word, one accepted choice each.
- A right first pick is one right row and still recognised after reopening. A miss stays a miss after the right retry, earns no pip and comes back 5 to 8 cards later.
- あと is “the rest” in あとは任せた and “after” in 雨のあとは晴れ, in the panel, the breakdown and the question, also under a translation that says the other.
- A format 7 song keeps its timing. The gap game makes no gap of a doubtful word.
- Found and fixed: Save all kept 目 of 三人目 (shown as “-th”, its card says “eye”); the Words sheet missed a word chosen on an open line and could give a doubtful line as a word’s example (docs/songs.md 11.11).
- The feed never asks いれたら, clear or not: a meaning question is not asked of a たら form. Hand-made cards cover it.
- Limit: the sheet finds the line by the song’s list name and the line’s text. If either changes, a word chosen on an open line leaves the sheet after reopening; it stays in My words.

The steps are kept for the next change of this kind.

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

## D4a · Handoff boundary

Record the database comparison separately from the V1 upgrade result. Neither an empty diff of new flags nor an example hidden by the app proves that stored links are correct.

## End each session

Record the starting commit, job, changed files, commands and results, any unchecked device or source dependency and the next open job in `docs/work-plan.md`. Link a reproduction or test for every new confirmed mistake. Keep private lyrics, reports and raw device logs out of git.
