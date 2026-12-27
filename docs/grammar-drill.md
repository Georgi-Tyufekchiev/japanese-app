# Lesson grammar drill

Open **Lessons → a lesson → Grammar → Practise grammar**. Practice stays on the lesson page.
A workbook round or a sentence drill gives up to ten questions. Each checked question records one
grammar answer for its main pattern. Neither mode creates due cards.

## Mistake notebook

Open **Lessons → Grammar → Mistake notebook** for all lessons. Each entry groups graded
answers by the question’s main pattern, including older names for the same pattern.
The practice log keeps outcomes, so the rule and example illustrate the pattern. It
doesn’t store the exact choice or sentence you got wrong.

**Try again** contains patterns whose latest answer was wrong. One correct answer moves
a pattern to **Corrected**. Correct answers on two distinct local days since the last
miss move it to **Recalled on multiple days**. A new miss puts it back in **Try again**.
Within each group, frequent misses come first, then the most recently missed.

Open a row to read the explanation or **Open pattern** for examples. **Practise this pattern**
starts a focused round when the workbook has questions available for that pattern.
The notebook refreshes on return. Opening it never records a grade or changes your lesson.

## From Today to real sentences

Once you choose a lesson, **Today → Your lesson** offers one activity at a time.
**Practise** opens the current lesson's default round. **Next** skips a suggestion.
When you return, **Explore** opens a mistake from today or a pattern ready to revisit.
Overdue patterns rotate by day so one pattern cannot keep the others out. The suggestions stay within the selected
course level and fall back to a current pattern when there is no history. **Listen**
opens the daily lyric in Reels when available. Moving past a suggestion records no grade.

On a grammar page, **Practise examples** lets you listen and repeat or use English as a
cue to speak Japanese. Reveal one possible sentence, open its breakdown, or try the
next example. These prompts use the existing corpus and exclude AI translations.
Practice hides the example lists until you close it. The page shows five corpus examples
initially and up to twelve when expanded, depending on available matches. A saved
example's source opens the saved line, while the sentence still opens its breakdown.

**Change the sentence** offers 60 authored prompts across the 46 patterns in Lessons 1–13.
Read or listen to the starting sentence, make the requested change aloud, and reveal one
possible answer with a short explanation. The answer can be played or opened in Breakdown. Every kanji there carries
its reading (a test holds it).
These examples are ungraded and stay separate from the workbook.

Today derives its revisit dates from graded grammar answers in the existing practice log.
Correct answers on distinct local days since the last miss extend the interval from 1 to 3,
7, 14 and finally 30 days. A miss can be revisited today. A correction starts again at one
day. These are suggestions, with no new due cards, network calls or stored schedule.

After a round, **New questions on missed grammar** appears only for missed patterns that
have other workbook questions through your current lesson. It alternates patterns and
excludes the round's question keys. **Retry missed questions** repeats the original
items. Both rounds record grammar answers as usual. The ungraded listening and English
cues never create practice records or due cards.

## Phone workbook

