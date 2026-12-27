# Practice

The Choose a drill row on the Review tab opens one sheet, which starts one shuffled session. The queues schedule (Writing,
Kanji, My words); Practice is extra and never does a due or new card. The learner's decisions of 22 November 2026; design
S8a, build S8b (6).

## 1. The Review tab

```
32 to review
About 14 minutes

Study queues                              (?)
 Writing                                  12
   12 due · 0 new
   [ All kanji ▾ ]
 Kanji                                     8
 My words                                 12

Extra practice
 Choose a drill          Started kanji · 20 ›
 Tricky kanji  語 読 書      3 to revisit   ›   (only when any)
 2 cards keep slipping      A note may help ›   (only when any)
 Study history                              ›
```

- The drill row's detail = the remembered source and count ("Started kanji · 20", "2 lists · 10").
- The rows are `ListRow` / `QueueRow`. A queue with nothing left says Done and "Practise more".

| Now | After |
|---|---|
| Queue rows, practice on a finished queue (writing practice, a deck's flashcard practice) | Unchanged |
| Mixed review (`MixSheet`) | Gone from the phone: `components/review/MixSheet.tsx` deleted, the `mix=1` branch of `app/flashcards.tsx` removed. `getMixedFlashcards`, `utils/mixedReview.ts` and the `mix` setting stay for Onigi Reader (`reader/src/study/review/`) |
| English → Japanese, Compounds, Fill the gap, Readings, Listening rows, "More practice" | Formats in the sheet (2) |
| Lists row | Gone (side panel; Words → Library) |
| "Drills · Easy" pill, `DIFFICULTY_OPTIONS`, the "Drills need kanji…" note | Gone (no difficulty; empty states live in the sheet) |
| Tricky kanji, keeps slipping | Unchanged, under the drill row |
| `/drills/reading`, `/drills/listening`, `/drills/cloze`, `/drills/compounds` | Redirects to `/practice-session?formats=<one>` (pinned in `utils/__tests__/routes.test.ts`) |
| `/drills/words` (list word review) | Unchanged: lists, lesson pages and Today open it |

## 2. The Practice sheet

`components/review/PracticeSheet.tsx`, on `BottomSheet` with `SheetTitle`. Chips are FilterSheet's chip (exported
from `components/FilterSheet.tsx` as `FilterChip`, with a `multi` mode), so no new control. Count chips are
`PracticeCountSheet`'s quick counts.

```
 Practice                                 (?)

 From
 [ Started kanji ] [ My words ] [ Lists ]
   [✓ MNN 3 · words ] [ Verbs ] [✓ Kitchen ]      ← only while Lists is chosen

 How many
 [ 5 ] [ 10 ] [ 20 ] [ 30 ] [ 50 ]

 Formats
 [✓ Flashcards ] [✓ English → Japanese ] [✓ Readings ]
 [✓ Listening ]  [✓ Fill the gap ]        [  Compounds ]   ← disabled for this source

 [              Start · 20              ]
```

- **From** (single choice): Started kanji, My words, Lists. Lists shows the learner's lists that have words (a second
  chip row, multi-select, at least one). The Lists chip is hidden when there are none. My words with no words: the
  chip stays and the sheet shows the empty line.
- **How many**: 5 / 10 / 20 / 30 / 50, default 20.
- **Formats** (multi-select, all on by default): Flashcards, English → Japanese, Readings, Listening, Fill the gap,
  Compounds. The last chip that is on can't be turned off. A selected chip shows a check as well as its fill (never
  colour alone); `accessibilityState={{ checked }}`. The row wraps; labels never shrink.
- **Unavailable for the source** (`practiceReadyOf` over `getPracticeSessionPools`, 3.3): the chip is disabled (reduced opacity,
  `accessibilityState.disabled`, label "Compounds, none for this source"), keeps its saved on/off, and comes back
  when the source changes. No inline reason. The `?` (`InfoButton`, label "About practice") holds the rules, three lines:
  "Practice never does due or new cards." · "A card counts once a day." · "A missed compound kanji goes back to Starting."
