# Tama's journey

Tama, Yuki and the Tōkaidō, with postcards, the stamp book and souvenirs (お土産), on the phone. The look is the ink style
(墨絵) settled over four rounds of mockups (the design canvas "Garden Art Styles",
https://claude.ai/artifact/RbxwpMWMGHiwwD2JHLLJY1). The rules shared with Onigi Reader are in `docs/pc-reader.md` 4.11; the
PC's map and stamp book are in `docs/pc-garden.md`. Ideas not built (the house, more roads): `docs/later.md`.

## 1. What it is

A small game world that shows the learning instead of adding work to it:

- **猫 Tama, the cat**: when the day's reviews are done, Tama sets off along the 東海道.
- **The journey**: the next day Tama is back with a postcard (Hiroshige's print of the station reached) and a hanko for
  the 御朱印帳, the stamp book. Some stations send Tama home with a souvenir (お土産).
- **犬 Yuki**, a Shiba who followed Tama home from 神奈川 (station 3) and stays beside Tama.

The daily loop: open the app, Tama is back with a postcard, study, Tama leaves again. Looking takes seconds; the only
"work" is the reviews the learner does anyway.

**Removed on 13 November 2026**: the garden (kanji pots, beds, the kanji tree and its yard) and the PC's shop (coins,
outfits, bought themes). Do not bring them back. The garden was derived, so nothing stored was lost; an old PC file with a
`shop` part still loads and the part is ignored.

## 2. Rules

- **Computed, never stored** (pc-reader 4.11): the journey from the review log and the date. One exception, a `ui` setting:
  `postcardSeenLeg`, the newest postcard the learner has opened (4.1), which travels in backups and sync like the other
  settings. The same history gives the same journey and stamp book on iPhone, iPad and the PC.
- **Kind**: nothing is lost, no penalties, no streak pressure, no notifications. A missed day only means Tama naps at home.
- **No coins, shop or grinding.** Souvenirs come with the journey, never bought.
- **Never in the way**: on Today, Tama is the small scene beside the greeting; the journey is its own screen;
  sessions and drills don't change.
- **Shared code first**: rules in pure `utils/` files under the lint rule (rules.md 2, 6.4 of pc-reader.md).
- Tama is never given a pronoun, only the name.

## 3. Souvenirs (お土産)

Some stations send Tama home with a souvenir, mostly the place's real speciality. Earned by legs walked, so they only ever
accumulate (the journey can't go back). All in `GIFTS` (`utils/gifts.ts`), drawn in `components/journey/Gifts.tsx` (the
phone) and `reader/src/study/journey/art/Gifts.tsx` (the PC). Each has a `GiftPlace`: `dashboard`, `companion` or `house`.

| Tōkaidō station | Souvenir | Place |
|---|---|---|
| 2 川崎 | だるま daruma (the Kawasaki Daishi daruma market); its second eye is painted at 京都 | dashboard: beside "Today" |
| 3 神奈川 | ユキ Yuki, a Shiba who followed Tama home | companion: beside Tama |
| 5 戸塚 | 風鈴 wind chime (found on the road) | dashboard: by the greeting, swaying |
| 9 小田原 | 提灯 Odawara paper lantern | house |
| 10 箱根 | 寄木細工 marquetry box | house |
| 15 蒲原 | 灯籠 stone lantern (found on the road) | house |
| 19 府中 | 湯呑 Shizuoka tea | house |
| 30 舞阪 | 招き猫 beckoning cat (found on the road) | house |
| 40 鳴海 | 有松絞り tie-dye noren with 庭 | house |
| 50 水口 | 信楽焼の狸 Shigaraki tanuki | house |
| 54 京都 | 扇子 folding fan | dashboard: behind the greeting |

`house` souvenirs are shown as "waiting for the house" in the list, with their drawing and story. Nothing reads `place` at
run time yet; the house will (`docs/later.md` 2).


## 4. Tama and the journey

### 4.1 Derivation

- **Study day**: a local day with at least one review or practice answer: the streak's definition (`getStudyDays` in `services/db/today.ts`:
  `review_log` and `practice_log` by local date; a practice-only day counts).
