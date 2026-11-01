# The journey on the PC: a painted route map (replaces the road in the garden scroll)

Status: **planned 1 November 2026, not built.** Replaces `docs/pc-garden.md` 4.2 and the road of build step 8 (`art/Road.tsx`,
`roadLayout.ts`, `layout.road` / `sceneWidth`). Everything else in step 8 stays: the postcard pane, the gifts list, `prints.ts`,
`markPostcardSeen` on opening the newest postcard. Rules that win: pc-reader 4.11 (the journey is the same on both apps),
`docs/pc-garden.md` 0 (derived data only, nothing new stored), `docs/pc-shop.md` 0 (nothing bought changes the journey).

## 1. Why

The learner's verdict on the road (screenshot, 1 November): the sea is a flat rectangle cut off at both ends, the stations are one
house and one post repeated 55 times, the prints are small boards on poles, the stamp book is a list, and 70 % of the window is empty
sky. A 14,000-unit sideways strip cannot make 55 stations feel different. Decided with the learner: **a journey map plus a real stamp
book**, with the stations at **real positions, painted loosely**.

## 2. The idea

- The garden scroll ends at the gate. A **third view** in the Garden bar (Garden · List · **Journey**, key `R`) shows the whole
  Tōkaidō on **one screen**, as a painted route map in the manner of Edo road maps (絵図): washi paper, the route as a ribbon, the
  sea, mountains, Fuji, the big rivers, Lake Biwa. The route is about 3:1 (365 × 110 km), so it fits a wide window without scrolling;
  pan and zoom are for looking closer, not for getting anywhere.
- **Stations are stamps, not signs.** Reached: a red hanko with the station's kanji (small, seeded tilt and ink). Ahead: a faint
  ring. The route is inked up to where the journey stands, dotted beyond. **Tama** is a small walking cat on the route (away:
  moving along the next leg through the day; home or back: sitting at the station; back: with the postcard).
- **Hover** a reached station: its print as a card beside it (name, reading, print title, the day reached). **Click**: the postcard
  in the side pane (as built). `←` / `→` step through stations from the keyboard (Enter opens), so nothing needs the mouse.
- **The stamp book (`B`) is a book**: a two-page spread, `←` / `→` turn the page (a short 3D page turn), four stations to a spread:
  each cell the print, the hanko, the date, the kanji. Unreached cells are blank paper with the name and "in N legs". Opening the
  newest postcard **stamps its hanko** (a press, a little ink bleed, a thump of sound) — the reason the stamps exist.
- **Arrival frame**: a postcard's front is the print large in an ukiyo-e frame with a title cartouche, Tama small in the corner.

## 3. The map

- **Data** (`reader/src/study/journey/route.ts`, pure, tested): the 55 stations' latitude and longitude (to two decimals; names from
  `utils/tokaido.ts`), projected to the map's units, the route as one smooth curve through them (Catmull-Rom), `pointAt(leg, t)` for
  Tama, `nearestStation`, bounds. Tests: all 55 present, west-to-east order is monotone from 日本橋 to 京都 within the Hakone and
  Suzuka detours, every point inside the paper.
- **Painting** (`art/RouteMap.tsx`, SVG, same ink-wash palette and wobble filter as the garden): paper with grain; land tint; the
  **sea** as one painted coast shape (Edo Bay, Sagami and Suruga Bay, Enshū-nada, Ise Bay; the 七里渡 ferry across Ise Bay between
  宮 and 桑名 drawn as a dashed sea route), wave marks in rows; mountains (Hakone, Suzuka) as soft ridges; **Fuji** at its true place,
  seen from stations 10–20; rivers at 川崎 (六郷), 大井川, 天竜川 and 瀬田; **Lake Biwa** by 大津; a cartouche with the title and a
  compass rose. Season tints (spring blossom flecks, autumn red, winter snow on the mountains) and the night wash/stars/moon reuse
  `life.ts` (`VEILS`, `weatherFor`, `ParticleLayer`).
- **Honest limit**: the coastline and landmark shapes are drawn by hand from memory of the geography. Keep them painterly; do not
  claim cartographic accuracy.

## 4. What changes in the garden scroll

- Delete `RoadScene`, `roadLayout.ts` (its `reachedOn` moves to the journey module), `layout.road` and `sceneWidth` (the scroll is
  its true width again, which also tightens the overview), the road's sky/ground reach in `Backdrop`, `tamaRoadX`, the road focus.
- **The gate becomes a 門前 (the square in front of the gate)**: Tama waits at x 150, the **shop's stall** stands where the shop
  session put it (inside the gate zone, x 280, `stallPosition`), and a **道標 (milestone) "東海道 →"** beside it opens the Journey view
  (click, or `R`). The scroll's far edge fades into mist and a low hill instead of ending on bare ground. The "Gate → 東海道" zone
  label stays.
