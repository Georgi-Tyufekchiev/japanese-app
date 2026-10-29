# The garden on the PC: UI/UX design

Status: designed 29 October 2026, not built. **The PC garden is its own thing**: on the phone it is a shelf of pots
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

### 4.2 The road (beyond the gate)

- Pan past the gate (or `G` then `→`) and the scroll becomes **the Tōkaidō**: one continuous painted road from
  日本橋 to 京都 with Fuji behind stations 10–20 and the sea along the coast, stations as inns / posts placed evenly
  along it (data: `TOKAIDO`, `placesReached`, `legsWalked`). The road behind is inked, ahead faint.
- **Each reached station** shows a small hanging print panel (the real Hiroshige print, thumbnail) above its post;
  zoom in and it grows to read. Unreached stations: an empty frame and the name.
- **Tama on the road**: when away, Tama walks between the last and next station (`ε=ε=┌(=^･ω･^)┘`, a walking cycle);
  otherwise a pawprint marks where the journey stands. Gift stations show their gift on the post (drawn if earned).
- Hover a station: name, reading, print title, the day it was reached. Click: its postcard in the side pane.

### 4.3 Postcard, stamp book, gifts

- **Postcard** (side pane, or full width with `F`): the print as large as fits (800 px JPEG, never upscaled), on a
  paper card that turns over like a real postcard (front the print, back the message): "ただいま！" (today's only),
  the `Hanko` with the station name stamping in, "Station N of 53", a kanji from the trip with the learner's stage
  ("In your garden: 蕾", click → the plant in the garden), the gift and its story, the print's credit.
- **Stamp book** (御朱印帳, `B`): an accordion book that unfolds, one page per station, the hanko and the print
  thumbnail on reached pages, blank paper with the name on the rest; "23 / 55".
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
4. Watering: Water button, the watering can, the return animation.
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
