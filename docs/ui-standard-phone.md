# KanjiApp's interface standard (phone and iPad)

These are the rules every session follows when it builds or changes a screen in `app/` or `components/`.
CLAUDE.md's "UI Design Standards" is the short form and wins where the two differ. This doc adds the detail,
the reasons, and the list of places where the code doesn't follow it yet (section 13). The PC has its own standard:
[ui-standard-pc.md](ui-standard-pc.md).

It draws on three review skills, `make-interfaces-feel-better`, `ui-ux-pro-max` and `unslop`, applied to this app.
When one of them disagrees with this doc, this doc wins. Section 2 lists the parts of those skills that don't apply here.

## 1. Direction

- **Product**: a study desk for one learner of Japanese, taking lessons, who practises kanji, words and grammar every day on an iPhone and an iPad.
- **Character**: calm, exact, a little warm. A teacher who doesn't raise their voice.
- **World**: washi paper and sumi ink. Mincho kanji on a dashed practice grid, a seal pressed in red, the Tōkaidō prints of Tama's journey.
- **Moments**: where the richness goes (section 11). The kanji being drawn, the seal at the end of a session, the journey's painted prints. Everything else stays quiet.
- **Signature**: the seal. Vermilion is a miss, and also a pressed seal: the session `Stamp`, the `Hanko`, the journey's road bar. It is never praise, progress or decoration.

The chrome is flat paper: background, surface and soft tints, with hairlines and no shadows. Colour carries meaning (CLAUDE.md lists what each accent means). On any screen you can say what the one accent is for.

## 2. How to use this doc

- **Before** a UI change, read the sections for what you touch. Before you write a new piece, look for a shared one (section 8).
- **After**, go through the checklist (section 14) and run the checks in CLAUDE.md's "Verification".
- **Gaps** (section 13): fix one when you are already changing that file. Don't sweep the codebase in an unrelated change. When you fix one, remove it from the list.
- **Reviews**: when asked to review or polish a screen, use the three skills' review formats with this doc as the direction. Report against these rules, not against the skills' defaults.
- **Parts of the skills that don't apply here**:
  - `ui-ux-pro-max`: its icon library default (Phosphor). This app uses `lucide-react-native` only. Its design-system generator doesn't apply either: the direction is set. Material, Android and web-only rules (cursor, viewport, `srcset`) don't apply. Its 16 px body minimum doesn't apply: the learner picked `Type.md` 15 as body.
  - `unslop`: landing-page heroes, generated scenes and the story video don't apply. Its token values don't apply: use `constants/theme.ts`.
  - `make-interfaces-feel-better`: "shadows for elevation" doesn't apply, because the phone is flat. CSS-only rules map to React Native as follows:
    - `tabular-nums` → `fontVariant: ['tabular-nums']`
    - transitions → `Animated` with `useNativeDriver`
    - `text-wrap` → no equivalent, so keep titles short instead

## 3. Spacing and layout

- **Scale**: `Spacing` xs 4, sm 8, md 16, lg 24, xl 40. Every padding, margin and gap comes from it.
  - 12 is written `Spacing.sm + Spacing.xs` until a token exists (section 13).
  - 2 is allowed as the micro-gap inside a title/detail stack (`gap: 2`).
  - `StyleSheet.hairlineWidth` is the line.
  - Other odd values (1, 3, 5, 6, 7, 10, 14) are not allowed. The exception is an optical nudge, which carries a comment saying what it centres.
- **Screens**:
  - `ScrollView` with `contentContainerStyle: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xl }` and `backgroundColor: colors.background`.
  - Reading pages (Today, the kanji page, `WordPage`, the lesson page, a pattern page) put `gap: Spacing.xl` between their `Section`s.
  - Tool pages (Settings, lists, breakdown, journey) use `Spacing.md`.
  - A `Section`'s own gap is `Spacing.sm`.
- **Grouping**: space inside a group is smaller than space between groups. A section title sits closer to its own rows than to the section above it.
- **Same thing, same size**: all rows in one list share one height and one gap. Row heights:
  - `ReviewRow` and settings rows: at least 44
  - `QueueRow`: 56
