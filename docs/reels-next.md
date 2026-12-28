# Reels · dictionary comparison and regression cases

Use the [roadmap](reels-roadmap.md) for priorities. This file keeps the rebuild procedure and regression cases. The [first plan](reels-n5-plan.md) holds the original 40-line reproduction.

## Earlier builds through PR #17

| Commits | Already built | Still worth testing |
|---|---|---|
| `bc9bc1d`, `257aefd` | Contextual readings, ungraded ambiguous words, “Which word?”, translation isolation | Word boundaries upstream of these decisions and old imports on a phone |
| `7291151` | Loading errors and per-line EN state | VoiceOver, missing translations and the three-second delay for known lines |
| `37a1fc8`, `a7aa469`, `402c148` | N5 audit, reviewed links and level assignment | Newly selected examples after rebuilding |
| `7f33597`, `fb10fcd` | Rebuilt dictionary and derived data | Installed dictionary upgrade, saved history and the next review batch |
| `a0698a9` | U2 album picker, introductory cues and Met/Recognised | First launch and returning learners on iPhone |

Later work through PR #21 includes [Q3](#q3), [D5](n5-word-review.md) and [D6](n5-link-review.md). Only the owner generates the dictionary. Keep reports and private lyrics local.

## D4 · Close the gap after the rebuild

**D4a · [Rebuild results](n5-link-review.md).** The owner supplied `33248dc` (21:50 UTC). It cleared the 103 rejected links still stored in the 14:56 bundle. The next comparison starts from `33248dc` with five newly rejected example pairs.

The original audit covered 683 N5 words and 7,966 links across 6,153 sentences. Its 32 open findings predate the later verdicts.

In the baseline database, sentence **10917230** links **はん** inside **ごはん** to **半** (147875000, half). The sentence is about bread and rice. This is the only word link stored for that sentence. Reproduce with the built database.

```sql
SELECT sw.sentence_id, sw.surface, w.id, w.word, w.reading, s.japanese
FROM sentence_words sw JOIN words w ON w.id = sw.word_id
JOIN sentences s ON s.id = sw.sentence_id
WHERE sw.sentence_id IN (10917230, 413427);
```

The rebuilt database omits 10917230. The full ごはん correction is covered by the link review tests. The valid half-hour in 413427 remains. The five newly rejected pairs are separate from this check.

### Comparison sequence

1. **Preserve the baseline.** Keep a copy of the previous database and its version file outside the repository. The owner regenerates Tatoeba links with `npm run tatoeba:link` for `LINK_RULES` 3 before `npm run db:build` and refreshes the derived files. Without a candidate, leave D4a pending.
2. **Compare like with like.** From one checkout, run each command separately against the two saved files. Substitute the actual paths. Use the same audit code and both default review lists throughout. An audit exit of 1 reports a stored rejected pair and still writes the report. An exit of 2 or missing report invalidates the run. Use fresh output filenames.

```sh
node scripts/auditN5.js /tmp/old.db --json /tmp/before.json
node scripts/auditN5.js /tmp/new.db --json /tmp/after.json
npm run db:diff -- /tmp/old.db /tmp/new.db
node scripts/diffN5Links.js /tmp/before.json /tmp/after.json
```

3. **Check the candidate.** Require audit exit 0. Inspect the full report for persistent errors, new word flags and `link-read-otherwise` findings. Repeat the SQL above and verify the [D4a controls](reels-roadmap.md) and [newly rejected pairs](n5-link-review.md).
4. **Record verdicts after comparison.** Keep the original reports. Inspect newly visible examples, refresh derived files and run integration tests against the candidate bundle. Proceed to V1 if cleared.

**D4b · Reviewed.** [Five sentence links](n5-link-review.md) yielded three valid and two unresolved decisions. [27 word flags](n5-word-review.md) covered 26 IDs. [D5](n5-word-review.md) confirmed the levels for all 27.

**D4c · Compare rebuilds.** The comparison above matches findings by reason, word ID, sentence ID and surface. The two unresolved link decisions remain open.

## P1 · Stop teaching fragments as words

All three cases have song import tests. Format 8 refreshes older songs on load. The timing tests cover formats 5–8. Q3 extends the original 20-seed comparison to the new cases.

| Imported line | Contrasts to test |
|---|---|
| このままいる | このままでいる, ここにいる and お金がいる |
| このままいれたら | Unresolved without context. Compare このままでいれたら, これをこのままいれたら and 箱に入れたら |
| あとは任せた | “The rest” in あとは任せる and “after” in 雨のあとは晴れ |

Trace the shared breakdown, song corrections, word panel, graded choice and saved ID. A missing particle or colloquial form can leave more than one defensible answer. Preserve ambiguity when necessary. Use invented lines for tests. Require a second example outside the development set. Replay the existing 20 seeds and check actual wrong feedback, questions retained, skipped targets and practice logging. Keep ordinary grammar, reading and Reader tests green. If the shared parser changes, follow the evaluation and relinking steps in [rules.md](rules.md) before the next dictionary build.

## Q3

The [Reels integration test](../components/__tests__/reelsChain.integration.test.tsx) covers import through a graded answer, a saved word and reopening. The network and native modules use stand-ins. The Words sheet matches an open line by song list name and text. If either changes, check My words before concluding the saved word is gone.

1. Start in `services/db/__tests__/songImport.integration.test.js`. Run the unchanged 40-line fixture and its 20 seeds. Record actual question count, uncertain targets and wrong IDs. Preserve the existing baseline and coverage floor. Add a separate small fixture so the old comparison stays meaningful.
2. Use このままいる, このままいれたら, これをこのままいれたら, あとは任せた and 雨のあとは晴れ. Include an older format-7 song with manual timing, a new import and one misleading English translation. Use the actual import, gloss fitting and session builders. Check the word panel and choices use the same meaning. The same 後 ID can mean “the rest” or “after”, so assert the displayed text as well as the ID.
3. In `utils/reelsSession.ts`, `utils/reelsQuiz.ts` and `utils/reelsView.ts`, trace what can become a question, a distractor and a bulk save. Exercise a correct answer, a wrong answer and a retry. Trace the write to `services/db/practiceLog.ts` using its integration tests. If the random feed never picks a target, add a deterministic card test and report coverage separately.
4. Require no question, automatic save or practice credit for an unresolved いれたら. Choosing いる or 入れる explicitly must save exactly that ID. A clear control must still generate a question with exactly one accepted choice. Confirm first-try recognition survives reopening and a retry cannot earn it.
5. For each failure, pin the smallest contrasting pair before changing code. Fix one cause at a time. Recheck the original seeds and report skipped targets, retained questions and incorrect feedback. Keep spelling, reading and sense errors separate. Do not count a test with no eligible questions as proof of correctness.

Start with `npx jest --runInBand songImport.integration songBreakdown.integration reelsQuiz reelsSession reelsView practiceLog.integration`. Follow the repository checks in CLAUDE.md before release.

## Phone work

Use the [device protocol](reels-phone-plan.md) for V1, U2 and P2. The [roadmap](reels-roadmap.md) lists all four U3 options and the conditions for trying one.
