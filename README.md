# KanjiApp

A personal iPhone and iPad app for learning Japanese: writing kanji by hand with stroke-order feedback,
spaced-repetition reviews, flashcards, verbs and adjectives with their forms, a sentence breakdown and
grammar patterns. Built with React Native and Expo, developed on Windows, run in Expo Go or sideloaded.

## Run it

```sh
npm install
npx expo start      # scan the QR code with Expo Go on the iPhone
```

The dictionary (`assets/dict.db`) is committed. To rebuild it from the sources (KANJIDIC2, KanjiVG, JMdict,
the Tanaka corpus and others; downloads are cached in `.etl-cache/`):

```sh
npm run db:build
```

## Check it

```sh
npm test                          # unit + integration tests (the integration suite uses the built dict.db)
npm run typecheck
npx expo lint --max-warnings 0
```

## Install it as an app

GitHub Actions builds an unsigned `.ipa` on demand; SideStore signs it with a free Apple ID.
See [docs/ios-sideload.md](docs/ios-sideload.md).

## Docs

- [CLAUDE.md](CLAUDE.md): architecture, data model and design rules (the reference for changes)
- [docs/ios-sideload.md](docs/ios-sideload.md): building and installing the app
- [docs/fsrs-optimization.md](docs/fsrs-optimization.md): how reviews are scheduled, and optimizing FSRS to your own history (what to do and when)
- [docs/testing-checklist.md](docs/testing-checklist.md): the pass to run after installing a build
- [docs/roadmap.md](docs/roadmap.md): what exists, what comes next, and the plan for a PC reader
