# 1B. Grammar drill, options, feedback, GrammarSheet (plan section 3, steps 3-6)
Files you own: app/grammar-drill.tsx, components/drills/{WorkbookMenu,WorkbookQuestion,WorkbookScene,GrammarQuestion}.tsx, components/GrammarSheet.tsx, components/GrammarDiagram.tsx only if the sheet needs it, utils/grammarWorkbook.ts (additive
pattern focus only), utils/grammarDrillView.ts, components/__tests__/grammarWorkbookScreen.test.tsx, docs/grammar-drill.md. Use components/DrillSummary.tsx, PracticeHeader, ActionBar, FilledButton as they are (report gaps).
Ready: utils/patternHeadings.ts `patternHeading(pattern)` for every pattern title you show (ruby, never stripRuby).
Targets: proto/question.png, feedback.png, options.png, detail.png; the prototype file itself for behaviour (functions drill, summary, detail, options).

1. Params: `mode` optional, validated: 'start' (the lesson's best round: lesson workbook if it has exercises, else the sentence drill when ready, else mixed review), 'lesson', 'mixed', 'classic', any skill key, or 'pattern' with `pattern=<id>`.
   Unknown/absent/unavailable -> the menu as today. A direct start waits for readiness, shows LoadingView, never flashes the menu, and Close/Done returns to the caller. Put the resolution in a pure, tested function.
   Add a pattern focus to workbookRound (`{ pattern: id }` or `pattern:<id>`): exercises with that patternId within lessons up to the lesson; no change to other focuses' output for a given seed (test that).
2. Options (WorkbookMenu): full-screen page, header Close + "Practice options", plain ListRows: "Workbook": Lesson 11, Mixed review; "Sentence drill" row when ready; "By skill" with "Through lesson 11" at the right; each row's
   right value is the real count ("10 questions"). No hero card. For a lesson past 12: what each row covers is honest ("Lessons 1–12").
3. Question: PracticeHeader; meta line "Lesson 11" left, "Show example" link right; instruction in TextStyles.title; Japanese at 22-24 Mincho directly on the page, no card. Dialogue turns separate: the second line indented behind a
   2 pt left rule like the prototype. Slots: surface fill, 2 pt bottom line, active slot soft selection + indigo line, 44 pt min. Choices: bordered (1 px textSecondary) surface tiles, selected = indigo border + soft fill, 22 Mincho, wrapping, used tiles keep their number.
   Keep: editing any gap, tile swap, Reset, "More than one fits. Choose one.", × for no particle ("× No particle") vs × False / ○ True, example toggle, scenes, passages, cues, double-submit guard, a11y labels, one logged answer per question.
   `Check answer` in ActionBar at the bottom, always reachable; context scrolls.
4. Feedback: the full sentence with the learner's accepted variant or the solution (own correct picks mint, corrected ones indigo), verdict line "Correct" / "2 of 3 correct" / "Check the answer" with an icon and AudioButton, corrections "どんな → どのくらい",
   "Also correct", the reason in body type, "Review the pattern ›" opening GrammarSheet without resetting anything, then Next / Finish. Keep the FeedbackBurst and live region; don't add haptics.
5. GrammarQuestion (sentence drill): same layout and pieces; single-tap answering, AI mark ✦, hint, furigana and question semantics unchanged.
6. Finish: DrillSummary with score, one stamp, missed patterns as rows (open their page as today), Retry missed primary, Done; Another round and Other ways to practise as links. Retry replaces the round (state reset), and going menu -> close never
   resurfaces stale feedback. No new FSRS effects.
7. GrammarSheet: title = patternHeading japanese (with ruby in the sheet body as jpLead if BottomSheet's title can't hold ruby; the sheet's plain title then is the lesson/level place line, not a duplicate), English meaning line; example 22 with its AudioButton reserved before the text wraps,
   translation under it; hairline; "How it works": formation; then the points as separate short lines (for ぐらい / ごろ the duration and clock examples end up on separate lines); diagram; every note/point that is shown today; link "All notes and examples" to the full page; reference link.
   When `links` and the workbook has exercises for this pattern up to its lesson: primary "Practise this pattern" (pushes /grammar-drill mode=pattern from onDismiss, only when not already in a session). English notes in body type, never Mincho. Content must scroll within the sheet with the last line clear of the home bar.
   Its callers (Lessons, breakdown, Reels, cards, WordPage...) must keep working: grep them.
Tests: extend grammarWorkbookScreen (direct start, pattern start, invalid mode -> menu, retry replaces round, sheet open/close keeps picks, 8 formats still answerable) and grammarWorkbook unit tests.
Focused suites: 'grammarWorkbook|grammarDrill|patternHeadings|grammarFurigana'.
Harness walk to screenshot: lesson 11 start -> wrong answer -> feedback -> sheet -> back -> finish -> retry missed; also a build question, a multi-gap dialogue, a scene, a reading, the sentence drill for lesson 20.
