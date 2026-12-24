# KanjiApp · One visual standard for the entire phone app

**Execution brief for Claude** · Built on 24 December 2026 for version 3.0; section 7 says what was checked and what only an iPhone can confirm. Based on the learner’s nine iPhone screenshots and `main` at `7ed95de`. The app uses Expo Router and React Native. Cover the iPhone app and keep the shared iPad layouts usable. Onigi Reader is outside this redesign.

> Start with the shared standard and build one complete study path. Then carry the same decisions through every surface in the route register. Keep the existing learning engine, Japanese content, navigation destinations and saved data intact. The finished app should feel like a well-made, colourful Japanese workbook that you look forward to opening each morning.

[View the six main screens](../prototypes/phone/preview.png) · [Open the interactive study](../prototypes/phone/index.html)

**Dark mode only for this redesign.** Use the deep indigo design on every phone screen, sheet and practice state. Leave the existing light theme and saved appearance preferences intact. Defer light-mode design work and deliver only dark previews.

### Handoff checklist

Each line is a separate deliverable. When starting from a fresh Claude session, pick the first unfinished line and read its section together with sections 2 and 5 and the matching rows in section 6. Check off work only when its exit check has evidence.

- [x] 0 · Shared visual standard, navigation and five proof screens
- [x] 1 · Lessons, reference, all grammar drills and retries
- [x] 2 · Today, Review, Stats and journey
- [x] 3 · Words, Kanji, lists, search and sentence tools
- [x] 4 · Songs, Reels, Gap game and all media controls
- [x] 5 · Writing, flashcards, listening and practice sessions
- [x] 6 · Settings, shared overlays, redirects, accessibility and final comparison

## 1. What needs to change

| What the learner sees | Decision |
|---|---|
| Lesson 11 has two titles, three counts, two arrows, four outlined controls and an orange button before the first explanation. | Give the chapter one heading, four quiet text tabs and a table of contents. Place the relevant count in each part. |
| A small Japanese phrase shares a narrow line with a long English gloss. Below it, every note is visible at once. | Give Japanese its own line. Follow with one clear English meaning. Open the example and explanation on demand. |
| The lower part of Lessons looks like a settings directory. The same grammar turns up in the hub, chapter, sheet and full page. | Make the current lesson the landing page. Separate course browsing from grammar lookup. Give each level of detail a job. |
| Today and Review both list the same work. Kanji opens with a large five-colour chart. Words leaves most of the viewport empty. | Today starts a session. Review chooses a queue. Kanji and Words lead with finding something. Use relevant personal content in spare space. |
| The menu icon has two enclosures on several tabs. Pills, borders, status chips and primary buttons all ask for attention. | Use one header, one active indicator and one action hierarchy. Reserve saturated colours for meaningful states. |
| Songs repeats the chosen song in the highlighted row, artwork and Play footer. | Give the selected song one place. Keep Reels quick to reach and preserve the player gestures. |

**First-glance test** — Within three seconds the learner can name where they are, what they can do next and what Japanese they are looking at. Each screen needs one clear answer to each relevant question.

## 2. Visual standard to implement first

### Personality

Aim for the warmth of an illustrated Japanese schoolbook. Use a luminous indigo background with periwinkle controls and lively accents from the illustrations. Use Japanese type, the existing hand-drawn Tama, seasonal gifts, ink strokes and actual album art as the distinctive elements. Keep a little asymmetry in the illustration and strict alignment in the type.

**One lively moment per surface.** Today gets a small scene with Tama beside the greeting. A lesson gets a corner illustration tied to the topic, such as a drawn clock and two stamps for lesson 11. Kanji gets a large ink glyph. Songs gets the selected cover. The end of practice gets the existing teacher’s stamp. Plain reference tables, forms and study questions get the same colours and type with room for concentration. A thoughtful empty state can have a small Tama vignette and one useful action. No decoration behind reading text or strokes. Never reveal unearned journey postcards or turn every heading into a mascot slot.

Use the existing illustrations first. For new chapter art, draw a small reusable set of topic illustrations in the same line weight and limited palette, reviewed together. A 56–72 pt unboxed illustration in the chapter margin is enough. Collapse it before squeezing text. Until artwork exists, use a plain heading. Avoid decorative Japanese, stock gradients, floating dashboard tiles, emoji headings, excessive encouragement, badges for ordinary nouns and repeated rounded containers.

### Colour contract

These are proposed start values for **phone semantic roles**. Map them in one place. Never paste these literals into screens. Keep the existing names and accessibility contracts where possible.

| Role | Dark | Use |
|---|---|---|
| Page | `#161E32` | Deep indigo |
| Raised surface | `#202B45` | Sheet, input, selectable answer |
| Soft selection | `#28395B` | Current row or selected answer |
| Primary ink | `#FFF9EF` | Japanese, titles, core meaning |
| Secondary ink | `#BCC8E0` | Readings, notes, counts |
| Indigo | `#ACC6FF` | Navigation, active selection, audio, primary action |
| Mint | `#7DE4B7` | Correct, saved, known |
| Persimmon | `#FFABA1` | Miss, error, destructive consequence, traditional seal |
| Yuzu | `#FFD078` | Guidance, hints, streak, small illustrative details |