- **Start**: the one filled button, "Start · N", tabular numbers: N is what the session would really hold
  (`practiceSessionSize`: `buildSession` over the pools' subjects, a subject at most twice); plain "Start" when that
  is not certain (a small pool: it can depend on the order drawn).
  Nothing ready: disabled, with one line above it: "Nothing to practise here yet." It saves the choices, closes the
  sheet and navigates from `onDismiss` (section 8 of the UI standard). Haptics: `selectionAsync` on each chip.
- **Remembered** in the `drills` setting (travels in backups and sync):

```ts
type PracticeFormat = 'flashcards' | 'produce' | 'reading' | 'listening' | 'cloze' | 'compounds';
type PracticeSource = { kind: 'started' } | { kind: 'mine' } | { kind: 'lists'; listIds: number[] };
interface DrillSettings { source: PracticeSource; formats: PracticeFormat[]; count: number }
// defaults: { source: { kind: 'started' }, formats: all six, count: 20 }; an old { difficulty } object reads as defaults.
// Stored with the lists by name ({ kind: 'lists', lists: string[] }; an older listIds still reads), read back as
// this device's ids. A deleted (or emptied) list is dropped on read; no list left → My words.
```

What each format draws from, per source (words always need a kanji; Readings and Listening keep `usableInKanaDrill`):

| Format | Started kanji | My words | Lists |
|---|---|---|---|
| Flashcards | kanji cards | My words' word cards | the lists' word cards, and kanji cards of the lists' kanji |
| English → Japanese | none | existing production cards | the lists' words' production cards |
| Readings, Listening (Listening needs 4) | the started-word pool | My words | the lists' words |
| Fill the gap | the pool's word + started kanji pairs | My words' words with a started kanji | the same, the lists' words |
| Compounds | words of 2+ kanji, all started | the same, among My words | the same, among the lists' words |

## 3. Choosing the items

### 3.1 Sources and the data functions

- New `services/db/practiceSource.ts`: `sourceWordsSql(source)` / `sourceKanjiSql(source)`, the SQL scope each data
  function adds. `started` is today's pool (`getStartedWordPool`: started kanji only, `POOL_STEPS`' usage rules, no
  obsolete senses). `mine` is `my_words`; `lists` is `word_list_items` (plus `kanji_list_items` for kanji cards) of
  the chosen lists. Every list word is in My words, so a list's cards are always scheduled cards.
- One request shape replaces `(count, difficulty)`:
  `{ count, source, prefer?: number[] /* word ids missed, first */, exclude?: number[] /* word ids taken */ }`.
  - `getReadingDrill`, `getListeningDrill`, `getClozeDrill`, `getCompoundDrill` (`services/db/drills.ts`) take it.
    They return the pool in its order (misses, then `poolOrderSql`: Tricky kanji, lowest box, lowest stability, random
    within a band) and stop shuffling the pool before slicing. For My words and lists the order is misses, then the
    word card's stability (none = 0), then the weakest kanji.
  - `getFlashcardPracticeQueue` and `getProductionPracticeQueue` (`services/db/flashcards.ts`) gain an optional
    `scope` (the source) and order by `COALESCE(c.stability, 0)` when asked (`weakest: true`). Their rules stay: not
    due (`due_date > today`), not rated today (`notReviewedToday`, so `holdSameDay` holds), existing cards only; E→J
    leaves out today's `productionPlan` and words whose reading card was reviewed or is due today.
- **Difficulty goes.** `WORD_POOL` becomes one pool (200 words, up to 6 characters); `POOL_STEPS` loses its `level`
  step. `SENTENCES` and the distractor rules stay, chosen **per item** from the item's weakest kanji box
  (`levelForBox`: New / Starting / Familiar → easy, Confident → normal, Strong / Mastered → hard). The item carries
  it (`level`), so the clue, the Hint button and the lookalike choices follow the learner's own strength. The
  `DrillDifficulty` type stays internal; `DRILL_DIFFICULTIES` and the setting go.
- Onigi Reader's drills (`reader/src/study/drills/Drills.tsx`, `CompoundDrill.tsx`) move to the new request with
  `source: started` and read `item.level` instead of the setting, in the same step (B1).

### 3.2 The session builder

`utils/practiceSession.ts`, pure, seeded random (tests pass a seed). `services/db/practice.ts`
`getPracticeSession(settings, now)` reads the misses, asks each format for its quota + 4 spare, and calls it.

1. **Formats**: the chosen ones with anything ready. **Quotas**: `count` split evenly, the remainder in the order
   Flashcards, E→J, Readings, Listening, Fill the gap, Compounds. A format short of its quota passes the rest on.
