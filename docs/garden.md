# Garden & journey: the plan

Status: built (26 October 2026); improve after use on the phone. Style: **ink** (墨絵). The look was settled over four rounds of mockups on the design canvas
"Garden Art Styles" (https://claude.ai/artifact/RbxwpMWMGHiwwD2JHLLJY1); **round 4 is the design** ("Tama's basket",
"Dashboard B · with gifts", "Garden · with gifts", "Gifts from the road"). Lessons from the earlier rounds: a drawn
landscape looked like clip art, an upright cat looked like a person in a suit, and plants you can't tie to a kanji
miss the point. So the garden is a shelf of kanji pots, Tama is round (curled up or a loaf, in a basket), and the
journey's rewards are gifts that sit on the shelf or the Dashboard. The rules shared with Onigi Reader are in
`docs/pc-reader.md` 4.11; this file is the phone's build plan and must keep to them.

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
- **No coins, shop or grinding.** Gifts come with the journey, never bought.
- **Never in the way**: on the Dashboard, Tama is one row at the bottom of the Today card; the garden is its own
  screen; sessions and drills don't change.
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

### 3.2 The shelf and its beds

- **Every plant is a pot with its kanji written on it** (Mincho, on the pot's front), so the learner sees exactly
  which kanji is a sprout, a flower or thirsty. A thirsty pot has dry soil. Tapping a pot opens the kanji.
- One bed per JLPT level that has started kanji (N5 … N1), plus 他 for kanji without a level; chips pick the bed
  (default: the most thirsty, else the lowest level). A line says "N5 bed · 27 plants · 3 thirsty" with **Water**.
- **The shelf** shows three rows, five slots wide on a phone and more on a tablet (`shelfColumns`: about one slot per
  92 pt, up to 12; pots up to 84 pt). The top row starts with Tama's basket (two slots); gifts that live on the shelf
  take a slot each at the end.
- **It is the active shelf, however big the garden grows** (`shelfSample`): thirsty pots first, so watering is always
  visible, then the most recently watered (`last_review`, or the box set by hand), never-watered last. With 1,000
  kanji it still shows the 13–30 pots being worked on. **It is never bare**: when a bed is (nearly) all mastered, the
  most recently mastered kanji fill the free slots as bonsai, so Tama sits among a trophy shelf, not alone.
- **A bed's page** ("All N plants ›") groups the bed (`stageGroups`): its stage counts on top, then Thirsty, 芽, 苗,
  蕾 and 花, each showing two rows with "Show N more"; mastered kanji are a link to the grove.
- **Above the shelf**: the season's sprig hangs in from the right corner (sakura, green maple, red maple, snowy
  branch), the noren and the lantern once Tama has brought them.

### 3.3 Water

The "N plants are thirsty · Water" row starts the Dashboard's Study flow (writing, then flashcards). When nothing is
due: "All watered" and a short kaomoji note.

### 3.4 Seasons

From the date alone (`seasonFor(date)`): spring Mar–May sakura petals, summer Jun–Aug green and hydrangea, autumn
Sep–Nov 紅葉 maple, winter Dec–Feb snow and plum. The flower stage takes the season's flower (chrysanthemum in autumn).

### 3.5 Gifts (お土産)

Some stations send Tama home with a gift, mostly the place's real speciality. Earned by stations reached, so they only
ever accumulate (box counts can go down, the journey can't). Each finds a place on the shelf or the Dashboard:

| Station | Gift | Where |
|---|---|---|
| 2 川崎 | だるま daruma (the Kawasaki Daishi daruma market) | beside "Today" on the Dashboard; its second eye is painted at 京都 |
| 5 戸塚 | 風鈴 wind chime (found on the road) | hangs by the Dashboard greeting |
| 9 小田原 | 提灯 Odawara paper lantern | above the shelf, glowing at night |
| 10 箱根 | 寄木細工 marquetry box | on the shelf |
| 19 府中 | 湯呑 Shizuoka tea | on the shelf beside Tama's basket |
| 30 舞阪 | 招き猫 beckoning cat (found on the road) | on the shelf |
| 40 鳴海 | 有松絞り tie-dye noren with 庭 | across the top of the shelf |
| 54 京都 | 扇子 folding fan | behind the Dashboard greeting |

"Postcards & gifts" lists them: earned ones drawn with their story, the rest as a faint outline with their station.

### 3.6 The grove

A mastered kanji that isn't thirsty **graduates**: it leaves the shelf and becomes a leaf on **the kanji tree**
(`isGraduated`). When its review comes due it is back on the shelf to be watered (and its leaf is gone until then).

- **The tree** (`utils/kanjiTree.ts`, `KanjiTree`): a garden tree (niwaki) with a tapering trunk and **cloud pads** of
  foliage at its branch ends, so it reads as a tree from the first kanji; each mastered kanji is a leaf (or blossom)
  on a pad. Each kanji's pad and place on it are fixed from its id (`leafFor`, a seeded generator), so the tree only
  ever fills in. It grows on a log scale to full at 1,000 kanji (`treeGrowth`): the pads swell and the trunk thickens
  while the tree keeps filling its box (no empty space around a young tree); at most 700 leaves are drawn. Seasons
  (`SEASON_COLORS[season].pad / .leaves`): sakura, summer green, momiji, and a snowy pine with snow and some plum
  blossoms. The first version (leaves scattered over an invisible oval, maple stars) read as confetti on the iPad and
  was replaced; render previews of new tree shapes with `sharp` before shipping them.
- **Where**: "Your kanji tree" card under the shelf (beside it from 900 pt wide, an iPad in landscape), labelled with
  the grove's kanji (`groveKanji`: 木, then 林 from 20, 森 from 100); its page has the tree large and every mastered
  kanji by JLPT level, each level showing two rows with "Show N more". So the shelf stays about the present, and
  long-term progress has its own place.

## 4. Tama and the journey

### 4.1 Derivation

- **Study day**: a local day with at least one review, practice included: the streak's definition (`review_log`,
  `date(reviewed_at, 'localtime')`).
