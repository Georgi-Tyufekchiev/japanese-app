# Work plan

The one place for status: what is built, what is next, what still needs a look by hand, the releases, and the
decisions behind them.
- Each feature's detail lives in its own doc (`docs/README.md`).
- Designs not built yet are in `docs/later.md`.
- The architecture and rules are in docs/rules.md (essentials in CLAUDE.md).

## 1. How we work

- **One branch, `main`**, in `C:\japanese-app` (KanjiApp and Onigi Reader together; the old `reader` branch's tip is
  the tag `reader-final`). Shared code is changed in place, and KanjiApp never imports from `reader/`.
- **A plan of several steps** is run by a managing Fable session that hands one step at a time to a subagent, with the
  step's model and effort. The manager checks each step and reports; it doesn't build. Independent steps may run in parallel (the learner, 19 November 2026); steps touching the same files run in sequence, and each commits only its own files.
- **A single step** starts with: "Step <X>. Read docs/work-plan.md and the step's doc; work in this folder; follow
  the token rules."
- **Models**: Opus 5.5 for spikes, design docs, security and AI work; Sonnet 5.5 for building to a written design;
  Haiku 5.5 for version bumps and doc lines.
- **Token rules**:
  - search before reading, at most 200 lines per read;
  - short replies;
  - say when the context reaches 500k;
  - name the recommended model and effort when planning.
- **At the end of a step**:
  1. Write how it was built into its feature doc (and take its design out of `docs/later.md`).
  2. Mark it built here.
  3. Add anything left to check by hand to section 4 and to `docs/testing-checklist.md`.
  4. Commit.
- **Checks before every commit**:
  - `npm test` (with the doc citation guard, `scripts/__tests__/docCitations.test.js`), `npm run typecheck`,
    `npx expo lint --max-warnings 0`.
  - Reader work: `npm run reader:test`, `reader:typecheck`, `reader:lint` (from PowerShell; from Git Bash the lower-case
    drive letter makes Vitest fail every file), then `npm run build` in `reader/`.
  - Breakdown changes: `npm run breakdown:eval` not worse (breakdown.md 1).
  - **No agent Chrome runs** (since 18 November 2026): no look tool and no e2e from a session. The learner checks in their
    own Chrome (`npm run e2e` and `npm run look` stay for the learner).
- **Docs**:
  - One place per fact.
  - A citation like `pc-reader.md 6.2` must name a real heading (the guard test fails otherwise), so a section that
    moves gets its citations rewritten.
  - A finished plan becomes its feature's "as built" text; progress logs don't stay in docs.

## 2. Built

**KanjiApp 3.0.0**
- **One look** (3.0, `phone-ui-overhaul.md`, `ui-standard-phone.md`): the dark indigo standard on every screen, sheet and session.
- **Writing**: stroke feedback, introductions before tests, the FSRS writing schedule with stages Starting → Mastered,
  the practice sheet (docs/rules.md 5).
- **Flashcards**: FSRS-6, queues Writing / Kanji / Words, card styles, English → Japanese cards for My words with their own memory,
  workload limits, measured retention (item 7, `fsrs-optimization.md`).
- **Practice**: one shuffled session of six formats (2.17.0, `practice.md`, item 6).
- **Today and Review**: Today answers "what do I do now", Review answers "what can I practise" (queues and one Practice
  row); plus Tricky kanji, Keeps slipping, notes (items 8–9).
- **Lists**: course presets, the Shirabe Jisho import, My words on the Lists page, a search across lists, words from a
  photo (item 10).
- **Words tab** (search and Yours, no browse): conjugation, adverbs, less common words, known words, saved lines and their pages (items 11, 15).
- **Grammar**: refreshers with N level and Minna no Nihongo lesson; Making questions, Connectors, こそあど, counters,
  and Number listening from the counters page (item 12, `number-listening.md`).
- **The lesson page** (2.15.0, built 19 November 2026): a page per Minna no Nihongo lesson with its grammar, words,
  kanji (only those started) and lines, Review these words, Practise writing (`lesson:N`), and the lesson's word table
  from a photo; faster (`getLessonSummary`); the learner's **lesson notes** (`lesson_notes`, merged from a file,
  `lesson-and-speaking.md` 2).
- **Navigation** uses six tabs on the phone and a left column on iPad. Today starts a [guided session](guided-session.md). Find Lists under Words and Tricky kanji under Kanji. See [navigation](navigation-redesign.md) for routes and redirects.
- **Grammar notes and examples** (2.15.0, built 19 November 2026): "Good to know" notes, seven new N5 patterns and the
  learner-aware example choice, items 3 and 3a below; the kana-only `matchImportRows` fix; Restore refuses a file with
  no learner data (`restoreWouldWipe`).
- **The breakdown and the sentence card**, with spoken forms and card rules for spoken lines (`breakdown.md` 1–4, 7.4,
  7.5).
- **Data and devices**: backup v19 with translation decisions (lesson notes from v15, `lesson-and-speaking.md` 2.3), Merge a backup file, safety copies (item 14); iPhone ↔ iPad sync (`sync.md`);
  widgets (`widgets.md`); Pencil detection and text from photos (item 16); the link with Onigi Reader over home Wi-Fi;
  daily results stored and synced.
