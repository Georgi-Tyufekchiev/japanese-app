# Onigi Reader: more sources

Where Onigi Reader gets its Japanese besides YouTube's, Netflix's and Apple Music's own tracks: subtitle files, local
video, any web page, pasted texts and books, and people's names in the breakdown. The design rules are in
`docs/pc-reader.md` (4.1, 6.5, 6.6, 10.1–10.5). This file is the spec of each source as built.

The sources still to come are designed in `docs/later.md` 5: audio clips on Netflix and Crunchyroll (the rest of V12), a
Firefox build (V13s), and Crunchyroll with Jimaku (V1, V4, V5). Prime Video and Disney+ were dropped by the learner.

`SavedLineSource` has `crunchyroll`, `file`, `web` and `text`, and the phone names them, so a new source needs no
KanjiApp release. Every new site adapter calls `startWatchRecorder(ctx)`, so Stats counts its minutes.

| Step | What |
|---|---|
| V2 | Subtitle files on every site |
| V3 | The local video page |
| V6 | Any page: Shift + hover and "Underline this page" |
| V7 | The text reader |
| V8 | Words looked up 3+ times |
| V9 | Subtitles inside an MKV |
| V10 | EPUB in the text reader |
| V11 | People's names in the breakdown (PC only) |
| V12 | Audio clips of saved lines (PC only; YouTube and the local video) |

## V2: subtitle files on every site

**Parsing.** This code is pure, in `reader/src/subtitles/` (tests in `__tests__/file.test.ts`).
- **`decode.ts`** turns bytes into text, in this order:
  1. a BOM decides;
  2. strict UTF-8;
  3. UTF-16, told by its zero bytes;
  4. UTF-8 again if only a stray byte or two is wrong (0.5% of the text);
  5. whichever of Shift_JIS and EUC-JP scores more Japanese.

  A file over 8 MB is refused.
- **The parsers**:
  - `srt.ts` and `vtt.ts` share `parseTimedBlocks` (`common.ts`). A timing line starts a cue, and a blank line ends it.
  - `ass.ts` reads the text from the column the `Format:` line names. Override tags, comments, vector drawings (`\p1`)
    and lines with no Japanese are dropped.
  - `file.ts` picks the parser from the content (`sniffFormat`), not the file name.
  - `finishCues` sorts the cues, fixes an end before its start, and merges the same text shown twice at once.
- **`shiftCues`** (`timing.ts`) applies the timing correction **to the cues themselves**. The line on screen, A/S/D, the
  transcript, saved lines and the English alignment all see the corrected times; the file's own times are kept as `base`.
- **`fileMemory.ts`** remembers two things:
  - per **episode** (`ep:<site>:<video id>`): the file's name and timing, with its text under its own key
    (`onigi-reader:file-text:<entry key>`);
  - per **show** (`show:<site>:<show>`; Netflix, Crunchyroll and local files): the timing last used, so the next
    episode starts with it.

  It uses the songs' own list code (`lyrics/memory.ts`, `lyrics/memoryStore.ts`). Limits: timing ±10 minutes, 1.5 M
  characters of text, 60 entries (least recently used goes first). Timing changes are written 0.4 s after the last key.

**In the overlay** (`reader/src/overlay/subtitleFile.ts`, `startSubtitleFiles(ctx, { video, hideNative, restore })`):
- **Load a file**: drop a `.srt` / `.vtt` / `.ass` / `.ssa` on the video, or use **Subtitle file…** in the 鬼 menu. Any
  file dropped over the video is taken, so a slip never navigates away. This doesn't work while a song's lyrics show.
- **Timing keys**: `[` `]` move the timing 0.1 s (Shift: 1 s). The 鬼 menu has them as buttons, plus "Use the site's
  subtitles again". In the transcript, each line's **⏱** sets "this line starts now".
- **The file replaces the site's track** for that video (`siteTrackWanted()`). A video opened again gets its remembered
  file by itself (`restoreRemembered`), and Netflix titles with picture subtitles can be read from a file.

**Gotchas**
- **ASS karaoke is untested on real files.** The parser drops only drawings and lines with no Japanese, so
  per-syllable karaoke lines in an OP or ED would each become a cue. The first real Jimaku files (V1) go through
  `parseSubtitleBytes` before a rule is added.
- **"Use the site's subtitles again"** restarts the video's flow, which works because the page sides send what they sent
  again (YouTube's `hello`, Netflix's `japanese`). A new site adapter needs the same.
