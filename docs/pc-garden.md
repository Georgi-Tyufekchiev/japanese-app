# The garden on the PC: UI/UX design

Status: designed 29 October 2026, built 29 October – 3 November 2026 (sections 11 and 12.7; what is left: work-plan.md). **The PC garden is its own thing**: on the phone it is a shelf of pots
because the screen is small; on a monitor it becomes a whole garden to walk through, alive and playful. What must
stay the same is only what the data *means* (`docs/pc-reader.md` 4.11 "only the drawing and the detail differ"):
the same kanji are the same stage, thirsty when due, Tama at the same station with the same postcards and gifts on
every device. Rules: `docs/garden.md` (what the garden is), pc-reader 4.11 (shared rules), 7.1 (PC principles and the design findings). If this file and those disagree, they win.

## 0. For the implementer (read first)

- **Nothing new is synced or stored in user.db.** Derive everything with the shared, pure code: `utils/garden.ts`
  (`stageForBox`, `bedsFrom`, `stageGroups`, `isGraduated`, `grovePlants`, `groveKanji`, `seasonFor`, `GIFTS`,
  `giftsFor`, `nextGift`, `YARD_SCENES`), `utils/journey.ts` (`catState`, `tamaPose`, `tamaLine`, `legsWalked`),
  `utils/roads.ts`, `utils/tokaido.ts`, `utils/kanjiTree.ts` (`treeLeaves`, `leafFor`), `utils/encouragement.ts`
  (`tamaNote`), `services/db/garden.ts` (`getGarden`, `getJourneyFacts`, `markPostcardSeen`). A shared function that
  is missing something is changed in the shared file (one branch; CLAUDE.md item 18).
- **Allowed local state (localStorage, per PC, never read for game logic)**: camera position and zoom, sound on/off,
  the last garden snapshot seen (only to animate what changed since, 3.6). If it is lost, nothing shown differs.
- **New PC-only rewards** (koi, 3.4) must be derived from synced data and get one line in pc-reader 4.11 first,
  like Tama's teahouse.
- **Never import `components/garden/*`** (react-native-svg). The PC has its own art in `reader/src/study/garden/`.
- **Colours**: the PC garden has its own muted ink-wash palette (10), kept in `reader/src/study/garden/palette.ts`,
  not the phone's `gardenColors` / `SEASON_COLORS`. Meaning colours stay shared: thirsty is `indigo`, box colours
  (`leitnerColor`) only on badges and in the side pane.
- **The art is drawn already**: `docs/pc-garden-art/` (10). Port its path data and palette; don't redesign.
- **Words**: "Tricky kanji" never "problem"; Tama has no pronoun; "list" never "tag"; box names via `leitnerName`.

## 1. Where it lives

- A Study section **Garden**, glyph **庭**, after Breakdown in `sections.ts` (Alt+1…7 unchanged; Garden Alt+8, Data
  Alt+9, Settings Alt+0). Keys go in `shortcuts.ts` and the Keys panel.
- Today's Tama line links to the garden (to the gate when Tama is back).
- Nothing of the garden on the YouTube overlay; at most a tiny sleeping Tama in the toolbar popup (4.11).

## 2. The concept: a garden scroll (庭の絵巻)

The garden is one wide **picture scroll** (emakimono), panned left to right like unrolling it. Style: **ink wash
with light colour** (墨絵 + 淡彩): ink outlines, soft watercolour fills, paper grain, generous empty paper. It sits
naturally beside Hiroshige's prints. Zones, left to right:

```
 縁側 veranda ─ 畑 the beds (N5 … N1, 他) ─ 池 the pond ─ 丘 the hill with the kanji tree ─ 門 the gate ─ 東海道 →
 Tama's basket,  plots of plants on       koi, stepping   the tree, the yard     where Tama    the road, the
 shelf gifts,    stepping-stone paths,    stones, 鹿威し   scene, Yuki, lantern   leaves and    journey (4)
 daruma inside   wooden signs N5 / N4                                            comes back
```

- The scroll is as long as the garden needs: each bed plot grows with its plants, so 30 kanji is a small cottage
  garden and 2,000 a large estate. Empty land beyond the last bed is plain paper with a few grass strokes (room to
  grow, never "missing").
