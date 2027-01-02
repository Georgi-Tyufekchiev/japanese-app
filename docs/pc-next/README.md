# Onigi Reader desktop redesign

[Learning flow and desktop polish plan](learning-and-polish.md)

**Built, January 2027, not released yet** and not yet seen in Chrome: [As built](#as-built) says what was built, where it departs from the plan and what the learner still has to look at. The rest of this page is the plan as it was written, against reader 0.16.2. P0–P11 in [the previous brief](../pc-redesign.md) describe the starting point.

Open [reference.html](reference.html) from the checkout to see the nine screens. Use the sidebar or keys 1–9 in sidebar order. It runs offline with fictional study data. Only page navigation is live. The figures, vocabulary, Japanese, translations, progress, controls and smaller subsets of options illustrate layout. Do not copy any of them into the data or product. The footer and numeric shortcuts belong only to the sample.

![Today at desktop width](today.png)

[Other eight layouts at laptop size](screens.png) · [Study architecture](../pc-reader.md) · [Current PC standards](../ui-standard-pc.md) · [Reader rules](../rules.md)

## Begin here

The owner sent nine Windows screenshots. The complaint is visible in the relationship between the text, controls and monitor. In Practice the last Start button sits halfway across a line that carries on to the far edge. The Text reader uses a small corner. Words has a long row of list chips competing with the actual words. Kanji shows 500 nearly identical keys. Grammar makes you read labels and notes before you ever see the Japanese working. In Breakdown the word inspector looks disconnected from the token you chose.

Design around three actions. See what needs doing, understand a Japanese sentence, and get back to the exact place you were reading or watching. On a large monitor use the extra space to keep the source and explanation in view together. Study should feel personal and lively at night. Give Today a landscape and a little character. Reserve the strongest contrast on study pages for the Japanese.

**Claude handoff.** Read this file and the matching part of the existing standard. Implement D1 and D2 as the first working slice, then D3 through D7 in order, committing each independently. Use the project's configured design/review model at high effort for D1, D3 and final review, and its normal coding model at medium effort for the other slices. Keep working through the slices unless the owner limits the scope. Record checks and any remaining visual uncertainty per slice. The HTML is a design reference, never a dependency. Build in the real React views.

### Boundaries

- This brief revises the old fixed 176 px rail, left-anchored narrow pages, brown dark neutrals, tiny secondary text, Practice table and dense default grid. In D1 update the conflicting passages in the active PC standard and cross-link the old brief as history. Keep its meanings, key map, study behaviour, Japanese type and accessibility rules. No screen-by-screen styling exceptions just to match a screenshot.
- The key set is now the one in [pc-reader.md 7.5](../pc-reader.md); where this brief says key map or keyboard stepping, that list wins.
- Stay inside the reader and PC docs. Keep phone themes, schema, backups, sync, learning state, FSRS, translation priority, AI consent, site permissions, network requests and dictionary unchanged. Do not regenerate data. Preserve existing labels where they carry meaning and every control, including conditional ones absent from the sample. All AI text keeps ✦. Never expose a translation or hint early in a quiz.
- Keep actual routes, deep links, forward/back navigation, source timestamps, the saved panel width, shortcuts, zoom, pen input, system/light choices and existing theme preference. Give dark mode the design attention. No automated Chrome, look tool or e2e run by agents under the current repo rule. Use component/DOM checks and static fixtures as available. Mark any real extension checks pending honestly.

## D1 · Frame and controls

**Files** under `reader/` unless stated. Start in `src/ui/{tokens.css,base.css,theme.ts,ThemeSwitch.tsx}`, `scripts/theme-css.mjs`, `src/study/{App.tsx,shell.css,sections.ts,CommandPalette.tsx,palette.css,KeysPanel.tsx}` and the three page entrypoints. Audit `study.css`, `words.css` and `kanji.css` for controls shared by unrelated pages. Put those in the shared layer once. Keep video shadow-root styles isolated.

1. Establish a common page header, toolbar, result list, detail pane, empty state and inline error. Reuse existing buttons, segmentation, speech and help controls. Use the same header baseline from Today through Settings. Let titles stand on their own. Keep page-level options to the right, with related filters on a second row. Local video and Text reader still open as separate extension tabs. Their header gets the brand and page name, with a working route to Study using the existing navigation mechanism. The full rail in the Text sample is a prototype switcher.
2. Rail order comes from `RAIL`. Keep the Japanese glyphs aligned in a fixed column. Render the small smiling rice ball beside Onigi Reader, labelled once. Turn the inert Ctrl K hint into a focusable Search button that calls the same palette opener as the shortcut. Escape returns focus to the invoker. Indicate the two external tabs, give the current page an indigo selection and aria-current, retain Keys and theme at the foot. At short heights reduce gaps first and allow independent rail scroll. Ensure Settings can be reached at 125% zoom. Hide the rail in a round as today.
3. Put sizing in named tokens. Base type remains the existing tested scale. Add desktop role tokens for larger screens, mapped from that scale with a bounded factor. Apply once to Study and standalone pages. Keep the existing guard and its empty allowlist. Retain Yu Gothic UI for Japanese UI, Mincho for Japanese headwords, Segoe UI or system sans for English and tabular digits for counts. Set lang per run. Use natural wrapping with room for ruby. English gloss and reading must never collide.
4. Introduce a reader-only neutral palette at theme generation or scoped in the standalone page layer. Leave shared meaning colours and high-contrast variants intact. Do not edit generated CSS or let the desktop palette escape into the host page. Do not change the default theme for existing installs.

| Role | Target in CSS pixels at 1400 / 1920 / 2560 |
|---|---|
| Rail | 216 / 250 / 296 |
| Main frame including gutters | Centre in remaining space, max 100 desktop rem. Use 32–80 side padding and 24–40 above the title. Cap single reading columns separately. |
| Body / secondary | 15 / 16 / 19 and 13 / 14 / 16. Keep 12 only for exceptional annotations. |
| Page title / Japanese sentence | 30 / 32 / 38 and 32 / 36 / 42. A long line wraps by token. Never shrink it to one line. |
| Reading measure | About 38–46 full-width characters for prose, shorter in an inspector. Keep controls near what they change. |
| Controls / rows | 40–48 high primary controls. 48–64 table rows. Allow growth for translations and zoom. |
| Layout | Two columns roughly 2:1, index plus detail roughly 1:3. Gap 24–40. Use minmax(0,…) and min-width 0 on flexible tracks. |
| Colour reference | Canvas #101217, rail #151820, surface #191C24, rule #2B303C, text #F3F5FC, secondary #A8B1C6, selected #222C4A, accent ink #A4BAFF. Verify final foreground/background pairs. |

At 1250 and below, move secondary material below the main action. If two data panes no longer fit, show the selected item with a labelled Back action restoring scroll, filters and focus. At 1700 and 2200 grow measure, gaps and type together. Test the actual pane width when a side panel opens. No page-wide horizontal scroll at any target. A wide data table can scroll inside its own labelled region if necessary. No viewport scaling transform. No centre alignment of prose.

**Exit check** — title, active navigation, keyboard focus, search and toolbar work on a long and short page, session hides navigation, Escape returns to the previous focus, automatic/light/dark are legible, and a long translated label can wrap without moving an unrelated action off screen.

## D2 · Today, Practice and sessions

**Today** — `src/study/TodayView.tsx`, `today.css`, `today/calendar.ts`, `review/rounds.tsx`. See sample 1.

- Put the date opposite Today. Lead with the actual remaining total, minutes, tomorrow count and a single Start action. Integrate the static Fuji, lake and pines from the sample SVG at the right. Use a decorative SVG with unique gradient IDs, a solid reading area behind the text, and no animation. Retain the Japanese encouragement. Keep the art exclusive to Today. At laptop size keep all three review actions above the fold.
- Keep Start wired to START_ORDER, currently Kanji → My words → Writing. The table still lists Writing first. Align Due, New, Left and Review in fixed columns. Preserve the actual writing source picker, due elsewhere, learn-new, practice and completed states. When total is zero use the existing headline and available actions. Keep due elsewhere actionable even then. Never calculate a second total in presentation code.
- Put the daily character, stroke playback, readings, progress, source, compounds with ruby and Open in Kanji below the queues. Move the calendar to the narrower column with month/day labels, active days and streak. Fit both 12 and 26 weeks by sizing cells to the container. Continue with word counts, Daily, tricky kanji and Tama with Journey access. Preserve backup warnings. Show the new-user import shortcut only for a genuinely fresh library, never inferred from a zero streak alone. Always leave import accessible under Data.

**Practice** — `src/study/review/PracticeView.tsx`, `practice.css`, `review/session.css`. See sample 2. Put round size and “outside today’s limits” in the header. Main column holds Mixed review, English → Japanese, list practice and conditional Keeps slipping. Keep mix counts, selected lists, extra rows and ready counts together. Drills share their source on the right, followed by Writing. Put Start beside its own activity. Show the reason for an unavailable action. Keep the existing conditional drill catalogue. On a small window stack whole sections in DOM order.

**Rounds** — keep the active prompt, input and rating bar stable between cards. Place details on the back only, let explanations scroll independently of reachable ratings. Retain Space, 1–4, replay, undo where supported, IME handling, final summary, full-window writing and pen coordinate mapping. Confirm entering from Today and Practice returns to the correct page. Compare before/after counts and new-card limits on the same fixture.

## D3 · Reading, mining and playback

This is the most important slice. Scope the shared sentence presentation before editing individual views. Start with `src/study/{BreakdownView,PieceDetail,ReadsAs,SentenceStudy,MinedView}.tsx`, `words/SavedLineStudy.tsx`, `breakdown.css`, `mined.css`, `src/ui/{RubyText,SentenceRuby,SpeakButton}.tsx`. Samples 3–5.

- **Breakdown.** One full input with adjacent Break down, a single wrapping or scrollable Recent row, and corpus examples when empty. Separate the sentence and word inspector with a rule. The sentence takes about two thirds. Bind ruby, surface and gloss as one selectable unit. Wrap punctuation with its neighbour. Underlines carry word state, a separate background marks selection. Keep the legend, arrow keys and Listen. Use the inspector for readings, meanings, kanji, knowledge action and Open in Words. Selection updates in place without moving the sentence. Do not render a blank reserved pane until it has content.
- **Meaning and grammar.** Put the existing English or the explicit translation action under the Japanese. Preserve pending, error, unavailable and human-only states. Never silently request a translation. Show each matched pattern in a readable row with its short existing meaning and link. Keep every match reachable, including overflow and uncertain cases. Place the construction diagram and full notes below. Preserve real examples, focus on a selected word and return from Grammar. A UI label must not imply a machine guess is certain. Do not change detection rules here.
- **Mined lines.** Use a source filter with counts above a line list and its detail. Many sources get a searchable or scrolling selector grouped by source type, preserving All lines and named sources. Collapse the long how-to into help after the first save. In detail reuse the sentence component with the original source, time, words saved, clip, play, speed, speech, translation provenance, breakdown and grammar actions. Keep unreadable lines and their recovery path. Deleting a line must select a valid neighbour and preserve existing confirmation or undo. Test switching sources after playback and deleting the last item.
- **Text reader.** In `src/text/TextPage.tsx` and `text.css`, align paste area, title and Read in the main column. Put Open file and recent texts with dates, progress and removal beside it. With zero history, centre a bounded editor. While reading, simplify to a comfortable column with the existing display controls and lookup. Keep TXT, EPUB, drop, resume position and hover/mining behaviour. Verify a very long paragraph and unsupported file.
- **Local video and site overlays.** Audit `src/player/`, `src/overlay/`, `src/lyrics/`, `entrypoints/{youtube,netflix,applemusic,anypage}.content/`. Match the standalone file picker to Text reader. Keep picture aspect, transcript, subtitle timing, resizer, clips, lyrics preparation/export and playback shortcuts. On sites share only the type hierarchy, selection, button states and spacing inside existing isolated roots. Preserve the current overlay scale, saved 20–50% panel range and single quiet line over playback. B opens the line card without toggling play, word popup click retains its pause behaviour. No new overlay bar or site CSS.

**Exit check** — use the same fixture sentence in Breakdown and a saved line. Select the second word, read with ruby, open the linked grammar point, return, replay the source, then change source. Neither the line nor its selection or scroll should be lost on the intended return path. Check no results, repeated words, unknown kanji, long readings, mixed Latin and Japanese, disabled AI and missing clips.

## D4 · Words, Kanji and Lists

Work in `src/study/{words,kanji,lists}/`. Reuse a single responsive list/detail layout, one keyboard selection treatment and one labelled filter toolbar. Samples 6–7.

**Words.** Keep the actual table. Place the four modes under the title. Give search and the three filters their own row. Keep All, My words, the active list and a few lists in current order visible. Move overflow into More lists with filtering, counts and keyboard selection. Preserve drag targets by opening the overflow while dragging and keeping it open when crossing into it. Preserve multi-select, context menu, new list and the explicit Add to list alternative. Never make a first visit default to a different word subset.

Give word, reading and meaning the best space. Align JLPT and usage tightly. When the detail pane opens, move Kind and Lists into a secondary line or the pane at narrow widths. Keep their information and sort actions available. Ensure a long gloss can be read in full. Retain the selected row while paging, navigating examples, going to a kanji and back. Verify large lists with >30 long names, no list, no results and missing reading.

**Kanji.** Replace the uninterrupted 56 px keyboard with an adaptive Meanings view plus a Compact toggle, scoped to the main Kanji browser. Aim for 7–9 rem per tile, a centred Mincho character, first gloss, and a small writing-state marker with visible legend and accessible name. Keep the existing six states, including New, in the existing order. Selected outline and keyboard focus are independent of progress. Use `KanjiSummary.meanings` and `leitnerBox` already loaded by `KanjiView`. No per-tile SQL. `KanjiTiles` in `KanjiPane.tsx` is reused elsewhere, so keep compact embeds compact. Switching density retains the first visible or selected kanji. No preference persistence needed. Preserve show-more pagination, keyboard stepping, exact search, print sheet, stroke animation and back navigation.

**Lists.** Open a real list as now, with counts and selected name opposite the content. Keep create, rename, delete, import, editing and practice within their current permission and confirmation rules. Distinguish built-in and personal lists with text. Keep the editable name and delete target visible together. Test read-only, empty, long and mixed-content lists.

## D5 · Grammar

Work in `src/study/grammar/GrammarView.tsx`, its subviews and `grammar.css`. Check shared `src/overlay/grammar.css` for conflicting selectors. Sample 8.

1. Place the nine destinations under the title in one text tab row with a short active underline. Use their real labels, wrap or scroll when they do not fit, expose keyboard focus and automatically reveal the active destination. Do not lose the rightmost counters page.
2. Keep the pattern index visible on the left, around 20–24 rem. Stack search, real multi-select levels, visible count, group headings and a scrollable list. Make the Japanese title primary and the meaning secondary. Keep frequency and met-in-video information. Preserve index position while studying the detail.
3. On the right give level/topic, pattern and concise meaning first. Move the existing worked Japanese sentence with its reading, audio and translation directly underneath. Then show formation and any diagram, core explanation, exceptions and examples from the corpus and the learner. Avoid duplicating the worked example. When none exists, show the formation first. Highlight the matched span only where the data supports it. Keep longer secondary notes in accessible disclosures. Never invent examples to fill a design slot.
4. Use this same example row for particles, questions, connectors, giving and receiving, endings, verb forms, こそあど and counters. Preserve each reference's distinct diagrams, tables, comparisons and readings. Keep table headings attached to the right column at zoom. Read long conjugations on two lines instead of clipping.
5. Check は vs が, a long N3 pattern, a pattern with no personal examples, remaining tabs, a deep link from a saved line, a filtered-out deep link and zero matches. Verify that Play and Break it down act on the right sentence. No change to grammar extraction, matching, JLPT or lesson mappings.

## D6 · Settings, Data, Stats, Journey and Daily

- **Settings** (`SettingsView.tsx`, `study.css`). Replace the independent columns with a left section list and one aligned form. Group Writing, Lists first and Flashcards under shared settings. Group Speech, Appearance, Translation by AI, Audio clips and Any web page under This PC. Use the actual source for group membership. Keep voice previews, clip limits, permissions, model choices, privacy help and other conditional controls. Keep the scope visible at the control. Preserve live saves and validation, including zero as unlimited where supported. Switching section must neither commit invalid edits nor discard pending saves. Sample 9.
- **Data** (`DataView.tsx`, `PcFileSection`, `BackupFolderSection`, `LinkSection`). Use the same section navigation. Separate phone exchange, PC file, local safety copies and folder health. Keep source, last success, failure and next available action together. Show preview counts before existing confirmations. Preserve all merge, conflict, retention, recovery and permission semantics. Keep destructive controls away from everyday operations. Never use live learner files as test fixtures.
- **Stats** (`StatsView`, `StatsAnswers`, `StatsLearning`, `stats.css`). Start with comprehension and next words, followed by retention and pace. Align axes and time ranges, include denominators and textual equivalents, keep the full history. Empty data should say what has not been measured. Keep every calculation unchanged.
- **Journey** (`src/study/journey/`). Give the painted road the main area and the selected station a bounded inspector. Keep prints uncropped, existing credits, Tama, the stamp book, map keyboard movement, zoom and reduced motion. Verify keyboard focus after closing an enlarged postcard.
- **Daily** (`src/daily/`). Keep game choice, daily progress, date and history visible before play. During play prioritise the board and input. Preserve game-specific colours, the teahouse, saved results, puzzle dates, keyboard support and resume. Verify the smallest supported height with help open.

## D7 · Acceptance and release handoff

| Check | Evidence to record |
|---|---|
| Shared layout | 2560×1440, 1920×1080, 1400×900 dark and 125% zoom. Light and system smoke. No page-wide horizontal scroll or lost focused actions. Controls remain reachable at 1280×720. |
| Real reading | Japanese never overlaps ruby, audio or English at mixed lengths. Selected words and links are clear without colour. Verify a two-line sentence and one beyond the first fold. |
| Real data shapes | Empty and populated Today, streak zero with an existing library, 26-week calendar, 500 kanji, 30+ lists, a long title, unanalysed lines, missing media, offline or disabled AI and failed backup. |
| Continuity | Ctrl K from every page, slash search, typing with IME, arrow stepping, Escape, deep links, back, Ctrl/Shift selection, pen and ratings. Focus returns to the opener. No hotkey fires inside input unintentionally. |
| Accessibility | Keyboard-only flow, labelled icon-only actions, 4.5:1 normal text, 3:1 large text and meaningful controls, reduced motion, disabled state and screen reader announcement of selection. |
| Regression | No new storage keys, permissions, paid calls, phone/theme changes or data migrations. No widening guard exceptions. No placeholder copy, demo data, fake actions or prototype-only controls in the extension. |

For each slice add regression tests for changed behaviour, using existing reader tests and pure layout/selection helpers where useful. Run the existing checks from the repository root.

```sh
npm run reader:test
npm run reader:typecheck
npm run reader:lint
npm --prefix reader run build
```

Update selectors in `reader/scripts/e2e.mjs` and `look-tour.mjs` if a changed label or layout requires it. Preserve what each check proves. Do not substitute a static mockup pass for the actual extension. Record what passed, what was only inspected and what still needs the owner's Chrome. Reconcile `docs/ui-standard-pc.md`, `docs/pc-reader.md` section 7 and `docs/work-plan.md` as slices land. Keep versioning and publication separate from the design work.

## As built

L1–L4, P1–P3 ([learning and polish](learning-and-polish.md)) and D1–D7. No Chrome was opened: sizes were worked out from the CSS, markup and behaviour were tested in Node.

**Departures**

- **L1**: a link adds a history entry, choosing from a list does not. What an entry stands for is in memory only, so after a reload a section opens as usual.
- **L3**: ten patterns: 〜てもいい, 〜てはいけない, 〜たい, 〜ことができる, 〜たことがある, 〜てください, 〜ないでください, 〜なければならない, 〜つもり, 〜前に. Practice is on a pattern's page and in Mined lines, not in Breakdown.
- **L4**: Compare only shows. The reader has no editing of English, so there is nothing to save or undo. No explanation of 聞く (hear / ask) was written, as it would need a source; the word's details list both senses.
- **Today**: the "New here?" line keeps its old rule (no streak and nothing done today).
- **Breakdown, Mined lines**: Grammar comes before How it's built.
- **Lists**: built-in and personal lists are not told apart: nothing in the data says which is which.
- **Practice**: Mixed review's Start is outlined as the others are, not filled as in the sample.

**Speed**, 10,000 made-up saved lines, 30 warm runs, Node on a shared cloud machine (not a browser; p50 / p95 in ms)

| | Before | After |
|---|---|---|
| Saved lines with 〜てもいい | 205 / 216 | 5 / 6 |
| Saved lines with 〜たい | 1629 / 1680 | 6 / 7 |
| A pattern's whole example page (〜てもいい, 〜たい, 〜てから) | not measured | 38 / 72, 30 / 48, 54 / 111; the first one opened 380 to 500 |
| A line's own English and records | 14 / 18 | 8 / 9 |
| Mined lines' rows as markup | 426 / 544, all | 7 / 18, 200 at a time |
| A 2,000-line transcript moving on a line, as markup | 69 / 126, every row | 0.1, two rows |
| Reading every saved line | 113 / 122 | 122 / 187, same code |
| Dictionary's first page in Words | not measured | 283 / 395, over the 250 ms target; a shared query, left alone |

**Acceptance**

| Check | Tested in Node | Only Chrome can show |
|---|---|---|
| Shared layout | one frame, size steps, colour contrast of every pair (4.5:1, field edges 3:1) | every page at 1280 × 720 to 2560 × 1440, 125% and 200% zoom, light and system |
| Real reading | punctuation bound to its word, marks on the found pattern | ruby against the line above, a two-line sentence |
| Real data shapes | empty, filtered out and failed states, 30+ lists, two videos with one lyric, a deleted line | the 26-week calendar, missing clips, Ollama closed |
| Continuity | the trail (Back, Forward, reload, a typed address, 50 visits), no key while composing or under a layer | focus and scroll after Back, IME, pen, `npm run e2e` |
| Accessibility | names on icon buttons, selection said | a screen reader, reduced motion, the whole way by keyboard |
| Regression | no new stored key, permission, request, AI call or dependency; what is drawn on a site's page keeps its colours | YouTube, Netflix and Apple Music |
