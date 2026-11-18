# The PC reader's redesign, in steps

Status: planned 16 November 2026, after the design review's discussion (R2). **P0 is built (16 November 2026). On
17 November the learner, away, approved the steps that do not need them: P1 to P6 were built before R3, on
section 3's defaults, one commit each, and wait for the learner's review (each step's entry says what to look at).
R3 was done the same day, its picks applied, and P7 built; P8, P11's low pages and P9 were built on 18 November (P9 waits for the
learner to try it on YouTube, Netflix and Apple Music in their own Chrome). Next: P10 (Netflix), which needs the learner; P11's closing
(`pc-reader.md` 7, the version) waits for it.** The direction is the
brief in `pc-design-review.md` 4.1; the findings it answers (F1 to F21, T1 to T6) are in `pc-design-review.md` 3.1.
This file is the plan a session follows: how the steps are run (2), the choices R3 settles (3), what each page is for
(4) and the steps (5).

## 1. Rules for every step

- **Read first**: the brief (`pc-design-review.md` 4.1), sections 3 and 4 here, and your step in 5. Not the whole
  review.
- **The brief wins** over `pc-reader.md` 7 where they differ, until P11 rewrites that section.
- **Dark first**: build and judge in dark at 2560 × 1440. Light and 1400 × 900 only have to not break.
- **Nothing is removed and no feature changes what it does.** No migration, backup or sync change in any step. Things
  move, merge or go quiet. The only additions are Mined as a place and Ctrl+K running actions.
- **Every step**: a before and after tour with the look tool (`npm run look` in `reader/`, dark); `reader/scripts/e2e.mjs`
  and `look-tour.mjs` updated in the same step when a label, route or key they use changes; the checks of
  `work-plan.md` 1; what differs from this plan written back into the step's entry here.
- **Stop and ask the learner** when a step would need something the brief puts out of bounds.
- No audio tests where a voice reads words (the learner's standing request). Say so before a step needs the learner's
  own Chrome, so they can turn the extension on.

## 2. How it is run: one manager, one step at a time

The learner's choice (16 November 2026), instead of one PowerShell session per step: a Fable session manages and
subagents build. The manager does not build, so its own context stays small.

- **One step at a time.** There is one checkout and no worktrees, and the look tool and the e2e share one Chrome
  profile. The learner also wants to watch the usage limits, so nothing runs in parallel.
- **Handing out a step.** The manager starts a subagent with the model and effort the step names, and a prompt of this
  shape: "Onigi Reader's redesign, step P<n>. Read docs/pc-design-review.md 4.1, docs/pc-redesign.md 1, 3 and 4 and
  your step in 5; follow the token rules of docs/work-plan.md 1. Do not commit. Report: the files changed, what
  differs from the plan, the result of each check, and which screens to look at."
- **Checking it.** The manager does not take the report on trust: it runs the checks itself (keeping only the end of
  the output), reads `git diff --stat`, and looks at the before and after tour (the contact sheet first, a few screens
  in full). A correction goes back to the same subagent.
- **What reaches the learner**: one before and after picture with what changed, any decision that is theirs, and
  "step done". The manager commits only when the learner says so.
- **After each step** the manager writes the status into `work-plan.md` 3 and into the step's entry here, so a new
  session can take over: "Manage the PC reader's redesign: read docs/pc-redesign.md 1 and 2 and docs/work-plan.md 3,
  then run the next step."
- **Steps that need the learner present**: R3 (they pick), P9 (the sites, in their Chrome), P10 (their Netflix login).

## 3. Choices (picked by the learner in R3, 17 November 2026)

The variants are in `reader/.e2e/review/r3/index.html` (A is what P1 to P6 built).

| Choice | Picked |
|---|---|
| Type scale (Study) | A, as built: 12 (the floor: furigana, key caps), 13, 15 (body, unchanged), 18, 22, 28 px |
| Japanese beside English | B: one step larger, `--ja-scale` 1.2, on all Japanese beside English (the R3 apply step) |
| Spacing scale | A, as built: 4, 8, 12, 16, 24, 40 px (6, 10 and 14 snap to the nearest) |
| Reading page | A, as built: a line length of about 1,000 px, starting at the page's left edge |
| Rail groups and names | B: Today · Practice · Read and watch · Mined lines · Library · (low) Stats, Journey, Daily, Data, Settings |
| Stats' answers | B: how much of what I watch do I know, first and larger, with the next ten words to learn; then is it sticking; then am I keeping up (P7) |
| Popup size | A: headword about 0.6 of the line's size, body about 0.35, width to fit, up to about 40% of the picture (P9 moves the popup's px rules onto `--ov-*`) |

## 4. The pages: one question each

"Agreed" was settled with the learner in R2. "Proposal" is Fable's, for R3 or the build step to confirm with the look
tool.