- **Alignment**: icons sit in one column (a fixed icon box), labels start on one line, and numbers align right.
- **Floating bars**: a screen with a floating bar (selection bar, grid actions) pads its bottom by the bar's height plus `Spacing.xl`, computed from the bar, not a literal like 96 or 160.
- **Safe areas**: tab and stack pages rely on the native header and tab bar. Full-screen modals (session, flashcards, drills, practice, sheet) use `useSafeAreaInsets`. Don't add `SafeAreaView`.
- **Writing screens**: Reveal and Pass / Fail sit below the canvas, where the thumb is. The canvas is sized from the measured parts (`useCanvasFit`) so they stay on screen at large text.
- **iPad**:
  - The left column is `SideBar`, and the iPhone gets `NavDrawer` (docs/navigation-redesign.md 5).
  - New reading pages keep running text to about 70 characters a line (a `maxWidth` on the text column).
  - Tables and grids may use the full width.
- **Lists**: more than about 50 items → `FlatList` / `SectionList`, never a long `ScrollView` of mapped rows.

## 4. Colour and surfaces

- **Source**: every colour comes from `useTheme().colors` or a helper in `constants/colors.ts` (`jlptColor`, `leitnerColor`, `withAlpha`, `accentFill`). No hex, `'white'` or `'black'` in `app/` or `components/`. The code has none today, so keep it that way.
- **Layers**: background → surface → `*Soft` tint, with a hairline `colors.border`. No shadows, no `elevation`, no gradients, no glows, no blur as decoration. A dimmed backdrop behind a sheet is the only scrim.
- **Text and fills**:
  - **Text roles**: `text`, `textSecondary` and the `*Text` shades. Small coloured text always uses a `*Text` shade.
  - **Solid fills**: always a `*Fill` token with its foreground (`accentFill`, `onSolid`, `onAccent`).
  - **Exception**: raw accents on text are allowed only at 24 pt and up (`// large text`).
- **One accent leads**: a screen's action takes the colour of its kind: writing indigo, flashcards sage, mixed review and guidance amber. Other controls on that screen are neutral or outline.
- **Semantic colour is never the only signal**:
  - A pass or a miss also has a word and a haptic.
  - A JLPT colour has its N label, and a box colour has its `leitnerName`.
- **Borders**:
  - Hairline for structure.
  - 1.5 only on outline buttons.
  - 2 and up only on the seal (`Stamp`, `Hanko`) and `FeedbackBurst`.
- **Images**: images and prints get `imageOutline(isDark)` (1 pt, black or white at 10%).

## 5. Type

- **Families**:
  - `Fonts.kanji` (Hiragino Mincho) for kanji and Japanese headwords.
  - `Fonts.ui` (Hiragino Sans) for Japanese UI text.
  - `Fonts.latin` (SF Pro) for English.
  - Bold Japanese uses the W6 families (`Fonts.uiBold`, `Fonts.kanjiBold`), not `fontWeight`.
