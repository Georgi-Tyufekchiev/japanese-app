# Track T: the learner's TODO of 7 November 2026

Entry: docs/work-plan.md §1 T. Design below; T1 is built, T2 and T3 are next (keys `t2`, `t3` in scripts\sessions.psd1).

## Handoff (8 November 2026)

**T1 done**, one change from the design: the Practice grid's "English → Japanese" tile covers both decks (the query
takes `'all'`), instead of one tile per deck.

- `getProductionPracticeQueue(exclude, limit, now, deck = 'all')` in `services/db/flashcards.ts`; `recordFlashcardPractice`
  takes `produce`. Phone: `app/(tabs)/review/index.tsx` (tile + `PracticeCountSheet`), `app/flashcards.tsx` (`produce=1`
  with `mode=practice`; `practiceQueue` serves the first round, the summary check and "Practice more").
  Reader: `FlashcardSession.tsx` (`produce` on the practice start), `ReviewView.tsx` (tile, key E), e2e check.
- Tests: six in `queries.integration.test.js` ("English -> Japanese practice"). All suites, typecheck, lint, Reader
  checks and e2e passed.
- Committed on `main` (235d897) and merged into `reader`. Version bump waits for T2 and T3 (KanjiApp 2.13.0).

**Gotchas**
- Run Node scripts with Windows-resolvable paths (Git Bash `/tmp` is not `C:\tmp` for node itself).
- `scripts/sessions.psd1`, `docs/roadmap.md` and `docs/work-plan.md` exist only on `reader`; docs for T2/T3 are edited
  there after the merge. `CLAUDE.md` item 7 is already updated.
- Other sessions work in `C:\japanese-app`: stage only your own files.

**T2 done** (9 November 2026, `main` 97fe6fc, merged with the Reader tab):

- Patterns `qword-ka`, `qword-mo`, `no-question` (new detection `detect.endQuestion`); `deshou` also detects
  `でしょうか` (the breakdown makes it one word). Lessons proposed: 13, 6, 20; **the learner checks them**.
- `utils/referenceProbe.ts` (`TextProbe`, `findProbe`), `getProbeExamples` / `getProbeInSavedLines` in
  `services/db/grammar.ts` (the three pattern finders share `corpusExamples` / `savedLineExamples`).
- `utils/questions.ts`, `utils/referencePages.ts` (T3 adds its page to `REFERENCE_PAGES`, widens `ReferencePage['key' | 'route']`),
  `app/(tabs)/words/questions.tsx`, `components/ReferenceItem.tsx` (reuse it for Connectors), `components/ExampleBlock.tsx`;
  entry rows at the head of Words → Grammar and "Also in Making questions" in a pattern's sheet.
- Reader: `reader/src/study/grammar/Questions.tsx`, `ExampleList.tsx` (moved out of `GrammarView.tsx`), a tab, an e2e check.
- Tests: grammarPatterns (endQuestion, question words), `questions.test.ts`, grammar.integration ("Making questions").
- **Known red on `main`, not from T2:** three `sentenceCard.integration` tests (`explains spoken forms`, two `points:` cases)
  fail on HEAD since 5dfb2d2 added `noun-modification` (it now shows in card points). That commit's session should
  either expect it or add the pattern to `BASIC_PATTERNS`.
- T3 notes: ところで and つまり only go into `utils/grammar.ts`; the other starters stay page-only (a `GRAMMAR` entry beats the
  dictionary word everywhere, so また / それに / ですから / なのに / けれども would mislabel).

**T3 done** (9 November 2026, `main` 6bde302, merged with the Reader tab):

- `utils/connectors.ts` (14 starters in four groups, 10 clause endings), page `connectors.tsx`, Reader `Connectors.tsx` over a shared
  `ReferencePane.tsx` (Questions uses it too); `components/referenceLoaders.ts` on the phone.
- Starters are found by an anchored `TextProbe` (the corpus search is `LIKE 'それで%'`). No corpus sentence opens with
  なのに (checked in dict.db): its integration test pins that exception.
- `utils/grammar.ts`: ところで and つまり added (breakdown:eval unchanged); the rest stay page-only (the test pins the reasons).
  `kara-node` now also detects から after a clause (it only found ので, so the page showed no から sentences).