| Page | Its question | The main thing | Detail, lower and quiet | Status |
|---|---|---|---|---|
| Today | What do I do now? | The queues (Writing, Flashcards, My words: due, new, left) and one Start | Kanji of the day, the calendar (from the first review, F11), tricky kanji, Daily, Tama's line | Agreed |
| Practice (was Review) | What can I practise? | One plain table of the practice kinds, each row with its options | The difficulty control. The queue table moves to Today; Writing progress and Cards due move to Stats | Agreed; the layout is a proposal |
| Mined (new) | What have I collected, and from where? | Sources on the left (a show, a channel, a song, a page), the chosen source's lines, the line's breakdown and card in a pane | Counts, the words saved with a line | Its own group is agreed; the layout is a proposal |
| Stats | Is this working? | Two or three plain answers (section 3) | Every graph it has today, below | Agreed in principle |
| Words | What do I know about this word? | The table and its pane, as today | The pane filled: forms, the kanji, where it was met (F13) | Stays |
| Lists | What is in this list? | A list open straight away, the lists in a narrow pane (F1) | | Proposal |
| Kanji, Grammar | as today | As today, on the shared frame | | Stays |
| Breakdown, Text reader | What does this say? | The text at a reading size and line length (F12) | A "try one of these" when empty (F21) | Proposal |
| Sessions (flashcards, writing) | the card | The full window, no rail (F5, F6) | | Decided in `pc-reader.md` 7.4 |
| Journey, Daily, Data, Settings | as today | As today, on the shared frame; Daily's board sized to the screen (F17) | | Low priority |

Where planned screens land: Q9's list of lines the breakdown could not read goes in **Mined**; Q12's grammar met in
videos goes in **Library › Grammar**. If they are built before P2, P2 moves them.

## 5. The steps

In this order, except P0, which can run at any time. Each entry: the goal, where to look, done when.

