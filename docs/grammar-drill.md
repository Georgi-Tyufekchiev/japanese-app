# Lesson grammar drill (planned)

Planned, not built. Designed 30 November 2026 from the learner's decisions of that day; meant for KanjiApp 2.20.0.
When it is built, this doc becomes the feature's doc as built. Building it reverses the recorded "no grammar drills"
choice (CLAUDE.md, docs/rules.md 6, docs/work-plan.md decisions); step 6 below updates those.

## Context

The grammar pass of 30 November 2026 (ca65162) was preparation for a grammar drill: notes source-checked, detection
precision, furigana on all grammar text. The learner's decisions:

- **Per lesson, from the lesson page only.** Grammar of Minna no Nihongo lessons 1..N. Earlier lessons' grammar comes
  back naturally inside the sentences, so the drill keeps practising it (see Session).
  Words of lessons 1..N; when too few sentences fit, words of the lesson's JLPT level are added (`words.vocab_jlpt`:
  lessons 1–25 → 5, lessons 26–50 → 4 or 5).
- **Practice only:** no FSRS and nothing due. Answers go to `practice_log`, and missed patterns come first next time.
- **v1 exercises:**
  - **Fill the particle:** one particle blanked, 3–4 choices.
  - **Choose the form:** a sentence-final verb or adjective blanked, its dictionary form as the hint and the English
    line as the clue.
- **Sentences, in this order:**
  1. The learner's lesson-notes lines (particle items only, since they have no English).
  2. Real corpus sentences (no AI, no unfit flags) that use only the lesson words and grammar of lessons ≤ N, then
     the same with the JLPT augmentation.
  3. As a last resort, the pattern's own example, marked with the amber ✦, at most one per session.
- **Never mark a correct alternative wrong.** No new grammar text: feedback reuses the existing pattern text and
  `GrammarSheet`.
- **Form lessons (sourced):** polite verb forms count from L4 (`masu`), ましょう from L6, adjective present forms from L8,
  and noun and adjective past forms from **L12** (A, L12 summary). Plain forms count from L20 (`nai-ta`).

## Design

### Sentence pool, made offline

The vocabulary can't be filtered in SQL: `sentence_words` has about 1.2 links per sentence, capped per word. Breaking
sentences down on the phone at session time is too slow (about 3 ms each on node; docs/db-performance.md D7).

- New `scripts/grammar-drill-pool.js` (a Jest runner like `scripts/daily-narabekae.js`) writes
  `assets/grammar-drill-pool.json`. Each entry is `{id, maxMnn, words[], patterns[], evidence}`; the file also
  records the `dictVersion`.
- A sentence enters the pool when it:
  - is 8–30 characters;
  - has none of the flags 1, 2, 4, 8, 16, 32, 128 or 256 (dialogue and doubtful English are out too, since the
    English is the clue);
  - has no unknown pieces;
  - has `mnn !== null` on every detected pattern;
  - uses only content words from a superset: `vocab_jlpt` 4 or 5, `core_rank` ≤ 1500, or a preset word.
- At runtime the drill filters in JS by `maxMnn ≤ N` and words ⊆ the vocabulary, then breaks down and re-checks
  only the 20–30 sentences it picks (`breakDownCorpus`, `services/db/breakdown.ts`). A stale pool can only lose
  items, never show a wrong one.
- The JSON is loaded with a lazy `require` in `services/db/grammarDrill.ts`, which is kept out of the barrel so
  Onigi Reader never bundles it.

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
- The choices come from the particles of patterns with mnn ≤ N. These are never offered as distractors:
  - the focus particles は, も and だけ, and the sentence-final か, ね and よ;
  - two particles from the same group: {は が も だけ を}, {に へ まで}, {と や}, {の が}, {に と}, {から を};
  - a particle the corpus attests in that slot (`word_bigrams` on both sides, or the exact text in `sentences`).
- An item needs **3 or 4 choices**, otherwise it is dropped.
- Notes lines take distractors only from {を に で へ が と から まで の}.

**Choose the form**

- Only the sentence-final predicate, and only when the sentence has English.
- All choices are in the answer's register (plain or polite), and no two share the same tense, polarity and mood, so
  食べた and 食べました never meet.
