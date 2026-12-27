# Docs: what is what

The architecture, data model and rules are in [rules.md](rules.md) (the essentials in [CLAUDE.md](../CLAUDE.md)); the project's overview is the
[README](../README.md). These docs hold each feature's detail as built, the status, and the designs not built yet.

## Status and plans

| Doc | What it is |
|---|---|
| [work-plan.md](work-plan.md) | **Start here**: how we work, what is built, what is next, what needs a look by hand, releases, decisions |
| [rules.md](rules.md) | The architecture and every feature's rules in detail (CLAUDE.md is the short form): read the item for the area you change |
| [reels-roadmap.md](reels-roadmap.md) | Remaining iPhone release checks, performance work and four independent feature plans |
| [claude-reels.md](claude-reels.md) | Claude handoff and completed N5 work |
| [reels-next.md](reels-next.md) | Reels regression cases and local dictionary rebuild checklist |
| [reels-phone-plan.md](reels-phone-plan.md) | iPhone validation, startup measurements and one UX experiment |
| [n5-word-review.md](n5-word-review.md) | Review of 27 N5 word flags |
| [reels-n5-plan.md](reels-n5-plan.md) | KanjiApp action plan for N5 learners, implementation steps and reproducible quiz examples |
| [japanese-quality.md](japanese-quality.md) | **Read before touching the breakdown, meanings or quizzes**: which word and meaning a sentence uses, what may be asked, how accuracy is measured |
| [AI explanations](ai-explanations.md) | Built (phone): explaining a line's particles, the spending limit, where the API key is |
| [Batch C · PC song preparation](batch-c-song-translation.md) | Built: how the reader prepares a song's English, the translation benchmark and the acceptance tests · [full roadmap](local-japanese-quality.md) |
| [japanese-mistakes.md](japanese-mistakes.md) | Japanese errors, contrasting meanings and regression checks for future builds |
| [lesson-and-speaking.md](lesson-and-speaking.md) | The lesson page and lesson notes (2.15.0, built) |
| [speaking.md](speaking.md) | Cards answered aloud, the one speaking feature (the rest removed in 2.19.0) |
| [navigation-redesign.md](navigation-redesign.md) | As built: the six tabs, the side panel and iPad column, where each page lives, the old routes as redirects |
| [example-sentences.md](example-sentences.md) | As built: a quality score for every corpus sentence (ETL) and one learner-aware rule for choosing examples |
| [tatoeba.md](tatoeba.md) | The switch of the stored sentences from the Tanaka file to Tatoeba: sources, linking, the store, attribution, AI-written lines (T1-T6) |
| [example-words.md](example-words.md) | As built: a word score for a kanji's example words and new word cards (`learn_rank`), the reading-match fixes, word JLPT levels from Waller's lists |
| [db-performance.md](db-performance.md) | Planned: faster Today, Journey, sync and restore (local days as ranges, work done once, replays and imports in bulk), steps D0–D6 |
| [stats.md](stats.md) | The phone's Stats page (2.25.0): keeping up (study calendar), in your songs (what is met most and known), next 14 days, is it sticking, in practice, where it slips; what is shared with the PC and what stays there |
| [number-listening.md](number-listening.md) | Number listening (2.23.0): hear a number, price, time, date or counted thing and type it, from Counters & numbers in both apps; the generator and its seeded randomness |
| [grammar-drill.md](grammar-drill.md) | The lesson grammar drill as built (2.21.0): particles and forms from the lesson page, an offline sentence pool, `practice_log` v24, backup v17, noun and adjective forms |
| [songs.md](songs.md) | Songs: lyric reels (built, section 11) and the gap game (built, section 12), from songs the learner adds, in the Songs tab (15); the PC prototypes (section 9) and the decisions after them (10) |
| [later.md](later.md) | Designs not built yet: the Dynamic Island, the Japanese house, more roads, daily games on the phone, more PC sources |
| [testing-checklist.md](testing-checklist.md) | What to try by hand after installing a build, and what the reader's e2e can't reach |

