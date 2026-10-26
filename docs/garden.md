# Garden & journey: the plan

Status: planned 26 October 2026, build not started. Style: **ink** (墨絵), chosen over pixel and text after mockups
(design canvas "Garden Art Styles": https://claude.ai/artifact/RbxwpMWMGHiwwD2JHLLJY1, screens "A · Ink" and
"A · Ink — the cat comes home"). The rules shared with Onigi Reader are in `docs/pc-reader.md` 4.11; this file is the
phone's build plan and must keep to them.

## 1. What it is

A small game world that shows the learning instead of adding work to it:

- **庭 the garden**: every started kanji is a plant. It grows with its writing box and looks thirsty when its writing
  review is due. Reviewing waters it.
- **猫 Tama, the cat**: lives in the garden. When the day's reviews are done, it sets off along the 東海道.
- **The journey**: the next day Tama is back with a postcard (Hiroshige's print of the station reached) and a hanko for
  the 御朱印帳, the stamp book.

The daily loop: open the app, Tama is back with a postcard, study, Tama leaves again. Looking takes seconds; the only
"work" is the reviews the learner does anyway.

## 2. Rules

- **Computed, never stored** (pc-reader 4.11): plants from `writing_progress`, thirst from the due date, the journey from
  the review log and the date. No new table, no migration, no backup or sync change. The same history gives the same
  garden and stamp book on iPhone, iPad and the PC.
- **Kind**: nothing dies, nothing is lost. A demoted kanji's plant gets smaller ("resting"), a missed day only means
  Tama naps at home. No penalties, no streak pressure, no notifications.
- **No coins, shop or grinding.** Decorations come with the journey, never bought.
- **Never in the way**: the garden is a Dashboard card and its own screen; sessions and drills don't change.
- **Shared code first**: rules in pure `utils/` files under the lint rule (CLAUDE.md, 6.4 of pc-reader.md).

## 3. The garden

### 3.1 Plants

| Writing box | Stage | Kanji label |
|---|---|---|
| — (today's new kanji, not started) | seed | 種 |
| 1 Learning | sprout | 芽 |
| 2 Familiar | young plant | 苗 |
| 3 Confident | bud | 蕾 |
| 4 Strong | flower (season's flower) | 花 |
| 5 Mastered | bonsai tree | 樹 |

- **Seeds** are today's new kanji still waiting (`TodayPlan.writing.fresh`), not stored kanji.
- **Thirsty**: the writing review is due today or earlier (`WRITING_DUE_DATE_SQL`, the same rule as the queue). It droops
  a little, faded, under a blue drop. Watering it means reviewing it.
- **Tricky kanji** (the existing trouble rule) get a bamboo stake, 添え木: supported, never shown as failing.
- Stage colours stay quiet (ink, moss, the season's flower). The box colours stay on the badges and ladder.

### 3.2 Beds

- One bed per JLPT level that has started kanji (N5 … N1), plus 他 for kanji without a level.
- **The scene** shows one bed at a time (chips above it; default: the bed with the most thirsty plants, else the
  lowest level). It holds up to 9 plants: thirsty ones first, then the most grown, then by kanji id, so watering is
  always visible. Mockup lesson: the plants stand in their own front bed, at least 1.25x, and the scene never shrinks.
- **The Beds table** under the scene: stage counts per bed (as in the mockup). Tapping a bed opens its page: every plant
  in a grid with its kanji under it; tapping one opens the kanji page.

### 3.3 Water

The "N plants are thirsty · Water" row starts the Dashboard's Study flow (writing, then flashcards). When nothing is
due: "All watered" and a short kaomoji note.

### 3.4 Seasons

From the date alone (`seasonFor(date)`): spring Mar–May sakura petals, summer Jun–Aug green and hydrangea, autumn
Sep–Nov 紅葉 maple, winter Dec–Feb snow and plum. The flower stage takes the season's flower (chrysanthemum in autumn).

### 3.5 Decorations

Earned by stations reached, so they only ever accumulate (box counts can go down, the journey can't):

| Stations | Decoration |
|---|---|
| 3 | stepping stones |
| 8 | stone lantern 灯籠 |
| 15 | water basin 蹲踞 with bamboo spout |
| 25 | koi pond |
| 35 | stone bridge |
| 45 | tea house 茶室 |
| 54 (Kyoto) | torii |

## 4. Tama and the journey

### 4.1 Derivation

- **Study day**: a local day with at least one review, practice included: the streak's definition (`review_log`,
  `date(reviewed_at, 'localtime')`).
- **Stations reached** = study days before today, capped at 54. Stations: 0 日本橋 (home), 1–53, 54 京都 三条大橋:
  55 prints in Hiroshige's Hōeidō edition.
- **Tama's state today**:

| Today | State | Shown |
|---|---|---|
| studied yesterday, not yet today | back | "ただいま！" with the new postcard |
| not studied yesterday or today | home | napping, "back from <station>" |
| studied, reviews left | getting ready | "A few more reviews and Tama sets off for <next>" |
| studied, nothing left | away | empty cushion, paw prints, "on the way to <next>" |

  Today's study counts at midnight even if reviews were left (kind); the visible departure is the reward for finishing.
- **Postcards**: the newest station's postcard is "new" while today has no study yet. No "seen" flag is stored.
- **After Kyoto**: the 中山道 (Kisokaidō, 69 stations, Eisen and Hiroshige, public domain) as the second road;
  until it is built, Tama rests in Kyoto and the stamp book is complete.

### 4.2 The postcard

As in the mockup: "ただいま！", the print, a hanko with the station name, "Station N of the 53", and **a kanji from the
trip**: one kanji from the station's name or print, with the learner's plant stage for it ("In your garden: 蕾 a
bud") and a tap to its kanji page. Then "Put in stamp book" (just closes) and the stamp book.

### 4.3 The stamp book

A grid of 55: earned stations show the print thumbnail with its hanko, the rest a faint outline with the station
name. Tapping an earned one opens its postcard.

### 4.4 Tama's notes

Short kaomoji lines (`(=^･ω･^=)`, `(=^-ω-^=) zzz`, `ε=ε=┌(=^･ω･^)┘`) chosen by state and the date (`dayIndex`), kept
with the other phrases in `utils/encouragement.ts`. Tama has no pronoun in the copy, only the name.

## 5. Code layout

Shared (pure, no React Native; tests in `utils/__tests__/`):

- `utils/garden.ts`: `stageForBox`, `bedsFrom(plants)`, `sceneSample(bed, 9)`, `seasonFor(date)`,
  `decorationsFor(stations)`.
- `utils/journey.ts`: `stationsReached(studyDays, today)`, `catState(...)`, `postcardFor(station)`.
- `utils/tokaido.ts`: the 55 stations (index, name, reading, romaji, print title, featured kanji, short note), hand-made.

Database (`services/db/garden.ts`, reads `connection.ts`, runs on node:sqlite in the tests):

- `getGarden(now)`: started kanji with id, literal, JLPT, box, thirsty, tricky (one query over `writing_progress` and
  `dict.kanji`, trouble as in `getTroubleKanji`); seeds from `getTodayPlan`.
- `getJourney(now)`: count of study days before today, whether yesterday and today were study days, and today's plan
  left (reuses `getTodayPlan`).

Phone only:

- `components/garden/`: `GardenScene` (backdrop, season, decorations, bed, veranda), `Plant` (stage, thirsty, stake),
  `Cat` (asleep, ready, away, back with a postcard), `Decorations`, `Hanko`, `Postcard`.
- Screens: `app/garden/index.tsx` (the garden), `app/garden/bed/[level].tsx`, `app/garden/postcard/[station].tsx`,
  `app/garden/stamp-book.tsx`. A `GardenCard` on the Dashboard (scene preview, thirsty count, Tama's line) opens it.
- Theme: garden tokens in `constants/theme.ts` (moss, soil, wood, stone, light and dark). Ink = `colors.text`, paper =
  `colors.surface`, so dark mode comes from the tokens. Tama is a white calico with an ink outline: it shows on both.
- Motion: plants brush in on first show (dash offset, as `DrawnKanji`), thirsty plants droop slowly, seasonal
  leaves or petals fall, Tama breathes; all off with Reduce Motion (`useReducedMotion`). Light haptic on Water.

If a stored choice is ever added (renaming Tama), it goes in the `ui` settings, which already travel in backups and
sync.

## 6. The prints

- 55 prints of the Hōeidō Tōkaidō. Free scans: the Met Open Access (CC0), the Rijksmuseum, the Library of Congress.
  Record each print's source and licence in `assets/prints/sources.json`.
- `scripts/prints/fetch.js`: downloads into `.etl-cache/prints/`, resizes to 720 px wide JPEG (~60–90 KB each,
  ~4 MB total) with `sharp` (dev dependency), writes `assets/prints/NN.jpg`. The output is committed like `dict.db`;
  `assets/prints/index.ts` maps station numbers to `require`d images (phone only).
- Spike first: check a free scan exists for all 55, from one edition where possible.

## 7. Tests

- Unit: stage per box, scene order (thirsty first), season boundaries, decorations, every `catState` row including
  midnight and a long break, station cap, `tokaido.ts` sanity (55 entries, each featured kanji in its station's name or
  note).
- Integration (`services/db/__tests__/garden.integration.test.js`, against the built `dict.db`): plants and thirst
  from real `writing_progress` rows, study days from `review_log` incl. practice, the same garden after a backup
  round trip.

## 8. Build steps

1. Spike: the prints' sources (6). Pick and record them.
2. `utils/tokaido.ts`, `utils/garden.ts`, `utils/journey.ts` + unit tests.
3. `services/db/garden.ts` + integration test.
4. Garden tokens; `components/garden/` drawings (redraw the mockup in react-native-svg, light and dark).
5. Garden screen and the Dashboard card; the bed page.
6. Prints: fetch script, assets, postcard screen, stamp book.
7. Motion, haptics, Tama's notes.
8. Docs: a CLAUDE.md item, `docs/testing-checklist.md` steps, mark pc-reader 4.11 as built on the phone.

Later: the 中山道; a "Tama is back" line in the Today widget; the PC's map and explorable garden (pc-reader 4.11).

## 9. Decisions (confirmed by the learner, 26 October 2026)

- **Does a day count if reviews were left?** Yes, any study day counts; finishing is rewarded by seeing Tama leave.
- **A postcard every study day** (~2 months to Kyoto): yes, it makes the daily loop. Revisit if it feels too fast.
- **Tama's name**: fixed for now; renaming later through the `ui` settings.
- **Own tab?** No: a Dashboard card plus its screen keeps the tabs as they are.