- Fixed on the way: `noun-modification` joined `BASIC_PATTERNS` (sentenceCard.ts), which cleared three red tests from 5dfb2d2.
- **Next:** bump `app.json` + `package.json` to 2.13.0, run the IPA workflow, sideload (docs/ios-sideload.md).

**Still to do by hand (the learner):** a production practice round on the phone and in the Reader (the sideload
build needs 2.13.0), then check the lessons proposed for the three new patterns in T2.

---

## Context
On 7 November 2026 the learner listed three TODOs (docs/work-plan.md §1 T). Their English → Japanese (production)
retention is below their reading retention. They want to practise production cards on their own (T1). They also want
two reference pages in Words → Grammar: making questions (T2) and connectors (T3). All three are shared or phone
code, so the work happens on `main` (C:\japanese-app-main) and is then merged into `reader`. They ship as one
KanjiApp release.


---

## T1 — Practise English → Japanese on its own

### What already works (no change)
- `recordFlashcardReview(kind, refId, rating, { practice, produce })` (services/db/flashcards.ts:700-774)
  stores into `wordprod`, logs `mode = 'produce'` and `practice = 1`, and its undo keeps `produce`.
- The share cap (`countProductionReviewedToday`) and the review limit (`countReviewedToday`) both filter
  `practice = 0`, so a practice round uses up neither. Today (`today.ts`) filters `practice = 0` too, and the streak
  counts practice.
- `loggedReviews` replays practice `produce` rows into the `wordprod` memory, the same way reading practice is
  replayed.
- `getMeasuredRetention`, `getCalibration` and `getOutcomes` leave practice rows out.
- The faces already render the produce style: phone `components/FlashcardContent.tsx` and Reader
  `reader/src/study/review/CardFaces.tsx`. The rating paths already pass `produce: card.produce` and use
  `productionScheduling` for previews (app/flashcards.tsx:162, 228-239; FlashcardSession.tsx:127-131, 171-176).

### New query
In `services/db/flashcards.ts`, next to `getFlashcardPracticeQueue`:

```ts
getProductionPracticeQueue(exclude: string[], limit = PRACTICE_ROUND, now = new Date(), deck: FlashcardDeck = 'main')
```
- `srs_cards c WHERE c.kind = 'wordprod'`. Only cards that already exist, so the 7-day gate still decides which
  words get one.
- Leave out only the cards in today's `productionPlan(settings, deck, today)` (its `due` + `fresh`, computable up
  front). Those belong to the real queue. Overdue cards waiting behind the share cap stay available: they are the
  weak cards T1 is for.
- Deck: `wordInDeck('c.ref_id', deck)` (:268), not `inDeck`. `inDeck` lets every `wordprod` row into `main`.
- Siblings: copy `productionDueRows`'s condition in full (:281-283). Leave out a word whose reading card was reviewed
  today **or is due today**. The reading queue (`dueRowsOf`, :256-258) already holds a reading card back once its
  `wordprod` card was reviewed today (practice sets `last_reviewed_at` too). So without the second half, a practice
  round would quietly push due reading cards to tomorrow.
- Order: weakest first (`c.stability` ascending, a real column, userSchema.ts:156, then `c.due_date`, `c.ref_id`).
  The point is to lift weak production, so this differs from reading practice's soonest-due order.
- Join `words w ON w.id = c.ref_id` for the label and `w.senses`, and map with `{ ...toFlashcard(row, false),
  produce: true }`, as `productionPlan` does (:363).
- Exclusion keys: callers build `word:N:produce` (app/flashcards.tsx:53, reader session.ts:28). Compare against that
  string in SQL (`'word:' || c.ref_id || ':produce'`), not `wordprod:N`.
- `recordFlashcardPractice` (:690) gains a `produce` option so its callers never lose it.

### Phone
- `app/(tabs)/review/index.tsx`: a third practice choice, "English → Japanese", on the flashcards tile, shown when
  `getProductionPracticeQueue([], 1)` returns a card. It opens `PracticeCountSheet` and routes to `/flashcards` with
  `{ mode: 'practice', count, produce: '1' }`, plus `deck: 'mine'` from the My words tile. `countFor` gains
  `'production' | 'myProduction'`.
