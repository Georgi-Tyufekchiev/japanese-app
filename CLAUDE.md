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
- Gestures & Stylus: React Native `PanResponder` with Apple Pencil / stylus / touch support and soft palm rejection.
- State Management: `zustand`.
- Language: TypeScript (strict mode enabled).

## Hard Architecture Constraints
1. Expo Go Compliance: No native modules or `expo prebuild`. Must run inside standard Expo Go.
2. Bundled DB Setup (two databases, one connection):
   - Configure `metro.config.js` to add `'db'` to `resolver.assetExts`.
   - `assets/dict.db` is read-only reference data built by the ETL. On launch, if `SQLite/dict.db` is missing or `SQLite/dict.version` differs from `assets/dict-version.json`, copy it from assets via `expo-asset`. Never store user data in it.
   - `SQLite/user.db` holds all learner data (writing_progress, srs_items, review_log, custom_sentences, custom_lists, kanji_list_items). It is created and migrated by the app (`services/db/userSchema.ts`, append-only migrations) and never overwritten. `dict.db` is ATTACHed as `dict`.
   - Kanji ids are Unicode code points; word ids are `JMdict ent_seq * 100 + spelling index`. Both are stable across dictionary rebuilds, so user data references them without foreign keys.
3. Windows Compatibility:
   - Normalize all line endings (`\r\n` -> `\n`) in all scripts and SVG path strings.
   - Use cross-platform path handling (`path.join` / `path.resolve`).
4. Full Data Pipeline (No Mock Data):
   - `npm run db:build` runs `scripts/seed-kanji.js` (modules in `scripts/etl/`, tests in `scripts/etl/__tests__/`) to build `assets/dict.db` + `assets/dict-version.json` from KANJIDIC2, KanjiVG, JMdict, JmdictFurigana, the Tanaka corpus, kanji-data (JLPT N5-N1) and UnicodeData.txt (Kangxi radical names). Downloads are cached in `.etl-cache/`.
   - Joyo Kanji (2,136) + Jinmeiyo Kanji with: literal, stroke count, JLPT, grade, Onyomi, Kunyomi, meanings, ordered KanjiVG SVG paths, stroke types and start points, radical number/name and the KanjiVG component tree (radical/phonetic marked).
   - `words` (common JMdict vocabulary with senses and furigana segments) + `word_kanji` binds each kanji in a word to the reading it takes there.
   - `sentences` + `sentence_words` link example sentences to words, with the surface form for cloze drills.
   - Lookalike Matrix scores shared components, stroke-shape sequences, phonetic and radical.
   - FTS5 tables `kanji_fts` and `words_fts`; search accepts kanji, kana, romaji and English.
   - Bumping the dictionary schema requires updating `SUPPORTED_DICTIONARY_SCHEMA` in `services/db/database.ts`.
5. Canvas & Stroke Validation (Option A):
   - Touch & Apple Pencil drawing with quadratic bezier smoothing.
   - Floating Stroke Counter HUD (`Drawn: X / Expected: Y`).
   - Floating "Pencil Mode" toggle that locks scrolling to prevent wrist drag.
   - Reference ghost outline toggle and sequential animated stroke replay.
   - User self-validation: "Pass" promotes the character; "Fail" demotes it to Leitner Box 1.
   - Lives at `app/practice/[literal].tsx` (full-screen modal outside the tabs). A kanji with no `writing_progress` row is "New", distinct from box 1; manual box changes are not reviews and are not written to `review_log`.
6. Data Backup:
   - Export/import user learning progress, custom sentences, and lists to/from JSON via `expo-sharing` and native iOS Share Sheet.

## UI Design Standards
- Aesthetic: Minimalist Japanese Editorial (Wabi-Sabi typography, generous negative space, iOS HIG compliant).
- Fonts: `Hiragino Mincho ProN` for Kanji headers; `Hiragino Sans` for lists and UI; SF Pro for Latin text.
- Color Tokens:
  - Background: Dark `#121214` / Light `#F8F9FA`
  - Cards & Surface: Dark `#1C1C1E` / Light `#FFFFFF`
  - Accents: Vermilion Red `#E5484D` (fail/alerts), Indigo `#3E63DD` (audio/active), Sage Green `#30A46C` (pass/success).
- Canvas Layout: Centered square box with traditional 2x2 dashed quadrant lines (`#3A3A3C` / `#E2E8F0`).
- Furigana: Custom `RubyText` component rendering small Kana centered strictly above Kanji. It takes dictionary furigana segments or bracket text (`学生[がくせい]`, full-width ［］ accepted, `|` marks a base that includes kana); parsing lives in `utils/ruby.ts`. Custom sentences are stored in bracket syntax.
- Custom lists (`custom_lists` / `kanji_list_items`) are managed from the Kanji tab's "Lists" button (`app/(tabs)/kanji/lists/`); the kanji detail screen shows a kanji's lists as chips and adds it to lists via the `add-to-list` sheet. The UI says "list", never "tag".
- Leitner boxes have learner-facing names, descriptions and review intervals (`leitnerName`, `leitnerDescription`, `LEITNER_INTERVAL_DAYS` in `types/kanji.ts`); use them instead of bare "Box N".
- Speech goes through `utils/speech.ts` (sets the audio session to play in silent mode via `expo-audio`, cleans dictionary notation like は.れる).

## Directory Structure
- `app/` -> Expo Router screens and tab navigation
- `components/` -> UI modules (Canvas, StrokePlayer, RadicalTree, RubyText, AudioButton)
- `services/db/` -> SQLite initialization, user-schema migrations, FTS5/word/sentence queries, backup/restore
- `services/srs/` -> Leitner writing engine, SM-2 flashcard scheduler
- `scripts/` -> Offline ETL pipeline (`seed-kanji.js` + `etl/` modules)
- `assets/` -> Bundled dictionary (`dict.db`, `dict-version.json`) and fonts
- `types/` -> Domain models and database entity definitions
- `hooks/`, `constants/`, `utils/` -> theme hook and tokens, shared pure helpers (kana/romaji)

## Verification
- `npm test` (jest-expo; includes an integration suite running `services/db` against the built `dict.db` via node:sqlite), `npm run typecheck`, `npx expo lint --max-warnings 0`.