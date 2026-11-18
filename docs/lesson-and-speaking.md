# The lesson page (2.15.0) and speaking (3.0): plan

Planned 18 November 2026. Status is kept in `docs/work-plan.md`; when a part is built, this plan becomes its
"as built" text (or moves into the feature's own doc) and the step list goes.

## 1. Why

KanjiApp covers reading, recognition, writing and English → Japanese cards in depth. Two gaps are left:

1. **The weekly lesson is spread across the app.** For a Minna no Nihongo lesson, the grammar is in Words → Grammar,
   the verbs and adjectives are in the cumulative `MNN · …` lists, the kanji are on the Kanji tab and the saved lines
   are somewhere else. Nothing answers "what is in lesson 12, and how ready am I for it?"
2. **Speaking is never practised.** Pitch accent is shown (`utils/pitch.ts`, `components/PitchAccent.tsx`, Kanjium's
   `words.pitch`), but it is never tested, and the learner's own voice is never used.

The learner's choices (18 November 2026):
- Both parts, the lesson page first.
- Pitch-drill results are **stored** (a new log, backup v15, merged in sync).
- Answering cards aloud is in, **behind a device spike**: Apple's on-device recognition must work for Japanese
  without the network.

How it is run: a managing Fable session hands one step at a time to a subagent, checks it and commits to `main`, one
commit per step. Each step names its model and effort. There are no agent Chrome runs.

## 2. Part A: the lesson page, KanjiApp 2.15.0

**The question this page answers:** what is in lesson N, and how ready am I for it?

### 2.1 A1. Pure logic and service (Sonnet · high)

- **`utils/lessonPage.ts` (pure, shared).**
  - `lessonContent(preset, lesson)`: the lesson's preset words and expressions (`COURSE_PRESETS`,
    `utils/coursePresets.ts`), its patterns (`lessonPatterns`, `utils/grammarPatterns.ts`), and its kanji from those
    words (`extractKanji`, `utils/drills.ts`).
  - `lessonSummary(...)`: the line at the top, for example "9 of 14 words known · 3 of 5 kanji started · 4 patterns".
- **`services/db/lesson.ts`, `getLessonPage(lesson)`.**
  - Resolves entries with `findWordsFor` (export it from `services/db/coursePresets.ts`).
  - Word knowledge from `getWordKnowledge` (`services/db/wordStates.ts`); kanji status from `writing_progress` (no row
    = New, names from `leitnerName`).
  - Lines with the lesson's patterns from `getPatternInSavedLines` / `getPatternExamples` (`services/db/grammar.ts`).
  - The words of the lesson's linked list, if there is one.
- **The linked list per lesson.** The `grammar` setting gains `lessonLists: Record<lesson, listName>`. It stores the
  list's **name**, because sync matches lists by name (`mergeSnapshots`, `services/db/syncMerge.ts`). Validated in
  `getGrammarSettings`. No migration; it travels in backups and sync like the other settings.
- The presets hold only verbs, adjectives and expressions. The nouns are in the learner's `docs/vocabulary/` lists,
  but those are not split by lesson, so a lesson's nouns come from its linked list (the photo import below).
- **Tests:** `utils/__tests__/lessonPage.test.ts`, `services/db/__tests__/lesson.integration.test.js` (one lesson
  against the built dict.db).

### 2.2 A2. The screen and its entry points (Sonnet · high)

- **`app/(tabs)/words/lesson/[n].tsx`**, built from `Section`s with no boxes:
  - The summary line.
  - **Grammar:** the patterns with their refresher points; a tap opens `GrammarSheet`.
  - **Words:** preset words and expressions plus the linked list's words, with their known state. Adjectives use
    `fullForm`.
  - **Kanji:** each kanji with its status name, linking to its page.
  - **Lines:** saved lines and corpus examples that use the lesson's grammar.
  - **Add the lesson's word table:** opens `photo-words.tsx` with the lesson's list as the default destination
    (`MNN 12 · words`, which the learner can change), then remembers it in `lessonLists`.
- **Actions:**
  - "Review these words" opens `app/drills/words.tsx` with a new `lesson=N` source beside `listId`.
  - "Practise writing" opens `app/session.tsx?source=lesson:N`; the writing-source parser and
    `getWritingPracticeQueue` accept `lesson:N`.
  - Sheets start things from `onDismiss`, as usual.