- **Sizes**: `Type` only. xs 12 is the floor. Glyphs drawn at their own size carry `// kanji size` (`typeScaleGuard.test.ts`).
- **Weights**: two weights, regular and 600, and hierarchy comes from size and colour first.
  - `'300'` only for large numerals (`Type.xl` and up, as `QueueRow`'s counts).
  - No `'700'` or `'800'`.
- **Line height**: there is no token yet (section 13). Use about 1.4× for UI text and 1.5× for notes and paragraphs:

  | Size | Line height |
  |---|---|
  | `Type.xs` | 16 |
  | `Type.sm` | 18 |
  | `Type.md` | 21 |
  | `Type.lg` | 25 |
  | `Type.xl` | 30 |
  | `Type.xxl` | 36 |

  Furigana goes through `RubyText`, which sets its own (1.3× the base, readings at half size).
- **Case**: sentence case everywhere, titles included (`SECTION_TITLE_STYLE`). Uppercase only on tags and status labels, at `Type.xs`, 600, letter spacing 0.5–0.6.
- **Tracking**: `letterSpacing` only on those tags and on spread-out big kanji. Never negative on small text.
- **Numbers**: counts, timers, stats and anything that changes use `fontVariant: ['tabular-nums']`. A number tweens only through `AnimatedCount`.
- **Dynamic Type**: body text is never capped. Labels in tight rows, chips and tabs cap at `MaxScale.label`, and large headings at `MaxScale.display`. Check a new screen at the largest size: nothing is cut off and nothing overlaps.
- **Italic**: none.

## 6. Icons and glyphs

- **Library**: `lucide-react-native` only.
- **Stroke**:
  - 1.5 everywhere, from `LucideProvider` in `app/_layout.tsx`.
  - 2 inside `FilledButton`, beside its 600 label.
  - The tab bar uses 1.5, and 2.25 when active.
  - No other stroke values.
- **Sizes**: `IconSize` only.
  - `sm` 16 beside xs/sm text.
  - `md` 20 in rows.
  - `lg` 24 in headers and on its own.
- **Colour**: an icon takes its text role (`textSecondary` in rows), its kind's accent, or indigo for header actions (gear, back). An icon never gets a colour of its own.
- **Accessibility**: an icon beside a text label is decorative and hidden from VoiceOver. An icon-only button has an `accessibilityLabel`.
- **Text glyphs allowed in UI strings**:
  - `✦` as the amber tag marker and the AI-translation mark
  - `·` as the separator, with spaces
  - `→` in a label naming a direction ("English → Japanese")
  - `…` for busy states

  Not allowed: `✓`, `★`, `＋` in text. Use the `Check`, `Star` and `Plus` icons.
- **No pictographic emoji** anywhere. Kaomoji only in Tama's phrases (`utils/encouragement.ts`).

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
  - **No "Tap X to …"** for what a tap obviously does ("Tap a level to see it"). No advice the learner didn't ask for ("study today to keep your streak").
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

- **Use the shared pieces**:
  - `FilledButton` (filled or outline, regular or small)
  - `SettingRow` (its `info` prop adds the `?`)
  - `InfoButton` (the `?` behind which how-it-works text goes)
  - `Section` (reading sections, no box)
  - `Card` (only for something you tap)
  - `SectionTitle`
  - `SheetTitle`
  - `BottomSheet` and its wrappers (`OptionSheet`, `FilterSheet`, `PracticeCountSheet`)
  - `ReviewSheet` (`components/review/`)
  - `QueueRow` / `ReviewRow` (`components/review/`)
  - `Stepper`, `SearchField`, `AudioButton`

  A new kind of control needs a reason it can't be one of these.
- **One filled primary per screen**: everything else is outline, small or a row. The grading set under the canvas (Reveal, Pass, Slip, Fail) counts as one control.
- **Sheets**:
  - `OptionSheet` / `BottomSheet` for choosing.
  - `ReviewSheet` for reading or a short form.
  - The native formSheet for the word page.
  - Anything that starts something navigates from the sheet's `onDismiss`, never while it is open.
- **Touch targets**:
  - At least 44 × 44, by `minHeight` / `minWidth` or by `hitSlop`.
  - At least 8 between neighbouring targets.
  - Two `hitSlop`s never overlap.
- **Press feedback** (the first two are the only two kinds):
  - `SquishPressable` (scale 0.96, spring with bounciness 0) for buttons and cards that start something.
  - `PRESSED_OPACITY` (0.7) for rows and icon buttons.
  - No other opacity literals.
- **Disabled**: a disabled control has `accessibilityState={{ disabled: true }}`, no action, and reduced opacity. `FilledButton` already does this.
- **Destructive actions** confirm through `Alert` with the `'destructive'` style. Vermilion is never a button colour.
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

- **Guarded today**:
  - `utils/__tests__/typeScaleGuard.test.ts`: a `fontSize` literal under 44 that isn't a `Type` value fails (escape: `// kanji size`).
  - `utils/__tests__/textColorGuard.test.ts`: `color: colors.indigo|sage|vermilion|amber` or `jlptColor(` / `leitnerColor(` as text colour fails (escape: `// large text`, 24 pt and up). Icon `color={…}` props are not checked.
  - `utils/__tests__/colorContrast.test.ts`: every `*Text` shade, fill pair and JLPT / Leitner shade at 4.5:1 in both themes.
  - `utils/__tests__/routes.test.ts`: no links to moved routes.
  - `eslint.config.js`: no React, React Native or Expo in shared code.
- **Not guarded**: spacing, radius, weight, line height, icon size, uppercase, exclamation marks, accessibility labels. Those are on you and the checklist.

## 13. Known gaps

Fix these when you are already in the file (section 2), then delete the line.

- **Missing tokens** in `constants/theme.ts`:
  - a 12 spacing step (the PC has `--space-ms`; the phone writes `Spacing.sm + 2`, `+ 4`, `md - 2` about 80 times)
  - line heights
  - weights
  - motion durations and easing
  - a scrim colour (`rgba(0,0,0,0.4)` in `components/BottomSheet.tsx` and `components/NavDrawer.tsx`)
- **`FilledButton`**: `paddingVertical: 14` is off the scale.
- **Weights and radii**:
  - `fontWeight` `'700'` (13 uses) and `'800'` (2).
  - Raw radii 2, 3, 4, 6, 9, 20 and 44 (for example `components/KanjiGridCard.tsx`, `components/LeitnerBadge.tsx`, `components/WordBadges.tsx`, `components/Celebrate.tsx`). The `Stamp` and `Hanko` circles are fine.
- **Odd spacing**: padding, margin and gap values of 1, 3, 5, 6, 7, 10 and 14. The worst files are:
  - `app/(tabs)/kanji/[literal].tsx`
  - `components/WordPage.tsx`
  - `app/(tabs)/words/breakdown.tsx`
- **Section gaps** off the rule in section 3: My words (`sm`), Saved lines (`xs`), a pattern page (`lg`, `Spacing.md + 4`).
- **Targets under 44** with no `hitSlop`:
  - `minHeight` 36–40 in `compare.tsx`, `words/index.tsx`, `journey/index.tsx`, `practice/[literal].tsx`
  - `ListSearchResults.tsx` 32
  - the 26–28 wide row badges in the drills and `MixSheet.tsx`
- **Press opacity**: a literal 0.5 in `app/(tabs)/kanji/[literal].tsx` and `app/(tabs)/words/breakdown.tsx`.
- **Glyphs in text**: `✓` (`kanji/[literal].tsx`, `WordListRow.tsx`), `★` (Review's empty queue, My words' hint), `＋` ("＋ New list…").
- **`components/KanjiGridCard.tsx`**: icon size 12 and stroke 3.
- **Copy**:
  - "Practice Stroke Order" (title case, `kanji/[literal].tsx`).
  - "Nice work!" (`trouble.tsx`).
- **Empty states**: no shared empty-state piece. Each screen has its own `styles.empty`, and a shared one would hold the rule in section 7.
- **Too much text** (section 7, "Say less"):
  - about 75 visible strings run over 15 words
  - all 21 `SettingRow` notes in `components/review/ReviewSettingsSheet.tsx` explain the mechanism
- **Worst files for text**, most first:
  - `components/review/ReviewSettingsSheet.tsx`
  - `app/settings.tsx` (the voice, backup and merge texts and their Alerts)
  - `app/(tabs)/review/index.tsx` (the intro)
  - `app/flashcards.tsx` and `app/session.tsx` (empty states and captions)
  - `app/(tabs)/words/saved-lines.tsx`
  - `app/(tabs)/words/lists/` (`[id].tsx`, `import.tsx`, `paste.tsx`, `photo-words.tsx`, `index.tsx`)
  - `app/(tabs)/words/breakdown.tsx`
  - `app/(tabs)/kanji/trouble.tsx`
  - `components/KanjiProgress.tsx` (`LEITNER_RULE`)
  - `components/NoteCard.tsx`
  - the four drills' empty states
  - `components/LinkCard.tsx`
- **iPad**: reading pages have no text measure.

## 14. Checklist

- [ ] Every padding, margin and gap is a `Spacing` value (or 2, or a commented nudge). Equal things have equal sizes.
- [ ] Icons, labels and numbers each sit in one aligned column.
- [ ] Colours only from `colors` and the helpers. Small coloured text is a `*Text` shade, fills are `*Fill` + foreground.
- [ ] One accent leads, and it means the screen's kind. Vermilion is only a miss or the seal.
- [ ] No shadows, gradients, glows or emoji.
- [ ] `Type` sizes and two weights. Line height about 1.4× (1.5× for paragraphs), tabular numbers on counts.
- [ ] Sentence case. No `!` and no trailing periods on short strings. The learner's words.
- [ ] Say less: labels 1–3 words, notes one line, empty states one sentence, no intros. How it works sits behind a `?`.
- [ ] One filled primary. The shared pieces are reused, not restyled.
- [ ] Targets at least 44 and at least 8 apart. Press feedback is the squish or `PRESSED_OPACITY`. Haptics follow section 8.
- [ ] Motion only through `Motion.tsx`, transform and opacity, and the screen works with Reduce Motion on.
- [ ] Roles, labels and states on every control. VoiceOver order matches the screen.
- [ ] Checked in light and dark, at the largest text size, on an iPhone width and on iPad.
- [ ] At most one moment, and the chrome around it stays quiet.
- [ ] `npm test`, `npm run typecheck`, `npx expo lint --max-warnings 0`.
