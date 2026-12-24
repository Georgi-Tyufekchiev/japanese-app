# KanjiApp's interface standard (phone and iPad)

The rules for every screen in `app/` and `components/`. CLAUDE.md's "UI" section is the short form and wins where the two
differ. The plan that applies this standard screen by screen is [phone-ui-overhaul.md](phone-ui-overhaul.md); the
approved look is `prototypes/phone/`. The PC has its own standard: [ui-standard-pc.md](ui-standard-pc.md).

It draws on `make-interfaces-feel-better`, `ui-ux-pro-max` and `unslop`; where they disagree with this doc, this doc wins.

## 1. Direction

- **Product**: a study desk for one learner of Japanese who practises kanji, words and grammar every day.
- **Character**: a well-made Japanese workbook: calm, exact, a little warm and lively. Not a generic app.
- **Look**: a deep indigo page, periwinkle controls, warm off-white ink, Mincho Japanese. Flat: hierarchy comes from type,
  space and one hairline between rows. No boxes round sections, no card in a card, no pills for plain facts, no tinted
  rows, no coloured buttons by kind of study. No shadows, gradients, glows, blur or emoji.
- **The Japanese** is the largest thing in its row, on its own line, with its English under it on the same left edge.
- **Signature**: the seal. Vermilion is a miss, and also a pressed seal (`Stamp`, `Hanko`, the journey's road bar).
  Never praise, progress or decoration.
- **Dark mode is the design.** Light mode keeps working with the shared palette and the same components.
- **Check**: if it could belong to any app, it isn't done; if it looks decorated, it isn't done either.

## 2. How to use this doc

Before a UI change read the sections you touch and look for a shared piece (section 8). After, go through the
checklist (section 14) and CLAUDE.md's "Verification". Fix a known gap (section 13) when you are in that file, then
delete its line. `lucide-react-native` is the only icon set.

## 3. Spacing and layout

- **Scale**: `Spacing` xs 4, sm 8, ms 12, md 16, lg 24, xl 40. 2 inside a title/detail stack; `hairlineWidth` for lines.
  Any other value is an optical nudge with a comment.
- **Margins**: 16 (`md`) on both sides of every page and sheet. Root title, rows, tabs, fields and buttons share that edge.
- **Grouping**: space inside a group is smaller than between groups. Sections are `xl` apart on reading pages, `lg` on
  tool pages. Rows touch; their padding and hairline separate them.
- **Heights**: rows at least 52 (`ListRow`, `SettingRow`), 72 where Japanese leads (`BilingualRow`); they grow with text.
- **Headers**: root pages (Today, Lessons, Kanji, Words, Songs, Review, Stats) use `RootHeader` (`header: rootHeader`):
  56 pt, bare menu button, title 28 left beside it, one `HeaderAction` at the right. Every deeper page keeps the native
  header with `detailHeaderOptions` (17 semibold, indigo back, swipe back).
- **Bottom actions**: a page's one action sits in `ActionBar` under the scroll view, not at the end of the content.
- **Floating bars**: pad the content by the bar's computed height plus `xl`.
- **Safe areas**: tab and stack pages rely on the headers and tab bar; full-screen pages use `useSafeAreaInsets`.
  No `SafeAreaView`.
- **Writing screens**: Reveal and Pass / Fail sit below the canvas; size it with `useCanvasFit`.
- **iPad**: `SideBar` instead of the drawer; keep running text to about 70 characters a line.
- **Lists** over about 50 items: `FlatList` / `SectionList`.

## 4. Colour and surfaces

- **Source**: `useTheme().colors` and the helpers from `@/constants/theme`. No hex, `'white'` or `'black'` in `app/` or
  `components/`. The phone's dark palette is `constants/phoneColors.ts`; `constants/colors.ts` belongs to the PC reader
  too.
- **Surfaces**: page, `surface` (sheets, fields, tiles, real material such as a sheet of work), and `*Soft` tints for a
  selected state or a second-level button. A dimmed `SCRIM` behind sheets and the drawer.
- **Text**: `text`, `textSecondary`, and the `*Text` shades for any small coloured text (raw accents only at 24 pt and up,
  `// large text`).
- **Fills**: always a `*Fill` with its foreground (`accentFill`). In dark mode the fills are light and carry dark ink.
  Text over a video or artwork stays light (`R.text`), whatever the theme.
- **Meaning**: indigo for controls, audio and writing; sage pass; vermilion miss; amber guidance, backups and streak.
  A kind of study doesn't recolour its buttons, rows or icons. Colour is never the only signal.
- **Edges**: a hairline `border` for structure; a 1 pt `textSecondary` outline on inputs and answer choices (3:1), 2 pt
  indigo when focused; 2 and up only on the seal and `FeedbackBurst`. Images get `imageOutline(isDark)`.

## 5. Type

- **Roles**: use `TextStyles` (theme.ts): `rootTitle` 28, `title` 24, `sectionTitle` 16 semibold, `rowTitle` 16,
  `rowDetail` 14, `meta` 13, `body` 16/24, `jpRow` 22 Mincho, `jpSentence` 22/36, `jpLead` 34, `numeral` 40 serif.
  Colour is added where used.
- **Sizes**: `Type` only (xs 12 is the floor). Glyphs at their own size carry `// kanji size`.
- **Weights**: regular and 600.
- **Families**: `Fonts.kanji` (Mincho) for Japanese content, `Fonts.latin` for English and controls, `Fonts.ui` for
  Japanese interface text. English glosses and notes are never set in Mincho.
- **Numbers**: tabular on counts; a number tweens only through `AnimatedCount`.
- **Case**: sentence case. Uppercase only on status tags at 12.
- **Dynamic Type**: body text is never capped; tight labels cap at `MaxScale.label`, big headings at
  `MaxScale.display`. Never truncate Japanese, a reading, an answer or a primary meaning.
- **Furigana**: `RubyText` for a line, `RubyNote` for mixed text.

## 6. Icons and glyphs

- **Stroke** 1.5 (from `LucideProvider`), 2 inside `FilledButton`, 2.25 on the active tab.
- **Sizes**: `IconSize` sm 16, md 20 (rows), lg 24 (headers, tab-like controls).
- **Colour**: the text role beside it (`textSecondary` in rows), indigo for header actions.
- **Tabs** (and the same in the panel): Today `Sun`, Lessons `BookOpen`, Kanji `Notebook`, Words `Search`, Songs `Music`,
  Review `RotateCcw`, Stats `ChartNoAxesColumn`.
- An icon beside a label is hidden from VoiceOver; an icon-only button has a label.
- **Text glyphs allowed**: `✦` (AI mark), `·`, `→` for a direction, `…` for busy. No `✓`, `★`, `＋`; no emoji.

## 7. Copy

- **Voice**: second person, plain, calm, short. Say what happens, not how good it is. No hype words, no "Welcome back".
- **Case and punctuation**:
  - Sentence case for every title, button and label.
  - Short strings (titles, buttons, chips, labels) have no trailing period. Notes, empty states and errors that are full sentences keep their periods.
- **Exclamation marks**: none in English UI text. Only the encouragement phrases in `utils/encouragement.ts` and Japanese (全部できた！) may have them.
- **Say less** (the learner's rule, 20 November 2026). The screen names things and shows them; it doesn't explain them.
  - **Labels and buttons**: 1–3 words that name the thing or the action.
  - **A setting's note**: one line, about 8 words, saying the effect ("Fewer new kanji while many are due"), never the mechanism.
  - **Empty states**: one short sentence. When a button beside it says how to fill it, the sentence doesn't repeat that ("Nothing due yet" + Open Review).
  - **Page and section intros**: none by default. The title and the content say it.
  - **No "Tap X to …"** for what a tap obviously does ("Tap a level to see it"). The first-time cues of Reels are the exception. Show one at a time and retire each after its action or three displays (docs/songs.md 13.10). No advice the learner didn't ask for ("study today to keep your streak").
  - **Don't repeat**: never say what the control, the title or the next line already shows.
  - **Behind a ?**: how something works goes behind a `?`, never inline. That means scheduling rules, limits and their exceptions, FSRS and retention, the boxes' rule, what counts as known, privacy and where data goes, file formats, and setup steps. The `?` is a small `CircleHelp` icon (`IconSize.sm`, `textSecondary`, `hitSlop` to 44, label `About …`) beside the title or setting it explains: `components/InfoButton.tsx`, or the `info` prop of `SettingRow`. It opens a `BottomSheet` with at most a few short lines.
  - **Alerts**: the title says what happens, and the message is at most one sentence ("Replaces all current data. A safety copy is kept.").
  - **Accessibility labels**: the name and the state, not a sentence.
  - **The test**: delete the sentence. If the learner wouldn't miss it while doing the task, it stays deleted, or goes behind the `?`.
  - **Not covered**: grammar and reference text (pattern points, the numbers and こそあど pages) is content, not chrome, so this rule doesn't cut it. Only its "Tap an item to …" sentences go.
- **Errors**: say the cause and what to do next, in one sentence.
- **Typography**:
  - `…` (one character) for busy states ("Saving…").
  - `·` between facts ("Start · 12 cards").
  - Curly quotes and apostrophes (’ “ ”).
- **Spelling**: British. Practise is the verb, practice the noun.
- **The learner's words** (also in CLAUDE.md):
  - "list", never "tag"
  - "My words"
  - "Tricky kanji", never "problem"
  - "keeps slipping", never "leech"
  - the Leitner names (Starting … Mastered) and "New", never "Box N"
  - な-adjective / い-adjective, never romaji
  - Tama is never given a pronoun

## 8. Controls, touch and feedback

- **Shared pieces** (extend one narrowly rather than restyle it):
  - `FilledButton`: the one primary (indigo, 52 high). `variant="outline"` is the soft second-level button, `"plain"` a
    text link, `size="small"` 44. `tone` `pass` / `miss` / `guide` only for grading.
  - `SegmentedControl` (text tabs with an underline), `SearchField`, `Stepper`, `FilterChip`.
  - `ListRow`, `BilingualRow`, `SettingRow` (`info`, `divider`), `Section` + `SectionTitle`, `Card` (only for a tappable
    or real surface).
  - `ActionBar`, `StateView` (`LoadingView`, `EmptyView`, `ErrorView`).
  - `BottomSheet` and its wrappers, `SheetTitle`, `ReviewSheet`, `InfoButton`, `AudioButton`.
  - `PracticeHeader` (close, name, count, progress) and `DrillSummary` for every practice.
- **One filled primary per screen**; the grading set under the canvas counts as one.
- **Sheets**: `OptionSheet` / `BottomSheet` to choose, `ReviewSheet` to read or fill a short form, the native formSheet
  for the word page. Anything that starts something navigates from the sheet's `onDismiss`.
- **Touch targets**:
  - At least 44 × 44, by `minHeight` / `minWidth` or by `hitSlop`.
  - At least 8 between neighbouring targets.
  - Two `hitSlop`s never overlap.
- **Press feedback** (the first two are the only two kinds):
  - `SquishPressable` (scale 0.96, spring with bounciness 0) for buttons and cards that start something.
  - `PRESSED_OPACITY` (0.7) for rows and icon buttons.
  - No other opacity literals.
- **Disabled**: a disabled control has `accessibilityState={{ disabled: true }}`, no action, and reduced opacity. `FilledButton` already does this.
- **Destructive actions** confirm through `Alert` with the `'destructive'` style. A vermilion button only ever grades (`tone="miss"`), never deletes.
- **Haptics** (`void Haptics.x()`):
  - `selectionAsync` for a choice (sheet option, stepper, chip, toggle).
  - `notificationAsync` for a graded result (Success for a pass, Warning / Error for a miss) and for a save.
  - `impactAsync` Medium for a long-press or a selection start, Light for a stroke, Heavy for the seal.
  - Never on plain navigation or scrolling.

## 9. Motion

- **Where**: every animation goes through `components/Motion.tsx` (`FadeIn`, `SquishPressable`, `useIdleLoop`, `Sway`) or the shared pieces built on it. Each one checks `useReducedMotion()`, and under Reduce Motion it shows the end state at once.
- **What**: animate `transform` and `opacity` only, with `useNativeDriver: true`. A bar grows by `scaleX`, not `width`.
- **Timings** (no tokens yet, section 13):

  | Motion | Duration and easing |
  |---|---|
  | Press | spring, bounciness 0; snap-back 150 |
  | Sheet | open 280, close 200, out-cubic (the exit is shorter) |
  | Drawer and sidebar | 260 |
  | A selection change (tab, choice) | 150–220, or none |
  | Entrance (`FadeIn`) | 420, rising 14 |
  | Rings, bars and counts | 600–900 |
  | `FeedbackBurst` | 650 |
  | `Stamp` | 260 after 250 |

- **Restraint**:
  - At most one entrance per screen. No per-row staggers on screens the learner opens every day.
  - No loops, except Tama's idle (`useIdleLoop`), which stops under Reduce Motion.
  - Nothing animates on a frequent action beyond its press feedback.
- **Motion is never the only feedback**: the burst has words, the grade has a haptic and a colour, and a count has its final number.

## 10. Accessibility

- Every `Pressable` has an `accessibilityRole`.
  - It gets an `accessibilityLabel` when its visible text doesn't say what it does.
  - It gets `accessibilityState` for selected, checked, disabled or expanded.
- Titles of sheets and sections are headers (`accessibilityRole="header"`, as `SheetTitle` does).
- Results and changes announce themselves (a live region, as `FeedbackBurst`). Nothing steals focus.
- The VoiceOver order follows the visual order. A row reads as one element with a full label ("食べる, to eat, Familiar").
- Contrast is held by the `*Text` and `*Fill` tokens (`colorContrast.test.ts`). A new colour pair gets a line in that test.
- Every gesture has a visible control as well: swipe-to-dismiss has a Done, and long-press has a menu entry or a button.

## 11. Moments: where the richness goes

- **The moments**:
  - **The kanji**: `DrawnKanji`, the `StrokePlayer`, a Mincho headword on the dashed grid.
  - **The seal**: `Stamp` at the end of a session, `Hanko` in the stamp book.
  - **The journey**: painted prints and postcards. New scenes are painted plates and sprites composited, never watercolour faked in SVG.
- **Around them**: a screen has at most one moment. The chrome around it stays quiet: no extra colour, borders or motion competing with it.
- **Decoration**: no decorative filler (blobs, gradients, sparkles, glossy tiles). If a screen feels empty, the fix is space and type, not decoration.
- **Template check**: if you swapped in another app's name, would the screen still fit? Then it lacks the product: the kanji, the learner's own words, the seal.

## 12. What the tests guard

- `typeScaleGuard.test.ts`: no stray `fontSize` under 44.
- `textColorGuard.test.ts`: no raw accent or JLPT / status colour as small text.
- `colorContrast.test.ts` (shared palette) and `phoneColors.test.ts` (the phone's dark): text, fills, JLPT and status
  shades at 4.5:1, outlines at 3:1. A new colour pair gets a line there.
- `components/__tests__/designSystem.test.tsx`: root header, button tones, tabs.
- `routes.test.ts`: no links to moved routes. `eslint.config.js`: no React in shared code.
- Not guarded: spacing, radius, weight, line height, icon size, copy, accessibility labels.

## 13. Known gaps

- **Screens not yet moved** to these pieces follow phone-ui-overhaul.md's batches: own rows, section titles in grey,
  several filled buttons on one page, own empty states.
- **Weights and radii**: some `'700'` / `'800'` and raw radii remain.
- **Odd spacing** values remain (`kanji/[literal].tsx`, `WordPage.tsx`, `words/breakdown.tsx`).
- **Targets under 44**: `compare.tsx`, `words/index.tsx`, `journey/index.tsx`, `practice/[literal].tsx`,
  `StrokePlayer.tsx`, `ListSearchResults.tsx`.
- **Motion** has no duration tokens.
- **iPad**: reading pages have no text measure.

## 14. Checklist

- [ ] Spacing, sizes and radii are tokens; one 16 pt edge; equal things look equal.
- [ ] The right header for the page; tabs, rows and buttons are the shared ones.
- [ ] No boxes round sections, no tinted rows, no colour without a meaning; vermilion is only a miss or the seal.
- [ ] Japanese largest, on its own line, never truncated; furigana where there is a reading.
- [ ] Colours from the theme; small coloured text is `*Text`, fills carry their foreground.
- [ ] `TextStyles` / `Type`, two weights, tabular counts.
- [ ] Sentence case, the learner's words, labels 1–3 words, no intros.
- [ ] One filled primary. Targets at least 44, 8 apart. Haptics as in section 8.
- [ ] Motion only through `Motion.tsx`; works with Reduce Motion.
- [ ] Roles, labels and states on every control; VoiceOver order matches the screen.
- [ ] Looked at 390 and 320 wide, at a large text size, and iPad where the layout is shared; light still works.
- [ ] `npm test`, `npm run typecheck`, `npx expo lint --max-warnings 0`.
