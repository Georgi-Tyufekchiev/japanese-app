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
- About 103,000 JMdict words with furigana, example sentences, pitch accent, synonyms and antonyms. The
  23,000 common ones are drilled; the rest are there for search, lists and the breakdown.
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

## Installing

There is no App Store or Chrome Web Store version: you build both apps yourself, for free.

### KanjiApp on the iPhone or iPad

You need a GitHub account, a free Apple ID, and a Windows or Mac computer once, to set up SideStore. No Mac is
needed for the build.

1. **Fork** this repository on GitHub. The build runs in your fork, and a public fork gets its build minutes free.
2. **Build.** In your fork, open **Actions → iOS unsigned IPA → Run workflow** on `main`. It builds an unsigned
   `.ipa` on a cloud Mac in about 20–30 minutes.
3. **Download.** On the iPhone, open the finished run in Safari (signed in to GitHub), download the
   `KanjiApp-<version>-build-<N>` artifact, and unzip it in the Files app.
4. **Install SideStore** once from the computer, following [docs.sidestore.io](https://docs.sidestore.io). Turn on
   **Developer Mode** on the iPhone (Settings → Privacy & Security).
5. **Install KanjiApp.** In SideStore, go to **My Apps → +** and pick the `.ipa`. If it asks about extensions,
   choose **Keep**: they are the widgets.
6. **Every 7 days**, open SideStore and tap **Refresh All**. If you miss a refresh, the app won't open until you
   refresh it, but your data is kept.

To update, run the workflow again and install the new `.ipa` over the old one; your data is kept. A free Apple ID
allows three sideloaded apps, and SideStore, KanjiApp and its widgets use all three.

The full walk-through, with troubleshooting, is in [docs/ios-sideload.md](docs/ios-sideload.md). Widgets:
[docs/widgets.md](docs/widgets.md).

### Onigi Reader in Chrome

You need [Node.js](https://nodejs.org) 22.5 or later, [Git](https://git-scm.com) and Google Chrome.

```sh
git clone https://github.com/Georgi-Tyufekchiev/japanese-app.git
cd japanese-app
npm install
npm --prefix reader install
npm run reader:build
```

1. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose
   `reader/.output/chrome-mv3`.
2. Study opens by itself the first time. After that, click the extension's toolbar icon to open it. On YouTube and
   Netflix, the overlay appears over Japanese subtitles.
3. **To update**, run `git pull` and `npm run reader:build`, then press the reload arrow on the extension's card.

Removing the extension deletes its data, so keep backups: Study's **Data** page can copy one to a folder every day.

**Optional extras** (they make the build larger):

- **A better breakdown:** UniDic's morphological analysis, and people's and place names. This downloads a few
  hundred MB into `.etl-cache/`:

  ```sh
  npm run parser:fetch -- --only=2.1.2
  npm run parser:load -- 2.1.2
  npm run parser:build
  npm run names:build
  npm run reader:build
  ```

- **AI translations** for lines that have no English: install [Ollama](https://ollama.com), run
  `ollama pull gemma4:e4b` (or `gemma4:26b` if you have the memory), and set the `OLLAMA_ORIGINS` environment
  variable to the address shown in the Reader's **Settings → Set up Ollama**. Then restart Ollama and turn the AI on
  in Settings. Lines it translates are marked ✦.

### Moving your data between devices

- **iPhone and iPad:** turn on **Settings → Sync** on both. They sync whenever both apps are open on the same Wi-Fi
  ([docs/sync.md](docs/sync.md)).
- **Phone and PC, over Wi-Fi:** in KanjiApp, turn on **Settings → Onigi Reader**. It shows an address such as
  `192.168.1.23:8765`. Type that address once into Onigi Reader under **Data → Link with KanjiApp**, and allow
  Chrome's local-network prompt. They sync whenever KanjiApp is open at home. The link has no pairing and no
  encryption, so use it only on a network you trust.
- **With files:** export a backup on one device and **Merge** it on the other (KanjiApp: Settings → Backup). Merging
  combines the data; **Restore** replaces it.

## Building the dictionary

`assets/dict.db` is committed, so you only need to rebuild it to change the dictionary. The build downloads its
sources (cached in `.etl-cache/`) and takes a few minutes:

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
