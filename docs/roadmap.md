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
  no effort goes into making the web version good on a phone (Safari's storage eviction and the 37 MB
  dictionary download make it a poor phone app anyway).
- **No ML.** The sentence breakdown scores every possible split against the dictionary, and conjugations
  are undone by rules (see CLAUDE.md, items 11-12). It runs in milliseconds and needs no model or server.
  Planned (8 Nov 2026, not started): a real parser, UniDic morphology plus a learned dependency model, still
  data on the device with no neural net or server; see [parser-plan.md](parser-plan.md).
- **No server yet.** All learner data lives in `user.db` on the devices. Onigi Reader (PC) links to the
  app through the sync merge (see [pc-reader.md](pc-reader.md), section 5).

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
| Data | JSON backup and restore (format v10), safety copies, backup reminder, iPhone ↔ iPad sync | `services/db/backup*.ts`, `services/db/syncMerge.ts` |
| Review tab | Today's writing and flashcards as tiles, a practice grid, settings in one sheet | `app/(tabs)/review/`, `components/review/` |

### The reusable core

Everything a PC reader needs to understand Japanese is plain TypeScript with no React Native or
Expo dependency:

- `utils/sentence.ts` (splitting a sentence), `utils/deinflect.ts` (undoing conjugations),
  `utils/conjugation.ts`, `utils/grammar.ts`, `utils/grammarNotes.ts`, `utils/kana.ts`, `utils/ruby.ts`
- `services/srs/` (FSRS scheduling for flashcards and writing)
- `assets/dict.db` (SQLite, built by `npm run db:build`; opens anywhere SQLite runs)

`utils/sentence.ts` takes the dictionary lookup as a function, and `services/db` uses only four async
methods of the database (`getAllAsync`, `getFirstAsync`, `runAsync`, `execAsync`), so both run against any
SQLite: expo-sqlite on the phone, `node:sqlite` in the tests, SQLite WebAssembly in the browser.

## Next for the phone app

Recurring: optimize FSRS once a kind reaches about 1,000 reviews, then every 1–2 months
([fsrs-optimization.md](fsrs-optimization.md)); Review settings shows "ready to optimize".


Done in October 2026: **more flashcard types** (furigana and audio hints on card fronts, listening and production styles of word cards, example sentences with furigana on their backs), **counters** and **numbers, dates, times and prices** (Words tab → Counters &
numbers; the Numbers quiz was removed in 2.11.0, unused), **adverbs** as a Words-tab kind with notes for fixed partners,
**known-word tracking** (new / learning / known), **My words** (flashcards for any word, own daily limit),
the **Shirabe Jisho import**, ~15,000 **less common words** in the dictionary, Home and Lock Screen
**widgets**, Apple Pencil detection and text from photos (installed app). See CLAUDE.md.

Next (asked for 1 November 2026; work-plan track P):

- **Bug: the practice sheet sometimes opens empty during a review.** Opened from a session's introduction
  step ("Practice sheet", `app/sheet/[literal].tsx` over `app/session.tsx`), the sheet sometimes shows
  nothing; closing it and opening it again works.
- **English → Japanese in reviews**, not only Japanese → English: list word reviews (`app/drills/words.tsx`,
  Meanings) get a direction choice (show the meaning, recall the word). Flashcards have production cards
  (Review settings, off by default); check they cover what is wanted or make the direction easier to find.
- **Mixed review over any lists**, not only verbs and adjectives: pick several lists (e.g. a course's
  lists) and choose how many words each one gives to the round, alongside the kanji cards
  (`getMixedFlashcards`, `components/review/MixSheet.tsx`, the `mix` setting).

Agreed to come later, when the course reaches them (highest priority first):

