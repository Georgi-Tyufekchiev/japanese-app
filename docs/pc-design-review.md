# Looking at Onigi Reader, then a design review of the whole PC reader

Status: planned 13 November 2026; **R0 built 16 November 2026** (the look tool, section 2); **R1 done 16 November
2026** (the review, 3.1, with the overlay on YouTube, Netflix and Apple Music seen in the learner's Chrome); **R2 done 16 November 2026** (the brief, 4.1; the redesign's steps are in `pc-redesign.md`);
R3 not started. The
learner asked for the plan to be kept for later sessions. It replaces the plan of 3 November 2026 (Study served on
localhost behind a stand-in for the `chrome.*` APIs), which was never started. This is U1 in `work-plan.md`. Four steps, each its own session (`.\scripts\session.ps1 r0` … `r3`), in
this order. The redesign itself is a later plan, made after the learner has chosen a direction (5).

## 1. Why, and the way of looking

The learner is thinking of redesigning the PC reader's UI in general and wants Claude to see the app itself, not only
its code.

- **Not the localhost stand-in.** It imitates the extension, so what is reviewed is not quite the real thing; it can
  only show Study (no overlay, word popup, player or any page); and it is extra code to keep in step.
- **The real extension, steered.** `reader/scripts/e2e.mjs` already starts headless Chrome, loads the built extension,
  opens its real `chrome-extension://` pages, clicks, types and saves screenshots (about 60 in `reader/.e2e/`). It is a
  fixed test run with a throwaway profile and seeded data. Turned into a small tool Claude can steer, it shows every
  part of the reader with the learner's own data. The "web server" is then only a remote control on this PC: Claude
  sends "open Words, dark, 1920 wide, screenshot" and reads the picture.

What comes out of the four steps: the tool (2), a review of the whole reader (3), a discussion between the learner and
Fable about the design approach and its general direction (4), and that direction shown on the real app for the
learner to choose from (5).

## 2. Step R0: the look tool · Sonnet, high

New files in `reader/scripts/`. They are for development only: nothing enters the extension package and the manifest
is untouched.

- **`chrome.mjs`**: the Chrome plumbing moved out of `e2e.mjs` unchanged: start Chrome on the DevTools pipe, `send`,
  `Extensions.loadUnpacked`, `ev`, `shot`, `key`, `mouse`, `clickText`, the file chooser. `e2e.mjs` imports it and
  behaves as before.
- **`look.mjs`** (`npm run look` in `reader/`, `reader:look` at the root): starts Chrome with the built extension (the
  same permission-granted copy the e2e makes) and a **kept** profile, `reader/.e2e/review-profile`, so restored data
  stays between runs. `HEADED=1` shows the window so the learner can watch. It then listens on `http://127.0.0.1:5199`
  (this PC only) for commands:
  - `open` (a Study section, the player, the text reader, the toolbar popup, or a URL), `size`, `theme`
  - `click`, `hover`, `key`, `type`, `scroll`, `upload` (answers a file chooser), `drop` (a file dragged onto the
    page; added in R1)
  - `shot` (a PNG into `reader/.e2e/review/`, the whole page or one element), `text` (what the page says, without a
    picture), `measure` (the font sizes, colours and empty space actually on the page)
  - `css` (puts a trial stylesheet over the page, or takes it off): a design idea tried on the real app with real
    data, with no source file changed
  - `stop`
- **`look-tour.mjs`**: a list of every screen and how to reach it. `tour` captures them all at the chosen sizes in
  light and dark into `reader/.e2e/review/<size>-<theme>/`, with an `index.html` contact sheet the learner can open,
  and a `sheet` picture of that page, so Claude sees twelve screens in one image before opening any in full.

