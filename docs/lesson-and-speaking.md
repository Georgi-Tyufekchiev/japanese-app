# The lesson page (2.15.0, built); speaking (3.0) moved to `speaking.md`

Planned 18 November 2026; the lesson page was built on 19 November 2026 (section 2, as built). Speaking (Part B) is
now its own concept, `docs/speaking.md` (20 November 2026). Status is kept in `docs/work-plan.md`.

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
  left out). `lessonSummary` words the counts ("9 of 14 words known · 3 kanji started · 4 patterns"): the kanji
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

- **The page** is `components/lesson/LessonBody.tsx`, drawn by the Lessons tab (`app/(tabs)/lessons/index.tsx`) and by
  **`app/(tabs)/lessons/[n].tsx`** (the old `/words/lesson/[n]` redirects). It is segmented (the learner's choice: one
  long scroll was too long). The head (`LessonHead`: "Lesson N ⌄", the lesson's heading and drawing, "Set as my lesson"
  on another lesson) scrolls away; under it a `SegmentedControl` with four parts, Grammar · Words · Kanji · Lines
  (`LESSON_PAGE_PARTS`), sticks to the top (`stickyHeaderIndices`, opaque). One part shows at a time; the part is the
  route's `?part=` (`lessonPagePart`: `grammar` by default and for anything unknown), so changing lesson keeps it and a
  link can open one. Choosing a part while scrolled past the control brings the control to the top. "Lesson N ⌄" opens
  `LessonChooser`: ‹ › and every lesson.
  - **Grammar** (`GrammarPart`): the patterns, numbered, Japanese over English; a tap opens `GrammarSheet`. Then
    **Practise grammar** (or "Review lessons 1–N" past the workbook with no sentence drill) with Practice options beside
    it. A lesson with no patterns says so and links to Reference.
  - **Words** (`WordsPart`): "N of M known", **Review words**, and English to Japanese and Forms (small, outline, when a
    word conjugates; nouns, pronouns and の-adjectives count); then the words (`WordListRow`, known state, adjectives in
    full form) in open groups by kind, `lessonWordGroups` in `utils/lessonPage.ts`: Nouns, Verbs, Adjectives, Adverbs,
    Expressions by `wordKind` (the preset's expressions stay Expressions), each title with its count and how many are
    still to learn. The notes words go into their kind like the rest, their example line under them (a tap opens its
    breakdown). Then the words the dictionary lacks, **Add words from a photo** ("Add the lesson's word table" before a
    list is linked) and "Also from your list".
  - **Kanji** (`KanjiPart`): **Practise writing** and tiles of the started kanji of the words with their status,
    opening the kanji page; when the words have kanji but none is started, a quiet line says they appear as you start them.
  - **Lines** (`LinesPart`): in groups, `lessonLineGroups`: the notes lines lead, under "From your notes", then "In your
    songs" (songs.md 13.9), then one group per pattern in the lesson's order, saved lines (labelled) before corpus
    sentences, `LESSON_LINES_SHOWN` (2) of each then "Show all N"; a tap opens the line's breakdown (a notes line is not
    a saved line; no English slot); loaded after the rest, with a small spinner meanwhile.

  Each part with nothing in it says so in one sentence. A line group's "Show all" is kept per lesson while the screen is
  open, never stored.
- **Practise grammar** opens `app/grammar-drill.tsx?lesson=N`. Pick the current workbook lesson, a cumulative or skill round, or the sentence drill when available. Workbook exercises cover lessons 1–12.
- **Review words** opens `app/drills/words.tsx?lesson=N` (Meanings / English to Japanese / Forms over the whole
  lesson, no count sheet).
- **Practise writing** opens `/session?source=lesson:N`: `WritingSource` kind `'lesson'` (`types/review.ts`),
  `sourceClause` in `services/db/writing.ts`. It follows the page: only the started kanji of the lesson's words, so due
  ones are reviewed, the others practised, and no new kanji are introduced (the button shows only when the page lists some).
  Not started kanji come in through the kanji page or a list, not from a lesson whose book doesn't teach them (the learner's
  choice, 19 November 2026).
- **Add the lesson's word table** opens `photo-words.tsx` with the lesson and the destination "MNN N · words"
  (changeable); the link is then kept in `lessonLists`.
- **Entry points:** the Lessons tab (your lesson; "Lesson N ⌄" for any other); the lesson's name on Today's card, which opens
  the tab; and a lesson row on the Words → Lists page. The tab is built as `docs/navigation-redesign.md` 3.1 describes.

### 2.3 Lesson notes (19 November 2026)

The learner's own Minna no Nihongo notes for 12 lessons (a word table with one example per word, expressions, and
grammar examples without translations) are **lesson content kept in user.db**, imported once by merging a file; no app
build per lesson. The learner's choices:
- **No list is made by the notes themselves**, so no list holds words of a lesson not yet reached. The learner adds
  them with **Add course lists** (Words → Lists, "lessons 1–N", 24 November 2026: the learner's choice): each lesson
  up to N gets its page's words (the preset's, the notes', the list's) in its own list, the one the page links
  ("MNN N · words" unless `lessonLists` names another; `addCourseLists`, `getLessonWordsForList`), so they join My
  words and its flashcards like every list word. The course-wide lists of earlier versions ("MNN · verbs",
  "· adjectives", "· expressions") are left for the learner to delete. A lesson's notes show only on its own page.
  While the page has words the action would still bring into My words (`LessonPage.wordsToAdd`: in neither My words
  nor the lesson's list), its Words part has an **Add to My words** row that opens the same sheet with that lesson
  first and ticked (27 December 2026); no second way in.
- **Notes alone are never the learner's own words or lines:** not in word knowledge, `pickExampleWord`'s own words,
  drills or Saved lines (one exception since 2.21.0: the lesson grammar drill takes up to 8 of the lesson's notes lines
  per session, seeded, for particle items), until Add course lists has put their lesson's words in its list. The lesson's **Review
  words** (`drills/words?lesson=N`, which takes the page's words) includes them.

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

## 3. Part B: speaking, KanjiApp 3.0.0

Moved to `docs/speaking.md` (20 November 2026), which replaces the step list B1–B7 that was here. Since 2.19.0 (30
November 2026) speaking is only cards answered aloud.

## 4. Checks

- **Every step:** `npm test`, `npm run typecheck`, `npx expo lint --max-warnings 0`.
- **Steps that touch the shared database, backup or sync (A1):** also `npm run reader:test`,
  `reader:typecheck` and `reader:lint`, from PowerShell at `C:\japanese-app`.
- **Suites that must keep passing:** `backupRoundTrip`, `sync`, `coursePresets`, `colorContrast`, `textColorGuard`,
  `typeScaleGuard`.
- **On the device (the learner, through `docs/testing-checklist.md`):** the page for the current lesson, a photo
  import into the lesson's list, "Practise writing" for the lesson.