**Entry.** `/grammar-drill?lesson=N` opens **Practice options**. With `mode` it starts a round at once, and Close or Done
returns to the caller: `start` (the lesson's own exercises, else the sentence drill when it has sentences, else a mixed
review), `lesson`, `mixed`, `classic` (the sentence drill), a skill key, or `pattern` with `pattern=<id>` (that
pattern's exercises up to the lesson). An unknown mode, or one with nothing to ask, opens the options
(`resolveDrillStart`, `utils/grammarDrillView.ts`).

**Options.** Plain rows with their question counts: Workbook (the lesson, Mixed review), the sentence drill (first from
lesson 13), then By skill: particles, question words, conversation, changing forms, sentence building, connecting ideas,
picture clues and reading. Past lesson 12 the workbook rows, and a round's own header line, say they review lessons 1–12.

**Source register.** The learner supplied exercise pages in the grammar overhaul request. The entries
use the pages' models, short exchanges, substitution cues and readings. The order follows the course.
The accompanying English directions and feedback identify the clue or explain the targeted contrast.
The exercise bank is static. No scan, remote service, generated corpus or dictionary rebuild is needed.

| File under `utils/workbook/` | Material | Examples of the checks |
| --- | --- | --- |
| `foundations.ts` | Introductions, shopping, Review B, L6–7 model sentences, the Saturday and Sunday diary | Topic, possession, hours, destinations, invitations, receiving and completion |
| `descriptions.ts` | L8–10 substitutions, reasons and adverbs, the dance school reading, family picture | Noun modifiers, contrast, negatives, location, living things vs objects |
| `review.ts` | L11–12, Review C, classroom picture and conversation roundup | Counters in context, duration, frequency, past descriptions and comparison |
| `practice.ts` | L1–12, extra items so every pattern has at least six | Tiles, forms, particles and short exchanges |

The exercises added in the review of 24 December 2026 are not from the pages. Each is a small substitution in one of the course's
model sentences or in a pattern's own example, so no new construction is claimed. They still deserve a look by a teacher.

**Interaction.** The Japanese sits straight on the page, gaps in the line; a reply is indented behind a rule. Show
example is optional. Tap a choice to fill the active numbered gap. Another gap can be selected to edit it. A sentence
bank uses each tile once and tapping an already placed tile swaps positions. Reset clears the whole response. Check
answer stays at the foot and becomes available when all gaps are filled. Checked, the sentence is filled in (the
learner's right picks green, corrected gaps indigo) over the verdict, audio, corrections, other accepted answers, a short
reason and **Review the pattern** (the grammar sheet; the question keeps its state). Only a fully correct response earns
a point. The summary offers a retry of the exact missed items with shuffled choices, Done, **Another round** or **Other ways to practise**. A retry is a new round and leaves the original attempt in the practice log.

**Adding exercises.** Each entry needs a stable key, its earliest lesson, a taught pattern, a worked
model, an unambiguous goal, a prompt and a reason. Keep a single grading target even in a dialogue.
Use the actual reply, time cue or speaker's intent to rule out other answers. If several choices fit,
accept them all or leave the distractor out. Use ruby brackets on every kanji, including in choices,
cues and feedback. Credit the pattern the gap tests, not one that only appears in the line: a miss opens that
pattern. Every pattern taught in lessons 1–12 needs at least six exercises (a test holds it). Do not feed workbook material to the dictionary or the automatic blank generator.

- In `utils/grammarWorkbook.ts`, `{へ=に/で/と}` accepts both へ and に. The text before the first
  slash lists accepted choices. Every shown choice is shuffled. Corrections preserve valid alternatives.
- `{×/を/が}` uses × for no particle. In a reading, × means false and stays visible.
- In a build exercise, `{静[しず]か+な+町[まち]+です}` makes one tile bank. Use distinct tiles
  with fixed order. If a time or object could move, anchor it outside the bank or specify the order.
- A seeded round favours missed patterns and the current lesson, rotates skills and spaces repeated
  passages. Again uses unseen questions first and can reuse material once the bank runs out.
- Run `npx jest --runInBand grammarWorkbook` to check the bank and the screen. The automated checks
  establish structure and grading. Recheck readings, naturalness and every choice against the source
  separately. Check large type, VoiceOver and the picture prompts on the installed phone.

## Sentence drill

The original 2.21.0 sentence drill remains available from the menu when the pool has eligible sentences.
The rules below concern this mode. Its source ranking and ambiguity checks continue to apply.

The grammar pass of 30 November 2026 (ca65162) prepared it: notes source-checked, detection precision, furigana on all
grammar text. The learner's decisions:

- **Per lesson, from the lesson page only.** Grammar of Minna no Nihongo lessons 1..N. Earlier lessons' grammar comes
  back inside the sentences, so the drill keeps practising it (see Session).
  Words of lessons 1..N; when too few sentences fit, words of the lesson's JLPT level are added (`words.vocab_jlpt`:
  lessons 1–25 → 5, lessons 26–50 → 4 or 5).
- **Practice only:** no FSRS and nothing due. Answers go to `practice_log`, and missed patterns come first next time.
- **Exercises:**
  - **Fill the particle:** one particle blanked, 3–4 choices.
  - **Choose the form:** a sentence-final verb, adjective or noun + copula blanked, its dictionary form (or the noun) as
    the hint and the English line as the clue.
- **Sentences, in this order:**
  1. The learner's lesson-notes lines (particle items only, since they have no English).
  2. Real corpus sentences (no AI, no unfit flags) that use only the lesson words and grammar of lessons ≤ N, then
     the same with the JLPT augmentation.
  3. As a last resort, the pattern's own example, marked with the amber ✦, at most one per session.
- **Never mark a correct alternative wrong.** No new grammar text: feedback reuses the existing pattern text and
  `GrammarSheet`.
- **Form lessons (sourced):** polite verb forms count from L4 (`masu`), ましょう from L6, adjective present forms from
  L8, noun and adjective past forms from **L12** (A, L12 summary). Plain forms count from L20 (`nai-ta`; たい counts as
  plain, L20), plain volitional from L31.
- **Lesson words** come from the course preset and the learner's lesson notes. The notes stop at L12; later lessons use
  the L12 words plus the JLPT augmentation.

## Sentence drill design

### Sentence pool, made offline

The vocabulary can't be filtered in SQL: `sentence_words` has about 1.2 links per sentence, capped per word. Breaking
sentences down on the phone at session time is too slow (about 3 ms each on node; docs/db-performance.md D7).

- `scripts/grammar-drill-pool.js` (a Jest runner like `scripts/daily-narabekae.js`; `npm run grammar:drill-pool`)
  writes `assets/grammar-drill-pool.json`: **6,755 sentences, about 810 KB** (27 December 2026). The file records the `dictVersion`. Pattern
  ids are indices into a table in the header. Each entry holds the sentence id, `maxMnn`, its words and pattern indices,
  and the evidence below.
- A sentence enters the pool when it:
  - is 8–30 characters;
  - has none of the flags 1, 2, 4, 8, 16, 32, 128 or 256 (dialogue and doubtful English are out too, since the
    English is the clue);
  - has no unknown pieces;
  - has `mnn !== null` on every detected pattern;
  - uses only content words from a superset: `vocab_jlpt` 4 or 5, `core_rank` ≤ 1500, or a preset word;
  - does not write a usually-kana word (JMdict `uk`) in kanji (貴方 reads stiff);
  - has no split-compound noun hint (the hint would be a fragment).
- **Evidence.** Each particle blank carries `evidence = [index, answer, ...attested]`: the piece index, the answer, and
  the offerable particles the corpus attests in that slot (`word_bigrams` on both sides, or the exact sentence). At
  runtime the evidence is dropped when its index or answer no longer matches the breakdown.
- **Nominal の** detection was extended (な-adjective + な + の, …のも), so such sentences sit at L38, past the early
  lessons.
- At runtime the drill filters in JS by `maxMnn ≤ N` and words ⊆ the vocabulary, then breaks down and re-checks only the
  20–30 sentences it picks (`breakDownCorpus`, `services/db/breakdown.ts`). A stale pool can only lose items, never show
  a wrong one; the integration test fails until the pool is rebuilt.
- The JSON is loaded with a lazy `require` in `services/db/grammarDrillPool.ts`, which `services/db/index.ts` leaves
  out so Onigi Reader never bundles it.
- `npm run grammar:drill-eval` prints sample items per lesson for the learner to judge.

### Exercise rules

These live in `utils/grammarDrill.ts` (pure). The tables are internal and pinned by tests; the app never shows them.

**Fill the particle**

- `PARTICLE_PATTERNS` lists the patterns whose blanked piece is a particle:

  | Lesson | Patterns |
  |---|---|
  | L1 | wa-topic は, mo-also も, no-possessive の, ka-question か |
  | L4 | ni-target に, to-and と, kara-made (the particle piece only) |
  | L5 | he-direction へ |
  | L6 | wo-object を, de-place で |
  | L9 | ga-subject が (only when the previous piece isn't a predicate) |
  | L10 | ya-nado や |
  | L11 | dake |
  | L12 | yori-comparison |

- Never asked: ne-yo, and joined pieces (には, では, ですか).
- Narrowed:
  - か only as the sentence-final question;
  - possessive の only after a noun;
  - より only ever as the answer, never a distractor.
- The choices come from the particles of patterns with mnn ≤ N. These are never offered as distractors:
  - the focus particles は, も and だけ, and the sentence-final か, ね and よ;
  - の before a noun;
  - two particles from the same group (`CONFUSABLE_GROUPS`): {は が も だけ を}, {に へ まで}, {と や に}, {の が}, {から を}, {が で}, {は に}, {は で},
    checked against the answer only;
  - two particles that both fit before the verb that follows (`CONFUSABLE_BEFORE`, `verbAfter`): 店で / 店に ある, 母に / 母から もらう, 山を / 山で 歩く;
  - a particle the corpus attests in that slot (the pool's evidence).
- **The right particle for another reason is another point.** 忘れないで is no place で, 見に行く no destination に, 日本で一番 no place either: such a blank is not asked as that pattern.
- Nor is a particle inside something else: に or と that make an adverb (いろいろと, お風呂先に), a set phrase (頭にくる, 耳にする,
  手に入る, 気になる), も after a count (四つも), で before 、 (郵便局で、: the て-form of です).
- Also never offered against each other: {が から}, {まで も を が で}, {の と や}, {か の}; before a verb, まで and から
  against は; と and で against の after 何; に against で before お願い; and the verb pairs in `CONFUSABLE_BEFORE`.
- Sentences no rule can catch are left out by id (`UNFIT_SENTENCES`): a whole sentence, or one particle blank of it.
- A blank next to a word that could be cut another way is not asked (`cutIsSure`, docs/japanese-quality.md 5).
- An item needs **3 or 4 choices**, otherwise it is dropped.
- Notes lines take distractors only from {を に で へ が と から まで の}.

**Choose the form**

- Only the sentence-final predicate, and only when the sentence has English. A form blank needs only punctuation after
  it.
- Endings asked: dictionary, ない, た, なかった, たい, plain volitional, ます, ません, ました, ませんでした, ましょう, the
  adjective forms and the copula forms. Not asked: て-forms, ている, potential, conditionals.
- All choices are in the answer's register (plain or polite), and no two share the same tense, polarity and mood, so
  食べた and 食べました never meet.
- An affirmative form is not asked when the English says "not" (ぬるいです, "not hot enough").
- **The English must tell the forms apart.** しよう and する are offered together only when it says "let's", "will" or the like (`isPlan`); a past answer needs a past in the English
  (`saysPast`), so わかりました / "Yes, I understand." is not asked.
- Stative verbs (ある, いる, 分かる, できる) get no たい, ましょう or volitional choices.
- The piece must exactly match one of `conjugate()`'s forms (`utils/conjugation.ts`). Every offered form is taught by a
  lesson ≤ N (`FORM_TAUGHT_BY`: form → pattern ids → mnn, with the L12 override above).
- **Nouns** (`NOUN_CODE`): only the copula is blanked and the noun is the hint. The noun's present is taught from L1, but
  an item needs 3 choices, so noun items start at L12. **Adjective** items start at L12, with 4 choices. Plain forms
  start at L20.
- じゃ / では and ありません / ないです spellings count as one form.

### Forms everywhere

The drill needed the noun and adjective forms in `conjugate()`, so they now show wherever forms show:

- **Nouns, pronouns and の-adjectives** get 8 copula forms (だ, です, じゃない, だった, じゃなかった, ではありません, でした,
  ではありませんでした; `NOUN_CODE`, picked by `formsCode(word)`).
- い-adjectives add the polite past negative `kunakattadesu` (高くなかったです); な-adjectives `dewaarimasendeshita`.
- Shown on the phone word page and the reader's word pane; in list review's Forms mode (phone and reader, nouns
  included); in the Forms button of a list with only nouns; and in flashcard voice answers.

### Session

The session is built in `utils/grammarDrillSession.ts` (pure, seeded with `createRandom` from `utils/daily/seed.ts`).

- **Length:** 10 items, with no setting. A short pool gives a short session, never padding.
- **Earlier grammar keeps coming back on its own.** The learner rarely goes back to earlier lessons, so lesson N's drill
  is where older grammar gets practised. Each item is chosen **pattern first**, then one of its sentences.
  - **Which pattern:**
    1. A missed pattern (`getGrammarMisses`).
    2. Otherwise the one practised **longest ago** (its latest `practice_log` grammar row; never practised counts as
       oldest).
    3. Lesson N's patterns win ties, then the seed.
  - **Which sentence:** the seed's pick among that pattern's sentences, those with **more distinct grammar points**
    (all ≤ N, one of lesson N's worth one more) more often. So the next round brings other sentences.
  - **Guards:**
    - missed patterns get at most 3 items;
    - lesson N gets at least 30% of the items when it can fill them, spread through the round; the round is never
      made shorter for it.
- **Limits and spacing:**
  - at most 2 items per pattern;
  - the same pattern never twice in a row, and its two items have at least two other items between them;
  - a sentence at most once per session.
- **Fallback per pattern:** notes lines → corpus words of lessons 1..N → corpus with the JLPT augmentation (which also
  joins when the lesson words give fewer than 5 sentences) → the pattern's own example (✦) → the pattern is skipped.
- **Notes lines:** a seeded sample of 8 per session. Notes lines and pattern examples are checked against the corpus at
  session time.
- **Again** leaves out this session's sentence keys (`s:`, `n:`, `e:`).

The services are in `services/db/grammarDrill.ts`:

- `getCourseVocabulary(upTo)` (batched);
- `getLessonNoteLinesUpTo` (in `lessonNotes.ts`);
- `buildGrammarDrill(lesson, {seed, exclude})`: 14 statements, about 147 ms cold;
- `getGrammarDrillReady(lesson)` (no breakdown): 5 statements, about 16 ms.

The budgets are statement counts in `dbBudget.integration.test.js`.

### Data

- **Migration 23 → 24** (`services/db/userSchema.ts`) rebuilds `practice_log` (created in 21 → 22), ids and rows kept:
  - adds `pattern_id TEXT`;
  - allows the format `'grammar'`;
  - requires a word, kanji or pattern on every row, and `(format='grammar') = (pattern_id IS NOT NULL)`;
  - adds the index `(pattern_id, answered_at)`.
- **Types** (`types/practice.ts`): `PracticeLogKind` and `patternId?`. `PracticeLogFormat` is unchanged, so the
  Practice sheet and the reader's drills are untouched.
- **`services/db/practiceLog.ts`:** `recordPracticeAnswer` takes a `patternId`, `getPracticeMisses` excludes grammar
  rows, `getGrammarMisses` returns the missed patterns, and `getGrammarLastPractised` each pattern's latest grammar
  answer (for "longest ago").
- **`patternId` is left out** of non-grammar entries, so existing sync keys and backup JSON are byte-identical.
- **Backup v17** (`backupFormat.ts`, `backup.ts`, `userTables.ts`): an optional `patternId`, required on grammar rows.
  v1–v16 still import.
- **Sync:** `practiceKey` (`syncMerge.ts`) appends `patternId` only when it is set; the `syncDiff.ts` key too. Merge
  stays pure, commutative and idempotent.
- **Onigi Reader** must be rebuilt (`syncCompat` refuses mismatched versions). Grammar answers count for the streak, the
  journey and Today's "practised" line.

### UI

- **Lesson page** (`components/lesson/GrammarPart.tsx`): under the patterns, the primary button (**Practise grammar** for
  a lesson with its own exercises) starts a round at once (`mode=start`), and the sliders button beside it opens
  **Practice options**. Only when the lesson has patterns.
- **Route** `app/grammar-drill.tsx` (`lesson`, `mode`, `pattern`, above): `fullScreenModal`, `gestureEnabled: false`,
  registered in `app/_layout.tsx`. It is not a Practice format, so nothing leaks into the Practice sheet.
- **Item** (`components/drills/GrammarQuestion.tsx`, text from `utils/grammarDrillView.ts`), laid out as a workbook
  question (`components/drills/drillPieces.tsx`):
  - `PracticeHeader`, titled "Particles" or "Forms";
  - the sentence with furigana and the blank as a gap as wide as the answer; VoiceOver reads "blank";
  - a form item's hint in `RubyWord` under a quiet label, "Dictionary form" (or "Noun" before a blanked copula);
  - the English, then choice tiles (form choices carry furigana); one tap answers.
- **After an answer:** the filled sentence, the verdict with its audio, a correction, and the pattern's row, which opens
  `GrammarSheet`. In a session the sheet's `onFullPage` closes the session first, hides "Also in…" and offers no
  further practice.
- **Summary:** missed patterns are rows headed by `patternHeading`, opening their pages.
- **`GrammarSheet`:** the pattern's heading and meaning, one example, How it works, the points, the diagram, "All notes
  and examples", and **Practise this pattern** (also on the pattern's page) when the workbook has an exercise for it up to the later of
  its lesson and the learner's (`patternPracticeLesson`).
- **Answers hook:** `useSessionAnswers(save)` is generic; `usePracticeAnswers` is a wrapper.
- Follows `docs/ui-standard-phone.md`.

### Fixed on the way

- `te-itadakemasenka` detection: いただけません = 頂く + Potential, an `orSequence`.

## Build steps (done)

1. **Core rules.** `utils/grammarDrill.ts`, `grammarDrill.test.ts`, and the ambiguity fixture in
   `grammarDrill.integration.test.js` (学校に行きます, 友達と会います, 私は…, 部屋を出ます): sentences whose alternatives are
   never offered. The sentences the learner flags go into this fixture.
2. **Pool.** The pool script and `grammar:drill-eval`; the integration test checks the file's size, the flagged
   sentences, and a sample against the current breakdown.
3. **Data.** Migration 24, the types, `practiceLog.ts`, backup v17 and sync (`backupFormat`, `backupRoundTrip`,
   `syncMerge`, `syncDiff`, `syncCompat`, `practiceLog`, `journey` tests).
4. **Session.** `utils/grammarDrillSession.ts`, `services/db/grammarDrill.ts`, `grammarDrillSession` tests and the
   budgets.
5. **UI.** The route, `GrammarQuestion`, the answers hook, `onFullPage`, the lesson-page button.
6. **Docs and release.** CLAUDE.md, rules.md 6, 12 and 14, practice.md 3.4 and 5, lesson-and-speaking.md 2.2 and 2.3,
   work-plan.md, this doc; `expo.version` 2.21.0 in `app.json` and `package.json`.

## Verification

- Automated:
  - full `npm test` (except the known `tatoeba.integration.test.js` pin);
  - `npm run typecheck`;
  - `npx expo lint --max-warnings 0`;
  - the reader checks.
- `npm run grammar:drill-eval` at L4, L8 and L12: the learner reads the sample items, and anything they flag joins
  the ambiguity fixture.
- On the installed IPA:
  1. Lesson 12 → Grammar → Practise grammar → Sentence drill; quit midway; start again, and the misses come first.
  2. A day with only grammar answers counts for the streak.
  3. A backup exports as v17 and restores.
  4. After rebuilding the reader, the link still merges.