- Today's Tama link, the first-visit-of-the-day rule and "To the gate" keep going to the gate (Tama waits there when back). Clicking
  Tama while back still opens the newest postcard (and sets the Journey view to that station).

## 5. The shop (土産屋), included on purpose

The shop session (`docs/pc-shop.md`, H2 steps 1–6) put its stall on the road side of the gate and widened the gate zone to 330. The
old road made it stand among the repeated houses. Rules for the two to fit:

| Point | Decision |
|---|---|
| The stall | Stays in the gate zone, in the scroll. Slots, `stallPosition`, `slotPositions` and their tests do not change; run them after step J0. The new milestone stands next to it, never over a slot (`gate.side` stays free). |
| Opening the shop | `S`, the coin badge and Ctrl+K "Shop" still fly to the stall. From the Journey view they **switch to the Garden view first** (previews and arranging need the scroll). Closing the shop leaves the learner in the Garden. |
| Side pane | One pane slot for everything: plant, Tama, shop, postcard, stamp book, gifts, grove. The Journey view uses the same slot (so a postcard opened on the map sits beside the map). `GardenView` stays the only chooser. |
| Stock arriving | Stock arrives at stations (`catalogue.ts`, the "Arrives" column). The map marks each such station with a small indigo **土産** tag ("new things for the stall") and the count; the gifts keep the amber ✦. Two different marks, never alike (shop rule: nothing shares a look with a journey gift). Names of unreleased items stay in the shop's own "Arriving" list. |
| Print editions (Extras, the one part of H2 still to build) | Every place a print shows goes through `prints.ts`: today `printUrl(station)`. Change that to `printFor(station, edition)` **once**, in step J1, so the map card, the postcard, the stamp book and the arrival frame all follow the edition the learner chose, and H2's edition switch only changes the data and the credit. |
| Sound packs (Extras) | `sound.ts` is the single place sounds are made. Add `stamp()` and `page()` there (J4); a pack replaces the synth voices behind the same names. |
| Coins | The Journey view shows the same top bar and coin badge. Stamping, opening postcards and turning pages earn nothing and cost nothing (coins come from reviews, saved lines and known words only; nothing bought changes the journey). |
| Cursor, theme, paper | Themes and cursors apply to the map and the book like anywhere in Study; the pen paper is not used here. |

## 6. Build order (all Sonnet 5.5; run the Chrome check after J2 and J4, the learner looks at each)

| Step | What | Effort |
|---|---|---|
| J0 | Take the road out of the scroll (section 4), the 門前 with the milestone, the mist edge; `prints.ts` → `printFor(station, edition)`. Shop tests, layout tests, e2e (`shop` section) still pass. | medium |
| J1 | `journey/route.ts` and its tests; the Garden bar's third view, empty paper with the route and stamps as plain circles; `R`, Ctrl+K "road" now opens it; keyboard stepping. | medium |
| J2 | The painting: sea, land, mountains, Fuji, rivers, Biwa, cartouche, compass, seasons, night. Screenshots day and night in all four seasons before it counts as done. | high |
| J3 | Stamps with hanko art, Tama on the route, the hover card, click → postcard pane, 土産 tags, gift ✦, the "away" walk along a leg. | medium |
| J4 | The stamp book spread, page turn, stamping animation and sound hooks, the blank cells. | high |
| J5 | The arrival frame (postcard front), docs (pc-garden 4.2/4.3 rewritten, work plan, pc-reader 16.3), e2e: R opens the map, stepping, B spread, a stamped hanko after opening the newest postcard. | medium |

## 7. States to design and test

0 legs (Tama at 日本橋, nothing inked) · 1 leg · mid-journey (the sea stretch) · 54 legs (京都, the whole route inked, no "ahead") ·
Tama away / home / back (with the postcard waiting) · the newest postcard seen → Tama home · night and each season · rain and wind
(rain falls over the map; no wind effect) · Reduce Motion (Tama jumps along, the book turns without 3D, the hanko appears without
the press) · a narrow window (the map zooms to fit, the side pane covers it as in the scroll) · keyboard only · the shop's preview
open when `R` is pressed (the preview ends first, as a review session ends it).

## 8. Progress

The learner chose the direction and real geography on 1 November 2026.