- **Camera**: drag (or Space+drag) to pan, wheel to zoom across three levels: **overview** (the whole scroll fits),
  **zone** (a bed or the pond fills the screen), **close** (a plant large enough to read its kanji on its label).
  Keys: `←` / `→` pan, `+` / `-` zoom, `1`–`9` jump to a zone, `Home` the veranda, `G` the gate.
- **Zone bar** along the bottom (the scroll's minimap): a thin strip of the whole scroll with labelled zones and a
  frame for the view; click or drag it to move. Thirsty spots show as blue dots on it, so watering is never hidden.
- A **header bar** above the scroll, one line of figures (16.5: figures in a bar, not tiles):
  `庭 Garden · 142 plants · 9 thirsty · 37 in the tree · 秋 · evening      [ ⌗ List ] [ 🔈 ] [ Water 9 · W ]`
- A **side pane** opens beside the scroll (never over it: the scroll narrows) for a selected plant, Tama, a postcard
  or a gift; `Esc` closes it.
- **List** (`L`) swaps the scroll for the dense board of 3.7, for when the learner wants work, not play.

## 3. The garden

### 3.1 Plants in the beds

- Each JLPT level with started kanji is a **plot** (`bedsFrom`): a raked-earth bed edged with stones and a wooden
  sign (立て札) "N5 · 27". Plants stand in loose rows ordered by kanji id, so a kanji keeps its place as the bed grows
  (new kanji only add at the end; nothing reshuffles).
- Every started, not-graduated kanji is a **plant on the ground** with a small wooden label in front, the kanji in
  Mincho (readable at zone zoom and closer; at overview the labels fade out). Stage by `stageForBox`: 種 seed mound,
  芽 sprout, 苗 young plant, 蕾 bud, 花 the season's flower (sakura sapling, hydrangea, chrysanthemum, plum), each
  with 2–3 drawn variants picked from the kanji id so a bed doesn't look stamped.
- **Thirsty**: droops, paler, dry cracked soil, a small blue drop above it. **Tricky**: a bamboo stake tied with
  straw (添え木), never shown as failing. Today's new kanji are seeds in a small seed tray by the veranda.
- **Hover**: the plant leans toward the cursor (a spring), and a tooltip: `学 · 蕾 bud · Confident · due tomorrow`
  (thirsty in blue, tricky in amber). **Click**: selects it (side pane). **Double-click** / `Enter`: open in Kanji
  (`nav.ts`). Right-click: Open in Kanji · Write it now · Add to list… · I know this kanji. Shift/Ctrl-click or a
  drag-lasso selects several → bulk bar: "5 plants · Water these · Add to list…".
- **Keyboard**: `Tab` / arrow keys move a focus ring plant to plant (the camera follows); every plant is an
  accessible element with its label as its name.

### 3.2 Watering (the core interaction)

Watering still means reviewing: nothing here replaces a review.

- **Water N** (header, `W`) starts what Today's **Review →** starts (writing, then flashcards).
- **The watering can** (じょうろ, by the veranda well): pick it up (click or `C`), the cursor becomes the can, and
  each thirsty plant clicked (or brushed over with the button held) gets a ring and joins the round; a counter rides
  on the can ("4"). Click the can's badge or press `Enter` → a writing round of exactly those kanji. `Esc` puts the
  can back. Non-thirsty plants can be picked too (a practice round, `review_log.practice` as everywhere).
- **Coming back** after the round: the camera returns to where the learner was and plays 3.6 (rain from the can's
  spout, plants perk up, grown ones grow).

### 3.3 The veranda (縁側)

The house's edge on the left: Tama's basket in the sun (the pose from `tamaPose`), shelf gifts on a low shelf
(tea, marquetry box, beckoning cat), the noren in the doorway, the wind chime under the eaves, the Odawara lantern,
the daruma and fan inside the room (garden.md 3.5 places, translated to the house). Unearned gifts: nothing drawn
(the Gifts list shows outlines, 4.3).

### 3.4 The pond (池)

- Stepping stones, reeds, a 鹿威し bamboo fountain that tips and clacks every ~20 s.
- **Koi** (PC-only reward, derived): one koi per 100 known words (`wordStates` knowledge, synced), up to 12; colours
  fixed by index. Click the water: ripples spread and the nearest koi swim to them. Hover a koi: "Your 400th known
  word ✓". Add the rule to pc-reader 4.11 before building.
- Seasonal: lotus in summer, floating maple leaves in autumn, a thin ice edge in winter.

### 3.5 The hill and the kanji tree (丘)

- The niwaki from `treeLeaves` (every leaf where `leafFor` puts it, as on the phone; up to 700 drawn), on a mossy
  hill, larger here. Title on a sign: `groveKanji` (木 / 林 / 森) + "37".
- **Hover a leaf** (hit radius 8 px, the nearest wins): its kanji grows out of the leaf in a tooltip. Click →
  side pane. The yard around it: `YARD_SCENES` scene (hanami mat, morning glories, leaf pile, snowman), the stone
  lantern, the tanuki, Yuki playing.
- **The grove pane** (click the sign): every graduated kanji by JLPT in a dense grid; hovering a cell makes its
  leaf glow on the tree, and the other way round.

### 3.6 Life: time, weather, growth

- **Time of day** from the PC's clock: morning mist, bright noon, warm dusk (lanterns light, the paper lantern
  glows), night (dark wash, stars, fireflies in summer, Tama asleep). Follows the theme: dark mode is always night-ish.
