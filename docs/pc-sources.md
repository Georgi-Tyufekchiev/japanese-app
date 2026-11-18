# Onigi Reader: more sources (track V)

Where Onigi Reader gets its Japanese besides YouTube's, Netflix's and Apple Music's own tracks: subtitle files, local
video, any web page, pasted texts and books. The design rules are in `docs/pc-reader.md` (4.1, 6.5, 6.6, 10.1–10.5);
this file is the spec of each source as built, and the plans for the ones still to come (V1, V4, V5, V11, V12, V13s) with the spikes' results.
`SavedLineSource` already has `crunchyroll`, `file`, `web` and `text`, and the phone names them, so no source needs a
KanjiApp release. Status and order: `docs/work-plan.md`.

## Order and status

The learner's order (8 November 2026): V2 → V3, V6 → V7, then V8, V9, V10 and the spikes V11s–V13s one at a time,
**V1 last for now**, then V4 and V5, which need it. Until then a subtitle file comes from disk. Prime Video and
Disney+ are dropped (the learner, 8 November 2026).

| Step | What | Status |
|---|---|---|
| V2 | Subtitle files on every site | built 8 November 2026 |
| V3 | The local video page | built 8 November 2026 |
| V6 | Any page: Shift + hover and "Underline this page" | built 8 November 2026 |
| V7 | The text reader | built 8 November 2026 |
| V8 | Words looked up 3+ times | built 8 November 2026 |
| V9 | Subtitles inside an MKV | built 8 November 2026 |
| V10 | EPUB in the text reader | built 8 November 2026 |
| V11s | Spike: names dictionary | done 9 November 2026 |
| V11 | Names in the breakdown, PC only | built 9 November 2026 (see "As built" below) |
| V12s | Spike: audio clips | headless part done 9 November 2026; the YouTube and Netflix checks need the learner's Chrome |
| V12 | Audio clips of saved lines, PC only | after V12s's checks |
| V13s | Spike: a Firefox build | planned |
| V1 | Spike S5: Crunchyroll + Jimaku, with the learner present | planned, last |
| V4 | Jimaku + AniList client | after V1 |
| V5 | The Crunchyroll adapter | after V4 |

Every step that touches a site: the session prompt carries the learner's note about Chrome and the audio tests
(`scripts/sessions.psd1`). Every new site adapter calls `startWatchRecorder(ctx)` so Stats counts its minutes.

## V2: subtitle files on every site

Pure, in `reader/src/subtitles/` (tests `__tests__/file.test.ts`):
- `decode.ts`: bytes → text. A BOM decides; otherwise strict UTF-8, then UTF-16 by its zero bytes, then UTF-8 again if
  only a stray byte or two is wrong (0.5% of the text), then whichever of Shift_JIS and EUC-JP scores more Japanese.
  Over 8 MB is refused.
- `srt.ts`, `vtt.ts` (both on `parseTimedBlocks` in `common.ts`, which reads by lines: a timing line starts a cue, a blank or
  spaces-only line ends it, and a number line right before the next timing line is not text), `ass.ts`; `file.ts` picks the parser from the content
  (`sniffFormat`), not the name. ASS: the `Format:` columns name where the text is (commas stay in it); override tags,
  comments and vector drawings (`\p1`) are dropped, and so are lines with no Japanese in them (English signs, romaji
  karaoke). `finishCues` sorts, fixes an end before its start, and merges the same text shown twice at once (the
  copies typesetters stack).
- `shiftCues` (`timing.ts`): the timing correction **is applied to the cues themselves**, so the line on screen, A/S/D,
  the transcript, saved lines and the English alignment all see the corrected times. The file's own times are kept as
  `base` in `overlay/subtitleFile.ts`.
