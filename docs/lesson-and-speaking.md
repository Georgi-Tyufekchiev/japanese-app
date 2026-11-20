# The lesson page (2.15.0, built) and speaking (3.0, planned)

Planned 18 November 2026; the lesson page was built on 19 November 2026 (section 2, as built). Status is kept in
`docs/work-plan.md`; when Part B is built, its section becomes "as built" text and the step list goes.

## 1. Why

1. **The weekly lesson was spread across the app.** For a Minna no Nihongo lesson the grammar was in Words → Grammar (now the Lessons tab), the
   verbs and adjectives in the cumulative `MNN · …` lists, the kanji on the Kanji tab. The lesson page answers "what is
   in lesson 12, and how ready am I for it?" (the learner's course is Minna no Nihongo I itself).
2. **Speaking is never practised.** Pitch accent is shown (`utils/pitch.ts`, `components/PitchAccent.tsx`, Kanjium's
   `words.pitch`), but it is never tested, and the learner's own voice is never used.

The learner's choices (18 November 2026):
- Both parts, the lesson page first.
- Pitch-drill results are **stored** (a new log, backup v16, merged in sync; v15 went to the lesson notes, 2.3).
- Answering cards aloud is in, **behind a device spike**: Apple's on-device recognition must work for Japanese
  without the network.

Steps are handed one at a time to a subagent, one commit per step, each with a model and effort. There are no agent
Chrome runs.

## 2. Part A: the lesson page, KanjiApp 2.15.0 (as built)

**The question this page answers:** what is in lesson N, and how ready am I for it? Steps A1 (`d57d0f3`), A2
(`5c338d7`), A3 (docs).

### 2.1 Pure logic and service

- **`utils/lessonPage.ts` (pure, shared).** `lessonContent` gathers the lesson's preset words and expressions
  (`COURSE_PRESETS`), its patterns (`lessonPatterns`) and the kanji of those words (`extractKanji`; kanji outside Jōyō / Jinmeiyō are
  left out). `lessonSummary` is the line at the top ("9 of 14 words known · 3 kanji started · 4 patterns"): the kanji
  part counts the kanji shown (started ones) and is left out when there are none.
  `lessonListName` gives the destination list, "MNN N · words".
- **`getLessonPage(lesson)` in `services/db/lesson.ts`.** Resolves all entries with one `findWordsFor`; word knowledge
  from `getWordKnowledge` (one statement); the kanji of the words from `getKanjiSummaries`, **kept only when the learner
  has started them** (a `writing_progress` row; names from `leitnerName`, never "New" here). `counts.kanjiTotal` is how
  many kanji the words have in all, started or not: the screen uses it to say there are some to come, the summary doesn't
  show it. Lines come from `getLessonLines(patterns, n)`: the learner's notes lines first (the grammar examples of the lesson's notes, 2.3, in the notes' order, no English; source `'notes'`), then the learner's saved lines, then corpus examples
  (`LESSON_SAVED_LINES_PER_PATTERN`, `LESSON_CORPUS_LINES_PER_PATTERN`), for all patterns at once
  (`getPatternLines`, `services/db/grammar.ts`), no sentence twice; `getLessonPage(n, preset, { lines: false })` leaves them out. The words
  of the lesson's linked list. `getLessonKanjiLiterals` gives the kanji of all the words (started or not); writing adds
  the started filter.
- **Why it was slow, and what changed (19 November 2026).** The words cost nothing (one statement per kind, never one per
  word). Each pattern ran its own corpus search (a `LIKE` scan of the 57,000 sentences per text to look for, and the
  counter patterns list 50 to 100 texts), then its own breakdown of up to 60 sentences, so lesson 11 (5 patterns) took
  54 statements and about 1.8 s on node, 1 s of it the scans. Now: all patterns' candidates in one `UNION ALL`
  statement; a pattern with six or more texts first tests a few characters every text contains
  (`utils/corpusPrefilter.ts`, a necessary condition, so the same rows come out, about 4 times faster); one breakdown
  batch and one look at what the learner knows for the whole lesson; the candidates are kept per database
  (`clearCorpusCandidates`), so stepping back to a lesson doesn't scan again; and the screen shows everything but the
  lines first. Lesson 11 cold: 12 statements, about 0.9 s (`getLessonPage (lesson 11)` in
  `services/db/__testSupport__/budgetPaths.js`, budgeted in `dbBudget.integration.test.js`). The lines are the same;
  only the order of tied rare "alternatives" inside a piece can differ, because the dictionary query now serves a bigger batch.
- **The linked list.** The `grammar` setting holds `lessonLists`: lesson → list **name** (sync matches lists by name,
  case ignored). Saved only after a word table was added into a list successfully. No migration; it travels in backups
  and sync like the other settings. Without an entry (a merged partial backup carries lists and lines, never the `grammar`
  setting) the page falls back to the list named `lessonListName(n)`, case ignored.
- The presets hold only verbs, adjectives and expressions; a lesson's nouns come from its linked list (the photo
  import). A lesson without presets (49, say) still shows its patterns and the add button.
- Tests: `utils/__tests__/lessonPage.test.ts`, `services/db/__tests__/lesson.integration.test.js`.

### 2.2 The screen and its entry points

