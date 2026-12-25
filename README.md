# KanjiApp and Onigi Reader

Two apps for learning Japanese that share one learner's data:

- **KanjiApp** for iPhone and iPad, built around writing kanji by hand.
- **Onigi Reader**, a Chrome extension for the PC, for learning from video, songs and text.

Both run on your own devices: no account, no server of ours, no ads, no tracking. The one paid extra, AI explanations of
song lines, is off until you add your own API key (see [AI explanations](#ai-explanations)). Your progress lives in a local
database. It moves between the iPhone and iPad through local sync, and to the PC over the home Wi-Fi or through
backup files.

KanjiApp is built with React Native and Expo (TypeScript), developed on Windows, and installed by sideloading.
Onigi Reader is a WXT / React extension in [`reader/`](reader/) that runs KanjiApp's own logic and database code.

## KanjiApp

- **Writing.** Write each kanji with a finger or Apple Pencil on a gridded canvas, with the stroke order animated and
  feedback on strokes written backwards or out of order. New kanji are traced before they are tested, and a large-square
  practice sheet is made for the iPad and Pencil.
- **Reviews.** Writing, Kanji and Words queues scheduled with
  [FSRS](https://github.com/open-spaced-repetition/fsrs4anki/wiki), with your own target retention and parameters
  optimized from your history. Word cards can be read, heard or shown in the line you saved them from, and Reading and
  English → Japanese cards can be answered aloud. Words come from My words (picked, imported from Shirabe Jisho, or read
  from a photo of a lesson's word table); the app adds none by itself.
- **Dictionary.** The 2,780 Jōyō and Jinmeiyō kanji with readings, stroke order, radicals and lookalikes, and about
  134,000 JMdict words with furigana, example sentences, pitch accent, synonyms and antonyms. Search accepts kanji, kana,
  romaji and English.
- **Grammar and lessons.** One page per Minna no Nihongo lesson (its grammar, words, your kanji and saved lines, and your
  own notes). Grammar patterns from N5 to N3 with short reminders and furigana on every kanji, plus reference pages for
  questions, connectors, こそあど, and counters and numbers. Conjugation tables are generated in code.
- **Sentence breakdown.** Paste a sentence or read one from a photo. The app splits it into words, undoes the
  conjugations step by step (食べられなかった → 食べる → potential → negative → past), explains the particles and adds
  furigana. There is no machine learning in it: every split is scored against the dictionary and an example corpus, so it
  is fast, repeatable and offline.
- **Songs.** Add songs you like, by search or by their YouTube link (lyrics from [LRCLIB](https://lrclib.net)). Reels plays
  them line by line over the video: tap a word for its meaning, save it, or open the line's breakdown. The gap game asks
  for the missing word. The heart keeps a line in Liked, which plays as reels of its own; Saved lines holds the ones to
  study. English comes from fans' translations where there is one, else from the PC's local AI or the iPhone's own
  translator, marked ✦.
- **Stats.** The days you studied, the reviews to come, whether it is sticking and where it slips. Also how much of the
  kanji, words and grammar in your songs you know, with the ones you meet most and don't know yet, and what you miss in
  practice.
- **Practice and the rest.** A shuffled practice session of six formats, number listening, lists (including course lists
  and a 1,500-word core vocabulary), notes on any kanji or word, a streak, and Home Screen and Lock Screen widgets, with a
  sentence and a lyric of the day. Tama the cat (with
  Yuki, a Shiba) walks the Tōkaidō road, one station per study day, and sends Hiroshige's prints home as postcards.

### AI explanations

Optional, for the lines the breakdown can't make clear. Tap **Explain** on a song line or a saved line for a short lesson on why it is
said that way, what a similar phrase would mean, and a pattern to remember. You can ask further, change how it explains, and
prepare whole songs for offline.

- **Your own key.** It uses an OpenAI or Anthropic API key that you type in under Settings → AI help. A ChatGPT or Claude
  subscription doesn't include API use. The key stays in the iPhone's keychain, never in a backup or sync.
- **A hard limit.** The app counts the highest possible cost before each request and refuses one that would pass your
  monthly limit ($20 at most). It can't see the key's use elsewhere, so set a limit at the service too.
- **What is sent.** Only when you tap, or for songs you pick: the line, the lines around it, its English and breakdown, the
  song's name and your lesson number.
- Answers are marked ✦, can be wrong, and are never used in quizzes or grading. They are kept on the phone and in your backups.

## Onigi Reader (the PC)

Onigi Reader is for learning from what you already watch and read. It runs KanjiApp's own breakdown, dictionary and
scheduling code, so a word means the same thing on both devices.

**Reading and watching**
- **The overlay.** Japanese subtitles on YouTube and Netflix become clickable lines with furigana. The same overlay runs
  on local video (including subtitles inside MKV files), the text reader, EPUB books and, with your permission, any web
  page.
- **Subtitle files.** Where a site has no Japanese track, drop an `.srt`, `.vtt` or `.ass` file on the video; timing
  tools are built in.
- **The word popup.** Click a word for its furigana, pitch accent, meanings (the one that fits the line's English
  first), how it was conjugated, the grammar in the line, and its kanji with your writing stage. From there you can mark
  it known, save it or hear it.
- **Known words.** Underlines show new, learning and known words, and a badge shows how much of the video you
  understand. The first run offers a starting point (words you already hold cards for, up to N5 or N4, or the core
  1,500) so day one isn't all underlines.
- **The panel beside the video.** The whole transcript with per-line comprehension, lines with exactly one new word
  marked as the best to save, and the new words in the episode, which you can mark or save before you watch it. A line's
  sentence card shows its structure, conjugations and grammar without pausing the video.
- **Songs.** A lyrics panel for Apple Music and YouTube music videos.

**Saving**
- Save a word or a whole line in one click. It arrives on the phone as a flashcard or a saved line, and Mined lines in
  Study lists everything you have collected, by source.

**Study.** Pages made for a wide screen, keyboard and pen tablet, over the same data as the phone:
- **Review and practice:** flashcards and kanji writing with the pen (shortcuts for every grade), plus compounds,
  readings, listening and fill-the-gap drills.
- **Words, kanji, grammar and lists:** a sortable table of the words you have met with a pane beside it, a kanji grid
  with the full-screen practice sheet, grammar patterns and the reference pages, and lists, including Shirabe Jisho
  imports.
- **Breakdown:** the sentence as an interlinear gloss, with the patterns it uses.
- **Stats, six daily puzzles and Tama's journey map.**
- **Ctrl+K** opens a palette for any page, kanji, word, list or grammar pattern; hovering a kanji anywhere shows its
  preview.

**More analysis.** The PC adds a morphological parser (UniDic), people's names (JMnedict) and phrase structure to the
shared breakdown. It can also use an optional local AI (Ollama, off by default) that only translates, marked ✦: lines that
have no English, and whole songs, also when the phone asks for one over the home Wi-Fi.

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

**Quick install (Google Chrome only):**

1. Download `onigi-reader-<version>.zip` from the latest `reader-v…` release under the repository's **Releases**
   and unzip it to a folder you will keep (Chrome reads the extension from there).
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose that folder.
3. **To update**, download the new zip, unzip it over the same folder, and press the reload arrow on the extension's card.

The release is built by the **Onigi Reader release** workflow (Actions tab → Run workflow). It already includes the
better breakdown (UniDic and names) below; only the AI translations through Ollama are left to set up.

**Build it yourself** (to change the code). You need
[Node.js](https://nodejs.org) 22.5 or later, [Git](https://git-scm.com) and Google Chrome.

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

- **AI translations** for lines and songs that have no English: install [Ollama](https://ollama.com), run
  `ollama pull gemma4:e4b` (or `gemma4:26b` if you have the memory), and set the `OLLAMA_ORIGINS` environment
  variable to the address shown in the Reader's **Settings → Set up Ollama**. Then restart Ollama and turn the AI on
  in Settings. Lines it translates are marked ✦.

### Moving your data between devices

- **iPhone and iPad:** turn on **Settings → Sync & backups → Sync with my other device** on both. They sync whenever both apps are open on the same Wi-Fi
  ([docs/sync.md](docs/sync.md)).
- **Phone and PC, over Wi-Fi:** in KanjiApp, turn on **Settings → Sync & backups → Link with Onigi Reader**. It shows an address such as
  `192.168.1.23:8765`. Type that address once into Onigi Reader under **Data → Link with KanjiApp**, and allow
  Chrome's local-network prompt. They sync whenever KanjiApp is open at home. The link has no pairing and no
  encryption, so use it only on a network you trust.
- **With files:** export a backup on one device and **Merge** it on the other (KanjiApp: Settings → Sync & backups). Merging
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
| `modules/`, `targets/` | Native code for the installed app: Pencil detection, text recognition, sync, on-device translation, widgets |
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
