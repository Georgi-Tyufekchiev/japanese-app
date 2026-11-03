# The garden on the PC: UI/UX design

Status: designed 29 October 2026; build steps 1–4 done (art, List view, scroll, watering), 5–9 to do: see section 11 to pick it up. **The PC garden is its own thing**: on the phone it is a shelf of pots
because the screen is small; on a monitor it becomes a whole garden to walk through, alive and playful. What must
stay the same is only what the data *means* (`docs/pc-reader.md` 4.11 "only the drawing and the detail differ"):
the same kanji are the same stage, thirsty when due, Tama at the same station with the same postcards and gifts on
every device. Rules: `docs/garden.md` (what the garden is), pc-reader 4.11 (shared rules), 7.1 (PC principles), 16.5
(design findings). If this file and those disagree, they win.

## 0. For the implementer (read first)

- **Nothing new is synced or stored in user.db.** Derive everything with the shared, pure code: `utils/garden.ts`
  (`stageForBox`, `bedsFrom`, `stageGroups`, `isGraduated`, `grovePlants`, `groveKanji`, `seasonFor`, `GIFTS`,
  `giftsFor`, `nextGift`, `YARD_SCENES`), `utils/journey.ts` (`catState`, `tamaPose`, `tamaLine`, `legsWalked`),
  `utils/roads.ts`, `utils/tokaido.ts`, `utils/kanjiTree.ts` (`treeLeaves`, `leafFor`), `utils/encouragement.ts`
  (`tamaNote`), `services/db/garden.ts` (`getGarden`, `getJourneyFacts`, `markPostcardSeen`). A shared function that
  is missing something is changed on `main` and merged into `reader` (CLAUDE.md item 19).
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

Rewritten 3 November 2026; the design and its progress are in `docs/pc-garden-journey.md`. The scroll ends at the gate: a gate square (門前)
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

## 8. Code layout (suggested)

- `reader/src/study/garden/`: `GardenView.tsx` (header, scroll or list, side pane), `Scroll.tsx` (camera, zones,
  culling), `ZoneBar.tsx`, `zones/` (`Veranda`, `Beds`, `Pond`, `Hill`, `Gate`, `Road`), `Plant.tsx`, `Tama.tsx`
  (behaviour loop), `Particles.ts` (canvas), `WateringCan.tsx`, `SidePane.tsx`, `ListBoard.tsx`, `Postcard.tsx`,
  `StampBook.tsx`, `GiftsList.tsx`, `sound.ts`, `art/` (symbols), `garden.css`.
- Pure helpers with Vitest tests in `layout.ts` (plot sizes and plant positions from ids, zone offsets, station
  positions along the road, culling ranges), `life.ts` (time of day, weather from the date, Tama's activity for a
  date and time), `growth.ts` (the diff between two snapshots → animations).
- e2e (`reader/scripts/e2e.mjs`): open Garden, hover a plant (tooltip), click (side pane), the watering can picks two
  thirsty plants and starts a round of exactly those, back in the garden after it, List view, pan to the gate and
  open a postcard (`postcardSeenLeg` changes), dark-mode screenshot, no console errors.

## 9. Build order

1. ~~**Art spike**~~: done and accepted 29 October 2026 after two rounds (10).
2. ~~Section, header, data loading, **List view**~~ (done 29 October 2026).
3. ~~The scroll: camera, zones, beds with plants, hover / click / side pane, culling, zone bar~~ (done 29 October 2026; veranda basket, pond, hill and gate are static scenery for now, no time-of-day veil, no particles, no Tama or gifts).
4. ~~Watering: Water button, the watering can~~ (done 29 October 2026; the return animation is left to step 7).
5. The veranda and Tama (states, behaviour loop, petting), gifts in place.
6. The pond (koi after its rule is in pc-reader 4.11), the hill with the tree and grove pane.
7. Life: time of day, season particles, weather, growth since last visit.
8. The road, postcard, stamp book, gifts list.
9. Sound, reduced motion pass, Ctrl+K entries ("Garden", "Kanji tree", "Pond", each station), keys, e2e, a line in
   pc-reader 16.3 and 16.7.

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

## 11. Progress and how to pick it up (29 October 2026)

**Done and committed on the `reader` branch** (`b919b92`, `1b464ef`): build steps 1–3 of section 9.

