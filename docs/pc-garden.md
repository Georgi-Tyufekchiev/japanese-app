# Tama's journey on the PC: the route map, the stamp book and the postcards

Status: the garden and the shop were removed on 13 November 2026 (the learner saw no point in them); **Tama, Yuki and the
journey stay**. This file keeps what is still true of the journey in Onigi Reader's Journey section (`#/journey`, Alt+8;
an old `#/garden` address lands there): the route map (12), the postcards, the stamp book and the souvenirs (4.2, 4.3), and the
sound (5). The sections about the garden scroll, its plants, the shop and the coins are gone, and their numbers are left
unused so that the references in the code (`docs/pc-garden.md 12.2`) stay valid. The rules: `docs/journey.md` (what the journey
is), pc-reader 4.11 (shared rules). If this file and those disagree, they win.

**Where Tama and Yuki live for now.** Tama's card (open when Journey opens) draws Tama curled up or sitting, with Yuki beside
once Yuki has come home (station 3); Yuki dozes when Tama does. Tama is on the map as before. The souvenirs that lived on the
veranda and the hill (the lantern, the noren, the tanuki ...) are listed as "waiting for the house": a Japanese house interior
is planned to give Tama, Yuki and the souvenirs a home again (`docs/journey.md`, "Later: the house").

## 4. Tama, Yuki and the journey

### 4.2 The road: the Journey map (replaces the sideways road)

The design is section 12. The map is the Journey section's only view now (it was the third view of the Garden bar): the whole Tōkaidō on one painted map (washi, sea, mountains, Fuji, rivers, Lake Biwa; stations at
their real positions), pan and zoom for looking closer.
- **Stations are stamps**: reached ones a red hanko with the station's kanji (seeded tilt and ink), ahead a small ring. The route is inked up
  to where the journey stands, dotted beyond (data: `TOKAIDO`, `placesReached`, `legsWalked`; geography in `journey/route.ts`).
- **Tama on the map**: away, walking the next leg through the day; otherwise sitting at the station, with the postcard when back. Gift
  stations show the amber ✦ once the gift is home; stations where the stall gets new stock show an indigo 土産 tag (selected station and the
  latest arrivals only).
- Hover a reached station: its print, name, reading, print title and the day reached. Click: its postcard in the side pane. `←` / `→` step
  through the stations, `Enter` opens the postcard.

### 4.3 Postcard, stamp book, gifts

