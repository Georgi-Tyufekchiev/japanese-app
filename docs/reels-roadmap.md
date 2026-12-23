# iPhone Reels · remaining work

The [rebuild report](n5-link-review.md) records the current D4a result. Build `33248dc` cleared 103 rejected pairs. Five newly selected examples are filtered in lookup and pending removal from the raw database. [Work plan](work-plan.md) tracks status, [phone protocol](reels-phone-plan.md) holds device checks and [rebuild checklist](reels-next.md) holds the comparison procedure.

## Order and dependencies

| Work | Can start with | Finish with |
|---|---|---|
| D4a · Dictionary | Previous database and owner-provided rebuild | Candidate cleared for upgrade testing or held for correction |
| V1 · Returning learner | Existing profile for baseline, D4a clearance for the upgrade | Evidence that progress, timing and meanings survive |
| U2 · New learner | Fresh iPhone profile, independent of the rebuild | First-session observations and a separate returning-user check |
| P2 · Startup | A repeatable iPhone fixture | Timings and at most one measured optimization |
| U3 · Product experiments | Recorded phone friction and a baseline for the affected flow | One tested change or a documented reason to discard it |

**Order.** Capture V1 baseline data before upgrading. U2 and P2 can start on the current build while D4a waits. Use separate disposable profiles so onboarding, upgrades and repeated timing runs do not consume each other’s first launch. A current-build pass cannot certify a later upgrade. Only clear the rebuilt bundle after D4a and V1 both pass.

**Decision.** Fix lost progress, misleading answers and broken controls before testing a new feature. If the problem is startup latency, take P2 first. For a usability problem, pick one U3 plan and measure the same task before and after. Keep other changes out of that comparison. Without the relevant build, device or observation, record the missing evidence and leave that result pending.

## D4a · Verify the corrected dictionary

**Scope.** The owner handles downloads, relinking and rebuilding locally. Use [the existing SQL and build sequence](reels-next.md) for reference. With no candidate build, leave this job pending.

1. Follow the [comparison sequence](reels-next.md). Run both audits with the same code and review lists, then compare the raw associations and the cards shown to learners. A filtered card alone cannot prove a stored association is fixed.
2. Compare the next candidate with `33248dc`. Check the five [new findings](n5-link-review.md) and verify that none of the earlier 168 rejected pairs returned. Count distinct (sentence ID, word ID) pairs, since one pair can produce several findings.
3. For each changed pair record whether it was removed or reassigned. Confirm the full replacement surface and reading. Check normal and human-only lookup for newly visible examples.

| Evidence | Expected result |
|---|---|
| 10917230 and 413427 | No 半 inside ごはん. Any rice link covers the whole word. Keep genuine ８時半. |
| 私 and 零時半 | The five plain 私 examples must stay off わたくし. Its missing example was reviewed on 33248dc. Keep 零時半 off ゼロ. A full destination may omit a replacement. |
| D6 reading collisions | Check all 96 rejected links. Include 生徒 versus 生, 実は versus 実 and January versus a duration. Review new `link-read-otherwise` findings. |

**Candidate decision.** Require zero confirmed wrong pairs, an explanation for changed levels and missing examples, and passing example, quiz and derived-data checks. Keep unresolved candidates listed. If a rejected pair persists or a valid control disappears, hold the candidate and keep the last working bundle. Otherwise proceed to V1 on a disposable copy.

## V1 · Preserve an existing learner’s progress

Use the [V1 protocol](reels-phone-plan.md) and `components/__tests__/reelsChain.integration.test.tsx`. Compare the same profile before and after. Keep private lyrics out of reports.

1. Record saved word IDs, destination lists, review state, a manually timed line and its offset marks. Include one old import, one new import and a song with no English. Check the first open after upgrade, then reopen offline.
2. Observe the first refresh and the next open. Compare positions, saved IDs, history and the meaning shown in the panel. Try ambiguous いれたら, a clear 入れる and both senses of あと. Verify Save all, explicit selection and Undo independently.
3. Use a separate eligible quiz word for a first-try success and a miss followed by a retry. The feed excludes たら forms from meaning questions. Use an otherwise eligible ambiguous word to test exclusion too. Check recognition, practice history and streak after reopening. Repeat a tap and replay with VoiceOver and Reduce Motion.

