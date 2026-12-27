# Navigation (KanjiApp 2.15.0, built)

Built on 19 November 2026 (steps M1–M7) from the learner's words: "a bit of redesign in the menus is needed in general
because it's dumb to have a menu called Words and then I have grammar in it, saved lines and now lessons; it's not well
structured right now, and the Today menu is half empty now." They also asked whether a drawer or sidebar would be better
(section 5).

The learner attends lessons that follow Minna no Nihongo I, and that is the centre of their study. The lesson page
(`docs/lesson-and-speaking.md` 2) answers "what is in this week's lesson, and how ready am I?", so the course got a tab
and Today leads with the learner's lesson.

## 1. The map

Six tabs (`app/(tabs)/_layout.tsx`, `expo-router/js-tabs`, Lucide icons): **Today · Lessons · Kanji · Words · Songs ·
Review** (Songs: docs/songs.md 15). Settings is a page in the root stack (`app/settings.tsx`), opened from the side panel.
Sessions, drills, writing and the journey are full-screen pages in the root stack (`app/_layout.tsx`), so the tab bar is
never beside the writing canvas. A tab's first page has `RootHeader`; deeper pages keep the native header.

| Tab (icon) | Question | Holds |
|---|---|---|
| Today (`Sun`) | What do I do now? | the print of Tama's station, the plan (`TodayCard`), your lesson, the kanji, sentence and lyric of the day, Tricky kanji, Back up |
| Lessons (`BookOpen`) | Where am I in the course, and what is in it? | your lesson (`/lessons`), other lessons, `/lessons/[n]`, Reference, grammar by level and pattern pages |
| Kanji (`Notebook`) | Where am I with the kanji? | search, filter, Select; Progress (rings, box ladder) and **Tricky kanji** rows; the grid; kanji pages, `/kanji/trouble` |
| Words (`Search`) | What does this word mean, and which words are mine? | search and Breakdown; **Library**: My words, Lists (`/words/lists/…`), Saved lines (when any); words from your lesson; word pages; `/words/breakdown` |
| Songs (`Music`) | Which song do I play? | Reels, Gap game, Library (docs/songs.md) |
| Review (`RotateCcw`) | What can I practise? | the queues (Writing, Kanji, My words), Choose a drill (`PracticeSheet` → `/practice-session`, `docs/practice.md`), Tricky kanji, keeps slipping, Study history, Review settings |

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
tool). Settings is in the side panel, under More.

### 3.1 Lessons tab (`app/(tabs)/lessons/`)

The tab opens straight on the learner's lesson (`index.tsx`; the `grammar` setting `lesson`, lesson 1 with "Set as my
lesson" when none is chosen), with **Reference** in the header. It draws the same `components/lesson/LessonBody.tsx` as
`/lessons/[n]`.
1. **The head** (`LessonHead`): "Lesson N ⌄", the lesson's heading and its drawing, and "Set as my lesson" while this
   isn't the learner's. "Lesson N ⌄" opens `LessonChooser`: ‹ › (`StepButton`) and every lesson by book. Choosing only
   shows a lesson; "Set as my lesson" is the only way to change yours.
2. **Four parts** under a `SegmentedControl` that sticks to the top (the route's `?part=`): **Grammar** (the patterns,
   numbered, a tap opens `GrammarSheet`, then the practice button), **Words** (Review words, the words by kind, Add words
   from a photo), **Kanji** (Practise writing, the started kanji) and **Lines** (your notes, your songs, then per pattern).
   Detail: docs/lesson-and-speaking.md 2.2.

**Reference** (`reference.tsx`): a search over every pattern; while it is empty, your lesson's patterns, **Topics** (the
pages of `utils/referencePages.ts`) and **By level** (N5 / N4 / N3 and "Not in the book", each with its count).

