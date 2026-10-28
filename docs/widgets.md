# Home Screen and Lock Screen widgets

KanjiApp has three widgets. They only exist in the installed app (the IPA built on GitHub and installed with
SideStore). Expo Go can't show widgets.

| Widget | Home Screen (small, medium) | Lock Screen |
|---|---|---|
| **Today** | Writing and flashcards left, or "All done", plus the study streak. The medium size adds the kanji of the day. | Circle: reviews left (✓ when done). Rectangle: reviews left, writing / cards, streak. Inline (above the clock): "12 writing · 30 cards". |
| **Kanji of the day** | The same kanji as the Dashboard, its meaning and (medium) on / kun readings and JLPT level. | Circle: the kanji. Rectangle: kanji, meaning, reading. Inline: "水 · water". |
| **Tama** | At home: Tama's basket as in the garden (napping, peeking, back with a postcard), Yuki beside it once Yuki has come home. Once today's set is done: Tama on the road in a straw hat with a bundle, Yuki trotting alongside, walking towards the next station's name. A short line (medium: what Tama is up to, as on the garden page). | Drawn in one tint, as the Lock Screen wants. Circle: the basket, or Tama walking. Rectangle: the basket with Yuki asleep beside it and Tama's line, or the road scene. Inline: the line. |

The **Today** widget's Home Screen sizes also show Tama (and Yuki) small, in the top corner.

**Does Tama move?** Widgets can't run animations. Instead, while Tama is on the road, the widget gets a new
picture every half hour, with Tama a little further along: setting off at 6:00, at the station by 23:00.
iOS slides Tama to the new spot when it changes, so over the day Tama walks across the widget.

Tapping **Today** opens the Review tab. Tapping **Kanji of the day** opens that kanji's page. Tapping **Tama** opens the garden, or the postcard when Tama is back.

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
5. **Check it worked:** Settings tab → **Widgets**. It should tell you how to add one. If it says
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
- **Numbers differ slightly from the Dashboard:** the widget shows what was true when you last left the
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
  `services/widget.ts` loads it with `requireOptionalNativeModule`, so Expo Go simply skips it.
- `utils/widgetSnapshot.ts` defines the JSON (`WIDGET_SNAPSHOT_VERSION`), and
  `targets/widget/Snapshot.swift` decodes it; change both together. `buildWidgetSnapshot` calls
  `getTodayPlan`, `getKanjiOfTheDay` and `getJourneyFacts` for each day, so the widget always matches the
  Dashboard; `widgetTama` turns the journey into Tama's pose, lines, Yuki and link (a day missing `tama`,
  from an older snapshot, shows no Tama).
- Tama and Yuki are PNGs in `targets/widget/art/` (@3x, in the garden's bright colours in both light and dark
  mode, plus a white mask `lock-*` for the Lock Screen, which iOS always draws in one tint: the fur solid, the
  ink as gaps; shown as a template image; Yuki gets an ink outline there, and the basket with Yuki beside it is one
  picture, `lock-home-<pose>`), listed under `images` in
  `expo-target.config.js`. The road walk is `roadProgress` (KanjiWidgets.swift) over the half-hourly entries
  `SnapshotStore.timeline` adds while `tama.pose` is `away`. They are drawn by the app's own components
  (`TamaBasket`, `GiftIcon`, `components/garden/Traveller.tsx`): after
  changing those drawings, run `npm run widget:art` (`scripts/widget-art/render.art.js`) and commit the
  PNGs.
- The App Group is `group.com.personal.kanjiapp` (`app.json` → `ios.entitlements`). SideStore renames it
  for your Apple ID's team, so both sides look up the real name when they start (`SharedGroup.swift`,
  one copy in each folder): Info.plist `ALTAppGroups` first, then the team id in the bundle id, then
  the original name.
- The workflow builds without signing, which would leave out the entitlements. Its **Record the App Group**
  step ad-hoc signs the app and the extension with their entitlements, so SideStore knows to register
  the group.