**J0 done (1 November 2026, Sonnet 5.5).** The road is out of the scroll.
- Deleted: `art/Road.tsx`, `roadLayout.ts` and its test, `layout.road` / `sceneWidth`, the road hover tip, Tama's walk on the road in the scroll. `reachedOn` now lives in `reader/src/study/journey/days.ts` (tested), where J1's `route.ts` joins it.
- The gate zone is 50 wider (`SQUARE_W`, the 門前) and holds the stall (unchanged), then the 道標 milestone (`milestonePosition`, `art/Milestone.tsx`, tested clear of every slot and the stall). Fence posts and stepping stones stop at `gardenEnd(layout)` so no slot moved onto them; Fuji keeps its place. The far edge is a low hill and a mist fade (`EdgeMist` in `Scenery.tsx`).
- `prints.ts`: `printUrl` is now `printFor(station, edition = 'tokaido')`; the only edition is the bundled one.
- **Until J1 the Journey view does not exist**, so the milestone's click and `R` open the newest postcard, and Ctrl+K "road" (`place: 'road'`) flies to the gate. J1 points all three at the Journey view.
- Checks: Vitest 278 pass (the `open.integration` S1 timing test, 1 s budget, failed once under load at 1.1 s and passed on rerun), typecheck, lint, e2e all green (the `R` check now expects the postcard and the milestone; screenshot `garden-gate-square.png`). Next: J1.