- **`app/(tabs)/lessons/[n].tsx`** (the old `/words/lesson/[n]` redirects), `Section`s with no boxes: the 第N課 title and summary line; two actions;
  Grammar (the refresher points, a tap opens `GrammarSheet`; from `LESSON_GRAMMAR_COMPACT_AT` (4) patterns on, the
  patterns alone, their points behind "Show the points"); Words (`WordListRow`, known state, adjectives in full
  form; in collapsible groups, `lessonWordGroups` in `utils/lessonPage.ts`, `LessonGroup` in `components/lesson/`: "From
  your notes" first, then Nouns, Verbs, Adjectives, Adverbs, Expressions by `wordKind` (the preset's expressions stay
  Expressions), each header with its count and how many are still to learn; only one open at first,
  `initiallyOpenWordGroup`: the notes words, else the first group with a word to learn); Kanji (the started kanji of the words, status names, linking to the kanji page; when the words have kanji but
  none is started, a quiet line says they appear as you start them; no section when the words have none); Lines (in groups, `lessonLineGroups`: the notes lines lead, under "From your notes", then one group per pattern in the lesson's order, saved lines (labelled) before corpus sentences, `LESSON_LINES_SHOWN` (2) of each then "Show all N"; a tap opens the breakdown of the line, like every other line: a notes line is not a saved line; no English slot; loaded
  after the rest, once per lesson visit, with a small spinner meanwhile); "Add the lesson's word table"; ‹ › between lessons.
  What is opened is kept per lesson while the screen is open, never stored.
- **Review these words** opens `app/drills/words.tsx?lesson=N` (Meanings / English to Japanese / Forms over the whole
  lesson, no count sheet).
- **Practise writing** opens `/session?source=lesson:N`: `WritingSource` kind `'lesson'` (`types/review.ts`),
  `sourceClause` in `services/db/writing.ts`. It follows the page: only the started kanji of the lesson's words, so due
  ones are reviewed, the others practised, and no new kanji are introduced (the button shows only when the page lists some).
  Not started kanji come in through the kanji page or a list, not from a lesson whose book doesn't teach them (the learner's
  choice, 19 November 2026).
- **Add the lesson's word table** opens `photo-words.tsx` with the lesson and the destination "MNN N · words"
  (changeable); the link is then kept in `lessonLists`.
- **Entry points:** Today's **Your lesson** block (`components/today/LessonBlock.tsx`: the lesson's title and summary line
  from `getLessonSummary`, the same counts and line as the page in 6 statements with no page built, with Review these
  words and Practise writing, the row opening the page); the Lessons tab (`app/(tabs)/lessons/index.tsx`: **Open lesson
  N** for the learner's lesson, the 1-50 grid for any other, ‹ › to browse); and a lesson row on the Words → Lists
  page. The tab is built as `docs/navigation-redesign.md` 3.1 describes.

### 2.3 Lesson notes (19 November 2026)

The learner's own Minna no Nihongo notes for 12 lessons (a word table with one example per word, expressions, and
grammar examples without translations) are **lesson content kept in user.db**, imported once by merging a file; no app
build per lesson. The learner's choices:
- **No lists are made**, so no list holds words of a lesson not yet reached; the learner keeps adding words to their
  own lists with the photo import. A lesson's notes show only on its own page.
- **Notes are never the learner's own words or lines:** not in word knowledge, `pickExampleWord`'s own words, drills,
  flashcards, My words or Saved lines. The one exception is the lesson's **Review these words**
  (`drills/words?lesson=N`, which takes the page's words), which includes them.

How it is built:
- **Storage:** user.db `lesson_notes` (migration 21): preset id (`'mnn1'`), lesson, a stable key (`lessonNoteKey`,
  `utils/lessonNotes.ts`: the kind and an FNV-1a hash of the text), kind `word` (a JMdict word id, the text as written
  in the notes, and the table's `example`) or `line` (Japanese in bracket syntax), position, `updated_at`. Read by
  `services/db/lessonNotes.ts` only: `getLessonNotes` (words joined to the dictionary and lines, one statement) and
  `getLessonNoteLines`. A word this dictionary lacks keeps its row and is left off the page.
- **Backup v15:** an optional `lessonNotes` section (v1–v14 still import). `mergeSnapshots` keeps the newer of each
  note by preset, lesson and key; a note is taken away by a tombstone (`lessonNote`, `tombstoneKey(preset, lesson,
  key)`) in a later file, since nothing in the app deletes notes. A partial backup holding only `lessonNotes` (and the
  required empty sections) merges through Settings → Merge a backup file and changes nothing else; merging it twice
  changes nothing. (Restore would replace everything with it: merge, never restore.)
- **The page** (`getLessonPage`): words are the preset's, then the notes' (source `'notes'`), then the linked list's,
  each word once; a notes word's `example` goes with it whatever its source and shows under it in the Words section,
  one quiet line, a tap opening the breakdown of the example as written (the notes' word spacing helps the breakdown
  of kana-only lines). The kanji rule is unchanged: the started kanji of all those words (also for Practise writing,
  `getLessonKanjiLiterals`). Lines: the notes' grammar examples first, then the pattern and corpus lines; a notes line
  opens its breakdown. The notes cost the page one statement (it replaced the saved-lines query of the first version,
  which kept notes as saved lines with `source_ref` "MNN N · notes").
- **The file** is made on the PC from the learner's notes by a private generator (outside the repo): 12 lessons,
  about 45 words (nearly all with a table example) and 20 lines each. About 1 in 13 of the word-table examples has a piece the
  breakdown can't explain (mostly kana-only lines, a full-width digit or Latin letters); they are kept, since the text
  shown is what matters.
- Tests: `lesson.integration.test.js` (made-up notes merged from a partial file: words, examples, lines, nothing else
  changes, a tombstone), `backupRoundTrip.integration.test.js`, `sync.integration.test.js`, `backupFormat.test.ts`.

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
- **Backup v16:** `pitchLog` in `services/db/backupFormat.ts` (v1–v15 still import), following `dailyResults` in v14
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
- **Docs:** CLAUDE.md items 6 (the drill), 14 (backup v16) and 16 (microphone and recognition); `docs/work-plan.md`;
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
