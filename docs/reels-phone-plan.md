# Reels phone validation and follow-up plans

See [the remaining iPhone plans](reels-roadmap.md) for dependencies, acceptance criteria and the four U3 options.

Record the build, dictionary version, device, iOS version and anonymous profile for each run. Keep lyrics and raw logs private. Mark each check passed, failed or untested with a reason. No desktop result substitutes for an iPhone observation.

## V1 · Existing and upgraded learner data

**Before upgrade.** On a disposable copy, record saved IDs, list memberships, quiz history, manual offsets and a repeated chorus occurrence. Include an older song, a word already saved and one new word. Preserve the copy before opening the candidate. Prepare separate copies for P2 if first-launch timings matter.

**After D4a clears the candidate.** Install over that profile. Check [the release checklist](testing-checklist.md) and compare the following outcomes after refresh and again on reopen.

| Action | Expected result |
|---|---|
| Open an old song and a new import | Correct lyric and timing marks. Words remain tappable. Offline, stored text and history remain available even if video cannot load. |
| Try a double tap on unresolved いれたら in このままいれたら | “Which word?” opens. Save waits for a choice. VoiceOver reads both choices with meanings. |
| Before choosing, try Save all on a line with a doubtful word, an eligible new word and a previously saved word. Then Undo. | The doubtful word stays out. Only newly added items are undone. |
| Explicitly choose a meaning, save and reopen | Exactly the chosen ID appears in My words. With unchanged title and text, the Words sheet reopens the intended line. Record renamed or edited lines separately because the current lookup depends on both. |
| Compare あとは任せた and 雨のあとは晴れ | The panel and Breakdown show “the rest” and “after” respectively, even with misleading English. |
| Use two eligible words on separate questions | A first-try success earns Recognised. A miss followed by a retry remains a miss until a later first-try success. Check history after reopening. No practice write for an unresolved word. |
| Turn EN on across translated, untranslated and known lines | Unavailable English dims in place and VoiceOver announces “No English for this line”. English returns where available. Check the known-line delay separately. |

Repeat a tap, replay and sheet dismissal with Reduce Motion. Record actual and expected behavior for each failure. Stop upgrade testing on lost data and preserve the original copy for diagnosis.

## U2 · First five minutes on iPhone

**Run A · Uncoached.** Use a fresh profile with an available song. Start timing on entry to Reels. Ask the learner to find a song, understand one line, save one word and hear the line again. End at replay. Record hesitation, accidental saves, requests for help and import wait separately. Avoid demonstrating the controls first.

**Run B · Empty library.** On a separate clean profile, verify “No songs yet” and “Add a song”. With starter albums available, tap “Add albums”, cancel, reopen and import. Without starter albums the individual route must still work. Empty library and fresh cue history are independent conditions.

**Run C · Cue eligibility.** Use controlled fixtures after the uncoached task. Start with no cue counts, no relevant saved words and no quiz history. Only one hint appears at a time. Completing its action retires it immediately. Otherwise the implementation allows up to three displays per cue on this device (`CUE_SHOWS`). Ignore a hint once, reopen and check that its remaining count persists. In separate runs, complete it early and ignore it through the third display. It must stop in both cases. Questions never show cues.

| Cue | Positive check | Negative check |
|---|---|---|
| Tap a word | First line with an identified word | No word, no cue |
| Tap twice to save | After the tap cue retires, a line with a new saveable word | No eligible new word, no save hint |
| Ending | A single familiar grammar row whose Japanese and gloss match, such as 〜たい meaning “want to”. Tap for Breakdown and return to the same line. | A lookalike such as 似てる meaning “resemble”, a future lesson or a compound analysis must skip the ending hint. Another eligible cue may appear. |
| Hear it again | An eligible line with the replay cue still active | Replay completed or display limit reached |

Check the hints remain clear of lyrics and controls. Save and ending cues can be skipped on an ineligible card, so replay can appear before them. Until the tap cue retires, a line without an identified word gets no hint. A completed action may suppress a hint before its first display.

**Run D · Returning learner.** With no valid cue record and either a saved learning word from the loaded songs or prior word quiz history, only an eligible ending hint remains. With valid stored counts, follow those counts instead. Check Met separately from Recognised. See `reelsBoot.ts`, `utils/reelsCues.ts` and `useReelsCues.ts`.

## P2 · Measure before optimizing

Start with the full mixed feed immediately after an update and three warm reopens. If a repeatable delay appears, compare one selected song and the mixed feed at library sizes 1, 10 and 74 where available. Keep the selected song, build, phone, network and power conditions fixed. The single-song route loads just that song.

| Condition | Preparation |
|---|---|
| Refresh | Restore the same pre-refresh fixture for each run. Measure the first open after a dictionary or format change. |
| Cold | Start a new app process with song data already current. |
| Warm | Leave Reels and reopen it in the same process with current data. |

For repeated comparisons use three runs per condition and report median and slowest values. For a one-off upgrade report a single observation. Never pool refresh and ordinary startup. Measure from the same feed-opening tap to the first interactive lyric. For automatic playback time that tap to first audible sound. For manual playback time the play request to sound separately. Exclude time spent deciding to press Play. Record unavailable audio as unavailable.

Use temporary local timings for song refresh, database reads, fitting glosses, session creation and player readiness. Note overlap between concurrent operations. Remove instrumentation before shipping. Follow the [P2 decision rules](reels-roadmap.md) and repeat affected measurements with the same fixtures.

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

Use the [four U3 plans](reels-roadmap.md). Record the obstacle, current behavior and comparison measure before implementation. Match the task to the problem.

| Observed problem | Trial | Check |
|---|---|---|
| Saving a lyric adds unwanted study items | U3A · Bookmark | Find the same occurrence after reopening with no new review item |
| Several abandoned song starts | U3B · Easier song selection | Compare abandoned starts and understanding of the coverage label |
| Quiz interruptions break concentration | U3C · Listening only | Finish the same listening task uninterrupted, then resume study |
| A phrase is too fast to follow or repeat | U3D · Playback practice | Compare manual seeks and verify the clip boundaries |

Test one change at a time. Repeat the original task under comparable conditions and record the result, any regression and the keep or discard decision. A technical fault or incorrect Japanese goes to a focused fix first.