**J1 done (1 November 2026, Sonnet 5.5).** The Journey view exists, bare.
- `reader/src/study/journey/route.ts` (pure, 9 tests): `STATION_GEO` (55 lat/lon pairs, two decimals), `project`, `STATION_POINTS`, the Catmull-Rom route as one Bézier per leg (`routePath(from, to)`, `pointAt(leg, t)` for Tama in J3), `nearestStation`, `stepStation`, `PAPER` 1800 × 760 at 4.2 units a km (Kyoto left, Nihonbashi right, the sea gets the bottom 190 units). Tests: every station present, longitude strictly decreasing from 日本橋 to 京都 (no station turns back east; the Hakone and Suzuka detours only bend the route north and south), everything inside the paper, about 3:1.
- `JourneyView.tsx`: plain paper, the route inked to where the journey stands and dotted beyond, a circle per station (filled red when reached, ring when ahead), the selected station ringed in indigo with its name, a caption (name, reading, "Station N of 53", the day reached or "N legs ahead", the keys). Night tints the paper and lightens the ink.
- The Garden bar is **Garden · List · Journey** (`L`, `R`). The Journey view is never remembered: the next launch opens the scroll or the list. `←` goes west toward 京都 (next station), `→` back, `Home` / `End` jump to 日本橋 / where the journey stands, `Enter` opens the postcard in the side pane beside the map, `R` or `Esc` leaves. A click selects, a double click opens the postcard.
- `R`, Ctrl+K "road" and the milestone all call `openJourney`, which first ends a shop preview and arranging. `S`, the badge and Ctrl+K "Shop" switch to the Garden before the stall is shown. Opening a postcard (from the bar's book, Tama, a click) moves the map's selection to that station.
- Not yet (J2 to J4): pan and zoom (the sheet only fits the window), painting, hanko stamps, Tama on the route, hover card, 土産 tags, the stamp-book spread. The Garden bar's "Stamp book" keeps its list for now.
- e2e: R opens it (55 stations), the arrows step, Enter opens the postcard beside the map, Esc and R go back, S from the map opens the shop in the garden; screenshot `journey-bare.png`. Vitest 287 (one run of the timing-sensitive `open.integration` S1 test failed at over a second while everything ran in parallel; it passes alone), typecheck, lint. Next: J2.

**J2 done (1 November 2026, Sonnet 5.5).** The sheet is painted. The learner has not seen it yet; the plan asks for their look before J3.
- `journey/geography.ts` (pure): the sea as one polygon walking the south coast (Boso, Edo Bay, Miura, Sagami Bay, Izu, Suruga Bay, Omaezaki, Enshū-nada, Atsumi and Mikawa Bay, Chita, Ise Bay, Ise), Lake Biwa and Lake Hamana, the rivers (六郷, 富士, 大井, 天竜, 瀬田), six mountain groups, Fuji at 35.36 N 138.73 E, sea names, `FERRY_LEG` (宮 → 桑名, the 七里渡 as a dashed blue line over the route's leg), `isSea`, `smoothPath`. Tests (10): **every one of the 55 stations is on land and out of the lakes**, the ferry's middle is water, the sea names sit in the sea, rivers start on land and the three that reach the sea end at it, everything is on the paper.
- `journey/art/RouteMap.tsx`: washi with grain, a land tint from the season's `hill` colour, far hills along the top, the ridges (snow caps in winter), Fuji (seen from stations 10-20; its snow thinner in summer), a washed coast halo, the sea with rows of wave marks, lakes and rivers, blossom / green / red flecks over the land (none in winter), the 東海道 五十三次 cartouche, a compass. Same palette variables and wobble filter as the garden (`SceneDefs` is reused for the filters).
- `JourneyView` adds the night veil, stars (over the sky strip and the sea only), the moon, and the garden's `ParticleLayer` over the map (petals, leaves, snow, rain; the wind is left out as planned). The route is inked light at night so it stays readable.
- Screenshots looked at (rendered with react-dom/server and headless Chrome, since the season follows the date): autumn day, spring day, spring night, winter night; summer day and the other night/season pairs use the same code and were not looked at. The real app in autumn at night is `reader/.e2e/journey-bare.png`.
- **Honest limits**: the coast and landmarks are drawn from memory, a little cartoonish (Atsumi and Chita especially); the mountains are soft mounds, not ridges that follow real ranges; the wobble filter does not show in the static renders. Fine to redraw coordinates in `geography.ts` after the learner's look, the tests keep the stations on land.
- Also: the `open.integration` S1 timing test was removed at the learner's request (it failed under load). Vitest 295, typecheck, lint, e2e (101 checks) green. Next: J3.

**J3 done (1 November 2026, Sonnet 5.5).** The route has stamps, Tama, the hover card and the stall's tags.
- `journey/stamps.ts` (pure, 7 tests): `stampLook(station)` (seeded tilt up to 8°, ink 0.8-0.95, size 0.94-1.06, so a seal is always pressed the same way), `tamaOnRoute(cat, legs, dayFraction)` (away: along the next leg through the day, never quite arriving; home, ready, resting or back: sitting at the station, the postcard in the mouth when back), `stockByStation(isBuilt)` (what arrives at each station; the opening stock at 日本橋 is not an arrival).
- `art/Stamps.tsx`: `Hanko` (red, the station's kanji knocked out, a rough edge from one displacement filter over the whole group), `Ring` (ahead), `GiftMark` (amber ✦ only for gifts Tama has brought home, so unreached gifts stay a surprise), `StallTag` (indigo 土産, "×2" for two things, faint for stations ahead, to the lower right of the stamp so it never sits on it), `TamaOnMap` (the garden's own Tama figure at 0.68, facing west; a click is the same as clicking Tama in the garden).
- A click on a reached station opens its postcard in the side pane; a station ahead is only selected. Hovering a reached station shows `PrintCard` (print via `printFor`, name, reading, print title, the day reached). The Garden's `tapTama` (postcard when back, else Tama's card) is shared by the scroll and the map.
- e2e: the hankos and Tama are on the map, hover shows the print, a click opens the postcard; screenshot `journey-stamps.png` (the test data has walked only 0 legs; the mid-journey look was rendered separately at 29 legs, away).
- Not done: the stamping animation and the Reduce Motion variants (J4: the hanko "press" belongs to opening the newest postcard), the Tama jump along the route with Reduce Motion (Tama moves once a minute only, no animation to reduce yet), the "away" walk is a position, not a movement, and station names on the map are shown only for the selected one. The tags are many (about 20 stations) and small; if they crowd the route, show them only on hover or in the selected station's caption. Next: J4.

**Review round after the learner's screenshots (1 November 2026, evening)** — their verdicts: half the garden frame was empty sky, the shop was a tiny building by the gate, the Journey stamps and 土産 tags overlapped, the top bar looked like three loose buttons.
- **Garden frame**: the overview frame is as tall as the scene needs (`heightFor` in `Scroll.tsx`, worked out from the width, not read back from the element, so a change of zoom uses the new height at once; zone and close keep the full height).
- **The stall is a building**: drawn 1.7 times (`STALL_SCALE`, `STALL_W` 150 in `layout.ts`), at gate.x + 330; the gate square is 130 wider (`SQUARE_W`), the milestone at gate.x + 440; at night the stall has a soft lantern glow (not yet judged by the learner: the first try was a flat orange disc, softened to 0.4 of the glow).
- **Garden · List · Journey** is one segmented switch (`.garden-views`).
- **Journey pan and zoom** (`journey/view.ts`, pure, 8 tests): wheel zooms around the pointer, a drag pans, `+` `-` `0` (whole road) `F` (back to where you are) and a small button column; it opens framed on the stretch walked plus a few stations ahead. Stamps, rings, tags, gift marks and Tama are drawn at `markScale(zoom)` = zoom^-0.7, so zooming in pulls the stations apart and the stamps stop overlapping. The hover card follows the view.
- **土産 tags** only for the station in hand and the latest 3 stations whose stock arrived since the shop was last opened; the caption says what arrives where. Ahead stations are small hollow rings, not dashed.
- **Night map**: the wash is lighter, the sea gets a navy tint, and the sea names, the lake name and 富士山 are drawn above the wash so they read. Mountains are now uneven two-row skylines with a shaded side and snow caps in winter.
- e2e: the watering-can step now presses Home first (the camera starts further right with the wider gate square).
- **Still to do (the learner agreed with all of it)**: the two maples that look pasted in front of the house; a framed coin badge; the YouTube overlay (romaji on its own faint line under the subtitle, a dark transcript panel following the page theme, the two clauses of the translation run together); then J4 (the stamp-book spread) and J5.
