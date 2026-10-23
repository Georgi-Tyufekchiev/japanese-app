# Project Overview: KanjiApp (Personal iOS Learning App)

## Environment & Target Runtime
- Platform: iOS via Expo Go on physical iPhone.
- Host OS: Windows PC (Node.js, VS Code).
- Framework: React Native with Expo (strict Managed Workflow — zero custom native modules).
- Navigation: Expo Router v3+ (file-based navigation under `app/`).
- Database: `expo-sqlite` (modern async API with FTS5 search enabled).
- Audio: `expo-speech` with language code `ja-JP`.
- Canvas & Vectors: `react-native-svg` (rendering KanjiVG paths, animated stroke player, and drawing canvas).
- Haptics: `expo-haptics` (light, medium, success/warning feedback on taps and reviews).
- Gestures & Stylus: the React Native responder system (View responder props, which `PanResponder` wraps) for touch / Apple Pencil, with soft palm rejection. Expo Go ships with W3C pointer events off, so JS cannot tell a Pencil from a finger; the palm guard is heuristic (`utils/ink.ts`).
- State Management: `zustand`.
- Language: TypeScript (strict mode enabled).

## Hard Architecture Constraints
1. Expo Go Compliance: No native modules or `expo prebuild`. Must run inside standard Expo Go.
2. Bundled DB Setup (two databases, one connection):
   - Configure `metro.config.js` to add `'db'` to `resolver.assetExts`.
   - `assets/dict.db` is read-only reference data built by the ETL. On launch, if `SQLite/dict.db` is missing or `SQLite/dict.version` differs from `assets/dict-version.json`, copy it from assets via `expo-asset`. Never store user data in it.
   - Transactions go through `runInTransactionAsync` (`services/db/transaction.ts`), never expo-sqlite's `withExclusiveTransactionAsync`: that opens a second connection without `dict` attached ("no such table: kanji").
   - `SQLite/user.db` holds all learner data (writing_progress, srs_cards, review_log, custom_sentences, custom_lists, kanji_list_items, settings, kanji_notes, word_notes, breakdown_history). It is created and migrated by the app (`services/db/userSchema.ts`, append-only migrations) and never overwritten. `dict.db` is ATTACHed as `dict`.
   - Kanji ids are Unicode code points; word ids are `JMdict ent_seq * 100 + spelling index` (99 for a kana-only word). Both are stable across dictionary rebuilds, so user data references them without foreign keys.
3. Windows Compatibility:
   - Normalize all line endings (`\r\n` -> `\n`) in all scripts and SVG path strings.
   - Use cross-platform path handling (`path.join` / `path.resolve`).
4. Full Data Pipeline (No Mock Data):
   - `npm run db:build` runs `scripts/seed-kanji.js` (modules in `scripts/etl/`, tests in `scripts/etl/__tests__/`) to build `assets/dict.db` + `assets/dict-version.json` from KANJIDIC2, KanjiVG, JMdict, JmdictFurigana, the Tanaka corpus, kanji-data (JLPT N5-N1), UnicodeData.txt (Kangxi radical names), the Japanese WordNet and CILI (English definitions). Downloads are cached in `.etl-cache/`.
   - Joyo Kanji (2,136) + Jinmeiyo Kanji with: literal, stroke count, JLPT, grade, Onyomi, Kunyomi, meanings, ordered KanjiVG SVG paths, stroke types and start points, radical number/name and the KanjiVG component tree (radical/phonetic marked).
   - `words` (common JMdict vocabulary with senses and furigana segments, plus every common word without a common kanji spelling as a kana-only word: する, いる, とても, この, テレビ; grammar pieces like そう get no conjugation class, so the Words tab leaves them out) + `word_kanji` binds each kanji in a word to the reading it takes there. Kana-only words have no `word_kanji` rows, so flashcards and drills never pick them. `words.conjugation` is the JMdict code that decides how a word conjugates (v5k, v1, vk, vs-i, adj-i, adj-na, vs for nouns + する ...); `words.usage` counts the word's occurrences in the Tanaka corpus (kana-only words are found there under their kanji spelling, いる as 居る).
   - `verb_pairs`: intransitive / transitive pairs written with the same kanji (開く ↔ 開ける), matched on regular reading endings in Kunrei romaji (`scripts/etl/verbPairs.js`).
   - `sentences` + `sentence_words` link example sentences to words, with the surface form for cloze drills.
   - `word_meanings` + `word_relations`: synonyms and direct antonyms of verbs and adjectives, grouped by WordNet meaning (`scripts/etl/wordnet.js`). Every kanji spelling of a WordNet entry is indexed (its lemma is sometimes a rare spelling: 捷い for 早い), antonyms are made mutual, and meanings are ranked by agreement with the word's JMdict senses, keeping one with an opposite when there is one; spellings whose WordNet reading differs are skipped. Shown on the word sheet ("Similar & opposite") and, per kanji, on the kanji page ("Similar & opposite words", plus a ≈↔ mark in "Readings in words"). Experimental: remove if the quality isn't good enough.
   - Lookalike Matrix scores shared components, stroke-shape sequences, phonetic and radical.
   - FTS5 tables `kanji_fts` and `words_fts`; search accepts kanji, kana, romaji and English.
   - Bumping the dictionary schema requires updating `SUPPORTED_DICTIONARY_SCHEMA` in `services/db/database.ts`.
