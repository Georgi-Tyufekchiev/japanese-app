# The shop on the PC: 土産屋 by the garden gate

Status: designed 1 November 2026 (track H, step H1, `docs/work-plan.md`); H2 (build) nearly done: everything except the print editions and the sound packs (the Extras tab) is built, see section 11. PC only
(Onigi Reader's Study). Rules that win over this file: pc-reader 4.11 (the journey is the same on both apps),
`docs/pc-garden.md` (the garden it sits in), `docs/garden.md` 2 (kind, nothing lost). garden.md's "no coins, shop
or grinding" stays true **on the phone**; the PC's shop is the learner's choice (work plan, track H), built so it
can't become grinding (the daily cap, 2.3) and never touches the journey.

## 0. For the implementer (read first)

- **Coins are derived, never stored**: `coins.ts` is a pure function of synced history (2). The same history in the
  same time zone gives the same coins.
- **Purchases stay on this PC**: `chrome.storage.local`, key `shop` (5). Never user.db: backups, merge, sync and the
  phone are untouched by anything the shop does (a check before every merge, work plan 5).
- **Nothing bought changes the journey**: roads, legs, stations, postcards earned, gifts and treats stay what
  `utils/journey.ts` / `utils/garden.ts` say. Bought things change only how the PC draws them (a hat on Tama, a
  different print edition on a postcard Tama already brought).
- **Gifts are never sold**: the 11 journey gifts (`GIFTS`: だるま, ユキ, 風鈴, 提灯, 寄木細工, 灯籠, 湯呑, 招き猫, 有松絞り,
  信楽焼の狸, 扇子) and the teahouse treats stay earned only. The catalogue (4) avoids them on purpose.
- **No real money, ever.** No timers, no limited stock, no "sale ends", no streak bonuses. Nothing ever leaves the
  stall, nothing bought is ever taken back.
- **Art**: the garden's ink-wash style and palette (pc-garden 10): ink `#2A2622`, the one red `#C2493F`, the one
  gold `#D9A441`, muted fills, 1.2 / 0.8 outlines, the wobble filter, under the time-of-day veil. Every new piece
  is previewed in all four seasons and at day and night before it is wired.
- **Words**: coins are **文 (mon)**, Edo copper coins with a square hole; "the shop" or 土産屋 in the UI; Tama has no
  pronoun; no "buy now!" copy, no exclamation marks on prices.

## 1. The stall (土産屋)

- **Where**: in the garden scroll, on the hill side of the gate (the 門 zone), facing the road: a small open stall
  with a short indigo noren reading 土産, a sloped board shelf with the stock laid out, a bamboo honesty box
  (無人販売所 style: nobody minds the stall, you drop your 文 in the box), a hanging sign that turns 開 / 準備中
  (only cosmetic: 準備中 at night, still open). Hover: "土産屋 · the shop · 1,240 文". Its own zone in the zone bar
  and the `1`–`9` order, and Ctrl+K "Shop".
- **New stock**: when Tama has brought new stock home (4.1), a small paper tag hangs from the noren (新入荷) until
  the shop is opened once. Nothing else calls for attention.
- **Opening**: click the stall (or its key, picked in H2 from what is free in `reader/src/ui/shortcuts.ts`; `S` if
  free). The **side pane** becomes the shop (pc-garden 2: the scroll narrows, never covered), so a garden item can
  be previewed in the scroll beside it.
- **Coin badge** in Study's header, right side, always visible: a drawn 文 coin and the balance, `◎ 1,240`. Click:
  opens the garden at the stall. Hover: today's earnings and the cap ("Today 64 / 100 文 · reviews 52, saved lines
  6, known words 6"). The badge never animates during a review; after a session it ticks up once (reduced motion:
  it just changes).

### 1.1 The shop pane

```
 土産屋                                         ◎ 1,240 文
 [ 庭 Garden ] [ 猫 Tama & Yuki ] [ 書斎 Study ] [ 絵 & 音 Extras ] [ 蔵 Yours ]
 ┌──────┐ 雪見灯籠  snow-viewing lantern          900 文
 │ draw │ Three legs by the pond; glows at dusk,   [ Preview ] [ Buy ]
 └──────┘ wears a snow cap in winter.
 ┌──────┐ 杜若  irises                              200 文   ✿ shows in spring and summer
 │ draw │ …                                       [ Preview ] [ Buy ]
 ┌──────┐ 太鼓橋  arched bridge                    5,000 文   3,760 to go
 └──────┘
 ─ arriving with the journey ─
 ┌──────┐ 八つ橋  plank bridge     (faint outline) "comes with Tama from 知立 (39), in 14 legs"
```

- Each row: the item drawn small in the garden style, its name in Japanese and English, one line of story (why it
  belongs to the road), the price, Preview, Buy. Owned items show "Yours" and **Place / Wear / Use** instead.
