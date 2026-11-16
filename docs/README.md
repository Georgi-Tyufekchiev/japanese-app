# Docs: what is what

Start with **CLAUDE.md** (how both apps are built, the rules) and **[work-plan.md](work-plan.md)** (what is built,
what is next, releases, decisions). Everything else is a feature doc: open it when you work on that feature. Both
apps live on one branch, `main`.

## Status and checks

| Doc | What it is |
|---|---|
| [work-plan.md](work-plan.md) | **The only status doc**: how we work, built, next, not yet checked by hand, releases, known limits, decisions |
| [testing-checklist.md](testing-checklist.md) | What to try by hand: KanjiApp after installing a build, Onigi Reader in a real Chrome |

## Shared by both apps

| Doc | What it is |
|---|---|
| [breakdown.md](breakdown.md) | The sentence breakdown, the sentence card, the local AI's translation on the PC, the plan for a real parser, and the plan for spoken lines (Q7–Q12) |
| [fsrs-optimization.md](fsrs-optimization.md) | How review scheduling works, and the steps to optimize it from a backup |

## KanjiApp (the phone and iPad)

| Doc | What it is |
|---|---|
| [journey.md](journey.md) | Tama's journey on the phone (Tama, Yuki, postcards, souvenirs), and how to add a souvenir or road |
| [widgets.md](widgets.md) | Home Screen and Lock Screen widgets |
| [sync.md](sync.md) | iPhone ↔ iPad sync |
| [ios-sideload.md](ios-sideload.md) | Building the IPA and installing it with SideStore |

## Onigi Reader (the PC, `reader/`)

| Doc | What it is |
|---|---|
| [pc-reader.md](pc-reader.md) | **The big one**: goals, decisions, features, the link with KanjiApp, architecture, UI, security, testing |
| [pc-sources.md](pc-sources.md) | Subtitle files, local video, any page, the text reader, MKV, EPUB (built), Crunchyroll + Jimaku (planned) |
| [pc-garden.md](pc-garden.md) | Tama's journey on the PC: the route map (section 12), postcards, stamp book, sound |
| [daily-games.md](daily-games.md) | The six daily puzzles in Study, and Tama's teahouse |
| [pc-design-review.md](pc-design-review.md) | The plan for looking at the real PC reader, its design review, the discussion with Fable and the direction (U1 in work-plan.md) |
| [pc-redesign.md](pc-redesign.md) | The PC reader's redesign in steps (P0 to P11), from the brief in pc-design-review.md: how it is run, the choices, what each page is for |

## Files, not docs

- `pc-garden-art/`: painted plates and HTML sheets the PC art (Tama, Yuki, the garden scene that was removed) was drawn from.
- `vocabulary/`: the learner's Minna no Nihongo word lists, used by the course presets and read by
  `queries.integration.test.js`. Leave them in place.
- Spike results (`spikes/`) were deleted on 9 November 2026; they are in git history at commit `308d95f`.

## Rules for keeping this small

- One place per fact: the architecture is in CLAUDE.md, status in work-plan.md, a feature's detail in its own doc.
  Do not copy a table from one into another.
- A section that moves keeps working citations: `npm test` runs `scripts/__tests__/docCitations.test.js`, which fails
  on any `<doc>.md <n.n>` that names no heading and on any `docs/*.md` that doesn't exist.
- A finished plan becomes the "as built" text of its feature doc; progress logs and session handoffs don't stay in
  docs (the commit says what was done, work-plan.md what is left).
- No loose screenshots in `docs/`; a picture a doc uses lives beside it in a folder named after the doc.