- **Entry points:** Words → Grammar (a "Lesson N page" row for the learner's lesson, and each lesson in the grid) and
  the Lists page (from the course lists). Today is not changed: it answers "what do I do now".
- **UI rules:** as in CLAUDE.md (`Type`, `SectionTitle`, `*Text` shades, never "Box N"); `typeScaleGuard` and
  `textColorGuard` must pass.

### 2.3 A3. Docs and release (Sonnet · medium)

- CLAUDE.md item 12 (a sentence on the lesson page), `docs/work-plan.md` (Built, Releases),
  `docs/testing-checklist.md` (a "Lesson page" block).
- Bump `expo.version` to **2.15.0** in `app.json` and `package.json`. The learner runs the IPA workflow and sideloads.

## 3. Part B: speaking and pitch accent, KanjiApp 3.0.0

### 3.1 B1. Pitch-accent drill with stored results (Opus · medium)

- **Pool:** common words with a `pitch` value and a started reading card (either deck), like the other drills (only
  what the learner has started). Difficulty in the `WORD_POOL` way: Easy 2–3 morae, Normal 4, Hard 5 or more plus
  words with two accents.
- **Question:** the word with が after it, because flat and high-at-the-end words differ only on the particle.
  - Audio through `speakJapanese` (`utils/speech.ts`).
  - The choices are drawn contours (`pitchPattern`) of the accents possible for the word's mora count: the right one
    plus the nearest, at most 4.
  - Any of Kanjium's accents counts as right; all of them are shown after the answer.
- **`pitch_log` table:** id, `word_id`, `answered_at`, `chosen`, `correct`. An append-only migration in
  `services/db/userSchema.ts`; every delete calls `recordDeletion`.
- **Backup v15:** `pitchLog` in `services/db/backupFormat.ts` (v1–v14 still import), following `dailyResults` in v14
  (`services/db/daily.ts`). `mergeSnapshots` combines the logs, keyed by word and time, so it stays commutative and
  idempotent. Onigi Reader shares this code, so the reader checks run too (from PowerShell).
- **Code:** `app/drills/pitch.tsx`, the service in `services/db/drills.ts`, pure helpers in `utils/pitchDrill.ts`;
  a "Pitch accent" `ReviewRow` under Review → More practice.
- **Tests:** the choices (unit), the pool (integration), `sync.integration.test.js` with two devices,
  `backupRoundTrip.integration.test.js`.

### 3.2 B2. Native audio in `modules/kanji-input` (Opus · high)

- **Swift only collects input and gives output; the logic stays in TypeScript:**
  - `recordSamples(maxSeconds)`: an `AVAudioEngine` tap, mono 16 kHz floats, returned base64-encoded.
  - `renderSpeechSamples(text, voice, rate)`: `AVSpeechSynthesizer.write`, so the model voice can be analysed the
    same way.
- **Wrappers** in `services/nativeInput.ts` through `requireOptionalNativeModule`; without the module the shadowing UI
  is hidden.
- **Permission:** a microphone string in `app.json` ("KanjiApp records you only while you shadow a line, and keeps
  nothing"). The `expo-audio` plugin keeps `microphonePermission: false`, because our module does the recording. The
  recording is never saved.

### 3.3 B3. Pitch tracking, pure (Opus · high)

- **`utils/pitchTrack.ts` (shared, no React Native):**
  - YIN pitch estimate and voicing.
  - Semitones relative to the speaker's median, plus smoothing.
  - `contourByMora(samples, morae)`, splitting the voiced stretch by time.
  - `compareContours(learner, model)`, aligned with DTW.
  - The output is high/low per mora: a guide, never Pass/Fail.
- **Tests:** synthetic signals (sine sweeps, steps, silence), deterministic fixtures.
- **Voice check (Settings → Speech):** renders about 40 words through `renderSpeechSamples` and reports how often the
  tracked pattern matches Kanjium. This tells the learner, and us, whether the voice can be trusted for the drill;
  the result is written in this doc.

### 3.4 B4. Shadowing (Sonnet · high)

- "Say it" on a saved line's page and on a word page opens a sheet: the model plays (`renderSpeechSamples`), you
  record, and the two curves are drawn over each other in `react-native-svg` (the model indigo, you sage; never
  vermilion). Replay both, try again.
- Not graded, not logged; honours Reduce Motion.

### 3.5 B5. Spike: on-device Japanese recognition (Opus · medium, with the learner)

- A temporary `recognizeSpeech` in `modules/kanji-input`: `SFSpeechRecognizer` for ja-JP with
  `requiresOnDeviceRecognition`.
- Tried on the iPhone and the iPad **in airplane mode**, with about 20 words and short phrases.
- **Gate:** if it isn't reliable offline, B6 is dropped and the result goes in `docs/work-plan.md` 7.

### 3.6 B6. English → Japanese cards answered aloud (Opus · medium, only if B5 passes)

- A microphone button on the produce card (`components/FlashcardContent.tsx`, `Flashcard.produce`).
- A pure `matchSpokenAnswer(transcript, forms)` in `utils/` checks the transcript against the word's spellings and
  readings (`word_forms`) and its conjugated forms (`utils/conjugation.ts`), after kana normalisation (`utils/kana.ts`).
- It shows "Heard: …" and whether that matches. **The learner still grades the card**, so scheduling is unchanged.
- Adds the speech-recognition permission string.

### 3.7 B7. Stats, shaky words, docs and release (Sonnet · high)

- **"Pitch-shaky" words:** computed from `pitch_log` (`PITCH_SHAKY_MIN_MISSES`, nothing stored), amber like Tricky
  kanji, with a short list.
- **Stats:** drill accuracy over time.
- **Docs:** CLAUDE.md items 6 (the drill), 14 (backup v15) and 16 (microphone and recognition); `docs/work-plan.md`;
  `docs/testing-checklist.md`; this doc rewritten as built (how tracking works, the voice check's result, the
  limits).
- Bump to **3.0.0**. The learner builds the IPA and sideloads.

**Not in 3.0:** the pitch drill and shadowing in Onigi Reader's Study. The shared code (`utils/pitchTrack.ts`, the
drill helpers) makes that a later reader step.

## 4. Checks

- **Every step:** `npm test`, `npm run typecheck`, `npx expo lint --max-warnings 0`.
- **Steps that touch the shared database, backup or sync (A1, B1, B7):** also `npm run reader:test`,
  `reader:typecheck` and `reader:lint`, from PowerShell at `C:\japanese-app`.
- **Suites that must keep passing:** `backupRoundTrip`, `sync`, `coursePresets`, `colorContrast`, `textColorGuard`,
  `typeScaleGuard`.
- **On the device (the learner, through `docs/testing-checklist.md`):**
  - 2.15.0: the page for the current lesson, a photo import into the lesson's list, "Practise writing" for the lesson.
  - 3.0.0: the drill at each difficulty; a restore and a sync carrying `pitch_log`; the microphone prompt; shadowing
    a saved line; the voice check; and, if B5 passed, a card answered aloud in airplane mode.
