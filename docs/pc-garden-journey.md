# The journey on the PC: a painted route map (replaces the road in the garden scroll)

Status: **J0 to J5 built (1-3 November 2026); only looking and small items left. Section 8 is the current state.** Replaces `docs/pc-garden.md` 4.2 and the road of build step 8 (`art/Road.tsx`,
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
- **The gate becomes a 門前 (the square in front of the gate)**: Tama waits at x 150, the **shop's stall** stands inside the gate
  zone (gate.x + 330, drawn 1.7 times on a flagstone slab, `stallPosition`), and a **道標 (milestone) "東海道 →"** beside it opens the Journey view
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

## 6. Build order (all Sonnet 5.5; run the Chrome check after J2 and J4, the learner looks at each). J0-J5 done, see section 8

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

## 8. Progress (consolidated 2 November 2026)

The learner chose the direction and real geography on 1 November 2026. J0 to J5 and two review rounds are built on the `reader` branch (commits e0116f4, 6cf983f, 5f4211e, 90d8f53, cf8d78f, 28d984f, 297869d, then J5). **Left: the learner's look and the small items at the end.**

### What exists now

**The garden scroll (J0)**
- The road is gone: `art/Road.tsx`, `roadLayout.ts`, `layout.road` / `sceneWidth`, the road hover and Tama's road walk are deleted. `reachedOn` and `dayLabel` live in `journey/days.ts`.
- The scroll ends at the gate square (門前): the gate zone is `330 + SQUARE_W` (`SQUARE_W` = 170, `gardenEnd(layout)` = where fence posts and stepping stones stop). The stall stands at gate.x + 330 (`stallPosition`), the 道標 milestone at gate.x + 470 (`milestonePosition`, `art/Milestone.tsx`), tested clear of every slot and of the stall. The far edge is a low hill and a mist fade (`EdgeMist`).
- `prints.ts`: `printFor(station, edition = 'tokaido')`; every place a print shows goes through it.
- Overview frame: as tall as the scene needs (`heightFor` in `Scroll.tsx`, worked out from the width, not read from the element); zone and close keep the full height.

**The Journey view (J1)**
- Garden · List · Journey is one segmented switch (`.garden-views`; `L`, `R`). The Journey view is never remembered. `←` goes west (next station), `→` back, `Home` / `End`, `Enter` opens the postcard in the side pane, `R` / `Esc` leave. `R`, Ctrl+K "road" and the milestone all call `openJourney` (it ends a shop preview and arranging first); `S`, the coin badge and Ctrl+K "Shop" switch to the Garden first.
- `journey/route.ts` (55 lat/lon pairs, `project`, `STATION_POINTS`, one Bézier per leg, `pointAt`, `nearestStation`, `PAPER` 1800 × 760 at 4.2 units a km, Kyoto left, Nihonbashi right). Tests: every station present, west-to-east monotone, all on the paper.
- `journey/view.ts` (pure): pan and zoom. Wheel zooms around the pointer, drag pans, `+` `-` `0` (whole road) `F` (back to where you are), a button column. It opens framed on the stretch walked plus a few stations ahead. `markScale(zoom)` = zoom^-0.7 keeps stamps, rings, tags and Tama nearly constant in size, so zooming pulls the stations apart.

**The painting (J2)**
- `journey/geography.ts` (pure): sea polygon, Lake Biwa and Lake Hamana, rivers, six mountain groups, Fuji, sea names, the 七里渡 ferry (宮 → 桑名), `isSea`. Tests keep all 55 stations on land.
- `art/RouteMap.tsx`: washi, land tint, far hills, uneven two-row ridges with snow caps in winter, Fuji, sea with halo and waves, lakes, rivers, season flecks, cartouche, compass. Night: lighter wash, navy sea tint, stars, moon, labels above the wash. Seasons and weather reuse the garden's `life.ts` and `ParticleLayer`.
- **Honest limit**: coast and landmarks are drawn by hand from memory; keep them painterly, no claim of cartographic accuracy. Redraw coordinates freely, the tests keep stations on land.

**Stamps and Tama (J3)**
- `journey/stamps.ts` (pure): `stampLook` (seeded tilt, ink, size), `tamaOnRoute` (away: along the next leg through the day, never quite arriving; otherwise sitting at the station, postcard in the mouth when back), `stockByStation`.
- `art/Stamps.tsx`: `Hanko`, `Ring`, `GiftMark` (✦ only for gifts brought home), `StallTag` (indigo 土産, only for the selected station and the latest 3 whose stock arrived since the shop was last opened), `TamaOnMap`. A click on a reached station opens its postcard, hover shows `PrintCard`. `tapTama` is shared with the scroll.

**The stamp book (J4, 3 November)**
- `journey/book.ts` (pure, 4 tests): four stations to a spread, two to a page (`spreadOf`, `spreadStations`, `turn`, `legsToGo`), 14 spreads. `journey/BookView.tsx` replaces the old side-pane list: `B` (or the bar's 御朱印) shows the spread in place of the garden, full width. Each reached cell is the print, the hanko (seeded tilt and ink from `stampLook`), the station kanji, name, reading and the day; a station ahead is blank paper with its name and "in N legs". `→` / `PageDown` turn forward, `←` / `PageUp` back, `Home` first, `End` the spread where the journey stands, the side buttons too; a click on a reached cell opens its postcard in the side pane (the book closes). The page that arrives folds in from the spine (CSS 3D, 0.42 s); Reduce Motion: no fold. Opening the shop closes the book. It opens on the spread of the newest station.
- **The stamping**: opening the newest postcard the day Tama brought it presses its hanko onto the print (`garden-postcard-seal`: a press, a thump of the print, the ink bleeding in; `arriving` is kept from the first render because opening the card makes it seen) and plays `stamp()`. `stamp()` and `page()` are in `sound.ts` (synthesized like the rest; off unless the learner turned sound on). Reduce Motion: the seal is simply there.
- e2e: B opens a spread of four (one stamped, three blank in the test data), → and ← turn, a stamped cell opens its postcard; screenshots `garden-book.png`, `garden-book-turned.png`. The seal press cannot be reached in the e2e data (it needs a trip home) and was not looked at in motion; the mid-journey spread was rendered statically (legs 5) with the print images missing. **The learner has not seen the book or the stamp yet.**
- Not done: going back to the book from a postcard returns to the newest spread, not the one the card was opened from.

**The arrival frame and the docs (J5, 3 November)**
- The postcard's front is the print in a dark frame with a thin cream rule, a vertical title cartouche (the print's Japanese title) at the top right, and Tama small in a round corner badge at the bottom left (the garden's own `TamaFigure`, with the palette variables set on the svg since the pane sits outside the scene). The hanko of a newly arrived card lands at the bottom right. Only drawn when the print exists.
- Docs rewritten to match: `pc-garden.md` 4.2 (the Journey map) and 4.3 (the framed postcard, the stamp book spread), `work-plan.md` track G, `pc-reader.md` 16.3 (garden row).
- e2e: the postcard front has the cartouche and Tama (screenshot `garden-postcard-front.png`). All other J checks stay (R, stepping, the B spread and turns).

**Review rounds (1 and 2 November)**
- The stall is a building: drawn at `STALL_SCALE` 1.7 (`STALL_W` 150), standing on a flagstone slab with a shadow, with a soft lantern glow at night (glow ×0.4, drawn behind the stall). The two back maples are smaller (`backTrees`: scale .62-.92), with a ground shadow and shrubs at the foot. The moon rides the top of the visible sky (`Moon` takes `y`, the scroll passes `viewY + 50`). The coin badge has an amber frame and fill (`shop.css`).
- The overlay's English for one Japanese line joins its clauses with " / " unless the earlier one ends in punctuation (`joinEnglish`, `subtitles/english.ts`).

**Tests**: Vitest 462 (the whole reader suite), typecheck, lint, e2e (about 108 checks) green at the last full run. The S1 timing test in `open.integration` was removed at the learner's request (it failed under load).

### Not yet looked at by the learner
The stamp book and the seal press, the softened night glow of the stall, the new maples and stall slab, the moon's new place at night, and the zoomable map in the real app. Judge them before J4.

### Left to do
1. **Overlay (needs a fresh screenshot from the learner)**: the old screenshot is gone from `docs/pics`. The caption bar has no romaji (only the lyrics panel does, already its own muted italic line) and the transcript panel already follows `html[dark]`, so the two remaining notes ("romaji on its own faint line under the subtitle", "a dark transcript panel following the page theme") cannot be placed without seeing what the learner saw.
2. The learner's look at J4 and J5 (the book, the stamp press, the framed postcard), and the stall, maples and moon at night.
3. Small: Tama's walk is a position, not a movement (and a Reduce Motion jump has nothing to reduce yet); station names on the map show only for the selected one; the zone bar's text size.
4. The stamped hanko after opening the newest postcard has no e2e (it needs a trip home in the test data).
5. At the merge into `reader`: the shop doc lines for `pc-reader.md` 4.11 and 16 are still due (`pc-shop.md` section 11).