- `app/flashcards.tsx`: a new `produce` param. In practice mode it loads `getProductionPracticeQueue`. "Practice
  more" (:171-202) keeps the param, so the next round is production again. The header and summary say "English →
  Japanese practice".

### Reader
- `reader/src/study/review/FlashcardSession.tsx`: `SessionStart` gains `{ kind: 'practice', produce: true, ... }`,
  and `loadCards` (:71-79) calls the new query for it. "Practice more" (:439-466) keeps the flag.
- `ReviewView.tsx`: a "Practise English → Japanese" row (`canPractiseProduction`) with its own key. Pick a free key
  next to W/F/M (:257).

### Mixed review: not in T1 (the learner's choice)
English → Japanese cards stay out of mixed review. Add a follow-up line to docs/roadmap.md: "production cards in
mixed review (existing cards only, the sibling rule kept)".

### Tests (services/db/__tests__/queries.integration.test.js, "English -> Japanese cards" block :1365)
- Returns only `wordprod` cards with `produce: true` and a meaning. Never returns reading cards, cards due today or
  never-made cards.
- Deck split: a My words production card shows up for `mine` only.
- Exclusion with `word:N:produce` keys.
- A word whose reading card was reviewed today, or is due today, is left out. After a practice round, today's
  reading queue is unchanged.
- Cards in today's `productionPlan` are left out. An overdue card waiting behind the share cap is included.
- Weakest-first order.
- A practice review logs `practice = 1, mode = 'produce'`, moves the `wordprod` card, leaves the reading card
  alone, and doesn't change `countProductionReviewedToday` or `countReviewedToday`.
- Reader: `session.test.ts` covers that the practice-with-produce start is treated as practice.

### Docs
- CLAUDE.md item 7: change "left out of … practice" to "practised on their own
  (`getProductionPracticeQueue`), never in reading practice".
- docs/roadmap.md: strike "practice rounds" from the production list. Do the same in the work plan's "Phone, later".

---

## Shared groundwork for T2 and T3: examples for things that aren't patterns

Today corpus examples and saved-line examples only exist per `GrammarPattern`
(`getPatternExamples` / `getPatternInHistory` / `getPatternInSavedLines`, services/db/grammar.ts:24-60). The new
pages also need examples for a word or a starter (それで, どうして).

- New pure module `utils/referenceProbe.ts`:
  `interface TextProbe { search: string[]; forms: string[]; at?: 'start' }` and
  `findProbe(pieces, probe): number[]`.
  - It finds a form in the sentence **text**, not in a single piece, so それで still matches when the breakdown
    split it into それ + で.
  - It returns the indices of the pieces that cover the match.
  - It accepts a match only where the match's start and end fall on piece boundaries. So 何 does not hit a 何か
    piece, which belongs to `qword-ka`.
  - `at: 'start'` means the match starts at the first non-punctuation piece, for sentence starters.
- services/db/grammar.ts: pull the shared body of the three helpers into `collectExamples(candidates, matcher,
  limit)` (LIKE prefilter, `breakDownTexts`, keep matches). Add `getProbeExamples(probe, limit)` and
  `getProbeInSavedLines(probe, limit)`. The existing three helpers keep their signatures and their results.
- Pages load examples **when an item is opened**, not on mount, so no screen runs 30 breakdowns at once.
- Unit test `utils/__tests__/referenceProbe.test.ts`. Integration tests (below) prove every item finds the corpus.

---

## T2 — Making questions (reference page)

### New grammar patterns (the learner chose real patterns)
In `utils/grammarPatterns.ts`. Ids are new and stable. Each one gets its N level, its Minna no Nihongo lesson,
2-3 refresher points (`utils/grammarRefreshers.ts`), an example, `search` and detection:

| id | What | Proposed level · MnN lesson (**the learner checks**) |
|---|---|---|
| `qword-ka` | question word + か: 何か, 誰か, どこか, いつか | N5 · MnN 13 |
| `qword-mo` | question word + も, usually with a negative: 何も, 誰も, どこも | N5 · MnN 6 |
| `no-question` | rising casual の？: 行くの？, 食べたの？ | N4 · MnN 20 (plain speech) |