**Pass** when the old timing and progress survive, only deliberate saves change lists, and ambiguous words cannot earn quiz credit. A lost record, wrong graded answer or repeat migration blocks release. Reproduce in a small fixture before changing migration or scoring code.

## U2 · First five minutes

Use [the detailed U2 steps](reels-phone-plan.md). Start with an uncoached task to find a song, understand one line, save one word and hear the same line again. Record elapsed time, first hesitation, accidental saves and any point requiring help.

Run the [cue and accessibility checks](reels-phone-plan.md) separately after the timed task. A learner can complete an action before its hint is shown. Never require all four hints in one session.

**Decision.** If the task fails, change only the earliest blocker in `components/songs/ReelsHome.tsx`, `useReelsCues.ts` or the relevant control. Repeat on a clean profile. Accept when the task fits five minutes without coaching, cues leave controls usable and the returning path respects prior actions. Record import and network delays separately from navigation problems.

## P2 · Reduce time to the first usable line

The [desktop profile and device matrix](reels-phone-plan.md) provide a starting hypothesis. Desktop refresh took about 7.1 of 7.3 seconds for 74 songs. That is not an iPhone measurement.

1. Start with one post-update mixed launch and three warm reopens on the same phone. Time tap to usable text and first audible sound separately, distinguishing autoplay from a manual play request. Split `loadBoot` into song refresh, database reads, gloss fitting and session creation. Track player readiness separately. Use anonymous local timings.
2. If the delay is reproducible, use the [comparison matrix](reels-phone-plan.md). Keep cold startup with current data, one-time refresh and warm reopen separate. Report the median and slowest run per repeated condition. Label any unrepeatable upgrade as a single observation.
3. Choose one branch. If refresh dominates, prototype loading a playable refreshed subset first and adding the rest between cards. If warm reads dominate, remove duplicate reads before considering caching. If video dominates, keep text interactive while the player loads. Start in `components/songs/reels/reelsBoot.ts`, `services/db/songImport.ts` or `useClipPlayer.ts` respectively.
4. Repeat the matrix. Test a rapid swipe, background and return, interrupted refresh, missing video and changed dictionary. Never show stale answers, reshuffle the active card, lose timing marks or double-count encounters.

**Keep** only a repeatable improvement beyond baseline variation with no material slowdown in the other interval. Otherwise revert the prototype and retain the measurements. Remove temporary instrumentation.

## U3A · Bookmark a line

**Trigger.** The learner wants to revisit a lyric without adding vocabulary to reviews.

1. Reuse `savedLineKey` in `utils/savedLines.ts`. A null word ID already separates line saves from word saves. Trace `saveLine`, `getMinedLineKeys` and Undo in `services/db/savedLines.ts` and `services/db/songs.ts`. The current `savedSpan` can include a playback offset or fall back to zero. Test identity before building UI. Use the actual occurrence’s unadjusted timestamp, then apply the current offset once on playback. Never substitute the chorus group’s first index. If a timestamp is unavailable or a video link changes the source reference, avoid silently opening the wrong occurrence.
2. Prototype “Bookmark line” in the line actions and a route back from saved lines. Keep word saving separate. Restore the exact occurrence with the current timing offset. If the song is gone, retain readable text and explain why playback is unavailable.
3. Test bookmark twice, bookmark then save a word, reverse order, identical choruses at two times, retiming, Undo, offline reopen and sync/backup restore. Removing a bookmark must leave word saves, translation credit, review queue and practice history intact.

**Keep** if the learner can find and replay the intended occurrence without creating a review item. If the prototype is removed, preserve existing saved data.

## U3B · Find an approachable song

**Built, on trial** (docs/songs.md 15). The plan below holds the reasons and the test for keeping it.

**Trigger.** The learner cannot tell which song is within reach.

