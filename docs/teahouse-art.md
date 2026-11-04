# Tama's teahouse: the painted treats

The art for the teahouse (`docs/daily-games.md` 6): 14 treat sprites shared across the stations, plus one tray plate.
They are painted with Gemini in the same watercolour as the garden's asset sheet, then composited, never faked in
SVG. Until they arrive, the reader shows each treat's name in ink on the tray (D7b).

The data lives in `utils/meibutsu.ts` (`TREAT_SPRITES`; each `MEIBUTSU` entry names its sprite). The tray, the
first tea per station and おかわり are in `utils/teahouse.ts`.

## 1. The sprites

| Sprite | What is painted | Stations |
|---|---|---|
| `dango` | Three round dango on a bamboo skewer, glazed amber (mitarashi) | every station with no famous treat |
| `jugo-dango` | A loop of string strung with ten tiny white dumplings, hung like a charm | 岡部 十団子 |
| `anko-mochi` | Two soft white mochi, half under smooth dark bean paste | 保土ヶ谷 牡丹餅, 四日市 なが餅, 関 関の戸, 草津 姥が餅, 大津 走井餅 |
| `kinako-mochi` | Two mochi rolled in golden kinako, a little sugar on top | 府中 安倍川餅 |
| `kashiwa-mochi` | A white mochi folded in a glossy green oak leaf | 二川 柏餅 |
| `uiro` | Two slices of pale and dark steamed uirō, set like small bricks | 小田原 ういろう |
| `amazake` | A small earthen cup of cloudy white amazake | 箱根 甘酒 |
| `chameshi` | A lidded lacquer bowl of light-brown tea rice, a small cup of tofu soup beside it | 川崎 奈良茶飯 |
| `tororo` | A bowl of barley rice under a pour of white grated yam, a pinch of green aonori | 鞠子 とろろ汁 |
| `somei` | Two triangles of sticky rice dyed bright gardenia yellow | 藤枝 染飯 |
| `tamago` | A small pot of golden egg foam, risen above the rim | 袋井 卵ふわふわ |
| `dengaku` | Three skewers of tofu with dark sweet miso, a little bowl of green-flecked rice | 吉田 菜飯田楽, 石部 目川田楽 |
| `hamaguri` | Two grilled clams, shells open, a little steam | 桑名 焼き蛤 |
| `ame` | A small packet of amber candy pieces, one unwrapped | 日坂 子育飴 |
| `tray` (the plate) | An empty round lacquered tray with a cup of green tea on it, seen from three-quarters above | every tray |

The cup of tea is on the tray plate itself, so every treat sits beside it.

## 2. Prompts for Gemini

One sheet, so the 14 sprites share a hand, a palette and a light. If Gemini crowds them, ask for two sheets of 7
with the same style lines.

```
A watercolour asset sheet of Japanese teahouse sweets and dishes from the Edo-period Tōkaidō road, in the same
hand-painted style as a Japanese garden asset sheet: soft wet-on-wet washes, visible paper texture, delicate ink
outlines, warm muted colours, gentle light from the upper left. Each item is painted separately, small and centred
in its own cell of a 4 × 4 grid, seen from three-quarters above, with no table, no shadow beyond a faint soft one,
on a flat pure magenta background (#FF00FF) so it can be cut out. No text, no labels, no people.
Items, in order:
1. three round dango on a bamboo skewer, glazed amber
2. a loop of string strung with ten tiny white dumplings, hung like a charm
3. two soft white mochi, half covered in smooth dark red-bean paste
4. two mochi rolled in golden roasted soybean flour
5. a white mochi folded in a glossy green oak leaf
6. two slices of pale and dark steamed rice cake, like small bricks
7. a small earthen cup of cloudy white sweet rice drink
8. a lidded red lacquer bowl of light-brown rice cooked in tea, with a small cup of tofu soup
9. a bowl of barley rice under a pour of white grated yam, with a pinch of green seaweed flakes
10. two triangles of sticky rice dyed bright gardenia yellow
11. a small pot of golden egg foam risen above the rim
12. three skewers of grilled tofu with dark sweet miso, and a little bowl of rice flecked with chopped greens
13. two grilled clams with open shells and a little steam
14. a small paper packet of amber candy pieces, one unwrapped
```

The tray plate, on its own:

```
A watercolour painting of an empty round red-and-black lacquered serving tray seen from three-quarters above, with a
small cup of green tea standing on its left side and space on the right for a dish. Same style as a Japanese garden
asset sheet: soft wet-on-wet washes, visible paper texture, delicate ink outlines, warm muted colours, light from the
upper left. Centred, on a flat pure magenta background (#FF00FF), no table, no text.
```

## 3. Bringing them in (D7b)

- Cut each cell out on the magenta key into a PNG with transparency, named after its sprite (`dango.png` …
  `ame.png`, `tray.png`), about 256 px on the long side. Suggested folder: `reader/public/garden/treats/` (the
  reader's garden is SVG so far; this is its first painted raster, so D7b settles the folder).
- Preview the composite with `sharp` before wiring it in: the tray plate with each treat, in light and dark, at the
  size it will show beside Tama's basket (as for the garden: `docs/garden.md` 10).
- A sprite that reads badly is repainted, not patched in SVG.

## 4. Adding a treat

Check the speciality first (a print, a city or prefecture page) and put the link in `source`. Use an existing sprite
when the treat looks like one (mochi under bean paste is `anko-mochi`), else add a sprite to `TREAT_SPRITES`, a row
above and a line in the prompt. `utils/__tests__/teahouse.test.ts` checks the order, the sources and that every
sprite is used.