- **Season** from `seasonFor(date)`: petals drift, green, maples redden and drop, snow settles on stones and roofs.
- **Weather** seeded from the date (`dayIndex`), so every device would agree: mostly fair, some rain days (puddles,
  rings on the pond, Tama under the eaves), some windy days (stronger sway). No network.
- **Growth since last visit**: the garden compares today's plants with the last snapshot it showed (localStorage):
  a new seed is pressed in, a plant that grew a stage unfurls into the next one (600 ms), a watered plant perks up,
  a newly graduated kanji floats up the hill as a leaf and settles on its pad. Shown once, then the snapshot updates.
  A demoted kanji simply is its smaller stage ("resting"); no sad animation.

### 3.7 List view (dense)

Kanban columns from `stageGroups`: **Thirsty · 芽 · 苗 · 蕾 · 花 · 樹 in the tree**, each with its stage kanji, name and
count, filled with 44 px kanji chips (stage dot, drop when thirsty), all shown, columns scroll inside. Bed chips
above (`[` / `]`). Same hover, click, selection, right-click and the watering-can selection as the scroll.

## 4. Tama, Yuki and the journey

### 4.1 Tama in the garden

- **Home / back / rest / ready** (`catState`): Tama is out in the garden, doing small things on a loop chosen by
  the date and time (deterministic, so it looks planned): naps in the basket or a sunny spot, walks the stepping
  stones, watches the koi, chases a butterfly or a falling leaf, sits by the plant last watered. Never walks over
  a label being hovered. `ready`: sits by the gate, looking down the road ("N more reviews and Tama sets off for 島田").
- **Away**: no Tama in the garden; the basket holds the folded note; the gate stands open.
- **Back**: Tama waits at the gate with the postcard in its mouth, tail up. The camera starts at the gate on the
  first visit of the day. Click Tama → the postcard opens (4.3) and `markPostcardSeen` runs.
- **Click Tama any time**: a pet: purrs (`(=^･ω･^=)` puff), the note `tamaNote` in a speech bubble, side pane shows
  Tama's card (`tamaLine`, the place, the next gift from `nextGift`, a link to the road). Double-click: Tama rolls over.
- **The cursor**: sometimes Tama's ears follow it; holding still near Tama for 3 s makes Tama come and sit by it.
- Yuki (once earned) trots after Tama or plays with the season's scene; click: a bark puff ワン！.

### 4.2 The road: the Journey map (replaces the sideways road)