- **P0 · Fixes that are not design** (Sonnet · medium). Two commits.
  1. Reader only: F9 (songs shown as raw ids, `reader/src/stats/insights.ts`; titles cut in
     `reader/src/study/StatsLearning.tsx`), F14 (the summary's wording in `reader/src/data/pcFile.ts`; "Broken down in
     N ms"), F15 (the Keys grid: `study/KeysPanel.tsx`, `ui/ShortcutList.tsx`), F16 (the stamp book's ink in dark,
     `journey.css`), F18 (the focus ring inside segmented controls and in the overlay's CSS).
  2. F10 alone, because `constants/colors.ts` is shared with KanjiApp: a text shade per meaning colour for small text,
     both themes, then `npm run theme`. Done when a unit test holds T5's pairs at 4.5:1 and KanjiApp's checks pass too.

  **Built 16 November 2026** (all checks pass; the tours are in `reader/.e2e/review/`: `before`, `after`,
  `after-f10`). What differs from the plan:
  - F9: a song had no title anywhere, because Apple Music never ran the watch recorder. It runs there now
    (`sites/applemusic/contentSide.ts`), so a song's title is kept from its next play, and its playing time and the
    share of its words known enter Stats like a video's: **the learner's to confirm**. A song met before that reads "A
    song in Apple Music" until it is played again (`sourceLabel`, `entryLabel`, `ellipsize` in `stats/watchLog.ts`).
  - F14: wording only; the Ollama message is left for the step that touches the card.
  - F15: the dashes were a parser fault (`ui/shortcuts.ts` split a lone "+"), not the grid.
  - F16: the book's ink tokens are in `journey.css`, not in the shared colours.
  - F18: the ring is in `ui/base.css` too, which every overlay root with a popup or panel loads. Seen on the
    segmented control; not seen in a popup.
  - F10: `indigoText`, `sageText`, `vermilionText`, `amberText` and `onMidtone` in `constants/colors.ts`
    (`utils/__tests__/colorContrast.test.ts`); no existing colour changed. The reader uses them for the active rail
    item, the readings, errors and, in light, dark ink on the JLPT teal and green and the Strong and Mastered chips
    (it was white). KanjiApp does not use them yet, so none of its screens change: a later decision.
  - The look tool gained a `style` command (the computed outline of the focused element).
  - Checks are run from PowerShell at `C:\japanese-app`: from Git Bash the lower-case drive letter makes Vitest fail
    every file.
- **R3 · The direction shown** (the manager with the learner; an Opus · high subagent makes the mockups).
  `pc-design-review.md` 5. Ends with section 3 filled in.

  **Done 17 November 2026, after P1 to P6** (the variants on the built app in `reader/.e2e/review/r3/`; the learner
  picked the recommended variant each time, section 3). Two picks change what is built: the Japanese scale and the
  rail, applied in one small step together with three polish fixes from a review with the
  make-interfaces-feel-better skill (the shared button's hover and press, 40 px targets for Mined's play and delete,
  `text-wrap`). Stats' pick goes to P7, the popup's to P9. A note from R3: the popup was never a fixed 360 px; it is
  30 / 15 px, up to 520 px wide, in each site's `style.css`.

  **Applied 17 November 2026** (all checks pass; tours in `reader/.e2e/review/r3apply-before` and `r3apply-after`).
  **For the learner to review:**
  - `--ja-scale` 1.2 now also reaches the Words pane's examples, readings, forms and word links, the cards' example
    sentence, the saved word in Mined lines, "How it's built", Grammar's examples and Today's kanji words. Not the
    Words table, kanji tiles, session headwords, furigana or the overlay.
  - The rail is as picked; the route stays `mined` and Alt + number is unchanged.
  - Buttons: a 120 ms change of colour, `scale(0.96)` on press (none with reduced motion), hover a soft fill (quiet
    buttons mix 10% of their text colour, since light Study has no neutral hover token), filled ones a little lighter.
  - Mined's play and delete, and every `.speak`, have 40 × 40 targets; the Words pane clips them at its edge
    (`overflow-x: clip`), as they made it scroll sideways.
- **P1 · The system** (Sonnet · high; this is U2 on the PC). The scales of section 3 in `reader/src/ui/tokens.css`;
  the page frame in `reader/src/ui/base.css` (one edge, a wide kind and a reading kind; the 2,000 px cap goes); a
  second scale for the overlay's stylesheets, measured from the line. A guard test (new: no CSS guard exists today)
  fails on font-size, spacing and radius literals outside an allowlist of files. The allowlist starts with every
  stylesheet that has literals and only shrinks: each later step converts the files it touches. Do not convert all 25
  stylesheets at once, since later steps delete much of that CSS. Done when the shell and Words are on the scale and
  the tour shows no break.

  **Built 17 November 2026, before R3, on section 3's defaults** (the learner was away and approved the steps that
  do not need them; all checks pass; the tours are in `reader/.e2e/review/p1-before` and `p1-after`).
  **For the learner to review:**
  - Each choice of section 3 is one token in `ui/tokens.css` (`--text-xs` to `--text-2xl`, `--space-xs` to
    `--space-xl` with a new `--space-ms` of 12, `--reading-width`, `--ja-scale`, unused until R3), so R3 changes
    values only. The guard (`ui/__tests__/cssScale.test.ts`) pins them, with an allowlist of 20 stylesheets.
  - The old 20 px (`--text-lg`) is now 18 everywhere. A tie snaps up: 6 px became 8 (the Words table's rows are
    about 6 px taller), 2 px became 4 (chips, toggles, small buttons, also in the overlay's popups).
  - `--text-display` (40 px) is a size outside the scale, for the Words pane's headword.
  - The frame: `.view` is wide and starts at the left edge, with no cap, so Today, Review, Stats, Daily and Lists are
    wider than before at 2560 until their own steps; `.view.reading` takes the line length, used by Settings and Data
    for now. Sessions keep their own width until P6.
  - The overlay's scale (`ui/overlay-scale.css`: `--ov-line`, `--ov-head` 0.6, `--ov-body` 0.35) is defined, and only
    the line uses it; P9 sizes the popup from it.
  - The rail's and the page header's CSS moved to `study/shell.css`.
- **P2 · The shell** (Sonnet · high). The rail grouped (`reader/src/study/sections.ts`, `App.tsx`, `study.css`);
  `review` becomes `practice`, with a hash redirect like the one from `garden` to `journey`; Mined enters the rail
  with a page behind it, the saved-lines view moved out of `study/words/WordsView.tsx` as it is (`SavedLineStudy.tsx`,
  `ui/SavedLineItem.tsx`). Local video and Text reader join Breakdown in their group. Alt + number stays until P8.

  **Built 17 November 2026, before R3, on the defaults** (all checks pass; tours in `reader/.e2e/review/p2-before`
  and `p2-after`). **For the learner to review:**
  - The rail's groups, names and order are in one place (`RAIL` in `study/sections.ts`): Today and Practice with no
    heading; Library; Mined on its own, with no heading (it would repeat the item); Read and watch (Breakdown, Local
    video, Text reader); a quiet, smaller, grey group at the foot (Stats, Journey, Daily, Data, Settings).
  - New glyphs: Practice 習, Mined 採, Local video 映, Text reader 読.
  - `#review` lands on Practice (`sectionFromHash`; the e2e checks it), and Ctrl+K still finds Practice under "rev".
  - Alt + number keeps its old targets; Mined, Stats and Daily have none.
  - Words has no Saved lines chip any more: the view is in Mined (`study/MinedView.tsx`), as it was. One change in
    behaviour: a word clicked in a mined line opens in Words (before, its pane opened beside the saved lines).
  - Practice still shows the old Review page until P3, and Mined the plain list until P4.
  - At 1400 × 900 the rail scrolls a little (15 items and the foot).
- **P3 · Today and Practice** (Sonnet · high). Section 4's rows; F4, F8 (one filled primary per screen, no full-width
  filled bars, no solid amber or sage Start blocks), F11. `study/TodayView.tsx`; grep `reader/src/study/` for the
  Review view.

  **Built 17 November 2026, before R3, on the defaults** (all checks pass; tours in `reader/.e2e/review/p3-before`
  and `p3-after`). **For the learner to review:**
  - Today: a lead line ("25 to review · about 5 min") and the one filled Start, then the queue table (Writing,
    Flashcards, My words: due, new, left, with Review, Practice, "+ N more new" and the Writing source), a done-today
    and streak line, Kanji of the day and the calendar; a quiet right column for Tama, Words, Daily and Tricky kanji.
    The five-figure stat bar is gone: its figures are in the table and the lines.
  - The one Start begins the first queue with something left, in the order Flashcards, My words, Writing
    (`START_ORDER` in `study/review/rounds.tsx`). Every other Start and Review is an outline button.
  - F11: the calendar starts at the first review, with at least 12 and at most 26 weeks, and squares of a fixed size
    (`--calendar-cell`).
  - Practice (`study/review/PracticeView.tsx` replaces `ReviewView.tsx`): one table in three groups. Cards and words:
    Mixed review, English → Japanese, A list's words, Keeps slipping when there are any. Drills, with the difficulty
    on the group's heading. Writing: Tricky kanji. No filled button. The round size is a field in the page's header.
  - Writing progress, Cards due this week and Kanji started by JLPT level are at the bottom of Stats, as they were,
    until P7. Kanji by JLPT level moved too, since Today held the only copy.
  - The letter keys that start rounds work on both Today and Practice until P8; the session-key hint line stays at
    Practice's foot until then.
  - The queues' colours are kept only on the Left number. 今日も一歩ずつ is a small line after the date.
  - Not checked by hand: each practice kind started once (the e2e starts a flashcard and a writing round from Today;
    the start code is the old code, moved). `pc-reader.md` 7 still describes the old Review page until P11.