2. **Picks** per format from the head of its list (misses first, then weakest). Each item has subjects: `w:<id>` for a
   word, `k:<id>` for a kanji card, both for Fill the gap. First pass: a subject once per session. Only if the session
   is still short, a second pass may take a subject again in another format (at most twice). A word's reading card and
   its E→J card are never both taken (the two directions never meet on one day).
3. **Order** by rounds: each round takes the next item of every format still holding some, in a freshly shuffled
   format order. The weakest of every format come first and the formats mix.
4. **No repeat in a row**: an item sharing a subject with the one before swaps with the nearest later item that
   doesn't; a twice-taken subject is at least 3 items from its first.
5. A short pool makes a short session; never padding.

### 3.3 Ready counts

`practiceReadyOf(getPracticeSessionPools(source))` → a count per format (capped at 50), from the pools alone, with
no sentence lookups. The sheet reads the pools on open and on each source change. Fill the gap may lack a sentence and is still an item (the word with
its kanji hidden), so the count never over-promises.

### 3.4 Misses first

`getPracticeMisses(since: 30 days)` (`services/db/practiceLog.ts`): per format, the subjects whose **latest**
`practice_log` row in that format is a miss, newest first; a right answer later drops it. Passed as `prefer`.
Flashcards need none: a practice Forgot is a real lapse, so the card is due again and belongs to its queue.

Grammar answers (format `grammar`, the lesson grammar drill, grammar-drill.md) are left out: `getPracticeMisses` never
returns them, and `getGrammarMisses` / `getGrammarLastPractised` give the drill its missed (no 30-day limit) and longest-ago patterns.

## 4. The session

Route `app/practice-session.tsx` (`/practice-session`, `fullScreenModal`, `gestureEnabled: false`, in
`app/_layout.tsx`). It reads the `drills` setting; an optional `formats` param (comma list) overrides it for that run
only (the old `/drills/*` redirects). `useEffect(() => holdSync(), [])` as the other sessions. Safe areas by
`useSafeAreaInsets`.

```
 ✕                    ━━━━━━━━━━━━━──────   7 / 20
 Readings
                        学生
           [ がくせい ]      [ がくしょう ]
           [ まなせい ]      [ がっせい ]
                student · ▶                   ← after answering
                    [ Next ]
```

- **Header** (`PracticeHeader`): ✕ (44 target, label "Close"), a hairline bar grown by `scaleX` (Motion rules), the
  count in tabular numbers. Under it the format's name in secondary text (Readings, Listening, Fill the gap,
  Compounds, Flashcards, English → Japanese), since the next item may be another kind. No other instructions.
- **Feedback** as today: `FeedbackBurst` with words, `notificationAsync` Success / Warning; the next item appears at
  once (no entrance per item: a frequent action). Under Reduce Motion the bar jumps.
- **Components** in `components/drills/`, moved out of the drill screens; UI only, each reports
  `onAnswer({ correct, kanjiId? })` and `onNext()`:
  - `CardQuestion.tsx`: Flashcards and E→J. `FlashcardFront` / `FlashcardBack` (`components/FlashcardContent.tsx`)
    unforked, Show, then Forgot / Fine, the style by `cardStyle` as in `app/flashcards.tsx`.
  - `ReadingQuestion.tsx`, `ListeningQuestion.tsx` (on `QuizChoices`), from `app/drills/reading.tsx` / `listening.tsx`.
  - `ClozeQuestion.tsx` (choose or write, `WritingBoard` + `useCanvasFit`), from `app/drills/cloze.tsx`.
  - `CompoundQuestion.tsx` (kanji by kanji on `WritingBoard`, `onAnswer` per kanji), from `app/drills/compounds.tsx`.
  - `PracticeHeader.tsx`; the summary is `components/DrillSummary.tsx` with an Again action.
- **Writes**, all in the screen as each answer comes (`usePracticeAnswers`): Flashcards / E→J
  `recordFlashcardReview(kind, refId, good|again, { practice: true, produce, style, durationMs })`; Readings,
  Listening, Fill the gap, Compounds a `practice_log` row (5); a Compounds miss also `setLeitnerStatus(kanji, 1)` and
  `notifyProgressChanged()` (unchanged rule).