- **Tama and Yuki in the Dynamic Island** (installed app, iPhone Pro): a Live Activity while Tama walks
  today's leg, in full colour in the island and on the Lock Screen. It lives in the widget extension, so it
  needs no new app slot. Plan in [widgets.md](widgets.md#planned-tama-and-yuki-in-the-dynamic-island).

- **Known words skip new flashcards**: a word marked known (or held for weeks) never comes in as a new
  card, automatic or from My words; words that already have a card keep their FSRS schedule. Marking it
  not known again puts it back in line. Today "I know this" is shown and counted (lists, breakdown,
  filter, Settings) but doesn't change reviews.

4. ~~**Grammar drills**~~ dropped (3 November 2026, the learner's choice: they take lessons, the app reminds).
   Built instead in 2.11.0: grammar **refreshers** (N level, Minna no Nihongo lesson, 2-3 points per pattern,
   27 more patterns), Words → Grammar by level or by lesson with "My lesson", saved lines opening a page with
   their grammar, and on the PC lines mined on their own (＋, X) and a quiet grammar row in the word popup.
5. **Onomatopoeia** (185: ゆっくり, はっきり, びっくり) and **conjunctions** (だから, しかし, それで) as
   Words-tab kinds; less urgent, JLPT tests them lightly.
6. **Keigo** (honorific and humble forms: いらっしゃる, 申す, お〜になる) when the course reaches N3; the
   conjugation engine would need the honorific verb table.

## Onigi Reader (the PC reader)

The full plan is in [pc-reader.md](pc-reader.md): goals, decisions, features, architecture, linking with
KanjiApp, UI, tech stack, phases and the learner's answers. In short:

- **Onigi Reader** is a separate PC app (a Chrome extension) in this repo (`reader/`): a Kimchi Reader-style
  overlay on YouTube, Netflix and Crunchyroll (Jimaku subtitle files) and local video (furigana, word popup,
  known-word underlines, comprehension %, Save to… My words or a list), a Spotify-style lyrics panel beside
  YouTube music videos (synced lyrics from the video's captions or LRCLIB), plus a Study section designed for the
  PC (keyboard reviews, writing with the pen tablet, a words table, Ctrl+K search), not a copy of the phone
  screens.
- A smarter breakdown, for free (pc-reader.md 6.8): measured against the Tanaka corpus' word index (baseline
  October 2026: ~2 ms a sentence, 89.5% of corpus words found), fixes for the measured causes (less common words
  left out, kana-written words), context learned from the corpus. On top, a **sentence card** (pc-reader.md 6.9):
  translation, deconstruction (phrases, roles, what describes what), meaning and notes. Code makes the
  deconstruction, forms in English and notes (KanjiApp's breakdown screen gets these too). A free local model on
  the PC's RTX 4060 (Ollama) adds translation, meaning and nuance at temperature 0, made once and kept, so the
  card reads the same every time.
- It shares KanjiApp's code in place (no `packages/core` move; a lint rule keeps `utils/`, `services/srs/` and
  `services/db/` free of React Native) and the learner's data: "Merge a file" first, then sync over home
  Wi-Fi with the same merge as iPhone ↔ iPad. KanjiApp itself only gains Merge a file, saved lines, the
  sentence card and the Wi-Fi listener.
- **Daily games** in Study ([daily-games.md](daily-games.md)): six puzzles a day made from the dictionary (groups,
  和同開珎, a kanji hive, rare answers, a kana crossword, ★ sentence order) at N5–N1, practice only, each ending on
  its words to save; a solved daily sends Tama to a teahouse for the station's 名物. PC only; the phone just syncs
  the results.
- Security from the start (pc-reader.md section 10): the fewest permissions, outside data shown as text only,
  no SQL for content scripts, secrets outside the database and backups, an authenticated and encrypted Wi-Fi
  link, and nothing leaving the PC except named lookups (subtitles, lyrics).

## Suggested order

1. Use the phone app for a few weeks; note anything slow (nothing is measured on the device yet).
2. The phone-app items above, as the course needs them.
3. Onigi Reader's phases in [pc-reader.md](pc-reader.md), starting with the Phase 0 spikes.

## Known limits to carry over

- The breakdown splits all-kana sentences less reliably (no kanji to anchor words), and has no
  full-sentence translation. Names and slang come out as unknown.
- `services/db/queries.ts` (~1,000 lines) should be split by area when it is next touched.
- `assets/dict.db` (~37 MB) is committed on every rebuild and grows the git history; Git LFS or building
  it in CI would fix that.
- Sideloading (`docs/ios-sideload.md`): in October 2026 iloader's SMS two-factor login failed (use a code
  from a trusted device) and SideStore sign-in gave error -80045 (change or reset the anisette server).