- **P4 · Mined** (Sonnet · high). Grouped by source from `mined_sentences.source_kind`, `source_ref` and
  `source_title`, which are already there (`services/db/savedLines.ts`: `getSavedLines`, `getSavedLineWords`); the pane
  reuses `SavedLineStudy` and `SentenceStudy`. It starts nearly empty, so the empty state matters.

  **Built 17 November 2026, before R3, as section 4 proposes** (all checks pass; tours in
  `reader/.e2e/review/p4-before` and `p4-after`, and with 14 seeded lines in `p4-try`).
  **For the learner to review:**
  - Three columns: the sources (All lines first, then Netflix, YouTube, Crunchyroll, Songs, Video files, Pages, Text
    reader, each with its count), the chosen source's lines, and the pane with the breakdown, card and grammar. The
    widths are four custom properties on `.mined` (`study/mined.css`); grouping is in `study/mined/sources.ts`.
  - A source is one video, song, page or text: the data has no channel, so a channel cannot be a source.
  - All lines is newest first; a source's lines are in time order when each has a time.
  - A row's actions (the saved word, hear, delete) show on hover, on focus and on the chosen row. The saved word is
    an underlined text button, not the amber chip.
  - The empty state says what Mined is and how lines get here, as a small table; the same table sits quietly under
    the sources. The wording is the subagent's: to be read by the learner, and the "Text reader, any page" row
    checked against what those do.
  - The 14 seeded lines went into a copy of the look tool's profile, which was then deleted; the kept profile and
    the learner's data were not written to.
  - Light and 1400 × 900 were only seen in dark at 1400 × 900.
- **P5 · Library and reading pages** (Sonnet · high). Words' pane (F13), Lists (F1), Kanji, Grammar, Breakdown and the
  text reader (F12, F21) on the frame, with boxes only for real objects.

  **Built 17 November 2026, before R3, on the defaults** (all checks pass; tours in `reader/.e2e/review/p5-before`
  and `p5-after`, light 1400 × 900 in `p5-check-1400-light`). **For the learner
  to review:**
  - Words' pane (F13): a hairline instead of a box; Know, My words and Add to list share the small `.button`; "The
    kanji" (meaning, readings, box) and "Where you met it" (lines per video, song or text, popup lookups, lists,
    saved lines), from data already kept (`study/words/met.ts`), no new query. Only the lists part was seen on
    screen: the look profile has no watch tally.
  - Lists (F1): a list opens straight away (the last one open in this visit, else the first, else the course lists
    when there are none; nothing new is stored), the lists in a 400 px pane (`--lists-pane`), no filled button.
  - Grammar: the pattern sits at the reading line length, unboxed; the same for Questions and Connectors.
  - Breakdown (F12, F21): the input and sentence at the reading width, the sentence larger (`--sentence-size`, 40 px ×
    `--ja-scale`), the sections hairlined. Empty, it offers six real Tanaka sentences
    (`study/breakdownExamples.ts`, tested against the corpus); this empty state was not seen on screen, since the
    look profile has a history.
  - Text reader: from the left edge at a 1,000 px line, Japanese at `--reading-size` (28 px × `--ja-scale`); its
    empty start page offers two texts made of those sentences. The "% known" box stays (a status). Its popup waits
    for P9.
  - The Breakdown pane's "I know this" and "Open in Words" are the shared small buttons.
  - The guard's allowlist went from 20 to 16 stylesheets.