As built (16 November 2026): the commands are `POST http://127.0.0.1:5199/<command>` with the arguments as JSON or a
query string (the file's header lists them; `wait`, `status` and `sheet` are extras). Only POST, only Host 127.0.0.1, and
never a request with an `Origin` or `Sec-Fetch-Site` header (so a web page cannot steer it); `upload` and `css file=`
read only inside the repository. Notes for use: Japanese in arguments must go as a UTF-8 file (`--data-binary @f.json`)
or from a Node `fetch`, because Git Bash's curl turns it into `?`; the look tab must be in front for keys (the tool
brings it forward after every `open`); `measure` also reports the contrast of every text run and a character map of the
empty space. The tour has 20 screens (all twelve Study sections, a Words row and a kanji open, Ctrl+K, the keys panel,
the player's start, the text reader with a word card, the toolbar popup at 380 × 620); the player with a line and its
popup need a video file and come with R1 (`upload`). The extension copy is `reader/.e2e/review-extension`, so it never
collides with an e2e run.

Checks: `npm run build`, then `npm run look`; `open` Words and `shot` give a picture of the real Words table;
`npm run e2e` passes as before; `npm run reader:lint`; nothing is written into `.output`; the port answers on 127.0.0.1
only.

## 3. Step R1: capture and review · Opus, high

1. **The learner's data**: a backup and the PC file, exported from Study → Data into `C:\japanese-app\.private\`
   (git-ignored; check before use), loaded once into the review profile through Data (`upload`). A second, empty
   profile shows the empty states. The learner says their screen size; the tour also runs at 1400 × 900.
2. **What the tool reaches**: all of Study (every section, the review sessions, Ctrl+K, the practice sheet, Daily, the
   journey), the local player with the line, the word popup, the transcript and the sentence card (the same overlay
   components as on the sites), the text reader, any page, the toolbar popup.
3. **What it does not reach**: the overlay on Netflix and the lyrics panel on Apple Music need the learner's login.
   YouTube is tried with the tool, without a login. For the rest, the learner's own Chrome: through the Chrome tool if
   the learner turns it on, otherwise a short list of screenshots the learner takes into `.private\`.
4. **A count from the code**, beside the pictures: the tokens in `reader/src/ui/tokens.css`, `theme.css` and `base.css`
   against what the section stylesheets really use (font sizes, spacings, colours, radii; the 208 font-size literals of
   U2).
5. **The review**, judged against CLAUDE.md's UI standards and pc-reader.md 7 (principles, tokens, Study's layout, the
   keyboard): use of a wide screen, hierarchy, density, consistency between sections and between Study and the
   overlay, what a click does, empty states, contrast and focus.
6. **Result**: the findings are written into this file as a new section, ranked, each with its screen, what is wrong,
   the proposed change and its size, and the themes that cut across screens. Pictures for the main ones go in
   `docs/pc-design-review/`, chosen so they show no more of the learner's data than needed. Few screenshots are read
   in full: the contact sheet first, then only the screens a finding is about.

### 3.1 What R1 found (16 November 2026)

**How it was looked at.** The learner's backup (59 kanji, 594 cards, 1,549 reviews, 387 My words, 9 lists) and PC file
(6 days of Stats, 8 videos, 984 words met) loaded into the review profile. The learner's screen is **2560 × 1440 at 100%**
(the page really is 2560 wide). Tours at 2560 × 1440 and 1400 × 900, light and dark; the R0 tour at 1920 × 1080 was taken
before the learner's data, on a nearly empty profile (a few words, no lists), and stands in for the empty states. By
hand (`reader/.e2e/review/r1/`): a flashcard round, writing, the local player with a line, its popup, the transcript and
the sentence card, a Daily game, the stamp book in dark, keyboard focus on Words. Pictures in `docs/pc-design-review/`
(`r1-*.png`, none showing the learner's history). Pixel figures below are real ones (the screenshots are 2560 wide; the
pictures Claude reads are scaled down by 1.28 and were converted back).

**Coverage.** Judged in full at 2560 light: Today, Review, Words with its pane, Lists, Breakdown, Grammar, Stats, the
Keys panel, the text reader's card (dark), a flashcard, writing, a round's summary, a Daily game, the player, its popup
and transcript. Measured in dark: Today, Words, the journey, the stamp book. Seen on the contact sheets only: Kanji and
a kanji's page, the journey's map, Data, Settings, Daily's list, Ctrl+K, the toolbar popup, everything at 1400 × 900.
**The sites, in the learner's own Chrome** (the Chrome tool, later the same day; window maximised, page 2560 × 1223):
YouTube (a line, a word's popup, the transcript, the sentence card), Netflix (a line with its English, a popup, the
transcript), Apple Music (the lyrics panel). Looked at only: one popup opened on each video, nothing marked, saved or
rated. Sizes there are read from screenshots (the overlay's shadow root is closed), so they are about ±2 px. Not
reached: the any-page popup, the practice sheet, a truly empty profile (the tool has one profile).

**The count from the code** (all 25 stylesheets, `src/` and `entrypoints/`, the generated colour files left out):

| | through the tokens | literals | note |
|---|---|---|---|
| font sizes | 110 (`--text-sm/md/lg/xl`: 13, 15, 20, 28 px) | **205, in 54 distinct sizes** | 163 px, 29 rem, 13 em |
| spacing (padding, margin, gap) | about 350 declarations use a `--space-*` | about 210 use only px literals | 2, 4, 6, 8, 10, 14 px most common; 6, 10 and 14 are not on the scale (4, 8, 16, 24, 40) |
| radii | 72 | 68 | 8 px most often (as `--radius-sm`, written out), then 50%, 3, 4 px |
| colours | | 37 hex, 23 rgba | the hex are Daily's plum and the stamp book's paper and ink, illustration rather than slips |

The token scale has four sizes; the page uses up to twelve (Today: 8, 9.9, 11, 12, 13, 15, 18, 20, 22, 24, 28, 32 px).
The overlay's stylesheets (`entrypoints/*.content/`, `src/overlay/`, `src/lyrics/`) never load `tokens.css`: they size in
`em` from the line (right for the line, which grows with the video) and in fixed px for the popup and panel (see T6).
Daily sizes everything in `rem`. Fixing U2 is therefore one scale for Study and a second, line-relative one for the
overlay, not 205 separate edits.

**Themes that cut across screens**

- **T1. Type is small and has no system.** Body text is 15 px and labels 11–13 px on a 2560 screen at 100%; the
  uppercase card labels are 11 px. Twelve sizes on one page. This alone makes every page look emptier than it is.
- **T2. No shared page frame.** Today, Review, Breakdown, Grammar and Stats are held to 2,000 px and centred; Words and
  Lists start at the rail and use the whole width; Lists' table is 300 px; the text reader is a 730 px column; a round's
  summary is 720 px; a Daily game's board 490 px. On 2560 the frames differ by more than 1,500 px.
- **T3. Phone patterns are still there.** Review is a page of cards in three different styles, with solid amber and
  sage Start blocks; buttons come in at least four kinds on one page (Today: a filled pill, a full-width filled bar with
  underlined text, an outline pill, text links), plus native `<select>`s beside pills. pc-reader.md 7.1 asks for the
  opposite ("figures in one bar or a table, not tiles").
- **T4. Almost everything is grey.** On Today 946 of about 1,200 characters are in `--text-secondary` (`#6f685e`) and
  182 in the primary ink, so hierarchy rests on size alone, and the sizes are small (T1).
- **T5. Meaning colours fail contrast as small text.** Light: sage kun readings on the surface 3.11:1; white on
  Strong's teal 3.07, on sage (N5) 3.16; vermilion "Missed" 3.85; the rail's active indigo on its soft tint 4.45. Dark:
  the rail's active item 3.93 (Today, Words and the journey otherwise pass). They come from `constants/colors.ts`,
  shared with KanjiApp, so the fix is a text shade per meaning colour (both apps) or larger text.
- **T6. The popup and panel keep their size while the line grows.** Seen on the local player, full window at 2560: the
  line is 52 px, the popup's headword 30 px and its body 12–15 px (pc-reader.md 7.3 fixes the popup at 360 px wide on
  purpose); the transcript panel stays about 375 px wide, its sentence card wrapping the chunks with the rest of the
  panel empty. **The sites confirm it.** YouTube (player 1,801 px wide): line about 46 px; popup about 530 px wide,
  headword 29 px, meanings 15 px; transcript about 690 px wide (YouTube's side column) with Japanese at 13 px.
  Netflix (picture about 2,170 px wide): line about 49 px, English 20 px; popup about 390 px wide, headword 23 px,
  meaning 13 px; transcript about 390 px wide **laid over the picture's right edge** (Netflix has no side column),
  Japanese 13 px and English 12 px, long lines cut with "…", its header on two lines. Apple Music: the lyrics panel about
  430 px wide over Apple Music's page, lyrics 17 px, so a line wraps after about eleven characters. Everything the
  learner reads closely while watching is set smaller than the line it explains.

**Findings, ranked** (size: S an hour or two, M a day, L more)

| # | Screen | What is wrong | Proposed change | Size |
|---|---|---|---|---|
| F1 | Lists (`r1-lists-2560.png`) | A 300 px table of nine lists on 2560; "Pick a list, or make one." floats in the empty right; names cut ("MNN 1-8 · expressio…"); "Add course lists" wraps to a second row with the screen empty | Open the last (or first) list in the pane straight away; the list column a pane of about 400 px; the three buttons in one row | S–M |
| F2 | All (T1) | Four-step scale against 54 sizes in use; 15 px body on 2560 | One type scale sized for a desktop monitor, applied everywhere (U2); a second, line-relative scale for the overlay | M–L |
| F3 | All (T2) | Each section picks its own width | One rule: tables and panes use the whole width, reading pages a centred measure; which pages are which is for R2 | S once decided |
| F4 | Review (`r1-review-2560.png`) | Cards of three kinds, solid Start blocks, four practice tiles reaching 80% of the row; Writing progress and Cards due repeat Today | Today's queues and the practice kinds as one table each, with keys in a column; drop the repeated panels or make them one bar | M |
| F5 | Writing (`r1-writing-2560.png`) | The canvas is about 760 px square on a 1440-high screen (a sixth of the area); the prompt's word 〇日 is about 15 px with 9 px furigana | Canvas to the height left after the toolbar (about 1,150 px here); prompt type larger; whether the rail stays is for R2 (7.4: "Review uses the full window") | S |
| F6 | Flashcard (`r1-card-back-2560.png`) | The card is about 1,240 × 510 px, 17% of the screen; the meaning is 20 px and the rating labels 13 px | Card and type scale with the window (the rail as F5) | S |
| F7 | Word popup, transcript, lyrics panel (`r1-player-popup-2560.png`) | T6, on the player and on YouTube, Netflix and Apple Music | Size the popup from the line (or the video), the panels a resizable share of the width with type to match; how far is for R2 | M |
| F8 | Buttons everywhere (T3) | Four button kinds on Today; full-width filled bars (Today's Play, Words' Write an example, writing's Reveal) shout; "Tama is on the road" is the browser's unstyled link (`#0000ee`, visited purple); a round's summary has two filled primaries and actions on three rows | One filled primary per screen, the rest `.button outline` or plain links in the link colour; no full-width filled bars | S |
| F9 | Stats | **A bug:** songs show as raw ids (`applemusic:1542182776`): the titles come only from the watch log (`stats/insights.ts` 54) and Apple Music never writes to it, so the learner sees this too. Titles cut at 34 characters with no ellipsis ("My Happy Marri", `StatsLearning.tsx` 75) in a 256 px column beside 1,650 px bars for 1–8%; the two calibration charts are about 200 px squares; the top bar holds two figures and two thirds of nothing | Keep the song's title where the song is met (or record songs in the watch log); ellipsis and a wider label column; bars to a fixed share; charts larger; the figure bar filled or shortened | S–M |
| F10 | Contrast (T5) | As T5 | A darker text shade of each meaning colour for small text (in `constants/colors.ts`, so both apps) | S (both apps) |
| F11 | Today | The 26-week heatmap is 23 days of colour and 159 empty boxes; the bottom row is ragged, Tricky kanji alone on its line, Daily puzzles half empty | Heatmap from the first review (or 12 weeks until there are more); the bottom row laid out to fill | S |
| F12 | Text reader | A 730 px column with Japanese at about 20 px, on a page whose whole job is reading; the word card covers the next line | A larger reading size and measure; the card placed beside the text or below the line it is about | S–M |
| F13 | Words, a row open | The pane's lower half is empty; one row mixes pills, a native select and text links | Fill the pane (forms, the kanji, where it was met, as 7.4's sketch); one control style | S–M |
| F14 | Copy | "984 words of words met in videos", "7 settings of settings" (`pcFile.ts` 448); in the review copy the sentence card shows "Ollama refused Onigi Reader: it has to be named in OLLAMA_ORIGINS" (its extension id differs; on the learner's PC the card says "✦ Translating on this PC…", so this is only how a failure reads); "Broken down in 24 ms" on Breakdown | Reword the summary; the AI's setup problem in Settings, a quiet line on the card; drop the timing | S |
| F15 | Keys (?) | Each table starts its description column at a different place; the journey's zoom keys render as long dashes ("— + —") | One column grid for all tables; real key caps for + and − | S |
| F16 | Stamp book, dark | The book keeps its light paper (`#fffaf0`, `#e9dfc9`, `journey.css`) but takes the dark theme's secondary text (`#a39a8d`): 2.1–2.67:1 | Paper-coloured ink tokens for the book, the same in both themes | S |
| F17 | Daily, a game (`r1-daily-game-2560.png`) | The board is about 490 px wide, 91% of the page empty, its words 18 px; Submit, Shuffle and Deselect are three button looks | A board sized to the screen (tiles and type larger); buttons as F8 | S |
| F18 | Focus | The global ring works in Study, but inside a segmented control (Words' Words I've met / Next to learn …) it is clipped to a thin line on one edge; the overlay never loads `tokens.css`, so the popup's buttons may have no ring (not checked) | Inset ring (`outline-offset: -2px`) inside segmented controls; the same `:focus-visible` rule in the overlay's CSS | S |
| F19 | Netflix, the transcript | The panel lies over the right edge of the picture (pc-reader.md 7.3 draws it beside the video) | Shrink the picture beside the panel, as the local player does, or let the panel take the black bar only | M |
| F20 | Apple Music, the lyrics panel | Its controls (ふりがな, romaji, Prepare, the timing steps) are underlined links, not the shared `.button`; the panel is light over a light page while the video overlay is dark | Controls as `.button` (CLAUDE.md 18: one `.button` on every page); its theme decided with T6 in R2 | S |
| F21 | Empty states (the nearly empty 1920 tour, thumbnails only) | Breakdown empty is an input and one line on a blank page; Lists empty is the same "Pick a list" | A short "try one of these" with sentences from the corpus; Lists as F1. Check on a truly empty profile | S |

**What works and should stay.** The Words table (the densest and most useful screen at 2560); Grammar's list and
pattern side by side; the card back (the answer beside the question, ratings as one bar with a coloured top edge); the
Keys panel's completeness; the global indigo focus ring in Study (`tokens.css`); dark Today and Words, which pass
contrast apart from the rail; the line on the video, quiet until hovered.

**Left over, small.** The practice sheet and the any-page popup with the look tool; Settings, Data and Kanji opened in
full (line length of Data's and Stats' paragraphs at 2,000 px). Neither changes the themes; R2 can start without them.

**Open for R2.** How wide a reading page is on 2560 (T2), and whether Study grows with the screen or stays a fixed size
in more space; whether sessions hide the rail (F5, F6); how much the overlay's popup may grow over a video (T6).

**Notes on the tool** (fixed or to fix in `look.mjs`): `drop` was added (a file dragged onto a target; the player's
subtitle file needs it). `upload` with `text` fails on a hidden `<input>` whose button calls `.click()`; give the input's
`selector` instead (Data's second input: `input[type=file]:has(+ .data-buttons)`). `word=` does not reach into shadow
roots (the overlay's line): click by `x,y`. The tour shoots the Keys panel mid-animation. There is no `eval`.

## 4. Step R2: the discussion with Fable · Fable, high, with the learner present

The learner's request: after the review and before anything is drawn, talk the design approach and its general
direction through with Fable, so the redesign comes out better. It is a conversation, not a report handed over.

- **Fable prepares**: reads the review (3) and its pictures, CLAUDE.md's UI standards and pc-reader.md 7, and starts
  the look tool so any point can be shown on the real app during the talk.
- **What is talked through**, one subject at a time, Fable giving its own view and saying where it disagrees:
  - how the reader is really used: while watching, while studying, with the keyboard or the pen, on which screen
  - what the learner likes and dislikes today, and in other apps they use
  - the character of the design: how far the quiet editorial look goes on a wide screen, against a denser tool
  - Study's shape: the rail, the tables and panes, how much one screen holds
  - the overlay, the popup and the panel: how they relate to Study, and how little they may show over a video
  - type, spacing and colour as one system for both (U2 belongs here)
  - what must stay as it is, and what is out of bounds
- **Quick trials** with the `css` command where words are not enough: a before and after of one screen, on the spot.
- **Result**: a design brief of about a page, a new section of this file: the agreed direction, its principles, what
  stays, what is left open. Written by Fable at the end and read back to the learner before it is saved.
- Nothing in the app changes in this step.

### 4.1 The brief (16 November 2026)

Agreed between the learner and Fable, read back to the learner before it was saved. The steps that build it are in
`pc-redesign.md`.

**How the reader is used.**

- The learner does not study on the PC yet. Reviews happen on the tablet.
- The plan for the PC is flashcards and word review, and above all sentence breakdowns and mining from Netflix,
  YouTube and songs. That is the main goal.
- Writing is mainly on the tablet. It stays on the PC too (a Wacom).
- Chrome is always full screen on 2560 × 1440. The theme is mainly dark.
- The overlay has not been used for real watching yet.

**What is wrong, in the learner's words.** It looks like a phone app translated to the PC: weirdly spaced, no design
approach, some screens too stacked (Review, Today), many separate boxes, and hard to tell what is what. The causes:
every page was built on its own; a card is the only way anything is grouped; no page says what it is for; the rail is
twelve flat items that hide the main goal.

**Direction: a quiet desk tool, not a dashboard.** The calm editorial look stays, carried by type and space.

**Principles**

1. **A page answers one question, and the answer comes first.** Everything else on the page is detail. Today: what do
   I do now (what's due, and one Start). Stats: is this working (two or three plain answers on top, the graphs below).
   Review becomes Practice, a plain list of practice kinds; the queues live on Today only.
2. **Structure comes from columns, headings and alignment.** A box is for a real object (a flashcard, a popup).
3. **One frame.** Every page starts at the same edge. Tables take the full width; reading pages take a line length.
   This replaces "pages grow to 2,000 px and stay centred".
4. **The rail is grouped by what the learner does.** Today; Practice; Library (Words, Kanji, Grammar, Lists); Mined
   (its own group: lines by source, each opening its breakdown and card); Read and watch (Breakdown, Text reader, Local
   video); low and quiet: Stats, Journey, Daily, Data, Settings.
5. **Few keys.** This replaces "every action has a key". About a dozen keys, for what is done hundreds of times: Space
   and 1 to 4 in a session; previous, replay, next, popup and mine on a video; Ctrl+K. The rest is a click, or Ctrl+K,
   which runs actions as well as searching. Key hints show only where they are used, not on every tile.
6. **The overlay looks up and collects; Study is where studying happens.**
   - Two depths: the popup is the glance, and one key opens the line's card in the panel, with the video paused. The
     card never opens on its own.
   - While playing, one line and nothing else. While paused (opening a popup pauses the video), the popup takes the
     room it needs, sized from the line. This replaces the fixed 360 px.
   - Panels sit beside the picture, never on it, at a width the learner can drag, with type sized for reading.
   - Everything the reader adds to a site is one family: dark, with the shared buttons, the Apple Music lyrics panel
     included.
   - For now only sizes and placement change. Finer choices wait until the learner has watched with it for a few weeks.
7. **Type, spacing and colour are one system.**
   - Type: the body size stays, since the learner finds it fine. The 54 sizes become five or six, with a floor under
     the smallest. The overlay has its own scale, measured from the line.
   - Spacing: one scale.
   - Colour: only where it means something. Content is in the primary ink and grey is for side notes. One colour marks
     the action on a page. No solid amber or sage Start blocks.
   - Dark comes first, with light as the check.
   - Contrast: a text shade of each meaning colour in `constants/colors.ts`, for both apps.

**Stays.** The Words table; Grammar's list with the pattern beside it; the card back and its rating bar; the line on
the video, quiet until hovered; the meaning colours and shared words; Yu Mincho and Yu Gothic UI; Tama and the journey,
sitting low.

**Out of bounds.** No feature is removed or changed in what it does, and the data is untouched: things move, merge or
go quiet. The only additions are Mined as a place and Ctrl+K running actions. KanjiApp's screens are untouched apart
from the contrast shades. The learner thinks the phone's UI needs attention too; that is a separate, later topic.

**Not design, can be done any time.** F9 (song ids in Stats), F10, F14, F15, F16, F18.

**Already decided in pc-reader.md 7, to be built.** F4, F5, F6, F8, F19, F20.

**Left open for R3.** The rail's names and order; which answers lead Stats; the line length of a reading page, and
whether it sits left or centred; how large the popup grows from the line; one slightly larger type setting beside the
current one, as a check; whether Japanese is set larger than the English beside it.

## 5. Step R3: the direction shown · Opus, high

- The brief's direction, in two or three variations where the brief left a choice open (type scale, spacing, density,
  navigation, the overlay's relation to Study), each shown on the same four screens: Today, Words with its pane, a
  flashcard, the line with its popup.
- Made as before / after pictures with the `css` command on the real app; a static mockup only where a layout change
  cannot be shown with CSS.
- **Sharpened by the brief (4.1), which wins over the two points above where they differ.** Drawn in dark at
  2560 × 1440, light as a check. The screens: Today, Practice, Stats, Words with its pane, Mined, the line with its
  popup and panel, with the grouped rail on each (the flashcard stays as it is, so it leaves the set). These are
  layout changes, so most need a static mockup built from the real page's markup and tokens; the `css` command serves
  the type, spacing and popup-size choices. Variations only where `pc-redesign.md` 3 has a choice; the learner's picks
  are written into that section, and any step they change is corrected there.
- The learner picks one, or parts. Then a new plan for the redesign itself: tokens and the type scale first (U2), then
  the shell, then section by section, each checked with the tour's before and after.