- **Streamlining** (KanjiApp 2.17.0, built 23 November 2026; the learner's decisions of 22 November): the queues are
  Writing / Kanji / Words (the kanji queue schedules kanji only, a word card only for a word in My words, list words
  join My words, the app adds no words by itself, `scheduledCardSql`); Review settings grouped Writing / Kanji / Words
  + Advanced; the Words tab is search + Yours; Today is the plan, the kanji of the day and two quiet rows; Practice is one
  row, one sheet and one shuffled session (`practice.md`), answers in `practice_log` (backup v16, sync; a practice-only
  day counts for the streak and the journey). The phone's mixed review and `app/garden/` are gone.
- **Cards answered aloud** (in 2.17.0, `speaking.md`): the mic on reading and English → Japanese cards. The rest of
  speaking (Say it, Repeat after me and the Speak page, the speaking test with Talk) was removed in 2.19.0 with its
  Swift (30 November 2026, the learner's choice).
- **Drill fixes** (2.16.4): weakest kanji first, no rare readings (`a7b8c91`), plus the navigation, readings and
  antonym fixes of 22 November.
- **Dictionary data quality** (built 30 November 2026, steps 0-9, item 4): the build gate and quality budgets
  (`validate.js`, `qualityChecks.js`, `goldenWords.json`, `dictInvariants.integration.test.js`, `npm run db:diff`);
  common kana words JMdict marks uncommon; `word_forms` readings by `re_restr`; word class from the corpus (の-adjectives,
  する vs な, `vs-s` stems) with the の-adjective label; verb pairs, expressions in kana and kanji, furigana alignment and
  typed kun readings; JLPT levels on the common homonym, pitch by katakana-folded reading and word class. The
  `.private/audit-*` scripts are superseded by these checks and left in place.
  - Open for the learner: 煎じる / 準じる are now typed kun (KANJIDIC せん.じる); about 110 kana words JMdict does not mark
    common stay `common = 0`; 12 rare kana homonyms keep a level (named by kana in the kanji rows); about 2,150 common
    words have no pitch because Kanjium has no entry for their reading. On the next IPA check 普通, 大変, 反対, 関する,
    いけない and 見える (the `expo.version` bump is the learner's at install time).
- **Tama's journey** and souvenirs (`journey.md`).
- **The design pass** (18 November 2026): text shades and fills at 4.5:1 with guard tests, `Type` / `IconSize` /
  `MaxScale` and the type-scale guard, `Section`, VoiceOver fixes, Today and Review rebuilt around one question each, the
  JLPT rings and box ladder on the Kanji tab, sentence-case section titles, no combo badge.

**Onigi Reader 0.16.2**

Rebuild the extension and update the phone together before syncing. See [sync compatibility](sync.md).
- **The foundation**: one Chrome extension, the database in an offscreen worker, the security baseline (`pc-reader.md` 6,
  10).
- **Study**: Today, Practice, Read and watch, Mined lines, Library (Words, Kanji, Grammar, Lists), Stats, Journey, Daily,
  Data, Settings, Ctrl+K with actions, the practice sheet (pc-reader.md 4.9).
- **The overlay** on YouTube and Netflix:
  - the line, furigana, the popup sized from the line, known words, comprehension %;
  - the transcript at a dragged width, Save to…, saved and mined lines, the line's grammar;
  - the whole sentence across cues, the sense that fits the line, the unread-lines list, grammar met in videos
    (`breakdown.md` 7.6–7.9).
- **Songs**: Apple Music and YouTube songs, LRCLIB, timing tools, the line on the video (pc-reader.md 4.6).
- **More sources**: subtitle files, local video, any page, the text reader, Looked up 3+, MKV subtitles, EPUB, names
  (`pc-sources.md`).
- **The parser**: UniDic second opinion, roles, phrase structure on the card (`breakdown.md` 6).
- **The local AI's translation** and its two checked extras, only on a click (`breakdown.md` 5).
- **The link with KanjiApp**, the PC file and the daily copy to a backup folder (pc-reader.md 5.4, 6.2).
- **Tama's journey map**, stamp book and postcards (`pc-garden.md`); the daily puzzles and Tama's teahouse
  (`daily-games.md`).
- **The redesign** P0–P11 (`pc-redesign.md` 5): the brief's scales and frame with a CSS guard, the grouped rail, Today,
  Practice, Mined lines, the library pages, full-window sessions, Stats' answers, few keys, the overlay's sizes, Netflix's
  see-through drawer, the low pages; `pc-reader.md` 7 rewritten to the brief.
- **The January 2027 pass** (not released yet):
  - YouTube, Netflix and Apple Music run on one shared base, and a new service is one adapter (`pc-reader.md` 6.6);
  - one short key set (`pc-reader.md` 7.5), everything else a click;
  - Breakdown and Mined lines share one sentence view;
  - each phrase's English says what it means on that line, with set phrases, sentence kinds and endings (`breakdown.md` 7);
  - the local AI is told the lines around, and its answers are checked (`breakdown.md` 5).
- **Learning flow and desktop polish** L1–L4, P1–P3, D1–D7 (`pc-next/README.md` As built, January 2027; not released yet):
  Back to the exact line, familiar examples first, a short pattern practice, one frame whose sizes grow with the window,
  every Study page, the text reader and local video laid out anew.

## 3. Next

**Onigi Reader, learning flow and desktop redesign** · [As built](pc-next/README.md#as-built). Next: the learner looks at it in
their own Chrome (`testing-checklist.md`, Onigi Reader, "Learning flow and desktop redesign") and runs `npm run e2e`, then a version bump.
After a week of use: was another example tried, was the way back used, was the difference clear
([plan](pc-next/learning-and-polish.md))? More patterns only then.

In order. Each line names its model and effort.

0. **Check Songs on the installed build.** Open the
   Songs tab (bottom bar, between Words and Review) → Library → Add a song, a video link, then Reels → Play reels. Then Songs → Gap game: the sound mixes with the video (no
   cut-out), wait and replay timing, Listen, the review and end screen, Keep and Undo. Corrections become steps
   (docs/songs.md 11, 12). Next: the "livelier app" rules proposal (docs/songs.md 10). Opus plans, Sonnet builds.

1. **Check lessons and sync on the same build.** Follow
   `testing-checklist.md` and the lesson grammar drill's checks (`grammar-drill.md` Verification). If the lesson notes are
   not on a device yet, merge `kanjiapp-lesson-notes.json` (Settings → Sync & backups → Merge a backup file; the other device
   gets it by sync). Rebuild Onigi Reader 0.16.2 (`npm run reader:build`, ↻ in `chrome://extensions`). Corrections from
   use become one step each (Sonnet · medium); the status badge keeps its digits 1–5.
2. **Speaking**: only cards answered aloud stay (`speaking.md`). The speaking test, Say it, Repeat after me, the Speak
   section and the AI conversation partner (step 3, A1–A6) were dropped on 30 November 2026 (2.19.0). The lesson page
   (`lesson-and-speaking.md`) is built.
3. **Grammar notes**: built 19 November 2026 ("Good to know" on the pattern pages of both apps, 185 notes, each backed
   by the learner's Minna no Nihongo 1–12 summaries or Irodori's Grammar Notes; the register of sources and the
   unsourced proposals are in the learner's `.private/`, never committed; notes in our own words and examples; Irodori
   and Minna no Nihongo credited as references). Seven new N5 patterns (G5); detection false positives fixed (はず,
   ように similes, final ないと, から / まで, という, までに, polite honorific). Left:
   - **Reference pages of 6 December 2026** (Making questions and Connectors expanded; Particles, Giving & receiving, Sentence endings and Verb forms new):
     written from standard textbook knowledge (Irodori, Marugoto, Minna no Nihongo), not yet checked against the
     learner's notes; every new claim is listed in `.private/reference-claims/` for that check (the learner).
   - **Breakdown labels of 8 December 2026** (`breakdown.md` 7.6.3: ちまう, りゃ / や, たろう, ざる / ざるを得ない, the old
     き / う of い-adjectives, め, んだろ): written from standard references (デジタル大辞泉, JMdict), not yet checked
     against the learner's sources; its claims are in `.private/reference-claims/spoken-forms-claims.md` (the learner checks them).
   - **Grammar diagrams of 7 December 2026**: diagrams like Giving & receiving's for こそあど, particles of place,
     how sure / based on what, てくる・ていく, time lines (ところ, 前に・後で・てから, ながら, ている, もう・まだ) and keigo
     (rules.md 8). No new claims: every label restates a refresher or reference-page line, pinned by each diagram's test.
     The titles ("Near and far", "Whose action"…) are names, not claims. Left for the learner: look at them on the phone
     (light, dark, largest text, the sheet) and say which read wrong.
   - **N4 recheck** when the learner reaches N4 and adds their own notes: every N4 note against them, then the waiting
     proposals (Opus · high).
   - Leftover false positives that need the PC's roles: quoted と (難しいと悟った) and present-verb similes (這うように).
   - **Grammar pass of 30 November 2026** (preparing a grammar drill): notes and reference pages re-checked against the
     same two sources (removals and additions in the register, additions marked "added 30 Nov 2026"); seven new patterns
     (superlative, ないで, たらいいですか, お〜になる, お〜する, ていただけませんか, AはBが); detection precision fixed for
     し, のに, と, commands, そうだ, から / まで, ても and others, with missed forms (下さい, ならなかった, ようです,
     はずがない, んだから, 欲しい) found, pinned by the precision cases in `grammar.integration.test.js`; furigana on every
     kanji of the grammar text (`RubyNote`, `stripRuby`; readings from the dictionary breakdown plus the sourced rules
     in `utils/grammarReadings.ts`; `npm run grammar:furigana`, `grammarFurigana.test.ts`). Left: the learner checks the
     context readings (`.private/grammar-furigana-check.md`); levels and four unsourced points wait for the learner's
     notes. The lesson grammar drill is built (KanjiApp 2.21.0, `grammar-drill.md`, the learner's decisions of 30
     November 2026): particles and forms from a lesson page, an offline sentence pool, `practice_log` v24, backup v17.
     Left: the learner's on-device checks (`grammar-drill.md` Verification), and anything they flag in the sample items
     joins the ambiguity fixture.
3a. **Example words and sentences** (reviews in the learner's `.private/`; the learner's decisions of 19 November 2026:
   words show their own level, card backs rotate, word pages show 5, proverbs tagged, casual commands kept at −5, the
   three close-reading grammar notes kept). Built: sentences keyed on their own Tanaka id; a kanji's words by
   `learn_rank` per reading with the learner's words leading the cue and card back; merged reading rows with "Also
   read"; a speak button on each word; the `matchReading` fixes; Waller's word levels (`vocab_jlpt`) on screen and in
   the Words-tab filter; new word cards on `learn_rank` (行く 来る 見る…); the sentence score in the ETL (`quality`,
   `flags`, 12 sentences per N5–N4 word; E1). All in dictionary schema 9. Built 19 November 2026, E2–E4:
   the shared learner-aware choice (`example-sentences.md` 5: `utils/exampleRanking.ts`, `services/db/examples.ts`) on
   every example call site, the word page with furigana, 5 sentences and "More examples", the "proverb" tag, the cloze
   drill, the daily games' ordering and flags, the Narabekae pools regenerated, and both example docs as built.
   Next, in order:
   1. Built 19 November 2026: the parser evals that sample sentences by id re-baselined on the PC with `morph.db`, old
      and new dict.db in one step (`example-sentences.md` 4.2). `card-parse`, `grammar-flips` and `questions` give the
      new baselines (the differences are the sample; `breakdown:eval` unchanged); `ai-prompt` waits for Ollama.
   2. Each build bumps `app.json` and `package.json` together; the learner builds the IPA (item 1).
   3. The switch to the current **Tatoeba** export (CC BY 2.0 FR), as its own release: an Opus spike (keep the Japanese
      index so `usage`, `word_bigrams` and the `breakdown:eval` sample stay comparable; Tatoeba's proverb tag,
      native-speaker owners and reviews as extra score signals; the bigger grammar pool decided then), then Sonnet.
3b. **Database performance** (`db-performance.md`): D0–D5 built 19 November 2026. Statements on the seed: Today 39 →
   16, Journey 42 → 17, the flashcard replay 10,952 → 9, the writing replay 3,605 → 7, an import 74,387 → 43; held by
   `dbBudget.integration.test.js`, timings from `npm run db:bench`. Left: D6, the optional spikes on the device
   (Opus · medium, each needs a build installed by the learner, so it waits for an installed build); then the doc's lasting rules move into docs/rules.md
   constraint 2 and the doc is deleted.
4. **More sources for Onigi Reader** (`later.md` 5, one at a time):
   1. V12s's two checks in the learner's Chrome (Opus · medium, `v12s`; now also the first real try of the built
      YouTube clips, `later.md` 5.1);
   2. V12 audio clips: built 19 November 2026 for YouTube and the local video page (`pc-sources.md` V12; ▶ in Study and
      the overlay; the backup folder carries the clips). Left, after the checks: Netflix and Crunchyroll by `tabCapture`
      (`later.md` 5.1; Sonnet · high);
   3. V13s a Firefox build (Opus · medium, `v13s`);
   4. V1 the Crunchyroll + Jimaku spike with the learner present (Opus · high, `v1`);
   5. V4 the Jimaku client and V5 the Crunchyroll adapter (Sonnet · high, `v4`, `v5`).
5. **Recurring**: optimize FSRS at about 1,000 reviews per kind, then every 1–2 months (`fsrs-optimization.md`). Review
   settings says "ready to optimize".
6. **Small, any time**:
   - Built: saved lines from a web page or a text show no time and link their `http(s)` address (`utils/savedLines.ts`:
     `hasLineTime`, `savedLineUrl`; every screen uses them). A Crunchyroll moment link if wanted (not built).
   - Daily: the kanji's writing stage beside each word of the after-game list (`daily-games.md` 5).
   - Daily: the learner reads Narabekae's month preview (`npm run daily:preview -- narabekae <level> 30`).
   - Daily: the teahouse sprites, painted by the learner (`daily-games.md` 6.1).
   - Journey: Tama's walk is a position, not a movement; station names on the map show only for the selected one.
   - Lyrics: a listening check of about 20 songs (YouTube captions vs LRCLIB, matching, timing), spike S7, if wanted.
   - Two old overlay notes ("romaji on its own faint line", "a dark transcript panel following the page theme") need a
     fresh screenshot from the learner.
6a. **Breakdown audit fixes** (three audits, 16 December 2026; a manager plans, Sonnet builds, Haiku searches; one
   step at a time, one check cycle per step). The audits found about 455 tests that pin one example line against about 105
   that test a rule; 13 of 25 deliberate breakages of the spoken-form conditions went uncaught; of 102 real cards 47 were
   right, 22 partly wrong, 33 wrong (the errors are in which word is picked: そうやったんや → やる, オカン → 悪寒,
   宿題はすんだ → はす + んだ; "(particle left out)" is false about 40 of 66 times); the breakdown is about 1.7× slower
   than on 30 November (deinflection runs twice per stretch). In order, all done and committed, nothing pushed (details:
   `breakdown.md` 7.4.2):
   1. Done. Kansai やった, オカン / オトン, kana homograph weights; held-out readings check 4 → 7 of 34 (now contaminated);
      とった → 摂る still wrong, needs context.
   2. Done. Spoken-form conditions as data (`utils/spokenForms.ts`): 84 conditions, 95 tests; source mutation pass 340 of
      345 caught.
   3. Done. Card labels: "(particle left out)" 783 → 32 of 2,067 phrases, and the "was" label for a past copula; furigana
      on `grammar.ts` 56, 165, 166, and the furigana check no longer excuses ヶ and 時間.
   4. Done. Unread figures: a no-word count beside unread. Show 2: 249 of 435 lines have no word, 46 unread and 203
      labelled only.
   5. Done. CI `checks.yml` runs `npm test`, typecheck and lint; crossword grids regenerated for the 8 December
      dictionary; `npm run breakdown:snapshot` / `breakdown:diff` to compare a rebuild.
   6. Done. `deinflect` calls per 400 lines 127,401 → 52,964, 2.02 → 1.71 s.
   7. Done. `rules.md` item 13 is rules again; the detail is in `breakdown.md` 7.4.2.
   Left, for the learner or a next step:
   - the learner checks the readings 霞ヶ関 かすみがせき and 三ヶ所 さんかしょ;
   - the grammar claims of the audit (`.private/reference-claims/`);
   - とった / 摂る;
   - the 5 surviving source mutants (3 scoring constants on the ending piece, 1 equivalent, 1 `unread && overlaps` filter);
   - the card's "set expression" on について / ように and かもしれない says nothing useful (needs reviewed wording); its other wrong
     labels were fixed on 23 December 2026 (breakdown.md, "Card label");
   - only Tatoeba lines were sampled for labels, not subtitle cards;
   - a fresh clean held-out set for readings (the header of `readings.eval.js` does not yet say the set is contaminated);
   - a version bump (KanjiApp and Onigi Reader) when the learner pushes; nothing is pushed.
7. **Ultra reviews** (`/code-review ultra`, started by the learner): the order across areas is the learner's to set.
8. **Later, designed** (`later.md`):
   - Tama and Yuki in the Dynamic Island (1);
   - the Japanese house (2);
   - more roads (3);
   - daily games on the phone (4).
9. **Later, not designed**:
   - onomatopoeia as a Words-tab kind;
   - keigo when the course reaches N3 (the conjugation engine needs the honorific table);
   - English → Japanese follow-ups: production cards in mixed review (existing cards only, the sibling rule kept),
     more-new, a "read but not said" badge, a separate optimizer set at about 1,000 production reviews;
   - the parser's grammar points of `breakdown.md` 6.7, once new data (a bunsetsu treebank, spoken data) exists;
   - a lesson view in Onigi Reader's Study (the lesson's words, notes sentences and grammar on the wide screen); the
     learner keeps it on the phone for now.

### After the redesign

- [x] **Batch 1 · corrections** (24 December 2026): the twelve points of Codex's review, each with what was found
  (`phone-ui-overhaul.md` 8).
- [x] **Batch 2 · Japanese accuracy in Reels and breakdowns** (24 December 2026, the learner's top priority): the root causes behind seven
  wrong beginner sentences, six hand-written test sets, no graded question on an unsure meaning, imported songs made again
  ([japanese-quality.md](japanese-quality.md)). **Open:** a fluent reader has not checked the expected answers and the tables; the owner's next
  dictionary build needs `npm run tatoeba:link` first (link rules 8).
- [x] **Batch 3 · what may be graded** (24 December 2026; batches A and B of [local-japanese-quality.md](local-japanese-quality.md)): one policy for every
  exercise (`utils/learningEvidence.ts`), a report of wrong keys and coverage against 3.0, the audit's three wrong answers fixed as kinds of error
  ([japanese-quality.md](japanese-quality.md), section 5). Codex's review of it (25 December): 20 wrong answers on negatives and kana, fixed the same way. **Open:** a fluent reader for the labels; batches C to F (the PC's local AI and its transfer) are for Codex.
- [x] **Saved lines**: one row per line with every word it was saved for; **Open in Reels** on a song's line.

### N5 Reels

- **Q1b** — Reels keeps machine English out of word meaning selection. The translation tests check the accepted choice with EN on and off.
- **Q1a + Q2a** — Done. The words around いる, かける, かかる and ある say which word they are; a word they leave open is shown but never asked, logged or brought back (docs/songs.md 11.11). お金がいる: "to exist" was marked right → 要る "to be needed". The 40 invented lines over 20 seeds ask no wrong word and more questions than before (80 → 97).
- **Q2b + Q2c** — Done. あめ, 段々, かぎ, かく, あれ, あと; dates, minutes, 後 / 前 / 目 and how a number and its counter are read. 駅まで十分かかる: "sufficient" → じゅっぷん "ten minutes".
- **Q2d** — Done. An open word asks "Which word?" in the word panel and saves the one chosen; a double tap opens the panel, Save all leaves it out.
- **Checked on the learner's songs** — all 6,372 words of the 74 songs before and after: 7 lines changed, none for the worse, 2 words left open. Known and not fixed (cut wrongly by the breakdown itself): このままいれたら, あとは任せた, このままいる.
- **U1** — Done. A failed load says so and has Try again (it said "No songs yet"), in the gap game too; EN is lit only where the line has English (docs/songs.md 11.12).
- **D1** — Done. `node scripts/auditN5.js` screens the N5 words and their example links read-only (`--full`, `--json`), and keeps the verdicts in `scripts/auditN5/reviewed.json`. The linguistic review found **65 wrong pairs** in the bundled dictionary (コーヒーは|いやな under はい "yes", お風呂は|きれ|い under 切る, 風邪でつらい under からい "spicy"), 46 valid variants and 2 unresolved. Read by hand: about 500 links whose word is written like another or which today's breakdown reads otherwise. The other 7,200 were only screened. The rebuilt dictionary carries none of the 65. Two causes: the Tanaka index leaves a spelling with two readings open, and the lines linked by the phone's breakdown were linked before its later corrections.
- **D2** — Done. Checked against the five real pages: every N5 and N4 row finds its word, 99 words changed level (docs/example-words.md 4.2). 勉強, 散歩, 掃除, 練習, おじさん and others move up to N5; 69 reviewed rows are pinned in `scripts/etl/data/tanosReviewed.json`.
- **D3** — Done. Run over every bundled link it leaves 0 of the 65 wrong pairs and changes no valid variant. The links of the newer lines are made by the phone's corrected breakdown, so `npm run tatoeba:link` runs before `npm run db:build` when the breakdown changes.
- **V1** — The previous 82.6 MB build cleared the original 65 rejected pairs, increased the sentence count from 74,665 to 78,159, changed 99 levels and regenerated crosswords, sentence order and the grammar drill pool. The 74 songs and 2,960 sampled sentences retained their breakdowns. The full breakdown snapshot needed unavailable cached sources. Those results predate D4a, D5 and D6. The installed upgrade is still unverified.
- **U2** — Built. Add albums opens the picker when albums are available. Add a song remains available independently. Each cue stops on completion or after three displays. Verify on fresh and returning profiles.
- **D4a** — [Rebuild 33248dc](n5-link-review.md) cleared all 103 known pairs. Review found five newly selected examples to exclude (the fifth, 三 in 三十分, on a second reading). Lookup filters them, but the raw database still contains them. Keep D4a open until the next owner build clears the expanded audit.
- **Derived files** — Crosswords and the grammar drill pool are made from `33248dc` (24 December 2026). The pool lost 16 sentences the dictionary no longer has, gained 17 (each read), and kept the rest unchanged. Sentence order is still from the earlier build: remaking it needs the parser data on the owner's PC (`npm run daily:narabekae -- --analysis 2.1.2`). Four of its 4,879 sentences are no longer in the dictionary; they carry their own text and still play.

- **D4b and D4c** — [Five links checked](n5-link-review.md), three valid and two unresolved. Use `scripts/diffN5Links.js` to compare audit reports after a rebuild.
- **P1** — All three [reported cases](reels-next.md) have song regression tests. Format 8 refreshed old imports.
- **Word meanings in Reels, second reading** — Done. All 1,325 word meanings of the 74 songs read again on the new dictionary; 73 corrected, on 117 lines (docs/songs.md 11.10). Format 9 refreshes old imports. The owner's next build needs `npm run tatoeba:link` (link rules 5 since 24 Dec 2026). Known and not fixed: 君の声開くと, a typo in the lyrics file for 聞く.
- **D4b word review** — [27 flags across 26 IDs](n5-word-review.md) checked. D5 settled all of them.
- **Q3** — Done. One test runs a song from its import to a graded answer, a saved word and a reopened app on a real database ([regression checks](reels-next.md#q3)). It led to two fixes: Save all leaves out every word in doubt, and the Words sheet lists the word chosen on an open line with that line.
- **Next** — [Roadmap](reels-roadmap.md). V1 baseline capture, U2 and P2 can start on separate phone profiles. Only the V1 upgrade check depends on the D4a candidate passing.
- **D5** — Done. All 27 word flags have their own row on the N5 source page, so no level changes; `scripts/auditN5/reviewedWords.json` keeps the verdicts and the audit reports only new ones. Found on the way: わたくし had five examples that read わたし, and 零時半 stood under ゼロ. Both are rejected now and move at the rebuild. 零 (れい) keeps no example.
- **D6** — Done. Read all 1,491 example links of the N5 words that share their kanji with another word, and 118 suspicious ones of all common words: 96 were wrong (生 "raw" with 生徒, 実 "fruit" with 実は, 一月 "one month" with January) and are rejected ([review](n5-link-review.md)). The audit checks this from now on (`link-read-otherwise`). They move to the right word at the owner's rebuild.
- **P2, desktop half** — Done. After an update the first open is almost all line breakdown and grows with the number of lines (74 songs: 7.1 of 7.3 s here); later opens have no single slow stage ([figures](reels-phone-plan.md)). Phone times are still needed before any change.
- **U3B, Easier first** — Built from `f50b0de` at the learner's request ("start on some of them"), before any recorded friction (docs/songs.md 15). On the learner's 74 songs, with the N5 words as known, the shares run from 0 to 55% (median 31%), so the order does tell songs apart. The row leaves out the count of doubtful words, to keep it one line. **Open:** the phone, and whether the top songs feel easier. Remove it if they don't.
- **U3C, Reels without questions** — Built from `f50b0de` at the learner's request, before any recorded friction (docs/songs.md 13.11). **Open:** the phone, and backgrounding the app while listening.
- **The learner's notes on the build of 23 Dec** — Done (24 Dec 2026). The breakdown draws every phrase the same way, with a label for each particle and ending (docs/songs.md 11.10); every line of the 74 songs was read and what was wrong is fixed and pinned; every clip plays at full volume; how often a word was met is counted but no longer shown (13.10); a song nobody has translated gets Apple's English ✦ by itself (14); the gap game sings a solved line again and plays on, and points, combo and rank are gone (12.6). **Open:** the phone, above all whether a question's clip is still quiet: the cause could not be reproduced here.
- **Offline Japanese, Batch C** — Done (25 December 2026). Onigi Reader prepares a song's missing English on this PC, with Stop and Resume, and keeps it (`batch-c-song-translation.md`). Checked in the learner's Chrome on two real songs. **Open:** the same song with Ollama closed.
- **Offline Japanese, Batch D** — Built (25 December 2026). Save for phone on the PC, Open a PC file in a song's Translation sheet on the phone (`songs.md` 16). Tried on the phone with one song. **Open:** flight mode, a file for another song, Remove (`testing-checklist.md`).
- **Add a song by YouTube link** — Built (25 December 2026) at the learner's request: the phone takes the same lyrics as the PC (`songs.md` 17). **Open:** the phone.
- **Offline Japanese, Batch E** — Built (25 December 2026). Translate on the PC in a song's Translation sheet: the phone asks over the home link, the PC translates and frees the model, the phone shows how far it is (`songs.md` 18). **Open:** the phone with a real PC (testing-checklist).
- **Stats: In your songs, Most met, In practice** — Built (25 December 2026): what the learner meets most in their songs and whether they know it, and what they miss in practice ([stats.md](stats.md)). **Open:** the phone, and how long the first count of a big library takes there.
- **AI explanations and Saved lines** — Built (25 December 2026) at the learner's request: Explain a line with their own ChatGPT or Claude key under a hard spending limit, kept for offline; Ask buttons; Prepare songs; Saved lines in folding sections with search ([ai-explanations.md](ai-explanations.md)). Made simpler the same day from the learner's screenshots: one breakdown, Like, Pause in the gap game (`songs.md` 12.7, 19). Then the explanation became a short lesson with follow-ups instead of a reason for each particle; after the learner's first tries it became shorter, with furigana, the line around it when it speaks of one, and a wording they can change in the app, and Liked became a library apart from Saved lines. **Open:** the phone (testing-checklist), whether the new prompt teaches well, a first request to Claude.
- **Own videos in Reels** — Built (26 December 2026) at the learner's request: hold Settings → Problem log, choose a song, add a video from Photos or a YouTube link; free its space again; the app's clips can be turned off (`songs.md` 20). Adds `expo-video`. **Open:** the phone, above all the song's sound beside a playing file.
- **Gap game: line before, line after, Pause** — Built (26 December 2026) at the learner's request, instead of the past lines behind Pause (`songs.md` 12.7). **Open:** the phone.
- **Freezes** — 25 December 2026: the first game or Reels after a build with a new dictionary made every song again in one go (13 s on the PC, longer on the phone); now one at a time. Settings → Problem log records freezes, crashes, errors and slow database calls. 27 December: Reels froze for good on the phone. The likely cause (reproduced in a test, not seen on the phone): a fan clip at its end was sent back to its start again and again, because the page answers a jump with the time from before it; now one jump, and the log names the reel. **Open:** no freeze after a long stay on one reel.
- **U3** — Choose one of the [four experiment plans](reels-roadmap.md) after phone feedback. Options cover bookmarks, song selection, listening-only sessions and speaking practice.

## 4. Not yet checked by hand

The items are in `docs/testing-checklist.md`; this is what has never been seen at all.

- **KanjiApp on the phone**:
  - an English → Japanese practice round;
  - Making questions and Connectors, and the lessons proposed for `qword-ka` (13), `qword-mo` (6) and `no-question` (20)
    against the book;
  - "Starting" and no "Box" anywhere, "Kanji come from" on Review, the filled buttons after `onSolid`, a song's saved line
    opening its Apple Music link;
  - lists and words from a photo;
  - the lesson page (`testing-checklist.md`, Lesson page);
- **Sources**:
  - subtitle files on real sites (V2: the drop, the keys and the 鬼 menu);
  - local video (V3: the folder chooser, the next episode, the codec notice);
  - MKV on a real multi-GB file (V9, speed not measured);
  - any page (V6: Chrome's permission prompt);
  - the text reader with a dropped `.txt` (V7);
  - EPUB with a real book (V10).
- **Daily**: a month of Narabekae at each level, and playing it with a pen.
- **The PC file and the backup folder**: the real `showDirectoryPicker`, a folder on another drive, "Allow the backup
  folder" after a Chrome restart, removing and re-adding the extension.
- **The January 2027 pass**: the shared overlay on the real YouTube, Netflix and Apple Music (`testing-checklist.md`, One
  interface on every site); the new wording of grammar labels and phrase English against the learner's sources.
- **The redesign's P0**: a song played in Apple Music showing its title in Stats, and the focus ring on a button inside a
  word's popup on a video.

## 5. Releases

| Release | Contents | State |
|---|---|---|
| KanjiApp 2.13.0 | English → Japanese practice, Making questions, Connectors | installed |
| KanjiApp 2.14.0 | "Starting" and no "Box N", the garden removed, spoken forms and card rules (Q7, Q8), lists search, words from a photo, the design pass | installed 19 November 2026 |
| KanjiApp 2.15.0 | the lesson page and lesson notes (backup v15), grammar notes and patterns, the example-word and sentence work, the kana-only import fix, the Restore guard, the navigation redesign (Lessons tab, Settings gear, Lists under Words, Tricky kanji on Kanji, the iPad column) | built |
| KanjiApp 2.15.1 | polish from the review of the 2.15.0 screens: Today no longer jumps when the lesson loads, ‹ › on the Lessons hub and the lesson page step in place, a 220 pt iPad column, aligned pattern rows and 44 pt links, a taller notes-example target, Tricky kanji on Kanji as Today's quiet row, a header-button inset and press state for the gear, "Yours" on Words; Restore takes its safety copy only after the file is accepted | built |
| KanjiApp 2.16.4 | the fixes of 22 November 2026: navigation, ☰ on iPad, readings on screen, 大, antonyms, drills (weakest first, no rare readings) | built |
| KanjiApp 2.17.0 | the streamlining (three queues, Words search + Yours, a lean Today, one Practice session, `practice_log`, backup v16) and speaking step 2 (Say it, cards aloud, Repeat after me; all but the cards aloud removed in 2.19.0) | built |
| KanjiApp 2.18.0 | sessions count cards, not steps; easier card examples; a compact Lessons tab and the lesson page in four parts; the breakdown weighs kana matches by how the corpus writes a word; the kanji of the day rotates through a shuffled pool; dictionary quality checks, の-adjectives and word-class fixes (30 November 2026) | built |
| KanjiApp 2.19.0 | speaking reduced to cards answered aloud: the Speak section, Repeat after me, Say it and the speaking test removed, with their Swift (recording, rendering, Foundation Models) | built |
| KanjiApp 2.20.0 | a grammar line on word cards (よく / たくさん / 分かる, and every word a pattern names), the refresher a tap away | built |
| KanjiApp 2.21.0 | the lesson grammar drill (Practise grammar on the lesson page, `practice_log` v24, backup v17), noun and adjective forms everywhere (word page, list review Forms, flashcard voice), "Review these words" in sage | built |
| KanjiApp 2.21.1 | audit fixes: AI English in grammar examples marked ✦ (phone and PC), practice screen no longer spins on a missing kanji, VoiceOver announces feedback, note Save on the first tap, deletes and their tombstones in one transaction | built, to install; rebuild Onigi Reader |
| KanjiApp 2.22.0 | reference pages: Making questions and Connectors expanded (か / も / でも table, Answering, endings by job, Which one? tables, new starters); new Particles, Giving & receiving, Sentence endings and Verb forms pages (your own verb); each item shows its lesson, dimmed past yours; the breakdown links question words and starters to their page; Counters & numbers expanded | built, to install; rebuild Onigi Reader |
| KanjiApp 2.23.0 | Number listening: Listen on Counters & numbers (numbers, prices, times, whole dates, counters, how long; typed on a keypad; nothing logged) | built, to install; rebuild Onigi Reader |
| KanjiApp 2.24.1 | Number listening: each part said on its own, a pause apart (longer and slower on Slower); Listen is a card at the top of Counters & numbers; the kinds are tiles with an example | built, to install; rebuild Onigi Reader |
| KanjiApp 2.24.0 | grammar diagrams on pattern pages and sheets, and on the こそあど, Particles and Sentence endings pages; は and へ are said わ and え on Particles | built, to install; rebuild Onigi Reader |
| KanjiApp 2.25.0 | Stats page in the side panel: keeping up (study calendar), next 14 days, is it sticking, where it slips | built |
| KanjiApp 2.26.0 | Kanji tab and kanji page polish: JLPT levels in a cool ramp (no green, teal or red, so a level never looks like a box or a miss), the boxes as bars by count, no repeated totals, an All kanji heading, readings without KANJIDIC's dot, no list bookmarks on cards, the hero's readings jump to their words, the known toggle an empty circle until known, the header's kanji once the glyph scrolls away | to build |
| KanjiApp 2.27.0 | Songs: Words → Songs (LRCLIB search, video link), lyric reels (video, karaoke, tap or double-tap to save into My words + the song's list + saved lines, quizzes, Remember, pips), Settings → Video test | built, to install |
| KanjiApp 2.28.0 | Songs: the gap game (Read, Meaning, Listen, Mix over the video or as text; score, combo, Fever, Echo; quick review, rank and seal, best, Readable before → after; Keep / Keep all with Undo; quiet sounds); Reels round 2 (card memory across sessions, quizzes that teach, Remember as a quiz); line translations from LyricsTranslate / Color Coded Lyrics or pasted; Add TWICE albums (5 Japanese albums, 50 songs) and paste a list | built, to install |
| KanjiApp 2.28.1 | Songs: video plays (Local is the default; Try all in Video test), no-video songs and failed videos fall back to text; the Songs tab (Reels, Gap game, Library); Apple machine translation ✦ as the backup; UI polish | installed 21 Dec |
| KanjiApp 2.28.2 | Songs fixes from the 2.28.1 screenshots: Reels cards clip their poster (the next card hid the line and the choices), poster while paused, YouTube captions off; gap game: our cover over a stopped video, glosses no longer overlap, the judgement pops over the video, nothing restarts the video while paused; TWICE instead of "Twice (25)"; Play reels card padding | built, to install |
| KanjiApp 2.29.0 | Sentence of the day and Lyric of the day: two new widgets (Home Screen small/medium, Lock Screen) and an "Of the day" card on Today (furigana, tap a word, Hear); the lyric opens Reels on its line | built, to install |
| KanjiApp 2.29.0, build 69 | Songs, from the learner's screenshots of 22 Dec: Reels looks like a reel (album covers as pictures, no dimmed video, looping clips, a word panel, Settings; docs/songs.md 11.6); songs without a video are read aloud; the starter list's own translation pages are read first; timing from a line on, set by tapping the line heard; cards are whole phrases, not cut-off or English lines (11.7); songs whose music video was another cut play the album recording, and a clip that may be out of sync is never played; the video as a sharp full-width band, breakdown and grammar under a line, clips that stop before the next line (11.8); the gap game with Build the line and Line meaning, going on from before the next line (12.5); Today's sentence and lyric drawn alike with furigana and English; MISAMO's three albums; songs by album with a search in all three tabs (15); fancams behind the TWICE and MISAMO songs that have only a cover (11.9); a breakdown that shows how a line fits together, a calmer card and quiz, bigger tap areas (11.10); one gap game, Mix; Find translations on the Reels tab | to version and install; then Songs → Library → Add albums, and Find translations |
| KanjiApp 2.30.0 | Songs taught better: Reels in small loops, words usually in kana asked in kana, Play the line on a card (also in 2.29.0 build 70), In your songs on the lesson page, songs count for the streak (`practice_log` v25, backup v18), English a moment later, no Meaning gaps (songs.md 13.5-13.9) | to build |
| KanjiApp 3.0.0 | The whole phone app in one visual standard (dark): shared headers, rows, buttons, tabs and sheets; Lessons and Reference rebuilt; one question layout in every drill, writing and flashcards; readable pages on the iPad; VoiceOver names, still layouts and safer removals from three design reviews; no change to scheduling, data or the reader (`phone-ui-overhaul.md` 7) | to build |
| Onigi Reader 0.8.0 | everything up to V10, the Numbers quiz gone, the PC file, one branch | 9 November 2026 |
| Onigi Reader 0.9.0 | Narabekae | 13 November 2026 |
| Onigi Reader 0.10.0 | the redesign, Q9–Q12, the AI only on a click | 19 November 2026 |
| Onigi Reader 0.11.0 | backup v15 (lesson notes) and the link / sync format that carries it | built |
| Onigi Reader 0.12.0 | the Data page credits Tatoeba for example sentences and Tanaka for word counts | 20 November 2026; built |
| Onigi Reader 0.12.1 | audit fixes: switching the overlay off stops a read in progress, a late AI answer only lands on its own line, Shift retries after a failed message, the breakdown cache retries a failed open, no leaked port, "1 day" singulars, small coloured text in the `*-text` shades | built, to rebuild |
| Onigi Reader 0.13.0 | the same reference pages and lesson labels as KanjiApp 2.22.0; a word card links question words and starters to their page | built, to rebuild |
| Onigi Reader 0.14.0 | Number listening, as KanjiApp 2.23.0 | built, to rebuild |
| Onigi Reader 0.15.1 | Number listening said part by part, as KanjiApp 2.24.1 | built, to rebuild |
| Onigi Reader 0.15.0 | the same grammar diagrams as KanjiApp 2.24.0 | built, to rebuild |
| Onigi Reader 0.16.0 | the JLPT colours of KanjiApp 2.26.0 (N4 chips now white text, N5 dark ink) | to rebuild |

To release:
- **Onigi Reader**: bump `reader/package.json`.
- **KanjiApp**: bump `app.json` and `package.json` together, then run the IPA workflow and sideload (`ios-sideload.md`).

## 6. Known limits

- The breakdown splits all-kana sentences less reliably (no kanji to anchor words), and on the phone names come out as
  unknown. Onigi Reader has the parser and the names dictionary (`breakdown.md` 6, `pc-sources.md` V11).
- `services/db/queries.ts` (about 1,100 lines) should be split by area when it is next touched.
- `assets/dict.db` (83 MB) is committed on every rebuild and grows the git history, and GitHub refuses a file over
  100 MB. `db:build` warns from 95 MB; Git LFS or
  building it in CI would fix both.
- Nothing is measured on the device yet: the speed of a 30-line breakdown, the first-launch dictionary copy. The
  database's hot paths are measured on the PC only (`db-performance.md` 1).
- Sideloading problems seen so far are in `ios-sideload.md`, Troubleshooting.

## 7. Decisions

- **The iPhone app stays React Native + Expo (TypeScript)**, developed on Windows and used as the installed, sideloaded
  app; Expo Go is not used. The unsigned IPA is built by GitHub Actions on a cloud Mac, so no Mac is needed. Swift would
  add PencilKit, Vision and widgets, but needs a Mac and would lock the core logic to Apple devices; the installed app
  gets those through small native modules (docs/rules.md 1).
- **The PC gets one Chrome extension, Onigi Reader**, holding the overlay and its own pages (Study, the player, the text
  reader); no website or PWA (pc-reader.md D1). The phone keeps the native app.
- **No ML in the breakdown**: every split is scored against the dictionary and conjugations are undone by rules. Onigi
  Reader adds a learned linear parser, still data on the device with no neural net or server (`breakdown.md` 6). The only
  AI is optional, local, on the PC, and only translates.
- **No server, no account, no paid services.** All learner data lives in `user.db` on each device. Devices merge backups,
  sync over Multipeer, and the PC links over home Wi-Fi, with no pairing or encryption (the learner's choice of 2 November
  2026).
- **One branch** (9 November 2026). Old spikes are in git history (commit `308d95f`).
- **The learner's naming and content choices**:
  - box 1 is "Starting", and the UI never says "Box N";
  - "Tricky kanji" and "Keeps slipping" stay as they are;
  - no Numbers quiz in either app; grammar is reminders, drilled only from a lesson page or the guided session on Today (the lesson grammar drill,
    30 November 2026); numbers drilled only by ear, from Counters & numbers, nothing logged (Number listening,
    7 December 2026);
  - daily games on the PC only for now;
  - Prime Video and Disney+ dropped as sources;
  - no coins, shops or plants (13 November 2026);
  - speaking is only cards answered aloud: no Speak section, Say it, Repeat after me or conversation partner
    (30 November 2026).
- **Design**:
  - on the phone, Reveal and Pass / Fail stay below the canvas (18 November 2026);
  - on the PC, the brief of `pc-redesign.md` 2: a quiet desk tool, one question per page, few keys, dark first.
