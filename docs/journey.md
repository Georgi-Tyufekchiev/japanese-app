# Tama's journey: the plan

Status: built (26 October 2026 as "the garden and the journey"); **the garden and the shop were removed on 13 November 2026**
(the learner saw no point in them). Tama, Yuki and the exploration stay: the Tōkaidō, the postcards, the stamp book, the
souvenirs (お土産). The look is the ink style (墨絵) settled over four rounds of mockups on the design canvas "Garden Art
Styles" (https://claude.ai/artifact/RbxwpMWMGHiwwD2JHLLJY1; round 4: "Tama's basket", "Gifts from the road"). The rules shared with
Onigi Reader are in `docs/pc-reader.md` 4.11; the PC's own design is `docs/pc-garden.md` (sections 4, 5 and 12, kept for the
journey). This file is the phone's plan and must keep to them.

## 1. What it is

A small game world that shows the learning instead of adding work to it:

- **猫 Tama, the cat**: when the day's reviews are done, Tama sets off along the 東海道.
- **The journey**: the next day Tama is back with a postcard (Hiroshige's print of the station reached) and a hanko for
  the 御朱印帳, the stamp book. Some stations send Tama home with a souvenir (お土産).
- **犬 Yuki**, a Shiba who followed Tama home from 神奈川 (station 3) and stays beside Tama.

The daily loop: open the app, Tama is back with a postcard, study, Tama leaves again. Looking takes seconds; the only
"work" is the reviews the learner does anyway.

**What was removed (13 November 2026)**: the garden (a shelf of kanji pots, beds per JLPT level, the kanji tree and its
yard, thirsty plants and "Water"), and on the PC the shop (coins, outfits, bought themes). Nothing the learner did is lost:
the garden was derived from `writing_progress`, `review_log` and the date, so no migration, backup or sync change was needed.
Only the PC shop's own storage (the PC file's `shop` part) went; an old PC file that has one still loads, and the part is ignored.

## 2. Rules

- **Computed, never stored** (pc-reader 4.11): the journey from the review log and the date. One exception, a `ui` setting:
  `postcardSeenLeg`, the newest postcard the learner has opened (4.1), which travels in backups and sync like the other
  settings. The same history gives the same journey and stamp book on iPhone, iPad and the PC.
- **Kind**: nothing is lost, no penalties, no streak pressure, no notifications. A missed day only means Tama naps at home.
- **No coins, shop or grinding.** Souvenirs come with the journey, never bought.
- **Never in the way**: on Today, Tama is one row at the bottom of the Today card; the journey is its own screen;
  sessions and drills don't change.
- **Shared code first**: rules in pure `utils/` files under the lint rule (CLAUDE.md, 6.4 of pc-reader.md).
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
run time yet; the house will.

**Later: the house.** The learner may want a Japanese house interior (a tatami room, a veranda, a tokonoma) where Tama, Yuki
and the `house` souvenirs live. It is not planned in detail: when it is, Tama's card and "Postcards & souvenirs" are where it
plugs in, `GiftPlace` is already `'house'`, the seasons (`utils/seasons.ts`) and the palette (`gardenColors`, to be renamed)
are ready, and Christmas and other holidays from the old garden plan (a date-derived `holidayFor`) fit it better than the garden.
Planned souvenirs not built (check each speciality before adding it): お守り from 41 宮 (Atsuta Shrine), 大津絵 from 53 大津,
葛布 kudzu cloth from 26 掛川; for the next road (4.5) お六櫛 combs (薮原), 木曽漆器 lacquerware (奈良井), a hinoki wood box.

## 4. Tama and the journey

### 4.1 Derivation

- **Study day**: a local day with at least one review, practice included: the streak's definition (`review_log`,
  `date(reviewed_at, 'localtime')`).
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
sent one, and the print's credit. Opened from the Today card's row (`from=today`), it has one button: **See Tama's journey**.

### 4.3 The journey screen and the stamp book