**Back returns to the page a page was opened from.** Every link to a shared page (kanji, word, pattern, reference page,
list, lesson, My words, Tricky kanji, Stats…) takes its route from `hooks/useStackRoutes.ts` (the table is
`hooks/stackRoutes.ts`): a tab's stack that holds the page keeps it (the Lessons stack re-exports the kanji, word and
breakdown pages, the Words stack the kanji and pattern pages); from anywhere else (Today, Review, Settings, a postcard,
the reels, a session's results) or where the stack doesn't hold it, the page opens from `app/over/`, re-exports in the
root stack, on top of what is showing and without the tab bar. A session's results give their place to the page they
open. Only the side panel and the old links push into another tab (`withAnchor`). Pinned: `backNavigation.test.ts`.
Tapping the Lessons tab while on it pops to its first page.

### 3.2 Today (`app/(tabs)/index.tsx`, `components/today/`)

Still "what do I do now?", still one filled primary (**Start**; docs/guided-session.md). Top to bottom:
1. The print of the station Tama last reached (`PrintBand`); a tap opens its postcard.
2. The greeting with Tama (`GreetingRow`), then **one card** (`TodayCard`: the lesson's heading and known words, opening
   the Lessons tab; today's pattern, the length and Start; "Study all · N"; the day's bar once the session is done).
3. **Kanji of the day** (its source chosen at the title's end), then **Sentence** and **Lyric of the day** (`OfTheDay`).
4. **Tricky kanji** and **Backup**, each only when there is something.

The streak is the header's action and opens Tama's journey. `getLessonSummary` (`services/db/lesson.ts`) serves the lesson
row; the page and the summary share `lessonEntries` / `loadLessonContent`.

### 3.3 Words, Kanji, Review

- **Words** root, when not searching: the search field, **Library** (My words, Lists, Saved lines when any) and up to
  four words of your lesson you don't know yet; Breakdown is in the header. No browse list and no chips. No Grammar row.
  Searching shows **Results** with Filter (Kind, Word level, Kanji, Known words, List) and Select.
- **Lists** are `app/(tabs)/words/lists/` (`index`, `[id]`, `paste`, `import`, `photo-words`; stack entries in the Words
  layout; `words/import.tsx`, `words/photo-words.tsx` and `lessons/photo-words.tsx` re-export them). Words open
  `/words/[id]`, kanji `/words/kanji/[literal]` (a re-export in the Words stack, with its compare, sentence and add-to-list
  sheets; `useStackRoutes().kanji`, so Back returns to the list), the lesson row `/over/lesson/N` (3.1). The Lists page is
  reached from Words → Library and from the side panel. The Kanji tab keeps its list filter and Select → Add to list.
- **Kanji**: no Lists button; above the grid, **Your kanji** has a **Progress** row (`KanjiProgress` in a sheet) and, when
  there are any, a **Tricky kanji** row (`countTroubleKanji`, loaded on focus). Tricky kanji stays at `/kanji/trouble`.
- **Review**: the queues, then Extra practice; `/drills/{reading,listening,cloze,compounds}` redirect to
  `/practice-session?formats=…`.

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
- A menu button (`MenuButton`, on each tab's first page; on iPad beside the back button of deeper pages too)
  toggles it. "Show menu" / "Hide menu", `accessibilityState.expanded`.
- iPad (`SideBar`): the column slides shut (width animated, instant with Reduce Motion) and the page takes the full
  width. Open or closed is kept per device in user.db `device_state` (`services/db/deviceState.ts`; not synced or backed
  up, no migration).
- iPhone (`NavDrawer`): the bottom bar stays; the button also opens the panel as a drawer over the page (a `Modal`, no
  new dependency). It closes on a choice, on the dimmed page and on a swipe left on the drawer itself, never from the
  screen edge (swipe-back keeps it). A tab opens at once; a page opens once the drawer has gone. The case against a
  drawer above still holds; this one only adds a second way in, and the learner judges it on the IPA.

**Stats (2.25.0).** The panel's Study group has a sixth row, Stats (`app/(tabs)/stats.tsx`, after Review; since 21 Dec 2026 a Songs tab sits between Words and Review, docs/songs.md 15), in the iPad column and the iPhone drawer only: the iPhone's bottom bar keeps its six tabs (the Stats item is collapsed with `tabBarItemStyle: { display: 'none' }`; `href: null` would also drop the route from the state the panel navigates by). See `stats.md`.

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