- The lowest text contrast across these three solid backgrounds is 6.72:1. Use dark page ink on periwinkle buttons. Test the final composited colours, including pressed states, overlays, charts and video captions.
- One main action style across the app. A learner should recognise the shape and colour of Start whether it launches writing, grammar or Reels. Use neutral text or a plain icon for secondary actions. Keep grading choices, stage colours, JLPT, pitch and on/kun distinctions meaningful. Always include a label or shape. Stop tinting entire rows and buttons by study category.
- This deliberately revises the per-category button colours in `docs/ui-standard-phone.md`. Update that document in the foundation change so it remains the only ongoing UI standard. `constants/colors.ts` also feeds the Reader. Add a phone-specific mapping through `hooks/useTheme.ts` or an equivalent phone-only adapter. Check direct palette imports, paired foregrounds in `accentFill`, Reels and Gap palettes, native headers and the status bar. Avoid changing Reader or widget output.

### Type, rhythm and behaviour

| Element | Implementation rule |
|---|---|
| Header | One title. Root heading 28 pt, detail navigation title 17–18 pt. One aligned leading menu or Back control, one contextual trailing action. Use native navigation, with a bare glyph inside native chrome. Keep iPhone swipe-back and iPad sidebar behaviour. |
| Japanese | Hiragino Mincho for words and examples, Japanese sans for controls and ruby. Pattern title 22 pt, sentences 22–28 pt, reading passages 18–22 pt. Respect ruby height, punctuation and phrase boundaries. Use `RubyNote` for mixed text and `RubyText` for Japanese lines. Never truncate the answer, primary definition or reading. |
| English | System type. Body and key meanings 16–17 pt, supporting text 14–15 pt, metadata 13 pt, tab labels at least 12 pt. Use regular and semibold. Give Japanese first position and its translation a separate line, aligned to the same edge. Add missing roles to `Type`, without resizing every existing use of `Type.md` at once. |
| Layout | Start with 16 pt horizontal inset, 8 pt inside a group, 16 pt between rows of content and 24 pt between sections. Use the existing spacing scale. A normal row is at least 52 pt, a bilingual row about 72 pt and allowed to grow. Align row starts and trailing values across tabs. Limit long reading lines on iPad. |
| Surfaces | Flat page, space or one hairline between related rows. Containment only for an input, an answer, a modal or a materially different surface. Shared radius tokens. No card inside a card. Reserve chips for genuinely selectable filters or essential state. |
| Controls | 44 × 44 pt minimum hit area without overlap. Text tabs with one active underline for parts of the same view. Primary button 52 pt minimum, one per decision. On short screens, scroll context while keeping the answer action reachable. Never stack two fixed action bars above the tab bar. |
| Motion | Reuse `Motion.tsx`, native transitions and the current feedback/haptic path. A short 150–220 ms selection change or one stamp on completion. No looping bounce, fake progress or animation on every row. Reduce Motion must reveal the same state immediately. Never add duplicate haptics. |
| States | Every surface has loading, empty, populated and recoverable error treatments where applicable. Keep the header stable. Show the real error’s consequence and a local Retry. Preserve drafts and scroll on a failed action. Confirm irreversible actions with an explicit verb. |

**Shared implementation.** Extend `MenuButton`, `Section`, `SectionTitle`, `SegmentedControl`, `SearchField`, `FilledButton`, `AudioButton`, `SettingRow`, `BottomSheet`, `SheetTitle`, `PracticeHeader` and `DrillSummary` before adding components. Standardise a bilingual row, a section of plain rows, a primary action area and a loading/empty/error view. Let content specialise these pieces. Avoid a giant configurable screen component. Test each primitive in context at large text before replacing its other uses.

### Navigation decision

Keep **Today · Lessons · Kanji · Words · Songs · Review** in their familiar positions for this overhaul. The bottom bar uses one icon family, consistent label baselines and one active tint. The menu shows shortcuts to Lists, Stats, Tama’s journey and Settings on iPhone. Preserve the full iPad navigation panel, hidden Stats route and all existing links. Keep Settings reachable from Today. Test the double enclosure first in a native build, since a system header can supply its own background. Remove only the redundant layer.

A five-tab experiment combining Kanji and Words is optional after the redesign. It risks slowing dictionary use and complicates nested stacks. Keep it out of the initial implementation. Always restore the caller’s tab, search, filters, selected part and scroll position when returning from a detail or sheet.

## 3. First working example · Lessons and Grammar

Use lesson 11 from the screenshots as a repeatable comparison. The following is the content hierarchy at standard text size. It illustrates the intent, with live strings and proper furigana required in the build.

```text
☰   Lessons                              Reference

Lesson 11  ⌄                              [small
Counting & time                           drawing]

Grammar       Words       Kanji       Lines
━━━━━━━

だけ                                            ›
Only, just

数 + counter                                    ›
Where the quantity goes

二時間 / 三日 / 一か月                           ›
How long

ぐらい / ごろ                                   ›
Approximate amounts and times

週に二回                                        ›
How often

[       Practise grammar       ]      Options

Today     Lessons     Kanji     Words     Songs     Review
```