- **Only the first file of a drop** is used. A dropped `.mkv` on a site's video is read for its subtitles (V9).

## V3: the local video page

`reader/entrypoints/player/` (`player.html`, opened from Study's rail foot, "Local video"); the code is in
`reader/src/player/`.
- **`filename.ts`** (pure, tested):
  - `describeFile` reads the show, season and episode from names like `[Group] Show - 03 [1080p].mkv`,
    `Show.S01E03.mkv` and `Show 第3話.mp4`.
  - `neighbour` finds the next and previous episode within the show.
  - `siblingSubtitle` finds a subtitle file beside the video: `ja` wins, then ASS over SRT.
- **`folders.ts`**: File System Access folder handles in IndexedDB (six folders, and the file played last). Permission
  is asked again on a click.
- **`controller.ts`**:
  - `openVideo`: opens the file, then its subtitles (the remembered file, else the one beside it).
  - The next episode and the codec notices.
  - `startPlayer`: `setPlayer` with `site: 'file'` (so the subtitle memory, Stats minutes and saved lines work as on the
    sites), `startKeys`, `startWatchRecorder`, `startSubtitleFiles`, and the clock loop that sets the line on screen.
- **`PlayerPage.tsx`**:
  - The start screen: drop, Open a video, Open a folder, and the folders opened before.
  - The picture with the overlay's line over it, a control bar, the transcript beside it, an episode list, and "Next
    episode" when one ends.
  - Keys: Space / K, ← → (5 s, Shift 30 s), ↑ ↓, M, F, N, P.
- **`overlay/context.ts`** (`createPageContext`) lets an extension page run the overlay's keys, watch recorder and file
  drop.
- **Always dark**, like any video page (`data-onigi-dark`). The colours come from `OVERLAY_COLORS` through
  `npm run theme`.
- **Not in**: click to pause, remembering the position in a video, reading folders recursively.
- **Gotcha**: a new page that runs the overlay's keys needs a `player()` and the clock loop that sets `useOverlay`'s
  `index`. Without the loop, nothing shows.

## V6: any page

The code is in `reader/src/anypage/`; the scripts are `reader/entrypoints/bootstrap.content.ts` and
`anypage.content/`.
- **Permission** (`registration.ts`):
  - `scripting` and `activeTab` are in the manifest, and `https://*/*` and `http://*/*` are **optional** host
    permissions.
  - Study → Settings → Any web page has a switch that asks for them and removes them.
  - The background keeps the registration right at every start and on `permissions.onAdded` / `onRemoved`
    (`watchAnyPage`). It covers every page and frame except YouTube, Netflix and Apple Music.
  - Pages that were already open need a reload.
- **Two scripts, both `registration: 'runtime'` with no `matches`.** WXT would turn `matches` into host permissions, so
  `manifest.test.ts` guards it.
  - `bootstrap` (4 KB) notes the pointer and Shift. On the first Shift outside a text field, it asks the background to
    load `anypage` (355 KB) into that frame.
  - `injectAnyPage` first checks that the frame doesn't have it already.
- **Under the pointer** (`dom.ts`, `text.ts`):
  - `caretPositionFromPoint` gives the place, which counts only when a Japanese character's own box holds the pointer.
  - The text is the nearest block's, skipping `rt` / `rp`, scripts, fields, hidden and editable elements.
  - `splitSentences` cuts at 。！？ and newlines (a run over 500 characters is cut at a 、). `sentenceAt` and `pieceAt`
    find the sentence and the piece.
  - A sentence is used only when the breakdown returns it unchanged, so the offsets are right.
- **The card** is the video overlay's own `Popup`, in a closed shadow root on `<html>` (`PagePopup.tsx`, `place.ts`).
  - Its source is `site: 'web'`, with the page's address as `videoId` (`sourceRefOf`: no fragment or credentials, at
    most 200 characters) and the hostname as the show, so Save to… offers a "<site> · words" list.
  - Keys: `popupKey` (Esc, V, Shift+V, 1, 3), only while a card is open.
  - The card closes on Esc, a click elsewhere, a scroll or a resize.
- **Underline this page** (`underline.ts`, the Alt+Shift+U command, `anypage/command.ts`):
  - The page's text (at most 150,000 characters, 4,000 sentences) is broken down in batches of 100.
  - Words are marked with `CSS.highlights`: `onigi-new` solid indigo, `onigi-learning` dotted amber, and nothing for
    known words. The page's DOM is never changed.
  - A word marked or saved in the card changes its underline at once.
  - It works on the current tab through `activeTab` even with the permission off.