- **P6 · Sessions** (Sonnet · medium). Flashcards and writing take the full window (F5, F6); a round's summary has one
  primary. Key hints stay on the rating bar.

  **Built 17 November 2026, before R3, on the defaults** (all checks pass; tours with five new session screens in
  `reader/.e2e/review/p6-before` and `p6-after`; nothing was rated: the summary is reached with Esc). **For the
  learner to review:**
  - While a round runs (flashcards, writing, drills, a list's words), and on its summary until Done, the rail is
    hidden (`data-session` on `<html>`, set by `RoundHost` in `study/review/rounds.tsx`). Done or Esc brings it back
    and returns where it did before. No key changed.
  - The session's type grows with the window's height: its sizes are set at the top of `study/review/session.css`
    (`--session-word`, `--session-giant` and the scale overridden in `.session`), the subagent's own factors. The
    flashcard is wider (up to 2,000 px), and the writing canvas grows from 760 to about 1,150 px
    (`SESSION_CANVAS` in `ink/useBoardSize.ts`, for writing rounds and Compounds only; the pen code is unchanged).
  - A summary has one primary: Done is an outline button when Carry on or Another round is offered.
  - The session CSS (about 775 lines) moved from `study.css` to `study/review/session.css`, on the scale; the card
    rules the panes share stay in `study.css`, so the allowlist did not shrink.
  - Light and 1400 × 900 were not looked at.
- **P7 · Stats** (Sonnet · high). The answers on top, the graphs below, Writing progress and Cards due arriving from
  Practice; the rest of F9's layout (`study/StatsView.tsx`, `StatsLearning.tsx`).

  **Built 17 November 2026, with R3's pick B** (all checks pass; tours in `reader/.e2e/review/p7-before` and
  `p7-after`). **For the learner to review:**
  - On top, three answers (`study/StatsAnswers.tsx`, the helpers in `stats/answers.ts`): how much of what I watch I
    know, larger, with the ten words met most often that are not known yet, each opening in Words; is it sticking;
    am I keeping up. Below, "The graphs behind them": every section Stats had, on hairlines without boxes,
    including Writing progress, Kanji by JLPT level and Cards due this week.
  - Sticking speaks for word cards; under 100 reviews it falls back to kanji, writing or English → Japanese, and
    with none ready it says "Too early to say". "Not quite." (amber) when fewer are remembered than expected.
  - Keeping up counts review days in the last 14: Yes from 10, "Partly." from 5, "Not lately." below; then what is
    left today, the next two weeks' load and the streak.
  - The ten words also appear in What to learn next's list of twelve, below.
  - F9: long titles end in an ellipsis with the full title on hover; the calibration charts are larger, and their
    axis labels, invisible before (an undefined colour), now show.
  - `.bars` (shared with the flashcard summary) has a gap of 8 instead of 6 px. `study.css` stays on the guard's
    allowlist: what is left in it belongs to other pages.