1. **Enter.** Open Lessons directly on the learner’s current chapter. Build one reusable lesson body for `app/(tabs)/lessons/index.tsx` and `[n].tsx`. Remove the extra Open lesson screen. The chapter selector opens all 50 lessons grouped by book. Keep previous/next browsing in the selector. Browsing and deep linking must never overwrite the selected lesson. Offer **Set as my lesson** explicitly. With no selection, preview lesson 1 and show that action. Wait for loaded settings before showing any chapter. No topic title available? Use the existing chapter title once. Any new English topic headings require source review.
2. **Scan.** Show the five actual grammar patterns as rows. Give a short meaning its own line. Remove the concatenation of gloss, definition and every refresher bullet. The current view calls `stripRuby` on visible titles. Preserve existing annotated text, and source-check any missing title readings. Leave the pattern IDs and sorting intact. Aim to fit the five short entries and practice action at 390 × 844. Prefer scrolling over shrinking at smaller sizes.
3. **Read.** Tapping a row opens the existing `GrammarSheet`. Order it as Japanese example with audio, English meaning, one useful formation or contrast, then the remaining notes and full reference link. Keep source indicators, diagrams and every exception reachable. For ぐらい vs ごろ, show the duration and clock-time examples on separate lines. The full page is for detailed notes and examples. Close returns to the same row. Drill feedback can open the same sheet without resetting that question. Preserve the explicit full-page exit behaviour.
4. **Practise.** The primary action starts the current lesson’s workbook directly. **Options** opens the existing choices of lesson, mixed, skill and sentence drill with scope and real question counts. Add a validated optional mode parameter to `app/grammar-drill.tsx`. Old links with no mode retain the menu. Use the actual bank and readiness checks. For later chapters prefer an eligible sentence drill. Clearly label any fallback as a review of lessons 1–12. Never advertise new exercises for a chapter without them. Empty sections retain a route to available reference or review content.
5. **Answer.** A compact progress header, one instruction, the Japanese task, answers, and one Check action. Keep Show example optional. Separate dialogue turns visually. Allow correction of any gap, tile swaps and Reset. Keep × for no particle distinct from × meaning false. Reveal the full sentence, the learner’s accepted variant, any other accepted choice, the reason and audio after checking. Preserve the existing single-tap sentence drill and its question semantics.
6. **Finish.** Show the score and one teacher’s stamp. When there are misses, make **Retry missed** the clear next action. Otherwise offer **Done**. Keep fresh rounds, drill selection and missed-pattern links as lower emphasis actions. Log one answer per checked question, never per slot. No new FSRS effects.
7. **Other parts.** Words shows “26 of 45 known” beside word practice. Kanji shows “12 started” with writing. Lines groups learner notes, songs, saved and corpus examples with existing expansion and source labels. Render real counts only. Avoid showing a progress percentage for grammar from a pattern count.

**Acceptance walk** — Open Lessons → find ぐらい / ごろ → inspect both uses → dismiss → start a round → make and correct one multi-gap choice → check once → reopen a refresher → finish → retry only misses → close to the same chapter. Then browse lesson 12 and return to 11 without changing the saved lesson. Repeat with no lesson selected and with a chapter beyond the workbook.

## 4. Screen register and implementation order

At the baseline there are 78 route files plus six layouts. Paths below are relative to `app/`, with `(tabs)/` and `.tsx` omitted. Each batch owns its nested sheets, overlays, errors and empty states too. Count redirected and reused screens once for design and test each entry path. Re-inventory at the start if the branch has moved.

### 0 · Foundation and proof

- Read `CLAUDE.md`, `docs/rules.md`, `docs/ui-standard-phone.md`, `docs/navigation-redesign.md`, `docs/grammar-drill.md` and area-specific docs before editing. Check current code when older documentation differs. Today currently has no lesson block.
- Capture baseline states on the same device, theme, text size and data. Include Today, the lower portion of Lessons, lesson 11, a multi-gap question, 国, Words, Gap game selection and Review. Use the screenshot examples as comparison fixtures only. Do not hard-code the learner’s counts, album library or progress.
- Before rolling out the dark palette, show the proposed components together on **Today, Lesson 11, the 国 detail, a workbook question and Songs** in dark mode. Include a large-text sample. Refine the primitives once across the set. Produce real React Native layouts. Keep any design gallery out of learner navigation.
- Own all six `_layout` files at root, tabs, Kanji, Lessons, Words and Songs. Standardise header options, safe areas, route titles, modal chrome, keyboard clearance and the bottom bar. Check `components/navigation/{NavDrawer,NavPanel,SideBar,MenuButton}.tsx` and the navigation store. Test the drawer, header back action and iPad open/closed state.

**Exit check** — place the five screens side by side. They share type, colour, control geometry and spacing. Without their titles, a reviewer can still identify the Japanese reading task, search task and next action.

### 1 · Lessons, grammar and reference

Implement section 3 end to end. Own `lessons/index`, `lessons/[n]`, `lessons/grammar/[id]`, `lessons/grammar/level/[level]` and `grammar-drill`. Keep the old URL contract and the workbook and sentence engines.

- Reference opens from the Lessons header. Keep level browsing, including patterns outside the course, separate from the topic directory. N5/N4/N3 rows say what is counted. Preserve deep links and the pattern page’s examples.
- `lessons/particles`, `questions`, `connectors`, `giving`, `endings`, `verbs`, `kosoado` and `numbers` share a compact topic index and a common detail structure. Let comparisons and diagrams use full width. Keep arrows and people in giving/receiving diagrams, verb class changes, counter exceptions and audio readable. Reflow wide tables at large text. Preserve number listening.
- Reuse `GrammarSheet`, `GrammarDiagram`, `ReferenceItem`, `components/lesson/` and `components/drills/{WorkbookMenu,WorkbookQuestion,WorkbookScene,GrammarQuestion}`. Expose the same syllabus from each caller. Never regenerate the workbook, dictionary or exercise pool for a visual change.

