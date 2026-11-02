# Docs: what is what

Start with **CLAUDE.md** (how the app is built, the rules) and **work-plan.md** (what is being done, by track).
Everything else is a feature doc: open it when you work on that feature.

## Where things stand

| Doc | What it is | Kind |
|---|---|---|
| [work-plan.md](work-plan.md) | Tracks (garden, songs, shop, stats, phone fixes…), steps, which model to use, progress and handoffs, checks before a merge | **Start here for "what next"** |
| [roadmap.md](roadmap.md) | Decisions made so far and the list of phone-app ideas ("Next for the phone app") | Short, rarely changes |
| [testing-checklist.md](testing-checklist.md) | What to try by hand on the phone and iPad after a release | Checklist |

## The phone app (KanjiApp)

| Doc | What it is |
|---|---|
| [fsrs-optimization.md](fsrs-optimization.md) | How review scheduling works, and the steps to optimize it from a backup |
| [garden.md](garden.md) | The garden and journey on the phone (Tama), and how to add a gift, scene or road |
| [widgets.md](widgets.md) | Home Screen and Lock Screen widgets |
| [sync.md](sync.md) | iPhone ↔ iPad sync |
| [ios-sideload.md](ios-sideload.md) | Building the IPA and installing it with SideStore |

## Onigi Reader (the PC app, `reader` branch only)

| Doc | What it is |
|---|---|
| [pc-reader.md](pc-reader.md) | **The big one.** The plan (goals, decisions, architecture, the breakdown, songs, security) and, in section 16, what is actually built |
| [pc-garden.md](pc-garden.md) | The garden on the PC: design, steps, handoff (section 11) |
| [pc-garden-journey.md](pc-garden-journey.md) | The painted route map for the journey |
| [pc-shop.md](pc-shop.md) | The shop (土産屋): design and handoff |
| [daily-games.md](daily-games.md) | The six daily puzzles in Study |

## Files, not docs

- `spikes/s6/`: results of the local-AI trial (paused 2 November 2026). Keep them until S6 is resumed or dropped.
- `pc-garden-art/`: painted plates and HTML sheets the garden art is drawn from.
- `vocabulary/`: Minna no Nihongo word lists used by the course presets and their tests.

## Rules for keeping this small

- One place per fact: the architecture is in CLAUDE.md, the next steps are in work-plan.md, a feature's detail is in its own doc. Do not copy a table from one into another (that is how the old roadmap went stale).
- A finished plan gets a status line at the top and stays only if the code does not explain itself; otherwise delete it.
- No loose screenshots in `docs/`; a picture a doc uses lives beside it in a folder named after the doc.