- Too dear: Buy is disabled, the row says "N to go"; Preview still works. Nothing nags.
- Seasonal items carry a small season mark and "shows in summer" (4.2).
- **Arriving with the journey**: stock not yet in the stall is listed below, faint, with the station it comes from
  and how many legs away, like unearned gifts (pc-garden 4.3). Never priced or buyable early.
- **蔵 Yours**: everything owned, by kind, with where it is (placed in the pond, worn by Tama, in the storehouse),
  plus the current choices for theme, cursor, paper, postcards and sound.
- Keyboard: `←` / `→` tabs, `↑` / `↓` rows, `P` preview, `Enter` buy (then confirm), `Esc` closes the preview, then
  the pane. Every row is a focusable element named by its item.

## 2. Coins (文)

### 2.1 What earns them (rates, decided 1 November 2026)

Counted per local day (`localDateString`, `services/srs/dates.ts`). A normal day with the reviews done earns about
**60 文**; the **daily cap is 100**.

| Source (synced data) | Rate | Own cap per day |
|---|---|---|
| A review: a `review_log` row with `practice = 0`, writing or flashcard, any grade (a miss is still work) | 1 文 | none (only the day's 100) |
| Practice: `review_log.practice = 1` (Practice more, practice rounds) | 1 文 per 3 (the day's count ÷ 3, rounded down) | 15 |
| A daily puzzle solved: a `daily_results` row with `solved = 1`, counted on its `day` | 10 文 | 30 |
| A saved line: a `mined_sentences` row, counted on its `created_at` day | 2 文 | 10 |
| A word newly known (2.2) | 2 文 | 20 (of which marks at most 10) |

- Day total = min(100, sum of each source after its own cap). Lifetime **earned** = sum of the day totals.
- No bonuses for streaks, full days or speed (garden.md 2: no streak pressure). A missed day earns 0 and costs 0.
- `daily_results` doesn't exist until track D: if the table is missing, that source is 0. The function takes plain
  arrays, so the table's absence is the query's concern.
- Intro steps aren't graded and not logged, so they don't earn (`withIntroductions`); the drills are practice and not
  logged in `review_log`, so they don't earn either. If the learner wants drills to earn, that is a later decision
  that needs a synced log of drills first (4.11's "rewards only from synced data").

### 2.2 "Newly known", without anything stored

A word is credited **once ever**, on the earliest of:

1. **By review**: the first flashcard review of the word with `practice = 0`, grade ≥ 3 (Hard or better), at least
   `KNOWN_STABILITY` days (21, `services/db/wordStates.ts`) after the word's previous review. "Remembered after three
   weeks" is the log's stand-in for "stability ≥ 21": it reads only append-only rows, so it never un-happens.
2. **By mark**: a `word_states` row with `state = 'known'`, on its `updated_at` day.

Marks are the one non-append-only input: unmarking a word removes its mark credit (a by-review credit stays).
That is why marks have their own small cap, and why balance is shown floored at 0 (2.4).

### 2.3 Why it can't be ground

- Reviews only come when due. Learn more new and Practice more are real work and still meet the day's cap; practice
  is a third of the rate and capped at 15.
- Marking words known is capped at 10 文 a day; saving lines at 10.
- The cap is per day, so a long weekend session can't buy the bridge in one go.

### 2.4 Balance

- **Balance = earned − spent**, spent = the sum of `price` over the purchases kept in `shop` (5), each with the price
  paid then, so a later price change in the catalogue never changes a balance.
- If unmarked words ever push it below 0, the badge shows `◎ 0` and the deficit is earned back first; nothing owned
  is taken away.
- A new PC with synced data earns the same coins at once; its purchases come back only from the PC file (5.2).

### 2.5 The pure function

`reader/src/shop/coins.ts`:

```ts
interface CoinFacts {
  reviews: { at: string; practice: boolean; mode: 'writing' | 'flashcard'; wordId: number | null; grade: number }[];
  wordMarks: { wordId: number; at: string }[];          // word_states, state = 'known'
  savedLines: { at: string }[];                        // mined_sentences.created_at
  dailies: { day: string; solved: boolean }[];         // daily_results
}
earnedByDay(facts: CoinFacts, localDay: (iso: string) => string): Map<string, DayCoins>  // DayCoins: per source + total
earned(facts, localDay): number
balance(earned: number, purchases: Purchase[]): number                                    // floored at 0 for display
```

- `localDay` is passed in (tests use a fixed zone). Rates and caps are exported constants (`COIN_RATES`,
  `DAILY_CAP`), the single place to tune them.
- The facts query (`reader/src/shop/coinFacts.ts`, over the `Database` proxy): select the columns, bucket the days
  in JS with `localDateString`, not SQLite's `'localtime'` (WebAssembly SQLite has no reliable time zone). The
  known-word rule uses `LAG(reviewed_at) OVER (PARTITION BY word_id ORDER BY reviewed_at)`. Recompute on Study load
  and after each session or merge; 100k log rows is a few milliseconds of JS.
- Tests (Vitest): each rate and cap; the day cap; practice rounding; the known-word rule (19 vs 21 days, practice
  rows ignored, credited once, mark vs review earliest wins, unmark removes only the mark credit); a missing
  `daily_results`; **the same facts in any order give the same coins**; a day boundary at local midnight.

## 3. Buying, undo, preview

- **Buy**: a small confirm in the row ("Buy 雪見灯籠 for 900 文?  [ Buy ]  [ Not now ]"), then the coins drop into
  the honesty box (a clink if sound is on, a tiny coin arc; reduced motion: none), the item moves to Yours, and a
  toast at the bottom: "雪見灯籠 is yours · [ Undo ]". A garden item then offers **Place it** (3.2).
- **Undo**: the toast stays 10 s; Undo removes the purchase as if it never happened (coins back, any placement or
  choice it made reverted). After that it's kept; there is no selling back. The purchase list is the only record.
- **Preview** never spends anything and needs no coins:
  - Garden item: the camera flies to its slot (reduced motion: jumps) and the item stands there half-transparent
    with a dashed ink outline, a small "試し · trying" label, in the current season and time. The pane shows a
    season strip (春 夏 秋 冬) and day / night to see it in each (seasonal items open in their season). If the slot
    holds something already, the preview shows the swap.
  - Tama or Yuki item: the camera finds Tama (or Yuki); the item is worn for the preview; a pose strip cycles the
    five poses (and the road, for the hat).
  - Study theme / cursor / paper: applied to all of Study for as long as the preview is open, with a bar at the top
    "Trying 藍 · [ Keep trying ] [ Back to mine ] · Esc". Paper is shown on a sample pen canvas in the pane with a
    kanji's strokes playing on it.
  - Postcard style: the latest postcard Tama brought, turned over to the front, in that edition; ← → through the
    reached stations.
  - Sound pack: a 6 s sample, played even if sound is off (only on this click), at the garden's volume.
- **Esc** always ends a preview first. Opening a review ends it.

### 3.1 Wearing and choosing

- Tama has two wear slots, **neck** and **head**; Yuki one, **neck**. One item per slot; "Take off" leaves it in
  Yours.
- One choice each for **theme**, **cursor**, **pen paper**, **postcard edition**, **sound pack** (or the default).
  The defaults are always free and always there.

### 3.2 Placing (the garden's slots)

- Garden items go on **fixed slots** in the scroll, never free-dragged, so the composition rules of pc-garden 10
  hold (nothing over a path, nothing cut by a zone, everything touching the ground).
- **Place it** (from the toast or Yours): the scroll enters **arranging**: slots that fit the item glow as soft
  dashed ink circles; click one to put it there (a taken slot swaps, the old item goes to the 蔵). Drag a placed
  item to another fitting slot. Right-click a placed item: Move · Put away. `Esc` leaves arranging.
- Slot kinds and where they are (positions computed in `layout.ts` from the zone offsets, so they move with the
  scroll as beds grow):

| Slot | Kind | Count |
|---|---|---|
| `veranda.step` | stone by the veranda step (沓脱石) | 1 |
| `veranda.floor-1/2` | toys on the boards | 2 |
| `veranda.eave` | something hanging from the eaves (besides the wind chime gift) | 1 |
| `veranda.basket` | the basket's replacement | 1 |
| `bed.<level>.corner` | small, at the far corner of each plot (moves as the plot widens) | one per bed |
| `path.side-1…3` | small, beside the stepping-stone path between beds and pond | 3 |
| `pond.shore` | lantern-sized, on the near shore | 1 |
| `pond.edge` | plants in the shallows | 1 |
| `pond.bridge` | across the pond's narrow neck | 1 |
| `pond.koi-1…3` | bought koi | 3 |
| `hill.foot` | large, at the foot of the hill | 1 |
| `hill.bench` | the flat by the tree | 1 |
| `gate.side` | beside the gate (seasonal gate decorations) | 1 |

- Each item lists the kinds it fits. Placed items are part of the garden from then on: lit by the veil, swaying in
  the wind, snowed on, culled with their zone, never pointed at by the zone bar's thirsty dots.

## 4. The catalogue

Prices for the pace chosen 1 November 2026: the dearest item takes **about three months** at 60 文 a day; small
things a day or two, mid things one to two weeks. **Stock follows the journey**: an item arrives in the stall the
day Tama reaches its station (the same `placesReached` / station numbers as `GIFTS`), and never leaves. Station 0
= in the stall from the start.

### 4.1 Garden (庭)

| id | Item | Fits | Price | Arrives |
|---|---|---|---|---|
| `moss-stone` | 苔石 a mossy stone | path, bed corner, veranda step | 80 | 0 |
| `bamboo-spout` | 筧 a bamboo pipe dripping into a stone basin | hill foot | 600 | 6 |
| `scarecrow` | 案山子 a scarecrow in a straw hat (autumn) | bed corner | 150 | 4 |
| `stone-trio` | 三尊石 a group of three standing stones | hill foot | 300 | 0 |
| `oki-doro` | 置き灯籠 a small stone lantern, lit at dusk | path, bed corner | 250 | 8 |
| `yukimi-doro` | 雪見灯籠 snow-viewing lantern, three legs, a snow cap in winter | pond shore | 900 | 12 |
| `irises` | 杜若 irises in the shallows (spring, summer) | pond edge | 200 | 39 知立 |
| `yatsuhashi` | 八つ橋 zigzag plank bridge (知立's irises and planks, the *Ise* tale) | pond bridge | 1,800 | 39 知立 |
| `taikobashi` | 太鼓橋 a red arched bridge, the dearest piece | pond bridge | 5,000 | 25 |
| `koi-ogon` | 黄金 a golden koi | koi | 400 | 2 |
| `koi-tancho` | 丹頂 white with one red crown | koi | 700 | 18 |
| `koi-asagi` | 浅黄 blue-grey and orange | koi | 1,200 | 33 |
| `susuki` | 薄と月見団子 pampas grass and moon-viewing dumplings (autumn) | hill bench | 350 | 12 |
| `nodate` | 野点傘と縁台 red parasol over a bench (a tea in the open) | hill bench | 1,200 | 22 |
| `kadomatsu` | 門松 New Year pine and bamboo (winter) | gate side | 300 | 1 |
| `koinobori` | 鯉のぼり carp streamers (spring) | gate side | 400 | 16 |
| `sudare` | 簾 a rolled bamboo blind (summer) | veranda eave | 250 | 5 |

- Bought koi swim with the earned ones but are told apart: hover says "黄金 · from the shop", never "your 400th
  known word"; they don't count toward the 12 earned koi (pc-garden 3.4).
- The bridge spans the pond; Tama sometimes crosses it in the behaviour loop.

### 4.2 Seasonal items

Always for sale; they **show only in their season** (`seasonFor(date)`) and wait in their slot unseen the rest of
the year (the slot looks empty and can't take another item; the 蔵 says "placed by the gate · shows in winter").
Preview opens in their season. The scarecrow, irises, pampas, gate decorations and the blind are seasonal;
`kotatsu` and `yuki-haramaki` (4.3) are winter wear and fall back to the normal look otherwise.

### 4.3 Tama & Yuki (猫と犬)

| id | Item | Slot | Price | Arrives |
|---|---|---|---|---|
| `tama-tenugui` | 手ぬぐい a 麻の葉-pattern scarf, indigo | Tama neck | 150 | 0 |
| `tama-bell` | 鈴 a red collar with a bell (a soft jingle when petted, sound on) | Tama neck | 250 | 0 |
| `tama-kasa` | 三度笠 a traveller's straw hat: worn on the road and when ready at the gate | Tama head | 800 | 10 箱根 |
| `basket-bamboo` | 竹籠 a woven bamboo basket | veranda basket | 400 | 7 |
| `basket-zabuton` | 座布団 a thick indigo cushion | veranda basket | 600 | 14 |
| `kotatsu` | こたつ in winter Tama sleeps under a kotatsu instead (seasonal; the basket otherwise) | veranda basket | 1,500 | 30 |
| `toy-yarn` | 毛糸玉 a ball of yarn | veranda floor | 60 | 0 |
| `toy-jarashi` | 猫じゃらし a foxtail teaser | veranda floor | 80 | 0 |
| `toy-temari` | 手毬 a silk-thread ball | veranda floor | 300 | 7 |
| `yuki-collar` | 首輪 a wide indigo collar with a brass tag (Yuki's drawing already has a red cord, so a red collar would change nothing) | Yuki neck | 150 | 3 (with Yuki) |
| `yuki-haramaki` | 腹巻 a striped belly warmer (winter) | Yuki neck | 200 | 20 |

- Art: each wearable needs an anchor and a drawing for each of Tama's five poses and the walk cycle
  (`tama.dc.html`); a pose where it would be hidden (curled asleep) may hide it. Toys appear in Tama's behaviour
  loop now and then (bats the yarn, naps by the temari), chosen by the date and time like the rest of the loop.
- Tama wearing a hat on the road changes nothing about where Tama is.

### 4.4 Study (書斎)

**Themes** are token sets for Study only (not the YouTube overlay): they set the surface tokens `--background`,
`--surface`, `--text`, `--text-secondary`, `--border`, `--grid-line` for both light and dark, never the meaning
colours (vermilion, indigo, sage, amber and their soft tints, `--word-*`), which stay KanjiApp's. Each set passes
WCAG AA for text and keeps the meaning colours distinguishable on its surfaces (a contrast test per theme).

| id | Item | Price | Arrives |
|---|---|---|---|
| (default) | 和紙 washi, today's colours | free | |
| `theme-sumi` | 墨 ink greys, charcoal in dark | 600 | 0 |
| `theme-sakura` | 桜紙 a faint blush paper; dark: plum-brown night | 800 | 5 |
| `theme-ai` | 藍 indigo-dyed cloth; dark: deep navy | 800 | 9 |
| `theme-koke` | 苔 moss and stone | 800 | 14 |
| `theme-hinoki` | 檜 pale cypress wood | 1,000 | 24 |
| `cursor-fude` | 筆 a brush cursor in Study (not over text fields, nor over the pen canvas, where the pen draws) | 400 | 0 |
| `cursor-paw` | 肉球 Tama's paw | 200 | 0 |
| `paper-hanshi` | 半紙 calligraphy practice paper for the pen canvas | 300 | 0 |
| `paper-mino` | 美濃和紙 paper with visible fibres | 600 | 17 |
| `paper-kinpaku` | 金箔 paper with gold flecks | 1,500 | 35 |

Papers are a texture under the strokes only: the dashed quadrant lines, the stroke colours and the palm guard stay
exactly as they are; the texture is faint enough that a stroke never hides in it (checked in light and dark).

### 4.5 Extras (絵と音)

| id | Item | Price | Arrives |
|---|---|---|---|
| `prints-reisho` | 隷書東海道 Hiroshige's *Reisho Tōkaidō* (1848–49) as the postcard edition | 2,500 | 27 |
| `prints-gyosho` | 行書東海道 Hiroshige's *Gyōsho Tōkaidō* (c. 1841–44) | 3,500 | 45 |
| `sound-mushi` | 虫の声 autumn insects at dusk | 300 | 0 |
| `sound-kawa` | 小川 a stream beyond the fence | 300 | 8 |
| `sound-kane` | 入相の鐘 a temple bell at dusk | 400 | 20 |
| `sound-taiko` | 祭太鼓 distant festival drums on summer evenings | 600 | 33 |

- **Print editions** change only the picture: the same station, hanko, message, gift and "Station N of 53"; the
  postcards Tama brought stay the same postcards. The edition shows wherever a print shows on the PC (postcard,
  stamp book, road panels), with a switch in Postcards to go back to 保永堂 (the default). A station the edition
  doesn't have (or a missing scan) falls back to the 保永堂 print. The scans come through `npm run prints:fetch`
  with a source per file, public domain like the rest (pc-reader 4.11 Assets), bundled lazily on the PC only.
- **Sound packs** are synthesised with Web Audio like the garden's sounds (pc-garden 5): no files, off unless sound
  is on, quiet, never during a review, paused when hidden. A pack adds its layer to the garden's own sounds.

## 5. Where purchases live

### 5.1 `chrome.storage.local`, key `shop`

```ts
interface ShopState {
  version: 1;
  purchases: { item: string; price: number; at: string }[];   // one per item id, ever
  placements: Record<string, string>;                         // slot id -> item id
  worn: { tamaNeck?: string; tamaHead?: string; yukiNeck?: string };
  choices: { theme?: string; cursor?: string; paper?: string; prints?: string; sound?: string };
  seenStockStation: number;                                   // for the 新入荷 tag
  updatedAt: string;
  downloadedAt?: string;                                      // last PC file download
}
```

- One store (`reader/src/shop/store.ts`, zustand over `chrome.storage.local`, `onChanged` so every Study tab
  agrees). Unknown item ids are kept but not shown (a newer catalogue's file loaded into an older build).
- **First paint**: storage is async, so the chosen theme and cursor are mirrored in `localStorage`
  (`onigi-reader:shop-theme`, as `theme.ts` does for light / dark) and applied before the first render; the
  mirror is only a cache, `shop` is the truth.
- Not read anywhere near game logic: `utils/journey.ts`, `utils/garden.ts` and coins never see it.

### 5.2 The shop file (Data), now part of the PC file

- The shop travels in the **PC file** (pc-reader.md 6.2; Data → PC file → "Download the PC file" / "Load a PC file…"),
  which also carries Stats history, the watch log and the rest of what this PC keeps. A file from the earlier shop
  download (`{ "format": "onigi-shop", "version": 1, …ShopState }`) still loads, as a file holding only the shop.
  The daily copy to the backup folder carries it too.
- **Loading merges** (`mergeShops`): purchases are the union by item id (the earlier one kept, with its price);
  placements, worn and choices come from whichever side has the newer `updatedAt`, then any placement of an item not
  owned is dropped. Loading the same file twice changes nothing. A file that isn't an Onigi Reader file is refused
  with a plain message; nothing is written.
- A quiet line under the PC file row when purchases are newer than `downloadedAt`: "Bought since the last PC file:
  3 items". No pop-ups.
- Pure parts in `reader/src/shop/shopFile.ts` (parse, validate, merge, and `serializeShopFile`, kept to write old
  files in tests) and `reader/src/data/pcFile.ts`, tested: round trip identical; merge commutative on purchases and
  idempotent; unknown ids kept; a broken file refused.

## 6. Stock (`reader/src/shop/stock.ts`, pure)

`inStall(catalogue, stationReached)`: items whose `station` ≤ the furthest station reached (from the journey
facts: `getJourneyFacts`, `placesReached`). `arriving(…)`: the rest, each with its station and legs away. `newStock
(seenStockStation, stationReached)` for the tag. Tests: station 0, a gift station, every road walked.

## 7. Catalogue data (`reader/src/shop/catalogue.ts`, pure)

```ts
interface ShopItem {
  id: string; kind: 'garden' | 'wear' | 'theme' | 'cursor' | 'paper' | 'prints' | 'sound';
  name: string; english: string; story: string;
  price: number; station: number;
  fits?: SlotKind[]; wear?: 'tamaNeck' | 'tamaHead' | 'yukiNeck';
  seasons?: Season[];          // irises show in two seasons, so a list; winter wear also sets offSeasonNormal
  offSeasonNormal?: true;      // out of season it is drawn the normal way instead of hidden (kotatsu, yuki-haramaki)
  needs?: 'yuki';
}
```

Ids are stable forever (they are in people's PC files); an item is never removed, only hidden from the stall if
it ever must be. A test checks: unique ids, prices > 0, every station within the road, no item named like a
`GIFTS` entry, the dearest item ≈ 3 months at 60 文 (between 4,000 and 6,000).

## 8. States to design and test

| State | What shows |
|---|---|
| 0 文, first day | Stall with the station-0 stock, every Buy disabled with "N to go", previews work |
| A new item arrived | 新入荷 tag on the noren until the shop is opened |
| Previewing a garden item | Ghost in its slot, the season strip, Esc ends it |
| Previewing a theme | All of Study in it, the top bar, Esc ends it |
| Bought, within 10 s | Toast with Undo; Undo restores coins and any placement |
| Seasonal item out of season | Slot looks empty; 蔵 says when it shows |
| Every road walked | Everything in the stall; "arriving" list gone |
| Balance would be < 0 | Badge `◎ 0`, nothing taken away |
| Fresh PC, synced data, no PC file | Coins as on the old PC, nothing owned; Data suggests loading the PC file |
| Dark mode / night | Items under the night veil, lanterns lit; themes' dark sets |
| Reduced motion | No coin arc, no camera flight (jump), the badge just changes |

## 9. Code layout (suggested)

- `reader/src/shop/`: `coins.ts`, `coinFacts.ts`, `catalogue.ts`, `stock.ts`, `store.ts`, `shopFile.ts`,
  `themes.ts` (the token sets), `__tests__/`.
- `reader/src/study/shop/`: `ShopPane.tsx` (tabs, rows, buy, undo toast), `CoinBadge.tsx` (Study header),
  `Preview.ts` (preview state: what is being tried, how to end it), `ShopRow.tsx`.
- In the garden (`reader/src/study/garden/`): `layout.ts` gains the slots (`slotPositions(layout)`, tested: every
  slot inside its zone, none over a path, bed-corner slots follow their plot); `art/Stall.tsx`, `art/ShopItems.tsx`
  (each item's symbol, seasonal variants); arranging mode in `Scroll.tsx`; wearables in `Tama.tsx` once step 5 of
  pc-garden exists (until then the Tama & Yuki tab can be built with previews off, or wait for it).
- Data view: the Shop row. Settings: nothing (choices live in the shop's 蔵).

## 10. e2e (`reader/scripts/e2e.mjs`)

Seed a profile with enough history for ~1,000 文. Open Garden, click the stall: the pane lists station-0 stock;
preview the mossy stone (ghost in the scroll, screenshot), Esc; buy it, Undo (balance back), buy again, place it on
`path.side-1` (screenshot); preview `theme-ai` (screenshot), Back to mine; buy `toy-yarn`; download the PC file,
clear `shop`, load the file (owned again); export a user.db backup before and after the shop actions: the
`exportBackup` JSON is byte-identical. No console errors.

## 11. Progress and how to pick it up

- **H1 done** (1 November 2026): this file. Decisions from the learner: prices for a ~3-month dearest item, stock
  follows the journey, seasonal items always for sale and shown in season.
- **H2 next** (Sonnet 5.5, high), in this order: (1) `catalogue.ts`, `coins.ts` + `coinFacts.ts`, `stock.ts`,
  `shopFile.ts`, `store.ts` with tests; (2) the coin badge; (3) the shop pane with buy / undo and the Study tabs
  (themes, cursor, paper: they need no garden art), Data's Shop row; (4) the stall in the scroll, slots in
  `layout.ts`, arranging, garden items' art and previews; (5) wearables and toys (after pc-garden step 5, Tama);
  (6) print editions (`prints:fetch` sources first) and sound packs (after pc-garden step 9, sound); (7) e2e.
- **At merge into `reader`** (shared docs have one owner, work plan 4): add one line to pc-reader 4.11 ("The shop,
  PC only: coins derived from synced history with a daily cap, purchases in `chrome.storage.local`, nothing bought
  changes the journey; `docs/pc-shop.md`") and a pc-reader 16 entry when H2 lands.
- **Gotchas**: SQLite WebAssembly's `'localtime'` isn't to be trusted, bucket days in JS; storage is async, mirror
  the theme for first paint; never let a shop item share a name or look with a journey gift; seasonal items still
  occupy their slot out of season.

### H2 progress (1 November 2026, Sonnet 5.5)

**Built: H2 steps (1)–(3), end to end for Study's themes, cursors and papers.** Garden step 6 (pond, hill, yard) is not built, so steps (4)–(7) wait; the work plan says H2 needs it for the slots.

- `reader/src/shop/` (pure, 100+ Vitest tests in `__tests__/`): `catalogue.ts` (every item of section 4, `STATIC_SLOTS`, `slotKindOf`, `fitsSlot`, `inSeason`), `coins.ts` (`COIN_RATES`, `SOURCE_CAPS`, `DAILY_CAP`, `earnedByDay`, `earned`, `balance`), `coinFacts.ts` (the SQL over the `Database` proxy, days bucketed in JS; `coinStatus`), `stock.ts`, `shopFile.ts`, `store.ts` (pure transitions `withPurchase` / `withoutPurchase` / `withPlacement` / `withWorn` / `withChoice`, plus the zustand store over `browser.storage.local`, key `shop`, with `onChanged`), `themes.ts` (five token sets, `themeCss`, cursors, paper textures; `themes.test.ts` checks AA text and the meaning colours on every set, light and dark), `look.ts` (applies a theme / cursor / paper; the `onigi-reader:shop-theme` localStorage mirror for first paint).
- UI in `reader/src/study/shop/`: `ShopProvider` (loads coin facts and the journey leg, applies the look, Esc ends a preview), `TopBar` (coin badge, preview bar), `ShopPane`, `ShopArt`, `ShopToast`, `ShopFileSection` (Data's Shop row), `shopUi.ts` (pane, preview, session and toast stores). The pane lives in the garden's side pane (`S`, the badge, Ctrl+K "Shop"); GardenView only chooses it over the plant and Tama panes.
- e2e (`reader/scripts/e2e.mjs`, "Shop" section after Data): merges 20 days of 70 reviews, then preview / Esc, buy, Undo, use theme, cursor and paper, the old shop file loading over a cleared `shop` (the PC file itself is checked by `ONLY=data`), the refused non-Onigi file, a backup before and after identical (the export's own time and `ui` settings left out), Ctrl+K. Screenshots `shop-preview-theme-ai.png`, `shop-theme-sumi.png`, `shop-pane-study.png`, `shop-pane-yours.png`.

**Choices made while building (not in sections 1–10)**
- **Only what Study can show is sold**: `BUILT_KINDS` in `shopUi.ts` is theme, cursor and paper. Garden items, Tama's wear and the extras stay out of the pane (and out of "Arriving") until their render hooks exist, so nobody spends coins on a lantern with nowhere to stand. Coins accrue either way. Add a kind there when its step lands, and add its tab to `ShopPane`.
- **Stock uses `legsWalked(studyDaysBefore)` from `getJourneyFacts`**, the same number the gifts use; one road, so leg = station. 知立 is `池鯉鮒 (Chiryū)` in the road data; the shop's own copy says 知立.
- **No header exists in Study**, so the badge and the preview bar are a `TopBar` strip at the top of the main pane. "Keep trying" closes the pane and keeps the preview; "Back to mine" and Esc end it; a review session ends it (`useInSession`).
- **The badge holds still during a review** (`useInSession` in the writing, flashcard and compound sessions; the facts reload when the last one closes, so it ticks up once).
- **Known words**: practice reviews can't earn the credit but do count as the word's previous review (a practice review 2 days ago means the gap is 2). Conservative; `coins.test.ts` pins it.
- A PC file loads unknown item ids and drops unknown fields; worn items and choices of items not owned are dropped on merge, like placements.
- Pane keys: opening it or changing tab focuses the first row, and Buy / Use hand the focus back to the row.

**Next (H2 steps 4–7)**, after garden step 6: the stall in the scroll and `slotPositions(layout)` in `layout.ts` (tested), arranging mode, garden items' art and previews, then wearables and toys, print editions and sound packs, then add the garden e2e path (preview the mossy stone, place it on `path.side-1`). Then:
- **At merge into `reader`**: the two doc lines of the list above are still due (pc-reader 4.11 and a pc-reader 16 entry).
- `daily_results` (track D): `coinFacts.ts` already reads `day` and `solved` once the table exists; if track D names the columns differently, change `loadDailies` only.

**H2 step 5, wearables (done, same day)**: Tama's neck (手ぬぐい, 鈴) and head (三度笠), Yuki's neck (首輪, 腹巻).
- Pure: `reader/src/shop/wearing.ts` (`wearing(worn, season, trying)`: seasonal wear only in season, a preview over what is worn, unknown ids ignored; `PREVIEW_POSES`), tested.
- Art: `garden/art/Wear.tsx`, drawn per pose (sit, walk, curled) over `Tama.tsx`'s figures: neck pieces go between body and head, the hat after the eyes and only **on the road** (Tama `ready` or `back` at the gate; curled hides it). `TamaFigure` takes `wear` and `road`, `YukiFigure` takes `neck`; `useTamaScene` reads the worn items from the shop store and the preview from `usePreview`.
- Preview: the pane's Tama & Yuki tab; the camera goes to the veranda (the gate for the hat), a pose strip (Sitting / Curled / Walking / On the road) forces a pose, and "Tama is out on the road today" shows when Tama is away (`useTamaHere`). Yours lists Wear / Take off per slot. The e2e covers preview, buy, wear, take off.
- The **baskets, kotatsu and toys** (kind `wear` with no wear slot) are not sold yet: they need the veranda's slots (next).
- Not drawn / not wired: the bell's jingle on a pet (sound), Yuki's belly warmer in the walk pose was seen only in its icon, toys in Tama's behaviour loop.
- **Next** order: veranda slots in `layout.ts` + the stall at the gate + arranging (the veranda and gate zones exist; pond and hill slots wait for garden step 6), then baskets / toys / kotatsu, then the garden items that stand in existing zones.

**H2 steps 4–6 (done, same day, after garden steps 6 and 7 were merged from `reader`)**: the stall, the slots, arranging, the garden items, the veranda's basket and toys, bought koi.
- `layout.ts`: `slotPositions(layout)` (every slot of 3.2, in scene units, computed from the zones so corner slots follow their plot; tested: all slots present, inside the scene and their zone, none over the stepping stones (`PATH_BAND`), the stall inside the gate zone) and `stallPosition`. `slotChoice.ts` (pure, tested): `fittingSlots`, `previewSlot` (its own slot, else the first empty one that fits, else the first), `shopKoi`.
- **The gate zone is wider** (`GATE_W` 190 → 330) to make room: Tama still waits at its x 150, the stall stands on the road past the gate (x 280), the `gate.side` slot between them. The stall is therefore on the road side, not the hill side (the road runs that way), and it is not a zone of its own in the zone bar or the `1`–`9` keys: `S`, the badge, the stall's own click area and Ctrl+K all open the shop and fly the camera to it.
- Art: `art/ShopItems.tsx` (all 17 garden items, 3 toys; `ITEM_VIEW` boxes), `art/Stall.tsx` (the stall with 土産 noren, honesty box, sign 開 / 準備中 at night, the 新入荷 tag until the shop is opened; `BasketVariant`: bamboo basket, cushion, kotatsu), koi in `art/Pond.tsx` (`SHOP_KOI`: they swim with the earned koi, hover says "黄金 · from the shop"). Seasonal items wait in their slot unseen out of season (`inSeason`); kotatsu and the belly warmer fall back to the normal look. The two lanterns glow at dusk and night.
- The scroll (`Scroll.tsx`) draws placed items and the stall, the preview ghost (dashed ink ring, "試し · trying", half transparent), glowing slot buttons while arranging, and the "Placing …" bar (Put away · Done · Esc). Preview: the camera flies to the slot, the pane has a season strip (春 夏 秋 冬) and Day / Night, seasonal items open in their season; `GardenView` applies those to the scene.
- Pane: tabs Garden · Tama & Yuki · Study · Yours (Garden is first and the default). Owned items offer Place it / Move / Put away (an item with exactly one slot, like a basket, goes straight in); "Placed: …" and "shows in autumn" lines.
- e2e: the garden path of section 10 (preview the mossy stone with its ghost, Esc, buy, Undo, buy, Place it, click a path slot, the placement is stored) and the rest as before.
- **Not built**: dragging a placed item to another slot and the right-click menu (a click on a placed item starts Move, Put away is in the bar and the row); the coin arc and clink on buying; a pose strip for toys; Tama batting the yarn in her behaviour loop; swaying of most items (only irises and pampas move); a snow cap on anything but the winter lantern.
- **Extras (絵と音), the only part of H2 still to build**: print editions need `npm run prints:fetch` sources for the two Hiroshige series, then the edition switch in Postcards and every place a print shows; sound packs need the garden's sound (pc-garden step 9), which is not built.

