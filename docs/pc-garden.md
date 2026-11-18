# Tama's journey on the PC: the route map, the stamp book and the postcards

Onigi Reader's Journey section (`#/journey`, Alt+8; an old `#/garden` address lands there). What the journey is:
`docs/journey.md`; the rules shared by both apps: pc-reader.md 4.11, and they win over this file. The garden scroll, its
plants, the shop and the coins were removed on 13 November 2026; their section numbers here are left unused so the
references in the code stay valid.

Tama's card (open when Journey opens) draws Tama curled up or sitting, with Yuki beside once Yuki has come home (station
3); Yuki dozes when Tama does. Souvenirs with `place: 'house'` are listed as "waiting for the house" (`docs/later.md` 2).

## 4. Tama, Yuki and the journey

### 4.2 The road: the Journey map

The design is section 12. The whole Tōkaidō on one painted map (washi, sea, mountains, Fuji, rivers, Lake Biwa; stations
at their real positions), with pan and zoom for looking closer.

- **Stations are stamps**: a reached one is a red hanko with the station's kanji (seeded tilt and ink), one ahead a small
  ring. The route is inked up to where the journey stands, dotted beyond (`TOKAIDO`, `placesReached`, `legsWalked`;
  geography in `journey/route.ts`).
- **Tama on the map**: away, Tama walks the next leg through the day; otherwise Tama sits at the station, with the
  postcard when back. Gift stations show the amber ✦ once the gift is home.
- Hover a reached station for its print, name, reading, print title and the day reached; a click opens its postcard in
  the side pane. `←` / `→` step through the stations and `Enter` opens the postcard.

### 4.3 Postcard, stamp book, souvenirs

- **Postcard** (side pane, or full width with `F`):
  - The front is the print as large as fits (800 px JPEG, never upscaled) in a dark ukiyo-e frame with a title cartouche
    and Tama small in the corner (the arrival frame).
  - On the day Tama brings the newest one, its hanko is pressed onto the print (press, thump, ink bleeding in; `stamp()`
    in sound; no motion with Reduce Motion).
  - The back is a paper card that turns over: "ただいま！" (today's only), the `Hanko` with the station name, "Station N
    of 53", a kanji from the trip with its writing status ("Writing: Confident", `leitnerName`; a click opens it in
    Kanji), the souvenir and its story, and the print's credit.
- **Stamp book** (御朱印帳, `B`): a two-page spread, four stations to a spread (`journey/BookView.tsx`).
  - A reached cell shows the print, the hanko, the kanji and the day; the rest are blank paper with the name and "in N
    legs".
  - `←` / `→` turn the page (a short 3D fold, none with Reduce Motion), and a click opens the postcard.
- **Souvenirs** (`T`): each one drawn with its story. Ones not earned yet are a faint outline ("at 鳴海, in 17 legs").
- **Prints**: `assets/prints/tokaido/*.jpg` bundled through Vite (`import.meta.glob(..., { eager: true, query: '?url' })`),
  not `assets/prints/index.ts` (phone only); lazy-loaded.

## 5. Sound (off by default, `🔈` in the header, remembered per PC)

Synthesised with Web Audio, no files (`journey/sound.ts`): a wind chime, rain, crickets on a warm night, a purr, the
hanko's thump and a page turn. Never during a review, quiet (−20 dB), and paused when the tab is hidden.

## 12. The painted route map

### 12.2 The idea

The learner's verdict on the first build, a sideways road (1 November 2026), was that 55 stations could not feel
different on a long strip. What they asked for instead: **a journey map plus a real stamp book**, with the stations at
**real positions, painted loosely**.

- **The map**: the whole Tōkaidō on **one screen**, as a painted route map in the manner of Edo road maps (絵図). The
  route is about 3:1 (365 × 110 km), so it fits a wide window; pan and zoom are for looking closer, not for getting
  anywhere.
- **Stamps, not signs**: a reached station is a hanko, one ahead a faint ring; Tama is a small cat on the route.
- **Keyboard first**: hover a reached station for its card, click for its postcard; `←` / `→` and `Enter` do the same
  from the keyboard.
- **The stamp book is a book**, and opening the newest postcard stamps its hanko. That press is the reason the stamps
  exist.

### 12.3 The map

All of this is in `reader/src/study/journey/` unless noted.

- **Data**:
  - `route.ts` (pure, tested): the 55 stations' latitude and longitude (names from `utils/tokaido.ts`), `project`,
    `STATION_POINTS`, one Bézier per leg, `pointAt(leg, t)` for Tama, `nearestStation`. `PAPER` is 1800 × 760 at 4.2
    units a km, with Kyoto on the left and Nihonbashi on the right. The tests check that every station is present, the
    route runs west to east, and all points are on the paper.
  - `geography.ts` (pure): the sea polygon, Lake Biwa and Lake Hamana, rivers, six mountain groups, Fuji, sea names,
    the 七里渡 ferry, `isSea`. Its tests keep all 55 stations on land, so coordinates can be redrawn freely.
- **Painting** (`art/RouteMap.tsx`): washi, a land tint, ridges with snow caps in winter, Fuji, the sea with a halo and
  waves, lakes, rivers, season flecks, a cartouche and a compass. At night there is a lighter wash, a navy sea tint,
  stars and a moon. Seasons and weather come from `life.ts` and `ParticleLayer`. The shapes are drawn by hand from the
  geography: painterly, not cartographic.
- **View** (`view.ts`, pure):
  - The wheel zooms around the pointer and dragging pans. `+` `-` `0` (the whole road) and `F` (back to where you are)
    also work.
  - It opens framed on the stretch walked plus a few stations ahead.
  - `markScale(zoom)` = zoom^-0.7 keeps marks nearly constant in size.
- **Keys** (`JourneyHome.tsx`):
  - `←` goes west (the next station) and `→` back; `Home` / `End`.
  - `Enter` opens the postcard.
  - `R` returns to where Tama is with the panes put away; Ctrl+K "road" does the same.
  - `Esc` closes the full-width postcard, then the pane.
- **Stamps and Tama**: `stamps.ts` (pure: `stampLook`, `tamaOnRoute`), `art/Stamps.tsx` (`Hanko`, `Ring`, `GiftMark`,
  `TeaMark`, `TamaOnMap`). A click on Tama opens the postcard when Tama is back, otherwise Tama's card.
- **The stamp book**: `book.ts` (pure: `spreadOf`, `spreadStations`, `turn`, `legsToGo`; 14 spreads) and
  `BookView.tsx`.
  - `B` shows the spread in place of the map. `→` / `PageDown` go forward, `←` / `PageUp` back, and `Home` / `End` jump
    (`End` is the spread where the journey stands).
  - The page folds in from the spine (CSS 3D, 0.42 s).
  - The seal press keeps `arriving` from the first render, because opening the card marks it seen.
- **States the tests and the e2e cover**:
  - 0 legs, 1 leg, mid-journey, and 54 legs.
  - Tama away, home and back.
  - Night and the seasons, rain, Reduce Motion, a narrow window, keyboard only.
  - The seal press has no e2e: it needs a trip home in the test data.