- Stative verbs (ある, いる, 分かる, できる) get no たい, ましょう or volitional choices.
- The piece must exactly match one of `conjugate()`'s forms (`utils/conjugation.ts`). Every offered form is taught by
  a lesson ≤ N (`FORM_TAUGHT_BY`: form → pattern ids → mnn, with the L12 override above).

### Session

The session is built in `utils/grammarDrillSession.ts` (pure, seeded with `createRandom` from `utils/daily/seed.ts`).

- **Length:** 10 items, with no setting. A short pool gives a short session, never padding.
- **Earlier grammar keeps coming back on its own.** The learner rarely goes back to earlier lessons, so lesson N's drill
  is where older grammar gets practised. Nothing is forced: items are chosen **sentence first**, and the blank is any
  drillable point in the sentence, old or new.
  - **Sentences:** the drill prefers sentences with **more distinct grammar points** (from the pool's `patterns[]`, all
    ≤ N), and a sentence that also uses a lesson-N pattern gets a bonus. As the lessons advance, the sentences grow
    richer without any quota.
  - **Which point is blanked:**
    1. A missed pattern (`getGrammarMisses`).
    2. Otherwise the point practised **longest ago** (its latest `practice_log` grammar row; never practised counts as
       oldest).
    3. Lesson N's patterns win ties.
  - So an old pattern the learner hasn't met for weeks surfaces inside a new lesson's sentence, and a recent one waits.
  - **Guards:**
    - missed patterns get at most 3 items;
    - lesson N gets at least 30% of the items when it has drillable patterns (so the new lesson isn't crowded out),
      but no upper limit;
    - every other pattern takes its turn by "longest ago".
- **Limits and spacing:**
  - at most 2 items per pattern;
  - the same pattern never twice in a row, and its two items at least 2 apart;
  - a sentence at most once per session.
- **Fallback per pattern:** notes lines → corpus words of lessons 1..N → corpus with the JLPT augmentation → the
  pattern's own example (✦) → the pattern is skipped.
- **Again** leaves out this session's sentence keys (`s:`, `n:`, `e:`).

The services are in `services/db/grammarDrill.ts`:

- `getCourseVocabulary(upTo)` (batched);
- `getLessonNoteLinesUpTo` (in `lessonNotes.ts`);
- `buildGrammarDrill(lesson, {seed, exclude})`;
- `getGrammarDrillReady(lesson)` (no breakdown).

### Data

- **Migration 23 → 24** (`services/db/userSchema.ts`) rebuilds `practice_log` the same way as the 16→17 rebuild:
  - adds `pattern_id TEXT`;
  - allows the format `'grammar'`;
  - requires a word, kanji or pattern on every row, and `(format='grammar') = (pattern_id IS NOT NULL)`;
  - adds the index `idx_practice_log_pattern`.
- **Types** (`types/practice.ts`): `PracticeLogKind` and `patternId?`. `PracticeLogFormat` is unchanged, so the
  Practice sheet and the reader's drills are untouched.
- **`services/db/practiceLog.ts`:** `recordPracticeAnswer` takes a `patternId`, `getPracticeMisses` excludes grammar
  rows, a new `getGrammarMisses` returns the missed patterns, and a new `getGrammarLastPractised` returns each
  pattern's latest grammar answer (for "longest ago").
- **Backup v17** (`backupFormat.ts`, `backup.ts`, `userTables.ts`): an optional `patternId`, required on grammar rows.
  v1–v16 still import.
- **Sync:** `practiceKey` (`syncMerge.ts`) appends `patternId` only when it is set, so existing keys don't change. The
  `syncDiff.ts` key changes too.
- **Onigi Reader** must be rebuilt (`syncCompat` refuses mismatched versions). Grammar answers count for the streak,
  the journey and Today's "practised" line.

### UI

- **Lesson page** (`app/(tabs)/lessons/[n].tsx`, Grammar part): a `FilledButton` "Practise grammar" at the top. When
  nothing is ready it is disabled, with "Nothing to practise here yet." above it.
- **Route** `app/grammar-drill.tsx?lesson=N`: `fullScreenModal`, `gestureEnabled: false`, registered in
  `app/_layout.tsx`. It is not a Practice format, so nothing leaks into the Practice sheet.
- **Reused parts:**
  - `PracticeHeader`, titled "Particles" or "Forms";
  - `QuizChoices`, `FeedbackBurst` and `DrillSummary`;
  - `RubyText`, with the blank in `indigoText` (VoiceOver reads "blank");
  - `RubyWord` for the dictionary-form hint.
- **After an answer:** the filled sentence, an `AudioButton`, and one row with the pattern's title and meaning that
  opens `GrammarSheet`. `GrammarSheet` gets a new `onFullPage` prop that closes the session first.
- **Summary:** the missed patterns as chips that open their pattern pages, then Again and Done.
- **Answers hook:** `usePracticeAnswers` becomes a generic `useSessionAnswers(save)`, with the old name kept as a
  wrapper.
- Follow `docs/ui-standard-phone.md` and finish with its checklist.

## Build steps

Each step ends with `npm test`, `npm run typecheck` and `npx expo lint --max-warnings 0`.

1. **Core rules.** `utils/grammarDrill.ts`.
   - Unit tests on the tables: every pattern id exists, its mnn is set, and each particle text is in the pattern's
     `detect`.
   - `grammarDrill.integration.test.js`: a fixture of ambiguous sentences (学校に行きます, 友達と会います, 私は…,
     部屋を出ます) whose alternatives are never offered.
2. **Pool.** The pool script, `npm run grammar:drill-pool`, and `npm run grammar:drill-eval`, which prints sample items
   per lesson for the learner to judge.
   - **Gate:** the JSON is under about 1 MB and there are enough items at L4, L8 and L12. If not, retune the evidence
     rule before going on.
   - Integration test: a sample of the pool matches the current breakdown.
3. **Data.** Migration 24, the types, `practiceLog.ts`, backup v17 and sync.
   - `backupFormat.test.ts` and `backupRoundTrip`.
   - `syncMerge.test.ts`: old keys unchanged, merge commutative and idempotent.
   - `syncDiff`, `syncCompat` and the `practiceLog` integration test.
   - Migrating a v23 database.
   - Journey: a day with only grammar answers counts.
   - Reader checks from PowerShell: `reader:test`, `reader:typecheck`, `reader:lint`, and `npm run build` in `reader/`.
4. **Session.** The builder and the services.
   - `grammarDrillSession.test.ts`: richer sentences preferred, the blank on the missed point and then the point
     practised longest ago, lesson N at least 30%, spacing, a short pool, Again, and the same seed giving the same
     session.
   - Integration at L4, L8 and L12 on a seeded learner:
     - words ⊆ the vocabulary and patterns ≤ N;
     - no confusable pair is offered;
     - form choices have distinct signatures;
     - notes lines give particle items only;
     - pattern examples carry the ✦.
   - Time budgets for `buildGrammarDrill` and `getGrammarDrillReady` in `dbBudget.integration.test.js`.
5. **UI.** The route, `_layout`, `GrammarQuestion`, the answers hook, `onFullPage` on `GrammarSheet`, and the
   lesson-page button. Then the type and colour guards and the UI checklist.
6. **Docs and release.**
   - CLAUDE.md:
     - "no grammar drills" becomes "grammar drilled only from a lesson page";
     - the AI-sentence rule gets the ✦ fallback exception;
     - notes lines are allowed in this drill.
   - docs/rules.md items 6, 12 and 14 (v17).
   - docs/practice.md 3.4 and 5.
   - docs/lesson-and-speaking.md 2.2 and 2.3.
   - docs/work-plan.md: the grammar entry, the decisions line and the release table.
   - This doc becomes the doc as built.
   - `expo.version` 2.20.0 in `app.json` and `package.json`.

## Verification

- Automated:
  - full `npm test` (except the known `tatoeba.integration.test.js` pin);
  - `npm run typecheck`;
  - `npx expo lint --max-warnings 0`;
  - the reader checks.
- `npm run grammar:drill-eval` at L4, L8 and L12: the learner reads the sample items, and anything they flag joins
  the ambiguity fixture.
- On the installed IPA:
  1. Lesson 12 → Grammar → Practise grammar; quit midway; start again, and the misses come first.
  2. A day with only grammar answers counts for the streak.
  3. A backup exports as v17 and restores.
  4. After rebuilding the reader, the link still merges.
