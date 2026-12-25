# Home Screen and Lock Screen widgets

KanjiApp has five widgets. They exist in the installed app (the IPA built on GitHub and installed with
SideStore).

| Widget | Home Screen (small, medium) | Lock Screen |
|---|---|---|
| **Today** | Writing and flashcards left, or "All done", plus the study streak. The medium size adds the kanji of the day. | Circle: reviews left (✓ when done). Rectangle: reviews left, writing / cards, streak. Inline (above the clock): "12 writing · 30 cards". |
| **Kanji of the day** | The same kanji as Today, its meaning and (medium) on / kun readings and JLPT level. | Circle: the kanji. Rectangle: kanji, meaning, reading. Inline: "水 · water". |
| **Tama** | At home: Tama's basket (napping, peeking, back with a postcard), Yuki beside it once Yuki has come home. Once today's set is done: Tama on the road in a straw hat with a bundle, Yuki trotting alongside, walking towards the next station's name. A short line (medium: what Tama is up to, as on the journey screen). | Drawn in one tint, as the Lock Screen wants. Circle: the basket, or Tama walking. Rectangle: the basket with Yuki asleep beside it and Tama's line, or the road scene. Inline: the line. |
| **Sentence of the day** | A real (Tatoeba) sentence with one of your My words words marked, the word's reading and meaning, (medium) the English. A new one each day. | Rectangle: the sentence, then word · meaning. Inline: word · meaning. |
| **Lyric of the day** | A song line you saved a word from in Reels, the word marked, its reading and meaning, (medium) the line's human translation with its site, and the song. With no saved song line yet: the sentence of the day. | Rectangle: the line, then word · meaning. Inline: ♪ word · meaning. |

The **Today** widget's Home Screen sizes also show Tama (and Yuki) small, in the top corner.

**Does Tama move?** Widgets can't run animations. Instead, while Tama is on the road, the widget gets a new
picture every half hour, with Tama a little further along: setting off at 6:00, at the station by 23:00.
iOS slides Tama to the new spot when it changes, so over the day Tama walks across the widget.

Tapping **Today** opens the Review tab. Tapping **Kanji of the day** opens that kanji's page. Tapping **Tama** opens Tama's journey, or the postcard when Tama is back. Tapping **Sentence of the day** opens the word's page; **Lyric of the day** opens Reels on that song, starting on that line.

These links did not change when the tabs were reorganised (Today, Lessons, Kanji, Words, Review; Settings is the gear on Today): `kanjiapp:///review`, `kanjiapp:///kanji/<k>`, `/journey` and `/journey/postcard/N` still open the same pages. `utils/__tests__/routes.test.ts` fails if a widget link (the URLs in `KanjiWidgets.swift` and `utils/widgetSnapshot.ts`) stops resolving to a route file, and the `/garden` redirects were deleted in 2.17.0.

## What you need to do

Compared with installing the app before, there are two new things: one choice in SideStore, and one more of
your 3 free-account slots.

1. **Check that you have a free slot.** A free Apple ID allows 3 sideloaded apps at once. SideStore,
   KanjiApp and now the widget extension each count as one, so you need all 3. If SideStore shows that
   you're at the limit, remove another sideloaded app first. Apps from the App Store don't count.
2. **Build the new version** exactly as before: Actions → **iOS unsigned IPA** → Run workflow
   (`docs/ios-sideload.md`, Part 1). Version 1.2.0 is the first with widgets.
3. **Install it with SideStore** (+ → the `.ipa`, VPN on). If SideStore asks whether to keep the app's
   extensions or remove them, choose **Keep**. "Remove" installs the app without its widgets.
   Installing over the old version keeps your data, as usual.
4. **Open KanjiApp once.** The widgets get their data from the app. It writes it when it opens, and again
   each time you leave it.
5. **Check it worked:** Settings (the gear on Today) → **Widgets**. It should tell you how to add one. If it says
   *no shared storage*, see Troubleshooting below.
6. **Add the widgets:**
   - **Home Screen:** long-press an empty spot → **Edit** (top left) → **Add Widget** → search
     **KanjiApp** → pick Today or Kanji of the day, swipe for the size → **Add Widget**.
   - **Lock Screen:** long-press the Lock Screen → **Customize** → **Lock Screen** → tap the widget row
     under the clock (or the date above it, for the inline widget) → **KanjiApp** → pick one.

