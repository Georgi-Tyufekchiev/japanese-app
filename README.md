# KanjiApp

An iPhone and iPad app for learning Japanese, built around writing kanji by hand. It runs entirely on the
device: no account, no server, no ads, no tracking. Your progress lives in a local database and moves between
devices through backups or local Wi-Fi sync.

Built with React Native and Expo (TypeScript), developed on Windows, and installed by sideloading.

## What it does

**Writing.** Write each kanji with a finger or Apple Pencil on a gridded canvas. The stroke order plays as an
animation, and after you reveal the answer the app points out strokes written backwards or out of order. Reviews
are scheduled with [FSRS](https://github.com/open-spaced-repetition/fsrs4anki/wiki), the algorithm Anki uses, and
each kanji moves through five stages from Starting to Mastered. New kanji are introduced and traced before they are
ever tested. A practice sheet with large squares is made for an iPad and Pencil, with palm rejection.

**Flashcards.** Recognition cards for kanji and words on the same FSRS scheduler, with an adjustable target
retention. Word cards can also be reviewed by listening or by recall from the English. A "My words" deck holds
words you pick yourself or import from a Shirabe Jisho export.

**Dictionary.** The 2,780 Jōyō and Jinmeiyō kanji (readings, meanings, stroke order, radicals, components and
lookalikes) and about 38,000 words with furigana, example sentences, pitch accent, and synonyms and antonyms.
Search accepts kanji, kana, romaji and English.

**Verbs and adjectives.** Full conjugation tables generated in code, transitive and intransitive pairs, irregular
forms highlighted, and short grammar notes.

**Sentence breakdown.** Paste a sentence (or read one from a photo) and the app splits it into words, undoes the
conjugations step by step (食べられなかった → 食べる → potential → negative → past), explains particles,
adds furigana, and describes the sentence's structure in plain English. No machine learning: every possible split
is scored against the dictionary and statistics from an example corpus, so it is fast, repeatable and offline.

**Grammar and more.** 63 grammar patterns from N5 to N3 with examples found in real sentences, the こそあど
table, counters and numbers, and drills for compounds, cloze, readings and listening.

**Around the edges.** Lists (including Minna no Nihongo course lists and a 1,500-word core vocabulary), notes on
any kanji or word, known-word tracking, a daily plan with a streak, Home Screen and Lock Screen widgets, and a
small garden where each kanji you study grows as a plant while a cat named Tama walks the Tōkaidō road, one
station per study day, bringing back Hiroshige's prints as postcards.

## Running it

You need Node.js 20 or later.

```sh
npm install
npx expo start
```

Open the project in [Expo Go](https://expo.dev/go) on an iPhone or iPad. Everything works there except the
features that need native code: widgets, iPhone ↔ iPad sync, telling Apple Pencil from a finger, and reading text
from photos.

### Installing it as an app

A GitHub Actions workflow ([`.github/workflows/ios-unsigned-ipa.yml`](.github/workflows/ios-unsigned-ipa.yml),
run by hand) builds an unsigned `.ipa` on a cloud Mac, so no Mac is needed. Sign and install it with a free
Apple ID through [SideStore](https://sidestore.io); [docs/ios-sideload.md](docs/ios-sideload.md) walks through it.

### Rebuilding the dictionary

`assets/dict.db` is committed, so this is only needed to change the dictionary. The build downloads the sources
(cached in `.etl-cache/`) and takes a few minutes:

```sh
npm run db:build
```

## Checking changes

```sh
npm test                          # unit and integration tests (the integration suite runs against dict.db)
npm run typecheck
npx expo lint --max-warnings 0
```

## How it is put together

| Folder | What is in it |
|---|---|
| `app/` | Screens, with file-based navigation (Expo Router) |
| `components/` | UI building blocks; `canvas/` holds the writing surfaces and stroke player |
| `services/db/` | SQLite queries, migrations, backup, sync merge |
| `services/srs/` | FSRS scheduling for writing and flashcards |
| `utils/` | Pure logic: conjugation, sentence breakdown, grammar, furigana, stroke feedback |
| `scripts/` | The dictionary build (ETL) and other tools that run on the PC |
| `modules/`, `targets/` | Native code for the installed app only: Pencil detection, text recognition, sync, widgets |

The app keeps two SQLite databases: `dict.db`, read-only reference data built by the ETL, and `user.db`,
everything you have learned. Logic is plain TypeScript with no React Native imports, so it can also run on a PC.
[CLAUDE.md](CLAUDE.md) is the detailed reference for the architecture, data model and design rules.

### Docs

- [docs/ios-sideload.md](docs/ios-sideload.md): building and installing the app
- [docs/fsrs-optimization.md](docs/fsrs-optimization.md): how reviews are scheduled, and tuning FSRS to your own history
- [docs/sync.md](docs/sync.md): syncing an iPhone and an iPad
- [docs/widgets.md](docs/widgets.md): the Home Screen and Lock Screen widgets
- [docs/garden.md](docs/garden.md): the garden and Tama's journey
- [docs/testing-checklist.md](docs/testing-checklist.md): the pass to run after installing a build
- [docs/breakdown.md](docs/breakdown.md): the sentence breakdown and the sentence card
- [docs/README.md](docs/README.md): which doc is which (start here)
- [docs/work-plan.md](docs/work-plan.md): what is built and what is next, the releases and the decisions
- [docs/pc-reader.md](docs/pc-reader.md): Onigi Reader, the companion Chrome extension for the PC (in `reader/`), and
  its other docs listed in docs/README.md

## Status

A personal project, built for one learner's daily study and shared as is. It targets iOS only; Android is not
tested. Issues and suggestions are welcome, but there is no promise of support.

## Licence

Copyright © 2026 Georgi Tyufekchiev.

KanjiApp is free software: you can redistribute it and/or modify it under the terms of the
[GNU General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version. In short: you may use, change and share it, but if you distribute
an app built from this code, its source code must be released under the same licence.

The dictionary data and the prints come from other projects and keep their own licences (the built `dict.db` is
CC BY-SA 4.0). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the full list and attributions.