- **Stations reached** = study days before today, capped at 54. Stations: 0 日本橋 (home), 1–53, 54 京都 三条大橋:
  55 prints in Hiroshige's Hōeidō edition.
- **Tama's state today**:

| Today | State | Tama's basket |
|---|---|---|
| studied yesterday, not yet today | back | peeking over the rim, happy, a postcard leaning on the basket: "ただいま！" |
| not studied yesterday or today | home | curled up asleep, z z |
| studied, reviews left | getting ready | peeking over the rim, eyes open: "N more reviews and Tama sets off for <next>" |
| studied, nothing left | away | an empty basket with a folded note: "Off to <next>! Back tomorrow." |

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

Short kaomoji lines (`(=^･ω･^=)`, `(=^-ω-^=) zzz`, `ε=ε=┌(=^･ω･^)┘`) chosen by state and the date (`tamaNote`, over
`dayIndex`), with the other phrases in `utils/encouragement.ts`; shown on the Garden's Tama card. Tama has no
pronoun in the copy, only the name. Motion: a sleeping Tama breathes, the wind chime sways (`useIdleLoop`, `Sway` in
`components/Motion.tsx`, still with Reduce Motion); Water taps lightly.

## 5. Code layout

Shared (pure, no React Native; tests in `utils/__tests__/`):

- `utils/garden.ts`: `stageForBox`, `bedsFrom(plants)`, `shelfSample(plants, n)`, `stageGroups(plants)`,
  `isGraduated`, `groveKanji`, `grovePlants`, `seasonFor(date)`, `GIFTS`, `giftsFor(stations)`, `nextGift(stations)`.
- `utils/journey.ts`: `stationsReached(studyDaysBefore)`, `catState(...)`, `tamaStatus(...)`, `tamaLine(...)`.
- `utils/tokaido.ts`: the 55 stations (index, name, reading, romaji, print title, featured kanji, short note), hand-made.

Database (`services/db/garden.ts`, reads `connection.ts`, runs on node:sqlite in the tests):

- `getGarden(now)`: started kanji with id, literal, JLPT, box, thirsty, tricky (one query over `writing_progress` and
  `dict.kanji`, trouble as in `getTroubleKanji`); seeds from `getTodayPlan`.
- `getJourney(now)`: count of study days before today, whether yesterday and today were study days, and today's plan
  left (reuses `getTodayPlan`).

Phone only:

