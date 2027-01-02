# Onigi Reader's design

The frame, the rail, the desktop sizes and the dark neutrals here are replaced by [pc-next/README.md](pc-next/README.md).

How the PC reader looks and why:
- **The brief** (2): agreed with the learner on 16 November 2026, after a review of the real app with the learner's
  data (6).
- **The scales** (3): picked by the learner.
- **The pages** (4): each answers one question.
- **What each redesign step built** (5).
- **The look tool** (7).

`pc-reader.md` 7 gives the principles and keys in short form. Where it differs from this doc, the brief wins.

What is still open: the learner tries P9 and P10 on the real sites, then the closing (the reader's version). Both are
in `docs/work-plan.md`.

## 1. Rules for design work

- **The brief (2) and the pages (4) come first.** Read them before changing a page.
- **Dark first**, at 2560 × 1440 (the learner's screen, Chrome full screen). Light and 1400 × 900 only have to not break.
- **Use the scales** (3), in `reader/src/ui/tokens.css` (Study) and `ui/overlay-scale.css` (the overlay).
  - The guard `ui/__tests__/cssScale.test.ts` fails on a font-size, spacing or radius literal outside the scales.
  - Its allowlist is empty. Keep it that way.
- **Colours** come from `constants/colors.ts` through `npm run theme`, never hex literals in the overlay. Small coloured
  text uses the `*Text` shades. There is one `.button` (`ui/base.css`).
- **A box is for a real object** (a flashcard, a popup, a result). Structure comes from columns, headings, hairlines and
  alignment.
- **One filled primary per screen.** No full-width filled bars, and no solid amber or sage Start blocks.
- **Checking a change**:
  - Unit tests, typecheck, lint and the build.
  - The e2e and `look-tour.mjs` are updated when a label, route or key they use changes.
  - Since 18 November 2026 agents run no Chrome (no look tool, no e2e). The learner looks in their own Chrome.

## 2. The brief (16 November 2026)

**How the reader is used.**
- Reviews happen on the tablet.
- On the PC: flashcards and word review, and above all **sentence breakdowns and mining from Netflix, YouTube and
  songs**. That is the main goal.
- Writing is mainly on the tablet. It stays on the PC too (a Wacom).
- Chrome is always full screen on 2560 × 1440, mainly dark.

**What was wrong**, in the learner's words: "It looks like a phone app translated to the PC: weirdly spaced, no design
approach, some screens too stacked, many separate boxes, hard to tell what is what." The causes:
- every page was built on its own;
- a card was the only way anything was grouped;
- no page said what it was for;
- the rail was twelve flat items that hid the main goal.

**Direction: a quiet desk tool, not a dashboard.** The calm editorial look stays, carried by type and space.

**Principles.**
1. **A page answers one question, and the answer comes first** (4). Everything else on the page is detail.
2. **Structure comes from columns, headings and alignment.** A box is for a real object.
3. **One frame.** Every page starts at the same edge. Tables take the full width; reading pages take a line length.
4. **The rail is grouped by what the learner does** (3).
5. **Few keys.** About a dozen, for what is done hundreds of times:
   - in a session, Space and 1–4;
   - on a video, previous, replay, next, the popup and mine;
   - Ctrl+K, which runs actions as well as searching.

   The rest is a click, or Ctrl+K. Key hints show only where they are used.
6. **The overlay looks up and collects; Study is where studying happens.**
   - The popup is the glance, and one key opens the line's card in the panel.
   - While a video plays, one line and nothing else.
   - The popup takes the room it needs, sized from the line.
   - Panels sit beside the picture at a width the learner can drag, with type for reading.
   - Everything the reader adds to a site is one family: dark, with the shared buttons.
7. **Type, spacing and colour are one system.**
   - Five or six type sizes with a floor, and a separate overlay scale measured from the line.
   - One spacing scale.
   - Colour only where it means something: content in the primary ink, grey for side notes, one colour for the page's
     action.
   - A text shade for each meaning colour, for both apps.

**Stays.**
- The Words table.
- Grammar's list with the pattern beside it.
- The card back and its rating bar.
- The line on the video, quiet until hovered.
- The meaning colours, Yu Mincho and Yu Gothic UI.
- Tama and the journey, sitting low.

**Out of bounds.** No feature is removed or changed in what it does, and the data is untouched. Things move, merge or go
quiet.

## 3. The scales and choices (picked by the learner)

| Choice | Picked |
|---|---|
| Type scale (Study) | 12 (the floor: furigana, key caps), 13, 15 (body), 18, 22, 28 px; `--text-display` 40 for the Words pane's headword |
| Japanese beside English | One step larger: `--ja-scale` 1.2 on Japanese beside English. Not the Words table, kanji tiles, session headwords, furigana or the overlay |
| Spacing scale | 4, 8, 12, 16, 24, 40 px (6, 10 and 14 snap to the nearest) |
| Reading page | A line length of about 1,000 px (`--reading-width`), starting at the page's left edge |
| Rail | Today · Practice · Read and watch (Breakdown, Local video, Text reader) · Mined lines · Library (Words, Kanji, Grammar, Lists) · low and quiet: Stats, Journey, Daily, Data, Settings (`RAIL`, `study/sections.ts`) |
| Stats' answers | How much of what I watch I know (first and larger, with the next ten words to learn); is it sticking; am I keeping up |
| Popup size | Headword about 0.6 of the line's size, body about 0.35, as wide as its content up to about 40% of the picture |
| Panel width | One saved width for every panel (the PC file's `onigi-reader:panel-width`), 30% of the window at first, dragged between 20% and 50% |
| The line's card | B (or a line's ⓘ) opens it in the panel; B, Esc or × closes it. It never pauses or plays the video ("I pause myself"); the word popup's click still pauses |
| Netflix's panel | A see-through drawer over the picture, like YouTube's full-screen lyrics (`netflix.content/panel.css`), not a shrunk picture |

## 4. The pages: one question each

| Page | Its question | The main thing | Detail, lower and quiet |
|---|---|---|---|
| Today | What do I do now? | The queues (Writing, Kanji, My words: due, new, left) and one Start | Kanji of the day, the calendar from the first review, tricky kanji, Daily, Tama's line |
| Practice | What can I practise? | One table of practice kinds in three groups (cards and words, drills, writing) | The drills' source on their heading, the round size in the header |
| Mined lines | What have I collected, and from where? | Sources (a video, song, page or text), the chosen source's lines, the line's breakdown and card in a pane | Counts, the words saved with a line, the lines the breakdown could not read |
| Stats | Is this working? | The three answers (3) | Every graph, below, on hairlines |
| Words | What do I know about this word? | The table and its pane | The pane: forms, the kanji, where it was met |
| Lists | What is in this list? | A list open straight away, the lists in a 400 px pane | |
| Kanji, Grammar | as before | On the shared frame | Grammar met in videos under Grammar |
| Breakdown, Text reader | What does this say? | The text at a reading size and line length | Real sentences to try when empty |
| Sessions | the card | The full window, no rail | Key hints on the rating bar |
| Journey, Daily, Data, Settings | as before | On the shared frame; Daily's board sized to the screen | |

## 5. What each step built

All of these were built between 16 and 18 November 2026.

- **P0 · Fixes that are not design.**
  - Apple Music runs the watch recorder, so a song's title, playing time and share known reach Stats. A song met before
    reads "A song in Apple Music" until it is played again (`stats/watchLog.ts`).
  - The PC file's summary wording, the Keys grid (`ui/shortcuts.ts` split a lone "+"), the stamp book's ink in dark
    (`journey.css`), and the focus ring inside segmented controls and in the overlay (`ui/base.css`).
  - The `*Text` shades and `onMidtone` in `constants/colors.ts` (`colorContrast.test.ts`), used by both apps.
- **P1 · The system.**
  - The scales in `ui/tokens.css`, the guard test, and the frame in `ui/base.css`: `.view` is wide from the left edge,
    `.view.reading` takes the line length.
  - The overlay's scale in `ui/overlay-scale.css` (`--ov-line`, `--ov-head`, `--ov-body`, `--ov-small`, `--ov-pad-*`,
    `--ov-radius`).
  - The rail's and header's CSS in `study/shell.css`.
- **P2 · The shell.**
  - The grouped rail, with new glyphs (Practice 習, Mined 採, Local video 映, Text reader 読).
  - `#review` lands on Practice (`sectionFromHash`).
  - Mined is a page of its own (`study/MinedView.tsx`); a word clicked in a mined line opens in Words.
- **P3 · Today and Practice.**
  - **Today**: a lead line ("25 to review · about 5 min") and the one filled Start, then the queue table, a done-today
    and streak line, the kanji of the day and the calendar, with a quiet right column (Tama, Words, Daily, Tricky kanji).
    - The Start begins the first queue with something left, in the order Flashcards, My words, Writing (`START_ORDER`,
      `study/review/rounds.tsx`).
    - The calendar starts at the first review: at least 12 and at most 26 weeks, squares of a fixed size
      (`--calendar-cell`).
  - **Practice** (`study/review/PracticeView.tsx`): one table with no filled button. Writing progress, Cards due and
    Kanji by JLPT level moved to Stats.
- **P4 · Mined.** Three columns (`study/mined.css`, `study/mined/sources.ts`):
  - sources (All lines, then Netflix, YouTube, Crunchyroll, Songs, Video files, Pages, Text reader, each with a count);
  - the chosen source's lines;
  - the pane (`SavedLineStudy`, `SentenceStudy`).

  More details:
  - A source is one video, song, page or text (the data has no channel).
  - A row's actions show on hover, focus and the chosen row.
  - The empty state explains what Mined is and how lines arrive.
- **P5 · Library and reading pages.**
  - **Words' pane**: a hairline, the small `.button`, "The kanji" and "Where you met it" (`study/words/met.ts`).
  - **Lists**: a list opens straight away; nothing new is stored.
  - **Grammar, Questions and Connectors** at the reading width.
  - **Breakdown**: the sentence larger (`--sentence-size`). Empty, it offers six real Tanaka sentences
    (`study/breakdownExamples.ts`).
  - **Text reader**: Japanese at `--reading-size`, with two texts to try when empty.
- **P6 · Sessions.**
  - While a round runs, and on its summary, the rail is hidden (`data-session` on `<html>`, `RoundHost`).
  - Type grows with the window's height (`study/review/session.css`).
  - The writing canvas grows to about 1,150 px (`SESSION_CANVAS`, `ink/useBoardSize.ts`).
  - A summary has one primary.
- **P7 · Stats.** The three answers on top (`study/StatsAnswers.tsx`, `stats/answers.ts`), with the graphs below.
  - **Is it sticking** speaks for word cards, falls back to kanji, writing or English → Japanese under 100 reviews, and
    says "Too early to say" with none ready.
  - **Am I keeping up** counts review days in the last 14 (Yes from 10, "Partly." from 5).
  - Long titles end in an ellipsis.
- **P8 · Keys.**
  - The key set is now the one in [pc-reader.md 7.5](pc-reader.md), which overrides the keys named here.
  - **Ctrl+K runs actions** (`study/actions.ts`, shared by the palette, its tests and the Keys panel): every round, Open
    Local video, Open Text reader, the theme, the shortcuts.
  - **Starting a round** from the palette leaves a request (`review/roundRequest.ts`) that Today or Practice takes. When
    there is nothing to start, the page says so for five seconds.
  - **Gone**: the letter keys of Today and Practice, Alt + number, and key hints on buttons and the rail. Hints stay on a
    session's rating bar and controls, the video's controls and a field's own button.
  - **The palette** is a combobox for screen readers. Esc gives focus back, Enter waits while an IME composes.
  - The video's keys (`overlay/keys.ts`) are unchanged.
- **P9 · The overlay's sizes and the card.**
  - **The popup**: headword 0.6 of the line (never under 18 px), body 0.35, small text 0.26 (never under 12 px), at
    most 40% of the picture wide and 62% high, then it scrolls inside. The wheel stays inside it
    (`overlay/wheelScroll.ts`). A card on a web page sets its own 44 px line size.
  - **The panels**: one saved width (`overlay/panelWidth.ts`, `PanelResizer.tsx`). Drag the panel's left edge, use Left /
    Right (2%, Shift 5%), or Home or a double click for 30%. The width reaches each site as `--onigi-panel-share`.
    - On YouTube, `sites/youtube/columnWidth.ts` sets YouTube's `--ytd-watch-flexy-sidebar-width` while the panel is in
      the column (not in theatre mode).
    - Panels scroll their own list only (`overlay/scrollWithin.ts`).
  - **The panels' type**: the overlay's scale, from the window's height (18 / 13.5 px at 1440 tall). The lyrics are 1.2
    and 1.6 times the body. Targets are 32 px.
  - **The lyrics panel** is always dark with the shared `.button`. Its host's `pointer-events: none !important`.
  - **The card** opens and closes without pausing (3). Apple Music has no B or Esc of ours: ⓘ and ×
    (since then it has them, while its lyrics are shown; pc-reader.md 6.6).
  - **The sentence card without the AI** says one quiet line (`CARD_PROBLEM_TEXT`, `ai/translate.ts`).
- **P10 · Netflix's panel.** The see-through drawer (3). Built from the code only; the learner checks it on Netflix.
- **P11 · The low pages.**
  - Settings and Data: no boxes, two columns.
  - Daily: a puzzle sits in `.daily-stage`, `--board-width` 720 px, with a `zoom` that grows with the window (1.6 at
    2560 × 1440), and outline Play buttons.
  - Journey: on the scales. The calendar's cells and the map keep their size.

## 6. What the review found (16 November 2026)

The review looked at the real app with the learner's data, at 2560 × 1440 and 1400 × 900, and on YouTube, Netflix and
Apple Music in the learner's Chrome. It found themes that cut across screens (T) and findings (F). Each was answered by
the step named.

| | What was wrong | Answered by |
|---|---|---|
| T1 | Type small and without a system (15 px body, 11 px labels on 2560; twelve sizes on one page; 205 literals in 54 sizes) | P1 |
| T2 | No shared page frame (widths from 300 to 2,000 px) | P1 |
| T3 | Phone patterns: cards in three styles, four button kinds on one page, solid Start blocks | P3, P5 |
| T4 | Almost everything grey, so hierarchy rested on size | P1–P7 |
| T5 | Meaning colours under 4.5:1 as small text | P0 (`*Text` shades) |
| T6 | The popup and panels kept their size while the line grew | P9 |
| F1 | Lists: a 300 px table on 2560, nothing open | P5 |
| F2, F3 | The type scale; one frame | P1 |
| F4 | Review: three kinds of card, repeated panels | P3 |
| F5, F6 | Writing and flashcards too small in the window | P6 |
| F7 | The popup, transcript and lyrics panel sized apart from the line | P9 |
| F8 | Buttons: full-width filled bars, an unstyled link | P3, P5 |
| F9 | Stats: songs as raw ids, titles cut, small charts | P0, P7 |
| F10 | Contrast | P0 |
| F11 | Today's heatmap mostly empty | P3 |
| F12 | The text reader's narrow column and small type | P5 |
| F13 | Words' pane half empty, mixed controls | P5 |
| F14 | Wording (the PC file's summary, the AI's setup message, "Broken down in N ms") | P0, P9 |
| F15 | The Keys grid | P0 |
| F16 | The stamp book's ink in dark | P0 |
| F17 | Daily's board 490 px on 2560 | P11 |
| F18 | The focus ring clipped in segmented controls and missing in the overlay | P0 |
| F19 | Netflix's transcript over the picture | P10 |
| F20 | The lyrics panel's link-style controls, light over a light page | P9 |
| F21 | Empty states (Breakdown, Lists) | P5 |

## 7. The look tool

A development tool, never in the package. `npm run look` in `reader/` (`reader:look` at the root), after a build.
- **What it starts**: the real extension in Chrome on a kept profile (`reader/.e2e/review-profile`, using a copy of the
  extension at `reader/.e2e/review-extension`). `HEADED=1` shows the window.
- **Commands**: `POST http://127.0.0.1:5199/<command>`, with the arguments as JSON or a query string (the header of
  `reader/scripts/look.mjs` lists them).
  - `open` (a Study section, the player, the text reader, a URL), `size`, `theme`.
  - `click`, `hover`, `key`, `type`, `scroll`, `upload`, `drop`.
  - `shot` (PNG into `reader/.e2e/review/`), `text`, `measure` (font sizes, colours, contrast, empty space), `style`,
    `css` (a trial stylesheet over the page).
  - `wait`, `status`, `sheet`, `stop`.
- **The tour**: `look-tour.mjs` captures every screen at the chosen sizes in light and dark into
  `reader/.e2e/review/<size>-<theme>/`, with an `index.html` contact sheet.
- **The Chrome plumbing** is shared with the e2e (`reader/scripts/chrome.mjs`).
- **Safety**: only POST, only Host 127.0.0.1, never a request with an `Origin` or `Sec-Fetch-Site` header, so a web page
  can't steer it. `upload` and `css file=` read only inside the repository.
- **Notes**:
  - Send Japanese arguments as a UTF-8 file (`--data-binary @f.json`) or from Node's `fetch`, because Git Bash's curl
    turns them into `?`.
  - `word=` doesn't reach into shadow roots, so click by `x,y`.
  - `upload` on a hidden input needs its `selector`.

Since 18 November 2026 agents don't run it; the learner does, in their own Chrome.
