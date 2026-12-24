# 2B. Stats and Tama's journey (plan section 4.2)
Own: app/(tabs)/stats.tsx, components/stats/*, app/journey/**, components/journey/* (not used-by-Today props: keep APIs), components/DistributionBars.tsx, components/BoxLadder.tsx.
STATS: study calendar first, then 14-day forecast, retention/sticking, slips/difficult items, keeping up. Flat sections, one SectionTitle each, numbers aligned right and tabular, consistent chart ink: indigo for quantity, mint for known, persimmon only for misses, grey for the rest, status colours only where they mean status. Every
chart has a text equivalent (visible one-liner or full VoiceOver label with the values). Definitions behind `?` as now. Sparse/empty states: one sentence + where to start. No new metrics.
JOURNEY: current trip and the next action first (title, distance line, the real primary), then the road, earned stamps/postcards, then gifts. Postcard: print large and uncropped at full width, station name (Mincho) with reading, seal, one-line story, featured kanji row, credit; actions as now. Gifts: 3-column gallery on the page, name under each, unearned as quiet outline without revealing. Print credits kept. Reduce Motion, travel
rules and unearned secrecy unchanged. Prints get imageOutline. Look at the art on the new indigo page: outlines (Tama, gifts, lantern) must stay visible; fix through gardenColors usage/phone tokens, not constants/colors.ts.
Focused: 'stats|journey|gifts|tokaido|forecast|roads'.

Finding: components/journey/TamaRow.tsx has no importers since Today draws its own scene (components/today/GreetingRow.tsx). Delete it (and its mention in docs/journey.md) after confirming with grep.
Finding: components/today/PrintBand.tsx (yours now, narrowly) centre-crops the print, cutting tall subjects such as Fuji at 原. The prints are ~800x540. Show the upper-middle instead: give the image its natural aspect ratio at full width and shift it up by about 12% of the width
(check 日本橋, 品川, 原, 吉原, 蒲原, 京都 in the harness by seeding the journey, on 390 and on an 820-wide iPad), or a small per-print offset table if one value doesn't suit. The band's height stays 132 and no blank strip may show.