- **Legs walked** = study days before today, up to the end of the last road (`legsWalked`, `utils/roads.ts`). On the
  Tōkaidō: 0 日本橋 (home), 1–53, 54 京都 三条大橋: 55 prints in Hiroshige's Hōeidō edition. Tama's state carries a
  place (`placeAt`: a road, a station, the leg).
- **Tama's state today**:

| Today | State | Tama's basket |
|---|---|---|
| studied yesterday, not yet today, postcard not opened | back | peeking over the rim, happy, a postcard leaning on the basket: "ただいま！" |
| not studied yesterday or today, or the postcard opened | home | curled up asleep, z z |
| studied, reviews left | getting ready | peeking over the rim, eyes open: "N more reviews and Tama sets off for <next>" |
| studied, nothing left | away | an empty basket with a folded note: "Off to <next>! Back tomorrow." |
| every road walked | rest | asleep: "Tama walked the <road>", resting at its last station |

  Today's study counts at midnight even if reviews were left (kind); the visible departure is the reward for finishing.
- **Postcards**: the newest station's postcard is "new" while today has no study yet and it hasn't been opened. Opening
  it (from Today, the journey or the stamp book) is Tama's welcome done: `markPostcardSeen` saves its leg as
  `postcardSeenLeg` in the `ui` settings, and Tama naps again, in the app and on the widgets (`postcardSeen` in
  `JourneyFacts`). Only a newer leg replaces it.
- **After Kyoto**: the next road (4.5); until one is added, Tama rests in Kyoto and the stamp book is complete.
- **Yuki** is beside Tama from station 3 (`giftsFor(legs)` includes `'yuki'`): sitting up when Tama is, dozing when Tama is
  asleep. On the widgets Yuki is part of the picture (`docs/widgets.md`).

### 4.2 The postcard

"ただいま！", the print, a hanko with the station name, "Station N of the 53", and **a kanji from the trip**: one kanji from
the station's name or print, with the learner's writing box for it ("Writing: Confident", or "Writing: New" when it has no
`writing_progress` row, `getWritingBox`, `leitnerName`, never "Box N") and a tap to its kanji page, the souvenir if the station
sent one, and the print's credit. Opened from Today (`from=today`), it has one button: **See Tama's journey**.

### 4.3 The journey screen and the stamp book

- **The journey screen** (`app/journey/index.tsx`): Tama's basket with Yuki beside it (`TamaWithYuki`), what Tama is up to
  with the stations walked and the one thing to do about it (See the postcard, Study today), the road with the next
  souvenir, then the three newest postcards and souvenirs, each with **All**. Today opens it from Tama's scene beside the
  greeting (`components/today/GreetingRow.tsx`). Station and souvenir names carry furigana (`components/journey/ruby.ts`).
- **Postcards & souvenirs** (`app/journey/gifts.tsx`, `tab=gifts` opens on the souvenirs): one grid per road Tama has
  started: reached stations show the print (`PostcardTile`), the rest a dashed outline with the station's name. The
  souvenirs are a three-column gallery (`Souvenirs.tsx`): an earned one opens its story in a sheet; one not brought home
  is an empty outline with only the station that brings it, no drawing and no name. Tapping a reached station opens its
  postcard (`/journey/postcard/[station]?road=…`): the print whole and edge to edge, the station with its reading and hanko,
  what it shows, the kanji from the trip, the souvenir and the credit.
- **Old links**: the `/garden` redirects were deleted in 2.17.0 (the widgets link to `/journey`).

### 4.4 Tama's notes

