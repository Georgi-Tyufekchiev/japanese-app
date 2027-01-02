# Onigi Reader's interface standard (the PC)

These are the rules every session follows when it builds or changes UI in `reader/`. The overlay on YouTube,
Netflix and Apple Music, the local player, the any-page card and the Study pages are all covered.

**Precedence**, highest first:

1. docs/rules.md 18
2. The desktop brief, [pc-next/README.md](pc-next/README.md): frame, rail, desktop sizes and the dark ground
3. The brief, the scales and the page questions in pc-redesign.md 1, 2, 3 and 4 (where 2 doesn't replace them)
4. This doc
5. The skills

This doc adds the craft rules those don't spell out, and the places where the code doesn't follow them yet
(section 14). It doesn't repeat the brief or the scales: read those first. The phone has its own standard:
[ui-standard-phone.md](ui-standard-phone.md).

It draws on three review skills, `make-interfaces-feel-better`, `ui-ux-pro-max` and `unslop`, applied to this app.
Section 2 lists the parts of those skills that don't apply here.

## 1. Direction

- **Product**: a quiet desk tool beside the videos, songs and texts the learner watches and reads. It looks up a word, collects a line, and studies what was collected. It is not a dashboard.
- **Character**: calm, exact, a little warm. Dark first, at 2560 × 1440. Light and 1400 × 900 must not break, and everything stays reachable at 1280 × 720 and at 125% zoom.
- **World**: the same paper and ink as the phone, read at a desk at night. Mincho headwords, hairlines, one ink colour per meaning.
- **Moments**: where the richness goes (section 12).
  - the line on the video
  - the breakdown's sentence
  - the word popup's headword
  - the journey's painted map
- **Signature**: a kanji glyph for each place. The rail names every page with one kanji in Mincho (今 習 語 字 法 帳 採 文 旅…). The 鬼 control sits in the site's player bar. Keep it to those two places, and don't add kanji glyphs as decoration elsewhere.

From the brief:

- a page answers one question, and the answer comes first
- structure comes from columns, headings, hairlines and alignment, not boxes
- one frame
- one filled primary
- few keys
- while a video plays: one line and nothing else

## 2. How to use this doc

- **Before** a UI change, read pc-redesign.md 1 (rules for design work), the page's question in pc-redesign.md 4, and the sections here for what you touch.
- **After**, go through the checklist (section 15) and run the reader checks from PowerShell:
  - `npm run reader:test`
  - `npm run reader:typecheck`
  - `npm run reader:lint`
  - `npm run build` in `reader/`
- **No Chrome**: sessions don't start Chrome (no look tool, no e2e). The learner looks in their own Chrome. Say what they should look at.
- **Gaps** (section 14): fix one when you are already in that file, then delete the line. Don't sweep.
- **Reviews**: use the skills' review formats with this doc as the direction.
- **Parts of the skills that don't apply here**:
  - `unslop`'s landing heroes, generated scenes and story video don't apply.
  - Its "app shell" proportions are already set: a rail of 216, 250 or 296 and one centred frame (section 3).
  - `ui-ux-pro-max`'s icon library default (Phosphor) and its mobile-only rules (safe areas, haptics, Dynamic Type) don't apply.
  - `make-interfaces-feel-better`'s 40 px hit areas and `scale(0.96)` do apply. Shadows for elevation apply only to floating objects (section 4).

## 3. Spacing and layout

- **Scale**: spacing, padding, margin, gap and radius come from `reader/src/ui/tokens.css`:
  - `--space-xs/sm/ms/md/lg/xl` = 4/8/12/16/24/40
  - `--radius-sm/md/lg/pill`
  - in a window of 2200 and up the extension pages grow the spacing to 5/10/15/20/30/48 (`ui/desktop.css`)
  - over video, the `--ov-*` formulas in `overlay-scale.css`

  `cssScale.test.ts` fails on a px literal in those properties, and its allowlist stays empty.
- **Widths and heights** aren't guarded. A page's fixed widths are named custom properties at the top of its CSS, as `mined.css` does (sources 232, lines 340–540). Never a bare px buried in a rule.
  - Reading text uses `--reading-width`.
  - Tables are full width.
- **The frame** (`study/shell.css`, `ui/desktop.css`):
  - Every page is one frame, centred in the pane: at most `--frame-max` (100 × `--desk-rem`) with `--frame-side` padding,
    `--frame-top` above the title.
  - Its header is `PageHeader` (`ui/PageHeader.tsx`): one `h1` (`--text-title`), then at the right a fact (`note`) and the
    actions, with tabs or filters on a second line.
  - Reading pages add `.reading`: their line length starts at the frame's left edge. Prose is never centred.
  - Two columns are `.columns` (about 2:1), an index with its detail `.index-detail` (about 1:3); both stack at 1250.
  - Loading, empty, filtered-empty and failed are `ui/States.tsx`.
  - Sessions take the full window with no rail.
- **Breakpoints**: 1250 (columns stack), 1700 and 2200 (sizes grow, `ui/desktop.css`), and the rail's 950 and 760 of
  height (its gaps close). A new breakpoint needs a reason in a comment.
- **Grouping**: space inside a group is smaller than between groups. A section title sits 8 above its rows and 24 or more below the section before.
- **Same thing, same size**:
  - All rows in a list share one height and one gap.
  - Rail rows share one height, with the glyphs in one column.
  - Numbers align right in a tabular column.
- **Layers** (`z-index`): use the existing levels, never a new number.

  | Level | Used for |
  |---|---|
  | 1–3 | inside a component (Netflix's host uses 2–3) |
  | 10–11 | sticky rows and bars |
  | 20 | the palette |
  | 30 | hover cards |
  | 50 | the keys panel |

  Site hosts stay where the site code puts them: YouTube 41, under YouTube's controls; Apple Music and any-page at the top.

## 4. Colour and surfaces

- **Source**: colours come only from the generated variables (`constants/colors.ts` → `npm run theme` → `theme.css` / `overlay-theme.css`). No hex or `rgb()` literals in `.css` or `.tsx`. The overlay and Study are clean today, so keep them that way.
- **Changes**: a new colour role goes into `constants/colors.ts` and is generated, so the phone and the PC stay one palette.
  One exception: the extension pages' dark neutrals are the reader's own (`scripts/desktop-palette.mjs`), written into
  `theme.css`'s dark blocks and the local video page's `player-theme.css`, never into `overlay-theme.css`. It adds
  `--rail`, `--selected` and `--control-border` (a field's edge, 3:1), each used with a fallback for light.
- **Meanings** (pc-reader.md 7.1):
  - **Word states**: new indigo, learning amber, known sage.
  - **Vermilion**: a miss, never a word state.
  - **Main ink**: primary ink for content, `--text-secondary` for side notes.
  - **Accent**: one colour for the page's action.
  - **Small text**: small coloured text uses a `*-text` shade.
- **Surfaces**: `--background` → `--surface` → the soft tints, with 1 px `--border` hairlines for structure.
  - A box (surface plus border or shadow) is for a real object: a flashcard, a popup, a result, a dialog.
  - Sections, lists and settings get no box.
- **Elevation**:
  - Only objects that float over other content get a shadow: the word popup, menus, the palette, the keys card, hover cards.
  - Use one of two values:
    - `0 8px 28px` black at 45% for popups and menus
    - `0 16px 48px` for the palette and dialogs
  - Only the first has a token, `--shadow-popup` (section 14).
  - Nothing else gets a shadow, a glow or a gradient. The one exception is Netflix's see-through drawer, which fades with `--shade` → `--shade-clear`.
- **Over video**:
  - The line is light ink on the translucent `--scrim` band.
  - Everything the reader adds to a site is one family: dark, the shared buttons, the overlay variables (`OVERLAY_COLORS`).
  - Nothing else sits on the picture while it plays.

## 5. Type

- **Sizes**: `--text-*` only (12, 13, 15 body, 18, 22, 28; from 1700 body 16 and from 2200 body 19, with the rest in step,
  `ui/desktop.css`), `--text-title` for a page's `h1`, `--text-display` 40 for the Words headword, and `--ja-scale` 1.2 for Japanese beside English. Over video, `--ov-head/body/small`, never less than `--ov-floor`.
- **Families**:
  - `--font-kanji` for headwords and the rail glyphs
  - `--font-ui` for Japanese text
  - `--font-latin` for English
- **Weights**: two weights, 400 and 600. Hierarchy comes from size and colour first. No 700 or 300 in new CSS.
- **Line height**: 1.5 for body (the default) and 1.2 for headings and large numbers. Japanese reading text with furigana uses its page's own value (the text reader, the breakdown). Any other value needs a comment.
- **Wrapping**: `text-wrap: balance` on headings, `pretty` on paragraphs. The shell sets both for `.view h1` and `.view p`, so new heading styles inherit or repeat them. Long tokens (URLs, file names) get `overflow-wrap: anywhere`.
- **Numbers**: times, counts, stats and anything that changes use `font-variant-numeric: tabular-nums`, in one format per page.
- **Smoothing**: `-webkit-font-smoothing: antialiased` on the root of every document and shadow root.
- **Case**: sentence case. Uppercase only for tiny status tags. No negative tracking on small text, and no italic for emphasis.

## 6. Icons and glyphs

- **Icons**: inline SVG, one component per icon in `reader/src/ui/` (as `SpeakButton.tsx`). No icon library.
  - **Colour**: `stroke="currentColor"`, so states come from CSS colour.
  - **Stroke**: 1.5 beside 400 text, 2 beside 600 text.
  - **Size**: 16 or 20 px. Round caps and joins.
  - **Style**: outline by default. Filled only for the active state.
- **Text glyphs** are allowed, set in the UI font:
  - `✦` marks AI text and amber guidance
  - `·` is the metadata separator
  - `→` names a direction or a destination ("Open →", "Settings → Backup")
  - `▾` opens a disclosure
  - `×` closes
  - `✓` marks known
  - the player's `▶` / `❚❚`
  - `?`, only as the label of the `InfoButton`
- **Not allowed**: colour emoji anywhere (🔇 🔊 ⛶ 🗗 are a gap, section 14), and new glyph icons beyond this set. Draw an SVG instead.
- **Accessibility**: an icon beside a text label gets `aria-hidden="true"`. An icon-only button gets an `aria-label` and, when it toggles, `aria-pressed`.

## 7. Copy

- **Voice**: plain, calm, direct.
  - First person for the learner's own things ("I know this word", "My words").
  - Second person in guidance.
  - A Stats heading may be the learner's question ("Is it sticking?").
- **Case and punctuation**:
  - Sentence case everywhere. Only names keep capitals.
  - Short strings (headings, buttons, labels) have no trailing period. Empty states and errors in full sentences keep theirs.
  - No exclamation marks.
- **Say less** (the learner's rule, 20 November 2026). A page names things and shows them; it doesn't explain them.
  - **Labels and buttons**: 1–3 words.
  - **Page intros**: no `.view-header p` that restates the heading or describes the page ("Is this working? Three plain answers first…"). A muted line under the `h1` only holds a fact: a count, a date, a status.
  - **A setting's detail**: one line, about 8 words, saying the effect, never the mechanism.
  - **Empty states**: "Nothing … yet" / "No … yet", plus at most a few words on how it fills ("No lists yet: add the course lists or import a word file"). When a button or list below already says how, the words go.
  - **Tooltips** (`title=`): at most about 8 words. Never the only place an important fact lives.
  - **Key descriptions** (`ui/shortcuts.ts`): a few words each ("The line's sentence card"), not a sentence per site.
  - **No "Click X to …"** for what a click obviously does. No advice the learner didn't ask for.
  - **Behind a ?**: how something works goes behind a `?`. That means the AI and what stays on the PC, clip recording, what the PC file keeps, merge rules, the link's setup steps, file formats, Stats' chart readings, scheduling limits. The `?` is `InfoButton` (`reader/src/ui/InfoButton.tsx`): a quiet round `.button.small.quiet`, aria-label "About …" (what it explains, e.g. "About Backup folder"), beside the heading or setting. Settings rows take it as the `info` prop of `Setting` / `Toggle` (`study/SettingsView.tsx`), which puts it right after the label. It opens a small popover below it in the keys card's style (`--shadow-popup`), one at a time, closed by Esc (focus returns to the button), a click outside or a second click, with at most a few short lines. A plain `<details>` with a muted `summary` (as Lists uses) is fine for a longer block inside a page.
  - **The test**: delete the sentence. If the learner wouldn't miss it while doing the task, it stays deleted, or goes behind the `?`.
  - **Not covered**: grammar points and reference text are content, not chrome.
- **Errors**: say the cause and the fix in one sentence ("No translation: Ollama isn't running on this PC").
- **Typography**:
  - `…` (one character) while loading ("Loading lines…").
  - `·` between facts ("25 to review · about 5 min").
  - Typographic apostrophes (’).
- **AI text**: always marked ✦ and never presented as a human translation (`translation_by`).
- **The learner's words** (pc-reader.md 7.1): "list" (never "tag"), "My words", "Tricky kanji", "Mined lines".

## 8. Controls

- **Buttons**: there is one `.button` (`reader/src/ui/base.css`).
  - **Colour variants** set `--button-color`: `.indigo`, `.sage`, `.amber`.
  - **Weight variants**: `.outline` (and `.outline.on` when switched on), `.quiet`, `.small`.
  - **Primary**: one filled `.button` per page or popup. Everything else is outline or quiet.
  - **Exceptions**: the video controls and the local player's bar are their own family. No new button classes.
- **Hit areas**: at least 40 × 40 in dense UI, never under 24 × 24. A smaller visible control extends its hit area with a pseudo-element, as `.small` does (`::before`, `inset: -7px 0`). Hit areas never overlap.
- **Elements**: real `<button>` for actions and `<a>` for places. Never a `div` with `onClick`. Clickable things show `cursor: pointer`.
- **States**:
  - Every control has hover, `:focus-visible`, active and disabled, inside the palette.
  - **Hover**: a quick colour or surface change.
  - **Press**: `scale: 0.96` (`.button` does it), off under reduced motion.
  - **Disabled**: opacity 0.5, the `disabled` attribute, `cursor: default`.
- **Focus**:
  - The global ring (`2px solid var(--indigo)`, offset 2) is the focus style. Selection is a fill, never the ring.
  - A layer over the page (search, keys card, practice sheet) keeps its keys from the page under it
    (`study/CommandPaletteKeys.ts`), and closing it gives the focus back to what opened it.
  - `outline: none` only where a replacement ring or a visible selection takes its place, as the palette input and the panel resizer do.
  - Sticky bars and panels never hide the focused control.
- **Keys** (pc-reader.md 7.5):
  - **Where they live**: every key is in `reader/src/ui/shortcuts.ts`.
  - **Typing**: keys never act while the learner types (`isTyping`).
  - **On video**: they avoid the sites' own keys.
  - **Study**: about a dozen keys, the rest on Ctrl+K, and `?` lists them.
- **Key hints**: a `<kbd>` hint shows only on the control that key triggers, as a small keycap.
- **Drag**: every drag (list chips, the panel width) also has a click or key way.

## 9. Motion

- **Transitions**:
  - Name the properties: `transition-property: background-color, border-color, color, opacity, scale`. Never `transition: all`.
  - Animate only colour, opacity and transforms. Never width, height, top, left, margins or large blurs.
- **Durations** (no tokens yet, section 14):
  - 120 ms for state changes (hover, press), as `.button`.
  - 150–200 ms for fades and menus opening, a few px of rise from where they open.
  - Exits are shorter than entrances.
  - Easing `ease-out`, or `cubic-bezier(0.2, 0, 0, 1)` for cross-fades.
- **Reduced motion**: anything that moves or scales has a `prefers-reduced-motion: reduce` rule that removes the movement. Colour and opacity changes may stay.
- **Restraint**:
  - No looping motion except the journey's art, which stops under reduced motion.
  - Nothing animates on a key press the learner repeats (rating cards, stepping lines) beyond the state change.
  - At most one entrance on a page.
- **On the video**: only the line changes. No entrance animations, nothing that pulses.
- **Interruptible**: use CSS transitions for interactive state, so a new state cancels the old one. Keyframes only for one-off sequences (journey).

## 10. Accessibility

- **Contrast**: `*-text` shades and fills are held at 4.5:1 by `utils/__tests__/colorContrast.test.ts`. A new pair gets a line there.
- **Colour is never the only signal**:
  - a word state has its underline and its label (Known / Learning / New)
  - a miss has its word
- **Headings**: one `h1` per page, in order (`h2` for sections). The page's main region gets focus after a route change.
- **Status**: changes (saved, translated, copied) are announced in a polite live region and never steal focus.
- **Keyboard**: everything works from the keyboard in visual order, and Esc closes the top layer.
- **Outside data** (subtitles, page text, lyrics) is rendered as text, never as HTML: the lint rule, pc-reader.md 10.2.

## 11. The overlay and the player

- **Popup**: the word popup scales with the line (`--ov-*`), is at most 40% of the picture wide, scrolls inside itself (`overscroll-behavior: contain`), and its actions stay at the bottom. `cssScale.test.ts` holds these.
- **On the picture**: while a video plays the picture shows one line. Panels open beside it (one saved width, 20–50%), never over it.
  - **Netflix**: the panel is the see-through drawer.
  - **YouTube**: the overlay host sits under YouTube's own controls.
- **Popup content**: the popup looks up and collects (Known, Save to…, the line, a quiet grammar row). Studying happens in Study, so don't add drills or charts to it.
- **Isolation**: every site's UI lives in a shadow root with `overlay-theme.css` imported first and the shared `.button`. Site code stays in `reader/src/sites/`. Netflix seeks only through the player.
- **The local player's bar**: the controls are their own family. Their icons still follow section 6.

## 12. Moments: where the richness goes

- **The moments**:
  - **The line on the video**: the word-state underlines.
  - **The breakdown's sentence**: `--sentence-size`, display × `--ja-scale`.
  - **The Words headword**: `--text-display`.
  - **The journey's painted map**: painted plates and sprites, never watercolour faked in SVG.
- **Around them**: a page has at most one moment. The chrome around it stays quiet: no extra colour, boxes or motion competing with it.
- **Decoration**: no decorative filler (blobs, gradients, glowing grids, sparkles, a badge on every card). If a page feels empty, the fix is the frame, the type and the space.
- **Charts** (Stats): a muted grid, muted tabular labels, one accent for the series that matters. One main chart per answer, with smaller views of a different kind (a ranked list, a short table).

## 13. What the tests guard

- **Guarded today**:
  - `reader/src/ui/__tests__/cssScale.test.ts`:
    - no px literal in font sizes, padding, margin, gaps or radii (empty allowlist)
    - the token values
    - `--reading-width` on `.view.reading`
    - the overlay formulas and the popup's width and scroll
  - `reader/src/ui/__tests__/desktop.test.ts`: the desktop sizes, the dark ground's contrast, and none of it in
    `overlay-theme.css`.
  - `reader/src/__tests__/manifest.test.ts`: the permissions, and no `<all_urls>`.
  - `reader/src/data/__tests__/pcStorage.test.ts`: every storage key is listed.
  - `reader/src/study/__tests__/actions.test.ts`: the removed keys stay removed, and Ctrl+K stays first.
  - ESLint: no `innerHTML`, `dangerouslySetInnerHTML` or similar, so outside data stays text.
  - `utils/__tests__/colorContrast.test.ts` (root): the colour pairs.
- **Not guarded**: hex and `rgb()` literals in CSS, widths, line heights, weights, `transition: all`, `z-index`, emoji, copy, focus overrides, reduced motion. Those are on you and the checklist.

## 14. Known gaps

Fix these when you are already in the file (section 2), then delete the line.

- **Missing tokens** in `tokens.css`:
  - shadows: `--shadow-popup` (`0 8px 28px`, in `base.css` so the overlay's shadow roots get it) now exists; the palette's larger shadow (`0 16px 48px`) still has no token
  - durations and easing
  - line heights
  - weights
  - `z-index` levels
- **Hex literals**:
  - `reader/src/daily/daily.css`: 10 literals, its own `--plum`, about 26 `rem` font sizes outside the scale.
  - `reader/src/study/journey/journey.css`: 26 literals. The journey's TSX art holds about 35 more, plus 7 `rgb()` in `JourneyView.tsx`. Art colours belong in one named palette, not spread through the rules.
- **Weights**: `font-weight: 700` (25 rules), plus 300 (1).
- **Uppercase**: 10 `text-transform: uppercase` rules. One of them is `.section-title` in `tokens.css`, used about 89 times, and it conflicts with sentence case.
  - **Ask the learner before changing it**: it changes every page's section labels.
  - The others are in `lists.css`, `mined.css`, `today.css`, `breakdown.css`, `palette.css`, `overlay/grammar.css`, `player.css` and `panel.css`.
- **Colour emoji**:
  - 🔇 🔊 🗗 ⛶ in `reader/src/player/PlayerPage.tsx`
  - 🔈 🔇 in `JourneyHome.tsx`

  They become SVG icons.
- **Button classes** outside `.button`: `.panel-close`, `.panel-scope`, `.link`, `.speak` (`.rail-item` is navigation and may stay its own).
- **Reduced motion**: Study pages with transitions have no `prefers-reduced-motion` rule (only `base.css`'s `.button`, the session, Daily, lyrics, the journey and YouTube's panel do).
- **Smoothing**: the overlay's shadow roots don't get `-webkit-font-smoothing: antialiased`.
- **Shadows**: Study uses five different values (`study.css`, `palette.css`, `words.css`), not the two in section 4.
- **Sage**: dark `--sage` is #30A46C in `theme.css` but #3DD68C in `overlay-theme.css`. Find out whether that is meant (brighter over video) before relying on either. If it is meant, say so in `constants/colors.ts`.
- **Inline styles**: a static inline layout style in `TextPage.tsx` (`flex`, `minWidth`). `base.css` also has a selector that matches inline styles (`.chip[style*='var(--jlpt-4)']`). A class should carry it.
- **Copy**: "Yes!" in the daily games (`NakamaScreen.tsx`, `WadoScreen.tsx`).
- **Too much text** (section 7, "Say less"): the pass of November 2026 covered every page. Still long: the notices in `player/controller.ts` and Apple Music's copies of the panel hints. New text follows section 7.

## 15. Checklist

- [ ] The page still answers its one question from pc-redesign.md 4, and the answer comes first.
- [ ] Spacing, sizes and radii from the tokens. Fixed widths are named custom properties. The `.view` frame is kept.
- [ ] Rows, icons and numbers line up. Equal things have equal sizes.
- [ ] Colours only from the generated variables. Word states and vermilion keep their meanings. One filled primary.
- [ ] A box only for a real object. A shadow only on something that floats, and one of the two values.
- [ ] Two weights, `--text-*` sizes, balanced headings, tabular numbers, sentence case.
- [ ] Icons are `currentColor` SVG at one stroke. No colour emoji, and glyphs only from the allowed set.
- [ ] Copy: no `!`, no trailing periods on short strings, AI text marked ✦.
- [ ] Say less: labels 1–3 words, details one line, no page intros, tooltips about 8 words. How it works sits behind a `?`.
- [ ] Every control has hover, focus-visible, active and disabled states, and a hit area of at least 40 (never under 24).
- [ ] Keys in `shortcuts.ts`, silent while typing, hinted only where they act.
- [ ] Named transitions, no layout properties animated, a reduced-motion rule for anything that moves.
- [ ] Over video: one line, nothing else on the picture, the shared family.
- [ ] Dark at 2560 × 1440 looks right, and light and 1400 × 900 don't break (the learner checks in Chrome).
- [ ] From PowerShell: `npm run reader:test`, `npm run reader:typecheck`, `npm run reader:lint`, and `npm run build` in `reader/`.
