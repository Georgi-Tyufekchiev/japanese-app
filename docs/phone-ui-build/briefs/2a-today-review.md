# 2A. Today and Review (plan section 4.2)
Own: app/(tabs)/index.tsx, components/TodayCard.tsx, components/today/*, app/(tabs)/review/index.tsx, components/review/*, and Today's header right in app/(tabs)/_layout.tsx (only that option), components/__tests__/ofTheDay.test.tsx.
Targets: preview.png Today and Review.
TODAY, top to bottom:
1. Header right: "N days" with the Flame/Footprints icon in amber text -> /journey (label "Study streak: N days"). Settings stays in the menu drawer (and must be reachable from Today: check the drawer has it).
2. Picture band, full-bleed, ~132 high: the Hiroshige print of the station Tama last reached (utils/journey, assets/prints PRINTS; no journey yet: station 0, 日本橋, home). NEVER a station not earned yet. cover fit,
   labelled for VoiceOver with the print's title + "by Hiroshige", tap opens the journey (or that postcard when earned). Fixed height so nothing shifts while loading. This is the screen's one lively moment.
3. Greeting row: Japanese greeting 28 Mincho + English 14 under; at the right Tama's small scene (existing components: Tama/TamaWithYuki/TamaRow art) opening the journey, with its status line kept as text where it already exists;
   earned gifts (sensu, furin, daruma) stay but quiet. Finished day: "all done" wording as now.
4. "101 to review" (TextStyles.sectionTitle size up, left) and "About 37 min" right; then the one primary "Start studying" (same startStudy order). One quiet line under it only when there is something: "12 done · 5 practised · 8 more tomorrow".
   The queue breakdown (Writing/Kanji/My words) leaves Today: it is on Review. The day's progress: a 3 pt track in the same group, only when dayTotal > 0. Zero left: the real completion state (全部できた！ N reviews) or "Nothing due yet" + Open Review.
5. "Your lesson": row "Counting & time" / "Lesson 11 · 26 of 45 words known" -> /lessons (the Lessons root shows the current lesson). Uses getLessonSummary/getLessonPage counts, loaded after the plan, never blocking; heading from utils/lessonHeadings.ts, else "Lesson 13". No lesson chosen: "Choose your lesson" row.
6. "Kanji of the day" (glyph 40 Mincho, meanings, readings, chevron) with the source chooser as a plain text action at the right of the title; level/status as plain meta text, not chips. "Sentence of the day", "Lyric" as in OfTheDay on the page with ruby, translation line, audio, taps on words kept.
7. Tricky kanji row, backup reminder row with its action.
REVIEW: "101" numeral + "to review", "About 37 minutes"; "Study queues": Writing / Kanji / My words as ListRows (detail "40 due · 1 new", value 41, chevron; whole row starts that queue; done -> check + "Done", tap starts practice as today). Writing's source filter sits directly under/with
Writing. "Extra practice": Choose a drill (PracticeSheet), Tricky kanji, keeps slipping (SlippingStrip content), Study history -> /stats. Header right: sliders icon -> review settings. ReviewSettingsSheet/PracticeSheet/ReviewSheet: same sheet look, SettingRow rows, one primary.
The total must be computed by ONE shared helper used by both Today and Review; test it (equal sums, zero, limits). Focused: 'ofTheDay|today|review|plan|journey|practiceSheet|practiceChoice'.