**Exit check** — pass the acceptance walk, all eight workbook formats, accepted variants, early exit, retry, a no-pool lesson and one direct link from a saved line.

### 2 · Today, Review, Stats and journey

| Screen and owners | Layout and behaviour |
|---|---|
| `index`, `TodayCard`, `today/OfTheDay`, `QuietRows` | Greeting and one seasonal detail. Lead with the remaining total, time estimate and **Study**. The screenshots show 41 writing + 7 kanji + 53 words = 101. Put the queue breakdown behind Review. Keep the existing start order. Fold streak, progress and Tama into one coherent area. Keep daily kanji, its source chooser, sentence, lyric, audio, backup reminder and tricky items accessible lower down. At zero show the actual completion state. |
| `review/index`, `components/review/` | Show one remaining total, then Writing, Kanji and My words in aligned rows. Each has a queue total and smaller due/new split. The row starts that queue. Avoid a second coloured verb beside each count. Keep the writing source filter with Writing. Put optional practice and tricky items below. Use the same sheet treatment for review options, practice setup and settings. |
| `stats`, `components/stats/` | Lead with the existing study calendar. Follow with the 14-day forecast, retention and difficult items. Give each chart a readable text equivalent and consistent number alignment. Keep exact definitions and sparse-data states. Do not score the learner with invented metrics. |
| `journey/index`, `journey/postcard/[station]`, `journey/gifts` | Keep the current trip and next action visible first. Give postcards room for the original art, station name, reading, seal, attribution and featured kanji. Organise earned gifts in a simple gallery. Keep unearned states, travel rules and reduced-motion behaviour. |

**Exit check** — totals match between Today and Review before and after a session, on a quiet day and after a date change. Open each queue independently. Verify a first-day journey, an earned postcard and empty Stats.

### 3 · Words, Kanji, lists and sentence tools

Use the same search height, clear button, keyboard behaviour, filter position and result-row typography in both tabs. Keep queries and scroll position across drill-down. Provide clear routes out of a no-result filter. A search box is a genuine control, so it may have a filled surface.

| Screen | Specific redesign |
|---|---|
| `kanji/index`, `KanjiProgress`, `KanjiGridCard` | Lead with search and Filter. Put Select in the header or toolbar. Collapse the rainbow chart to a concise progress row with access to the full distribution, counts, time ranges and filters. Keep Tricky kanji visible. Show the glyph, first useful meaning and one reading group in the grid. Avoid simultaneously colouring the border, badge and card. Reduce columns when text grows. |
| `kanji/[literal]` | Let the character, primary meaning, on/kun labels and readings lead. Keep stroke playback, progress and practice available. For 国, each word such as 外国人 gets Japanese above one complete useful definition. Align audio and known toggles as independent targets. Move secondary senses to the word page. Keep lookalikes, radical, details, examples, progress and custom sentences reachable. One main writing action and a lighter Sheet action. |
| `kanji/compare`, `kanji/trouble`, `kanji/sentence`, `kanji/add-to-list` | Match scale and baseline across compared glyphs, stack when narrow. Explain why an item is tricky and offer practice. Give the sentence editor live ruby preview and keyboard-safe Save. Share the list picker with Words. |
| `words/index`, `words/my-words` | Search first, with a recognisable and labelled breakdown action. Show My words, Lists and Saved lines as one library. When existing data permits, preview a few useful current-lesson words or recent saved lines. Leave clean space when empty. Keep filters, selection, bulk changes and review scope visible in My words. |
| `words/[id]`, `components/WordPage.tsx` | Headword with reading, audio, pitch and the first sense. Keep saving to My words distinct from marking known. Group extra senses, conjugations, transitives, related words, written kanji, video lines and examples under stable headings. One expansion should never lose the user’s place. |
| `words/breakdown`, `words/saved-lines`, `words/saved-line/[key]` | Begin with the source sentence and audio. Show a translation on its own line with its provenance. Tappable words come before grammar and structural detail. Keep paste, photo, recent sentences, source links, reading correction and unknown-token handling where supported. Preserve attribution when text wraps. |
| `words/lists/index`, `words/lists/[id]`, `words/add-to-list` | Separate course and personal lists. Prioritise the list name, count and the appropriate study action. Keep search, filters, word/kanji practice modes and bulk add available. Put maintenance in an explicit menu. Show membership and selection clearly. |
| `words/lists/import`, `words/lists/paste`, `words/lists/photo-words` | Use a consistent input → preview → confirm → result flow. Preserve format-specific behaviour. Show destination, matches, ambiguous or skipped entries and duplicate handling before committing. Keep cancellation, denied permissions, partial results and retry legible. Never imply success until the write succeeds. |

**Exit check** — search 国 → open 国 → play 外国人 → open the word → inspect a sentence → return to the same grid. Repeat from Words and Lessons. Check long definitions, selection mode, one failed file import, one photo correction and a cancelled edit.

### 4 · Songs, Reels and Gap game

The player can use the artwork’s colours while the navigation, controls, typography and feedback remain recognisably part of this app.