The weekly SideStore **Refresh All** refreshes the app and its widget together. Nothing else changes.

## How fresh is the data?

- **The widget can't read the database itself.** The app saves a small summary into storage it shares
  with the widget: today, and the next two days worked out in advance. It saves when it opens and every
  time you leave it (home gesture, app switch, locking the phone).
- **At midnight the widgets switch to the next day on their own.** That means the new kanji of the day,
  the reviews that become due and the streak (it drops to 0 after a whole day without study), even if you
  don't open the app.
- **After more than two days without opening the app**, the widgets show "Open KanjiApp to update".
- **Reviews done on another device or restored from a backup** show up after the app has been opened
  once.

## Troubleshooting

- **KanjiApp isn't in the widget gallery:** the extension wasn't installed. Reinstall the `.ipa` in
  SideStore and choose **Keep** for extensions. Also check that you have a free slot (step 1).
  Restarting the phone can help the gallery notice a new widget.
- **Settings → Widgets says "no shared storage":** the app was signed without its App Group, so the widget
  can't read anything the app writes. Make sure the build came from version 1.2.0 or later of the workflow
  (its log has a step **Record the App Group for SideStore** that prints `group.com.personal.kanjiapp`),
  then reinstall with SideStore. If it still says so, your SideStore version may not register App Groups
  for free accounts. Updating SideStore is the next thing to try.
- **The widget says "Open KanjiApp to update" although you just used the app:** open the app, then go back
  to the Home Screen (that's when it saves). If it persists while Settings says the widgets are ready,
  remove the widget and add it again.
- **Numbers differ slightly from the Today screen:** the widget shows what was true when you last left the
  app. Reviews done since then appear the next time you leave the app.
- **Out of App IDs:** SideStore reports this if more than 10 app IDs were created in 7 days. The widget
  needs one of its own and the App Group one more, but only the first time. Wait a few days and install
  again.

## How it's built (for development)

- `targets/widget/` holds the widget's SwiftUI code and `expo-target.config.js`.
  `@bacons/apple-targets` (a config plugin in `app.json`) turns it into an app extension during
  `expo prebuild`. The colours in that config match `constants/theme.ts`.
- `modules/kanji-widget/` is a small local Expo module, autolinked in the installed app only. It writes
  the snapshot JSON into the App Group and reloads the widgets.
  `services/widget.ts` loads it with `requireOptionalNativeModule`, so tests simply skip it.
- `utils/widgetSnapshot.ts` defines the JSON (`WIDGET_SNAPSHOT_VERSION`), and
  `targets/widget/Snapshot.swift` decodes it; change both together. `buildWidgetSnapshot` calls
  `getTodayPlan`, `getKanjiOfTheDay` and `getJourneyFacts` for each day, so the widget always matches the
  Today screen (the kanji of the day comes from the date alone, `dailyRotation` in `utils/today.ts`: a shuffled
  rotation through the source's kanji below Mastered, none twice until the pool has had its turn, so the widget
  works out the coming days without Swift; a kanji reaching Mastered or a new source reshuffles the order); `widgetTama` turns the journey into Tama's pose, lines, Yuki and link (a day missing `tama`,
  from an older snapshot, shows no Tama).
- Tama and Yuki are PNGs in `targets/widget/art/` (@3x, in bright colours in both light and dark
  mode, plus a white mask `lock-*` for the Lock Screen, which iOS always draws in one tint: the fur solid, the
  ink as gaps; shown as a template image; Yuki gets an ink outline there, and the basket with Yuki beside it is one
  picture, `lock-home-<pose>`), listed under `images` in
  `expo-target.config.js`. The road walk is `roadProgress` (KanjiWidgets.swift) over the half-hourly entries
  `SnapshotStore.timeline` adds while `tama.pose` is `away`. They are drawn by the app's own components
  (`TamaBasket`, `GiftIcon`, `components/journey/Traveller.tsx`): after
  changing those drawings, run `npm run widget:art` (`scripts/widget-art/render.art.js`) and commit the
  PNGs.
- The App Group is `group.com.personal.kanjiapp` (`app.json` → `ios.entitlements`). SideStore renames it
  for your Apple ID's team, so both sides look up the real name when they start (`SharedGroup.swift`,
  one copy in each folder): Info.plist `ALTAppGroups` first, then the team id in the bundle id, then
  the original name.
