# Onigi Reader: more sources (track V)

Plan written 8 November 2026. The design is in `docs/pc-reader.md` (4.1, 4.4, 4.8, 6.5, 6.6, 10.1–10.5, §12); this file
holds the steps, the decisions the builders still need, and each step's handoff. Everything is reader-only (branch
`reader`, `C:\japanese-app`), apart from the names dictionary (V11s), so the steps run one after another, never in
parallel. `SavedLineSource` already has `crunchyroll`, `file`, `web` and `text`, and the phone names them, so no KanjiApp
release is needed for any source.

## Order

The learner's order (8 November 2026): **V2 → V3** (subtitle files and local video: one release), **V6 → V7** (any page
and the text reader: the next), then V8, V9, V10 and the spikes V11s–V13s one at a time, and **V1 last for now**, then
V4 and V5, which need it. Phase 6's done-when (a Crunchyroll episode with a Jimaku file) waits for V1, V4 and V5; until
then a subtitle file comes from disk. Prime Video and Disney+ are dropped (the learner, 8 November 2026).

| Step | What | Model · effort | Status |
|---|---|---|---|
| V2 | Subtitle files on every site: decoding, SRT/VTT/ASS parsers, drop or choose, timing keys, "this line starts now", memory | Sonnet 5.5 · high | **built** 8 November 2026 |
| V3 | The local video player page (`reader/entrypoints/player/`): file or folder, show and episode from the file name, next episode, codec message, `startWatchRecorder`, `source_kind 'file'`, e2e with a small webm + `.srt` | Sonnet 5.5 · high | **built** 8 November 2026 |
| V6 | Any page (Phase 9): Shift + hover popup and "Underline this page", to the decisions below | Sonnet 5.5 · high | **built** 8 November 2026 |
| V7 | The text reader: paste or `.txt`, underlines, popup, comprehension %, recent items, `source_kind 'text'` | Sonnet 5.5 · medium | **built** 8 November 2026 |
| V8 | "Words I've looked up 3+ times": a popup-open tally in `chrome.storage.local` (like `overlay/wordTally.ts`), a filter in Study → Words | Sonnet 5.5 · medium | **built** 8 November 2026 |
| V9 | MKV subtitles: an EBML scanner over `File.slice` for `S_TEXT/UTF8` and `S_TEXT/ASS`, feeding V2's parsers in V3's player | Sonnet 5.5 · high | **built** 8 November 2026 |
| V10 | EPUB: a small ZIP reader (no fflate) + OPF spine + XHTML, into V7's reader | Sonnet 5.5 · medium | **built** 8 November 2026 |
| V11s | Spike: the names dictionary. JMnedict's size after filtering; in `dict.db` (main, `SUPPORTED_DICTIONARY_SCHEMA` bump, a KanjiApp rebuild) or a reader-only `names.db`; effect on `breakdown:eval` | Opus 5.5 · high | |
| V12s | Spike: audio clips. `captureStream` on YouTube and local files (expected blocked by Widevine on Netflix and Crunchyroll), a clip's size, where clips live | Opus 5.5 · medium | |
| V13s | Spike: a Firefox build. No `chrome.offscreen`: where the database worker lives (the background page), OPFS sahpool in a Firefox worker, MAIN-world scripts, `wxt -b firefox` | Opus 5.5 · medium | |
| V1 | Spike S5 (pc-reader.md §12), with the learner present: Crunchyroll's `<video>` (page or iframe, which origin), full screen, show/season/episode, its keys; AniList season → id; Jimaku endpoints, auth, file lists, `.zip`; how far Jimaku files are off. Output: trimmed fixtures in `reader/src/sites/__tests__/fixtures/` (5–10 real Jimaku files covering the encodings and ASS features seen, the API responses, a Crunchyroll page-state snapshot) and results written into pc-reader.md 4.4 / 6.6 / §12 | Opus 5.5 · high | last; needs Chrome, a Crunchyroll login and a Jimaku key |
| V4 | Jimaku + AniList client: fetched from the background (host permissions for jimaku.cc and graphql.anilist.co only), the key in `chrome.storage.local` set in Study → Settings and never in a backup (10.5), fflate for `.zip`, search → entry → this episode's file → V2's decoder, a correctable match remembered per show. Tests on V1's saved responses | Sonnet 5.5 · high | after V1 |
| V5 | Crunchyroll adapter (`reader/src/sites/crunchyroll/` + a content script in the player's frames): clock, title/episode, overlay, full screen, Crunchyroll's English stays on, `startWatchRecorder`, Jimaku in a click, the next episode ready; the manual checklist in `docs/testing-checklist.md`. Phase 6 done-when | Sonnet 5.5 · high | after V4 |

Every step that touches a site: the session prompt carries "If you need chrome tell me before so i can activate the
extension. Please skip the audio tests where a voice reads words…" (`scripts/sessions.psd1`).

## V2: what was built (8 November 2026)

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

Checked: reader tests, `reader:typecheck`, `reader:lint`, `npm run build`. (The player page, V3, is also under the e2e, which
exercises the same subtitle code on a real page.) **Not checked by hand**: the drop, the keys and
the menu on a real YouTube/Netflix page (the e2e only covers Study, and `wxt` content scripts can't be driven there without a
login); the list is in `docs/testing-checklist.md`. Until the learner runs it, treat the overlay side as unverified.

**Gotchas for the next steps**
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

## V3: what was built (8 November 2026)

The page `reader/entrypoints/player/` (`player.html`, opened from the toolbar popup's "Watch a video file" and Study's rail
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

**Gotchas for later steps**
- V9 (MKV subtitles) reads the file the page already has (`openVideo`'s `File`): hand its cues to `parseSubtitleText`'s parsers and
  to `overlay/subtitleFile.ts` (`show` is private: add an exported entry that takes text, as `loadSubtitleFile` does for a `File`).
- A new site or page that runs the overlay's keys needs a `player()` (`setPlayer`) and the clock loop that sets `useOverlay`'s
  `index` (YouTube and Netflix do it in their `follow`, the player in `startPlayer`); forgetting the loop shows nothing.
- The page is always dark, on purpose, like any video page (`data-onigi-dark` on `<html>`, which the overlay's CSS reads as it reads YouTube's dark mode). Its colours are the dark palette and `OVERLAY_COLORS` (`constants/colors.ts`), written as CSS variables to `src/ui/overlay-theme.css` by `npm run theme` and imported first by every content script and by this page; no hex values are copied into the overlay's CSS.

## V6: what was built (8 November 2026)

Code in `reader/src/anypage/`, the scripts in `reader/entrypoints/bootstrap.content.ts` and `anypage.content/`.
- **Permission** (`registration.ts`, `messages.ts`): `scripting` and `activeTab` in the manifest, `https://*/*` and
  `http://*/*` as **optional** host permissions. The toolbar popup's checkbox "Shift + hover on every page" asks for and removes
  them (`PopupSection.tsx`). The background keeps the registration right from `permissions.onAdded` / `onRemoved` and at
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
  card changes its underline at once. The toolbar popup shows "72% known · 84% with learning" (each dictionary word once) and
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
- **On the phone** a `web` line reads "Title · Web page · 0:00" and has no link to the page. A fix is small and in shared code
  (`utils/savedLines.ts`: no time for `web` and `text`, and `savedLineUrl` returning an `http(s)` `sourceRef`), so it goes on main; not
  done here (the reader's copy has the song link that main's lacks, so the two would conflict on the next merge). Say if you want it.

## V10: what was built (8 November 2026)

EPUB in the text reader (`reader/src/text/zip.ts`, `epub.ts`, `TextPage.tsx`).
- **No new dependency.** Instead of fflate, `zip.ts` is a small ZIP reader over `Blob.slice` and the browser's own
  `DecompressionStream('deflate-raw')`: the central directory at the end, then only the entries asked for (stored or deflated). Refused with a
  message: encryption (DRM), ZIP64, other compression methods. An entry can't inflate past its declared size, and none over 20 MB is read.
  **V4 (Jimaku `.zip`) can use it too** instead of adding fflate (then pc-reader.md 10.8's review has nothing to review); it reads one
  zip at a time from a `Blob`, which is what a downloaded file is.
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

## V9: what was built (8 November 2026)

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

## V8: what was built (8 November 2026)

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

## V7: what was built (8 November 2026)

An extension page, `reader/entrypoints/text/` (`text.html`, opened from the toolbar popup's "Read a text" and Study's rail foot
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

## Decisions for "any page" (V6), written before it was built

- An **optional** host permission asked for when the learner turns "any page" on, removable; adds `scripting` and
  `chrome.scripting.registerContentScripts` (pc-reader.md 10.1). Never `<all_urls>` up front.
- The content script uses the `api` level only (6.3, 10.3); page text is untrusted data (10.2).
- A tiny bootstrap on every page loads the popup bundle only on the first Shift, so the ~250 KB budget doesn't land on
  every page.
- Shift + hover finds the text with `caretPositionFromPoint`, skips `<rt>`, and takes the sentence around the cursor
  within its block (。！？ and newlines); the whole sentence is broken down and the piece under the cursor is picked (4.8).
- "Underline this page" uses the CSS Custom Highlight API (`CSS.highlights`) and never wraps or changes the page's DOM;
  the comprehension % shows in the toolbar popup.
- The popup sits in a closed shadow root, as on the video sites. Saved lines get `source_kind 'web'`, the URL as source.

## Done when

- V2 + V3: a local episode plays with a dropped file following it, the timing set by `[` `]` or "this line starts now",
  and a file dropped on the next episode of the show starts with that timing (the file itself is not carried over); a
  YouTube or Netflix video takes a dropped file the same way.
- V5 (Phase 6): a Crunchyroll episode plays with a Jimaku file found in a click or two, and the next episode starts with
  the right file and timing.
- V6 + V7: Shift + hover works on a news page; a pasted text shows its comprehension % and its saved lines reach the phone.

## Open questions (none changes the steps)

- **Audio clips (V12s):** kept on the PC only (OPFS), or sent to the phone (backups would grow)?
- **Lookup counts (V8) and the text reader's recent items (V7):** PC-only in `chrome.storage.local` (the default, no
  backup version bump), or synced with KanjiApp?
- **Crunchyroll moment link on the phone** (`crunchyroll.com/watch/<id>`): a small change on `main` if wanted.

## Releases

V2 + V3 take the next free number after Onigi Reader 0.5 (which waits for the daily puzzles D9); V6 + V7 the one after;
Crunchyroll + Jimaku (V1, V4, V5) last. Bump `reader/package.json` for each.