- `songs/index`, `ReelsHome`, `SongsLibrary`, `StarterPanel`, `GapStart`: use the same text tabs as Lessons for Reels, Gap game and Library. Preserve the last part. Reels has one Play all action, album order and easier-first sorting. Empty library offers Add albums and Add a song. Gap game has one selected-song row with cover, artist and gaps, then the album picker. Put the settings control next to its heading. Show Play once and keep it reachable. Stop repeating the selected title underneath.
- `songs/add`, library, list import, link forms, translation and album sheets: search with an explicit result state. Show the actual artist, album and version before adding. Preserve duplicate handling, unavailable media, timing, manual edits and translation provenance. Disable repeated submission while busy.
- `reels`, `components/songs/reels/`: keep video or cover behind a legibility layer. Reserve a stable lyric area with room for ruby and an optional translation. Keep replay, save and breakdown in thumb reach. Preserve vertical swipe, tap a word, double-tap save, one-time cues and question spacing. Restyle the word panel, word list, settings, save destination, timing editor, breakdown, quiz cards and toast together. Keep **Met** distinct from **Recognised**. A save is never a quiz answer. No extra permanent teaching overlay.
- `gaps`, `components/songs/gaps/`: keep the player, lyric, gap, choices and timing indicator stable between turns. Use the shared feedback and summary vocabulary. Preserve countdown, audio/video fallback, pause, replay, review, sound and mode settings. Never move a choice under a finger as the video loads.
- `video-test`: maintain as a diagnostic page using shared form, playback and result controls. Keep strategy selection and trial output available without promoting it into main navigation.

**Exit check** — try no songs, a populated library, a song without video, one long ruby lyric, a timing correction, listening-only Reels, a saved word, a quiz miss and a completed gap round. Verify playback pauses or resumes exactly as before when opening sheets, switching tabs and backgrounding.

### 5 · Every practice surface

Use a common session layout. Top row holds Close, task name and progress. Middle holds one prompt. Bottom holds the relevant input and action. Hide tab navigation in full-screen sessions. Share spacing and feedback, while keeping different grading methods distinct.

| Routes | Requirements |
|---|---|
| `session`, `practice/[literal]`, `sheet/[literal]` | Reserve the largest usable square for handwriting. Keep hints, undo, clear and stroke playback accessible outside the drawing area. Preserve native input, pen coordinates, sheet sizing, stroke evaluation, a backwards-stroke slip and submission timing. |
| `flashcards` | Separate first encounter, recall, reveal and rating. Preserve the difference between practice and scheduled ratings. Do not reveal readings or audio early. Keep grading choices still and readable with text labels alongside colour. |
| `practice-session`, `drills/words`, `components/drills/` | Apply the same layout to cloze, compounds, reading, listening, card, meaning, English-to-Japanese and form questions. Keep compound per-kanji feedback and progress. Choices wrap and expand with text. Preserve the current source, count selector and practice-only rules. |
| `number-listening` | Audio and replay lead. Keep the number pad reachable and the written answer hidden until appropriate. Preserve audio-only number study and its logging rules. |
| `grammar-drill` | Reuse the section 3 design. Recheck all formats after the shared header and summary migrate. |

**Exit check** — exercise a correct answer, miss, retry, empty queue, interrupted round, rapid double tap, early Close and a completed session. Check answer counts, existing streak rules, no duplicate writes and no unintended scheduling changes.

### 6 · Settings, shared overlays and parity

- `settings`: group Reviews, Speech, My words, Widgets, Sync and backups, Your data and Dictionary data. Each row says what will open or shows the current value. Keep the voice test beside speech settings. Separate export, merge, restore and safety copies. Explain which actions replace data. Preserve existing confirmation and recovery paths, progress, failure and cancellation states.
- Include all nested surfaces without routes. Audit every bottom sheet, search/filter picker, context menu, selection toolbar, permission explanation, help popover, toast, confirmation, loading state, first launch and error screen. Reuse shared typography, safe areas, touch targets, focus return and dismiss behaviour. Keep native system prompts native.
- Cover iPad portrait, landscape and split view. Retain the sidebar, avoid duplicate menu buttons and constrain reading width. Do not port these changes to desktop.

**Exit check** — open every menu destination, change and restore a harmless preference, cancel a restore, and test export/merge/restore on disposable fixtures only. No live learner data may be overwritten during visual QA.

### Redirects and shared routes · regression checklist

Cover these paths with navigation tests and keep the shared implementations. Pass through parameters, source stack, anchor and Back behaviour.

- `kanji/lists/{index,[id],import,paste,photo-words}` → Words list routes.
- `lessons/{add-to-list,breakdown,photo-words,word/[id]}` → shared Words views inside the Lessons stack.
- `words/kanji/{[literal],add-to-list,compare,sentence}`, `words/import`, `words/photo-words` → shared Kanji and list views.
- `words/grammar/{index,[id],level/[level]}`, `words/lesson/[n]`, `words/{connectors,kosoado,numbers,questions}` → existing lesson redirects and shared pattern detail. Verify the old grammar index can still reach the reference directory.
- `drills/{cloze,compounds,listening,reading}` → practice session with the correct format.

## 5. Delivery contract for Claude

**Work in order.** Use a branch per batch or small related group. Start with the shared primitives, then the proof screens, then the end-to-end lesson flow. Keep unfinished visual variants out of the default app. If work pauses, leave the last batch usable and record its commit, evidence, remaining risks and next step at the end of this file. Keep only the next relevant section in the working context.

**Do not change** FSRS, the meaning of known or recognised, grading, progression, the lesson source, dictionary, grammar answer keys, audio timing, song data, imports, database schema, sync keys, backup format, widget, CI or app version to achieve a visual change. Preserve source/AI markers, ruby and Japanese text. Report data defects separately. No new packages are necessary for the proposed standard.