5. Canvas & Stroke Validation (Option A):
   - `components/canvas/`: `KanjiCanvas` (input + quadratic smoothing; points stored in the 109x109 KanjiVG box), `StrokePlayer` (replay hook, dash-offset layer, controls at 0.5x/1x/2x), `WritingBoard` (toolbar, `Drawn: X / Expected: Y` HUD, ghost outline, Pencil Mode). All controls sit above the canvas so the space below is a wrist rest.
   - Pencil Mode (palm guard): a newer touch replaces a stroke that has barely moved, and long motionless holds are discarded.
   - Stroke feedback (`utils/strokeFeedback.ts`, on by default, "Stroke feedback" switch in Writing settings): after Reveal only, flags strokes drawn backwards or clearly out of order; never length, position or neatness, and never changes Pass/Fail. The drawing is normalised onto the reference first. `strokeFeedback.dictionary.test.js` simulates handwriting over every kanji and caps the false-alarm rate; keep it passing when tuning thresholds.
   - Study mode `app/practice/[literal].tsx`: all aids, never graded. Review mode `app/session.tsx` (`?source=all|jlpt:N|list:ID`): prompt shows meaning, readings and a word with the kanji masked; Reveal overlays the reference, then Pass / Fail. Both are full-screen modals outside the tabs.
   - Leitner engine `services/srs/leitner.ts`: Pass moves up one box (New -> 2), Fail -> box 1. Due when the local calendar day is `updated_at` + `LEITNER_INTERVAL_DAYS[box]` (1/3/7/14/30). Queue, grading and settings live in `services/db/writing.ts`; each review is logged to `review_log` with duration and `hint_used`.
   - A kanji with no `writing_progress` row is "New", distinct from box 1; manual box changes are not reviews and are not written to `review_log`.
   - Keep going after the day's set (both sessions' summaries; the Review tab button when nothing is left; a session with nothing due falls back to practice, except the Dashboard Study flow): **Practice more** (`getWritingPracticeQueue` / `getFlashcardPracticeQueue`, rounds of `PRACTICE_ROUND`, items not due, weakest/soonest first, a list includes its unstarted kanji) is not logged and never moves anything up; a miss sends a started kanji to box 1 / makes a card due today. **Learn more new** (`getNewKanji`, `getExtraNewFlashcards`) goes past the daily limit and is graded normally.
   - Settings (writing, flashcards, speech) are JSON objects in the user.db `settings` table (`services/db/settings.ts`).
6. Word drills (`app/drills/`, queries in `services/db/drills.ts`, helpers in `utils/drills.ts`), all limited to kanji the learner has started (a `writing_progress` row):
   - `compounds`: write words of 2+ such kanji one kanji at a time from reading + meaning. A miss sets that kanji to box 1 (via `setLeitnerStatus`, not logged); a hit changes nothing, so drills can't skip scheduled reviews.
   - `cloze`: a word or short example sentence with one kanji masked; choose among lookalike distractors or write it. Practice only, no scheduling.
   - `reading`: a word in kanji, choose its reading among four (hard: wrong readings built by reading one kanji another way, `alternativeReadings`); `listening`: the word is spoken (slow replay), choose it among four written words with distinct readings and spellings. Both practice only, words written with kanji and hiragana only.
   - Difficulty (`drills` setting, Easy default; Review tab): Easy = N5-first short words of the learner's strongest kanji, the hidden kanji's reading + meaning as a clue, different-looking distractors, sentences using only started kanji; Normal = clue behind a Hint button, one lookalike, sentences with started or N5/N4 kanji; Hard = no clue, lookalikes, any sentence (`WORD_POOL`, `SENTENCES` in `services/db/drills.ts`).
