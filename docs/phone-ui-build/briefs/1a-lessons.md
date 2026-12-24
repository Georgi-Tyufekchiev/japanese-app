# 1A. Lessons landing, chapter page, chooser, Reference (plan section 3, steps 1, 2, 7)
Files you own: app/(tabs)/lessons/index.tsx, app/(tabs)/lessons/[n].tsx, NEW app/(tabs)/lessons/reference.tsx (+ its Stack.Screen in lessons/_layout.tsx and
nothing else in that file), app/(tabs)/lessons/grammar/level/[level].tsx, components/lesson/* (motifs exist: `LessonMotif`), new helpers under utils/ for this.
Ready for you: utils/patternHeadings.ts (`patternHeading(pattern)` -> { japanese: ruby|null, english }) and utils/lessonHeadings.ts (`lessonHeading(n)`, `lessonBook(n)`). Use them everywhere a pattern
or a lesson is titled; never stripRuby a visible title.
Targets: preview.png (Lessons), proto/lesson.png, lwords, lkanji, llines, course, ref.

1. ONE reusable `LessonBody` (components/lesson/LessonBody.tsx, split into parts per tab: GrammarPart, WordsPart, KanjiPart, LinesPart; no 700-line file) rendered by both `index` (the tab root, the learner's
   current lesson, right away; no "Open lesson" step) and `[n]` (deep links, pushes from Lists/Today etc.; native Back). Keep every load/refresh/focus/cancel/stale behaviour of today's [n].tsx: page first, lines
   later, song lines only when Lines opens, dimmed previous page while stepping, scroll reset per lesson, "Show all" state per lesson, `?part=` param.
2. Head: text button "Lesson 11 ⌄" (indigoText 600, opens the chooser), h2 `TextStyles.title` heading (`lessonHeading`; when null: the selector line says the volume "Minna no Nihongo I ⌄" and the heading is "Lesson 13", so
   the number shows once), `LessonMotif` 88 at the right, hidden when there is none, at 320 wide shrink it to ~64, and drop it at large accessibility text before text is squeezed. No 第N課, no summary line,
   no step arrows on the page. Beneath, only when this is not the learner's lesson: a plain "Set as my lesson" link.
3. State: current lesson (settings) and previewed lesson are distinct. Browsing on the root only changes what is shown; only "Set as my lesson" writes. Nothing is shown before settings load. No lesson chosen: preview 1 with the link.
   Leaving the tab and coming back keeps the previewed lesson, part and scroll while mounted. Drill/word/kanji/session links use the lesson on screen.
4. Chooser: BottomSheet "Lessons": previous/next at the top for stepping, then the 50 lessons as rows grouped "Minna no Nihongo I" / "II" (SectionList or FlatList; opens scrolled to the shown lesson), each
   "Lesson 11" + its heading if any, "My lesson" as the right value on the learner's one, the shown one in soft selection. On the root it switches the preview; on [n] it does router.setParams.
5. Tabs: SegmentedControl Grammar · Words · Kanji · Lines. It may stay sticky as today.
6. Grammar: BilingualRow list, numbered 01.. (serif numeral), Japanese then ONE English line. No bullets, no concatenated meanings, no "Not yet" tint: a lesson after the learner's needs no mark on every row.
   Tap opens GrammarSheet. Below: ActionBar-like row in the page: `Practise grammar` primary + square soft icon button (SlidersHorizontal, label "Practice options"). Primary pushes
   /grammar-drill with { lesson, mode: 'start' } (starts the right round at once), options pushes { lesson } (menu as today). Show the primary only when the drill has something for that lesson: getGrammarDrillReady /
   workbook bank; for a chapter past the workbook without a sentence drill label it "Review lessons 1–12". No patterns: one short line plus a link to Reference.
   At 390x844 the five rows of lesson 11 and the action must fit or be reachable with a short scroll and clear the tab bar.
7. Words: heading "26 of 45 known" (real counts), groups by kind as now with WordListRow, primary "Review words" at the end of the first screenful is NOT needed: put it directly under the heading row as the primary; English to Japanese
   and Forms as soft/plain secondary. Keep notes examples, missing words, photo add, list source line.
8. Kanji: "12 started" heading, a 3-column grid of glyph tiles like the prototype (surface fill, no border, glyph 40, first meaning, status name small), `Practise writing` primary with today's params.
9. Lines: groups as now (notes, your songs, per pattern), headings with ruby, source labels kept, hairlines between.
10. Header right on the root: "Reference" text button with an icon (BookMarked or nearest), opens /lessons/reference.
11. reference.tsx: SearchField "Pattern or meaning" over all patterns (Japanese, readings with and without 〜, romaji only if a helper exists, English, points; filter while typing; query kept on return), then when empty: "Lesson N" rows of the learner's
    lesson, "Topics" (the 8 REFERENCE_PAGES as rows with their Japanese examples), "By level" (N5 / N4 / N3 / Not in the book, value "62 patterns"). Results: BilingualRow + "Lesson 9" or level at the right; tap opens the pattern page in the
    stack. No match: one line + Clear. All today's destinations of the old hub must be reachable from here. Update utils/__tests__/routes tests and anything that linked to the hub for grammar/reference
    (e.g. redirects in app/(tabs)/words/grammar/index.tsx should now land on /lessons/reference; you may edit that one file).
12. level/[level].tsx: virtualised BilingualRow list grouped as now.
Tests: unit tests for the pure decisions (what the primary action does per lesson, search matching, current vs preview), plus a render test of the root: no lesson chosen; browse 12 then back to 11 without writing settings; Set as my lesson writes once.
Existing focused suites: 'lessonPage|routes|referenceLesson|referenceLinks|patternHeadings|lessonHeadings|navTargets'.
