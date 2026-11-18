# KanjiApp's design fixes, in steps

Status: planned 17 November 2026 (design review of the phone and iPad app, Opus with the ui-ux-pro-max skill);
**rewritten 18 November 2026** as the remaining work after the design pass built on the other PC (`ffb686a`,
`d795ee8`, `7a81f3b`, `161c447`, `8f1b43f`, KanjiApp 2.14.0, IPA not yet built). **K2–K8 done 18 November 2026; next: the learner builds 2.14.0 and looks (K9 = their corrections).** This file is the plan a
session follows: why (1), how the steps are run (2), the learner's choices (3), what the design pass already did (4)
and the steps left (5). Status also in `work-plan.md` 3.

## 1. Why

The foundation is good and stays: the paper-and-ink palette with one meaning per accent, Mincho for kanji, restrained
motion that honours Reduce Motion, labels on nearly every button. The design pass fixed contrast, the type tokens and
the kanji page. K2–K8 then closed what was left: the VoiceOver gaps, the combo badge, a guard for the type scale, and
Today and Review, which had read as a generic boxed dashboard (everything in a `Card`, tinted icon squares, tiles of
equal weight, uppercase section titles). What is left is the learner's look on the IPA. The direction is the PC's brief (`pc-design-review.md` 4.1) on the phone: a page
answers one question, structure without boxes, ink first and colour only where it means something.

## 2. How it is run

A manager hands **one step at a time** to a subagent with the step's model and effort, nothing in parallel, and does
not build itself. The manager runs the checks itself (keeping only the end of the output), reads `git diff --stat`,
writes the status into this file and `work-plan.md` 3, and **commits one step per commit only when the learner says
so**. A new session takes over with: "Manage KanjiApp's design fixes: read docs/phone-redesign.md 2 and 3 and run the
next step in 5."

Prompt for a step: "KanjiApp's design fixes, step K<n>. Read docs/phone-redesign.md 1–4 and your step in 5; follow
CLAUDE.md's UI Design Standards. Do not commit. Report: the files changed, what differs from the plan, the result of
each check, and the screens to look at."

**Rules for every step**

- No migration, backup, sync or settings-format change. No feature changes what it does, except that the combo
  badge goes (K3) and the JLPT rings and the box ladder move (K5).
- Use the shared building blocks (`Type`, `IconSize`, `MaxScale`, `Radius`, `Spacing`, `accentFill`, the `*Text`
  shades, `jlptTextColor` / `leitnerTextColor`, `Section`, `FilledButton`, `BottomSheet`, `SettingRow`, `ReviewRow`).
  No new hex literals.
- Checks: `npm test`, `npm run typecheck`, `npx expo lint --max-warnings 0`. A step that touches
  `constants/colors.ts` or `constants/theme.ts` (shared) also runs `npm run reader:test` and `npm run reader:typecheck`
  **from PowerShell** at `C:\japanese-app` (they fail from Git Bash).
- There is no look tool for the phone. Each step's report lists the screens to look at, for K8's checklist.
- What differs from the plan is written into the step's entry here.

## 3. The learner's choices

