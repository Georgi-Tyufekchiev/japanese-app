# Reels grading review · dda8caa3

**Status, 25 December 2026: fixed.** All four checks below pass. The fixes are in docs/japanese-quality.md 5 and docs/breakdown.md 7.13, pinned by `services/db/__tests__/gradingAudit.integration.test.js`. The text below is the review as written.

These cases reproduce on the bundled database. Keep grading sign-off pending until the shared policy handles both groups. The examples below are new probes. Leave the held-out corpus out of tuning.

## P1 · Polite negatives accept affirmative meanings

[utils/learningEvidence.ts, lines 103–116](https://github.com/Georgi-Tyufekchiev/japanese-app/blob/dda8caa3/utils/learningEvidence.ts#L103) allows any form label starting with Polite. That includes Polite negative and Polite past negative. The app already knows the polarity. It asks for the meaning of the whole highlighted form and requires a bare affirmative answer.

In the first sample, a fresh learner on seed 6, card 40, gets 朝ご飯を食べません。 The options are “to work”, “to go” and “to eat”. Only the last scores. Nine distinct sentences showed this problem, including 昨日は学校に行きませんでした。

Use explicit form semantics or exact labels for each allowed step. Reject any meaning-changing step when a bare dictionary meaning is shown. Test plain, polite, past, compound and adjective negatives against affirmative controls. Keep hearing available when the word and cut are reliable. A clue with the correct polarity can still be valid.

## P1 · Kana can be graded as the wrong word

[utils/sentence.ts, lines 1450–1463](https://github.com/Georgi-Tyufekchiev/japanese-app/blob/dda8caa3/utils/sentence.ts#L1450) tests selected overlapping candidates. [services/db/songImport.ts, lines 77–88](https://github.com/Georgi-Tyufekchiev/japanese-app/blob/dda8caa3/services/db/songImport.ts#L77) lets a settled meaning override a boundary warning. The resulting pieces below reach the quiz without a warning. A settled sense alone cannot establish where a word begins.

| Second sample, fresh learner | Accepted | Intended |
| --- | --- | --- |
| Seed 3, card 10 · 本を何冊かいましたか。 | いました → to be (of animate objects) | かいました → bought. No purchase option appears. |
| Seed 6, card 15 · 歩いてここまできた。 | できた → to be able to do | ここまで + きた → came this far. The wrong span is marked settled. |
| Seed 12, card 90 · おれたちは友達だ。 | おれ → to break | おれたち → we. The pronoun is treated as a verb stem. |

Six purchase lines, four motion lines and one pronoun line failed. Trace competing spans before selecting a sense, including partial overlaps with multi-kana particles. Require separate support for identity in a bare kana stem. If evidence is weak, show the plain line. Test contrasting contexts for the same surface. Keep genuine 犬がいました and the clear 買いました available. Measure lost practice before widening refusals. Avoid a blacklist of these strings.

## Reproduce

Run this opt-in check from the repository root with dependencies installed.

    npx jest --runInBand --testMatch "**/__eval__/reelsGrading.recheck.js"

On dda8caa3 the three regression assertions fail and the positive controls pass. Set `RECHECK_OUT` to a local JSON file path to capture the first occurrence of each distinct sentence, highlighted form and accepted meaning. The test only checks the targeted error patterns. Add direct unit tests and permanent integration coverage for the fixes, then rerun `node scripts/japanese-quality/report.mjs` to measure coverage.

These are two synthetic songs with 17 and 25 targeted sentences. Each uses 20 seeds, the first 100 cards, fresh and all-learning word states, mocked lyrics and in-memory learner data. The probe checks playable cards and first-pick grading with the app's own choice labels. There were 20 distinct failures across these targeted samples, 13 seen in fresh sessions. The samples share four control sentences. This cannot estimate prevalence in music. No device, user library or model was used.

The 18 existing and historical suites run separately passed all 924 tests, including the three original Reels cases. The standard report on 737 lines showed 1,394 matching keys and 334 unlabelled among 1,728 meaning opportunities. The 28 separate held-out kana warnings are candidates for review. A valid merged phrase can also trip that comparison. Keep the two measurements separate.

## Separate label issue

In the second sample, seed 21, card 75 for a fresh learner shows 犬 as “dog familiaris)” in 犬がいました。 Inspect the incoming dictionary gloss and [shortLabel](../../../utils/learningEvidence.ts#L65), which removes parenthetical notes using a flat expression. Check nested parentheses while preserving useful qualifiers. This display issue is outside the 20 grading failures.