- **What a page can see** (10.2, 10.3):
  - Only the learner's own input counts (`isTrusted`).
  - A page's script could read which of its own words are underlined as new or learning, because `CSS.highlights` is the
    document's registry. That is accepted for a page the learner chose to underline.
- **Not in**: open shadow DOM, the text of cross-origin frames, a page's `<ruby>` as reading hints, mining a whole
  sentence from a page, a recent-pages list.

## V7: the text reader

`reader/entrypoints/text/` (`text.html`, from Study's rail foot "Text reader"); code in `reader/src/text/`.
- **It reuses V6.** `TextPage.tsx` draws the text as plain `<p>` paragraphs (text, never HTML), then runs the any-page
  code on them: `mountCard()`, `startAnyPage(ctx, host, undefined, { click: true, commands: false, source })` and
  `underlinePage(host, root)`. A click on a word opens its card.
- **Input**: a pasted text, or a `.txt` file chosen or dropped.
  - Up to 2 MB, read with `decodeSubtitleBytes`.
  - `cleanText` normalizes line endings and NFC, and cuts the text at 150,000 characters (saying so).
  - A text with no Japanese is refused.
- **The share**: "72% known · 84% with learning" at the top, counting each dictionary word once. It moves as words are
  marked.
- **Recent** (`recent.ts`): the last 20 texts with their share, in `chrome.storage.local` (`onigi-reader:text-recent`).
  - PC only: not backed up or synced.
  - The id is a hash of the text, so the same text is the same item.
- **Saved lines**: `source_kind 'text'`, with the text's id as `sourceRef` and its title as `sourceTitle`.
- **Not in**: editing a text, a furigana toggle, paging a long text.

## V8: words looked up 3+ times

"Looked up 3+" in Study → Words, next to "Next to learn" (`reader/src/overlay/lookups.ts`, `study/words/nextWords.ts`).
- **Counting**: the count is made in the one word popup every surface shares (`Popup`, `overlay/Overlay.tsx`).
  - The same word again within a minute is the same lookup (`LOOKUP_GAP_MS`).
  - Only dictionary words count.
- **Storage**: `{ n, at }` per word id in `chrome.storage.local` (`onigi-reader:lookups`).
  - PC only: not backed up or synced.
  - At most 3,000 words; the least looked up and oldest go first.
  - Writes are queued.
- **The list** (`loadLookedUpWords`): words looked up 3+ times (`LOOKUP_MIN`) that are still new (no card, not in My
  words, not marked known), most looked up first, with "Add the top 10 to My words".
  - Saving a word or marking it known takes it off the list; its count stays.
- **Tests**: `overlay/__tests__/lookups.test.ts` and `study/words/__tests__/nextWords.integration.test.ts`.

## V9: subtitles inside an MKV

`reader/src/subtitles/mkv.ts`, pure over a `ByteSource`; wired in `overlay/subtitleFile.ts` (`loadMatroskaSubtitles`) and
`player/controller.ts`.
- **The scan reads the structure, never the video.**
  - Through `File.slice` it walks Segment → Info, Tracks, Clusters, skipping a cluster's blocks by their sizes.
  - It reads only the heads of a subtitle track's blocks (a 4 KB window, six clusters at a time).
  - A file with no readable subtitle track stops at Tracks.
  - Unknown sizes and cut-short files are read as far as they go.
  - Limits: 200,000 blocks, 256 KB a block, 32 MB for the track list.
- **Readable tracks**:
  - `S_TEXT/UTF8` is read as an `.srt`; `S_TEXT/ASS` and `S_TEXT/SSA` as an `.ass` (CodecPrivate plus a `Dialogue:`
    line per block).
  - zlib compression and header stripping are undone.
  - Not read: picture subtitles (PGS, VobSub), WebVTT, bzip2 / LZO, encryption.
- **Which track** (`trackScore`): a track labelled `jpn` / `ja` / 日本語 beats an unlabelled one, which is taken only if
  it really holds Japanese. A forced or signs/songs track loses to the full one, and ties go to the default flag, then to
  more Japanese lines.
- **Where it is used**: the local player, after a remembered file and a file beside the video. On the sites, "Subtitle
  file…" and a drop both take an `.mkv`.
- **When there is nothing to read**, the message says why ("no subtitle tracks inside it", "its subtitles are pictures
  (HDMV/PGS)", "no Japanese subtitles inside it (it has: English)") and suggests a subtitle file.
- **Not in**: a track picker, WebVTT in MKV.
- **Not measured**: the speed on a real multi-GB file. If it is slow, raise `WINDOW` or `PARALLEL_CLUSTERS`.
- **Tests**: `subtitles/__tests__/mkv.test.ts` with the writer `mkvBuilder.ts`, which also checks that the video's bytes
  are not read.

## V10: EPUB

EPUB in the text reader (`reader/src/text/zip.ts`, `epub.ts`, `TextPage.tsx`).
- **No new dependency.**
  - `zip.ts` is a small ZIP reader over `Blob.slice` and `DecompressionStream('deflate-raw')`: the central directory
    first, then only the entries asked for.
  - It refuses encryption (DRM), ZIP64 and other compression methods, and reads no entry over 20 MB.
  - V4's Jimaku `.zip` will use it too.
- **`epub.ts`** (no DOM): `container.xml` → the package file → manifest and spine → each chapter's XHTML as plain
  paragraphs (`htmlToText`). Covers and pages with no Japanese are left out. Limits: 500 chapters, about 3 million
  characters.
- **Furigana are dropped**: the text reader draws plain text, and a bracketed reading would break the click targets.
- **In the text reader**:
  - "Open a .txt or .epub…" and a drop take an `.epub` up to 200 MB.
  - A book shows a chapter list, and each chapter reads like a pasted text: its own share, its own Recent entry, and
    saved lines titled "Book · Chapter".
  - "Next chapter →" and "← Chapters" move around the book. A chapter opened from Recent has no Next chapter.
- **Not in**: navigation titles, vertical writing, images, a book's progress.

## V11: people's names (PC only)

JMnedict's people names in the breakdown, from a reader-only `names.db`. The phone is unchanged: its breakdown passes
no names lookup. No dictionary schema bump, no KanjiApp release, and nothing in git.

- **Build**:
  - `npm run names:build` (`scripts/etl/build-names-db.js`, `names.js`) downloads JMnedict to `.etl-cache/` and writes
    `.etl-cache/names.db` (about 10 MB, 250,998 spellings; table `names(surface, readings JSON, kinds)`).
  - `npm run copy:dict` in `reader/` copies it to `reader/public/` (gitignored).
  - The worker attaches it as `names`.
- **Filter**:
  - People types only. Places stay out: they double the size and bring odd matches.
  - A spelling of 2–6 kanji, all Jōyō or Jinmeiyō (々 allowed), or a katakana spelling.
  - Kanji spellings give way to every JMdict spelling (大寒 is a solar term); katakana names only to the words in dict.db.
- **Readings**: JMnedict has no frequency data, so readings are ranked by entry count plus a per-kanji model of which
  kana a kanji takes at the start, middle or end of a name (expectation-maximisation).
  - UniDic's person-name entries (the scratch file of `parser:load`, when present) put their cheapest reading first.
  - On a hand key of 50 common names: 49 right first, all 50 in the first three. `names:build` prints every miss.
  - When a name has several readings, the furigana is marked as a guess (`nameReadingIsGuess`). A reading in the text
    (bracket or ruby) wins.
- **In the code**:
  - A name is an `unknown` piece with a `name` field (`NameInfo`, `utils/sentence.ts`), so it counts neither for nor
    against comprehension and is never a card.
  - `breakDownSentence` takes the names lookup as its sixth argument. `breakDownTexts` asks `services/db/names.ts`,
    which finds nothing when `names` isn't attached.
  - A name scores like a word of its length (`NAME_WEIGHT` 1). A katakana name must be a whole katakana run (else
    マユ|コ).
  - The popup, Study's pane and the card say "name · surname" with up to two other readings (`utils/names.ts`).
- **Measured** (`NAMES=1 npm run breakdown:eval`):
  - Precision 82.7 → 83.1%, recall unchanged. The Tanaka corpus has few names (89 name pieces).
  - With the analysis (`HYBRID=2.1.2 NAMES=1`), precision 85.4 → 85.5%.
  - Known misses: uncommon words dict.db lacks (破廉恥 shows 破廉 as a surname), and places JMdict has as words (新宿).
- **Tests**: `names.integration.test.js` (skipped without `names.db`), `reader/src/db/__tests__/names.integration.test.ts`,
  `scripts/etl/__tests__/names.test.js`, `utils/__tests__/names.test.ts`. The e2e checks 田中 in Study.

## V12: audio clips of saved lines (PC only)

The sound of a saved line, as it was in the video, with ▶ to play it. PC only: a clip is a file in the extension, never
in the KanjiApp backup, the link or a sync, so the phone is unchanged. Built for sources whose `<video>` can be captured
(`captureStream()`): YouTube and the local video page. Netflix and Crunchyroll (encrypted video) wait for
`tabCapture` (`docs/later.md` 5.1).

- **Recording** (`reader/src/clips/recorder.ts`, started by each site's content script beside `startWatchRecorder`; the
  rules are pure in `plan.ts`, tested in `__tests__/plan.test.ts`):
  - The sound comes from the page's own `<video>` (`captureStream()` audio tracks), so the overlay stays silent and the
    video keeps playing out loud. A `MediaRecorder` makes WebM / Opus at 32 kbit/s (about 4 KB a second).
  - A line is recorded from the end of the line before (at most 800 ms and at least 100 ms before this one starts) to
    300 ms after it ends, in real time; windows overlap, so two recordings can run together. A recording starts only at
    the start of its window, so a clip never begins half way into a line. Lines of a window longer than 20 s have none.
  - Thrown away when, meanwhile, the video is seeked (the video's clock leaves the wall clock by 350 ms), played at
    another speed, or showing an ad (`#movie_player.ad-showing`). A line that never played has no clip.
  - A pause (a word looked up, which pauses the video; auto-pause; buffering) holds the recording
    (`MediaRecorder.pause`) and it goes on when the video plays on from there; a seek during the pause throws it away.
    A pause after the line was said (auto-pause at its end) finishes it at once. Until 20 November 2026 a pause threw
    the recording away, so a line saved from a word's popup almost never had a clip.
  - A song's lines are timed on the lyrics' clock, the video's time less the song's timing correction (`lyricsTime`);
    until 20 November 2026 the recorder used the video's own, so a song whose lyrics had been moved got the line before.
  - The last 10 clips wait in memory (`ClipRing`); the ring is cleared when the video or the track changes. A clip
    over 300 KB is dropped.
  - A video that refuses capture (it throws) is not asked again; the recorder stays quiet on it.
- **Keeping**: a line saved on its own (＋ or X, `mine.ts`) or with a word (`save.ts`, "keep its line") calls `keepClip`.
  The clip in the ring is sent to the store; a line still being recorded is kept when its recording ends (so X pressed
  while the line plays works, as long as the video isn't paused after). The `api` level's `saveClip` checks that the
  saved line exists and that the bytes are WebM before writing. Undo and `deleteLine` delete the clip with the line.
- **Store** (`clipStore.ts`): OPFS `clips/<hash>.webm`, the name a hash of `savedLineKey` (two FNV-1a hashes, 16 hex
  digits; keys are too long and too odd for file names). Listed in `pcStorage.ts` (area `opfs`, kind `recording`).
  Deleting a saved line in Study deletes its clip; opening Mined lines removes the clips of lines a sync deleted (a clip
  under an hour old is left).
- **Playing** (`clipPlayer.ts`): decoded and played through Web Audio, one clip at a time, so a site's content security
  policy cannot stop it. The capture is taken before the site's volume slider, so each clip plays at one moderate
  level (`level.ts`: the louder half's loudness brought to a set level, peaks capped). Slower speeds (0.75×, 0.5×) keep the voice's pitch: a WSOLA time-stretch of the decoded
  sound (`stretch.ts`, tested in `stretch.test.ts`), since Web Audio's `playbackRate` would lower it. The speed is
  one choice for this PC, `onigi-reader:clip-speed` (`speed.ts`, a preference in the PC file), set by the button beside
  ▶ in the Mined line's pane and used by every ▶. ▶ is in Study only (the learner's choice, 20 November 2026: on the video
  the line is right there): `ui/ClipButton.tsx` (Mined lines, the chosen line's pane, a word's saved lines),
  shown only for a line with a clip. The `api` level's `getClip` stays, unused since the overlay's ▶ went.
- **Backup folder**: the daily copy also puts each clip once in a `clips` folder there (`clipFolder.ts`).
- **Setting**: Study → Settings → Audio clips, `onigi-reader:clips` (a boolean preference, on at first, in the PC file).
- **Tests**: `plan.test.ts` (windows, the rules above, the ring), `clipStore.test.ts` (names, store, pruning, WebM check,
  base64), `clipFolder.test.ts`, `api.test.ts` (`saveClip` / `getClip` are checked), `pcStorage.test.ts`. Nothing in
  them runs a real video: recording on YouTube and the file page is for the learner to try in Chrome.