- `qword-ka` / `qword-mo`: 何か, 誰か, 何も and 誰も are JMdict words, so the breakdown keeps each as one piece.
  Detect with `words` (spellings and readings: 何か/なにか, 誰か/だれか, どこか, いつか, どれか; 何も/なにも,
  誰も/だれも, どこも), plus a `sequence` fallback (`何|誰|どこ|いつ|なに|だれ`, `=か` / `=も`) for when they
  split. Start the build with one breakdown each of 何か食べたい, 誰も来ない and どこか行きたい in the integration
  harness to confirm the pieces. `findPattern` checks `words` against `match.word.word` / `reading`
  (grammarPatterns.ts:1412).
- `no-question` needs **one DSL addition**. `findPattern` drops punctuation (:1407) and has no sentence-end anchor.
  Add `detect.endQuestion?: true`: the sequence must end on the last non-punctuation piece, and the text after it
  must be only ？/?/！?. The pattern: `sequence: ['%plain', '=の'], endQuestion: true`. That covers 行くの？ and
  食べたの？ and leaves out 〜のですか. Document it in the header comment (:10-20). Unit-test it in
  grammarPatterns.test.ts with both a matching sentence and a non-matching one.
- These must pass the existing rules: each found in its own example and in the corpus
  (grammarPatterns.test.ts, grammar.integration.test.js:24-40). `search` for `no-question` is `['の？', 'の?']`.
- `deshouka` stays under `deshou`. The page row links to `deshou`.
- `mnn` is a single number. The lessons above are proposals for the learner to check against their book.

### Data: `utils/questions.ts` (pure, hand-written, like `utils/kosoado.ts`)
- `QUESTION_WORDS`: 何 (なに/なん), だれ, どこ, いつ, どうして／なぜ, どう, いくら, どれ, どんな. Each has
  `{ text, reading, meaning, note, probe: TextProbe }` and, where it fits, `related` (e.g. どれ → こそあど,
  何 → `qword-ka`, `qword-mo`).
- `WAYS_TO_ASK`: rows that each point to a pattern id: か `ka-question`, rising の `no-question`, でしょうか
  `deshou`, ませんか `masenka`, embedded か／かどうか `ka-douka`, plus `qword-ka` and `qword-mo`. Each has a short
  reminder. The pattern's own refresher stays the main text; the page doesn't repeat lessons.
- `STATEMENT_TO_QUESTION`: 4-6 hand-written pairs in bracket syntax (学生[がくせい]です → 学生ですか, 行[い]く →
  行くの？, 食[た]べました → 何[なに]を食べましたか, 来[く]る → 来るかどうか…). Each pair names the pattern its
  question shows.

### Phone
- `app/(tabs)/words/questions.tsx` (registered in `_layout.tsx:23-26`, title "Making questions"). A `ScrollView` of
  `Card`s in the こそあど style with three sections: question words, ways to ask, statement → question.
- Tapping a row opens it: the note, then up to 3 corpus sentences and up to 2 of the learner's saved lines.
  `ExampleBlock` / `SentencePieces` with highlights are reused from `grammar/[id].tsx`, and tapping a sentence
  opens the breakdown. Pattern rows open `GrammarSheet`. Kana are spoken through `speakJapanese`.
- Entry point: a "Reminders" header at the top of `app/(tabs)/words/grammar.tsx` with two rows, "Making questions"
  and "Connectors". `GrammarSheet` gains a "See also" link to the page for patterns that a page lists (a small map
  `PAGE_FOR_PATTERN` built from the two data files).

### Reader
`reader/src/study/grammar/GrammarView.tsx`: `Tab` gains `'questions' | 'connectors'`, with new
`Questions.tsx` / `Connectors.tsx` beside `Kosoado.tsx`. Wide layout: the list on the left, the opened item's
examples on the right. Pattern rows navigate `{ section: 'grammar', patternId }` (reader/src/study/nav.ts:12).
Saved lines are shown here too, through `getProbeInSavedLines`.

---

## T3 — Connectors (a page, not a Words-tab kind)
A page, because the roadmap says it replaces the planned "conjunctions" kind and the two pages then match.

### Sentence starters
- Data: `utils/connectors.ts` with `STARTERS` and `CLAUSE_CONNECTORS`.
- The new starters are それで, それに, ところで, つまり, また, なのに, ですから, けれども. All of them go in
  `utils/connectors.ts`, each as `{ text, meaning, note (tone: でも casual vs しかし written…), probe: { at: 'start' } }`.
  The page finds examples through the probe, wherever the breakdown puts the boundaries.