- Widget changes can only be tried in an installed build: there is no Expo Go preview, and `expo prebuild`
  for iOS doesn't run on Windows.

## Planned: Tama and Yuki in the Dynamic Island

Not built yet. The aim: while Tama walks today's leg, Tama and Yuki ride along in the Dynamic Island
(iPhone 14 Pro and later, so the iPhone 18 Pro too). The same Live Activity also shows as a banner on the
Lock Screen, and both places draw it **in full colour**, unlike Lock Screen widgets.

**How it works.** The Dynamic Island only shows Live Activities (ActivityKit). The app starts one and
WidgetKit draws it. Its views (`ActivityConfiguration`) go in the existing widget extension
(`targets/widget/`), so it needs **no new app slot** and no extra entitlement: a local Live Activity
(no push updates) works with a free Apple ID. The app's Info.plist needs `NSSupportsLiveActivities`
(`app.json` → `ios.infoPlist`).

**What it shows.** One Live Activity per walking day, from the moment the day's set is done (Tama sets off)
until Tama reaches the station:

| Place | Content |
|---|---|
| Compact, left | Tama's head (new art, readable at about 20 pt) |
| Compact, right | The station's name in kanji (戸塚), or a small road progress ring |
| Minimal (another app's activity is also running) | Tama's head |
| Expanded (long press) | Tama and Yuki on the road (`tama-road`, `yuki-road`), a progress bar to the station, "Arrives this evening", the station's name and reading |
| Lock Screen banner | Like the expanded view, in the garden's colours on a paper backdrop; tapping it opens the garden |

**Limits to design around.**
- Without push notifications (not possible with a free Apple ID), only the running app can start, update
  or end a Live Activity, either in the foreground or for a moment when it goes to the background.
- iOS ends a Live Activity after 8 hours. The walk runs from 6:00 to 23:00 (`roadProgress`), so an early
  finish would end before the arrival. Opening the app later starts a new one. Set its stale date to 23:00
  so the system clears it at arrival.
- A Live Activity can't animate frame by frame. `ProgressView(timerInterval:)` and `Text(timerInterval:)`
  move on their own, so the progress bar uses the same 6:00–23:00 interval as the widget's road, and
  Tama's spot along it matches the widget.
- The island is black, so Tama's ink outline disappears against it. The island pictures need a light rim
  (`island-*`, drawn by `npm run widget:art`). Use the system's compact sizes rather than fixed ones: the
  island's size differs between models.

**Code shape (same rule as the widgets: native code only shows output, logic stays in TypeScript).**
1. `utils/liveActivity.ts` (pure, tested): the content from `widgetTama` / the journey: pose, station,
   reading, link, start and end of the walk, and whether an activity should be running.
2. `modules/kanji-widget`: `startTamaActivity(json)`, `updateTamaActivity(json)` and `endTamaActivities()`.
   The `ActivityAttributes` struct is defined in both the module and the extension, as one copy each,
   like `SharedGroup.swift`. Loaded with `requireOptionalNativeModule`, so Expo Go skips it.
3. `services/liveActivity.ts`: start when a session finishes the day's set, refresh on launch and when the
   app goes to the background (next to `refreshWidgets` in `app/_layout.tsx`), end once Tama has arrived.
4. Settings → Widgets: a "Tama in the Dynamic Island" switch (`ui` settings, default on). iOS also has its
   own per-app switch.

**Steps.** (1) A spike: a minimal activity started from the module, installed through SideStore, to
confirm that `@bacons/apple-targets` builds `ActivityConfiguration` in the extension and that the island
shows it. (2) The `island-*` art. (3) The pure content builder and its tests. (4) The SwiftUI views.
(5) The setting, this doc, and `docs/testing-checklist.md`.

**Later, optional:** during a writing or flashcard session, Tama peeks from the island with the number of
reviews left, so a quick switch to another app keeps the count in view.