7. Flashcards (SM-2, recognition; `app/flashcards.tsx`, `services/srs/sm2.ts`, `services/db/flashcards.ts`):
   - `srs_cards` holds kanji and word cards (`kind`, `ref_id`); a row is created on a card's first review. New candidates: started kanji (in start order), then common words made only of started kanji; gated by a daily new-card limit.
   - Ratings map to SM-2 quality like Anki: Again 1, Hard 3, Good 4, Easy 5 (below 3 is a lapse); Easy on a new card gives 4 days instead of 1. `due_date` is a local calendar date YYYY-MM-DD.
   - A failed writing review makes that kanji's card due today. `review_log` rows reference a kanji or a word (exactly one).
8. Today plan (Dashboard, `services/db/today.ts`, `utils/today.ts`): writing + flashcards left and done today, a time estimate, the study streak (local days with a review; alive until today ends) and one Study button (writing session with `then=flashcards`, which continues into flashcards). Kanji of the day is derived from the date alone (`dayIndex`) over its own source (`kanjiOfTheDaySource` in the `ui` settings, picked on the card; independent of the writing review's source), so a future widget can reproduce it. The Dashboard also shows a backup reminder after 7 days without a backup (`lastBackupAt` in the `ui` settings, `utils/backupReminder.ts`). No notifications.
9. Problem kanji and notes: a kanji is "trouble" after `TROUBLE_MIN_MISSES` (4) missed reviews (writing fails + flashcard Again) while in box 1-2; computed from `review_log`, nothing stored. `kanji_notes` holds one personal note per kanji, shown on the kanji page, after Reveal in writing reviews and on the kanji flashcard's back. Trouble list: `app/(tabs)/kanji/trouble.tsx`, linked from the Review tab.
10. List tools: browser Select mode (long-press or "Select" in the toolbar under the search, next to Filter and Lists) adds many kanji to a list; all browser filters (JLPT, grade, progress, list via `KanjiFilters.list`) live in one `FilterSheet`, with the active ones as removable chips; `lists/paste` adds every dictionary kanji found in pasted text (`addKanjiFromText`).
11. Words tab (`app/(tabs)/words/`, queries in `services/db/words.ts`): verbs and adjectives, one row per JMdict entry (its most common spelling), N5 first with kana-only words right after N5; quick chips (All, Verbs, い-, な-adjectives) plus a filter sheet (finer groups incl. nouns + する, estimated JLPT, only kanji I've started). The word page (`components/WordPage.tsx`, also the Kanji tab's word sheet) adds for verbs and adjectives: a conjugation table built in code (`utils/conjugation.ts`; basic forms first, the rest under "More forms"; irregulars 行く, ある, 下さる, 来る, する, いい), the transitive / intransitive partner, "Good to know" grammar notes (`utils/grammarNotes.ts`), similar & opposite words and a personal note (`word_notes`). Words usually written in kana (JMdict `uk`) are shown in kana.
12. Sentence breakdown (`app/(tabs)/words/breakdown.tsx`, opened from the Words tab and the Dashboard; logic in `utils/sentence.ts`, `utils/deinflect.ts`, `utils/grammar.ts`, queries in `services/db/breakdown.ts`): no ML. Every split of the sentence is scored and the best wins: longer pieces, words common in the corpus (`usage`), spelling over reading matches; set phrases written with kanji (今日は "hello") and kana matches of kanji words are weak. Conjugations are undone by rules generated from `utils/conjugation.ts` (chains: 食べられなかった = 食べる → potential / passive → negative → past; て-form helpers, ます-stem, なければならない); `deinflect.dictionary.test.js` round-trips every form of every verb and adjective. Particles and copula forms come from the hand-written grammar table, which wins on its own text. Each piece shows furigana (conjugated forms keep the word's furigana; 来 changes reading; kanji outside known words get a guessed reading, marked), its dictionary form, meaning, conjugation steps, kanji progress and other possible words. `breakdown.integration.test.js` pins the splits of ~50 sentences: keep it passing when tuning. All-kana input is ambiguous and splits less well. Recent sentences are kept in `breakdown_history`.
13. Data Backup:
   - Export/import all user data (Leitner, SRS cards, review log, sentences, lists, notes, settings) to/from JSON via `expo-sharing` and the iOS Share Sheet. Backup format v6 (adds breakdown history; v5 added word notes, v4 kanji notes); v1-v5 still import (`services/db/backupFormat.ts`).

## UI Design Standards
- Aesthetic: Minimalist Japanese Editorial (Wabi-Sabi typography, generous negative space, iOS HIG compliant).
- Fonts: `Hiragino Mincho ProN` for Kanji headers; `Hiragino Sans` for lists and UI; SF Pro for Latin text.
- Color Tokens:
  - Background (warm paper): Dark `#14120F` / Light `#F7F3EC`
  - Cards & Surface: Dark `#1F1C18` / Light `#FFFDF8`
  - Soft accent tints (`indigoSoft`, `sageSoft`, `vermilionSoft`, `amberSoft`) for highlighted backgrounds; `jlptColor(level, isDark)` (N5 green -> N1 vermilion) and `leitnerColor(status, isDark)` (brighter variants in dark mode) for rings, strips, badges, chips and charts; `withAlpha` for their soft fills (`constants/theme.ts`). On and kun readings are coloured indigo and sage everywhere on the kanji page.
  - Accents: Vermilion Red `#E5484D` (fail/alerts), Indigo `#3E63DD` (audio/active), Sage Green `#30A46C` (pass/success).
- Motion and encouragement (keep it alive, never in the way): cards fade in (`components/Motion.tsx`, honours Reduce Motion), bars grow, buttons squish, the kanji of the day and the kanji page's glyph write themselves (`DrawnKanji`), the Dashboard's JLPT rings (`JlptRings`, kanji started per level; tap to browse that level) fill up, and grid cards squish. Writing progress is a staircase of the five boxes (`BoxLadder`, Dashboard and Review tab; tap a step to browse that box) and the kanji page's box selector uses the same colours (`LeitnerSelector`). Sessions and drills pop a short phrase after each answer (いいね！ / ドンマイ, `FeedbackBurst`), show "N in a row" (`ComboBadge`) and end with a hanko stamp (よくできました / がんばりました, `Stamp`); phrases live in `utils/encouragement.ts`.
- Canvas Layout: Centered square box with traditional 2x2 dashed quadrant lines (`#3A3A3C` / `#E2E8F0`).
- Furigana: Custom `RubyText` component rendering small Kana centered strictly above Kanji. It takes dictionary furigana segments or bracket text (`学生[がくせい]`, full-width ［］ accepted, `|` marks a base that includes kana); parsing lives in `utils/ruby.ts`. Custom sentences are stored in bracket syntax.
- Custom lists (`custom_lists` / `kanji_list_items`) are managed from the Kanji tab's "Lists" button (`app/(tabs)/kanji/lists/`); the kanji detail screen shows a kanji's lists as chips and adds it to lists via the `add-to-list` sheet. The UI says "list", never "tag".
- Leitner boxes have learner-facing names, descriptions and review intervals (`leitnerName`, `leitnerDescription`, `LEITNER_INTERVAL_DAYS` in `types/kanji.ts`); use them instead of bare "Box N".
- Speech goes through `utils/speech.ts` (sets the audio session to play in silent mode via `expo-audio`, cleans dictionary notation like は.れる). It speaks with the chosen voice or the most natural installed Japanese one (Premium > Enhanced > Standard, `utils/voices.ts`; expo-speech reports Premium as Default, so the tier comes from the identifier), warms the voice up at startup with a silent utterance, and only stops speech that is playing. Settings → Speech has a Voice picker and explains how to download Enhanced/Premium voices.

## Directory Structure
- `app/` -> Expo Router screens and tab navigation
- `components/` -> UI modules (Canvas, StrokePlayer, RadicalTree, RubyText, AudioButton)
- `services/db/` -> SQLite initialization, user-schema migrations, FTS5/word/sentence queries, backup/restore
- `services/srs/` -> Leitner writing engine, SM-2 flashcard scheduler
- `scripts/` -> Offline ETL pipeline (`seed-kanji.js` + `etl/` modules)
- `assets/` -> Bundled dictionary (`dict.db`, `dict-version.json`) and fonts
- `types/` -> Domain models and database entity definitions
- `hooks/`, `constants/`, `utils/` -> theme hook and tokens, shared pure helpers (kana/romaji)

## Distribution
- Develop and test in Expo Go. Later the app is sideloaded: `.github/workflows/ios-unsigned-ipa.yml` builds an unsigned IPA (manual trigger) and `docs/ios-sideload.md` covers signing with a free Apple ID. `/ios` and `/android` are generated by `expo prebuild` and never committed.

## Verification
- `npm test` (jest-expo; includes an integration suite running `services/db` against the built `dict.db` via node:sqlite), `npm run typecheck`, `npx expo lint --max-warnings 0`.