- **Postcard** (side pane, or full width with `F`): the print as large as fits (800 px JPEG, never upscaled) in a dark ukiyo-e frame with a
  title cartouche and Tama small in the corner (the arrival frame); the newest one, opened the day Tama brought it, has its hanko pressed onto
  the print (press, thump, ink bleeding in; `stamp()` in sound; no motion with Reduce Motion). On a
  paper card that turns over like a real postcard (front the print, back the message): "ただいま！" (today's only),
  the `Hanko` with the station name, "Station N of 53", a kanji from the trip with the learner's stage
  ("In your garden: 蕾", click → the plant in the garden), the gift and its story, the print's credit.
- **Stamp book** (御朱印帳, `B`): a two-page spread in place of the garden, four stations to a spread (`journey/BookView.tsx`): each reached
  cell the print, the hanko, the kanji and the day, the rest blank paper with the name and "in N legs". `←` / `→` turn the page (a short 3D
  fold; none with Reduce Motion), a click opens the postcard.
- **Gifts** (`T`): each gift drawn with its story, where it lives (click → the camera flies there), unearned ones as
  a faint outline "at 鳴海, in 17 legs".
- Prints: bundle `assets/prints/tokaido/*.jpg` via Vite (`import.meta.glob(..., { eager: true, query: '?url' })`);
  not `assets/prints/index.ts` (phone-only). Lazy-load.

## 5. Sound (off by default, `🔈` in the header, remembered per PC)

Synthesised with Web Audio, no files: the 鹿威し clack, the wind chime, soft rain, a purr when Tama is petted, a
water trickle while watering. Never during a review; quiet (−20 dB); paused when the tab is hidden.

## 12. The journey on the PC: a painted route map

Formerly `pc-garden-journey.md`. It replaces the sideways road of the first build (4.2 is its summary). Rules
that win: pc-reader.md 4.11 (the journey is the same on both apps), docs/journey.md (derived data only, nothing new
stored).

### 12.1 Why

The learner's verdict on the road (screenshot, 1 November): the sea is a flat rectangle cut off at both ends, the stations are one
house and one post repeated 55 times, the prints are small boards on poles, the stamp book is a list, and 70 % of the window is empty
sky. A 14,000-unit sideways strip cannot make 55 stations feel different. Decided with the learner: **a journey map plus a real stamp
book**, with the stations at **real positions, painted loosely**.

### 12.2 The idea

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

### 12.3 The map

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

### 12.6 States to design and test

0 legs (Tama at 日本橋, nothing inked) · 1 leg · mid-journey (the sea stretch) · 54 legs (京都, the whole route inked, no "ahead") ·
Tama away / home / back (with the postcard waiting) · the newest postcard seen → Tama home · night and each season · rain and wind
(rain falls over the map; no wind effect) · Reduce Motion (Tama jumps along, the book turns without 3D, the hanko appears without
the press) · a narrow window (the map zooms to fit, the side pane covers it) · keyboard only.

### 12.7 As built

Built 1–3 November 2026 (steps J0–J5) on the learner's direction of 1 November: a journey map plus a real stamp book,
with the stations at real positions, painted loosely. Where things are (`reader/src/study/journey/` unless noted):

- **The scroll (J0)**: it ends at the gate square (門前): the gate zone is `330 + SQUARE_W` (`SQUARE_W` = 170,
  `gardenEnd(layout)` = where fence posts and stepping stones stop). The stall stands at gate.x + 330 (`stallPosition`),
  the 道標 at gate.x + 470 (`milestonePosition`, `garden/art/Milestone.tsx`), tested clear of every slot and of the
  stall. The far edge is a low hill and a mist fade (`EdgeMist`). The overview frame is as tall as the scene needs
  (`heightFor` in `Scroll.tsx`, worked out from the width, not read from the element).
- **The view (J1)**: the map is the Journey section's page (`JourneyHome.tsx`). `←` goes west (next station), `→` back,
  `Home` / `End`, `Enter` opens the postcard in the side pane, `R` returns to where Tama is with the panes put away, `Esc`
  closes the full-width postcard, then the pane. Ctrl+K "road" does what `R` does. `route.ts`: 55 lat/lon pairs, `project`,
  `STATION_POINTS`, one Bézier per leg, `pointAt`, `nearestStation`, `PAPER` 1800 × 760 at 4.2 units a km, Kyoto left,
  Nihonbashi right; tests: every station present, west-to-east monotone, all on the paper. `view.ts` (pure): wheel
  zooms around the pointer, drag pans, `+` `-` `0` (whole road) `F` (back to where you are); it opens framed on the
  stretch walked plus a few stations ahead; `markScale(zoom)` = zoom^-0.7 keeps marks nearly constant in size.
- **The painting (J2)**: `geography.ts` (pure: sea polygon, Lake Biwa and Lake Hamana, rivers, six mountain groups,
  Fuji, sea names, the 七里渡 ferry, `isSea`; tests keep all 55 stations on land) and `art/RouteMap.tsx` (washi, land
  tint, ridges with snow caps in winter, Fuji, sea with halo and waves, lakes, rivers, season flecks, cartouche,
  compass; night: lighter wash, navy sea tint, stars, moon). Seasons and weather are `life.ts` and
  `ParticleLayer`. Redraw coordinates freely: the tests keep stations on land.
- **Stamps and Tama (J3)**: `stamps.ts` (pure: `stampLook`, `tamaOnRoute`) and `art/Stamps.tsx`
  (`Hanko`, `Ring`, `GiftMark` (✦ only for gifts brought home), `TeaMark`, `TamaOnMap`). A click on Tama opens the postcard
  when Tama is back, otherwise Tama's card.
- **The stamp book (J4)**: `book.ts` (pure: `spreadOf`, `spreadStations`, `turn`, `legsToGo`; 14 spreads) and
  `BookView.tsx`: `B` (or the bar's 御朱印) shows the spread in place of the map, full width; `→` / `PageDown`
  forward, `←` / `PageUp` back, `Home`, `End` (the spread where the journey stands); a click on a reached cell opens its
  postcard (the book closes). The page folds in from the spine (CSS 3D, 0.42 s; none with Reduce Motion). Opening the
  newest postcard the day Tama brought it presses its hanko onto the print (`garden-postcard-seal`; `arriving` is kept
  from the first render because opening the card makes it seen) and plays `stamp()`.
- **The arrival frame (J5)**: the postcard's front is the print in a dark frame with a thin cream rule, a vertical title
  cartouche at the top right, and Tama small in a round corner badge at the bottom left (the garden's own
  `TamaFigure`, with the palette variables set on the svg since the pane sits outside the scene). Only drawn when the
  print exists.
- **e2e**: R opens the map, stepping, B opens a spread and turns, a stamped cell opens its postcard, the postcard front
  has the cartouche and Tama (screenshots `garden-book*.png`, `garden-postcard-front.png`). The seal press has no e2e
  (it needs a trip home in the test data).