Where things are (all under `reader/src/study/garden/` unless noted):

| File | What it holds |
|---|---|
| `GardenView.tsx` | The Study section: header bar, Water button, Scroll / List switch (`L`), bed chips and `[` `]` (List view), side pane (selected plant), keys W, Enter, Esc |
| `Scroll.tsx` | The scroll: camera (drag, wheel, `+` `-`, arrows, `1`–`9`, `Home`, `G`), culling, plants as `<use>` symbols, HTML labels, hover tooltip, zoom control |
| `layout.ts` | Pure geometry and camera maths: `scrollLayout`, `scaleFor`, `stepZoom`, `clampCamera`, `centerOn`, `zoomAround`, `plantsInView` (binary search) |
| `listBoard.ts` | Pure List view columns and bed choices (`boardColumns`, `bedChoices`, `stepBed`, `plantsInBed`) |
| `plantText.ts` | `describePlant`, `tooltipParts` |
| `palette.ts` | The PC's palette as `--g-*` CSS variables (day colours only), `fill` / `ink` / `stroke` style helpers |
| `art/PlantDefs.tsx` | Plant stage symbols (`#p-seed … #p-flower-stem`, `#flower-<season>`, `#p-stake`, `#p-dry`, `#p-drop`) |
| `art/Scenery.tsx` | Backdrop, fence, grass, stepping stones, veranda (empty basket), plot, pond, hill, gate; `SceneDefs` (sky, wobble and soft filters, patterns) |
| `ZoneBar.tsx`, `garden.css`, `__tests__/` | Minimap with draggable frame; styles; 12 layout + 7 list-board tests |
| outside the folder | `sections.ts` (Garden, Alt+8; Data Alt+9, Settings Alt+0), `App.tsx`, `main.tsx` (CSS import), `shortcuts.ts` (Garden keys), `TodayView.tsx` (Tama title links to `#/garden`), `reader/scripts/e2e.mjs` (Garden checks) |

Verify with: `npm run reader:test`, `npm run reader:lint`, `npm run reader:typecheck` (one error in `entrypoints/background.ts`
about `/offscreen.html` was there before this work; ignore it), then in `reader/`: `npm run build` and `npm run e2e`
(screenshot `reader/.e2e/garden-scroll`).

**Choices made while building (not in sections 1–10)**
- Beds: two rows of plants per plot, kanji by id, the plot widens by columns (`layout.ts`); graduated kanji leave the beds for the
  tree. An empty garden shows one empty N5 plot with "Start a kanji to plant it".