The design is section 12. The scroll ends at the gate: a gate square (門前)
with the shop's stall and a 道標 milestone "東海道 →". The milestone, `R` and Ctrl+K "road" open the **Journey view**, the third view of the
Garden bar (Garden · List · Journey): the whole Tōkaidō on one painted map (washi, sea, mountains, Fuji, rivers, Lake Biwa; stations at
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

## 6. Technology and performance

- **Scene**: one SVG for everything the learner can point at (plants, labels, Tama, gifts, leaves, stations), each
  plant a `<use>` of a stage symbol with a transform; **one canvas layer** above it for particles (petals, snow,
  rain, fireflies, ripples) with `pointer-events: none`. No game engine needed; PixiJS only if the profiler says so.
- **Culling**: render only zones in or near the view (the scroll can hold 2,000 plants); labels only at zone zoom.
- **Animation**: one `requestAnimationFrame` loop for the canvas and Tama; CSS / Web Animations for sways and grows.
  Stop the loop when the section is not shown or `document.hidden`. Target 60 fps on a mid laptop at 1440p.
- **Reduced motion** (`prefers-reduced-motion`): no particles, no camera flights (jump instead), no Tama wandering
  (Tama sits in the basket); the slow breathing and chime sway stay, as on the phone.
- **Art pipeline**: SVG symbols in `art/`, ported from `docs/pc-garden-art/` and drawn by the rules of 10; a new
  piece is previewed in all seasons and times of day before it is wired.

## 7. States to design and test

| State | What the scroll shows |
|---|---|
| No kanji started | The veranda, Tama asleep, an empty raked bed with a sign "Start a kanji to plant it" → Kanji |
| All watered | Header "All watered (=^･ω･^=)", no Water button, the can rests by the well |
| Tama back | Camera opens at the gate, Tama with the postcard |
| Tama away | Empty basket and note, gate open, Tama walking on the road |
| Every road walked | Tama rests at 京都; the road fully inked; stamp book full |
| 2,000 kanji | Long scroll, culled; the tree full; List view still instant |
| Dark mode / night | Night wash, lanterns lit; prints keep their colours on a dark card |
| Reduced motion | As 6 |

## 8. Code layout

- `reader/src/study/garden/`: `GardenView.tsx` (header bar, Water, the views, the side pane and its panes: plant,
  Tama, grove, shop), `Scroll.tsx` (camera, culling, plants as `<use>` symbols, HTML labels, placed shop items),
  `ZoneBar.tsx` (minimap), `Panes.tsx` (postcard, gifts), `ParticleLayer.tsx` (one canvas), `useTamaScene.tsx`,
  `useMover.ts`, `sound.ts`, `prints.ts`, `palette.ts` (`--g-*` variables), `garden.css`.
- Pure, with Vitest tests in `__tests__/`: `layout.ts` (geometry, camera maths, slots, stall and milestone
  positions), `listBoard.ts`, `plantText.ts`, `tamaLife.ts`, `koi.ts`, `treeHit.ts`, `life.ts`, `slotChoice.ts`.
- `art/`: `Backdrop`, `Scenery` (fence, plots, pond, hill, gate, `SceneDefs`), `PlantDefs`, `Tama`, `Gifts`, `Pond`,
  `Tree`, `Life`, `Milestone`, and the shop's `Stall`, `ShopItems`, `Wear`.
- The journey: `reader/src/study/journey/` (12.7). Outside the folders: `sections.ts` (Garden, Alt+8), `shortcuts.ts`,
  `TodayView.tsx` (Tama's line links to the garden), `CommandPalette.tsx`, `reader/scripts/e2e.mjs` (the Garden checks:
  hover, side pane, the watering can, List view, the gate and a postcard, the journey, the shop, frames per second).

## 9. Build order

Done: the art spike (accepted 29 October 2026 after two rounds, 10), the section and List view, the scroll, watering,
the veranda and Tama, the pond and hill, life, the road and postcards (later replaced by the journey, 12), sound,
Reduce Motion, Ctrl+K and the e2e. What is left is in work-plan.md.

## 10. The art (spike accepted 29 October 2026)

Reference in `docs/pc-garden-art/`: `scene.dc.html` (the whole scroll: every drawing's path data, the palette and the
time-of-day veil in its script; props `season`, `time`, `tama`), `tama.dc.html` (Tama's five poses),
`stages.dc.html` (plant stages × seasons, thirsty, tricky), and screenshots (`spring-day.png`, `summer-night.png`,
`autumn-dusk.png`, `winter-day.png`). The `.dc.html` files are design-canvas mockups (holes like `{{c.ink}}`,
`<sc-for>`), not code to ship: port the SVG and the numbers into React components. The live canvas is
https://claude.ai/artifact/YEDpfbQE5pj8f1zs5hNQhD.

Rules (each learned from the first round):

- **Style**: ink outlines over flat, muted wash fills on paper, a faint grain over everything, and a slight
  hand-drawn wobble (an `feTurbulence` 0.045 + `feDisplacementMap` scale 1.6 filter) on the whole scenery layer,
  never on text.
- **One palette** (`BASE` and `SEASONS` in `scene.dc.html`): ink `#2A2622` (never pure black), one red `#C2493F`,
  one gold `#D9A441`; Tama fur `#F4EFE6`, patch `#E39256`, dark patch `#4A423A`; the season colours are muted
  versions of the phone's. Saturated fills (the first tree's pink ovals, a bright red daruma) read as clip art.
- **One outline weight**: 1.2 for main shapes, 0.8–1.0 for details and plants; Tama the same as everything else.
- **Time of day is a veil, not a second palette**: the scenery is drawn in day colours, then a veil (dusk `#8C4A28`
  at 13%, night `#070B18` at 70%); above the veil come the lights (shoji, lanterns, moon, stars, fireflies), Tama and
  the basket in the room's light pool, the labels and the UI. Dark mode is the night veil.
- **Text from data is HTML over the SVG** (plant labels, tooltips): text holes inside SVG don't render in the mockup,
  and HTML labels are what keyboard focus and screen readers need anyway.
- **Composition**: nothing cut by the frame or by another zone; things touch the ground (sunk stones, a light pool, a
  shadow); paths go around features, never over them; the hill is a low, wide moss mound, not a half disc; the gate
  stands fully inside its zone with the road leading away; emaki mist bands (すやり霞) separate zones and sit behind
  buildings, never across them.
- **Growing the scroll**: each new bed is a plot like N5 / N4 (raked earth, wooden edge, a sign); the tree's cloud
  pads come from `cloud(cx, cy, rx, ry)` in the script (a lobed top over a rounded base), its leaves placed inside
  each pad.

## 11. As built: choices not in sections 1–10

Built 29 October – 1 November 2026 in the nine steps of section 9, then the journey (12). The code is under
`reader/src/study/garden/` (section 8). What the code alone doesn't say:

- **Beds**: two rows of plants per plot, kanji by id, the plot widens by columns (`layout.ts`); graduated kanji leave
  the beds for the tree, but a thirsty mastered kanji stays in its bed, drawn as a flower. An empty garden shows one
  empty N5 plot with "Start a kanji to plant it".
- **Per-PC state** (allowed by section 0, never read for game logic): `onigi.garden.camera`, `onigi.garden.mode`,
  `onigi.garden.visit` (the first visit of the day with Tama back starts at the gate), `onigi.garden.snapshot` (for the
  growth animations), `onigi.garden.sound`. All are in the key registry (pc-reader.md 6.2).
- **Labels** are HTML buttons over the SVG, shown from the zone zoom level in; zone signs ("N5 · 12", "林 · 37") too.
  Zone keys `1`–`9` index the zones left to right (the zone bar reaches all).
- **Drawing cost**: the grain is a static CSS data-URI overlay; the wobble filter is only on the veranda, pond, hill
  and gate groups, not on plots, fence or plants. Widen it only after measuring a full garden on the tablet.
- **Watering**: `C` or the Can button takes the can up; a click (or Shift / Ctrl-click without it) picks a plant; the
  header shows `Write N` (`Enter`). The round is `WritingStart { kind: 'chosen', literals, practice }` run by
  `WritingSession` inside `GardenView` (graded when every picked kanji is thirsty, else a practice round).
- **Tama** (`tamaLife.ts`, pure): 20-minute slots; 22:00–06:00 always the basket; otherwise the slot's hash picks
  basket, sunny deck, a stepping stone, the pond's stone or beside the plant last watered; in rain, the deck under the
  eaves; at night (or dark mode) asleep in the basket. `ready` and `back`: at the gate. `useMover.ts` walks a figure
  between spots (a jump with Reduce Motion). Yuki trots after Tama 0.7 s later and lives on the hill while Tama is in
  the basket or away. **Only earned gifts are drawn** (a new garden has no noren). Tama's "back" ends when the newest
  postcard is opened (`markPostcardSeen`); an older one changes nothing.
- **Koi** (`koi.ts`): `koiCount(known)` = one per 100 known words, at most 12; one `requestAnimationFrame` loop writes
  `transform` attributes (no React renders per frame), only while the pond is in view and not with Reduce Motion. The
  鹿威し tips every 20 s. The tree (`treeHit.ts`, `art/Tree.tsx`) uses the shared niwaki geometry, one leaf per
  graduated kanji; the grove pane lists them by JLPT.
- **Life** (`life.ts`, pure): `timeOfDay(hour, dark)` (morning 05–08, day 08–17, dusk 17–20, night; dark mode is
  always night), `VEILS`, `weatherFor(date)` seeded by `dayIndex` (about 20 % rain, 10 % wind, no network), the growth
  diff `changesSince(snapshot, plants)`; the first visit on a PC animates nothing, and a demotion is just the smaller
  stage. The veil is one flat wash, and a system theme change while the page is open isn't followed.
- **Sound** (`sound.ts`): synthesized, off until turned on (`M`); a page that restores "on" starts the audio at its
  first click. The levels (master 0.7, rain 0.05, crickets 0.007) are guesses: tune by ear.
- **Ctrl+K** (`GARDEN_ENTRIES`): "stamp", "postcard", "gift", "road", "gate", "tama", "pond", "koi", "tree", "veranda" …
  open the garden at that place or panel (`NavTarget` `{ section: 'garden', place?, panel? }`).
- **Performance**: the e2e counts frames for two seconds at overview and in a zone and wants 30 fps or more; a full
  garden (hundreds of plants, 700 leaves, 12 koi) on the tablet is not measured yet.

## 12. The journey on the PC: a painted route map

Formerly `pc-garden-journey.md`. It replaces the sideways road of the first build (4.2 is its summary). Rules
that win: pc-reader.md 4.11 (the journey is the same on both apps), section 0 here (derived data only, nothing new
stored), pc-shop.md 0 (nothing bought changes the journey).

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

### 12.4 What changed in the garden scroll

- The old sideways road is gone: `RoadScene`, `roadLayout.ts` (its `reachedOn` and `dayLabel` live in `journey/days.ts`),
  `layout.road` and `sceneWidth` (the scroll is its true width again), the road's sky/ground reach in `Backdrop`, `tamaRoadX`.
- **The gate becomes a 門前 (the square in front of the gate)**: Tama waits at x 150, the **shop's stall** stands inside the gate
  zone (gate.x + 330, drawn 1.7 times on a flagstone slab, `stallPosition`), and a **道標 (milestone) "東海道 →"** beside it opens the Journey view
  (click, or `R`). The scroll's far edge fades into mist and a low hill instead of ending on bare ground. The "Gate → 東海道" zone
  label stays.
- Today's Tama link, the first-visit-of-the-day rule and "To the gate" keep going to the gate (Tama waits there when back). Clicking
  Tama while back still opens the newest postcard (and sets the Journey view to that station).

### 12.5 The shop on the map

The shop (`docs/pc-shop.md`) has its stall on the road side of the gate, in a gate zone 330 wide. Rules for the two to fit:

| Point | Decision |
|---|---|
| The stall | Stays in the gate zone, in the scroll. Slots, `stallPosition`, `slotPositions` and their tests do not change; run them after step J0. The new milestone stands next to it, never over a slot (`gate.side` stays free). |
| Opening the shop | `S`, the coin badge and Ctrl+K "Shop" still fly to the stall. From the Journey view they **switch to the Garden view first** (previews and arranging need the scroll). Closing the shop leaves the learner in the Garden. |
| Side pane | One pane slot for everything: plant, Tama, shop, postcard, stamp book, gifts, grove. The Journey view uses the same slot (so a postcard opened on the map sits beside the map). `GardenView` stays the only chooser. |
| Stock arriving | Stock arrives at stations (`catalogue.ts`, the "Arrives" column). The map marks each such station with a small indigo **土産** tag ("new things for the stall") and the count; the gifts keep the amber ✦. Two different marks, never alike (shop rule: nothing shares a look with a journey gift). Names of unreleased items stay in the shop's own "Arriving" list. |
| Print editions (the shop's Extras, not built yet) | Every place a print shows goes through `prints.ts` `printFor(station, edition = 'tokaido')`, so the map card, the postcard, the stamp book and the arrival frame all follow the edition the learner chose, and the shop's edition switch only changes the data and the credit. |
| Sound packs (Extras) | `sound.ts` is the single place sounds are made. `stamp()` and `page()` are there; a pack replaces the synth voices behind the same names. |
| Coins | The Journey view shows the same top bar and coin badge. Stamping, opening postcards and turning pages earn nothing and cost nothing (coins come from reviews, saved lines and known words only; nothing bought changes the journey). |
| Cursor, theme, paper | Themes and cursors apply to the map and the book like anywhere in Study; the pen paper is not used here. |

### 12.6 States to design and test

0 legs (Tama at 日本橋, nothing inked) · 1 leg · mid-journey (the sea stretch) · 54 legs (京都, the whole route inked, no "ahead") ·
Tama away / home / back (with the postcard waiting) · the newest postcard seen → Tama home · night and each season · rain and wind
(rain falls over the map; no wind effect) · Reduce Motion (Tama jumps along, the book turns without 3D, the hanko appears without
the press) · a narrow window (the map zooms to fit, the side pane covers it as in the scroll) · keyboard only · the shop's preview
open when `R` is pressed (the preview ends first, as a review session ends it).

### 12.7 As built

Built 1–3 November 2026 (steps J0–J5) on the learner's direction of 1 November: a journey map plus a real stamp book,
with the stations at real positions, painted loosely. Where things are (`reader/src/study/journey/` unless noted):

- **The scroll (J0)**: it ends at the gate square (門前): the gate zone is `330 + SQUARE_W` (`SQUARE_W` = 170,
  `gardenEnd(layout)` = where fence posts and stepping stones stop). The stall stands at gate.x + 330 (`stallPosition`),
  the 道標 at gate.x + 470 (`milestonePosition`, `garden/art/Milestone.tsx`), tested clear of every slot and of the
  stall. The far edge is a low hill and a mist fade (`EdgeMist`). The overview frame is as tall as the scene needs
  (`heightFor` in `Scroll.tsx`, worked out from the width, not read from the element).
- **The view (J1)**: Garden · List · Journey is one segmented switch (`.garden-views`; `L`, `R`); the Journey view is
  never remembered. `←` goes west (next station), `→` back, `Home` / `End`, `Enter` opens the postcard in the side pane,
  `R` / `Esc` leave. `R`, Ctrl+K "road" and the milestone all call `openJourney` (it ends a shop preview and arranging
  first); `S`, the coin badge and Ctrl+K "Shop" switch to the Garden first. `route.ts`: 55 lat/lon pairs, `project`,
  `STATION_POINTS`, one Bézier per leg, `pointAt`, `nearestStation`, `PAPER` 1800 × 760 at 4.2 units a km, Kyoto left,
  Nihonbashi right; tests: every station present, west-to-east monotone, all on the paper. `view.ts` (pure): wheel
  zooms around the pointer, drag pans, `+` `-` `0` (whole road) `F` (back to where you are); it opens framed on the
  stretch walked plus a few stations ahead; `markScale(zoom)` = zoom^-0.7 keeps marks nearly constant in size.
- **The painting (J2)**: `geography.ts` (pure: sea polygon, Lake Biwa and Lake Hamana, rivers, six mountain groups,
  Fuji, sea names, the 七里渡 ferry, `isSea`; tests keep all 55 stations on land) and `art/RouteMap.tsx` (washi, land
  tint, ridges with snow caps in winter, Fuji, sea with halo and waves, lakes, rivers, season flecks, cartouche,
  compass; night: lighter wash, navy sea tint, stars, moon). Seasons and weather reuse the garden's `life.ts` and
  `ParticleLayer`. Redraw coordinates freely: the tests keep stations on land.
- **Stamps and Tama (J3)**: `stamps.ts` (pure: `stampLook`, `tamaOnRoute`, `stockByStation`) and `art/Stamps.tsx`
  (`Hanko`, `Ring`, `GiftMark` (✦ only for gifts brought home), `StallTag` (indigo 土産, only for the selected station
  and the latest 3 whose stock arrived since the shop was last opened), `TamaOnMap`). `tapTama` is shared with the
  scroll.
- **The stamp book (J4)**: `book.ts` (pure: `spreadOf`, `spreadStations`, `turn`, `legsToGo`; 14 spreads) and
  `BookView.tsx`: `B` (or the bar's 御朱印) shows the spread in place of the garden, full width; `→` / `PageDown`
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