- `components/garden/`: `Plant` (stage, thirsty, stake), `Pot` (a plant in its pot with the kanji), `Tama` (the
  basket in its four states), `Gifts` (each gift's drawing), `GardenShelf` (the sprig, noren, lantern and the rows),
  `PotRow` (a row of pots on a plank), `KanjiTree` and `Grove` (the tree and its card), `TamaRow` (the Today card's
  row), later `Hanko`, `Postcard`. The tree's placement rules are shared: `utils/kanjiTree.ts`.
- Screens: `app/garden/index.tsx` (the garden), `app/garden/bed/[level].tsx`, `app/garden/grove.tsx`, later
  `app/garden/postcard/[station].tsx`
  and `app/garden/gifts.tsx` ("Postcards & gifts"). On the Dashboard, `TamaRow` at the bottom of the Today card opens
  the garden; the daruma, wind chime and fan decorate the Dashboard once earned.
- Theme: garden tokens in `constants/theme.ts` (moss, soil, wood, stone, light and dark). Ink = `colors.text`, paper =
  `colors.surface`, so dark mode comes from the tokens. Tama is a white calico with an ink outline: it shows on both.
- Motion: plants brush in on first show (dash offset, as `DrawnKanji`), thirsty plants droop slowly, seasonal
  leaves or petals fall, Tama breathes; all off with Reduce Motion (`useReducedMotion`). Light haptic on Water.

If a stored choice is ever added (renaming Tama), it goes in the `ui` settings, which already travel in backups and
sync.

## 6. The prints

- 55 prints of the Hōeidō Tōkaidō. Record each print's source and licence in `assets/prints/sources.json`.
- **Sources (spike, 26 October 2026)**: the National Diet Library's set (NDL Digital Collections, ids 1309861–1309914,
  public domain, one sheet per station) covers 54 of the 55; **原 Hara** comes from the Met (DP122187, CC0). Fetched
  through Wikimedia Commons, which mirrors both with licence metadata (category "The Fifty-three Stations of the
  Tōkaidō (Hoeidō Edition) original prints-variants"). Two NDL files on Commons are both titled 吉田: **1309881 is
  御油 Goyu** (its cartouche reads 御油), 1309866 is 吉田. Match stations by NDL id, never by the file title. The Met's
  own API blocks fast clients (403), so don't fetch from it directly.
- `npm run prints:fetch` (`scripts/prints/fetch.js`): finds each station's file by NDL id in the Commons category,
  downloads the 960 px thumbnail into `.etl-cache/prints/` (politely: Commons answers 429 to fast clients, so it
  pauses and honours Retry-After), re-encodes it with `sharp` (dev dependency) to 800 px JPEG at quality 72, and
  writes `assets/prints/NN.jpg` (60–85 KB each, 3.9 MB for all 55), `sources.json` and the generated `index.ts`
  (`PRINTS`, phone only). The output is committed like `dict.db`; `scripts/prints/__tests__/prints.test.js` checks
  it. Commons only serves fixed thumbnail sizes now and rejects the `qlow-` quality prefix, hence `sharp`.

## 7. Tests

- Unit: stage per box, scene order (thirsty first), season boundaries, decorations, every `catState` row including
  midnight and a long break, station cap, `tokaido.ts` sanity (55 entries, each featured kanji in its station's name or
  note).
- Integration (`services/db/__tests__/garden.integration.test.js`, against the built `dict.db`): plants and thirst
  from real `writing_progress` rows, study days from `review_log` incl. practice, the same garden after a backup
  round trip.

## 8. Build steps

1. ~~Spike: the prints' sources (6). Pick and record them.~~ Done: NDL + one Met print.
2. ~~`utils/tokaido.ts`, `utils/garden.ts`, `utils/journey.ts` + unit tests.~~ Done.
3. ~~`services/db/garden.ts` + integration test.~~ Done (`getGarden`).
4. Drawings in the round-4 design: garden tokens, `Plant`, `Pot`, `Tama`, `Gifts`, `GardenShelf`, light and dark.
   (A first build with a drawn landscape was replaced after a look on the phone.) Fixes from judging the round-4
   mockups: Tama cropped to the cat and rim at small sizes so the face shows; the daruma sits beside "Today", not on
   the card's border (it read as a badge); the noren's tie-dye dots clearly visible; each shelf gift in its own slot;
   gifts not earned yet as a faint outline, not dimmed. Built; check on a phone.
5. Screens: the garden (shelf), the bed page, `TamaRow` in the Today card, Dashboard gifts; Water = the Dashboard's
   Study via `startStudy`. Built; check on a phone.
6. ~~Prints: fetch script, assets, postcard screen, "Postcards & gifts".~~ Done.
7. ~~Motion, haptics, Tama's notes.~~ Done.
8. ~~Docs: a CLAUDE.md item, `docs/testing-checklist.md` steps, pc-reader 4.11 updated.~~ Done.
9. Since then: the shelf scales to 1,000 kanji (active shelf, grouped bed pages, graduation) and to the iPad
   (more columns, the tree beside the shelf); the grove became the kanji tree (3.6).

Later: the 中山道; a "Tama is back" line in the Today widget; the PC's map and explorable garden (pc-reader 4.11).

## 9. Decisions (confirmed by the learner, 26 October 2026)

- **Does a day count if reviews were left?** Yes, any study day counts; finishing is rewarded by seeing Tama leave.
- **A postcard every study day** (~2 months to Kyoto): yes, it makes the daily loop. Revisit if it feels too fast.
- **Tama's name**: fixed for now; renaming later through the `ui` settings.
- **Own tab?** No: a row in the Today card plus the garden screen keeps the tabs as they are.
- **Round 4 accepted** as the design ("looks good on every aspect; improve later"), with the fixes in step 4.