**Verification per batch**

1. Compare the same data before and after at 390 × 844 in dark mode. Include a 320 or 375 pt width, a larger phone, the largest accessibility text size, VoiceOver order, keyboard, Reduce Motion and an iPad pass. Test Japanese IME, long English and long ruby where applicable. Keep the selected tab, progress, close control and last line visible. No horizontal scrolling of ordinary prose.
2. Run focused interaction tests for every changed path. Start with the existing suites below and add tests for the new decisions. Check current filenames before running.

```sh
npx jest --runInBand 'colorContrast|typeScaleGuard|navPanel|lessonPage|grammarFurigana|grammarWorkbook|grammarDrill'
npx jest --runInBand 'reelsScreen|reelsChain|songsScreen|songsTab|songsAddScreen|gapGameScreen|videoTestScreen'
npm run typecheck
npx expo lint --max-warnings 0
bash scripts/check.sh
```

3. Run only the relevant focused group during iteration. Run the full gate before merging. Record failed tests and distinguish baseline failures from regressions by rerunning the affected suites on the base commit. Do not weaken tests. A passing renderer test cannot verify iPhone header chrome, audio or pen input. Label anything unverified.
4. For each change provide before/after screenshots, touched shared components, routes and state cases covered, test results and outstanding native checks. Update the canonical phone standard and affected feature docs as changes land.
5. Finish with one contact sheet of all six roots, one detail, one sheet, one practice question and one result in dark mode. Reject visual drift. Across the set, headings, row edges, selection, audio, dismissal, controls and feedback must mean the same thing. The variation should come from the Japanese, artwork and task.

**Definition of done** — Every route family and overlay above has been reviewed and recorded. A new N5 learner can start studying, find a grammar answer, practise, look up a word, write a kanji and play a song without learning a new set of controls at every step.

## 6. Findings from the interactive design study

**Use the prototype.** Download the HTML file and open it in a browser. It opens on lesson 11. Try How long → Practise this pattern → give a wrong answer → Check answer → Review the pattern → Back to question → finish the round → Retry missed. The top-left menu includes a navigation comparison. Six tabs are the build target. The five-tab switch is for comparison only.

**Scope.** The HTML contains a snapshot of the 120 exercises and 42 patterns for lessons 1–12 at `7ed95de`. The prototype has sample vocabulary, kanji and counts, sample review and writing interactions, illustrative covers and silent music controls. Lesson 11 demonstrates all four parts. Other chapters demonstrate grammar and example lines. The browser may offer Japanese speech. Reloading resets everything. Build against the app’s live data, ruby renderer, exercise engine, native controls and audio. Never ship this HTML, copy its sample data into the course, or treat a browser test as iOS sign-off.

**Carry each finding into its batch.** Add new observations here as soon as they appear, including a way to reproduce the issue and an acceptance check. Record the native result alongside each row as work lands. These observations refer to the study unless identified as source or screenshot findings.