- **The journey screen** (`app/journey/index.tsx`): Tama's basket with Yuki beside it (`TamaWithYuki`), what Tama is up to,
  where the road has got to, the next souvenir, and the way to the postcards and souvenirs. A Today row at the bottom of the
  Today card (`TamaRow`) opens it.
- **Postcards & souvenirs** (`app/journey/gifts.tsx`): one section per road Tama has started: reached stations show the
  print thumbnail, the rest a dashed outline with the station's name; the Souvenirs tab lists the earned ones with their story
  and the rest as an outline with the station that brings them. Tapping a reached station opens its postcard
  (`/journey/postcard/[station]?road=…`).
- **Old links**: `/garden` and `/garden/postcard/[station]` redirect to the journey (a widget not yet refreshed still holds
  them). Remove `app/garden/` once the build with this change (2.13.1) has been installed everywhere and the widgets have refreshed.

### 4.4 Tama's notes

Short kaomoji lines (`(=^･ω･^=)`, `(=^-ω-^=) zzz`, `ε=ε=┌(=^･ω･^)┘`) chosen by state and the date (`tamaNote`, over
`dayIndex`), with the other phrases in `utils/encouragement.ts`; shown on the journey screen. Motion: a sleeping Tama breathes,
the wind chime sways (`useIdleLoop`, `Sway` in `components/Motion.tsx`, still with Reduce Motion).

### 4.5 More roads

The journey is a list of roads (`ROADS`, `utils/roads.ts`) walked one after another: each road's stations are one leg
apart, and a road after the first starts where the last ended (its station 0 is that place; its postcards start at
station 1). Gifts name their road and station. With only the Tōkaidō in the list, Tama rests in Kyoto after 54 legs;
adding a road continues the journey from there, nothing else to change. Planned:

1. **中山道 the Nakasendō (Kisokaidō)**, the mountain road back to Edo: *The Sixty-nine Stations of the Kisokaidō* by
   Keisai Eisen and Utagawa Hiroshige (c. 1835–38), about 70 prints. Tama walks it from 京都 (via 草津, where it joins
   the Tōkaidō) back to 日本橋, so its stations are listed in walking order (the print numbers kept as data). Spike
   first: which public-domain set covers every station (NDL, the Met, Commons), as for the Tōkaidō (6).
2. Later, a road per series: Hokusai's *Thirty-six Views of Mount Fuji* (46 prints) as a trip around Fuji, or
   Hiroshige's *One Hundred Famous Views of Edo* (118) as walks around home. Each is one more entry.

At about one leg per study day, the Tōkaidō takes about two months and the Nakasendō about two and a half more.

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
  from `review_log`, whether yesterday and today were study days, what is left today; `markPostcardSeen(leg)`.
- `getWritingBox(kanjiId)` (`services/db/writing.ts`): the postcard's kanji.

Phone only:

- `components/journey/`: `Tama` (`TamaBasket`, four poses), `TamaWithYuki`, `TamaRow` (the Today card's row), `Gifts` (each
  souvenir's drawing, `GiftIcon`), `Traveller` (Tama and Yuki on the road, for the widgets), `Hanko`.
- Screens: `app/journey/index.tsx`, `app/journey/gifts.tsx`, `app/journey/postcard/[station].tsx`; the daruma (beside the streak on Today), the wind
  chime and fan decorate it once earned.
- Theme: Tama's and the souvenirs' tokens, `gardenColors` in `constants/colors.ts` (light and dark; the name is kept until the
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
  incl. practice, `catState`, the writing box for a postcard's kanji, the same journey after a backup round trip.
- Onigi Reader: `reader/src/study/journey/__tests__/`, and the journey checks in `reader/scripts/e2e.mjs` (Yuki beside Tama,
  the map, the stamp book, the postcard's writing box, the souvenirs, the keys, Ctrl+K).

## 8. Decisions (confirmed by the learner)

- **26 October 2026**: any study day counts even if reviews were left; a postcard every study day (~2 months to Kyoto);
  Tama's name fixed for now; no own tab (a row in the Today card plus the journey screen); round 4 accepted as the design.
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