- **Summary**: `Stamp` (`sessionStamp`), "16 of 20", the missed kanji and words (tappable to their pages), Again
  (outline: a new session, same settings, leaving out this one's subjects) and Done (filled).
- **Quitting midway**: ✕ closes at once, no alert. Every answer was saved when given; the unanswered items are simply
  not asked, and the summary is skipped. The next session starts with the misses.
- **Loading**: a quiet `ActivityIndicator` while the session builds; on error, one sentence and Close.

**Cards answered aloud** (docs/speaking.md, in `app/flashcards.tsx`): `CardQuestion` must use
the same front / back components and flip through one `show()` callback. V3 then adds the mic under the question and
the "Heard: …" line on the back once, in `FlashcardContent.tsx` (or a shared wrapper both screens use), and Practice's
E→J items get it free. Grading stays Forgot / Fine; a mismatch is never a miss.

## 5. `practice_log`

Migration 21 → 22 (`USER_MIGRATIONS[21]`, `USER_SCHEMA_VERSION` 22), append-only:

```sql
CREATE TABLE practice_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  format      TEXT    NOT NULL CHECK (format IN ('reading', 'listening', 'cloze', 'compounds')),
  word_id     INTEGER,                  -- the word asked
  kanji_id    INTEGER,                  -- cloze: the hidden kanji; compounds: the kanji written
  correct     INTEGER NOT NULL CHECK (correct IN (0, 1)),
  answered_at TEXT    NOT NULL,         -- ISO 8601 UTC; the day is date(answered_at, 'localtime'), as review_log
  CHECK (word_id IS NOT NULL OR kanji_id IS NOT NULL)
);
CREATE INDEX idx_practice_log_time ON practice_log (answered_at);
CREATE INDEX idx_practice_log_word ON practice_log (word_id, answered_at);
```

Migration 23 → 24 (`USER_SCHEMA_VERSION` 24) rebuilds the table, ids and rows kept, for the lesson grammar drill: the
format also allows `'grammar'`, a nullable `pattern_id TEXT` names the pattern drilled, a row needs a word, kanji or
pattern, and `(format = 'grammar') = (pattern_id IS NOT NULL)`. A new index `(pattern_id, answered_at)`. Grammar rows
count for the streak, the journey and Today's "practised" line like the others. Backup v17 adds an optional `patternId`
(required on grammar rows, left out of every other entry, so their JSON is unchanged); the sync key appends it only when
set, so existing keys are unchanged.

Migration 24 → 25 and backup v18 add format `'song'`: words answered in Reels and the gap game (docs/songs.md 13.7). They count for
the streak, the journey and "practised"; `getPracticeMisses` leaves them out.

- **Never moves FSRS**, boxes or Tricky kanji (those read `review_log` only). Stats and the optimizer ignore it.
  Flashcard and E→J answers stay in `review_log` (`practice = 1`), never here, so nothing counts twice.
- **Backup v16** (`backupFormat.ts`, `backup.ts`): `practiceLog: { format, literal: string | null, wordId: number |
  null, correct: boolean, answeredAt: string }[]`, kanji by literal like `reviewLog`, ordered by `answeredAt`.
  Optional when parsing (`requireArray(root, 'practiceLog', true)`), so v1–v15 import with `[]`. The version note
  says why: an older app would drop the rows, so it can't read v16. `snapshotHasLearnerData` counts it;
  `RestoreResult.practiceLog` too.
- **Restore** replaces: `DELETE FROM practice_log` and a bulk insert in the restore's transaction.
- **Sync merge** (`syncMerge.ts`): the union by `[format, literal ?? '', wordId ?? '', answeredAt].join('|')` through
  `mergeBy` (equal keys collapse; a tie compares content), sorted by `answeredAt` then key: pure, commutative,
  idempotent. No tombstones and no `recordDeletion`: rows are never deleted except by a restore, as `review_log`.
- **Streak and journey**: `getStudyDays` (`services/db/today.ts`, the one scan both use) becomes
  `SELECT day FROM (SELECT date(reviewed_at, 'localtime') AS day FROM review_log UNION SELECT date(answered_at,
  'localtime') FROM practice_log) ORDER BY day DESC`. `getJourneyFacts` (`services/db/journey.ts`) and
  `computeStreak` take it unchanged. A study day becomes "a local day with a review or a practice answer"
  (docs/journey.md, docs/rules.md 17). Onigi Reader's `loadJourney` (`reader/src/study/journey/JourneyHome.tsx`) runs its
  own `review_log` query: it switches to `getStudyDays()` reversed.
- **Today**: `TodayPlan.done.practice` = today's `review_log` rows with `practice = 1` + today's `practice_log` rows.
  `components/TodayCard.tsx` says "14 practised" in the line under Start studying; it is not in the day's bar.
- **Onigi Reader**: it shares `services/db`, so a reader built after S8b migrates its OPFS user.db to 22, reads and
  writes v16, merges the rows and counts them for its streak and journey (it has no practice screens of its own). A
  reader built before meets a v16 phone over the link and `checkCompat` refuses both ways (backup 15 ≠ 16, schema 21
  ≠ 22): "Update Onigi Reader…", nothing merged, nothing lost. Rebuilding it is the fix. An older KanjiApp refuses a
  v16 file ("Unsupported backup version 16"); iPhone ↔ iPad keep the same-version rule.

## 6. Build split (S8b)

Run them in order. Each ends with `npm test`, `npm run typecheck`, `npx expo lint --max-warnings 0`. B1, B2 and B5
also run the reader checks from PowerShell.

| Step | Model · effort | What and where | Tests |
|---|---|---|---|
| B1 Data | Opus · high | `drills` setting reshape, `practiceSource.ts`, the request shape and per-item `level` in `drills.ts`, `scope` / `weakest` in `flashcards.ts`, `getPracticeReady`, `types/review.ts`; the reader's `Drills.tsx` / `CompoundDrill.tsx` call sites | `drillPool.integration.test.js` (each source; no rare readings; weakest first; misses first; `level` from the box), `drills.test.ts` |
| B2 practice_log | Opus · high | Migration 22, `practiceLog.ts` (record, misses, today's count), v16 in `backupFormat.ts` / `backup.ts`, `syncMerge.ts`, `getStudyDays`, `TodayPlan.done.practice`, the reader's `JourneyHome.tsx` | `backupFormat.test.ts` (v15 → `[]`, v16), `backupRoundTrip.integration.test.js`, `syncMerge.test.ts` (practice-log merge: commutative, idempotent, duplicates collapse), `sync.integration.test.js` (two devices), `journey.integration.test.js` (a practice-only day counts), `syncCompat.test.ts` |
| B3 Builder | Sonnet · high | `utils/practiceSession.ts`, `services/db/practice.ts` | `utils/__tests__/practiceSession.test.ts`: quotas and passing on, formats mixed (seeded), never the same subject in a row, at most twice and 3 apart, never a word's card and its E→J card, misses then weakest within a format, a short pool gives a short session |
| B4 Session | Opus · high | `components/drills/*`, `app/practice-session.tsx`, `usePracticeAnswers`, the summary, `_layout.tsx` | Type and colour guards; UI standard checklist (largest text with the canvas items, Reduce Motion, VoiceOver order) |
| B5 Tab and sheet | Sonnet · high | `PracticeSheet.tsx`, `FilterChip` export, the Review tab rows, `MixSheet.tsx` and the `mix` branch of `app/flashcards.tsx` removed, `/drills/{reading,listening,cloze,compounds}` redirects, `TodayCard.tsx`. Leaves `ReviewSettingsSheet.tsx` to S5b | `routes.test.ts`; checklist |
| B6 Docs and release | Sonnet · medium | docs/rules.md 6, 7 (mixed review is the reader's), 8, 14 (v16), 17; docs/journey.md (study day); docs/README.md; docs/work-plan.md; version bump | — |

## 7. Risks and open questions

Risks: building the session does a sentence lookup per Fill the gap item (keep the spare at 4). The phone writes the
`drills` setting without `difficulty`, and it syncs; an old reader just falls back to its default, and B1 updates the
reader.

Decided by the learner (23 November 2026):
1. **Your own words in the word formats:** yes. With My words or a list as the source, less common words come in too
   (docs/rules.md 6 changes in B6).
2. **Challenge per item from the kanji's box** (Starting / Familiar: a clue and different-looking choices; Strong /
   Mastered: no clue, lookalikes).
3. **Compounds in `practice_log`** too: a Compounds-only session counts for the streak and its misses come first.
4. **"Practise more" on the Kanji and Words queues** stays (one tap, that queue's cards). Since 23 November 2026 it takes the `priorityLists` lists' cards first, then the weakest (the shared queue's default for a deck, on the phone and in Onigi Reader); the queues' due and new cards lead with those lists too (Review settings → Lists first), and under a daily review limit the limit picks the weakest before the lists lead among them. Neither takes a card its sibling has just answered (a kanji written today, a word asked English → Japanese today).