Short kaomoji lines (`(=^･ω･^=)`, `(=^-ω-^=) zzz`, `ε=ε=┌(=^･ω･^)┘`) chosen by state and the date (`tamaNote`, over
`dayIndex`), with the other phrases in `utils/encouragement.ts`; shown on the journey screen. Motion: a sleeping Tama breathes,
the wind chime sways (`useIdleLoop`, `Sway` in `components/Motion.tsx`, still with Reduce Motion).

### 4.5 More roads

The journey is a list of roads (`ROADS`, `utils/roads.ts`) walked one after another: each road's stations are one leg
apart, and a road after the first starts where the last ended (its station 0 is that place; its postcards start at
station 1). Gifts name their road and station. With only the Tōkaidō in the list, Tama rests in Kyoto after 54 legs;
adding a road continues the journey from there, nothing else to change (how: section 9; the roads planned: `docs/later.md` 3).

## 5. Code layout

Shared (pure, no React Native; tests in `utils/__tests__/`):

- `utils/gifts.ts`: `GIFTS`, `giftsFor(legs)`, `nextGift`, `giftAt`, `giftLeg`, `darumaEyes`, `GiftPlace`.
- `utils/seasons.ts`: `seasonFor(date)`, `Season`, `SEASON_LABEL` (the PC map's weather and light use it).
- `utils/journey.ts`: `legsWalked`, `catState`, `tamaPose`, `tamaStatus`, `tamaLine`.
- `utils/roads.ts`: `ROADS`, `placeAt`, `legOf`, `placesReached`, `TOTAL_LEGS`.
- `utils/tokaido.ts`: the 55 stations (index, name, reading, romaji, print title, featured kanji, short note), hand-made.
- `utils/teahouse.ts`, `utils/meibutsu.ts`: the PC's teahouse treats (`docs/daily-games.md` 6).

Database (`services/db/journey.ts`, reads `connection.ts`, runs on node:sqlite in the tests):

- `getJourney(now)`: `{ today, journey, plan }` (the journey facts and today's plan); `getJourneyFacts(now, plan)`: study days
  from `review_log` and `practice_log`, whether yesterday and today were study days, what is left today; `markPostcardSeen(leg)`.
- `getWritingBox(kanjiId)` (`services/db/writing.ts`): the postcard's kanji.

Phone only:

- `components/journey/`: `Tama` (`TamaBasket`, four poses), `TamaWithYuki`, `PostcardTile`, `Souvenirs`, `ruby.ts`, `Gifts` (each
  souvenir's drawing, `GiftIcon`), `Traveller` (Tama and Yuki on the road, for the widgets), `Hanko`.
- Screens: `app/journey/index.tsx`, `app/journey/gifts.tsx`, `app/journey/postcard/[station].tsx`; the daruma (beside the streak on Today), the wind
  chime and fan decorate it once earned.
- Theme: Tama's and the souvenirs' tokens, `journeyColors` (`constants/journeyColors.ts`: the shared `gardenColors` with
  a few dark ones lifted off the indigo page), over `gardenColors` in `constants/colors.ts` (light and dark; the name is kept until the
  house renames it). Ink = `colors.text`, paper = `colors.surface`, so dark mode comes from the tokens. Tama is a white calico
  with an ink outline: it shows on both.

Onigi Reader (`reader/src/study/journey/`): `JourneyHome.tsx` (the page: map, Tama's card, panes, keys), `JourneyView.tsx` and
`art/RouteMap.tsx` (the map), `BookView.tsx`, `Panes.tsx` (postcard and souvenirs panes), `art/Tama.tsx` (Tama and Yuki), `sound.ts`,
`life.ts` (time of day, weather), `ParticleLayer.tsx`, `prints.ts`. See `docs/pc-garden.md` 12.

## 6. The prints

- 55 prints of the Hōeidō Tōkaidō. Each road's prints live in `assets/prints/<road>/` with their sources and licences in `sources.json`.
- **Sources (spike, 26 October 2026)**: the National Diet Library's set (NDL Digital Collections, ids 1309861–1309914,
  public domain, one sheet per station) covers 54 of the 55; **原 Hara** comes from the Met (DP122187, CC0). Fetched
  through Wikimedia Commons, which mirrors both with licence metadata (category "The Fifty-three Stations of the
  Tōkaidō (Hoeidō Edition) original prints-variants"). Two NDL files on Commons are both titled 吉田: **1309881 is
  御油 Goyu** (its cartouche reads 御油), 1309866 is 吉田. Match stations by NDL id, never by the file title. The Met's
  own API blocks fast clients (403), so don't fetch from it directly.
- `npm run prints:fetch` (`scripts/prints/fetch.js`): finds each station's file by NDL id in the Commons category,
  downloads the 960 px thumbnail into `.etl-cache/prints/` (politely: Commons answers 429 to fast clients, so it
  pauses and honours Retry-After), re-encodes it with `sharp` (dev dependency) to 800 px JPEG at quality 72, and
  writes `assets/prints/tokaido/NN.jpg` (60–85 KB each, 3.9 MB for all 55), `sources.json` and the generated `index.ts`
  (`PRINTS`, phone only). The output is committed like `dict.db`; `scripts/prints/__tests__/prints.test.js` checks
  it. Commons only serves fixed thumbnail sizes now and rejects the `qlow-` quality prefix, hence `sharp`.

## 7. Tests

- Unit: souvenirs in order with real stations (`gifts.test.ts`), season boundaries (`seasons.test.ts`), every `catState` row
  including midnight and a long break, station cap, `tokaido.ts` sanity (55 entries, each featured kanji in its station's name
  or note), widget snapshot links (`/journey...`).
- Integration (`services/db/__tests__/journey.integration.test.js`, against the built `dict.db`): study days from `review_log`
  and `practice_log`, `catState`, the writing box for a postcard's kanji, the same journey after a backup round trip.
- Onigi Reader: `reader/src/study/journey/__tests__/`, and the journey checks in `reader/scripts/e2e.mjs` (Yuki beside Tama,
  the map, the stamp book, the postcard's writing box, the souvenirs, the keys, Ctrl+K).

## 8. Decisions (confirmed by the learner)

- **26 October 2026**: any study day counts even if reviews were left; a postcard every study day (~2 months to Kyoto);
  Tama's name fixed for now; no own tab (Today's way in plus the journey screen); round 4 accepted as the design.
- **13 November 2026**: remove the garden and the shop; keep Tama, Yuki and the exploration; Yuki sits beside Tama until the
  Japanese house exists; the souvenirs that lived on the shelf or in the yard wait for the house.

## 9. How to extend

Everything new is data plus a drawing; nothing is stored, so no migration, backup or sync change is ever needed.

- **A souvenir**: an entry in `GIFTS` (`utils/gifts.ts`: road, station, name, story, place, where) in journey order, and its
  drawing in `components/journey/Gifts.tsx` (a component at the origin, a box in `ICON_BOX`, a case in `GiftIcon`) and in the
  PC's `art/Gifts.tsx` and `Panes.tsx` (`GIFT_VIEW`). Then draw it where its place says. `gifts.test.ts` checks the order and
  that each station exists.
- **A road**: its stations as data like `utils/tokaido.ts` (name, reading, romaji, print title, note, featured kanji; a sanity
  test like `tokaido.test.ts`), an entry in `ROADS` and `RoadId` (`utils/roads.ts`), a prints config in
  `scripts/prints/roads/<road>.js` and its id in `ROADS` in `scripts/prints/fetch.js`, then
  `npm run prints:fetch -- <road>` (writes `assets/prints/<road>/` and regenerates `assets/prints/index.ts`), and its
  souvenirs in `GIFTS`.
- **Tama's notes and lines**: `tamaNote` (`utils/encouragement.ts`), `tamaStatus` / `tamaLine` (`utils/journey.ts`).
