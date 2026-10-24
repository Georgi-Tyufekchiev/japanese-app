# Roadmap: KanjiApp today, and a PC reader for later

Where the app stands (late October 2026: everything below is in and working) and the plan for a PC companion: a web app and a browser extension
for reading Japanese on YouTube, Netflix and websites, in the spirit of
[Kimchi Reader](https://kimchi-reader.app) for Korean. Nothing here is being built yet; this is what to
start from. CLAUDE.md has the detailed architecture of the app as it is.

## Decisions so far

- **The iPhone app stays React Native + Expo (TypeScript).** Development happens on Windows. Expo Go
  needs no Mac, and the unsigned IPA is built by GitHub Actions on a cloud Mac. Swift would add
  PencilKit (real Pencil vs finger), on-device Vision text recognition and widgets, but needs a Mac and
  would lock the core logic to Apple devices. Sideloading has the same 7-day free-Apple-ID limit either way.
- **The web app (PWA) and the browser extension are for the PC only.** The phone keeps the native app;
  no effort goes into making the web version good on a phone (Safari's storage eviction and the 23 MB
  dictionary download make it a poor phone app anyway).
- **No ML.** The sentence breakdown scores every possible split against the dictionary, and conjugations
  are undone by rules (see CLAUDE.md, items 11-12). It runs in milliseconds and needs no model or server.
- **No server yet.** All learner data lives in `user.db` on the phone. Linking the PC reader to the app
  is an open decision (see "Connecting the PC reader to the app").

## What the app has today

| Area | What exists | Where |
|---|---|---|
| Kanji | 2,780 Joyo + Jinmeiyo kanji: readings, meanings, KanjiVG strokes, radicals, components, lookalikes | `assets/dict.db`, `app/(tabs)/kanji/` |
| Writing | Canvas with stroke order feedback, daily review scheduled with FSRS (boxes Learning → Mastered derived from memory stability); the readings are spoken as each kanji comes up | `components/canvas/`, `services/srs/writingSchedule.ts` |
| Practice sheet | Tablet + pen: stroke-order strip and 3 x 3 large squares (first row to trace), palm guard over the whole page | `app/sheet/`, `utils/practiceSheet.ts` |
| Flashcards | FSRS-6 (as in Anki) for kanji and words, with a desired-retention setting; spoken on turning over; practice rounds of any size | `services/srs/fsrs.ts` (ts-fsrs) |
| Mixed review | N kanji + N verbs + N adjectives (each from its own list) as flashcards: due first, then new, then practice | `services/db/flashcards.ts`, `components/review/MixSheet.tsx` |
| Words | ~23,000 common JMdict words (incl. ~5,000 kana-only), furigana, example sentences, corpus usage counts, pitch accent (Kanjium), a 1,500-word core vocabulary | `scripts/etl/` |
| Verbs and adjectives | Words tab: conjugation tables, transitive/intransitive pairs, grammar notes, synonyms/antonyms, notes | `utils/conjugation.ts`, `utils/grammarNotes.ts` |
| Sentence breakdown | Paste or Live Text a sentence: words with furigana, dictionary forms, conjugation steps, particles explained, kanji progress | `utils/sentence.ts`, `utils/deinflect.ts`, `utils/grammar.ts` |
| Grammar | 63 patterns N5 -> N3 (how to build, notes, example with furigana, checked corpus examples, the learner's own sentences); linked from the breakdown | `utils/grammarPatterns.ts`, `app/(tabs)/words/grammar*` |
| こそあど + pronouns | The こ/そ/あ/ど table (7 rows) and 12 personal pronouns with usage notes | `utils/kosoado.ts`, `app/(tabs)/words/kosoado.tsx` |
| Lists | Kanji and words together; course lists (Minna no Nihongo I, lessons 1-12: verbs, adjectives, expressions) and core vocabulary; a list's words reviewed by meaning or form | `app/(tabs)/kanji/lists/`, `utils/coursePresets.ts` |
| Drills | Compounds, cloze, reading, listening | `app/drills/` |
| Data | JSON backup and restore (format v8), backup reminder | `services/db/backup*.ts` |
| Review tab | Today's writing and flashcards as tiles, a practice grid, settings in one sheet | `app/(tabs)/review/`, `components/review/` |

### The reusable core

Everything a PC reader needs to understand Japanese is plain TypeScript with no React Native or
Expo dependency:

- `utils/sentence.ts` (splitting a sentence), `utils/deinflect.ts` (undoing conjugations),
  `utils/conjugation.ts`, `utils/grammar.ts`, `utils/grammarNotes.ts`, `utils/kana.ts`, `utils/ruby.ts`
- `services/srs/` (FSRS scheduling for flashcards and writing)
- `assets/dict.db` (SQLite, built by `npm run db:build`; opens anywhere SQLite runs)

`utils/sentence.ts` takes the dictionary lookup as a function, so it already runs against any
database: expo-sqlite on the phone, `node:sqlite` in the tests, sql.js in a browser.

## Next for the phone app

Recurring: optimize FSRS once a kind reaches about 1,000 reviews, then every 1–2 months
([fsrs-optimization.md](fsrs-optimization.md)); Review settings shows "ready to optimize".


Agreed to come later, when the course reaches them (highest priority first):

1. **Counters**: a hand-made table of common counters (人, 本, 枚, 冊, 匹, 個, 回, 歳, 時, 分, 日, 月) with
   number readings including sound changes (いっぽん, さんぼん, ろっぽん, はっぴき) and irregulars (ひとり,
   ふたり, はたち, ついたち, ようか). The dictionary has the counters (37) but not these readings. Then a
   small quiz.
2. **Adverbs** as a kind in the Words tab (960 in the dictionary, 261 ≈ N5/N4): filter, page, and
   "Good to know" notes for the ones with a fixed partner (全然 + negative, きっと, たぶん + でしょう).
3. **Numbers, dates, times and prices**: reading practice (三時半, 四月八日, 千五百円), with the irregular
   readings. Pairs well with counters.
4. **Grammar drills**: fill in the pattern in a corpus sentence (the breakdown already knows where it
   is), and "build the form" (食べる + てもいい). Track which patterns you have practised.
5. **Onomatopoeia** (185: ゆっくり, はっきり, びっくり) and **conjunctions** (だから, しかし, それで) as
   Words-tab kinds; less urgent, JLPT tests them lightly.
6. **Keigo** (honorific and humble forms: いらっしゃる, 申す, お〜になる) when the course reaches N3; the
   conjugation engine would need the honorific verb table.
7. **Known-word tracking** (see below): also useful on the phone before any PC work.
8. **More flashcard types** (ideas from the Kaishi 1.5k deck): an example sentence with furigana on the
   back of word cards (a short corpus sentence, preferring started kanji); optional **listening** cards
   (hear the word -> meaning) and **production** cards (English -> Japanese) in the flashcard settings.
   Pitch accent (Kanjium) and a core vocabulary list are already in.

## The PC reader: target features

Based on what Kimchi Reader offers for Korean, mapped to what exists here:

| Feature | Kimchi Reader | Status here |
|---|---|---|
| Popup on a word: meaning, reading, grammar breakdown | yes | **Core exists** (sentence breakdown); needs a hover popup UI |
| Kanji origins / details in the popup | hanja origins | **Data exists** (kanji, components, radicals) |
| Frequency rank | yes | **Partly**: `words.usage` (corpus counts) and JMdict `rank` |
| Known-word tracking: unknown / seen / known, coloured underlines | yes | **Missing**: needs per-word state (new user table) |
| Comprehension % of a page, video or show | yes | **Missing**: needs known words + breakdown over full subtitles |
| Dual subtitles on YouTube / Netflix | yes | **Missing**: needs subtitle capture in the extension |
| One-click sentence capture | Anki export | **Partly**: breakdown history; needs "save to app" + flashcards from sentences |
| Vocabulary stats | yes | **Partly**: Dashboard has kanji stats; no word stats yet |
| Content ranked by your level | 55,000+ titles | Out of scope (needs a server and a content catalogue) |

## Architecture plan

1. **Move the core into a shared package** (first step, before any PC work): a monorepo with
   `packages/core` (the files listed above, unchanged) used by the Expo app and the PC projects. The app
   should not change behaviour; its tests move with the core.
2. **Web app (PWA, PC):** Expo can build for the web, so Expo Router screens can be shared. The
   dictionary loads with sql.js or wa-sqlite (SQLite compiled to WebAssembly) from a cached file, stored
   in the browser's Origin Private File System. Phone-only parts (haptics, Live Text) are skipped.
   Alternative if Expo web is limiting: a separate Vite + React app using `packages/core`.
3. **Browser extension (Chrome / Firefox, PC):**
   - A content script reads subtitle text from the page (YouTube and Netflix render captions as DOM
     text; each site needs its own selector logic, and it breaks when they redesign).
   - The breakdown runs in the extension's background worker against `dict.db` in sql.js.
   - Popup on hover or click: furigana, dictionary form, conjugation steps, grammar, kanji.
   - Underlines coloured by known-word state; a comprehension % for the current subtitles.
4. **Known-word tracking** (needed by both): a `word_states` table (word id → unknown / seen / known,
   updated_at), marked from the popup, the Words tab and flashcard results. Word ids are already stable
   across dictionary rebuilds (`ent_seq * 100 + spelling`), so they can be synced safely.

### Connecting the PC reader to the app

The open decision. From simplest to most capable:

1. **Files:** the extension exports saved words and sentences as JSON; the app imports them (extend the
   backup format, or add a separate "import from PC" file). No server, manual.
2. **A sync service:** a small hosted database (e.g. Supabase or Cloudflare D1, both with free tiers).
   Needs an account, syncing both ways, and conflict rules: last write wins per row is enough for word
   states, notes and history. Review logs only ever grow, so they merge by appending.

Recommendation: start with files. Move to a sync service only if the manual step becomes annoying.

## Suggested order

1. Use the phone app for a few weeks; note anything slow (nothing is measured on the device yet).
2. The phone-app items above, as the course needs them; known-word tracking before any PC work.
3. Extract `packages/core`.
4. Build the browser extension against YouTube first (simplest captions), with the hover popup.
5. Netflix, comprehension %, sentence capture, file export to the app.
6. Web app (PWA) for studying on the PC; sync service if needed.

## Known limits to carry over

- The breakdown splits all-kana sentences less reliably (no kanji to anchor words), and has no
  full-sentence translation. Names and slang come out as unknown.
- `services/db/queries.ts` (~1,000 lines) should be split by area when it is next touched.
- `assets/dict.db` (~23 MB) is committed on every rebuild and grows the git history; Git LFS or building
  it in CI would fix that.
- Sideloading (`docs/ios-sideload.md`): in October 2026 iloader's SMS two-factor login failed (use a code
  from a trusted device) and SideStore sign-in gave error -80045 (change or reset the anisette server).