## Shared by both apps

| Doc | What it is |
|---|---|
| [breakdown.md](breakdown.md) | The sentence breakdown and the sentence card, the local AI, the PC's parser, spoken lines |
| [fsrs-optimization.md](fsrs-optimization.md) | How reviews are scheduled, and tuning FSRS to the learner's own history |
| [daily-games.md](daily-games.md) | The six daily puzzles (on the PC) and Tama's teahouse; the results sync through the phone |

## KanjiApp (the phone and iPad)

| Doc | What it is |
|---|---|
| [practice.md](practice.md) | The Choose a drill row and sheet, the shuffled session, `practice_log` |
| [guided-session.md](guided-session.md) | The one Start on Today: Remember, Practise, Say it, For real around one grammar pattern |
| [journey.md](journey.md) | Tama's journey (Tama, Yuki, postcards, souvenirs), and how to add a souvenir or road |
| [widgets.md](widgets.md) | Home Screen and Lock Screen widgets |
| [sync.md](sync.md) | iPhone ↔ iPad sync, and the link with Onigi Reader |
| [ios-sideload.md](ios-sideload.md) | Building the IPA and installing it with SideStore |
| [ui-standard-phone.md](ui-standard-phone.md) | The interface standard every session follows on the phone: direction, spacing, colour, type, icons, copy, controls, motion, accessibility, known gaps, checklist |
| [phone-ui-overhaul.md](phone-ui-overhaul.md) | The 3.0 redesign: the direction, every screen, the findings, what was checked and what only an iPhone can confirm |

## Onigi Reader (the PC, `reader/`)

| Doc | What it is |
|---|---|
| [pc-reader.md](pc-reader.md) | **The big one**: goals, decisions, features, the link with KanjiApp, architecture, UI, security, testing |
| [pc-next/](pc-next/) | New desktop redesign plan for Claude, nine-screen visual reference and acceptance checks |
| [pc-redesign.md](pc-redesign.md) | The design: the brief, the scales, what each page is for, what each redesign step built, the review it came from, the look tool |
| [ui-standard-pc.md](ui-standard-pc.md) | The interface standard every session follows in `reader/`: the craft rules on top of the brief and scales, the overlay, known gaps, checklist |
| [pc-sources.md](pc-sources.md) | Subtitle files, local video, any page, the text reader, Looked up 3+, MKV, EPUB, names |
| [pc-garden.md](pc-garden.md) | Tama's journey on the PC: the painted route map, the stamp book, the postcards, sound |

## Files, not docs

- `pc-garden-art/`: the HTML sheets the PC art was drawn from (`tama.dc.html`: Tama and Yuki; `scene.dc.html`: the
  scene's palette, time of day and weather).
- `vocabulary/`: the learner's Minna no Nihongo word lists (Japanese and JMdict English only), used by the course
  presets and read by `queries.integration.test.js`. Leave them in place. The annotated notes version is local only.
- Local and gitignored: `pics/`, `pc-design-review/` (the review's screenshots), backup files.

## Rules for keeping this small

- **One place per fact**: the architecture and rules are in rules.md (CLAUDE.md keeps only the essentials), status in work-plan.md, a feature's detail in its own doc,
  and a design not built yet in later.md. Don't copy a table from one into another.
- **Citations must work**: a section that moves keeps working citations. `npm test` runs
  `scripts/__tests__/docCitations.test.js`, which fails on any `<doc>.md <n.n>` that names no heading and on any
  `docs/*.md` that doesn't exist. Numbered sections that code cites keep their numbers.
- **Finished plans**: a finished plan becomes the "as built" text of its feature doc. Progress logs, session handoffs and
  dated "built on" notes don't stay in docs: the commit says what was done, and work-plan.md says what is left.
- **Pictures**: no loose screenshots in `docs/`. A picture a doc uses lives beside it in a folder named after the doc.