| Batch | Finding | Action and acceptance check |
|---|---|---|
| 0 | The prototype’s first build failed on two icon filenames. Installed Lucide has canonical files for book-bookmark and eighth-notes. Package aliases and filenames differ. | Use the installed package’s public React Native exports in the app. Smoke-test all tabs and choices in the actual Expo build. Never import internal icon files into the app. |
| 0, 1 | At 390 × 844, all five lesson 11 rows fit but the last action had little clearance above the tab bar. Rows with readings take more room than plain kana. | Allow variable heights and vertical scrolling. Prioritise legible ruby over fitting everything. Test narrow widths and large text with the last row fully reachable. |
| 1 | The existing bank provides 120 exercises and 42 patterns across lessons 1–12. The initial prototype only simulated three questions. | Read the production bank, existing IDs and accepted alternatives. Derive skill availability and counts from data. Chapter headings are editorial display labels. Keep the existing 50-lesson course and its later-lesson fallback. |
| 3 | Going to a detail screen can lose typed search text if the parent is rebuilt. | Retain query, selected subview and result position separately for Words and Kanji. Search 国, open an entry and go back. |
| 4 | At phone width, “Masterpiece” was cut off inside a small cover in the first render. | Artwork is identification, not the only label. Put artist and title in flexible text outside the square. Check long names and missing artwork. |
| 1, 3, 5 | In the study, opening Writing from the lesson’s kanji list offered 国 even when the list showed 人, 時 and 間. Unrelated kanji details also linked to 国. | Carry the origin, selected ID and scope through practice and back. Only render related words for the open character. Check that Today, Review, a lesson and an individual kanji can start different queues. |
| 4 | The starter catalogue lists 12 tracks on PLAY. The supplied phone screenshot shows 8. | Count tracks for the user’s actual library or selected mode. Name the scope if it differs from the catalogue. Test partial imports, unavailable audio and an empty collection. |
| 1, 2 | A single “selected lesson” variable made browsing change the drill scope while Today still pointed at lesson 11. | Keep current lesson and preview lesson distinct. From 11, browse 4, practise 4, then check Today still says 11. Use Set as my lesson in 4 and confirm that Today and the next default session now agree. |
| 1 | Results and a retried round share a screen, so replacing the question array can make Back show a previous score with new questions. | Replace a completed round on retry. Drill → feedback → pattern → back must preserve all choices. Going from results to another mode and closing must never resurface stale feedback. |
| 0, 1 | In the duration detail, the English notes inherited the Japanese display face and a short verb ending wrapped alone beside the audio control. | Keep mixed explanations in body type, including inline ruby. Reserve the audio target before measuring Japanese. Check しました and other endings with real device fonts. Permit wrapping rather than reducing text size. |
| 0, 3 | Search fields need a distinct edge even when their fill is close to the page colour. | Add a visible boundary and clear focus state for inputs and answer choices in dark mode. Compare idle, focused and selected side by side. |
| 0 | Source: the phone and the PC reader share `constants/colors.ts`, so changing the dark palette there would have restyled the PC. | The phone’s dark palette is `constants/phoneColors.ts`, exported by `constants/theme.ts` under the old names. `git diff -- constants/colors.ts reader/` stays empty in every batch. |
| 0 | Source: dark fills are now light, so `onSolid` is ink. Text over video or artwork that used it would turn dark. | `Sleeve` and `GapStart` use the light text colour instead. In batch 4, check Reels and Gap game over a bright clip. |
| 0, 6 | At 320 pt the tab label “Lessons” is cut to “Less…” in the web render, which ignores `adjustsFontSizeToFit`. | On an SE-width or zoomed iPhone the six labels are readable in full. Native check open. |
| 1 | Source: 19 pattern titles hold kanji with no reading (二時間 / 三日 / 一か月), and several hold two or three forms joined by slashes. | `utils/patternHeadings.ts` gives each a heading with furigana from `npm run grammar:furigana`, checked against the dictionary. The shared titles are unchanged, since the PC shows them. |
| 1 | Data defect, not fixed here (shared with the PC): `か月[かげつ]` has no leading `\|` in `utils/grammarPatterns.ts` (two notes) and `utils/grammarRefreshers.ts` (two notes), so かげつ sits over 月 alone. | Write `\|か月[かげつ]` in a data change of its own, and check both apps. |
| 2 | The study’s Today banner shows Hara, a postcard the learner may not have earned. | Show the print of the station Tama last reached (日本橋 before the first). A test covers that no later station’s print can appear. |
| 5 | Source: on `/flashcards` the front, the voice row and the back are siblings with the same React key once the answer shows. It predates the redesign. | Give each its own key. No duplicate-key error when a card turns. |
| All | `npm ci` fails on the container’s npm 10 (“Missing: typescript@5.9.3”). npm 11 installs from the same lockfile. | Use `npx npm@11 ci` in a fresh cloud session. No lockfile change. |
| 0 | At 320 pt “Lessons” in the tab bar and any layout that depends on text size never show their real form in the web render (it ignores `adjustsFontSizeToFit` and scales text after layout). | Check the largest text size and an SE-width iPhone. |
| 1 | Readings over whole heads: 何人・何時 and verb forms are split per part (`components/reference/headRuby.ts`); は(わ), へ(え) and 週に2回 keep one reading over the whole, as their data has it. | The PC still shows “10つ” (`utils/numbers.ts`, shared): fix in a change of its own. |
| 2 | The Hiroshige prints have titles without readings. The lifted dark tones in the souvenir art also feed the widget’s PNGs. | At the next `npm run widget:art` run, look at the diff before committing. Add print readings only from a checked source. |
| 2 | On a wide iPad the print band shows about a fifth of the print. | Judge on the iPad; a taller band is one constant in `components/today/PrintBand.tsx`. |
| 3 | The plan asks for export where lists are managed; the app has never had a list export. | A new feature, so the learner’s decision. |
| 3 | `PhotoTextButton` doesn’t catch a photo pick that fails. | Show the usual error alert; check with a denied permission on the phone. |
| 4 | “Play reels” mixes every song, so “Up next” over one song would be untrue. | The caption says “Easiest now” or “Newest”. |
| 4 | At 320 × 568 with a 16:9 video and four choices, the lyric has little room, especially at large text. | Check with display zoom; if the line is cut, cap the video’s height on short screens. |
| 5 | Fill the gap showed the AI translation of a saved line without its ✦ (it predates the redesign). | Fixed on the phone and in the shared data (`ClozeItem.sentence.englishAi`), with a test. The reader’s drill (`reader/src/study/drills/Drills.tsx`) still has to show it. |
| 5 | The sentences in Fill the gap have no furigana data, so only the asked word has a reading. | Decide whether to add sentence pieces to the item. |
| 5 | A single stroke drawn backwards on an unfinished kanji can report “Stroke directions look right” (`utils/strokeFeedback`, unchanged). | Reproduce on a phone; decide whether a lone reversed stroke is flagged. |
| 5 | A quick double tap on Next also pressed Reveal on the next card, in the same place. | A press in the first moment of a card is ignored; test covers it. |
| 6 | Kanji grid: the progress dot differs by colour only (VoiceOver names it). | The learner’s decision: a fill or shape per stage. |
| 6 | `RubyText` wraps by character, so 。 can start a line at 320 pt. | Fixed: closing marks, small kana and ー stay with the character before, an opening bracket with the one after; test covers it. |
| 6 | Taking a word out of My words in Reels forgot its flashcard without asking. It predates the redesign. | Fixed: it asks as the word page does, and only when there is a card to lose. Test covers it. |
| 6 | The sentence editor could be swiped away with typing in it. | Fixed: Cancel in the header, and “Discard this sentence?”. The swipe itself needs a phone. |
| 6 | Switches in Review settings had no name for VoiceOver, and results appeared without being said. | Fixed: a row names its switch, and `useAnnounce` says results. Order and timing need a phone. |
| After 3.0.0 | Back from a kanji found in Lists, on a word page, in a lesson or on Today went to the main Kanji grid; words, Tricky kanji, Stats, lessons and reference pages had the same fault. | Fixed: a page opens in the stack it was tapped in, or over it (`hooks/stackRoutes.ts`, `app/over/`), so Back returns to it. `backNavigation.test.ts` holds it; swipe back needs a phone. |