- **What goes in `utils/grammar.ts` too: only ところで and つまり.** A `GRAMMAR` entry wins on its text everywhere,
  not just at a sentence start (sentence.ts:249 and 307-314 score it just above the best word). So the others would
  mislabel mid-sentence uses:
  - また ("again") and それに ("to that") would be labelled connectors;
  - それで: それ + で ("with that");
  - ですから: 学生ですから would swallow です + から;
  - なのに: would swallow な + のに;
  - けれども: would swallow けれど + も.
  The last two would hide what `kara-node`, `noni` and `kedo` detect. Those stay page-only. The builder may try
  それで with an eval check, but nothing more.
- Guards for the two that are added: `npm run breakdown:eval` must not get worse, and `breakdown.integration.test.js`
  and `sentenceCard.integration.test.js` must stay green.

### Clause connectors
Rows that link to patterns: て `te-form`, から／ので `kara-node`, けど `kedo`, のに `noni`, し `shi`, たら `tara`,
ば `ba`, ながら `nagara` (plus `to-conditional` and `temo` as "see also"). Examples come from
`getPatternExamples` / `getPatternInSavedLines`, with no new matcher.

### Screens
`app/(tabs)/words/connectors.tsx` and the Reader `Connectors.tsx`, built the same way as T2.

---

## Tests (beyond those under T1)
- `utils/__tests__/questions.test.ts` and `connectors.test.ts`:
  - every `patternId` exists;
  - bracket furigana parses on all kanji;
  - notes are at most 80 characters;
  - ところで and つまり are `'conjunction'` entries in `GRAMMAR_BY_TEXT`; the page-only starters are not.
- `services/db/__tests__/grammar.integration.test.js`:
  - every question word and starter finds at least 1 corpus example through `getProbeExamples`, except a pinned
    list, as こそあど does (:52-69);
  - each statement → question pair's question is detected as its named pattern;
  - the three new patterns pass the existing every-pattern checks;
  - after T3, `kara-node`, `noni` and `kedo` are still found in their own examples and in the corpus (named in the
    test, so a starter added later can't swallow them);
  - the refactored `getPatternExamples` returns what it did before.
- grammarPatterns.test.ts runs unchanged over the new patterns.

## Order and sessions
1. T1, then T2 (it builds the shared groundwork and the new patterns), then T3. All on `main`
   (C:\japanese-app-main) with a commit per step. Then `git merge main` in `reader` for the Reader screens.
   Reader-only files (`reader/src/...`) are committed on `reader`.
2. Session keys `t1`, `t2`, `t3` in `scripts/sessions.psd1`, with the models and effort from the work plan.
3. Release: bump to KanjiApp 2.13.0 (`app.json` + `package.json`), run the IPA workflow, sideload. The Reader
   picks the work up at its next version bump.
4. The handoff after each step goes in `docs/track-t.md`. Update the work plan's table and CLAUDE.md item 12 (the
   new pages, `utils/questions.ts`, `utils/connectors.ts`, `utils/referenceProbe.ts`).

## Verification
- Phone: `npm test`, `npm run typecheck`, `npx expo lint --max-warnings 0`. `npm run breakdown:eval` must not be
  worse (T3).
- Reader, after the merge: `npm run reader:test`, `reader:typecheck`, `reader:lint`; in `reader/`,
  `npm run build` then `npm run e2e`. Check the screenshots of Review (the new practice row) and Grammar (the new
  tabs) in `reader/.e2e/`.
- By hand (the learner):
  - a production practice round on the phone and in the Reader: answers in Japanese; Today's counts and the share
    cap unchanged; the reading card's date unchanged;
  - both pages open from Words → Grammar, items show sentences, pattern links open their sheets;
  - check the three new patterns' lessons.

> Note: the Reader half of T1 (`FlashcardSession.tsx`, `ReviewView.tsx`) was swept into commit d58470a ("V2 follow-up…")
> by a parallel session's `git add`; the code is right, only that commit's message doesn't mention it.

> Note: the e2e check for the Making questions tab (`reader/scripts/e2e.mjs`) was swept into commit c3bc026 ("Onigi Reader V3…")
> by a parallel session's `git add`.