- `fileMemory.ts` (+ `fileMemoryStore.ts`): per **episode** (`ep:<site>:<video id>`) the file's name and timing, with its text
  under its own storage key (`onigi-reader:file-text:<entry key>`, so the list that every change rewrites stays small; the
  text goes when its entry leaves the list: `createMemoryStore`'s `onLeft`);
  per **show** (`show:<site>:<show>`, only Netflix, Crunchyroll, local files; YouTube channels aren't series) the timing
  last used, so the next episode starts with it. A new file starts with the episode's timing, else the show's. The list
  logic is the songs' own, generalised (`lyrics/memory.ts` `readEntriesWith` / `patchEntries`, `lyrics/memoryStore.ts`
  `createMemoryStore`); songs behave as before. Timing is limited to ±10 minutes (songs ±60 s); the stored text to 1.5 M
  characters; 60 entries, least recently used first. Timing changes are written 0.4 s after the last key, not per press.

In the overlay (`reader/src/overlay/subtitleFile.ts`, wired into `sites/youtube/contentSide.ts` and
`sites/netflix/contentSide.ts` with `startSubtitleFiles(ctx, { video, hideNative, restore })`):
- **Drop** a `.srt` / `.vtt` / `.ass` / `.ssa` on the video (any file dropped over the video is taken, so a slip never
  navigates away; a non-subtitle gets a note), or **Subtitle file…** in the 鬼 menu. Not while a song's lyrics show.
- **Keys** `[` `]` (Shift: ×10): 0.1 s / 1 s. The 鬼 menu has the same as buttons, and "Use the site's subtitles again".
  In the transcript each line has **⏱** while a file is on: "this line starts now" sets the timing from the video's time.
- The file takes the place of the site's track for that video: `siteTrackWanted()` makes the adapters ignore the site's
  Japanese track (and abandon its breakdown if it was started). A video opened again gets its remembered file by itself
  (`restoreRemembered`). Netflix titles with image subtitles can now be read from a file.
- `overlay/note.ts` is the keys' note, moved out of `keys.ts`.

Tests: `subtitles/__tests__/file.test.ts`; the e2e exercises the same subtitle code on the player page (V3). On a real
YouTube or Netflix page the drop, the keys and the menu are checked by hand only (`docs/testing-checklist.md`).

**Gotchas**
- **First thing V1's real Jimaku files must test: ASS karaoke.** The parser drops only drawings and lines with no Japanese,
  not "sign" or "karaoke" styles (nothing real to tune a heuristic on yet). Per-syllable karaoke-effect lines (one kana each,
  positioned with `\pos` / `\move`) would each become a cue during an OP or ED. Run the real files through
  `parseSubtitleBytes`, look at the OP/ED lines, then add a rule and tests.
- The test fixtures are hand-made. Encodings covered: UTF-8 (± BOM, ± a stray byte), UTF-16 (both orders, ± BOM),
  Shift_JIS, EUC-JP.
- "Use the site's subtitles again" restarts the video's flow (`videoId = null; onNavigate()`). It works because the page
  sides keep what they sent and send it again: YouTube's `hello` re-posts the cached track, Netflix's `japanese` re-posts
  everything it sent (the title too, so the show key survives). A new site adapter needs the same.
- V3's player page needs its own `FileHooks` (`video`, `hideNative`, `restore`) and `player().source()` with
  `site: 'file'`, `kind: 'file'`, `show` and `videoId` from the file name, for the memory keys to work.
- A Jimaku entry id belongs in the show's memory entry (V4): add the field to `FileMemory` and `readFileMemory`.
- Only the first file of a drop is used; a dropped `.mkv` on a site's video is read for its subtitles (V9); in the local player it is a video.

## V3: the local video page

The page `reader/entrypoints/player/` (`player.html`, opened from Study's rail
foot "Local video"); code in `reader/src/player/`:
- `filename.ts` (pure, tested): `describeFile` reads the show, season and episode from `[Group] Show - 03 [1080p].mkv`,
  `Show.S01E03.mkv`, `Show 第3話.mp4`, `Some_Show_07.webm`; `neighbour` (next / previous episode by natural order, walking
  only the current show's files), `siblingSubtitle` (`Show - 03.ass`, or with a language tag; `ja` wins, then ASS over SRT).
- `folders.ts`: the File System Access folder handles in IndexedDB (`onigi-reader-player`), six folders, the file played last;
  the permission is asked again on a click (`ensureAccess`).
- `controller.ts`: what is open (`usePlayer`), `openVideo` (object URL, resets the overlay, then the episode's remembered
  subtitle file, else the one beside it in the folder), the next episode, the codec notices, and `startPlayer`: the page's
  `setPlayer` (`source()` is `site: 'file'`, `kind: 'file'`, the show and the file name as `videoId`, so the subtitle
  memory, Stats minutes and saved lines work as on the sites), `startKeys`, `startWatchRecorder`, `startSubtitleFiles` (a dropped video
  plays: the `accept` hook), and the clock loop that sets the line on screen.
- `PlayerPage.tsx` + `player.css`: start screen (drop, Open a video, Open a folder, folders opened before), the picture with the
  overlay's line in a shadow root over it, a control bar (play, seek, volume, 鬼 button, full screen), the transcript beside it
  (the same `Panel`), an episode list and ‹ › in the top bar, and "Next episode" when one ends. Full screen takes the whole stage, so the
  line and transcript stay. Keys: Space / K, ← → (5 s, Shift 30 s), ↑ ↓, M, F, N, P, besides the overlay's own.
- `overlay/context.ts`: `OverlayContext`, the part of a content script's context that the keys, watch recorder and file
  drop use, so an extension page can run them (`createPageContext`).
- Not in: the picture's own click to pause (it would fight the word popup closing), remembering the position in a video, MKV
  subtitles inside the file (V9, now built), a recursive folder read (one level only).
- The e2e (`ONLY=player npm run e2e`, also the end of the full run) makes a 9 s WebM in the page, opens it through the real file
  chooser, drops an `.srt` on the picture (`Input.dispatchDragEvent`), checks the line, the `]` key, the transcript and ⏱, and
  that the same video opens ready again. **Not automated**: the folder chooser (`showDirectoryPicker` can't be driven), next
  episode, and the codec notice; they are in `docs/testing-checklist.md`.

**Gotchas**
- A new site or page that runs the overlay's keys needs a `player()` (`setPlayer`) and the clock loop that sets `useOverlay`'s
  `index` (YouTube and Netflix do it in their `follow`, the player in `startPlayer`); forgetting the loop shows nothing.
- The page is always dark, on purpose, like any video page (`data-onigi-dark` on `<html>`, which the overlay's CSS reads as it reads YouTube's dark mode). Its colours are the dark palette and `OVERLAY_COLORS` (`constants/colors.ts`), written as CSS variables to `src/ui/overlay-theme.css` by `npm run theme` and imported first by every content script and by this page; no hex values are copied into the overlay's CSS.

## V6: any page

**Decisions, written before it was built**

- An **optional** host permission asked for when the learner turns "any page" on, removable; adds `scripting` and
  `chrome.scripting.registerContentScripts` (pc-reader.md 10.1). Never `<all_urls>` up front.
- The content script uses the `api` level only (6.3, 10.3); page text is untrusted data (10.2).
- A tiny bootstrap on every page loads the popup bundle only on the first Shift, so the ~250 KB budget doesn't land on
  every page.
- Shift + hover finds the text with `caretPositionFromPoint`, skips `<rt>`, and takes the sentence around the cursor
  within its block (。！？ and newlines); the whole sentence is broken down and the piece under the cursor is picked (4.8).
- "Underline this page" uses the CSS Custom Highlight API (`CSS.highlights`) and never wraps or changes the page's DOM;
  the underlines themselves are the result (the popup's comprehension % went with the popup).
- The popup sits in a closed shadow root, as on the video sites. Saved lines get `source_kind 'web'`, the URL as source.

**As built**

Code in `reader/src/anypage/`, the scripts in `reader/entrypoints/bootstrap.content.ts` and `anypage.content/`.
- **Permission** (`registration.ts`, `messages.ts`): `scripting` and `activeTab` in the manifest, `https://*/*` and
  `http://*/*` as **optional** host permissions. Study → Settings → Any web page has the switch "Shift + hover on every page", which asks for and removes
  them (`study/SettingsView.tsx`). The background keeps the registration right from `permissions.onAdded` / `onRemoved` and at
  every start (`watchAnyPage`), so it holds however the permission was granted: the bootstrap is registered with
  `registerContentScripts` for every page and frame, except YouTube, Netflix and Apple Music (they have their own overlay).
  Pages that were open when it was turned on need a reload.
- **Two scripts, both `registration: 'runtime'` and with no `matches`** (WXT turns a runtime script's `matches` into host
  permissions in the manifest, which would be `<all_urls>` up front; `manifest.test.ts` guards it). `bootstrap` is 4 KB: it
  notes the pointer and Shift, and on the first Shift (not in a text field) asks the background to load `anypage` (355 KB) into
  that frame. `injectAnyPage` first asks the frame whether it has it already: a second copy would make WXT end the first
  (a newer script of the same name replaces the old, and its `onInvalidated` cleanups remove the card).
- **Under the pointer** (`dom.ts`, `text.ts`): `caretPositionFromPoint` (else `caretRangeFromPoint`) gives a place, which counts
  only when a Japanese character's own box holds the pointer (Chrome picks the nearest text even from far away). The text is the
  nearest non-inline block's, in a walk that skips `rt`/`rp`, scripts, fields, hidden and editable elements, with a break at every
  block boundary and `<br>`; `splitSentences` cuts at 。！？ and newlines (closing brackets stay with the sentence, a run over 500
  characters is cut at a 、), `sentenceAt` finds the one at the pointer, `pieceAt` the piece of its breakdown (`Piece.start` is in
  UTF-16 units, as the text). A sentence is used only when the breakdown returns it unchanged (it drops `[reading]` brackets and
  normalizes), so the offsets are right.
- **The card** is the video overlay's own `Popup` (`overlay/Overlay.tsx`: known mark, Save to…, the line's grammar), in a closed
  shadow root on `<html>` with its CSS as an adopted stylesheet (`PagePopup.tsx`, `place.ts`: below the word, or above it), fed through
  `useOverlay` as one cue, with a `setPlayer` whose `source()` is `site: 'web'`, `kind: 'web'`, the page's address (`sourceRefOf`:
  no fragment or credentials, percent-encoded to what `checkLine` accepts, at most 200 characters) as `videoId`, the title, the
  hostname as "show" (so "Save to…" remembers a choice per site and its list is "<site> · words"). Keys: `popupKey` (extracted
  from `overlay/keys.ts`: Esc, V, Shift+V, 1, 3), taken only while a card is open; `startKeys` is never started on a page. Shift in
  a text field is for capitals. The card closes on Esc, a click elsewhere, a scroll or a resize.
- **Underline this page** (`underline.ts`): the page's text (at most 150,000 characters, 4,000 sentences) is broken down in batches
  of 100, and the words are marked with `CSS.highlights` (`onigi-new`: solid indigo, `onigi-learning`: dotted amber, nothing for
  known), styled by a stylesheet adopted by the document; the hovered word has `onigi-hover`. A word marked known or saved in the
  card changes its underline at once. The comprehension figure ("72% known · 84% with learning", each dictionary word once) was shown by the removed toolbar popup; the underlines are now started and removed by the Alt+Shift+U command (`anypage/command.ts`) and
  "Remove underlines". It works on the current tab through `activeTab` even with the permission off (the toolbar click grants it).
- **What a page can see** (10.2, 10.3): only the learner's own input counts (`isTrusted`: a page can dispatch events, and 1 / 3 /
  V in a card write to their data); the card is in a closed shadow root. But `CSS.highlights` is the document's own registry,
  so a script of the page could read which of its words are underlined as new or learning while the learner has underlined it
  (not the words' dictionary data, nor anything about other pages). Accepted for a page the learner chose to underline; the Shift
  + hover mark (`onigi-hover`) is the same.
- Not in: pages' open shadow DOM and cross-origin frames' text beyond their own frame, reading `<ruby>` as hints for the furigana
  (the breakdown's own readings show), mining a whole sentence from a page (X; a page has no moment, so
  `mineId` would call every sentence of it the same), a recent-pages list.
- The e2e (`ONLY=anypage npm run e2e`, also the end of the full run) serves a Japanese article on 127.0.0.1 and runs the real
  bootstrap and script in Chrome: Shift + hover, the card, Esc, V + Enter saving a `web` line with this page as its source, the
  underline with the saved word dotted, the page's markup unchanged. It runs from a copy of the build whose manifest already has
  the optional permission, because Chrome's permission prompt can't be answered headless: **the prompt itself and the toolbar popup
  are not automated** (`docs/testing-checklist.md`).
- **On the phone** a `web` line reads "Title · Web page · 0:00" and has no link to the page (a small shared fix in
  `utils/savedLines.ts`: no time for `web` and `text`, and `savedLineUrl` returning an `http(s)` `sourceRef`; listed in
  work-plan.md, Next).

## V7: the text reader

An extension page, `reader/entrypoints/text/` (`text.html`, opened from Study's rail foot
"Text reader"); code in `reader/src/text/`.
- **It reuses V6.** `TextPage.tsx` draws the text as plain `<p>` paragraphs in a div it owns (text, never HTML), then runs the any-page code on
  that div: `mountCard()` (`anypage/card.tsx`, the card's shadow root, now shared with the content script), `startAnyPage(ctx, host, undefined,
  { click: true, commands: false, source })` and `underlinePage(host, root)` (V6's `startAnyPage` and `underlinePage` got those options; `createPageContext`
  from V3 runs the listeners). A **click** on a word opens its card (not when text is being selected); the card's keys are V6's.
- **Input**: a pasted text, or a `.txt` file chosen or dropped (up to 2 MB; `decodeSubtitleBytes` reads UTF-8, Shift_JIS, EUC-JP and UTF-16). `cleanText`
  normalizes line endings and NFC and cuts at 150,000 characters (the reader's page budget), saying so. A text with no Japanese is refused.
- **The share** shows at the top ("72% known · 84% with learning", each dictionary word once, as the page underline) and moves as words are marked known
  or saved in the card.
- **Recent** (`recent.ts`): the last 20 texts, with their text, title (first line, or the file name) and the share they had, in `chrome.storage.local`
  (`onigi-reader:text-recent`), PC-only: not in a backup, no sync (the open question's default). The id is a hash of the text, so reading the same text again
  is the same item. Leaving a text keeps its latest share.
- **Saved lines**: `source_kind 'text'`, the text's id as `sourceRef`, its title as `sourceTitle`, no show (so no per-text "<show> · words" list: Save to… offers My
  words and the lists). The phone shows "Title · Text · 0:00" (the same shared-code nicety as web lines, V6).
- Not in: editing a text, a furigana toggle on the text, paging a long book.
- The e2e (`ONLY=text npm run e2e`, also the end of the full run): paste, the share, the underlines, a click opening the card, V + Enter saving a `text` line,
  the Recent list with its share, reopening from it. **Not automated**: choosing or dropping a `.txt` file (`docs/testing-checklist.md`).

## V8: words looked up 3+ times

"Looked up 3+" in Study → Words, next to "Next to learn" (`reader/src/overlay/lookups.ts`, `study/words/nextWords.ts`).
- **The count** is made in the word popup itself (`Popup` in `overlay/Overlay.tsx`, an effect on the word shown), the one popup every
  surface shares, so a lookup on a video, a song, a local video, a web page or the text reader all count. Another word, or the same word
  opened again, is a lookup; the same word again **within a minute** (a hover passing back over it) is the same one (`LOOKUP_GAP_MS`).
  Only words count (not grammar pieces or names the dictionary doesn't have).
- **Stored** per word id as `{ n, at }` in `chrome.storage.local` (`onigi-reader:lookups`), PC-only (not in a backup, not synced: the
  open question's default), capped at 3,000 words (the least looked up, oldest go first). Writes in one page are queued so two quick
  lookups don't overwrite each other.
- **The list** (`loadLookedUpWords`): words looked up 3+ times (`LOOKUP_MIN`) that are **still new** (no card, not in My words, not marked
  known), most looked up first, with "×N" by the word and the same "Add the top 10 to My words" button as Next to learn. Saving or
  marking a word known takes it off the list; its count stays, so it is not a promise that the word is gone for good.
- Not in: a nudge on the video itself (a quiet "you've looked this up 3 times" in the popup), resetting a count, counts per source.
- Tests: `overlay/__tests__/lookups.test.ts` and, on the real database, `study/words/__tests__/nextWords.integration.test.ts`; the e2e
  (`ONLY=text npm run e2e`) checks that opening a card counts and that the list shows a word seeded with 3.

## V9: subtitles inside an MKV

Subtitles inside an `.mkv`: `reader/src/subtitles/mkv.ts` (pure over a `ByteSource`, so the tests need no browser), wired in
`overlay/subtitleFile.ts` (`loadMatroskaSubtitles`) and `player/controller.ts`.
- **The scan reads the structure, never the video.** Through `File.slice` it walks Segment → Info, Tracks, Clusters; a cluster's
  blocks are skipped by their sizes, and only the blocks of a readable subtitle track are read (a few bytes at each block's head,
  through a 4 KB window). Clusters are read six at a time, each through its own window. A file with no readable subtitle track
  stops at its Tracks element, so the video is never walked. A Segment or Cluster of unknown size (a live recording) and a file
  cut short are read as far as they go. Limits: 200,000 blocks, 256 KB a block, 32 MB for the track list.
- **Readable tracks**: `S_TEXT/UTF8` (read out as the text of an `.srt`), `S_TEXT/ASS` and `S_TEXT/SSA` (the track's CodecPrivate header
  plus a `Dialogue:` line per block, as an `.ass`), so V2's parsers, the ASS rules (signs and karaoke are still open: V1's real
  files) and everything after them are the same. Matroska's own **zlib compression** and **header stripping** of a track's blocks are
  undone. Not read: picture subtitles (PGS, VobSub: the message says so), `S_TEXT/WEBVTT`, bzip2 / LZO compression, encryption.
- **Which track**: by its labels (`trackScore`): language `jpn` / `ja` (or a name like 日本語 / Japanese) beats an unlabelled track,
  which is taken only if it really holds Japanese; other languages are never taken. A forced track or one named signs / songs
  loses to the full one, a default flag breaks ties, then the one with more Japanese lines. There is no track picker yet.
- **Where it is used**: in the local player an `.mkv` gets its subtitles after the episode's remembered file and a file beside it
  in its folder (`loadSubtitles`); on YouTube, Netflix and the rest the 鬼 menu's "Subtitle file…" takes an `.mkv` (or a drop on the
  video), so a local copy's track can be used on a streamed episode. The extracted text is kept for the episode like a given file
  (timing, the show's offset, "Use the site's subtitles"). The scan stops when the video changes.
- Messages when there is nothing: "no subtitle tracks inside it", "its subtitles are pictures (HDMV/PGS)…", "no Japanese subtitles
  inside it (it has: English)", each ending "Use a subtitle file (.srt, .ass) instead".
- Not in: a track picker (several Japanese tracks), WebVTT in MKV, and **speed on a real multi-GB file is not measured** (there is
  none in the repo: the unit tests use small files and count bytes read; the e2e makes an MKV from a 9 s clip). If a real episode
  scans slowly, raise the window or the parallelism in `mkv.ts` (`WINDOW`, `PARALLEL_CLUSTERS`).
- Tests: `subtitles/__tests__/mkv.test.ts` with the writer `mkvBuilder.ts` (cluster time, timecode scale, a line with no length,
  zlib and stripped blocks, track choice, no subtitles / pictures / no Japanese, unknown sizes, a truncated file, non-Matroska, and that
  the video's bytes are not read); the e2e (`ONLY=player npm run e2e`) turns its 9 s clip into an MKV with a Japanese text track
  appended and opens it through the real file chooser.

## V10: EPUB

EPUB in the text reader (`reader/src/text/zip.ts`, `epub.ts`, `TextPage.tsx`).
- **No new dependency.** Instead of fflate, `zip.ts` is a small ZIP reader over `Blob.slice` and the browser's own
  `DecompressionStream('deflate-raw')`: the central directory at the end, then only the entries asked for (stored or deflated). Refused with a
  message: encryption (DRM), ZIP64, other compression methods. An entry can't inflate past its declared size, and none over 20 MB is read.
  **V4 (Jimaku `.zip`) uses it too**, so no unzip dependency is needed; it reads one zip at a time from a `Blob`, which is what a
  downloaded file is.
- **`epub.ts`** (no DOM, so it runs in tests): `META-INF/container.xml` → the package file → manifest and spine → each chapter's XHTML
  as plain paragraphs (`htmlToText`: block elements break lines, source line breaks fold, scripts, styles and `<rt>` go). Covers and
  pages with no Japanese are left out; the title is the first heading or line. Limits: 500 chapters, about 3 million characters held.
- **Furigana are dropped, not kept as reading hints** (the plan said keep them): the text reader draws plain text, and a bracketed reading
  (猫[ねこ]) would show as characters in it and break the click targets. The base text stays whole for the breakdown. Hints would need the
  text reader to carry them beside the text: a separate change.
- **In the text reader**: "Open a .txt or .epub…" and a drop take an `.epub` (up to 200 MB: only the text is read). A book shows a chapter
  list; a chapter reads like a pasted text (own share known, own Recent entry, saved lines `text` with "Book · Chapter" as the title), with
  "Next chapter →" and "← Chapters". Opening a chapter from Recent doesn't know its book, so there is no Next chapter then.
- Not in: a table-of-contents (nav) titles (chapter titles come from headings), vertical writing, images, a book's progress, paging a long chapter
  (it is cut at the reader's 150,000 characters, and says so).
- Tests: `text/__tests__/epub.test.ts` (zips made by hand, stored and deflated; DRM and non-zip refused; spine order, %-escaped and `../`
  paths, ruby, entities); the e2e (`ONLY=text npm run e2e`) builds an EPUB and opens it through the real file chooser.

## V1: the Crunchyroll + Jimaku spike (S5), plan

With the learner present (Chrome, a Crunchyroll login, a Jimaku key; Opus 5.5 · high):
- Crunchyroll's `<video>`: in the page or the player's iframe, and which origin; full screen; the show, season and
  episode from the page; its own keys (so the overlay's avoid them).
- AniList: a season → its id. Jimaku: endpoints, auth with the learner's key, file lists, `.zip`; how far Jimaku files
  are off the stream.
- **First thing the real files must test: ASS karaoke** (V2's gotcha): run them through `parseSubtitleBytes`, look at
  the OP/ED lines, then add a rule and tests.
- Output: trimmed fixtures in `reader/src/sites/__tests__/fixtures/` (5–10 real Jimaku files covering the encodings and
  ASS features seen, the API responses, a Crunchyroll page-state snapshot; never whole episodes' subtitles), and the
  results written here and into pc-reader.md 6.6.

## V4: the Jimaku + AniList client, plan

After V1 (Sonnet 5.5 · high). From the show's title and episode number, Onigi Reader finds the show on AniList (public
API, no key), lists its Jimaku files, picks the file for this episode and offers it with one click.
- Fetched from the background, with host permissions for `jimaku.cc` and `graphql.anilist.co` only (pc-reader.md 10.1).
- The key in `chrome.storage.local`, set in Study → Settings, never in a backup, the PC file or a sync (a `secret` in the
  key registry, pc-reader.md 10.5).
- `.zip` through `reader/src/text/zip.ts` (V10; only `.srt` / `.vtt` / `.ass` entries read, paths ignored, 20 MB in
  all); then V2's decoder and parsers.
- A correctable match remembered per show: the Jimaku entry id goes into the show's `FileMemory` entry (add the field
  to `FileMemory` and `readFileMemory`).
- Tests on V1's saved responses.

## V5: the Crunchyroll adapter, plan

After V4 (Sonnet 5.5 · high). `reader/src/sites/crunchyroll/` and a content script in the player's frames: the clock,
the title and episode, the overlay, full screen, Crunchyroll's own English subtitles left on, `startWatchRecorder`,
Jimaku in a click, the next episode ready (its file and timing). A new adapter needs the page side's "send it again"
(V2's gotcha) and a `player()` with the clock loop (V3's). The manual checklist goes into `docs/testing-checklist.md`.
**Done when**: a Crunchyroll episode plays with a Jimaku file found in a click or two, and the next episode starts
with the right file and timing.

## V11s: the names dictionary, results

Spike of 9 November 2026 (JMnedict of that day, 743,690 entries). The prototype served names to the breakdown as
less-common words matched by spelling only; it was not committed.

**What the breakdown does with names today.** Nothing: there is no "name" piece (breakdown.md 2 had described one).
A name splits into single kanji, sometimes read as a rare word: 田|中|さん, 五|条 (すじ)|先生, 恵 (え)|子,
マイ|ケル. Only a ruby or bracket reading over it (`utils/readingHints.ts`) makes it one piece.

**Size.** JMnedict has no frequency data (its only priority tag, `spec1`, marks 7,305 companies and organizations),
so the filter can only be structural: people (`surname`, `given`, `fem`, `masc`, `person`) and optionally places
(`place`, `station`); a kanji spelling of 2–6 characters, all in Joyo + Jinmeiyo, or a katakana spelling; not
already a JMdict spelling; one row per spelling with its readings ranked (up to 4) and the types as bits.

| Set | Spellings | Size | Gzipped |
|---|---|---|---|
| All of JMnedict, a row per spelling and entry | 740,751 | 55.9 MB | 23.1 MB |
| People + places, filtered | 437,389 (21,699 katakana) | 15.2 MB | 5.2 MB |
| People only, filtered | 261,511 (6,744 katakana) | 8.3 MB | 3.0 MB |

The romaji (`trans_det`) adds about 3 MB to the people set and can come from the reading instead. For scale,
`dict.db` is 39 MB.

**Effect on `breakdown:eval`.** Almost none, because the Tanaka corpus has few names: 91–125 name pieces in the
2,957 held-out sentences, mostly トム, ジョン, メアリー. Counted as their own kind (left out of the eval like unknown
pieces) precision goes 82.7 → 83.0% (people) or 83.1% (people + places), and recall stays at 91.7% with complete
sentences at 55%. Counted as words they cost 0.2 points of precision, because the corpus indexes names only now and
then (トム yes, メアリー mostly not). On 24 spoken lines written for the spike (田中さん, 五条先生, 美咲ちゃん,
マイケルは…) the unknown pieces went from 8 to 0, and the name became one piece in 22 lines. The two misses were
both places that JMdict has as a word (新宿, see below).

**Two rules the prototype needed:**
- A katakana name matches only a whole katakana run. Without this rule, names were cut out of longer runs: マユ|コ,
  バ|ジル, ピ|レネ|ー.
- A name scores below a less-common word (破廉恥 must stay one word, not 破廉 + 恥).

**Readings are the weak part.** One spelling has many entries (佐藤: さとう, さどう, さいう, さいとう) and nothing
says which is usual. On a hand key of 55 common surnames and given names:

| Ranking | First right | In the first 3 |
|---|---|---|
| Entry count | 15 | — |
| Readable kanji by kanji (on, kun, nanori, rendaku), then entry count | 25 | — |
| Learned odds: how each kanji is read at the start, middle or end across all of JMnedict's people names, plus entry count | 34 (62%) | 52 (95%) |

So a name's furigana is a guess about 4 times in 10 (山田 やまた, 小林 おはやし, 洋子 ひろこ). A reading from the file
(a ruby or bracket hint) must always win. The furigana should be marked as a guess, the way a lone kanji's guessed
reading already is, and the popup should show up to 3 readings. 88% of spellings have one reading, but those are
the rare names; common ones have many.

**The design for V11** (the learner, 9 November 2026: PC only):
- **Where it lives:** a reader-only `names.db`, people only plus katakana names (8.3 MB). It is built by the ETL
  from the cached JMnedict into `reader/public/` and not committed: the reader is built on this PC, unlike the IPA.
  The worker ATTACHes it as `names` when it is present. That means no `SUPPORTED_DICTIONARY_SCHEMA` bump, no
  KanjiApp release and no git growth. The phone doesn't get names: its breakdown passes no names lookup.
- **The code:** a `name` piece in the shared `utils/sentence.ts`, with an optional names lookup passed to
  `breakDownSentence`. It scores below less-common words, and a katakana name needs a whole run. A name counts
  neither for nor against comprehension and is never a flashcard or a My words entry. It shows "name · surname",
  the guessed reading and up to two others.
- **Places** stay out for now (people only was the recommendation; the learner didn't choose): adding them takes the file to 15.2 MB and brings 浦和, 八重洲 and 金閣寺, but also odd matches
  (間欠泉 as a place). Names JMdict already has as a word (新宿, 山本, 千尋) stay out either way, unless a
  place may beat a less-common word.
- **Model:** Sonnet 5.5 · high, to this design; check `breakdown:eval` and the pinned splits. The spoken-line set
  above is worth pinning in `breakdown.integration.test.js` with names.

## V11 as built (9 November 2026)

To the design above, with these decisions:
- **Build:** `npm run names:build` (`scripts/etl/build-names-db.js`, `names.js`) downloads JMnedict to `.etl-cache/` when it is missing
  and writes `.etl-cache/names.db` (10.1 MB, 250,998 spellings: 240,892 kanji, 10,106 katakana; table `names(surface, readings JSON, kinds)`).
  `npm run copy:dict` in `reader/` copies it to `reader/public/` (gitignored, removed when it is not built). The worker
  attaches it as `names` (`prepareConnection`'s fifth argument). Nothing in KanjiApp attaches it, so the phone is unchanged.
- **Filter:** a spelling of 2-6 kanji, all in Joyo + Jinmeiyo (々 allowed), or a katakana spelling; people types only; not a
  JMdict spelling. Kanji spellings give way to *every* JMdict spelling (大寒 is a solar term, not a surname); katakana names
  only to the words in dict.db (JMdict has ジョン and ジョージ as words).
- **Readings:** ranked by entry count plus a per-kanji model of which kana a kanji takes at the start, middle or end of a name
  (expectation-maximisation over the ways to cut each reading): on the hand key of 50 common names the first reading is
  right 35 times, one of the first three 48. Then UniDic's person-name entries (the scratch file of `parser:load`, when it
  is there) put their cheapest reading first for 7,062 spellings, because their cost is how common the reading is: the
  hand key goes to 49 first, 50 in the first three (`npm run names:build` prints every miss; 陽菜 is read はるな, the key
  wants ひな). The furigana is a guess when a name has several readings (`nameReadingIsGuess`); a reading in the text
  (bracket or ruby) replaces the list with that one.
- **In the code:** a name is an `unknown` piece with a `name` field (`NameInfo`, `utils/sentence.ts`), not a new kind, so
  everything that treats an unknown piece as "not a dictionary word" still does (not for or against comprehension, never a
  card). `breakDownSentence` takes a sixth argument, a names lookup; `breakDownTexts` asks `services/db/names.ts`, which
  finds nothing when `names` is not attached. A name scores like a word of its length (`NAME_WEIGHT` 1): enough to beat
  two single-kanji words (花子, 洋子), not a dictionary word of the same spelling (there is none: those are filtered out).
  A katakana name must be a whole run of katakana. The overlay's popup, Study's pane and the sentence card say
  "name · surname" with up to two other readings (`utils/names.ts`).
- **Measured** (`NAMES=1 npm run breakdown:eval`, held-out): precision 82.7 → 83.1%, recall 91.8% unchanged, 89 name pieces
  (トム, ジョン, メアリー, 田中, 山田, 佐藤...). The reader runs names with the morphological analysis (`HYBRID=2.1.2 NAMES=1`):
  precision 85.4 → 85.5%, recall 92.6% unchanged; the spoken lines (`npm run parser:eval`, `.etl-cache/names-eval.txt`) come out the
  same with it on. Known misses: names that are uncommon words dict.db lacks (破廉恥 shows 破廉 as a
  surname), and the places JMdict has as words (新宿 splits as before).
- **Tests:** `names.integration.test.js` (spoken lines, skipped without `names.db`), `reader/src/db/__tests__/names.integration.test.ts`,
  `scripts/etl/__tests__/names.test.js`, `utils/__tests__/names.test.ts`; `npm run e2e` checks 田中 in Study.

## V12s: audio clips of saved lines, results

Spike of 9 November 2026, first part: measured in a headless, muted Chrome 156 on a generated speech-like signal
(gliding tones at syllable rate, no voice). The page called `captureStream()` on a `<video>` and recorded its audio
track alone with `MediaRecorder`. Nothing was committed. The second part needs the learner's Chrome (below).

**What works where:**

| Source | How it plays | `captureStream` |
|---|---|---|
| Local video (V3), the text reader's media | a file | works; the element keeps playing out loud |
| YouTube | Media Source Extensions | works on an MSE element in the test; real YouTube still to check |
| Netflix, Crunchyroll | Encrypted Media Extensions | refused as soon as MediaKeys are set: `NotSupportedError: Stream capture not supported with EME` |

On EME sites the only way left is `chrome.tabCapture`: the tab's whole sound, through the offscreen document
(`getMediaStreamId`, then `getUserMedia`). The permission was added on 9 November 2026 (the learner's choice;
pc-reader.md 10.1). Two things are untested: whether Widevine's audio reaches the capture at all, and when Chrome
gives a stream id. In Manifest V3 it needs the extension invoked on the tab (the toolbar button or a keyboard
command), and a click inside the overlay may not count.

**Size** of a recorded line:

| Format | Rate | A 4-second line |
|---|---|---|
| WebM / Opus | 24 kbit/s | 11 KB |
| WebM / Opus | 32 kbit/s | 16 KB (about 4 KB a second) |
| WebM / Opus | 48 kbit/s | 25 KB |
| MP4 / AAC or Opus | the rate is ignored (about 100 kbit/s) | 50 KB |

1,000 saved lines are about 16 MB in Opus at 32 kbit/s. Chrome can't record Ogg. iOS can't play WebM, so a clip for
the phone would be MP4 at 50 KB a line, or AAC encoded with WebCodecs at a chosen rate, which is more code.

**Timing:** recording happens in real time, so a clip has to be made while the line plays. A recorder started and
stopped on a line's times gave its length to within 40 ms (1.5, 2.5 and 3.5 s lines). The very first recording of
a page lost its first 0.4 s, so the capture should start when the overlay does, and each clip should begin a little
before its line.

**The design for V12** (the learner, 9 November 2026: PC only, `tabCapture` on Netflix and Crunchyroll):
- **Record each line as it plays.** Open the capture stream when the overlay starts: `captureStream()` on YouTube
  and local video, `tabCapture` in the offscreen document on Netflix and Crunchyroll (the tab's sound, so the
  overlay must stay silent while it records; if Chrome wants the extension invoked first, a one-press "Record lines"
  on the toolbar button or a command).
  For each line, record from the end of the line before until 300 ms after this line ends, and keep the offset
  where the line starts. Keep the last 10 clips in memory. Mining a line that has a clip (＋, X, Save to…) keeps
  the clip; the others are thrown away.
- **No clip** when the line was paused, seeked or played at another speed while it was recording, during a YouTube
  ad, or for a line mined from the transcript that never played. A "record this line" action, which plays the line
  again, can come later.
- **Where clips live: on the PC only** (decided). They go in OPFS (a `clips/` folder, one file per `savedLineKey`, listed in
  `reader/src/data/pcStorage.ts`), go into the daily backup folder copy, and stay out of the KanjiApp backup, the
  link and sync. The backup format and the phone are unchanged.
- **Playing a clip:** ▶ on the saved line in Study and in the overlay's saved lines.
- **Model:** Sonnet 5.5 · high, after the checks below.

**Still to check, in the learner's Chrome** (about 10 minutes, the extension active; sound can stay off, since
the clip's size and length are read from the page):
1. YouTube: `captureStream()` on the real player from the content script; whether the stream survives a quality
   change or an ad (YouTube swaps the source buffer).
2. Netflix: confirm the EME error. Then, with `tabCapture`: does a stream id come without a toolbar press, does
   the recording have the show's sound, and what is the clip's size.

## V13s: the spike, plan

- **V13s, a Firefox build** (Opus 5.5 · medium): there is no `chrome.offscreen`, so where the database worker lives
  (the background page), OPFS sahpool in a Firefox worker, MAIN-world scripts, `wxt -b firefox`.

## Open questions

- **Lookup counts (V8) and the text reader's recent items (V7):** PC-only in `chrome.storage.local` (the default, no
  backup version bump), or synced with KanjiApp?
- **Crunchyroll moment link on the phone** (`crunchyroll.com/watch/<id>`): a small change on `main` if wanted.
