# Looking at Onigi Reader, then a design review of the whole PC reader

Status: planned 13 November 2026, nothing built; the learner asked for the plan to be kept for later sessions. It
replaces the plan of 3 November 2026 (Study served on localhost behind a stand-in for the `chrome.*` APIs), which was
never started. This is U1 in `work-plan.md`. Four steps, each its own session (`.\scripts\session.ps1 r0` … `r3`), in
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
  - `click`, `hover`, `key`, `type`, `scroll`, `upload` (answers a file chooser)
  - `shot` (a PNG into `reader/.e2e/review/`, the whole page or one element), `text` (what the page says, without a
    picture), `measure` (the font sizes, colours and empty space actually on the page)
  - `css` (puts a trial stylesheet over the page, or takes it off): a design idea tried on the real app with real
    data, with no source file changed
  - `stop`
- **`look-tour.mjs`**: a list of every screen and how to reach it. `tour` captures them all at the chosen sizes in
  light and dark into `reader/.e2e/review/<size>-<theme>/`, with an `index.html` contact sheet the learner can open,
  and a `sheet` picture of that page, so Claude sees twelve screens in one image before opening any in full.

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

## 5. Step R3: the direction shown · Opus, high

- The brief's direction, in two or three variations where the brief left a choice open (type scale, spacing, density,
  navigation, the overlay's relation to Study), each shown on the same four screens: Today, Words with its pane, a
  flashcard, the line with its popup.
- Made as before / after pictures with the `css` command on the real app; a static mockup only where a layout change
  cannot be shown with CSS.
- The learner picks one, or parts. Then a new plan for the redesign itself: tokens and the type scale first (U2), then
  the shell, then section by section, each checked with the tour's before and after.
