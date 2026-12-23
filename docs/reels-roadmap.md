# iPhone Reels · remaining work

Baseline `dd3798c` (PR #21). Q3, D5 and D6 are complete in code. The bundled dictionary predates the latest corrections. This is a plan for future builds. No device results or feature decisions are assumed.

## Order and dependencies

| Work | Can start with | Finish with |
|---|---|---|
| D4a · Dictionary | Owner-provided rebuild and previous database | Comparison report and a release decision |
| V1 · Returning learner | Existing iPhone installation, plus the new build for upgrade checks | Evidence that progress, timing and meanings survive |
| U2 · New learner | Fresh iPhone profile, independent of the rebuild | First-session observations and a separate returning-user check |
| P2 · Startup | A repeatable iPhone fixture | Timings and at most one measured optimization |
| U3 · Product experiments | A specific problem observed during phone use | One tested change or a documented reason to discard it |

V1 and U2 can run alongside D4a. Use separate profiles so first-run cues and upgrade history remain testable. Measure P2 before changing the player or feed. Pick **one** U3 plan based on the observed problem. The four options below are independent proposals.

## D4a · Verify the corrected dictionary

**Scope.** The owner handles downloads, relinking and rebuilding locally. Use [the existing SQL and build sequence](reels-next.md) for reference. With no candidate build, leave this job pending.

1. Record both dictionary versions, link rules and the review-list commit. Run the same audit code and review lists on both database files. Keep separate JSON reports. An exit code of 1 on the old file can reflect known rejected pairs. A missing or unreadable report is a failed comparison.
2. Run `npm run db:diff -- <old.db> <new.db>` and `node scripts/diffN5Links.js before.json after.json`. Inspect the full audit too. Check every D6 rejected pair against the candidate by sentence and word ID. Classify each as removed or reassigned. Examine the replacements that now appear on the learner's card.
3. Pin the contrasts below in the database integration tests. Compare normal and human-only example lookup. A filtered card alone cannot prove a stored association is fixed.

| Evidence | Expected result |
|---|---|
| 10917230 and 413427 | No 半 inside ごはん. Any rice link covers the whole word. Keep genuine ８時半. |
| 私 and 零時半 | Five examples move away from わたくし to わたし. Check the expected missing example for 284239000 before recording its verdict. Sentence 1241107 uses 零時. |
| D6 reading collisions | Check all 96 rejected links. Include 生徒 versus 生, 実は versus 実 and January versus a duration. Review new `link-read-otherwise` findings. |

**Release decision.** Require zero confirmed wrong pairs, an explanation for changed levels and missing examples, and passing example, quiz and derived-data checks. Keep unresolved candidates listed. If a rejected pair persists or a valid control disappears, hold the candidate and keep the last working bundle.

## V1 · Preserve an existing learner’s progress

Start from [the phone checklist](reels-phone-plan.md) and `components/__tests__/reelsChain.integration.test.tsx`. Compare before and after on a disposable copy. Keep private lyrics out of reports.

1. Record saved word IDs, destination lists, review state, a manually timed line and its offset marks. Include one old import, one new import and a song with no English. Check the first open after upgrade, then reopen offline.
2. Observe the first refresh and the next open. Compare positions, saved IDs, history and the meaning shown in the panel. Try ambiguous いれたら, a clear 入れる and both senses of あと. Verify Save all, explicit selection and Undo independently.
3. Exercise a first-try success and a wrong answer followed by a retry. Check My words, recognition, practice history and streak after reopening. Repeat a tap and replay with VoiceOver and Reduce Motion.

**Pass** when the old timing and progress survive, only deliberate saves change lists, and ambiguous words cannot earn quiz credit. A lost record, wrong graded answer or repeat migration blocks release. Reproduce in a small fixture before changing migration or scoring code.

## U2 · First five minutes

Use [the detailed U2 steps](reels-phone-plan.md). Start with an uncoached task to find a song, understand one line, save one word and hear the same line again. Record elapsed time, first hesitation, accidental saves and any point requiring help.

- **Fresh profile.** Try picker cancellation, retry and Add a song. Check that tap, double tap, ending and replay cues appear once when eligible. Include a verified ending and a lookalike. Breakdown should return to the same line.
- **Returning profile.** With saved words, only an unseen eligible ending cue should remain. Check missing English, delayed English on known lines and the difference between Met and Recognised after reopening.
- **Decision.** If the task fails, change only the earliest blocker in `ReelsHome.tsx`, `useReelsCues.ts` or the relevant control. Repeat on a clean profile. Accept when the task fits five minutes without coaching, cues leave controls usable and the returning path stays quiet. Separate import/network delays from navigation problems.

## P2 · Reduce time to the first usable line

The [desktop profile and device matrix](reels-phone-plan.md) provide a starting hypothesis. Desktop refresh took about 7.1 of 7.3 seconds for 74 songs. That is not an iPhone measurement.

1. Start with one post-update mixed launch and three warm reopens on the same phone. Time tap to usable text and play request to audible sound separately. Split `loadBoot` into song refresh, database reads, gloss fitting and session creation. Track player readiness separately. Use anonymous local timings.
2. Reproduce the slow stage in single-song and mixed feeds at 1, 10 and 74 songs where available. Restore the same pre-refresh fixture for cold comparisons. Report median and slowest runs. If a condition cannot be repeated, label it a single observation.
3. Choose one branch. If refresh dominates, prototype loading a playable refreshed subset first and adding the rest between cards. If warm reads dominate, remove duplicate reads before considering caching. If video dominates, keep text interactive while the player loads. Start in `components/songs/reels/reelsBoot.ts`, `services/db/songImport.ts` or `useClipPlayer.ts` respectively.
4. Repeat the matrix. Test a rapid swipe, background and return, interrupted refresh, missing video and changed dictionary. Never show stale answers, reshuffle the active card, lose timing marks or double-count encounters.

**Keep** only a repeatable improvement beyond baseline variation with no material slowdown in the other interval. Otherwise revert the prototype and retain the measurements. Remove temporary instrumentation.

## U3A · Bookmark a line

**Trigger.** The learner wants to revisit a lyric without adding vocabulary to reviews.

1. Reuse `savedLineKey` in `utils/savedLines.ts`. Its key includes source, start time, word ID and text hash. Use a null word ID for line-only saves and the original source timestamp so adjusting playback does not duplicate bookmarks. Trace `saveLine` and Undo in `services/db/savedLines.ts` and `services/db/songs.ts`. Test repeated chorus timestamps, sync and backup round trips before adding UI.
2. Prototype “Bookmark line” in the line actions and a route back from saved lines. Keep word saving separate. Restore the exact occurrence with the current timing offset. If the song is gone, retain readable text and explain why playback is unavailable.
3. Test bookmark twice, bookmark then save a word, reverse order, Undo, offline reopen and restore. Removing a bookmark must leave word saves, translation credit, review queue and practice history intact.

**Keep** if the learner can find and replay the intended occurrence without creating a review item. If the prototype is removed, preserve existing saved data.

## U3B · Find an approachable song

**Trigger.** The learner cannot tell which song is within reach.

1. In `SongsLibrary.tsx` and `reelsBoot.ts`, inspect existing knowledge, lesson reach, translations and phrase grouping. Build a pure ranking helper over already available data. Avoid reparsing the library when opening the picker.
2. Prototype an optional “Easier for me” sort. For each distinct line count resolved vocabulary occurrences already known divided by resolved vocabulary occurrences. Aggregate counts across distinct lines so a repeated chorus cannot dominate. Show unresolved counts separately. Hide the percentage when evidence is sparse or absent. Label it “Vocabulary coverage”. Use lesson reach and translations as tie-breakers. Preserve the existing order for ties.
3. Compare a repeated chorus, mostly unknown tokens, ambiguous readings, a beginner with no history and a song without translations. Preview one approachable line. Ensure low-confidence songs cannot win from one known token.

**Keep** if the learner selects a manageable song with fewer abandoned starts and can explain the indicator. Preserve manual selection and remove the sort if it makes the picker slower or misleading.

## U3C · Listening-only sessions

**Trigger.** Quiz interruptions cause early exits during listening.

1. Add an opt-in session choice in `ReelsSettingsSheet.tsx`. Keep the mixed feed as default. In `useReelsFeed.ts` and `utils/reelsSession.ts`, select line cards at generation time, including refills. Reuse the existing player and word panel.
2. Switch mode on a line and from a pending question. Preserve the source line and position without recording a synthetic answer, miss or recognition. Retain normal replay, tap, explicit save, timing and established encounter rules.
3. Test several refills, one-song and mixed feeds, backgrounding and switching back. Assert zero quiz and Remember cards while listening and zero answer writes. A normal session must still produce eligible questions.

**Keep** if one uninterrupted listening task completes and returning to study is obvious. Disable the option if either mode loses position or changes review scheduling.

## U3D · Repeat, slow down and shadow

**Trigger.** A learner repeatedly seeks back because a phrase is too fast to follow or repeat aloud.

1. **Repeat first.** `ReelsPlayer.tsx` and `useClipPlayer.ts` already implement bounded repeats. Expose a temporary repeat choice using the existing round limit, pause rules and manual replay. Cancel pending repeats on swipe, sheet open, background or loss of focus. Respect Reduce Motion.
2. **Speed only if supported.** Inspect `YouTubePlayer.tsx` and `utils/youtubeBridge.ts`. Offer only rates the active player confirms. Test the end timer, lyric sweep, offsets and rate reset between songs. If playback drifts or a rate is unavailable, keep normal speed and manual replay.
3. **Shadowing separately.** After a successful repeat trial, prototype listen once, pause for the learner to speak, then replay on demand. No microphone, recording or pronunciation grade. Provide a clear exit to the same line.

**Keep each step independently** if the learner can repeat the target phrase without manual scrubbing, adjacent audio bleed or duplicate progress. Test a short clip, the final line, adjusted timing, interruptions and unavailable video. Stop at the smallest control that solves the observed problem.

## Handoff for Claude

> Read CLAUDE.md, the N5 Reels section of docs/work-plan.md and docs/reels-roadmap.md. Check main for completed work. Take one ready plan with evidence for its trigger. Leave dictionary generation to the owner. Use invented lyrics for tests. Record the starting commit, proof, unchecked conditions and keep or discard decision in docs/work-plan.md. If device evidence is missing, leave the result pending.

For code changes run the affected tests first, then the project checks in CLAUDE.md. Use the existing Reels chain test for save and grading regressions. Keep unrelated experiments out of the same change.