- **P8 · Keys** (Sonnet · high). In one step, so nothing becomes unreachable: `study/CommandPalette.tsx` gets actions
  (start each round, open Local video and the Text reader, the theme), since today it only searches; the letter keys
  that start rounds and Alt + number go; hints show only on the rating bar and on the video's controls on hover.
  `ui/shortcuts.ts`, `study/KeysPanel.tsx`, `overlay/keys.ts`; `pc-reader.md` 7.5 updated. The dozen keys that stay
  are listed in the brief.

  **Built 18 November 2026** (all checks pass; tours in `reader/.e2e/review/p8-before` and `p8-after`, the palette
  open with its actions, filtered, and with no match in the second). **For the learner to review:**
  - Ctrl+K runs actions (`study/actions.ts`, the one list the palette, its tests and the Keys panel share): Start
    flashcards, My words, writing, mixed review, Practise English → Japanese, a list's words, tricky kanji, Start
    Compounds, Readings, Listening, Fill the gap (the eleven rounds the letter keys started), Open Local video and Open
    Text reader (the rail's own links), Dark / Light / "Theme as Windows is set", Show keyboard shortcuts. Typing "start"
    lists every round; Japanese never finds an action.
  - The empty palette lists the Actions, then Go to (the sections), each under a small heading. A query lists the
    sections it names first, then the actions, then what the dictionary finds, so "pra" still opens Practice first.
  - A round starts on Today or Practice, which hold the queues' facts: the palette leaves a request
    (`review/roundRequest.ts`), opens Today unless Today or Practice is open, and the page starts the round with the
    rules of its buttons (today's, or practice once none is left). **One addition:** when there is nothing to start the
    page says so for five seconds ("Nothing to start in Flashcards right now."); the old keys did nothing, silently. No
    round is offered while one is running, since its page is not there to take the request.
  - Gone: the letter keys of Today and Practice (W F M X E T V K R L G) and Alt + 1 to 0 (the `alt` field of
    `sections.ts` too). Every section is in the rail and found by name in Ctrl+K, so nothing became unreachable. Key
    hints are gone from Today's and Practice's buttons, from the rail's items (the Alt tooltips) and from Practice's
    foot line. They stay on a session's rating bar and controls, on the video's controls (the 鬼 menu, unchanged), by a
    field's own button (Esc, Ctrl+Enter), and Ctrl K and Keys ? stay in the rail. **A reading to confirm:** I took
    "only on the rating bar and the video's controls" to mean the round-start and navigation hints, not every kbd
    in Study; Words' "Mark known K", Daily's, Journey's and the drills' buttons keep theirs.
  - `overlay/keys.ts` and the video's keys are unchanged: P8 names no video key to drop (the brief's dozen says what
    matters most, but H, Q, R, W, G, E, B and [ ] are not on its list of what goes). Whether they stay is the
    learner's call; nothing else in the step depends on it.
  - The Keys panel loses the Alt row and the "Today and Practice pages" group, and says the rounds, Local video, the
    Text reader and the theme are in Ctrl+K. `pc-reader.md` 7.5 has the action table and the rules; 4.9's rows
    drop the letters. 7.1's "every action has a key" still stands until P11 rewrites it.
  - The palette, after a look with the skills' guides: a combobox for screen readers (the chosen row is the active
    descendant); the chosen row scrolls into view; the mouse moves the choice only when it moves (a list scrolling
    under a resting pointer no longer takes it from the keys); Tab stays in the box; Esc gives the focus back to what
    had it; Ctrl+K again closes; Enter does not choose while an IME is composing; an empty palette lists at once;
    a no-match line says what to try; rows inset 8 px with 8 px corners, concentric with the panel's 16. Its CSS moved
    from `lists/lists.css` to `study/palette.css` (on the scales; the allowlist is unchanged).
  - Tests: `study/__tests__/actions.test.ts` (every key's round has an action, matching, no round during a round, the
    request is taken once and expires, no Alt + number left in the list) and three more cases in
    `palette.integration.test.ts`. The e2e checks Alt+1, W on Today, the palette's groups and actions, the theme, a
    round from another section and the no-match line; `look-tour.mjs` starts its sessions from Ctrl+K and has
    three new palette screens.
  - Not checked by hand: Open Local video and Open Text reader from the palette (a new tab, as the rail's), a drill
    or Compounds started from it, light and 1400 × 900.
- **P9 · The overlay: sizes and the card** (Sonnet · high; the sites in the learner's Chrome). The popup sized from
  the line (F7); the transcript and lyrics panels at a width the learner drags, with type for reading (the width is a
  preference: list its key in `reader/src/data/pcStorage.ts`); the lyrics panel dark with the shared `.button` (F20);
  one key opens the line's card in the panel. Sizes and placement only.

  **Decided by the learner, 18 November 2026:**
  - **Changed by the learner, 18 November 2026, after trying it: the card does not pause.** B (and a line's ⓘ) opens the
    card in the panel and B again, Esc or × closes it; neither G nor the card pauses or plays the video or the song, on any
    site ("I pause myself"). This replaces the first decision (the card pauses and plays on). The word popup is as it was
    before P9: a click pauses, closing it plays on.
  - The panel's width: one saved width for every site and the local player (one PC-file key), a share of the window:
    30% at first, dragged between 20% and 50%.
  - The popup: it grows with the line (section 3's sizes), up to about 40% of the picture's width; longer content
    scrolls inside it.

  **Built 18 November 2026** (all checks pass; tours in `reader/.e2e/review/p9-before` and `p9-after`, dark 2560 × 1440,
  on the local player: its start, the line, the popup on a short line and on a long one, the transcript, the card, and after
  the panel at 20% and at 50%; `p9-spike/` holds YouTube's column with the variable overridden by hand). What differs
  from the plan, and what to look at. **For the learner to review:**
  - The popup (F7): headword about 0.6 of the line (never under 18 px), body 0.35 and the small text 0.26 (never under
    12 px), padding and radius from the same unit (`--ov-pad-y`, `--ov-pad-x`, `--ov-radius`, added to
    `ui/overlay-scale.css`), as wide as its content up to 40% of the picture (never narrower than about 22 body letters
    in a small window) and at most 62% of its height, then it scrolls inside (the buttons stay at its foot). At the most (a 52 px
    line) that is a 31 px headword and 18 px body; so it is in the 2560 × 1440 local player; 22 / 13 measured in the 1400 × 900
    e2e window. The copy of its rules in
    `lyrics/words.css` (the popup in the lyrics) is the same. A card on a web page sets its own line size (44 px) on a
    `.ov-scale` element, so it is a 26 / 15 px card as before, not the window's.
  - The panels' width: one saved width for every panel, a share of the window, 30% at first, 20% to 50% dragged on the
    panel's left edge (`overlay/panelWidth.ts`, `PanelResizer.tsx`). The key `onigi-reader:panel-width` is in `pcStorage.ts`
    and the PC file as a preference (a value outside 20-50% is brought in). The handle is a separator: drag it, or Left /
    Right (2%, Shift 5%), Home or a double click for 30%. It reaches each site as `--onigi-panel-share` on the panel's host:
    the local player's side, Netflix's drawer (still over the picture, P10), Apple Music's column and YouTube's
    full-screen lyrics. **YouTube's column** is YouTube's own, so `sites/youtube/columnWidth.ts` sets YouTube's
    `--ytd-watch-flexy-sidebar-width` on `ytd-watch-flexy` while the transcript or lyrics are in it and takes it away
    otherwise (tried by hand in the look tool: at 45% the picture shrinks and stays 16:9). In theatre mode the column is under
    the video at YouTube's width and the handle is hidden. **Not checked on a real YouTube video with Japanese subtitles**
    (the look tool opens YouTube without a login, but no video it found had a Japanese track): your Chrome is the check.
  - The panels' type: the transcript and the lyrics use the overlay's scale (`--ov-body` / `--ov-small`, from the window's
    height: 18 / 13.5 px at 1440 tall, was 14 / 12), the lyrics 1.2 and 1.6 times the body (the line being sung). ⓘ, ＋, ⏱
    and × are 32 px targets. The line card's phrases are 18 px and its notes 13.5.
  - The lyrics panel (F20): always dark, on Apple Music's light page too, and its tools (furigana, romaji, English, the timing
    steps, Prepare, Search, the .lrc file) are the shared `.button` (quiet, outline when switched on). Not seen on a
    real page; there is no song on the local player. Look at it on Apple Music and a YouTube music video.
  - The card: B or a line's ⓘ opens the card in the panel; B again, Esc or ×, or closing the transcript (G), closes it.
    It never pauses or plays the video (see the decision above; `overlay/pauseHold.ts` and its tests were removed, the
    popup's own pause is back in `popup.ts` as before P9). The same on songs. **Apple Music** has no B or Esc of ours (it
    never had the overlay's keys): its card opens with the ⓘ and closes with the ×.
  - F14: a sentence card with the AI not set up now says one quiet line ("No translation: the AI isn't set up yet
    (Settings)."); the long OLLAMA_ORIGINS text stays in Settings (`CARD_PROBLEM_TEXT` in `ai/translate.ts`).
  - The guard's allowlist is empty: the 13 files (`anypage`, `applemusic`, the two controls, the YouTube `style`, `panel`,
    lyrics-player and lyrics-side, `lyrics.css`, `words.css`, `grammar.css`, `mine.css`, `player.css`) are on the scales.
    Snaps as before (6 to 8, 10 to 12, 14 to 16, small radii to 8; Netflix's control bar's 38 px margin is 40). The
    popup's grammar row follows its text (`max(12 px, 0.8em)`), so it also grows in a line's card.
  - e2e: the player's checks cover the popup's size (headword 0.6, body 0.35, at most 40% of the picture, and the
    video pauses and plays on), the panel's width (30% at first, a drag to 40%, kept, stops at 50% and 20%, arrow keys,
    Home, back after the page is opened anew) and the card (B, B, ⓘ, Esc: a playing video keeps playing and a paused one stays paused, also with G). The check
    "the line is drawn over the picture, word by word" now waits for the words (it had failed once on a slow start).
  - Try by hand: **YouTube**: G for the transcript on a video with Japanese captions; drag its left edge and watch the
    picture shrink beside it, reload and see it kept; theatre mode and full screen; click a word with a long meaning (the
    popup grows, then scrolls); B on a playing line (the card opens, the video keeps playing), B again (it closes); Esc the same.
    **Netflix**: the same width (30% of the window) on the drawer over the picture, the popup and the card; the picture is
    P10's. **Apple Music**: the lyrics column dark with the buttons, its width dragged, ⓘ on a line (the song keeps playing),
    × (the card closes). **All three**: whether 30% and the type are right for you, and whether the popup's size is.
  **Fixes after the learner tried P9 in Chrome, 18 November 2026** (checked by unit tests, typecheck, lint and the build only;
  the learner asked for no browser runs, so none of this was seen in a browser except Apple Music's hit test, below):
  - The card no longer pauses (above).
  - **Apple Music**: the lyrics host (`applemusic.content/style.css`) had `pointer-events: none` without `!important`, which
    loses to WXT's `:host { all: initial !important }` reset, so the host's whole column (30% of the window, below the top
    bar) took the clicks even with the lyrics closed: Apple's scrollbar and its region banner were dead. It is
    `none !important` now (the panel and the tab take clicks themselves). In the look tool on music.apple.com, with the
    lyrics closed, `elementFromPoint` on the right side gives Apple's own elements. YouTube's, Netflix's and the any-page
    hosts already had `!important`.
  - **Window scrolling** (YouTube theatre mode): the transcript already scrolled its list only, but the lyrics panel
    followed the line with `scrollIntoView`, which scrolls the window too; both now use `overlay/scrollWithin.ts`
    (`scrollTop` of the panel's own list). In theatre mode the column's width variable is no longer set (the column is under
    the video at YouTube's own width, as the comment said). Not reproduced: YouTube would not deliver captions to the
    automated Chrome, so a real transcript in theatre mode was not run; the panel stays below the video (YouTube's
    layout puts its column there and the picture is already the full width).
  - **Word popup**: the wheel stays inside it (`overlay/wheelScroll.ts`: stops the wheel reaching the site, and scrolls the
    card by hand if the site had already cancelled it); it already had `max-height`, `overflow-y: auto` and
    `overscroll-behavior: contain`.
  - **CC flash on YouTube**: not reproduced (same reason). The hide rule for YouTube's own caption window now covers
    everything inside it with `visibility` and `opacity`, so a caption window YouTube draws afresh when the player is
    resized (the column opening) cannot show through; the transcript's width change is also gone in theatre mode. If it
    still flashes, the other candidate is the key's note ("Transcript beside the video"), which looks like a caption.
- **P10 · Netflix: the panel beside the picture** (Opus · medium; a spike with the learner logged in). F19.

  **Decided by the learner, 18 November 2026:** shrink the picture beside the panel, as the local player does. If
  Netflix's player fights it (it resizes back, full screen breaks), stop and show the learner what was found before
  choosing a fallback. A 16:9 show on the 16:9 screen has no side bars, so the black bar is not the aim.

  **Changed by the learner the same day, before any spike:** no shrinking; the drawer goes see-through like YouTube's
  full-screen lyrics (`netflix.content/panel.css`: no box, `--shade` fading in from the right edge; word cards stay
  solid). Built from the code only (no agent Chrome runs); the learner checks it on Netflix.
- **P11 · The low pages, and closing** (Sonnet · medium). Journey, Daily (F17), Data and Settings on the frame; the
  guard's allowlist empty; `pc-reader.md` 7 rewritten to the brief; the version bumped.

  **Low pages built 18 November 2026, before P9 and P10** (all checks pass; tours in `reader/.e2e/review/p11-before` and
  `p11-after`, dark 2560 × 1440: Journey, Daily, Data, Settings, plus two open Daily games; light 1400 × 900 in
  `p11-check-1400-light`). The closing (`pc-reader.md` 7 rewritten, the version bumped) still waits for P9 and P10.
  **For the learner to review:**
  - The guard's allowlist went from 16 to 13: `study/study.css` (Data, Settings and the shared card rules),
    `daily/daily.css` and `study/journey/journey.css` are on the scales. What remains is the overlay, the player and the
    site scripts, for P9: `anypage`, `applemusic`, `netflix` control, `youtube` control, lyrics-player, lyrics-side,
    panel and style, `lyrics/lyrics.css`, `lyrics/words.css`, `overlay/grammar.css`, `overlay/mine.css`,
    `player/player.css`. Snaps as in P1 (6 → 8, 10 → 12, 14 → 16, small radii 3 to 8; 1 to 2 px radii 0); the two
    sizes outside the scale (the card kanji 160 px, the hover kanji 48 px) are multiples of `--text-display`.
  - Settings: the four groups lose their boxes (a hairline and a title); two columns that each flow down on their own
    (Writing and Speech, then Flashcards and Translation by AI), so a short group leaves no hole beside a tall one.
    Still `.view.reading`. Data: the same, its sections separated by a hairline, no boxes.
  - Daily (F17): a puzzle's screen sits in `.daily-stage`, with no box round the boards (the result stays a card, a
    real object), a new token `--board-width` (720 px, in `ui/tokens.css`) as its width from the page's left edge, and
    a `zoom` that grows with the window (1.25 from 1,000 px tall and 1,700 wide, 1.6 from 1,300 and 2,200: 2560 × 1440
    gets 1.6, smaller windows 1). The boards were not redrawn: tiles, type, tap targets and the buttons scale
    together, so Nakama's 4 × 4 is about 1,150 px wide with tiles of about 270 × 130 (their minimum height went from
    3.6 to 5 rem). The hub's six Play buttons are the shared outline `.button` (F8: no filled button on the hub; in a
    game the Submit or Answer stays the one filled primary), and the level selects take the style of Settings' selects.
    The month calendar lost its box, and the hub's tiles are a little wider. All six games were looked at in the
    zoomed stage at 2560 × 1440 (`p11-after/daily-game-*.png`) and at 1400 × 900 light (`p11-check-1400-light`),
    with no overflow seen.
  - Journey: on the scales only (the map and Tama's pane are as before; its cards are real objects).
  - Not done: the calendar's cells and the Journey map keep their size.