- Per-PC localStorage (allowed by section 0): `onigi.garden.camera` (x, zoom) and `onigi.garden.mode` (scroll or list).
- Labels are HTML buttons over the SVG, shown from the zone zoom level in; zone signs ("N5 · 12", the tree's "林 · 37") are HTML too.
- The grain is a static CSS data-URI overlay (cheap while panning); the hand-drawn wobble filter is only on the veranda, pond,
  hill and gate groups, not on plots, fence or plants. Measure panning at step 9 before widening it.
- A thirsty mastered kanji stays in its bed, drawn as a flower (the bonsai is for the tree, step 6).
- Zone keys `1`–`9` index the zones left to right; with many beds only the first nine are reachable by key (the zone bar reaches all).

**Step 4, watering (done)**: `C` or the Can button takes the can up; a click (or Shift / Ctrl-click without the can) picks a plant, ringed
in indigo in the scroll and the List view; the header shows `Write N` (`Enter`), `Esc` puts the can back. The round is
`WritingStart { kind: 'chosen', literals, practice }` run by `WritingSession` inside `GardenView` (graded when every picked kanji is
thirsty, else a practice round); the side pane has "Write it now" / "Practise writing it". Not built: brushing over plants with the
button held, lasso, the right-click menu, and the rain / perk-up return animation (step 7). There is no mid-round exit, only the
summary's Done.

**Step 5, veranda and Tama (done, 1 November 2026)**
- `tamaLife.ts` (pure, 9 tests): `tamaSpot(cat, layout, date, slot)` says where Tama is. 20-minute slots; 22:00–06:00 always the
  basket; otherwise the slot's hash picks basket / sunny deck / a stepping stone / the pond's stone / beside the plant last watered
  (`lastWatered`). `ready` and `back`: in the road at the gate (`back` with the postcard, happy eyes); `away`: no Tama, a folded note
  in the basket. `useMover.ts` walks a figure between spots (CSS transition, speed per second, jump with Reduce Motion);
  `useTamaScene.tsx` joins it all: pet (click: purr text, a `tamaNote` bubble, Tama's card in the side pane), roll over (double
  click), Yuki (barks on click, trots after Tama 0.7 s later, lives on the hill while Tama is in the basket or away).
- Art: `art/Tama.tsx` (poses curled / sit / walk, ported from `tama.dc.html`; Yuki drawn new in the same style, no art existed),
  `art/Gifts.tsx` (`VerandaGifts`: lantern, chime, daruma, fan, shelf with marquetry box and cat, tea; `Noren`). **Only earned
  gifts are drawn**, so a new garden has no noren over the doorway (it was drawn always in step 3). The basket is now drawn by
  `Veranda` with Tama (`occupant`) between its back and front. Tama's card is `TamaPane` in `GardenView.tsx`.
- Gifts come from `giftsFor(legsWalked(studyDaysBefore))`. Gifts for other places are not drawn yet: toro, tanuki (yard, step 6),
  daruma on the Dashboard is the phone's.
- Today's Tama link goes to the gate when Tama is back (`NavTarget` `{ section: 'garden', place }`); the first visit of the day with
  Tama back starts the camera at the gate (`onigi.garden.visit`, per PC). The card's "To the gate" flies there. The e2e has
  `garden-veranda` and `garden-gate` screenshots; the test data has Tama packing, so only the gate shows a cat.
- Not built: the postcard (click Tama while back does not call `markPostcardSeen`, so Tama keeps waiting until step 8 shows the
  postcard), ears following the cursor, coming to sit by a still cursor, avoiding a hovered label, Tama walking *between*
  stones (one stone per slot), the lantern's night glow (step 7). The poses `walk` and Yuki's `walk` were not seen in a
  screenshot (only the settled poses were).

**Step 6, pond and hill (done, 1 November 2026)**
- `koi.ts` (pure): `koiCount(known)` = one per 100 known words, max 12 (`countKnownWords`, loaded with the garden), `startKoi`,
  `stepKoi` (wander, stay in the water), `drawKoi` (a click sends the nearest three). `art/Pond.tsx` moves them with one
  `requestAnimationFrame` loop writing `transform` attributes (no React renders per frame), only while the pond is on screen
  and not with Reduce Motion; click the water for ripples, hover a koi for "Your 400th known word ✓"; the 鹿威し pipe tips
  every 20 s (SMIL); spring petals, summer lotus, autumn leaves, winter ice. Koi positions restart when the pond leaves the view.
- `treeHit.ts` (pure): the tree's box set on the hill (`TREE_SCALE` 0.8, trunk foot at hill x 170), `placeLeaves`, `nearestLeaf`
  (8 px). `art/Tree.tsx`: the shared niwaki geometry (`utils/kanjiTree.ts`), cloud pads, one leaf per graduated kanji, winter
  caps. Pointer over a leaf: its kanji grows in a tooltip and the leaf is ringed; click opens the plant's side pane.
- The tree's sign (林 · 37) is a button: the grove pane (`GrovePane` in `GardenView.tsx`) lists the graduated kanji by JLPT; hovering
  a cell rings its leaf. `art/Scenery.tsx` `Hill`: moss mound, the season's yard scene (`YARD_SCENES`), the stone lantern
  (`toro`) and the tanuki when earned. Yuki sits on the hill while Tama is in the basket or away.
- Seen in screenshots only with forced data (the test garden has no graduated kanji and no known words, so no tree or koi).
  Not seen: the leaf tooltip, the lit leaf, ripples (they passed an e2e check with koi forced), the grove pane's grid.
- Not built: Tama watching the koi from the pond's stone is only a position (no head turn); koi do not avoid each other.

**Step 7, life (done, 1 November 2026)**
- `life.ts` (pure, 7 tests): `timeOfDay(hour, dark)` (morning 05–08, day 08–17, dusk 17–20, night; dark mode is always night),
  `VEILS` (wash colour and strength, lantern glow, lit windows, stars), `weatherFor(date)` (seeded by `dayIndex`: about 20 %
  rain, 10 % wind, no network), `swayFor`, and the growth diff `changesSince(snapshot, plants)` with `snapshotOf` /
  `parseSnapshot`. `GardenView.tsx` reads the clock each minute and the theme (`useTheme` / `isDark`) and passes `time`,
  `weather` and `changes` to `Scroll`; the header shows "夜 Night" and "雨 Rain" / "風 Windy".
- Drawing: a veil rect over the scene (`Scroll.tsx`), stars after the backdrop, the moon, fireflies (summer nights), puddles
  (rain) in `art/Life.tsx`; the lit shoji (the basket masked out so it stays a silhouette), the paper lantern's and the stone
  lantern's glow are drawn over the veil. `ParticleLayer.tsx`: one canvas of petals / maple leaves / snow and rain streaks,
  paused while the tab is hidden, absent with Reduce Motion. Wind: `--sway` on the scroll (5° instead of 2°). Rain: rings on the
  pond (`PondRain`) and Tama keeps to the deck under the eaves; at night (or dark mode) Tama sleeps in the basket.
- Growth since last visit: the snapshot `onigi.garden.snapshot` (per PC, `[box, thirsty]` by kanji) is compared when the plants load
  (also when a watering round returns) and then replaced; a new seed pops in, a grown plant unfurls (0.6 s), a watered one perks
  up, a newly graduated leaf floats up (`garden-pop`, `-unfurl`, `-perk`, `-leaf-new`); cleared after 3 s so a plant scrolled back
  into view does not play again; the first visit on a PC animates nothing. A demotion is just the smaller stage.
- Seen in a screenshot: night, lit windows, moon, autumn leaves. Not seen (no data or time for it): dusk and morning, rain and wind
  days, snow, spring petals, fireflies, and the growth animations. Mist bands from the art are not drawn.
- Not built: the dark-mode choice is read when the view mounts and on theme change only through the store (a system change while
  the page is open is not followed); the veil is one flat wash, not a gradient.

**Backdrop pass (1 November 2026, from the learner's screenshot: "lonely and empty", the house should take more space)**
- `art/Backdrop.tsx`: a long house along the whole back (big tiled roof with a ridge, wall of paper windows between wood posts,
  stone skirt, the veranda is its front corner), a storehouse (kura, namako wall) at its end, `houseEnd(width)`; `HouseLights` lights
  its windows over the night wash; maple / cherry (by season) trees, shrubs along the fence and bamboo clumps (`BackGreenery`); a
  higher mountain ridge, soft clouds and birds high in the sky (`FarScenery`); seasonal flowers on the ground (`GroundDetail`).
- The sky gradient now spans y -900 to 330 (it was 3,000 tall, so flat at overview on a tall window), and each time of day has its own
  sky colours (`VEILS[...].sky`); stars cover the whole tall sky and are drawn inside the backdrop, behind the house.
- Not seen by day (only the night screenshot): check the house's colours in daylight, and a big garden at overview.

**Step 8, the road, postcards, stamp book and gifts (done, 1 November 2026)**
- `roadLayout.ts` (pure, 6 tests): the Tōkaidō after the gate, a station every 270 units (`stationX`), `roadY` (the road wanders),
  `stationsInView`, `tamaRoadX` (away: Tama walks between stations through the day, 92 % of the way by midnight; otherwise at
  station `legs`), `reachedOn(studyDays, N)` (the Nth study day set Tama off for station N). `scrollLayout` now returns `width` (the
  garden, what the overview fits), `sceneWidth` (with the road) and `road`; the camera clamps to `sceneWidth`; the zone bar still shows
  the garden only (its frame is clamped).
- `art/Road.tsx`: the road band (inked up to where the journey stands, faint ahead), the sea beside stations 2–30, Fuji behind 10–20,
  an inn and a post per station with the Hiroshige print hung on it (empty frame until reached, thumbnail = the 800 px JPEG),
  the name, ✦ on a gift station once the gift is home, a pawprint at the current station, Tama walking when away. Hover a station:
  name, reading, print title, the day; click a reached one: its postcard. `R` flies to the current station; `G` then `→` also works.
- `prints.ts`: the prints and `sources.json` bundled by Vite from `assets/prints/tokaido/` (4 MB). `Panes.tsx`: `PostcardPane` (front
  the print, back "ただいま！" for today's, hanko, "Station N of 53", the trip's kanji with the plant's stage (click: that plant), the
  gift and its story, the credit; turns over; `F` full width), `StampBookPane` (`B`; page per station, "N / 55"), `GiftsPane` (`T`;
  each gift drawn from its own crop, unearned ones faint with "At 鳴海, in 17 legs"; click an earned one: the camera flies to its
  place). `Toro` and `Tanuki` were pulled out of `Hill` for it.
- Tama's "back" state ends when the newest postcard is opened: a click on Tama (or on its station) calls `markPostcardSeen(leg)` and
  reloads the garden, so Tama goes home. Opening an older postcard changes nothing.
- Seen in screenshots: the road with the first station's print, the gifts list, the stamp book, the postcard's back and full width.
  Not seen: a long journey (the test garden has 0 legs), the sea and Fuji up close, Tama walking on the road, the gift ✦, "ただいま！".
- Not built: the accordion unfolding of the stamp book (it is a list), a postcard of the day's trip with a leaf of the learner's kanji
  beyond the one in the station's name, the road behind being greyed for stations beyond the journey (they are faint, not hidden).

**Step 9, sound, Ctrl+K, checks (done, 1 November 2026): the build is complete**
- `sound.ts`: Web Audio, synthesized (no files), off until the learner turns it on (🔈 in the header, `M`; `onigi.garden.sound`, per PC).
  The fountain's clack as the pipe tips (the pond's timer, every 20 s, only while the pond is in view), a wind chime now and then on
  windy days or once the chime is home, rain on rainy days, crickets on summer and autumn nights, a purr when Tama is petted. A page
  that restores "on" starts the audio at its first click (browsers keep it suspended until then). Not heard by the author; levels
  are guesses (master 0.7, rain 0.05, crickets 0.007): tune by ear.
- Ctrl+K (`CommandPalette.tsx`, `GARDEN_ENTRIES`): "stamp", "postcard", "gift", "road", "gate", "tama", "pond", "koi", "tree",
  "veranda" … open the garden at that place or panel (`NavTarget` `{ section: 'garden', place?, panel? }`; two letters or more).
- Reduce Motion, audited: every CSS animation and transition in `garden.css` is in the reduced-motion block (the postcard stops flipping
  and the hanko stamps in without moving), and the JS ones check it: koi rest, the particle canvas is not mounted, Tama and Yuki
  jump instead of walking, the camera jumps, the fountain pipe stays still (its clack still sounds). Audio is not motion.
- Performance: the e2e counts frames for two seconds at overview and in a zone; the check wants 30 fps or more (the test garden
  has 2 plants, 144 fps on the author's display). Not measured: a full garden (hundreds of plants, 700 leaves, 12 koi) on the
  tablet; do that by hand and widen the wobble filter only if it holds.
- Left over from the whole build: see "Not built" in steps 5–8 above (cursor-following ears, a visible check of the walking poses,
  weather and season variants, a long journey), plus the small gaps below.

**Not built yet, in order** (model and effort from earlier sessions)
4. ~~Watering~~ (done, see above; the original brief: the watering can (pick up with click or `C`, a counter, `Enter` starts a writing round of exactly
   those kanji; non-thirsty ones are a practice round), multi-select (Shift/Ctrl-click, lasso), the right-click menu, "Write it
   now" in the side pane, the return animation. First find how Review starts a writing round of chosen kanji (the Tricky
   kanji round, key `T`, in `review/`) and reuse it; search before reading.
5. ~~Veranda and Tama~~ (done, see "Step 5" above the list).
6. ~~Pond and hill~~ (done, see "Step 6" above the list).
7. ~~Life~~ (done, see "Step 7" above the list).
8. ~~The road, postcard, stamp book, gifts list~~ (done, see "Step 8" above the list).
9. ~~Sound, Reduce Motion pass, Ctrl+K entries, e2e, performance check, pc-reader lines~~ (done, see "Step 9" above the list).

**Small gaps to close along the way**
- The hover tooltip has no due date: `Plant` (`utils/garden.ts`) has none. Adding one means changing `getGarden` on `main` and
  merging into `reader`.
- Arrow-key movement between plants (only Tab works), the plant leaning toward the cursor, and the time of day in the header.

**Working rules for the next session** (the learner's token rules): search before reading, at most 200 lines per read, short replies,
say when the context reaches 500k, and name the recommended model and effort when planning.