1. Start in `components/songs/ReelsHome.tsx`, which lists songs and opens a single-song feed. Check the existing grouping in `SongSections.tsx` and knowledge and lesson data in `reels/reelsBoot.ts`. Avoid running a full feed boot or refreshing imports just to draw the picker.
2. Prototype an optional “Easier for me” sort. Use distinct Japanese lines, counted once per song. Count known, resolved vocabulary occurrences as K, all resolved vocabulary occurrences as R, and ambiguous or unidentified vocabulary occurrences as U. Exclude grammar and punctuation. Treat saved-but-learning words as learning. Show “Vocabulary coverage” as K/R alongside the unresolved count. For ranking, use the conservative K/(R+U) so unrecognised words cannot inflate the score. Break ties by lesson reach, translation availability and original order.
3. Define a minimum sample before the trial. A proposed starting rule is five distinct lines with resolved vocabulary and at least as many resolved as unresolved occurrences. Below that, or with stale analysis, show “Not enough data”, omit the percentage and leave those songs together in library order. With no learner history, keep the entire original list. Never divide by zero.
4. Pin a repeated chorus, an ambiguous reading, no translation, an empty song and one known token among many unknowns. Verify that repeating an identical chorus cannot improve rank. Preview one approachable line and label the estimate as vocabulary only.

**Keep** if the learner selects a manageable song with fewer abandoned starts and can explain the indicator. Preserve manual selection and remove the sort if it makes the picker slower or misleading.

## U3C · Listening-only sessions

**Built, on trial** (docs/songs.md 13.11). The plan below holds the reasons and the test for keeping it.

**Trigger.** Quiz interruptions cause early exits during listening.

1. Add an opt-in session choice in `ReelsSettingsSheet.tsx`. Keep the mixed feed as default. In `useReelsFeed.ts` and `utils/reelsSession.ts`, select line cards at generation time, including refills. Reuse the existing player and word panel.
2. Test switching from a line, an unanswered question and a question already missed. Keep the source line and position. A pending question produces no answer. A recorded miss stays recorded once. Suppress scheduled returns while listening, including those already queued, and preserve the original study session for resuming. Retain normal replay, tap, explicit save, timing and established encounter rules.
3. Test several refills, one-song and mixed feeds, backgrounding and switching back. Assert zero quiz and Remember cards while listening and zero answer writes. A normal session must still produce eligible questions.

**Keep** if one uninterrupted listening task completes and returning to study is obvious. Disable the option if either mode loses position or changes review scheduling.

## U3D · Repeat, slow down and shadow

**Trigger.** A learner repeatedly seeks back because a phrase is too fast to follow or repeat aloud.

1. **Repeat first.** `ReelsPlayer.tsx` and `useClipPlayer.ts` already implement bounded repeats. Expose a temporary repeat choice using the existing round limit, pause rules and manual replay. Cancel pending repeats on swipe, sheet open, background or loss of focus. Respect Reduce Motion.
2. **Speed only if supported.** Inspect `YouTubePlayer.tsx` and `utils/youtubeBridge.ts`. Offer only rates the active player confirms. Test the end timer, lyric sweep, offsets and rate reset between songs. If playback drifts or a rate is unavailable, keep normal speed and manual replay.
3. **Shadowing separately.** After a successful repeat trial, prototype listen once, pause for the learner to speak, then replay on demand. No microphone, recording or pronunciation grade. Provide a clear exit to the same line.

**Keep each step independently** if the learner can repeat the target phrase without manual scrubbing, adjacent audio bleed or duplicate progress. Test a short clip, the final line, adjusted timing, interruptions and unavailable video. Stop at the smallest control that solves the observed problem.

## Handoff for Claude

> Read CLAUDE.md, the N5 Reels section of docs/work-plan.md and docs/reels-roadmap.md. Check main for completed work. Choose one ready job using the dependency table. Leave dictionary generation to the owner. Use invented lyrics for tests. Record the starting commit, evidence, unchecked conditions and decision in docs/work-plan.md. If no job is ready, report the missing evidence without starting a speculative feature.

For code changes run the affected tests first, then the project checks in CLAUDE.md. Use the existing Reels chain test for save and grading regressions. Keep unrelated experiments out of the same change.