### Browser baseline for the handoff

The 320 × 568 Chromium run exercised all 120 questions with a correct submission, a deliberate mistake and a successful retry. It opened 42 pattern details and found no horizontal overflow in the tested controls and containers. At 390 × 844, a separate walkthrough completed the five duration questions, opened the explanation from feedback, retried the single miss, checked lesson-scoped writing, changed the current lesson and navigated an album. These checks cover interaction and layout against the existing answer keys. Independent Japanese review, native rendering, VoiceOver, audio, persistence and device performance remain separate checks.

## 7. What was checked · 24 December 2026

**Where it is.** The whole redesign is on `main` (pull request 29).

**Unchanged.** The database schema, FSRS and memory rules, dictionary, song data, backup format, widget, `constants/colors.ts` and `reader/`.

| Check | Result |
|---|---|
| Every route family at 390, 320 and 820 pt, dark, with a learner’s data | One look; no page errors and no sideways scrolling. Light mode still works. |
| Twelve routes and fourteen more on an empty database | Each has a sensible empty state. |
| 28 old and shared routes | Each redirect lands on its page. |
| Today and Review totals before and after two writing answers and two flashcards, with double taps | The same on both pages, and nothing counted twice. |
| Search 国, open an entry, go back (Words and Kanji) | The search text is kept, and in Words the scroll position too. |
| Settings: Review settings and My words | They open. Backup, merge and restore were not run in the browser: they need native file access, and their tests pass. |
| Automated checks | KanjiApp 4,426 tests passed, 83 skipped (they need data that is not in the repository); type-check and lint clean. Onigi Reader tests, type-check, lint and build pass. |

**Three design reviews** were run over the finished screens, as the learner asked: UI/UX Pro Max, Make Interfaces Feel Better, and Apple Design. They praised the look and asked for work on behaviour.

- **Fixed:** the data-loss, VoiceOver and double-tap rows in section 6; writing and number questions that moved when the answer showed; faint outlines and switch tracks; missing pressed states; targets under 44 pt; form sheets without Done or Cancel; success alerts that stopped the learner (now a short message); reading width on the iPad.
- **Not changed:** Reveal and Show answer stay two labels, because writing and flashcards are different acts. The Kanji grid’s dots wait for the learner’s decision.

**Only an iPhone or iPad can confirm:** native headers and swipe back; sheets, alerts over sheets and the keyboard; audio and haptics; Pencil and the palm guard; VoiceOver order; the largest text sizes and tab labels at 320 pt; line breaks in Hiragino; text over real video; sync and the reader link while on; picking real files and photos; the iPad layout.

## 8. The review after the redesign · 24 December 2026

Codex reviewed the finished redesign; each point was checked against the code before anything changed. The look is unchanged.

| # | Point | Found | Done |
|---|---|---|---|
| 1 | Undo of “I know this” in Reels | True: it stored “unknown”, which hid the word’s own progress for good. | Undo puts back exactly what was there, no mark included, and the taken-back mark is synced (`restoreWordMark`, `sync.md`). |
| 2 | Lesson 13’s 〜か patterns | True: two patterns for one thing, and “が and を are left out” stated as a rule. | One pattern (`qword-ka`); links, misses and history of `doko-ka` count for it (`MERGED_PATTERNS`). が and を are “often” left out. |
| 3 | Today opened a previewed lesson | True. | Today opens your lesson; a tab press alone keeps the preview (`store/lessonPreview.ts`). |
| 4 | Seven patterns without exercises | True. | All seven have some; every pattern of lessons 1–12 is now held to at least one by a test. |
| 5 | The 120 exercises | Six credited the wrong pattern, and a few allowed a second answer or explained loosely. | Corrected; about 30 new exercises where one pattern had too few. |
| 6 | The other N5 grammar text | 18 patterns said “always” or “never” where Japanese doesn’t, or left a use out. どうやって named only steps. | Rules softened or completed; どうやって covers a means (で) and steps (て-forms). The register of sources is not in a cloud session, so the new wording still has to be compared with it. |
| 7 | Kanji of the day for a new learner | True: every kanji. | N5 when nothing is chosen. A saved choice stays. |
| 8 | New and due looked alike | True. | “12 due · 5 new” on Today and Review; a queue with nothing to practise offers none. |
| 9 | The song up front in Reels | Unclear. | It says Play this song; the button says Mix all songs. |
| 10 | Lesson Lines went stale, and a failure showed as “none” | True. | Read again when songs, notes or saved lines changed; a failure says so with Try again. |
| 11 | Part of a lesson’s words looked like all of them | True. | “starter words” and one line on completing it. |
| 12 | “Lessons” cut at 320 pt | Not on the phone at normal text size: iOS shrinks the label to about 92%, which the browser ignores. By arithmetic the largest text size may still cut it. | Left alone; a check on an SE-width phone is in the testing checklist. |

Two test suites failed only on a busy machine because they waited in real time against the game’s own timers. They now run on
Jest’s clock, with the same assertions.
