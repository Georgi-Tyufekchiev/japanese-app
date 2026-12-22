# Navigation (KanjiApp 2.15.0, built)

Built on 19 November 2026 (steps M1–M7) from the learner's words: "a bit of redesign in the menus is needed in general
because it's dumb to have a menu called Words and then I have grammar in it, saved lines and now lessons; it's not well
structured right now, and the Today menu is half empty now." They also asked whether a drawer or sidebar would be better
(section 5).

The learner attends lessons that follow Minna no Nihongo I, and that is the centre of their study. The lesson page
(`docs/lesson-and-speaking.md` 2) answers "what is in this week's lesson, and how ready am I?", so the course got a tab
and Today leads with the learner's lesson.

## 1. The map

Five tabs (`app/(tabs)/_layout.tsx`, `expo-router/js-tabs`, Lucide icons): **Today · Lessons · Kanji · Words · Review**.
(Since 21 December 2026 there is a sixth, **Songs**, between Words and Review: docs/songs.md 15.)
Settings is a page in the root stack (`app/settings.tsx`, the gear in Today's header, same URL as before). Sessions,
drills, writing and the journey are full-screen pages in the root stack (`app/_layout.tsx`), so the tab bar is never
beside the writing canvas.

| Tab (icon) | Question | Holds |
|---|---|---|
| Today (`House`) | What do I do now? | the plan (`TodayCard`, Tama's row), the kanji of the day, quiet rows (Tricky kanji, Back up) |
| Lessons (`GraduationCap`) | Where am I in the course, and what is in it? | the hub (`/lessons`), the lesson page `/lessons/[n]`, grammar by level and pattern pages, the reference pages |
| Kanji (`BookOpen`) | Where am I with the kanji? | search, filter, Select; `KanjiProgress` (rings, box ladder, **Tricky kanji** row); the grid; kanji pages, `/kanji/trouble` |
| Words (`Languages`) | What does this word mean, and which words are mine? | search (Kind, Word level) and breakdown button; **Yours**: My words, Lists (`/words/lists/…`), Saved lines (when any); no browse; word pages; `/words/breakdown` |
| Review (`RefreshCcw`) | What can I practise? | the queues (Writing, Kanji, My words), one Practice row (`PracticeSheet` → `/practice-session`, `docs/practice.md`), Tricky kanji / keeps slipping, Review settings |

Outside the tabs: `/session`, `/flashcards`, `/practice/[literal]`, `/sheet/[literal]`, `/drills/*`
(full-screen modals); `/journey`, `/journey/postcard/[station]`, `/journey/gifts`.

## 2. What was wrong

1. Words answered four questions: a dictionary, the learner's own words, lines from videos and, one row down, the whole
   grammar course with the lesson pages inside it.
2. The course had no home: the lesson page, grammar by lesson, "My lesson" and the course lists lived in three places.
3. Today was half empty once the JLPT rings and box ladder moved to the Kanji tab, and said nothing about this week's
   lesson.
4. Lists sat under Kanji but are mostly word lists; Tricky kanji had no entry in the Kanji tab; Settings took a tab slot
   for a page visited a few times a month.

## 3. The structure

Grammar in this app is reminders for a learner taking lessons (docs/rules.md 12), so it belongs with the lessons, not the
dictionary. Words holds what is about words: the dictionary, the learner's words (My words, Lists) and the lines the
words were met in (a saved line is where a word was met, docs/rules.md 15; the breakdown that reads them is this tab's
tool). Settings is a gear on Today's header (top right, the easier corner for a right hand).

### 3.1 Lessons tab (`app/(tabs)/lessons/`)

The hub (`index.tsx`) is compact, about one screen, `Section`s with no boxes and rows rather than cards:
1. **第N課** (the learner's lesson, the `grammar` setting `lesson`): the summary line (`lessonSummary`: "9 of 14 words
   known · 3 kanji started · 4 patterns"), **Open lesson N** (the one filled button), its patterns as rows (a tap
   opens `GrammarSheet`), ‹ › to browse (browse only, `components/lesson/StepButton.tsx`). "Set as my lesson" shows
   while browsing a lesson that isn't the learner's, and is the only way to change it. With no lesson set the hub shows
   Lesson 1 with that link.
2. **Lesson N of 50 ›** ("50 lessons" with no lesson set): one quiet row opening the All lessons
   `BottomSheet` with the 1-50 grid (amber = mine, sage = had); a cell opens `/lessons/[n]` once the sheet has closed (`onDismiss`).
3. **Grammar**: rows N5 / N4 / N3, then "Not in the book" (`grammar/level/other`), each with its count.
4. **Reference**: rows Making questions, Connectors, こそあど, Counters & numbers with their examples
   (`utils/referencePages.ts`).

The summary line comes from `getLessonSummary`. The lesson page (`[n].tsx`, docs/lesson-and-speaking.md 2.2) is 第N課,
the summary and ‹ ›, then four parts under a control that sticks to the top (`components/SegmentedControl.tsx`, the
route's `?part=`): **Grammar** (the patterns with their points), **Words** (Review these words, the words by kind, Add
words from a photo), **Kanji** (Practise writing, the started kanji) and **Lines** (the notes lines, then per pattern).

Stack-aware taps: the Lessons stack re-exports what its pages open (`lessons/word/[id]`, `breakdown`, `photo-words`,
`add-to-list`), and `/words/grammar/[id]` stays a re-export in the Words stack, so a tap stays in the tab it was made in
(the pattern of `kanji/word/[id]`). `hooks/useStackRoutes.ts` (`pattern`, `word`, `breakdown`, `addToList`) is the one
helper, used by `GrammarSheet`, the word page, the breakdown and the pattern page's Previous / Next. Kanji opened from a
lesson go to `/kanji/[literal]` with `withAnchor: true`. Tapping the Lessons tab while on it pops to the hub.

### 3.2 Today (`app/(tabs)/index.tsx`, `components/today/`)

Still "what do I do now?", still one filled primary (Study). Top to bottom:
1. Greeting, streak, souvenirs; the gear (`accessibilityLabel="Settings"`) in the header.
2. **The plan** (`TodayCard`, Tama's row).
3. **Kanji of the day**.
4. **Quiet rows** (`QuietRows`), each only when it has something: Tricky kanji · N (amber target, `/kanji/trouble`),
   Back up. Since 2.17.0 Today has no lesson block, grammar reminder, saved-lines row or breakdown row: lessons and
   grammar are the Lessons tab, saved lines and the breakdown the Words tab. The plan says "· N practised" after a
   practice session.

`getLessonSummary` (`services/db/lesson.ts`) now serves the Lessons hub; the page and the summary share `lessonEntries` /
`loadLessonContent`.

### 3.3 Words, Kanji, Review

- **Words** root, when not searching (2.17.0): the search field and breakdown button, then **Yours** (My words, Lists, Saved lines
  when any); no browse list and no chips. No Grammar row. Search has Kind (Any, Verbs, Adjectives, Nouns, Adverbs) and Word level.
- **Lists** are `app/(tabs)/words/lists/` (`index`, `[id]`, `paste`, `import`, `photo-words`; stack entries in the Words
  layout; `words/import.tsx`, `words/photo-words.tsx` and `lessons/photo-words.tsx` re-export them). Words open
  `/words/[id]`, kanji `/words/kanji/[literal]` (a re-export in the Words stack, with its compare, sentence and add-to-list
  sheets; `useStackRoutes().kanji`, so Back returns to the list), the lesson row `/lessons/N`. The Lists page is
  reached from Words → Yours. The Kanji tab keeps its list filter and Select → Add to list.
- **Kanji**: no Lists button; `KanjiProgress` takes `troubleCount` / `onPressTrouble` for the quiet amber Tricky kanji row
  under the box ladder (`countTroubleKanji`, loaded on focus). Tricky kanji stays at `/kanji/trouble`.
- **Review** (2.17.0): queues, one Practice row, quiet rows; `/drills/{reading,listening,cloze,compounds}` redirect to `/practice-session?formats=…`.

## 4. Not chosen: one dictionary and a Library tab

`Today · Lessons · Dictionary (kanji and words, one search) · Library (My words, Lists, Saved lines) · Review`. Cleaner
names, but the Kanji tab is also the writing progress page (rings, ladder, grid by box), which would become a segment of a
search screen; the two browsers (about 650 and 600 lines, different filters) would merge; the breakdown has no obvious
home; about twice the work for one cleaner label. Worth revisiting only if saved lines still feel out of place under Words.

## 5. The drawer and the sidebar

The learner uses KanjiApp on an iPhone and an iPad (`docs/ios-sideload.md`; `supportsTablet: true`, portrait only),
writing with the Apple Pencil on the iPad.

**iPhone: no drawer.**
- A hidden menu is the problem the learner had: things you can't see are things you don't find. The HIG recommends a tab
  bar for top-level sections on iPhone.
- A drawer's button is top left, the hardest place to reach one-handed; the tab bar is under the thumb (the learner chose
  controls "where the thumb is" for the canvas).
- Its left-edge swipe competes with iOS swipe-back in every stack, and would take strokes near the left edge on the
  practice sheet.
- It needs `react-native-drawer-layout`, `react-native-gesture-handler` and `react-native-reanimated` as direct
  dependencies, a `GestureHandlerRootView` and a new IPA: native weight for a pattern that is worse on this device.
- Five well-chosen tabs need no more room.

**iPad: the same five sections as a left column**, built in `app/(tabs)/_layout.tsx`:
`tabBarPosition: Platform.isPad ? 'left' : 'bottom'` with `tabBarVariant: 'uikit'` (`expo-router/js-tabs`): a permanent
column with labels, no gesture, no new dependency, never beside a canvas (writing surfaces are full-screen pages outside
the tabs). Not chosen: `expo-router/unstable-native-tabs` with `sidebarAdaptable` (iPadOS 18+): the API is marked
unstable, it floats a bar at the top on iPad, loses the bar's fonts and active-icon stroke, and in a portrait-only app its
sidebar overlays the page. Revisit if the app ever allows landscape on iPad. The learner judges the column on the IPA and
keeps it or not.

**Revised 20 November 2026 (the learner's feedback on the IPA).** The tabs' `tabBar` is now our own
(`components/navigation/`), the same panel on both devices: rounded groups of rows (Study: the five tabs, with Lists after
Words and Speak after Review, two pages opened by an `href`; More: Tama's journey, Settings), an outline icon and a label, thin separators, the row showing now tinted `indigoSoft` with its icon
and label in `indigoText` (the uikit column filled the whole row solid indigo, too heavy).
- A round menu button (`MenuButton`, `headerLeft` on each tab's first page; pages further in keep their back button)
  toggles it. "Show menu" / "Hide menu", `accessibilityState.expanded`.
- iPad (`SideBar`): the column slides shut (width animated, instant with Reduce Motion) and the page takes the full
  width. Open or closed is kept per device in user.db `device_state` (`services/db/deviceState.ts`; not synced or backed
  up, no migration).
- iPhone (`NavDrawer`): the bottom bar stays; the button also opens the panel as a drawer over the page (a `Modal`, no
  new dependency). It closes on a choice, on the dimmed page and on a swipe left on the drawer itself, never from the
  screen edge (swipe-back keeps it). A tab opens at once; a page opens once the drawer has gone. The case against a
  drawer above still holds; this one only adds a second way in, and the learner judges it on the IPA.

**Stats (2.25.0).** The panel's Study group has a sixth row, Stats (`app/(tabs)/stats.tsx`, after Review; since 21 Dec 2026 a Songs tab sits between Words and Review, docs/songs.md 15), in the iPad column and the iPhone drawer only: the iPhone's bottom bar keeps its five tabs (the Stats item is collapsed with `tabBarItemStyle: { display: 'none' }`; `href: null` would also drop the route from the state the panel navigates by). See `stats.md`.

## 6. What did not change

Review, the sessions, drills, writing surfaces and the journey; Onigi Reader (it talks to the phone over the link
protocol and never opens phone routes); settings, user.db, backups and sync (no new stored value: the lesson is the
existing `grammar` setting `lesson`).

## 7. Routes, redirects and links

| Old | New | Why the old one is kept |
|---|---|---|
| `/` | `/` | Today widget |
| `/review` | `/review` | Today widget (`KanjiWidgets.swift`) |
| `/kanji/<literal>` | `/kanji/<literal>` | Kanji-of-the-day widget |
| `/journey`, `/journey/postcard/N?road=…&from=today` | same | Tama widget (`utils/widgetSnapshot.ts`) |
| `/settings` | `/settings` (`app/settings.tsx`) | same URL |
| `/words/grammar` | `/lessons` | redirect |
| `/words/lesson/[n]` | `/lessons/[n]` | redirect |
| `/words/grammar/level/[level]` | `/lessons/grammar/level/[level]` | redirect |
| `/words/questions`, `connectors`, `kosoado`, `numbers` | `/lessons/…` | redirects |
| `/words/grammar/[id]` | `/lessons/grammar/[id]` | a Words-stack re-export (3.1), not a redirect |
| `/kanji/lists`, `/kanji/lists/[id]`, `paste`, `import`, `photo-words` | `/words/lists/…` | redirects in the Kanji stack (`app/(tabs)/kanji/lists/`, params forwarded) |

Nothing outside the app links to the moved routes (the widgets use only the first rows; Onigi Reader has no links into the
phone); the redirects are insurance, one `Redirect` each. `typedRoutes` (`app.json` experiments) makes
`npm run typecheck` fail on any stale href only while the old files are gone, which is why callers were moved first.
`utils/__tests__/routes.test.ts` pins it: every widget link (the URLs in `targets/widget/KanjiWidgets.swift` and the
`link` templates of `utils/widgetSnapshot.ts`) resolves to a route file under `app/`, and no file in `app/`,
`components/`, `utils/`, `hooks/` names an old route (`OLD_ROUTES`) except the redirect files; every `href` of the
navigation panel (Lists, the journey, Settings) resolves to a route file. (The Speak row and its routes were removed in
2.19.0, 30 November 2026.) Typed-routes declarations
(`.expo/types/router.d.ts`) are made by `expo start`; regenerate them without a server with `regenerateDeclarations` of
`@expo/router-server/build/typed-routes`.

## 8. Checks

`npm test`, `npm run typecheck`, `npx expo lint --max-warnings 0`. By hand on the IPA (`testing-checklist.md`): the lesson
in one tap from Today and from the tab bar; the widgets' taps land where they did; a pattern opened from a breakdown comes
back to the breakdown; Kanji → kanji page → swipe-back still works; on the iPad, the column and the Pencil on the
practice sheet.
