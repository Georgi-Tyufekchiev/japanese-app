# Later: designs not built yet

Ideas the learner wants kept, designed far enough to start from. They are not in the apps. What is being worked on, and in
what order, is in `docs/work-plan.md`. When one is built, its text moves into the feature's own doc as built, and its
section here goes.

## 1. Tama and Yuki in the Dynamic Island

The aim: while Tama walks today's leg, Tama and Yuki ride along in the Dynamic Island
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
| Lock Screen banner | Like the expanded view, in Tama's colours on a paper backdrop; tapping it opens Tama's journey |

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
   like `SharedGroup.swift`. Loaded with `requireOptionalNativeModule`, so tests skip it.
3. `services/liveActivity.ts`: start when a session finishes the day's set, refresh on launch and when the
   app goes to the background (next to `refreshWidgets` in `app/_layout.tsx`), end once Tama has arrived.
4. Settings → Widgets: a "Tama in the Dynamic Island" switch (`ui` settings, default on). iOS also has its
   own per-app switch.

**Steps.** (1) A spike: a minimal activity started from the module, installed through SideStore, to
confirm that `@bacons/apple-targets` builds `ActivityConfiguration` in the extension and that the island
shows it. (2) The `island-*` art. (3) The pure content builder and its tests. (4) The SwiftUI views.
(5) The setting, `docs/widgets.md`, and `docs/testing-checklist.md`.

**Later, optional:** during a writing or flashcard session, Tama peeks from the island with the number of
reviews left, so a quick switch to another app keeps the count in view.

## 2. The Japanese house

A Japanese house interior (a tatami room, a veranda, a tokonoma) where Tama, Yuki and the `house` souvenirs live (journey.md
3). It is the learner's idea and is not designed yet; the first step is a short design with mockups, in the painted art
direction (painted plates and sprites composited, never watercolour faked in SVG).

- Where it plugs in: Tama's card and "Postcards & souvenirs"; `GiftPlace` is already `'house'`; the seasons
  (`utils/seasons.ts`) and the palette (`gardenColors`, to be renamed) are ready.
- Holidays (a date-derived `holidayFor`, Christmas and the like) fit the house.
- Yuki sits beside Tama (`TamaWithYuki`) until the house exists.
- Souvenirs planned but not built (check each speciality before adding it): お守り from 41 宮 (Atsuta Shrine), 大津絵 from 53
  大津, 葛布 kudzu cloth from 26 掛川; for the Nakasendō, お六櫛 combs (薮原), 木曽漆器 lacquerware (奈良井), a hinoki wood box.

## 3. More roads for Tama

How to add a road is journey.md 9. The candidates:

1. **中山道 the Nakasendō (Kisokaidō)**, the mountain road back to Edo: *The Sixty-nine Stations of the Kisokaidō* by
   Keisai Eisen and Utagawa Hiroshige (c. 1835–38), about 70 prints. Tama walks it from 京都 (via 草津, where it joins the
   Tōkaidō) back to 日本橋, so its stations are listed in walking order (the print numbers kept as data). Spike first:
   which public-domain set covers every station (NDL, the Met, Commons), as for the Tōkaidō (journey.md 6).
2. Then a road per series: Hokusai's *Thirty-six Views of Mount Fuji* (46 prints) as a trip around Fuji, or Hiroshige's
   *One Hundred Famous Views of Edo* (118) as walks around home.

At about one leg per study day, the Tōkaidō takes about two months and the Nakasendō about two and a half more. A second
road is also the way to more prints for the postcards.

## 4. Daily games on the phone

The crossword is the likely first phone game; others may follow, after the learner has played them on the PC.
The PC build keeps the door open:

- **The rules stay out of the screens.** Generators, checkers, scoring and each game's play reducer live in
  `utils/daily/` (pure); a phone screen would only need a new view.
- **Input is separate from the rules.** Reducers take kana or kanji, never key events, so the phone can use the iOS
  keyboard or a kana pad.
- **Crossword grids in a shared format** (`crosswordFile.ts`): `daily:crosswords -- --out <dir>` writes a second copy
  under `assets/`, loaded only by its screen, never read from `reader/public/`.
- **Results already sync** (`daily_results`), so a puzzle solved on either device counts once. The teahouse stays on
  the PC.
- **When the learner chooses a phone game**, the "no games on the phone" rule changes in docs/rules.md (6 and 12)
  and in daily-games.md 11. One step: the crossword on the phone, a KanjiApp minor release (Sonnet · high).

## 5. More sources for Onigi Reader

In the learner's order: V12s's checks (V12 for YouTube and files is built), then V12 on Netflix, V13s, then V1 (with the learner present), V4 and V5. Until then a
subtitle file for Crunchyroll comes from disk.

### 5.1 V12 on Netflix and Crunchyroll: audio clips by `tabCapture` (PC only)

V12 is built for YouTube and the local video page (`docs/pc-sources.md` V12, `docs/pc-reader.md` 4.7, 6.2): the line's
sound recorded with `captureStream()`, kept for a saved line in the extension's OPFS `clips/`, ▶ in Study and in the
overlay. What is left is the sites whose video is encrypted. It waits for V12s's checks, because the answer decides
whether it can be built at all and how.

**The spike (9 November 2026, headless part).** Recorded with `captureStream()` and `MediaRecorder` in a muted Chrome on a
speech-like test signal:

| Source | How it plays | `captureStream` |
|---|---|---|
| Local video | a file | works; the element keeps playing out loud |
| YouTube | Media Source Extensions | works on an MSE element; real YouTube still to check |
| Netflix, Crunchyroll | Encrypted Media Extensions | refused: `NotSupportedError: Stream capture not supported with EME` |

On EME sites the only way is `chrome.tabCapture` (the tab's whole sound, through the offscreen document:
`getMediaStreamId`, then `getUserMedia`; the permission is in the manifest, the learner's choice, not used yet). Untested:
whether Widevine's audio reaches the capture, and whether Chrome gives a stream id without the toolbar button or a command.

**V12s: two checks in the learner's Chrome** (about 10 minutes; the work plan's 4.1):
1. YouTube's real player, with the built recorder (`npm run build` in `reader/`, reload the extension). Open a video with
   Japanese captions, press X on a line while it plays, and see ▶ beside ✓; play it. Then the cases that decide whether
   `captureStream()` is enough there: a quality change in the middle of a video, an ad (no clip while it plays), a
   muted video (is the clip silent?), pausing or seeking while a line is recorded (no clip), and the same line saved
   after a replay (a clip).
2. Netflix: with the extension reloaded, does `video.captureStream()` throw the EME error (the recorder stays quiet, no
   ▶, nothing breaks)? And with `chrome.tabCapture` in a page the learner opens by hand (the offscreen document's
   `getMediaStreamId` then `getUserMedia`): does Chrome give a stream id without a toolbar press, does the clip carry
   the show's sound, and how big is it?

**Left to build, after the second check** (Sonnet · high):
- Open the capture when the overlay starts on an EME site: `tabCapture` in the offscreen document, the stream's audio
  fed to the same `plan.ts` recordings (the planner, ring, store and ▶ are the same); the overlay stays silent while it
  records. If Chrome needs a toolbar press for the stream id, the design changes (a one-time "Allow the sound of this
  tab" in the overlay's badge) or the learner drops Netflix clips.
- A Crunchyroll adapter's clips come with V5.
- `captureStream` on a Netflix page is already tried and refused quietly; `tabCapture` is the only missing part.

### 5.2 V13s: a Firefox build (Opus · medium)

There is no `chrome.offscreen` in Firefox: where the database worker lives (the background page), OPFS sahpool in a
Firefox worker, MAIN-world scripts, `wxt -b firefox`.

### 5.3 V1: the Crunchyroll + Jimaku spike (S5, with the learner present; Opus · high)

- Crunchyroll's `<video>`: in the page or the player's iframe, which origin; full screen; the show, season and episode
  from the page; its own keys.
- AniList: a season → its id. Jimaku: endpoints, auth with the learner's key, file lists, `.zip`; how far Jimaku files
  are off the stream.
- **First test on the real files: ASS karaoke** (pc-sources.md V2, Gotchas).
- Output: trimmed fixtures in `reader/src/sites/__tests__/fixtures/` (5–10 real files, the API responses, a page-state
  snapshot; never whole episodes), and the results in pc-reader.md 6.6.

### 5.4 V4: the Jimaku + AniList client (after V1; Sonnet · high)

From the show's title and episode, find the show on AniList (public API), list its Jimaku files, pick this episode's
and offer it in one click.
- Fetched from the background, with host permissions for `jimaku.cc` and `graphql.anilist.co` only (pc-reader.md 10.1).
- The key in `chrome.storage.local`, set in Study → Settings, never in a backup, the PC file or a sync (pc-reader.md
  10.5).
- `.zip` through `reader/src/text/zip.ts` (only `.srt` / `.vtt` / `.ass` entries, paths ignored, 20 MB in all), then
  V2's decoder and parsers.
- The Jimaku entry id remembered in the show's `FileMemory` entry (add the field to `FileMemory` and `readFileMemory`).
- Tests on V1's saved responses.

### 5.5 V5: the Crunchyroll adapter (after V4; Sonnet · high)

A row in the site registry and an adapter without captions (pc-reader.md 6.6, "Adding a service"; nearly all titles
have no Japanese track, read and not tested), in `reader/src/sites/crunchyroll/`, and a content script in the player's frames: the clock, title and episode, the overlay,
full screen, Crunchyroll's English left on, `startWatchRecorder`, Jimaku in a click, the next episode ready. It needs
the shared video site (`startVideoSite`), and a checklist block.
**Done when** an episode plays with a Jimaku file found in a click or two, and the next one starts with the right file
and timing.

## Automatic correction of machine translations

[Song reviews](songs.md#translation-review-and-learner-edits) currently require an explicit choice. Before adding an opt-in automatic mode, have a bilingual reviewer evaluate a held-out set of negations, requests, fragments, ambiguous subjects, metaphors, repeated choruses and intentional paraphrases. Record the model and prompt versions, proposed changes, useful corrections and false corrections. Require zero harmful changes and repeat the evaluation after changing either version.

Limit any future automatic choice to an unchanged PC or Apple translation with a concrete meaning error supported by the Japanese. Exclude uncertain readings, style suggestions, human or pasted English, learner choices, dismissals and resets. A later human translation must win. Show the change and offer Undo. Turning off automatic changes must preserve explicit choices.
