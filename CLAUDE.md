# KanjiApp (personal iOS learning app) + Onigi Reader (its PC Chrome extension)

This file is the short form. **Before changing an area, read its item in [docs/rules.md](docs/rules.md)** (where the
code is, and the rules the code doesn't make obvious); feature detail is in `docs/` (index: `docs/README.md`), status in
`docs/work-plan.md`, designs not built in `docs/later.md`.

## Environment
- iOS app used only as the installed, sideloaded IPA (never Expo Go); developed on Windows (Node.js, VS Code).
- React Native, Expo SDK 58 (managed), Expo Router (`app/`), TypeScript strict, `zustand`, `expo-sqlite` (async, FTS5),
  `react-native-svg`, `ts-fsrs` (pinned).
- `reader/`: Onigi Reader, a Chrome extension (WXT, React DOM) over the shared code; own `npm install`, root scripts
  `reader:dev|build|test|typecheck|lint`. KanjiApp never imports from `reader/`.

## Hard constraints (rules.md 1-4)
- Native code: only `modules/kanji-widget`, `modules/kanji-input`, `modules/kanji-sync`, `modules/kanji-translate` (Apple on-device translation of song lines, docs/songs.md 14), `targets/widget`, loaded with
  `requireOptionalNativeModule`; everything must run without them (tests, reader). Native code only collects input or
  shows output; logic stays in TypeScript. No new app extensions (3 free-account slots full). Never commit `expo prebuild` output.
- Shared code (`utils/`, `services/srs/`, `services/db/`, `types/`) imports no React, React Native, Expo or `reader/` (lint rule).
- Two databases, one connection: `assets/dict.db` (read-only, built by the ETL, ATTACHed as `dict`; never user data)
  and `SQLite/user.db` (all learner data; append-only migrations in `services/db/userSchema.ts`; never overwritten).
  Kanji ids = code points; word ids = `ent_seq * 100 + spelling index` (99 = kana-only); no foreign keys.
- Services use `getDatabase` (`connection.ts`) and the `Database` interface (`dbTypes.ts`); transactions only through
  `runInTransactionAsync`, never `withExclusiveTransactionAsync`. Dictionary schema bump: `SUPPORTED_DICTIONARY_SCHEMA`.
- No mock data: `dict.db` comes from `npm run db:build` (gated by `scripts/etl/validate.js`; compare with `npm run db:diff`).
- Windows: normalise `\r\n` -> `\n` in scripts and SVG paths; `path.join` / `path.resolve`.
- User data deletes call `recordDeletion` (tombstones; composite keys via `tombstoneKey`). `mergeSnapshots` stays pure,
  commutative, idempotent. Backup format changes bump the version and keep older ones importing (rules.md 14, 16).
- Widget snapshot: change `utils/widgetSnapshot.ts` and `targets/widget/Snapshot.swift` together.
- `expo-audio` / `expo-image-picker` `microphonePermission` is the usage text, never `false` (iOS kills the app).
- A change to a memory/scheduling rule bumps `MEMORY_RULE` (rules.md 7).

## The learner's choices (don't "fix" these)
- No notifications, no Speak section, no machine translation on the phone (song lines may show a human translation from LyricsTranslate / Color Coded Lyrics, docs/songs.md 14), no coins, shops or plants, no sync
  code or pairing secret; grammar is drilled only from a lesson page or the guided session on Today. Numbers are drilled only by ear (Number listening, from Counters &
  numbers; nothing logged). Tama is never given a pronoun.
- Words in the UI: "list" not "tag", "Tricky kanji" not "problem", "keeps slipping" not "leech", box names
  (`leitnerName`) never "Box N". Vermilion only for a miss (and seal red); never praise or progress.
- AI-written sentences and translations are always marked with an amber ✦, never shown as human; AI sentences never in
  drills, games, grammar or evals. Exception: a pattern's own example may stand in, marked ✦, at most one per grammar
  drill session. Lesson-notes lines are allowed in that drill.
- AI explanations (docs/ai-explanations.md) only on a tap or for songs the learner ticks, marked ✦, always under the spending limit; the API key
  only in the keychain.
- Grammar text: every claim backed by the learner's sources (`.private/` register), furigana on every kanji (rules.md 12).

## UI (phone: `docs/ui-standard-phone.md`; reader: `docs/ui-standard-pc.md`)
- Read the standard before any UI change and finish with its checklist.
- Say less: labels name, they don't explain; a note is one line; no page intros; how it works goes behind a `?`.
- Colours from `constants/theme.ts`: Vermilion fail, Indigo audio/active/writing, Sage pass/flashcards, Amber
  guidance/backups/streak. Small coloured text uses the `*Text` shades, fills the `*Fill` tokens.
- Use the shared blocks (`Type`, `Spacing`, `Radius`, `SectionTitle`, `FilledButton`, `BottomSheet`, `Section`, `Card`…);
  `typeScaleGuard.test.ts` fails on a raw `fontSize` (`// kanji size` for glyphs). Honour Reduce Motion.
- Speech only via `utils/speech.ts`; microphone only via `services/voice.ts`.

## Distribution
- `.github/workflows/ios-unsigned-ipa.yml` builds the IPA (`docs/ios-sideload.md`). Bump `expo.version` in `app.json`
  and `package.json` for each installed build.

## Verification
- `bash scripts/check.sh` runs every check (KanjiApp and reader tests, type-check, lint); CI runs it too, plus
  `npm --prefix reader run build`. The verify skill says what else to run per area. It works from Git Bash too; run
  `npm run reader:*` on its own from PowerShell (from Git Bash it breaks on a lower-case `c:` path).
- `npm run e2e` and the look tool open Chrome: they are the learner's to run.
- Many areas have pinned integration tests to keep passing; rules.md names them per item.

## Cloud sessions
- Done means: `scripts/check.sh` passes, the PR description lists anything only the learner can check (the installed
  app, native code, Chrome), and nothing on REVIEW.md's "look hardest at" list changed without saying why in the PR.
- Off limits, because they decide what passes or ship to the learner: `scripts/check.sh`, `.claude/`, `.github/`,
  REVIEW.md, test or lint config, and version bumps in `app.json` / `package.json` (the learner bumps them per build).
  If a check is wrong or something is unreachable, say so in the PR instead of working around it.
- Work on a branch and open a PR; never push to `main`, which the learner installs from.
