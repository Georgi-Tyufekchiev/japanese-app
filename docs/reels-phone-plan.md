# Reels phone validation and follow-up plans

See [the remaining iPhone plans](reels-roadmap.md) for dependencies, acceptance criteria and the four U3 options.

Run U2 on the installed app independently of the dictionary upgrade. Leave the upgrade portion of V1 pending until the owner provides the new build. Record observations only after seeing them on device. Keep learner songs and timings private. Log the app version, device and iOS version, test data state, and any skipped step in the handoff.

## V1 · Existing and upgraded learner data

**Purpose.** Check the rebuilt dictionary in an installed app and the existing Reels interactions that need touch, audio or VoiceOver. Use the Reels items in [testing-checklist.md](testing-checklist.md) as the checklist of record.

1. Record the installed build and current dictionary version. Start with a copy of the pre-upgrade app data. Install the build with the rebuilt dictionary and open the app. Confirm it finishes opening and that existing saved words and songs remain.
2. Open one song imported before the update. Confirm its saved timing still opens the intended line and the words are tappable. Play an old song and a newly imported song for comparison.
3. On a new song, tap an ambiguous word such as いれたら in このままいれたら. Confirm the panel says “Which word?”, saving waits for a choice, and the selected ID is what gets saved. Double tap to open the panel. Use Save all and Undo, checking Undo removes only the newly added words.
4. Check an unresolved word such as いる or きり. It may show a meaning, but it must not become a quiz question. Answer a quiz incorrectly and retry. Confirm a skipped word does not count toward the streak.
5. Check a line ending in 〜たい, 〜ている or ない. The cue names the ending, opens Breakdown when tapped, and does not recur. Check the EN switch on lines with and without English.
6. Use VoiceOver for the ambiguous-word choices and the dimmed EN control. Confirm the choices include their meanings and the control announces “No English for this line.”

**Accept when** the old song retains its timing and word actions, all ambiguity and save behavior matches the checklist, and the quiz, streak, cue and VoiceOver results are recorded. Any Japanese meaning or reading dispute goes to the builder for source review. The learner reports behavior, not linguistic correctness.

**Handoff** record build and device, dictionary upgrade outcome, old/new song comparison, each interaction result, and any defect with the line and steps to reproduce. If an upgrade fails or history changes, stop and preserve the original data copy for diagnosis.

## U2 · First five minutes on iPhone

**Purpose.** Validate the first-run and returning learner path implemented in the album picker and Reels cues.

1. On a fresh install or an account with no songs, open Songs and enter Reels. Confirm the album picker appears and offers “Add a song.” Choose an album. Also check the “Add a song” route if a suitable song is available.
2. Cancel the picker and retry. Confirm cancel returns to a usable screen and retry opens the picker again. Add a song and play a line.
3. Tap a word, save it and replay the line. Confirm the line remains available and word actions do not interrupt replay.
4. Check the first-time prompts for “Tap a word,” “Tap twice to save,” and “Hear it again.” Each should appear once, stay clear of the lyric and video controls, and not prevent double tap. With a verified 〜たい, 〜ている or ない meaning, check that its cue names the ending, opens Breakdown and does not recur.
5. For a returning learner with saved words, expect only the ending cue if still unseen. Repeat a chorus and check the pips labelled “Met.” Answer the latest word question incorrectly and retry. Confirm “Recognised” appears only after a correct first try. Open the word panel and My words, then close and reopen the app to check the state persists.

**Accept when** a new learner can choose a song, act on a word and replay without losing the line. The four cues occur once, “Met” and “Recognised” reflect their distinct criteria, and the persisted state agrees after reopen.

**Handoff** record whether the data was fresh or returning, an anonymous fixture label, picker cancel/retry behavior, cue order and placement, and the exact point of any interruption or lost state. This is a separate first-run result from V1's upgrade check.

## P2 · Measure before optimizing

**Purpose.** Find whether Reels startup is limited by loading readable text or waiting for the first audio. `loadBoot` in `components/songs/reels/reelsBoot.ts` loads songs, knowledge, translations, cue state and quiz history before creating the first session. Measure those stages only as needed to explain a slow result. Do not collect timings outside the device or add persistent analytics.

