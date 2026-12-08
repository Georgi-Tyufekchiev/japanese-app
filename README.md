# KanjiApp and Onigi Reader

Two apps for learning Japanese that share one learner's data:

- **KanjiApp** for iPhone and iPad, built around writing kanji by hand.
- **Onigi Reader**, a Chrome extension for the PC, for learning from video, songs and text.

Both run entirely on your own devices: no account, no server, no ads, no tracking. Your progress lives in a local
database. It moves between the iPhone and iPad through local sync, and to the PC over the home Wi-Fi or through
backup files.

KanjiApp is built with React Native and Expo (TypeScript), developed on Windows, and installed by sideloading.
Onigi Reader is a WXT / React extension in [`reader/`](reader/) that runs KanjiApp's own logic and database code.

## KanjiApp

**Writing.**
- You write each kanji with a finger or Apple Pencil on a gridded canvas, and the stroke order plays as an animation.
- After you reveal the answer, the app points out strokes written backwards or out of order.
- Reviews are scheduled with [FSRS](https://github.com/open-spaced-repetition/fsrs4anki/wiki), and each kanji moves
  through five stages from Starting to Mastered.
- New kanji are introduced and traced before they are tested.
- A practice sheet with large squares is made for the iPad and Pencil. Once the Pencil has been used, fingers don't
  draw.

**Flashcards.**
- Kanji and word cards on FSRS-6, with your own target retention and parameters optimized from your history.
- Word cards can be read, heard, or shown in the line you saved them from.
- English → Japanese cards have a memory of their own.
- Two decks: the main one and My words (words you pick, import from Shirabe Jisho, or read from a photo of a
  lesson's word table).
- Three review queues: Writing, Kanji and Words. A word card exists only for a word in My words; list words join it,
  and the app adds no words by itself.
- Daily workload limits, and cards that keep slipping marked in amber.
- Reading and English → Japanese cards can be answered aloud.

**Dictionary.**
- The 2,780 Jōyō and Jinmeiyō kanji: readings, meanings, stroke order, radicals, components and lookalikes.
- About 40,000 JMdict words with furigana, example sentences, pitch accent, synonyms and antonyms.
- Search accepts kanji, kana, romaji and English.

**Words and grammar.**
- Conjugation tables generated in code, transitive and intransitive pairs, adverbs, and known-word tracking.
- Grammar patterns from N5 to N3, each with its Minna no Nihongo lesson, short reminders, "Good to know" notes backed
  by the course books, real sentences, and furigana on every kanji.
- Reference pages for making questions, connectors, こそあど, and counters and numbers.
- A grammar line on word cards, and the grammar met in a sentence listed in its breakdown.

**Sentence breakdown.**
- Paste a sentence, or read one from a photo. The app splits it into words, undoes the conjugations step by step
  (食べられなかった → 食べる → potential → negative → past), explains the particles and adds furigana.
- A sentence card explains the structure in plain English.
- No machine learning: every split is scored against the dictionary and statistics from an example corpus, so it is
  fast, repeatable and offline.

**Lessons.**
- One page per Minna no Nihongo lesson: its grammar, words, the kanji you have started and saved lines, with Review
  these words, Practise writing, and your own lesson notes.
- A lesson's word table can be read from a photo.
- A grammar drill (particles and forms) opens only from a lesson page, using offline sentences from the corpus.

**Practice and the rest.**
- Practice is one shuffled session of six formats (compounds, fill the gap, readings, listening and more).
- Lists, including Minna no Nihongo course lists and a 1,500-word core vocabulary, with a search across them.
- Notes on any kanji or word, and saved lines from what you watch on the PC.
- Five tabs: Today, Lessons, Kanji, Words, Review (a left column on iPad). Today holds the plan and the kanji of
  the day; Settings is the gear on Today.
- A streak, and Home Screen and Lock Screen widgets.
- Tama the cat (with Yuki, a Shiba) walks the Tōkaidō road, one station per study day, and sends Hiroshige's prints
  home as postcards.

## Onigi Reader (the PC)

- **The overlay.** Japanese subtitles on YouTube and Netflix become clickable lines with furigana, a word popup,
  known-word underlines and a comprehension %. The same overlay runs on local video (including MKV subtitles), the
  text reader, EPUB books and, with your permission, any web page.
- **Songs.** A lyrics panel for Apple Music and YouTube music videos.
- **Saving.** Save a word or a whole line in one click. It arrives on the phone as a flashcard or a saved line.
- **Study.** Pages made for a wide screen, keyboard and pen tablet: review, words, kanji, grammar, lists, the
  breakdown, stats, six daily puzzles, and Tama's journey map.
- **More analysis.** The PC adds a morphological parser (UniDic), people's names (JMnedict) and phrase structure to
  the shared breakdown. It can also use an optional local AI (Ollama, off by default) that only translates lines
  that have no English, and marks those translations ✦.

## Running it

You need Node.js 22.5 or later (the tests use `node:sqlite`).

**KanjiApp** is meant to be installed.
- A GitHub Actions workflow ([`.github/workflows/ios-unsigned-ipa.yml`](.github/workflows/ios-unsigned-ipa.yml),
  run by hand) builds an unsigned `.ipa` on a cloud Mac, so no Mac is needed.
- You sign and install it with a free Apple ID through [SideStore](https://sidestore.io).
- [docs/ios-sideload.md](docs/ios-sideload.md) walks through it.

**Onigi Reader**:

```sh
npm install
npm --prefix reader install
npm run reader:build            # then load reader/.output/chrome-mv3 as an unpacked extension
```

**The dictionary.** `assets/dict.db` is committed, so you only need to rebuild it to change the dictionary. The build
downloads its sources (cached in `.etl-cache/`) and takes a few minutes:

```sh
npm run db:build
```

## Checking changes

```sh
npm test                          # unit and integration tests (the integration suites run against dict.db)
npm run typecheck
npx expo lint --max-warnings 0
npm run reader:test               # the reader's checks; also reader:typecheck and reader:lint
```

## How it is put together

| Folder | What is in it |
|---|---|
| `app/` | KanjiApp's screens (Expo Router) |
| `components/` | UI building blocks: `canvas/` (writing), `review/`, `journey/` |
| `services/db/` | SQLite queries, migrations, backup, sync merge (shared with the PC) |
| `services/srs/` | FSRS scheduling for writing and flashcards (shared) |
| `utils/` | Pure logic: conjugation, breakdown, grammar, furigana, stroke feedback (shared) |
| `scripts/` | The dictionary build (ETL), the FSRS optimizer, parser and evaluation tools |
| `modules/`, `targets/` | Native code for the installed app: Pencil detection, text recognition, sync, widgets |
| `reader/` | Onigi Reader |

There are two SQLite databases:
- `dict.db`: read-only reference data built by the ETL.
- `user.db`: everything you have learned.

The shared logic is plain TypeScript with no React Native imports, so the PC runs the same code over SQLite
WebAssembly. [docs/rules.md](docs/rules.md) is the detailed reference for the architecture, data model and design rules, and
[docs/README.md](docs/README.md) says which doc is which.

## Status

A personal project, built for one learner's daily study and shared as is (versions in `app.json` and
`reader/package.json`). KanjiApp targets iOS only (Android is not tested), and Onigi Reader targets desktop Chrome.
Issues and suggestions are welcome, but there is no promise of support.

## Licence

Copyright © 2026 Georgi Tyufekchiev.

KanjiApp and Onigi Reader are free software: you can redistribute them and/or modify them under the terms of the
[GNU General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License,
or (at your option) any later version. In short: you may use, change and share them, but if you distribute an app
built from this code, its source code must be released under the same licence.

The dictionary data and the prints come from other projects and keep their own licences (the built `dict.db` is
CC BY-SA 4.0, and Onigi Reader's build adds UniDic and JMnedict data). See
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the full list and attributions.