| Choice | Picked |
|---|---|
| How steps are checked | Tests, typecheck and lint only; the learner looks at everything once on the IPA (K8) |
| Streak colour | Amber (vermilion stays only for a miss) — built |
| Session rewards | Keep the Stamp, the Feedback burst and the streak; **remove the Combo badge** |
| JLPT rings and the box ladder | To the top of the Kanji tab (18 November 2026: confirmed over the design pass, which kept them on the Dashboard) |
| Writing controls | **Reveal and Pass / Fail stay below the canvas**, where the thumb is (18 November 2026, replacing the planned move above it); the canvas is sized from the measured parts (`useCanvasFit`) so they stay on screen at large text |
| Type scale and chips | What the design pass built: `Type` (xs 12 … display 40, mirrors the reader's `tokens.css`), `MaxScale` (display 1.3, label 1.5), `jlptTextColor` / `leitnerTextColor` / `accentFill` instead of the planned chip functions |

## 4. Already done by the design pass (18 November 2026)

- Text colour: every small coloured text uses its `*Text` shade; fills with a 4.5:1 foreground (`accentFill`);
  `textColorGuard.test.ts` and the pairs in `colorContrast.test.ts`; the box ramp without red (Starting orange).
- `Type`, `IconSize`, `MaxScale`; literals snapped, 12 the floor. Button labels capped at 1.5×.
- `Section`, used on the kanji, word, saved-line, grammar and reference pages; the kanji page led by the kanji.
- Dashboard (now Today, K5): no "Due today" tile, "Kanji started" in the JLPT section, the kanji of the day's source
  chip outside its button, the streak amber and `accessible`.
- Review: no box ladder; Tricky kanji, Keeps slipping and Lists as rows (`ReviewRow`); the Writing tile's source
  chip was reachable through a "Change source" accessibility action (K6 replaced the tile with a row and the action
  with a separate chip button).
- Writing screens sized for large text (`useCanvasFit`); tool toggles show "on" by shape; 44 pt targets.
- Settings' backup actions as rows; vermilion off the breakdown's grammar; version 2.14.0; the checklist's "Design
  pass" block.

## 5. The steps left

In this order. Each entry: the goal, where to look, done when.

- **K2 · VoiceOver** (Sonnet · medium).
  - `BottomSheet`: `onAccessibilityEscape={onClose}` (the two-finger Z closes every sheet).
  - `TodayCard`: the progress track gets `accessibilityRole="progressbar"` with `accessibilityValue` (min, max, now)
    and its label on an element that is read.
  - Sweep `app/` and `components/` for other pressables inside pressables and labels on plain `View`s that are not
    `accessible`; fix them as the design pass did (move the inner button out, or an accessibility action on the
    outer one). The Review Writing tile's action stays.
  - Done when the checks pass; the report lists what the sweep found.
  - **Built 18 November 2026** (not committed). The sweep split four nested rows into a pressable plus sibling
    buttons (`SavedLineRow`, the kanji page's word rows, the breakdown card header, こそあど's pronoun rows) and made
    ten labelled `View`s `accessible` (canvases, the stroke counter, `LeitnerBadge`, `StrokeOrderStrip`, `Hanko`,
    `TamaWithYuki`, a locked postcard, the breakdown's conjugation steps, `ComboBadge`). Differs: tapping the dead
    space beside a split row's buttons no longer opens it; the breakdown header's chevron is now decoration. Left:
    `ExampleBlock` (its pieces are not buttons), the labels on plain `View`s in `compounds.tsx` and `WordRelations`
    (`accessible` would hide their buttons). Look at: any sheet closed with the two-finger Z; Today's progress bar;
    the split rows; the labelled canvases and badges.

- **K3 · The combo badge** (Sonnet · medium).
  - Remove `ComboBadge` from `session.tsx`, `flashcards.tsx` and `app/drills/` (cloze, compounds, listening,
    reading, words); delete the component (`components/Celebrate.tsx` or wherever it lives) and the combo state where
    nothing else reads it. Stamp, FeedbackBurst and KeepGoing stay. CLAUDE.md's Motion line drops `ComboBadge`.
  - The writing controls stay where they are (section 3).
  - **Built 18 November 2026** as planned: the badge, its styles and every combo state gone (nothing else read
    them; no test covered it). Look at: the session and flashcard headers (the "n / N" counter still centred) and
    each drill's header after several right answers in a row.

- **K4 · The type-scale guard** (Sonnet · medium).
  - A Jest test (beside `textColorGuard.test.ts`) that scans `app/` and `components/` `.tsx` for a `fontSize`
    number literal under 44 that is not a `Type` value, with a `// kanji size` comment allowlist for glyphs drawn at
    their own size. Fix what it finds by snapping to `Type`.
  - `MaxScale.label` on the fixed-size parts that still lack a cap: the canvas tool labels, the session header,
    one-line chips (`LeitnerBadge`, the JLPT chips, the source chips).
  - **Built 18 November 2026**: `utils/__tests__/typeScaleGuard.test.ts` (`fontSize: N`, `fontSize={N}` and default
    parameters under 44; `// kanji size` allows one; SVG text skipped, drawing units). Snapped: the tab label 11 → xs;
    20 → lg (the `RubyText` / `RubyWord` defaults, a kanji-page word row, the session's example), 22 / 24 → xl
    (`SentencePieces`' default, `WordListRow`, the sentence preview), 30 / 34 → xxl (Compounds, Fill the gap), 34 / 40
    → display (list word review, Listening). Kept: the lookalike (32) and `RadicalTree`'s element (26). Differs: most
    fixed parts were already capped; `MaxScale.label` added to the flashcard header and ratings, `JlptRings`, the
    Review source chip, the Kanji tab's filter chips and `FilterSheet`. Look at: the tab bar, the drill prompts
    (some changed size), default furigana text (20 → 18), and the capped parts at the largest text size.

- **K5 · Today: what do I do now?** (Opus · high).
  - **Rename.** The tab title becomes "Today" (the route stays `index`; check tests, docs and widget links for
    "Dashboard").
  - **The page**, in `Section`s, no `Card`s: the greeting, then `TodayCard` with its one Study button; the kanji of
    the day as a large Mincho glyph on the page with its source chip beside it; the backup reminder as a quiet amber
    row; `BreakdownShortcut` low and quiet.
  - **Moved to the Kanji tab.** The JLPT rings (with "Kanji started") and `BoxLadder` go to the top of
    `app/(tabs)/kanji/index.tsx` in a `Section`, where they call `useBrowserStore`'s `setFilter` directly, with no
    navigation. Remove any stat tile whose number is already in TodayCard's line.
  - **Motion, error and empty states.** FadeIn steps of 40 ms (they are 80 and up); a Retry button on the error
    state; "Nothing due yet" gets a button that opens the Review tab.
  - Fix the stale "Writing progress lives on the Dashboard" comment in `app/(tabs)/review/index.tsx`.
  - **Built 18 November 2026.** Today: greeting, `TodayCard` (no box, no "Today" title: the header says it; the streak
    leads; "Nothing due yet" opens Review), the kanji of the day in a `Section` (a 96 pt Mincho glyph, the source chip
    in the title row), the backup reminder as a plain amber row, a quiet `BreakdownShortcut`; FadeIn steps of 40 ms;
    Retry reloads the stats and the plan (a failed plan load used to be swallowed). The rings and the ladder are
    `components/KanjiProgress.tsx` ("Your progress"), the Kanji grid's header: hidden while searching, a tap sets the
    filter and scrolls the grid up, reloaded after Set box. "Dashboard" gone from the UI (Gifts, the daruma's place,
    the widget's description) and from comments. Differs: the kanji of the day no longer draws itself (`DrawnKanji`
    dropped there); identifiers keep the old name (`useDashboardStats`, `getDashboardStats`, the gift place key
    `'dashboard'`). Docs still saying Dashboard (K8): `testing-checklist.md` 14, 30, 32, 34, 163; `journey.md` 34,
    108, 159; `pc-reader.md` 542; `sync.md` 58; `widgets.md` 9, 70, 87; `work-plan.md` 75; this file 13, 60.

- **K6 · Review: what can I practise?** (Opus · high).
  - **Queues as rows.** Writing, Flashcards and My words become rows (on the `ReviewRow` pattern, or a sibling of
    it), not tiles. Each keeps its count, its Start / Practice more and, for Writing, the source chip as a separate
    button beside the row (not nested); the "Change source" action can then go.
  - **Practice as a list.** The kinds become one plain list of rows (line icon, title, one line, chevron) that
    replaces the `PracticeTile` grid. On top: Mixed review, English → Japanese, Compounds, Lists. Under a "More
    practice" disclosure: Fill the gap, Readings, Listening. Tricky kanji and Keeps slipping show only when present,
    as now. `PracticeTile` and `TodayTile` are deleted if unused. "How reviewing works" stays, as a `Section`.
  - **Built 18 November 2026.** `components/review/QueueRow.tsx` (bare icon in the queue's colour, title and one
    line, the count in ink or ✓ Done, the action in its `*Text` shade; one VoiceOver element with its count);
    `ReviewRow` stacks its line and gains `disabled`; `PracticeTile` and `TodayTile` deleted; the "Change source"
    action gone. "More practice" is a disclosure (`expanded` state, open state kept while the app runs, no setting).
    Differs: the source chip sits under the Writing row (no room beside it at large text), still its own button; the
    drill difficulty chip kept as the Practice section's title-row action; practice icons all `textSecondary` (Mixed
    review, English → Japanese and Compounds lost their accent); the "Drills use the kanji you have started" note
    kept. Docs for K8: `testing-checklist.md` 59, 66, 129, 165; this file's section 4 line on the Writing tile.
    Look at: the queue rows loading, due and done; My words empty; the source chip and the "more due outside" line;
    More practice; a new learner; the largest text; VoiceOver.

- **K7 · Quiet colour and section titles elsewhere** (Sonnet · high).
  - **Section titles.** `SECTION_TITLE_STYLE` drops the uppercase and the letter-spacing (sentence case, `Type.sm`,
    semibold); the reader's `tokens.css` counterpart only if it is shared.
  - **Icon squares.** Remove the tinted icon squares that are left (a `*Soft` background behind an icon): bare line
    icons in `textSecondary`, or the accent only where it carries meaning. Chips and selected states keep their tints.
  - **Remaining cards.** Of the `Card` users, keep a box only where it groups a thing you act on (a flashcard, a
    sheet). Lists and page sections move to `Section`. Settings' grouped `SettingRow` lists stay (an iOS idiom).
  - **Built 18 November 2026.** `SECTION_TITLE_STYLE` sentence case (the reader doesn't import it; its
    `tokens.css` mirror stays uppercase until the reader's own work changes it); Settings' "Replaces your data" and
    the postcard's labels match. Icon squares gone from the Words tab's rows and the Mixed review sheet's kinds;
    `BreakdownShortcut` is one plain row (the boxed variant and the `quiet` prop removed). Kept tinted: the Listening
    play button (the screen's audio control), selected states, chips and badges, guidance rows. Cards kept: Settings
    and its sheets, `SyncCard`, `LinkCard`, `NoteCard`, the breakdown's tappable sentence; moved to `Section`: the
    sentence preview, the breakdown's Sentence card and Recent sentences, the My words and Saved lines intros, the
    journey page, the postcard's gift. Uppercase kept on tags and status labels (`FlashcardContent`'s tag, the
    session status, the kanji page's fact labels). Look at: section titles everywhere, the Words tab, the Mixed
    review sheet, the breakdown, My words, Saved lines, the journey and a postcard.

- **K8 · Wrap-up for the learner's look** (manager, plus Sonnet · medium).
  - **CLAUDE.md, UI Design Standards.** No combo badge, the type guard, Today and Review each answering one
    question, the rings on the Kanji tab. (CLAUDE.md 5's writing controls were updated with this plan.)
  - **Version.** Stays 2.14.0 while its IPA is unbuilt.
  - **The checklist.** Update `testing-checklist.md`'s "Design pass" block: it still says the JLPT section is on the
    Dashboard and Review shows tiles. Add Today and Review at the largest Dynamic Type, VoiceOver on Today and Review
    (and closing a sheet with the escape gesture), the rings on the Kanji tab.
  - **After.** The learner builds and sideloads (`ios-sideload.md`) and looks. Their corrections become K9.
  - **Built 18 November 2026** (docs only, not committed). CLAUDE.md 8 and UI Design Standards (Today / Review, the
    rings on the Kanji tab, the type guard, sentence-case titles; the Motion line already lacked `ComboBadge`);
    `testing-checklist.md` (stale lines fixed, "Design pass" block rewritten for K2–K7); "Dashboard" as a screen
    name changed to Today in `journey.md`, `sync.md`, `widgets.md`, `work-plan.md`; version stays 2.14.0. Left for
    later: `pc-reader.md` 542 (another session's file).

**Checks that must keep passing:** `backupRoundTrip.integration.test.js` (no data change),
`sync.integration.test.js`, `colorContrast.test.ts`, `textColorGuard.test.ts`, and from K4 the type-scale guard.
