# The lesson page (2.15.0, built) and speaking (3.0, planned)

Planned 18 November 2026; the lesson page was built on 19 November 2026 (section 2, as built). Status is kept in
`docs/work-plan.md`; when Part B is built, its section becomes "as built" text and the step list goes.

## 1. Why

1. **The weekly lesson was spread across the app.** For a Minna no Nihongo lesson the grammar is in Words → Grammar, the
   verbs and adjectives in the cumulative `MNN · …` lists, the kanji on the Kanji tab. The lesson page answers "what is
   in lesson 12, and how ready am I for it?" (the learner's course is Minna no Nihongo I itself).
2. **Speaking is never practised.** Pitch accent is shown (`utils/pitch.ts`, `components/PitchAccent.tsx`, Kanjium's
   `words.pitch`), but it is never tested, and the learner's own voice is never used.

The learner's choices (18 November 2026):
- Both parts, the lesson page first.
- Pitch-drill results are **stored** (a new log, backup v15, merged in sync).
- Answering cards aloud is in, **behind a device spike**: Apple's on-device recognition must work for Japanese
  without the network.

Steps are handed one at a time to a subagent, one commit per step, each with a model and effort. There are no agent
Chrome runs.

## 2. Part A: the lesson page, KanjiApp 2.15.0 (as built)

**The question this page answers:** what is in lesson N, and how ready am I for it? Steps A1 (`d57d0f3`), A2
(`5c338d7`), A3 (docs).

### 2.1 Pure logic and service

- **`utils/lessonPage.ts` (pure, shared).** `lessonContent` gathers the lesson's preset words and expressions
  (`COURSE_PRESETS`), its patterns (`lessonPatterns`) and its kanji (`extractKanji`; kanji outside Jōyō / Jinmeiyō are
  left out). `lessonSummary` is the line at the top ("9 of 14 words known · 3 of 5 kanji started · 4 patterns").
  `lessonListName` gives the destination list, "MNN N · words".
- **`getLessonPage(lesson)` in `services/db/lesson.ts`.** Resolves entries with `findWordsFor`; word knowledge from
  `getWordKnowledge`; kanji status from `writing_progress` (no row = New, names from `leitnerName`); lines with the
  lesson's patterns, the learner's saved lines first, then corpus examples (`LESSON_SAVED_LINES_PER_PATTERN`,
  `LESSON_CORPUS_LINES_PER_PATTERN`); the words of the lesson's linked list. `getLessonKanjiLiterals` feeds writing.
- **The linked list.** The `grammar` setting holds `lessonLists`: lesson → list **name** (sync matches lists by name,
  case ignored). Saved only after a word table was added into a list successfully. No migration; it travels in backups
  and sync like the other settings.
- The presets hold only verbs, adjectives and expressions; a lesson's nouns come from its linked list (the photo
  import). A lesson without presets (49, say) still shows its patterns and the add button.
- Tests: `utils/__tests__/lessonPage.test.ts`, `services/db/__tests__/lesson.integration.test.js`.

### 2.2 The screen and its entry points

- **`app/(tabs)/words/lesson/[n].tsx`**, `Section`s with no boxes: the 第N課 title and summary line; two actions;
  Grammar (the refresher points, a tap opens `GrammarSheet`); Words (`WordListRow`, known state, adjectives in full
  form); Kanji (status names, linking to the kanji page); Lines; "Add the lesson's word table"; ‹ › between lessons.
- **Review these words** opens `app/drills/words.tsx?lesson=N` (Meanings / English to Japanese / Forms over the whole
  lesson, no count sheet).
- **Practise writing** opens `/session?source=lesson:N`: `WritingSource` kind `'lesson'` (`types/review.ts`),
  `sourceClause` in `services/db/writing.ts`. Like a list, it includes kanji not started yet.
- **Add the lesson's word table** opens `photo-words.tsx` with the lesson and the destination "MNN N · words"
  (changeable); the link is then kept in `lessonLists`.
- **Entry points:** Words → Grammar ("Lesson N page" under the lesson card, following the lesson shown) and a row on
  the Lists page. Today is unchanged: it answers "what do I do now".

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