- The workflow builds without signing, which would leave out the entitlements. Its **Record the App Group**
  step ad-hoc signs the app and the extension with their entitlements, so SideStore knows to register
  the group.
- Widget changes can only be tried in an installed build: `expo prebuild` for iOS doesn't run on Windows.

## Sentence of the day and Lyric of the day (built 21 Dec 2026, KanjiApp 2.29.0)

The learner asked for a sentence of the day and a lyric of the day, as widgets and in the app. Their choices: **two
widgets**; the sentence **uses a word they are learning**; the lyric is **a saved song line** (a line they saved a word
from in Reels); in the app, **a card on Today**. Both are new widget kinds in the existing extension (no new app
extension, no new slot).

**What each shows.**
- *Sentence of the day*: a human Tatoeba sentence (never AI, never ✦) containing one My words word, picked by
  `dailyRotation` over My words (the date alone decides, so the widget can show the next two days), the sentence from
  `getWordExamples(wordId, 1)` (the best for this learner). Shows the sentence with the word marked, the word's reading
  and meaning, and the sentence's English. Tap: the word's page (`kanjiapp:///words/<id>`). A word with no sentence is
  skipped (the next in the rotation). No My words, or none with a sentence: the widget says so in one line, the Today
  row is not shown.
- *Lyric of the day*: a saved line whose `sourceKind` is `youtube` or `song`, picked by `dailyRotation` over those lines
  (oldest first, so the order is stable). Shows the line with the saved word marked, the word's reading and meaning,
  the song's title and artist, and the line's **human** translation when the song has one (LyricsTranslate / Color
  Coded Lyrics, matched by the line's text; never the machine ✦ one), credited by site. Tap: Reels on that song,
  starting at that line: `/reels?songId=N&line=<i>`, the song line with the saved text (of repeats, the one nearest
  the saved time, both on the video's clock), and Reels opens that repeat. `&at=<ms>` only when no line matches: a saved time is on the video clock and needs the song's
  offset, which may only be known once the video plays (`effectiveOffsetMs`). No saved song line: the widget shows the
  sentence of the day instead, the Today row is not shown.
- Lyrics stay device-local: the snapshot lives in the App Group container, never in a backup or sync.

**Sizes.** Home Screen small (the line, the word marked; small type, up to 4 lines) and medium (adds reading, meaning,
English, the song); Lock Screen rectangular (the line, 2 lines, then the word · meaning) and inline (the word ·
meaning). No furigana in the widget (SwiftUI has no ruby): the marked word's reading is shown beside it.

**Steps.**
- **D1, data** (TypeScript, with `Snapshot.swift` decoding only): `utils/dailyLines.ts` (pure: the picks, the marked
  range, the translation match), `services/dailyLines.ts` (reads My words, examples, saved lines, songs,
  translations), `WidgetDay.sentence` and `WidgetDay.lyric` (optional; older snapshots decode without them, no version
  bump), filled by `buildWidgetSnapshot` for each day. Tests on the pure part.
- **D2, widgets** (SwiftUI, `KanjiWidgets.swift`): `SentenceOfTheDay` and `LyricOfTheDay` in the bundle, the sizes
  above, links in `routes.test.ts`. Only the installed app can show them.
- **Today, second look (22 Dec 2026):** two sections, "Sentence of the day" and "Lyric of the day", drawn alike: furigana, the
  marked word and its meaning under the line, the English, no underlines; the lyric adds a Play button. The lyric prefers a
  line that is mostly Japanese (`lyricPool`).
- **D3, Today card + Reels `at`**: one quiet card on Today under the kanji of the day with the two rows (furigana on
  every kanji, tap a word for its meaning, Hear for the sentence via `utils/speech.ts`, the lyric row opens Reels at
  the line); `app/reels.tsx` takes `line` (or `at`) and the session starts on that line's card (`utils/reelsStart.ts`).

Built: D1 1034888 (`utils/dailyLines.ts`, `services/dailyLines.ts`, the snapshot fields), D2 597ce2d
(`KanjiWidgets.swift`: `SentenceOfTheDayWidget`, `LyricOfTheDayWidget`, one `DailyLineView`), D3 1d8df00
(`components/today/OfTheDay.tsx`, the Reels start), then the line-number link. Only the installed app can show the
widgets and the Today card's layout.