1. Choose one supported iPhone and one build. Prepare repeatable local states with one song, ten songs and all 74 learner songs. Keep song data, dictionary, network condition and device power mode fixed within each comparison.
2. Define “tap” as the touch that opens Reels. Define “first readable card” as the first fully rendered Japanese line that can be acted on. Define “first audio” as the first audible playback after the learner requests it. Record these two intervals separately. Also note time to video if it delays either result.
3. At each size, test a single song and the mixed feed. For each mode record three cold runs and three warm reopens. Restore the same pre-refresh fixture for each cold run. Record an upgrade separately if it cannot be repeated. Keep the same start screen and opening action. Record all runs and identify the slowest stage. Do not mix first-time refresh costs with warm startup. Avoid switching songs or importing data between runs.
4. If a slow interval is unexplained, add temporary local stage timing around the relevant boot operations, then rebuild and repeat the same cases. Remove diagnostic timing before shipping. Keep the raw notes local.
5. Compare the slowest stage across one, ten and 74 songs. If loading old imports dominates, inspect the staged refresh path and verify refreshed lines, word IDs and timing before considering caching. If video dominates, preserve the readable card and replay controls while video loads. If database or translation reads dominate, identify which read scales with feed size before changing its batching.
6. Make one targeted change only after a bottleneck is measured. Repeat the same conditions and compare the affected interval. Check that answers use current word data, saved timing still opens the right line, and recent-card history is retained.

**Accept an optimization when** the measured bottleneck improves in the same device conditions, the other interval does not regress materially, and the checks for fresh answers, timing and recent-card history pass. If the slowest stage varies or the change does not improve the limiting interval, record the result and stop without adding cache state.

**Handoff** include device/build, local data-state description, run timings, slowest stage, any temporary instrumentation removed, the one change made, before/after comparison and regression observations. Do not include private song content or export raw learner data.

### What the desktop shows (23 December 2026)

The same boot in Node on the 74 songs, medians of three runs. These are not phone times; they say where to look first.

| Stage | 1 song | 10 songs | 74 songs |
|---|---|---|---|
| First open after an update: making the stored lines again (`loadReelSong`) | 129 ms | 911 ms | 7,124 ms |
| First open, everything | 151 ms | 951 ms | 7,315 ms |
| Later opens, everything | 17 ms | 55 ms | 256 ms |
| Later opens, SQL statements | 36 | 99 | 547 |

- **After a format or dictionary change** nearly all of the time is breaking the lines down again, in step with their number. All songs are started
  together (`loadListed`) and the first card waits for all of them. Opening one song from the list costs only that song (100 ms, then 8 ms).
- **Later opens** have no single slow stage: `startSession` 71 ms, the glosses 61 ms, the songs 41 ms. Statements grow by 7 per song and the stored lines (4 MB) are read
  twice; what that costs across the phone's bridge is what to measure.
- **Measure on the phone first:** the mixed feed with all songs, once right after an update and three times on reopening. Not measured here: app launch, video, first audio.

## U3 · Select one experiment from phone feedback

**Purpose.** Choose a single follow-up that addresses a problem the learner actually reports after V1 or U2. Do not start with a new mode or run multiple changes together.

1. Summarize the observed friction in the learner’s words and link it to the relevant V1 or U2 step. Separate a usability problem from a language or data issue.
2. Select one experiment from the existing options in [reels-next.md](reels-next.md), choosing between saving a line without adding vocabulary to review, ranking song choices by known words and lesson reach, or providing a listening-only session. Choose only the option that directly matches the observation.
3. Before implementation, inspect the existing save, sync and player paths named in that option. Write the smallest prototype scope and one observable success measure. Preserve the current default flow as the comparison condition.
4. Try the prototype with the same learner task that exposed the problem. Record completion, confusion and any lost words, timing or history. Keep invented test lines for language checks and seek a second example outside development fixtures if parser behavior changes.
5. Keep or discard the experiment based on the observed measure and regression checks. Record the decision before proposing another experiment.

**Accept when** one real phone observation motivates the choice, the comparison uses the same task, and the result includes a keep/discard decision with evidence. If no recurring friction is observed, defer U3 and record that no experiment was selected.

**Handoff** include the motivating observation, chosen experiment, comparison measure, data and sync paths inspected, learner result, regressions checked and next decision. Do not present an untried idea as a validated result.
