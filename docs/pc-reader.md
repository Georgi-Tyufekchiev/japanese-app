# Onigi Reader

**Onigi Reader** is a separate PC app (a Chrome extension) for learning Japanese from video, songs and text,
in the spirit of [Kimchi Reader](https://kimchi-reader.app) (Korean):

- Japanese subtitles on YouTube and Netflix, and in local video files, become clickable, with furigana and a word
  popup. Songs get a lyrics panel beside the music video or in Apple Music.
- Words not known yet are underlined, and each video gets a comprehension %.
- Each line can be opened as a **sentence card**: translation, deconstruction, meaning, notes.
- Words and lines are saved, with one click, into the learner's study data.

It is its own app next to **KanjiApp** (the iPhone / iPad app), and it shares the learner's data with it. A word
saved while watching comes up as a flashcard on the phone, and a word known on the phone isn't underlined on
the PC. Onigi Reader also has **Study**, designed for the PC (not a copy of the phone screens), for flashcards,
words, kanji, lists and writing with the pen tablet.

This file describes the reader as built. The other sources (subtitle files, local video, any page, texts, EPUB, MKV,
names): `docs/pc-sources.md`. The breakdown and the sentence card, shared with KanjiApp: `docs/breakdown.md`. The design:
`docs/pc-redesign.md`. Designs not built yet (Crunchyroll with Jimaku, audio clips on Netflix, a Firefox build): `docs/later.md` 5.
What is next: `docs/work-plan.md`. Section numbers are kept stable (the code cites them), so a few numbers are unused.

---

## 1. Goals and non-goals

**Goals**

- Learn from real Japanese on the PC. The learner watches a show, clicks a word they don't know, and sees:
  - its dictionary form, reading, pitch and meaning
  - how it was conjugated
  - its kanji, and how well they write them
- Each line can be understood, not only looked up: a sentence card says what it means, how it is built and
  what to notice (breakdown.md 4).
- Words and lines picked in Onigi Reader reach KanjiApp. The learner chooses where each word goes: My words
  and/or a list (4.7). Saved lines become the examples on those words' flashcard backs.
- One idea of "known" everywhere: what KanjiApp knows (cards held 21+ days, words marked known) decides the
  underlines and comprehension %, and a word marked known in the reader is known on the phone.
- Free, offline and fast, like KanjiApp: no server and no paid services. The breakdown needs no AI; an optional
  AI runs on the PC itself and only translates (breakdown.md 5).

**Non-goals** (deliberately out)

- A phone version of the reader. KanjiApp stays the phone app, and Onigi Reader is for the PC.
- A content catalogue or "shows at your level" recommendations (needs a server and a catalogue). Comprehension %
  of what the learner opens is enough.
- The extension stores, accounts, payments. It's a personal tool, loaded unpacked in Chrome.
- Other browsers for now. Firefox would be a later build of the same code (WXT supports it).
- Anki export. KanjiApp has its own flashcards; revisit only if asked.
- Cloud or paid AI, and paid services of any kind.

---

## 2. Two apps, one learner

**Why Onigi Reader is separate.** Everything the reader needs on the video sites (overlay, popup, subtitle
adapters, transcript, the text scanner) is new code that only makes sense on a PC browser. Putting it into
KanjiApp would make KanjiApp's code and screens heavier for nothing on the phone. Onigi Reader therefore has its
own:

- **name and design**: its own icon, toolbar button and screens, designed for a PC: mouse, keyboard, pen tablet
  and a wide screen. It doesn't copy KanjiApp's phone screens. Where a PC can do something better (hover,
  shortcuts, several panes side by side, tables, drag and drop, a large canvas for the pen), Onigi Reader does
  it that way. What stays the same is what the learner's data means (7.1).
- **folder and build**: `reader/`, with its own `package.json`, bundler (WXT) and tests.
- **release cadence**: rebuilt any time on the PC. KanjiApp only changes when re-sideloaded.

**Why it isn't a second repo or a second set of data.** The reader's value comes from code and data that already
exist:

- the dictionary (`assets/dict.db`)
- the sentence breakdown and conjugation rules (`utils/sentence.ts`, `utils/deinflect.ts`)
- known words, My words and lists (`services/db/`)
- FSRS (`services/srs/`)

A second repo would copy that code, and the copies would drift apart. Separate data would mean "known" differs
between the apps. So both apps import the same files from the same repo, and the learner's data is linked between
them like the iPhone and iPad are (section 5).

**What KanjiApp itself gains** (small, and useful without the reader too):

- the **sentence card** on the breakdown screen (its code parts: deconstruction, forms in English, notes; breakdown.md 4)
- **Merge a file** (Settings → Sync & backups), next to Restore
- **saved lines** on word pages and flashcard backs, plus a Saved lines screen, each with its full sentence card
  (AI parts made on the PC)
- a **home Wi-Fi listener** for the reader, in the existing sync module

Nothing of the reader's UI, adapters or player ships in the iPhone app. Metro only bundles what `app/` imports.

**Staying light on the PC**:

- Content scripts load only on YouTube, Netflix and Crunchyroll, and on other pages only once the learner turns
  "any page" on (optional permission). The overlay bundle is kept under ~250 KB.
- The database worker starts at the first subtitle track and stops after 10 minutes idle. The dictionary takes
  ~37 MB of memory while it runs.
- The Study section is its own bundle, loaded only in its own tab and never on a video site.

---

## 3. Decisions

| # | Decision | Why |
|---|---|---|
| D1 | **Onigi Reader is one Chrome extension (Manifest V3)** holding the overlay on the sites and its own pages (library, player, Study). | A website and an extension have separate storage. Keeping the Study pages inside the extension means one origin and one database for the overlay and Study. A second extension or a hosted site would need to sync with it. |
| D2 | **The extension owns its database**: the official SQLite WebAssembly build in a dedicated worker, started from an offscreen document. `user.db` is in the Origin Private File System (`opfs-sahpool` VFS). `dict.db` is loaded from the extension package into memory and attached as `dict`. The schema and migrations are the same (`services/db/userSchema.ts`). | The services in `services/db` run unchanged: same SQL, same two-database layout. `opfs-sahpool` needs no special headers and is the fastest VFS. A service worker can't use OPFS sync handles, but a worker created by an offscreen document can. |
| D3 | **Shared code stays where it is.** `reader/` imports `@/utils`, `@/services/srs` and `@/services/db` through the same `@/` alias. A lint rule keeps those folders free of React Native and Expo, and database access goes through a small `Database` interface. This replaces an earlier plan's "move the core into `packages/core`". | Moving files into a package means Metro monorepo configuration and touching every import, with no change in behaviour. |
| D4 | **One UI stack, designed for the PC**: React DOM for everything (the overlay in a shadow root on the sites, and the extension's own pages: side panel, player, Study). Study is designed for the PC over the shared logic. It is *not* KanjiApp's Expo screens built for the web. | Phone screens on a monitor waste the PC's strengths (hover, keys, several panes, tables, a large pen canvas). One stack (WXT + React DOM) instead of two avoids react-native-web and the open question of running Expo Router inside an extension. The cost is that Study's screens are written anew, but the logic under them (`services/db`, `utils/`, `services/srs/`) is shared, so only the UI is new. Study starts with what the PC does best (4.9), not a port of all ~40 screens. |
| D5 | **Subtitles and lyrics come from whole files**: the player's own data where the site has Japanese text tracks (YouTube json3, Netflix IMSC 1.1), and a file where it doesn't (Crunchyroll and local video: a Jimaku file or the learner's own; songs: LRCLIB or an `.lrc` file). Reading captions off the screen is only a fallback. Image-based tracks are not supported. | The whole file is needed for the transcript, comprehension %, "new words in this episode", and jumping a line back or forward. |
| D6 | **Free: no paid services, no cloud.** The breakdown is deterministic and shared with KanjiApp, made smarter by measuring it against the Tanaka corpus and learning context from it (breakdown.md 3). On top, a **sentence card** (breakdown.md 4) made by code: deconstruction, type, notes and grammar points. **The AI only translates**: a natural English line for a line that has none of its own (a real track's English comes first), made by an optional model on the PC itself (Ollama), once, and kept. It never explains: the meaning comes from the dictionary and the grammar tables. (KanjiApp on the phone can ask a paid service with the learner's own key, on a tap: ai-explanations.md.) | The breakdown has to be instant (~2 ms a line), repeatable (pinned tests) and tied to dictionary ids (known words), and it has to run on the phone. A language model is none of these. Spike S6 (breakdown.md 5.1) showed small local models translate well but invent grammar when they explain, so the AI's part is the translation alone. Free, and it stays on the PC. |
| D7 | **Link to KanjiApp: files first ("Merge a file", never replace), then automatically over home Wi-Fi**: the installed iPhone app listens on the local network, and the reader connects with the same snapshot → merge protocol as iPhone ↔ iPad. | The merge (`mergeSnapshots`) is already pure, commutative, idempotent and tested with two devices, so only the transport is new. Home Wi-Fi keeps "no internet, no account". |
| D8 | **Known words use what exists**: `word_states` + `knowledgeSql` (new / learning / known). No separate "seen" state. | Kimchi's "seen" is KanjiApp's "learning" (has a card or is in My words; a word put in a list joins My words, so it is learning too). One model, already in backups and sync. |
| D9 | **Security by default** (section 10): the fewest permissions, everything from outside treated as untrusted data, the database reachable only from the extension's own pages (content scripts get a narrow API), secrets outside the database and backups, and a link to the phone that stays on the home network (no pairing, by the learner's choice: 10.4). | The extension runs inside other sites' pages, reads files and lyrics from the internet, talks to a local AI and opens a network link to the phone. Each of those is a way in, so each gets a rule from the start, not a fix later. |

**The learner's answers** (26 October 2026, the questions behind the decisions):

| Question | Answer | Where it shows |
|---|---|---|
| Browser | **Chrome** | D1, sections 8–9 |
| Sites after YouTube and Netflix | **Crunchyroll and local files** | 4.4, 6.6, pc-sources.md |
| Where a saved word goes | **The learner chooses each time** (remembered per show) | 4.7, Save to… |
| Automatic link with KanjiApp | **Home Wi-Fi** | D7, 5.4 |
| Pen tablet | **Yes**: writing reviews are part of Study | 4.9 |
| Separate app? | **Yes, "Onigi Reader"**, separate from KanjiApp but sharing code and data | Section 2 |
| Copy KanjiApp's UI? | **No**: where the PC can do it better, do it the PC way | D4, 4.9, 7.1, 7.4 |
| A smarter breakdown? | **Yes, but free**: no paid services doing the app's job | D6, breakdown.md 3 |
| What "smarter" means | **A context-based sentence card** (translation, deconstruction, meaning, notes) that gives the same answer every time, not a chat answer | breakdown.md 4 |
| Security | **Take it into account**: the extension lives in the browser | D9, section 10 |
| Jimaku | **Yes**, the learner makes a free account. The key is typed into Onigi Reader's settings (local storage, 10.5), never into a chat, a file or the repo. | 4.4, pc-sources.md V4 |
| PC hardware | **NVIDIA RTX 4060** (8 GB): Ollama with a local model; the AI translates lines without English | breakdown.md 5 |

Later choices of the learner are written where they apply (no pairing on the link, 5.4; Prime Video and Disney+
dropped, pc-sources.md; the Numbers quiz removed from both apps, November 2026, and Number listening added to both, December 2026,
number-listening.md).

---

## 4. Features

### 4.1 Video: YouTube, Netflix, Crunchyroll, local files

- The Japanese subtitle line is drawn by Onigi Reader over the video. Each word can be clicked, and the
  text can be selected and copied. The site's own Japanese captions are hidden.
- Furigana over the line, in one of three modes (`R` cycles): over words I don't know (the default), all, or off.
  (A fourth, over kanji not started yet, from KanjiApp's writing progress, is not built.)
- The word popup opens on click (4.2). The video pauses while it is open and plays again when it closes
  (a setting).
- Line controls for listening practice: previous line (`A`), repeat line (`S`), next line (`D`),
  auto-pause at the end of each line (`Q`).
- Second line in English (`E`) where a real English track exists (YouTube and Netflix tracks).
- For lines with no English, a translation by the local AI (breakdown.md 5), marked ✦,
  on the line's sentence card, only on a click (✦ Translate on the card, or Translate lines for
  the whole transcript), and the model is unloaded from memory as soon as it is done.
- Timing tools for subtitle files, whose timing often differs from the stream (different intro
  or recap):
  - an offset in ±100 ms and ±1 s steps (the − / + buttons in the 鬼 menu, where the file is named)
  - **sync to this line**: click a line in the transcript the moment it is heard, and the offset is set from it
  - the offset is remembered per show
- Hide the line until hovered (鬼 menu): listen first, then check (also for videos with Japanese burned into
  the picture).
- Not built: a slow repeat of a line (0.75×).

#### 4.1.1 Netflix (spike S4, 2 November 2026)

Tried in the learner's Chrome, signed in, on a film and an anime series (the probe and the counts were in `docs/spikes/s4/`, in git history at commit `308d95f`).
Both had a **text** Japanese track; neither had an image one.

- **Tracks**: `getTimedTextTrackList()` on the player (`netflix.appContext.state.playerApp.getAPI().videoPlayer`,
  `getVideoPlayerBySessionId(getAllPlayerSessionIds().at(-1))`). Japanese came as `ja` CLOSEDCAPTIONS, profile
  `imsc1.1`; English as SUBTITLES, CC, and on the series a **forced** SUBTITLES track (signs only, never the
  English line). The English line: SUBTITLES that isn't forced, else CC.
- **The file's URL** is in the player's state (`cadmiumPlayerRepository.playersById[sessionId]`, objects with
  `type === 'timedtext'`, matched by `trackId` to the track list; the session also holds the next episode's
  tracks, which aren't listed, and the session id changes per episode). URLs are there for the profile's
  languages **before** any choice, so usually nothing is switched. Otherwise the page side sets the track
  (`setTimedTextTrack`, URLs 0.9 s later) and puts the learner's track back, as YouTube's `before` does.
- **The download**: the page side fetches that URL itself (netflix.com origin, CORS allows it, 0.2 s): a plain
  GET of a URL the player was given, no change to Netflix's own requests, no host permission. The URL is signed:
  never logged or stored.
- **The IMSC**: `ttp:tickRate="10000000"`, times in ticks (`227310416t`), media time base (no offset). Ruby is
  `<span container><span base>漢字</span><span text>かんじ</span></span>`, the roles read from the `<style>`
  definitions (`tts:ruby`; the ids differ within a file), both `rubyPosition`s are kana readings. `<br>` splits a
  cue into two rows. A few cues sit in vertical (`tbrl`) regions, still text. Italic (`fontStyle=oblique`, `shear`)
  marks a voice off screen and is dropped.
- **What the captions say**: closed captions, so speaker labels （名前）, sometimes alone on the first row above
  the speech, sounds （…音）, and readings over names inside labels. Ruby offsets must follow the text through
  cleaning (labels and sounds removed, rows joined).
- **The clock**: `<video>.currentTime`, read in the frame loop (the player's `getCurrentTime()` is the same paused,
  ~140 ms behind playing). Seek, play and pause through the player: `seek(ms)` is exact; writing `currentTime`
  breaks playback (M7375, not retried).
- **The title**: `getMovieId()` (the episode id, as in `/watch/<id>`; a show's id redirects to an episode), and
  `getVideoMetadataByVideoId(id).getCurrentVideo()`: `getTitle()`, `isEpisodic()`, `getEpisodeNumber()`,
  `getSeason()._season.seq`. Netflix's own captions: `.player-timedtext`, hidden while the overlay shows a line.
- **Not seen**: an image-based Japanese track (`isImageBased`); the message for it is in 6.6.

### 4.2 The word popup

It opens when a word in a subtitle is clicked, or with Shift + hover on any page (4.8). It reuses what KanjiApp
already computes for a breakdown piece:

- The headword as on KanjiApp's word page (`WordHeadword`, な / い in their colours), furigana, **pitch accent**,
  the part-of-speech label, JLPT estimate and core rank or corpus frequency.
- The first senses, with the rest behind "More".
- **How it was conjugated**: 食べられなかった = 食べる → can → not → past (from `utils/deinflect.ts`).
- **The line's grammar**, quietly: one small row at the end, "Grammar: 〜てから · 〜ない"
  (`reader/src/overlay/GrammarCard.tsx`, the line's patterns from `utils/grammarPatterns.ts`; none, no row). A name
  opens its **refresher** in the popup (← back): where it sits (≈ N level, Minna no Nihongo lesson), the meaning,
  how it is built, 2-3 points to keep in mind and one example. A reminder for a learner who has had it in class,
  never a lesson. The ⓘ sentence card's grammar names open the same refresher under the card.
- **Its kanji**, each with its meaning and writing box colour (`leitnerColor`), or "New". A kanji can be added
  to a list from here.
- A **known toggle** (`KnownToggle`), **Save** (4.7) and 🔊 (speech).
- Other possible words for the same text (`alternatives`), as on the breakdown card.
- **B** (or a line's ⓘ) opens the line's **sentence card** in the panel (4.5, breakdown.md 4).
- The sense that fits the line's English comes first, marked "fits this line's English" (breakdown.md 7.8).
- The sentence card's ✦ translation when the line has no English (breakdown.md 5). The AI doesn't explain
  words or forms (spike S6): the card's notes and grammar points do, from code.

### 4.3 Known words and comprehension

- Underlines by state:
  - **new**: solid indigo
  - **learning**: dotted amber
  - **known**: none (holding `Shift` shows known words in sage)

  Vermilion stays reserved for a miss, as in KanjiApp.
- Comprehension % for the whole video, in a small badge, with a per-line figure in the transcript. It
  counts dictionary words only: no particles or grammar pieces, punctuation, numbers, names or unknown pieces.
  Two figures: "72% known · 84% with learning".
- Changing a word's state updates every line at once. Only the knowledge lookup is redone, not the
  breakdown.
- A **starting point for known words**, so day one isn't all underlines. The first run offers bulk marks:
  - every word with a card held 21+ days (already known)
  - words up to JLPT N5 / N4
  - "Core 1–500"
  - "everything in this video I don't mark now" (LingQ-style, with an undo)
- "Words I've looked up 3+ times": Study → Words → Looked up 3+ (`docs/pc-sources.md`).

### 4.4 Subtitle files: Crunchyroll and local video

Where a site has no Japanese track (Crunchyroll almost never does) or the video is a file, the Japanese comes from a
subtitle file. All of it is in `docs/pc-sources.md`: subtitle files dropped on any video with their timing tools and
memory (V2), the local video page (V3) and subtitles inside an MKV (V9). The Jimaku search and the Crunchyroll
adapter are designed in `docs/later.md` 5. The Jimaku key will be a secret (10.5).

### 4.5 The panel beside the video: transcript and sentence cards

On YouTube the panel sits **in the page**, in the column beside the player where YouTube's recommendations are
(they come back when it closes), and below the player in theater mode. On Netflix, which has no column, it is a
see-through drawer over the right of the picture; on the local player it sits beside the picture. Songs get their own
layout in the same panel (4.6).

- The whole subtitle track as a list: time, the line with underlines, and its own
  comprehension. Clicking a line jumps there, and the current line follows playback.
- Lines with exactly **one new word** are marked: they are the best lines to save (i+1).
- **New words in this video**, most frequent first, with bulk actions: mark known, or save (4.7). This lets the
  learner study an episode's words before watching it.
- **The sentence card of one line** (breakdown.md 4; B or ⓘ): translation, deconstruction (phrases, roles, what
  describes what), meaning and notes, with the pieces, conjugation steps and grammar links underneath. It never pauses
  or plays the video. A line that is half a sentence offers "Show the whole sentence" (breakdown.md 7.7), and "Looks
  wrong" adds the line to the unread list (breakdown.md 7.6).
- **The width**: one saved width for every panel, 30% of the window at first, dragged between 20% and 50%
  (`overlay/panelWidth.ts`, pc-redesign.md 3).

### 4.6 Songs: lyrics beside the video

Like the lyrics view in Spotify or Apple Music, next to the video:

```
┌──────────────────────────────┬──────────────────────────────┐
│                              │ YOASOBI · 夜に駆ける     68% │
│          music video         │                              │
│                              │   さよならだけだった           │  (sung, dimmed)
│                              │                              │
│                              │ ▶ その一言で全てが分かった    │  (now, large)
│                              │   "With that one word, I       │
│                              │    understood everything"    │
│                              │                              │
│                              │   日が沈み出した空と君の姿     │  (next)
│ ‹A  S↻  D›     ふりがな        │ New words (12)  Save…  ⚙     │
└──────────────────────────────┴──────────────────────────────┘
```

- **Layout**: the current line is large, sung lines dimmed above it, the next lines below, and the panel scrolls
  with the music.
  - Each line has furigana (by the reader's mode), underlines and its English line under it (a toggle).
  - Clicking a word opens the popup; clicking a line jumps there; opening a line shows its sentence card (breakdown.md 4).
  - In full screen the lines go large over the video, like Apple Music's full-screen lyrics.
- **Where the lyrics come from**, in order:
  1. The video's own Japanese captions, if it has them (some official music videos do).
  2. **LRCLIB** (lrclib.net): a free, open database of time-synced lyrics (LRC files), read without an
     account. The song is found from the video:
     - YouTube's music metadata where it has it (song and artist on "Topic" videos and many official videos)
     - else the title (YOASOBI「夜に駆ける」Official Music Video → YOASOBI, 夜に駆ける)
     - the video's length picks the right version (within ±2 s)

     The learner can correct the search, and the match is remembered per video.
  3. A dropped `.lrc` file, or pasted plain lyrics (unsynced: shown as text that doesn't follow the music).
- **Timing**: music videos often have an intro or outro the audio release doesn't. The timing tools of subtitle
  files (offset, sync to this line, 4.1) are remembered per song.
- **Translation**: songs rarely come with an English track, so their English comes from the local AI (breakdown.md 5).
  Songs are short (40–60 lines), so **Translate lines** (once called Prepare this song, a click) translates every
  line in a few minutes; the cards then show it.
- **Studying a song**: New words in this song with Save to… (a list per song or artist), the song's
  comprehension %, and saved lines from songs (`source_kind` 'song', with artist and title) reach KanjiApp
  like any other.
- **Songs are their own Japanese**, and the card says so (breakdown.md 2):
  - **sung readings**: kanji that are sung another way (運命 as さだめ, 地球 as ほし, 本気 as マジ), when the
    lyrics give the reading in brackets. Otherwise the card notes that songs often read kanji freely.
  - **poetic and older forms**: ゆく for 行く, the ～ぬ negative, 君 / 僕
  - **fragments and dropped particles**: the card's structure takes them as they are
- **Copyright**: lyrics are fetched for listening, cached on this PC, never committed or shared.
- **Later**: YouTube Music, and word-by-word highlighting when the LRC file has word timings.

#### 4.6.1 Apple Music (spike S-AM, 1 November 2026)

Tried in the learner's Chrome, signed in, on YOASOBI 夜に駆ける (catalog id 1490256995). Apple Music comes before
LRCLIB: its lyrics are timed **word by word**, with romaji, from the same API the player uses.

- **Storefront**: use the account's storefront (`MusicKit.getInstance().storefrontCountryCode`, the
  learner's country), not the one in the URL. On `music.apple.com/jp/…` the player plays 90-second previews
  (`previewOnly: true`) and every lyrics request fails. The adapter warns the learner when the two differ.
- **What the player fetches** (amp-api, the page's own fetch, seen by a MAIN-world `fetch` hook as for YouTube's
  timedtext):
  - `/v1/catalog/{sf}/songs/{id}/syncedLyrics` → **400** "No relationship found" (the name in the plan is wrong)
  - `…/lyrics` → `attributes.ttml`, `itunes:timing="Line"`
  - `…/syllable-lyrics` → `attributes.ttml`, `itunes:timing="Word"`
  - `…/syllable-lyrics?l[lyrics]=en-gb&l[script]=en-Latn&extend=ttmlLocalizations` →
    `attributes.ttmlLocalizations`: the same TTML plus romaji (`ja-Latn`)
  - Each is fetched several times per song, so the hook keeps the richest one (Word over Line, localizations
    over none). The hook sees every one of them; the adapter makes no requests of its own.
  - Asking through `MusicKit.getInstance().api.music(path, query)` gives the same answers (when the pane is
    closed). Use this only as a fallback: the plan is to read what the player already downloaded.
- **The TTML**:
  - `<tt xml:lang="ja" itunes:timing="Word|Line|None">`; `<div begin end itunes:songPart="Verse|Chorus…">` →
    `<p begin end itunes:key="L1" ttm:agent="v1">`.
  - In Word timing each `<p>` holds timed `<span begin end>`, about one per mora group (395 spans in 46 lines),
    with no nested background-vocal spans in this song.
  - Times come as `s.mmm`, `ss.mmm` or `m:ss.mmm` (parse all three; LRC-like `h:mm:ss.mmm` to be safe).
  - The head has `<iTunesMetadata>` with `<songwriters>` and `<translations/>`. The translations are empty
    here: there's no English for this song in this storefront, so English still comes from the local AI (breakdown.md 5).
  - With localizations there is `<transliterations><transliteration xml:lang="ja-Latn"><text for="L1">`: romaji
    spans with the same begin/end as the Japanese spans. These help align readings to the sung syllables, and
    can be a check on our furigana. They are never shown instead of it.
  - No ruby or furigana in the TTML.
  - Multiple singers show as several `ttm:agent`s (only `v1` here).
- **Now playing and the clock** (`MusicKit.getInstance()`, `MusicKit.version` "playback/AppleMusic-2644.9.0"):
  - `nowPlayingItem` gives `id`, `title`, `artistName`, `playbackDuration` (ms) and `playParams.catalogId`.
    The catalog song has `hasLyrics` and `hasTimeSyncedLyrics`.
  - `currentPlaybackTime` is in **whole seconds**. `playbackTimeDidChange` fires about 4 times a second, too
    coarse for word timing.
  - The page's own `<audio>` element (light DOM) has `currentTime` in milliseconds. The clock reads it in
    `requestAnimationFrame`.
  - Seeking: `seekToTime(s)` works (5 → 61 s). `play()`, `pause()` and `addEventListener` (`nowPlayingItemDidChange`
    for a new song) also work.
- **Where the panel goes**: Apple's lyrics pane is a right-hand sidebar (`[data-testid="lyrics-sidebar"]`,
  284 px wide at a 1280 px window). Its lines are `amp-lyrics-display-synced-line` two shadow roots down. It has
  translation/pronunciation and full-screen buttons (`lyrics-buttons-container`). Onigi's panel **takes the
  place of the sidebar**: it hides Apple's pane while on, and is wider and resizable. Apple's lyrics button opens
  ours, and full screen is ours too.
- **Fallback**: if no TTML is seen (a song without synced lyrics, or the API changed), read Apple's lyrics DOM
  (the synced-line elements, current line only), else LRCLIB by artist, title and duration (S3).
- **Copyright**: TTML is cached on this PC only, like other lyrics, and never in fixtures. Tests use a small
  hand-written TTML with the same shape.

#### 4.6.2 As built

Built in steps S1–S6 (this track's own numbering; S1 was the spike, 4.6.1; S6 the AI's translation, breakdown.md 5).

- **S2, the lyrics core** (`reader/src/lyrics/`, source-independent):
  - `types.ts` (`LyricLine { startMs, endMs, text, words?, romaji?, translation?, part?, agent? }`, `ParsedLyrics`
    with `timing: 'Word' | 'Line' | 'None'`), `ttml.ts` (Apple's TTML: word, line or no timing, background voices,
    `ja-Latn` romaji, English translations, parts, songwriters), `lrc.ts` (repeated and enhanced word tags,
    `[offset:]`, plain lyrics as 'None'), `timing.ts` (`lyricIndexAt`, `sungLength`, `wordProgress`, `shiftLyrics`).
    Same limits as subtitles (size, 10,000 lines, 500 characters).
  - `load.ts` `showLyrics()` puts lyrics in the store and the cues through the overlay's `readTrack` (the same
    breakdown, cache and knowledge as a video). `LyricsPanel.tsx` + `lyrics.css`: current line large, sung dimmed, click
    a line to seek, furigana by mode, known-word underlines, words lit as they are sung, ⓘ sentence card (reads
    "sung" notes, see 4.6 / breakdown.md 2), romaji and English toggles, % known, New words in this song with Save all…;
    `layout="full"` is the large full-screen type.
- **S3, Apple Music** (`reader/src/sites/applemusic/`, `entrypoints/applemusic*.content`):
  - A MAIN-world page side keeps the richest lyrics answer per song and polls `MusicKit` for the now-playing song; if
    Apple has not asked for lyrics 1.5 s after a new song it asks itself, else says `nolyrics`. It seeks, plays and
    pauses through MusicKit. Messages are checked in `bridge.ts`.
  - The panel sits in a closed shadow root on the right below Apple's top bar and hides Apple's own lyrics sidebar
    while ours shows; × closes it (remembered), a small "鬼 Lyrics" tab brings it back.
  - `controller.ts` (pure) ranks sources: Apple word + romaji 5 > Apple word 4 > Apple line 3 > LRCLIB word 3 / line 2
    > Apple without times 1 > LRCLIB plain 0; a better one replaces a worse one, never the reverse. LRCLIB is asked on
    `nolyrics`, after 6 s with nothing, or when Apple's TTML cannot be read; a wrong storefront shows a notice and
    asks nobody. A song change clears everything.
  - LRCLIB: `sites/lrclib.ts` and `utils/lrclibPick.ts`, shared with KanjiApp's add by link (pure: search, `pickResult` = same title, within ±2 s, synced first, never an
    instrumental) and `lrclibBackground.ts` (the background fetch, a 100-song cache; Apple's page policy blocks a
    request from the page, hence the background). Manifest: `host_permissions: ['https://lrclib.net/*']`.
  - Saved lines are `source_kind` 'song' with the song id and "title · artist"; "Save to…" remembers its list per
    artist. KanjiApp's `savedLineUrl` links such a line to `https://music.apple.com/song/{id}`.
- **S4, YouTube songs and the tools every song gets**:
  - Detection: `utils/videoSong.ts` (shared too) `videoToSong` makes a song of the title and channel (`Artist「Song」`,
    `Artist - Song` either way round, a Topic channel, or a bare title) and drops brackets that only describe the video;
    only music is taken (Music category, a music video type, a Topic channel, or a title written like a song's).
  - `songController.ts` (pure): within 16 s, a Japanese caption track made by people means the captions are the lyrics;
    otherwise the learner's own file, else LRCLIB with the learner's corrected search. Lyrics on screen hide the
    transcript, and YouTube's own captions (from the moment they are being looked for, so a caption track the page side
    turns on for a moment never shows through; `sites/shared/videoSite.ts`).
  - Remembered per video or Apple song on this PC (`lyrics/memory.ts`, 80 songs): the corrected artist and title, the
    timing, a dropped `.lrc`. The panel offers "Wrong or missing lyrics?" (search, or "Use a .lrc file…", or drop a
    file) and a Timing row (−1 s, −0.1, +0.1, +1 s, Reset; ⏱ on a line says "this is being sung now"). Timing applies
    to LRCLIB and file lyrics only; a learner's search or file beats every source. A and D move through lines.
  - Where: beside the video above the transcript, and over the video in full screen. **L** turns full-screen lyrics
    (or the side panel) off and on; **G** opens and closes the lyrics while a song's lyrics are shown. A video that has its
    own captions can still be offered the song's lyrics.
  - **On the video**: on YouTube the line being sung also shows over the video like a caption (the
    overlay's own line: furigana, clickable words, the word popup, ＋ to mine it, the line's grammar), timed from the lyrics
    with the song's timing correction, so it matches the panel (`lyrics/follow.ts` is the one clock; the overlay runs it
    too, since the panel can be closed). Only for lyrics with times (word or line; 'None' does not follow the music, so
    nothing shows), never on Apple Music (no picture), and not while the large full-screen lyrics are over the video
    (`lyrics/onVideo.ts` `lineOnVideoShown`). A choice in the panel's tools, "On the video: on / off", on at first, kept
    for this PC as the `onigi-reader:lyrics-on-video` preference (listed in `pcStorage.ts`, carried in the PC file). The
    local player takes no lyrics, so it has no such line.
- **Prepare song** (`reader/src/ai/song/`; `batch-c-song-translation.md`): for LRCLIB lyrics, "✦ Prepare song" under the
  timing row translates the lines without English on this PC, one song at a time, with Stop and Resume, and keeps them.
  The English shows under its line with an amber ✦ while English is on and the AI is on, also with Ollama closed. It
  starts only on a click, and is never shown on the video, saved with a line or used in grading. "✦ Translate lines"
  counts only what is left, and leaves once the song is Ready. **Save for phone** downloads the shown English as a file for
  KanjiApp (songs.md 16): no lyrics in it, and only on a click.
- **Not built**: Apple's DOM lyrics as a third fallback (`nolyrics` goes straight to LRCLIB), word-by-word timing for
  LRCLIB's plain lines, a pick list when LRCLIB has several versions. (The video keys are built on Apple Music too
  since 6.6: ours act only while lyrics are shown and never while typing. No published list of the web player's letter
  shortcuts was found, so the learner checks that none clashes.)

### 4.7 Saving words and lines: "Save to…"

The learner chooses where a word goes, and the choice is remembered:

```
Save 食べる to
  ☑ My words                       (KanjiApp flashcards)
  ☑ Frieren · words                (this show's list; created on first save)
  ☐ Other list…  ▾
  ☑ Keep this line with it
                     [ Save ]      remembered for Frieren
```

- `X` (or **Save to…** in the word's card) saves to the same place as last time for this show; ▾ opens the picker. The first save for a
  show always opens it. The choice keeps its lists by name (`overlay/saveChoice.ts`): a list's id changes when a sync
  or a restore puts the lists back, so a list deleted or renamed since is dropped, and `save` leaves out a list id
  that no longer exists. A save that fails says so in the overlay's note.
- A word put in a list joins My words (KanjiApp's rule), so with a list ticked My words is ticked too, can't be
  unticked, and the note names it.
- My words and lists already exist and sync. On the phone, saved words come in as My words flashcards (their own
  daily limit), and a show's list can be reviewed like any list.
- **Keep this line** stores the line, its translation, the source (site, video id, title, start / end time) and
  the word. In KanjiApp (section 5):
  - the word page shows its saved lines ("From your videos")
  - the word's flashcard back shows a saved line instead of a corpus example
  - a saved line opens the video at that second (YouTube `&t=<s>`, Netflix `?t=<s>`; for Crunchyroll and local
    files, the title and time)
- **Mine a line on its own**: ＋ at the end of the line over the video, shown only while
  the mouse is over it, and beside ⓘ in the transcript and lyrics; **X** for the line on screen. It is a saved line
  with no word (`api` call `saveLine`; `mined_sentences.word_id` null, so no schema change): in KanjiApp a
  reading-list entry in Saved lines, whose page shows its words and grammar, never a flashcard. "✓ Line saved ·
  Undo" shows for 5 s, only when this mining made the line (`saveLine` answers `created`; `deleteLine` takes back only
  a line with no word); ＋ shows ✓ on the lines already mined from the video (`minedKeys`, one call when the track
  loads) and turns ✓ for lines mined on this visit (`reader/src/overlay/mine.ts`). Saving a line again keeps its
  English when the new one has none. The AI's English is kept with it when it was made already (✦).
- **Audio clips** (V12; `docs/pc-sources.md` V12): the line's own sound, recorded from the video while it plays and kept
  only for a line that is saved. Built for YouTube and the local video page, whose `<video>` can be captured; not on
  Netflix and Crunchyroll, whose encrypted video refuses it (`docs/later.md` 5.1). ▶ plays it beside a saved line in
  Study (Mined lines, the word's page; not in the overlay, where the video is), at a moderate level and the speed chosen
  beside ▶ in the Mined line's pane (1×, 0.75×, 0.5×; the voice keeps its pitch). Screenshots are out: Netflix
  frames are protected (DRM).

### 4.8 Any web page and text

Shift + hover on any page opens the same popup for the piece under the pointer, its whole sentence broken down (the
whole sentence decides the split); "Underline this page" (the key Alt+Shift+U, a manifest command; Study → Settings → Any web page holds the on / off for Shift + hover and shows the key) underlines an article and shows its
comprehension %; a text reader takes a pasted text, a `.txt` or an `.epub`. All built: `docs/pc-sources.md` V6
(any page, an optional host permission, 10.1), V7 (the text reader) and V10 (EPUB).

### 4.9 Study: learning on the PC

Study opens from the toolbar button in its own tab (a second click focuses it). It is designed for a wide screen, a
keyboard and the pen tablet, over the same data and logic as KanjiApp; each screen reuses the logic its KanjiApp screen
uses. Each page answers one question (pc-redesign.md 4). The rail is grouped (`RAIL`, `study/sections.ts`): Today ·
Practice · Read and watch (with Mined lines) · Library · and, low and quiet, Stats, Journey, Daily, Data, Settings. Ctrl+K
and the kanji hover work anywhere.

| Section | What it is | Where (`reader/src/study/`) |
|---|---|---|
| Today | What do I do now: a lead line ("25 to review · about 5 min") and one Start; the queue table (Writing, Kanji, My words: due, new, left, with Review, Practice, "+ N more new" and the writing source); done today and the streak; the kanji of the day with its words; the review calendar from the first review; a quiet column with Tama, words known, Daily and Tricky kanji | `TodayView.tsx`, `today/calendar.ts` |
| Practice | What can I practise: one table in three groups. Cards and words: Mixed review (set up in place), English → Japanese (only the production cards, the weakest first, logged as practice; `getProductionPracticeQueue`), a list's words, Keeps slipping. Drills: Compounds with the pen, Readings, Listening, Fill the gap (one keyboard frame: 1–4, Space, P, Esc), from the practice source picked on the group's heading (the `drills` setting, the phone's Practice sheet's), missed words first (`getDrillRequest`); each answer goes to `practice_log` as on the phone (`savePracticeAnswer`: a study day, a missed compound kanji back to Starting). Writing: Tricky kanji. `#review` lands here | `review/PracticeView.tsx`, `drills/` |
| · Flashcards | Both decks and the mixed review on the keyboard: Space, 1–4 (practice 1 / 3), U undo, P hear, F furigana, Esc (ending early says what is left and offers Carry on). A split card (question left, answer right) with a rating bar along its bottom. The round's rules are KanjiApp's, as a pure, tested module (`session.ts`). The rail is hidden while a round runs | `review/FlashcardSession.tsx` |
| · Writing | The prompt beside a canvas as large as the window allows (`ink/useBoardSize.ts`); the pen always draws and once used the mouse doesn't; U takes the last grade back (`undoWritingReview`: its log row, the progress and the card it moved); pressure-shaped strokes; replay and stroke feedback from shared code; Space reveal, 1 Fail, 3 Pass, O, R, G, ⌫, Del | `review/WritingSession.tsx`, `src/ink/` |
| Read and watch | Breakdown (a text studied sentence by sentence, the chosen word beside it; recent sentences; six real sentences to try when empty; "Save line" keeps the text as a saved line, `source_kind` `text`), and links to Local video and the Text reader (pc-sources.md V3, V7) | `BreakdownView.tsx` |
| Mined lines | What have I collected, and from where: sources (All lines, then Netflix, YouTube, Crunchyroll, Songs, Video files, Pages, Text reader), the chosen source's lines, the line studied in a pane (as a Breakdown sentence; a click shows the word's details under its sentence, Esc closes them). Deleting the chosen line chooses the one beside it | `MinedView.tsx`, `mined/`, `words/SavedLineStudy.tsx` |
| Words | A table of the words met (or the dictionary): search, kind / JLPT / state filters, ★ My words and the first four lists (by name, "Lesson 2" before "Lesson 10", as everywhere in the reader) as chips with the rest under More lists (drop rows on one to add them), sort by any column (Kind and Lists go under the meaning where the table is narrow), file-manager selection, K, a bulk bar, a right-click menu, Looked up 3+ (pc-sources.md V8); the word's pane beside it (forms, the kanji, where it was met) | `words/` |
| Kanji | The grid (Meanings, a first meaning a tile and the box as a dot under a legend, or Compact; filters) and the kanji beside it: stroke numbers drawing themselves, readings, the box selector and "I know this kanji" (back to New asks first), lists, note, readings in words, components, lookalikes, a practice board, and the full-screen practice sheet for the pen (never graded or logged; `utils/practiceSheet.ts`) | `kanji/` |
| Grammar | Patterns: a searchable list by level and topic, or "From your videos" (breakdown.md 7.9), beside the chosen pattern (formation, note, example, then sentences with it, familiar ones first, and for some patterns a short practice, below); Making questions; Connectors; こそあど and pronouns; Counters & numbers | `grammar/` |
| Lists | A list open straight away, the index of lists beside it; each list's kanji (Paste kanji) and words, a Shirabe Jisho file imported from disk, course and core lists | `lists/` |
| Stats | Is this working: three answers on top, the graphs below (4.10) | `StatsView.tsx`, `StatsAnswers.tsx`, `StatsLearning.tsx`, `src/stats/` |
| Journey (旅) | Tama's journey: the painted Tōkaidō map, Tama's card with Yuki, the postcards, the stamp book (B), the souvenirs (T), sound off by default (`docs/pc-garden.md`); an old `#/garden` address lands here | `journey/` |
| Daily | Six daily puzzles, practice only (`docs/daily-games.md`) | `src/daily/` |
| Data | Merge a backup file (a safety copy first, `mergeAndApply`), Download a backup, the PC file and the backup folder (6.2), the link with KanjiApp (5.4), the lines the breakdown couldn't read (breakdown.md 7.6) | `DataView.tsx`, `PcFileSection.tsx`, `BackupFolderSection.tsx`, `LinkSection.tsx`, `UnreadLinesSection.tsx`, `src/data/` |
| Settings | KanjiApp's review settings (travel with a merge); Speech for this PC (voice picker, online voices marked); Translation by AI · this PC (breakdown.md 5); Any web page; Appearance for this PC (System / Light / Dark; `ui/theme.ts`) | `SettingsView.tsx` |
| Ctrl+K | Sections, Tama's journey, grammar patterns (てもいい, must), kanji, words, lists; Japanese input opens its breakdown. And the actions (7.5): start each round, open Local video and the Text reader, set the theme, show the keys | `CommandPalette.tsx`, `actions.ts`, `nav.ts` |
| Hover | A kanji's preview wherever the mouse rests on one | `KanjiHover.tsx` |

**A sentence studied** (`study/SentenceStudy.tsx`, one component for Breakdown, a mined line and Narabekae's reveal),
per sentence in reading order: its type; the words as one unit each with furigana and a gloss, 、。」 bound to the word
before and 「 to the word after; the English (a saved line's or a dictionary example's own, else the ✦ Translate button,
only on a click. English that is not the line's own says whose: Dictionary example, or From a saved line's source.
Where a person's and a ✦ one are both stored for the text, a closed Compare shows the other; it calls nothing and edits
nothing, as the reader has no editing of English); How it's built (choosing a phrase marks its words and the other way round); Grammar (a row a pattern:
meaning, the link to its page, formation and points folded); Notes. Then "✦ What it reads as" on Breakdown. ← → move
between words.

**A pattern's sentences** (`grammar/familiar.ts`): the line or sentence you came from, then your own (saved, or broken
down), then another from the dictionary; the rest behind More examples. Read once for the page (`useFamiliar`), practice
included. A line saved with readings in brackets (運命[さだめ]) is the same sentence as its plain text (`sentenceText`).

**Practice** (`grammar/PatternPractice.tsx`, a checked set of patterns): one to three sentences, on a Grammar pattern or
under its opened row in a mined line. The answer is off the page until Reveal; then Got it 3, Again 1 or Skip (a miss
once more at the end; no two with the same English), Space reveals and Esc closes. Nothing is written: no review, streak or log. `CLAUDE.md` keeps
drilling to a lesson page or Today's guided session; this is the learner's newer wish for the reader
(`docs/pc-next/learning-and-polish.md`, L3).

**Back** returns to the exact place: the Mined line, source filter and chosen word; Breakdown's sentence, piece and
unsent text; the grammar tab, pattern, search, order, levels and practice round; the word or kanji open and the table's
filters; scroll and focus. Each history entry holds two numbers; what they stand for is in memory for the tab
(`study/trail.ts`, DOM side `study/sessionMemory.ts`), so after a reload a section opens as usual. A rail click opens a
section where it was last left. A link adds an entry; choosing from a list (a row, a tile, an arrow key) does not. A
pattern or page opened from a line or sentence has `← Back to line` / `← Back to sentence` in Grammar's header. Breakdown opened from a saved line
keeps that line's English, clip and way back; a line since deleted is said to be gone.

**Not on the PC**: haptics, widgets, text from photos, iPhone ↔ iPad Multipeer sync (the reader links over home
Wi-Fi instead, 5.4).

**Other platform pieces**:

- **Speech**: the browser's Japanese voices (Web Speech API: Chrome's own, or the installed Microsoft voices),
  with KanjiApp's cleaning of dictionary notation (6.10).
- **Backup**: download and merge a file; safety copies in the extension's storage; the PC file and a daily copy to
  a folder (6.2).
- **FSRS optimization**: stays the PC command (`npm run fsrs:optimize`, `docs/fsrs-optimization.md`).

**Pen tablet setup**: Windows Ink on in the tablet's driver, so Chrome reports `pen` and not `mouse`.

- The browser says which device touched (`PointerEvent.pointerType`), so the shared `pencilModeDecision`
  (`utils/ink.ts`) gets a real answer. The pen always draws, and once it has been used the mouse doesn't, as in
  the installed iPhone app.
- The canvas sets `touch-action: none` and blocks the context menu Windows opens on press-and-hold.

### 4.10 Stats

Study → Stats (`reader/src/study/StatsView.tsx`, `StatsLearning.tsx`, `reader/src/stats/`). On top, three answers
(`StatsAnswers.tsx`, `stats/answers.ts`): how much of what I watch I know (with the ten words met most that aren't
known), is it sticking, am I keeping up (pc-redesign.md 5, P7). Below, the graphs:

- **Activity**: known words over time (a daily snapshot kept on the PC), lines saved and reviews per week, minutes
  watched, comprehension per show.
- **What to learn next** (`stats/coverage.ts`, from the overlay's word tally): the known share of the words in the
  learner's videos and songs, what the next 10 / 25 / 50 words would raise it to, the unknown words that add the
  most, and the share per video or song. Words as the tally keeps them (not grammar or names).
- **Does the schedule fit you?** (shared: `services/srs/calibration.ts`, `services/db/stats.ts` `getCalibration`): per
  kind, FSRS's predicted chance of recall before each counted review against what happened, in bins, with the
  optimizer's log loss and RMSE and a one-line verdict. It counts the reviews measured retention counts (shown from
  100) and replays the log as the scheduler does, so the actual rate equals `getMeasuredRetention`.
- **Time and workload** (`getReviewTime`, `getCardForecast`, `getWritingForecast`): median seconds per review by kind
  (from `duration_ms`, capped at two minutes), minutes a day, and the next 14 days already scheduled, in cards and
  estimated minutes. "Already scheduled" leaves out reviews that come due again and new items.

- **Where it works and where it slips** (`services/srs/outcomes.ts`, `getLearningProfile`): the share remembered by
  memory age (under a week … over 3 months), after a review that needed the outline versus one that didn't
  (writing), and by JLPT level, stroke count (kanji) or part of speech (words), naming the groups remembered 8 points
  below the rest. From the same replay as the calibration; shown from 100 reviews, groups from 20.
- **Shared with the phone** (`utils/statsAnswers.ts`, `docs/stats.md`): `keepingUpAnswer`, `stickingAnswer`, `percentOf`, `minutesPhrase`, the kinds' names and `forecastMinutes` live in shared code; `stats/answers.ts` and `stats/insights.ts` re-export them. `knowAnswer` (watch coverage) stays here.
- **Phone**: the Stats page (`docs/stats.md`) shows the same answers; Review settings adds one sentence to "Remembered over the last 90 days" when the schedule is off by 5
  points or more (a higher or lower target would help).

Cannot be measured from the log: the introduction step (not graded, so not logged). A flashcard review records the
style it was asked in (`review_log.style`; null in older reviews), and Stats compares the styles.
Known-word history isn't stored by the app (knowledge is derived), hence the snapshot.

### 4.11 Tama's journey (from KanjiApp's gamification)

KanjiApp has a small game world (`docs/journey.md`). **The garden (kanji pots, beds, the kanji tree, the yard) and the
PC's shop (coins, outfits, themes) were removed on 13 November 2026** because the learner saw no point in them. What
stays:

- **猫 Tama the cat**: sleeps in a basket; when the day's reviews are done, sets off on the 東海道.
- **犬 Yuki**, a Shiba who comes home at station 3 and sits beside Tama.
- **The journey**: the next day Tama is back with a Hiroshige postcard, its hanko, and at some stations a souvenir
  (お土産, a local speciality) that decorates Today or waits for the Japanese house (`docs/later.md` 2).

Ink-brush drawing in code, kaomoji for Tama's notes, no extra time beyond reviews, and nothing dies. The shared rules
are pure (`utils/gifts.ts`, `utils/seasons.ts`, `utils/journey.ts`, `utils/roads.ts`, `utils/tokaido.ts`); the prints are
in `assets/prints/` with their sources.

**Rules, so the two apps never drift apart**:

- **Computed, never stored**: departure from today's reviews; trips, postcards and stamps from the review log and the
  date, as the kanji of the day is. The same history gives the same cat and stamp book on both apps, with nothing new
  to sync. If a state ever has to be stored (a choice the learner makes), it goes through the usual checklist
  (migration, backup, merge). The one so far is `postcardSeenLeg` in the `ui` settings (the newest postcard opened,
  after which Tama naps again); the PC reads it from the same settings.
- **Shared code from day one**: the rules live in pure files (above), kept free of React Native by the lint rule (6.4).
  Onigi Reader imports them unchanged.
- **Rewards only from synced data**: reviews, saved lines and known words may move the cat or change a postcard.
  Minutes watched on the PC may not, unless they are synced too, or the phone's stamp book would miss them.
- **No coins, shop or plants**: nothing is bought, and nothing grows from the learner's kanji.
- **Only the drawing and the detail differ** between the apps.

**On the PC (Study → Journey)**:

- **The real Tōkaidō map**: Hiroshige's *Fifty-three Stations of the Tōkaidō* is the journey itself. The cat walks
  the route station by station, and each stop shows its print. The phone shows the postcard on arrival.
- **Never over the video**: the journey lives in Study. The overlay stays quiet (7.1).
- **Tama's teahouse** (`docs/daily-games.md` 6): on a day with a daily puzzle solved, Tama stops at the teahouse of
  the station where Tama is, the station's 名物 (a local treat) goes into the stamp book, and a 茶 appears on the map.
  Derived from `daily_results` (synced) and the journey, so it follows the rules above. A PC-only detail by the
  learner's choice: the phone shows nothing new, but could later from the same data.
- **The PC's own design**: `docs/pc-garden.md` 4, 5 and 12.

**Assets**: the prints are public domain (Hiroshige died in 1858). Use free museum scans (the Met's Open Access
images are CC0; the Rijksmuseum and Library of Congress offer free scans too) and record each source. On the phone,
keep them small or add them as stamps are earned, so the app doesn't grow by many MB at once.

---

## 5. Linking with KanjiApp

### 5.1 What crosses

Everything in a backup snapshot (`services/db/backupFormat.ts`), merged with `mergeSnapshots`
(`services/db/syncMerge.ts`) and applied with `mergeAndApply` (`services/db/syncApply.ts`). In practice:

- **Reader → KanjiApp**:
  - known / not-known marks (`word_states`)
  - My words, and lists (the per-show lists included)
  - saved lines (new, 5.2)
  - reviews done in Study (the merged log replays their memory)
- **KanjiApp → reader**: everything that decides "known": cards and their stability, marks, lists, My words, and
  kanji progress for the popup's box colours.
- **Per device, never synced**: `speech`, `sync`, and a new `reader` settings key, added to
  `DEVICE_LOCAL_SETTINGS`. It holds:
  - overlay, furigana mode and shortcuts
  - per-site on / off
  - subtitle and lyrics offsets, and "Save to…" choices per show or song
  - the AI engine and model
  - the phone's address

  Secrets (the Jimaku key) are not settings: they stay outside the database (10.5).

### 5.2 New user data: saved lines

An append-only migration in `services/db/userSchema.ts`:

```sql
CREATE TABLE mined_sentences (
  key          TEXT PRIMARY KEY,           -- stable across devices: hash of source_ref + start_ms + text
  text         TEXT NOT NULL,              -- the line as shown (plain; furigana comes from the breakdown)
  translation  TEXT NOT NULL DEFAULT '',
  card         TEXT,                        -- sentence card JSON (breakdown.md 4)
  word_id      INTEGER,                    -- the word it was saved for; NULL = the line itself
  source_kind  TEXT NOT NULL,              -- youtube | song | netflix | crunchyroll | file | web | text
  source_ref   TEXT NOT NULL,              -- video id, watch id, file name or URL
  source_title TEXT NOT NULL DEFAULT '',
  start_ms     INTEGER,
  end_ms       INTEGER,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE INDEX idx_mined_sentences_word ON mined_sentences (word_id);
```

- **`translation_by`** (migration 18 -> 19, backup **v13**, KanjiApp 2.10.0): null = the video's own English (or the
  learner's), `ai:<model>` = written by the local AI on the PC (breakdown.md 5). The phone shows the AI's with an amber ✦ and
  never as a human translation; saving the line again with another English replaces the mark with it,
  but the AI's never replaces a person's (`saveLineIn`). Breakdown reads what is saved again before its Save line writes, and offers
  Try again in its place when that can't be read.
- Backup **v11** adds `minedSentences`. v1–v10 still import. The merge takes the newer by `updated_at`, and
  deletions are tombstones keyed by `key` (`recordDeletion`). `backupRoundTrip.integration.test.js` and
  `sync.integration.test.js` get rows of it.
- In KanjiApp:
  - the word page gets a "From your videos" section
  - `getCardExample` prefers a saved line for the word over a corpus example
  - the Words tab gets a **Saved lines** screen: newest first, grouped by source, links open the video at that
    second
  - a saved line opens its sentence card, including the AI parts made on the PC (stored in `card`)

### 5.3 Stage A: files (built first)

- **Merge a file** on both sides (Settings → Sync & backups), next to Restore, which *replaces*. It saves a safety copy,
  then runs `mergeSnapshots(local, file)` and `mergeAndApply`, exactly as a sync does.
- Onigi Reader: **Export for KanjiApp** downloads the snapshot. KanjiApp: the existing backup export, then Merge
  in the reader.
- The file moves however is convenient between Windows and the iPhone: a OneDrive or iCloud for Windows folder,
  or e-mail to self. It's manual, but it can't lose data.

### 5.4 Stage B: home Wi-Fi (built 2 November 2026)

- **KanjiApp listens.** While the app is in front and Settings → Sync & backups → Link with Onigi Reader is on, the installed app
  listens for a WebSocket on port 8765 (`LinkListener.swift` in `modules/kanji-sync`, Network.framework, never over
  cellular). The Swift code only moves bytes, each message through a temporary file as Multipeer does; everything
  else is `services/link.ts`. The card shows the address to type ("192.168.1.23:8765").
- **The reader connects.** The address is typed once into Data → Link with KanjiApp
  (`reader/src/study/LinkSection.tsx`). The offscreen document tries every 15 s while it runs
  (`reader/src/link/loop.ts`); otherwise a once-a-minute alarm in the background checks whether the phone answers
  and only then starts the database (`probeLink`). A browser can't listen, so the reader always connects. An
  offscreen document has no `chrome.storage`: it reads its settings and reports its status through the background,
  which answers only that document.
- **The protocol**: after the handshake the reader sends its `snapshot`; the phone checks the compat rule (5.5),
  merges it like an iPad's sync (`applyIncoming` in `services/sync.ts`: held during a review, a safety copy first)
  and replies `merged`, which the reader applies after its own safety copy. The connection stays open while the
  phone app is in front, and the phone's Sync now sends a `snapshot` the other way. Messages:
  `LinkMessage` in `services/db/syncCompat.ts`. Songs the phone wants translated go over the same connection, after its
  first sync (songs.md 18).
- **Open pages follow**: once data is applied, the offscreen document broadcasts `DATA_CHANGED_MESSAGE`
  (`db/protocol.ts`), as it does after the overlay's writing api calls; Study loads the page on screen again once the
  writes settle, or a hidden tab when it is next shown (`study/dataChanges.ts`). Otherwise a page loads again on return
  only on a new day or after half an hour away (`useLoad`).
- **No pairing and no encryption** (the learner's choice, 2 November 2026: "a local network and a kanji app"). The
  first build had a pairing secret, a handshake and AES-GCM; they were removed in KanjiApp 2.10.1. Frames are plain
  UTF-8 JSON (`utils/link.ts`); both sides only talk to addresses on the home network.
- **Chrome's Local Network Access**: a connection to a home-network address needs the learner's permission, which only
  a visible page can ask for. Data asks it when Link is clicked (and shows Allow, or how to undo a block); the
  offscreen document and the background share the extension's permission.
- Tests: `utils/__tests__/link.test.ts` (addresses, frames), `reader/src/link/__tests__/client.test.ts` (the reader
  against a fake phone in Node: sync both ways, Sync now, compat refusal, unreachable), and the e2e links Study to a
  fake phone on the PC's LAN address over a real socket. The Swift listener is checked only on the device.

### 5.5 Version safety

Today's sync refuses unless both sides run the same app version. Onigi Reader is rebuilt whenever the learner
likes, while KanjiApp only changes when re-sideloaded, so exact version matching would block most links. Between
the reader and KanjiApp, compare what actually matters:

- **Refuse** if the backup format version or the user schema version differs ("Update KanjiApp" / "Update Onigi
  Reader"). A side can't read the other's newer data.
- **Allow, with a note**, if only the dictionary version differs. Word and kanji ids are stable across rebuilds
  (constraint 2), and a word the other side's dictionary lacks is kept and ignored by queries.

Built as `checkCompat` in `services/db/syncCompat.ts`: every link message carries `compat` (`{ backup, schema,
dictionary, memoryRule }`; `memoryRule` is `MEMORY_RULE`, and a side that sends none is allowed, so an older app still links). Different
memory rules are refused like a different backup format, naming the side on the lower rule: each device replays cards under its own rule.
iPhone ↔ iPad keeps its same-version rule.

---

## 6. Architecture

```
 YouTube / Netflix / Apple Music tab            Onigi Reader pages
┌──────────────────────────────┐              ┌──────────────────────────────┐
│ MAIN-world script            │              │ Study, the text reader       │
│  reads the player's tracks,  │              │ player (local video)         │
│  time, seek                  │              │ Study (designed for the PC)  │
│        ▲ window.postMessage  │              └──────────────┬───────────────┘
│ content script (isolated)    │                             │
│  overlay + popup in a        │                             │
│  shadow root (DOM React)     │                             │
└──────────────┬───────────────┘                             │
               │ chrome.runtime ports (RPC)                  │
               ▼                                             ▼
        ┌──────────────────────────────────────────────────────────┐
        │ service worker: routing, downloads (subtitles, Jimaku,    │
        │ LRCLIB), offscreen lifecycle, alarms                      │
        └──────────────────────────┬───────────────────────────────┘
                                   ▼
        ┌──────────────────────────────────────────────────────────┐
        │ offscreen document → dedicated DB worker                  │
        │  SQLite wasm: user.db (OPFS, opfs-sahpool) + dict (memory)│
        │  services/db, utils/sentence, deinflect, srs (shared code)│
        │  KanjiApp link (WebSocket to the phone)                   │
        │  local AI requests (Ollama on 127.0.0.1, translation only)│
        └──────────────────────────────────────────────────────────┘
```

### 6.1 Extension parts

| Part | Runs in | Does |
|---|---|---|
| `background` | MV3 service worker | Routes RPC to the DB worker; creates and closes the offscreen document (`ENSURE_DB`, `CLOSE_DB`); opens or focuses Study from the toolbar button (`runtime.getContexts`, no `tabs` permission); LRCLIB fetches; Ollama requests and unloading; alarms for the KanjiApp link; the any-page registration |
| `offscreen` + `db.worker` | Offscreen document (reason `WORKERS`) and its worker | Owns SQLite; runs the shared services; answers RPC; holds the WebSocket to KanjiApp |
| `youtube-main`, `netflix-main`, `applemusic-main` | Content scripts, `world: "MAIN"` | Read the page's player: track list, track URLs or lyrics, current time, play / pause / seek. They patch nothing but a `fetch` / XHR observer where a spike showed it is needed (6.6) |
| `youtube`, `netflix`, `applemusic` content | Content scripts (isolated) | Overlay, popup, keys, the time-following loop, the panel (transcript, lyrics, cards, 4.5–4.6). They talk to the MAIN-world scripts through `window.postMessage` and to the worker through RPC |
| `bootstrap` + `anypage` content | Content scripts registered at runtime under an optional permission (pc-sources.md V6) | Shift + hover popup, "Underline this page" |
| `player` | Extension page | Local video + subtitle file (pc-sources.md V3) |
| `text` | Extension page | The text reader and EPUB (pc-sources.md V7, V10) |
| `study` | Extension page (full tab) | Study (4.9), settings, backup, the KanjiApp link |

The overlay is mounted in a shadow root, so the site's CSS doesn't leak in and ours doesn't leak out. There is no
side panel and no toolbar popup: the transcript sits in the page (a see-through drawer on Netflix), and the toolbar
button opens Study. A Crunchyroll script is designed in `docs/later.md` 5.5.

WXT points `@` at its `srcDir`, so `srcDir` is the repo root, entrypoints are in `reader/entrypoints`, auto-imports are
off (they would scan KanjiApp's `components/`), and `webExt` is off (branded Chrome ignores `--load-extension`).

### 6.2 The database in the extension

- **Engine**: the official `@sqlite.org/sqlite-wasm` build, opened in the DB worker. It needs FTS5 and the JSON
  functions (`json_each` is used by the breakdown); spike S1 found both, and its checks are kept in
  `reader/src/db/__tests__/open.integration.test.ts` (deserializing the 39 MB dict.db takes about 6 ms).
- **user.db**: in OPFS through the `opfs-sahpool` VFS, which allows one connection and suits a single owner.
  Migrations are `USER_MIGRATIONS` from `services/db/userSchema.ts`, as on the phone (`PRAGMA user_version`).
- **dict.db**: copied into the extension package at build time (`reader/public/dict.db`, from `assets/dict.db`).
  At startup it is fetched from the package and loaded into memory with `sqlite3_deserialize` into an attached
  `dict` schema (`ATTACH ':memory:' AS dict`, then deserialize). It is **not read-only**: `BEGIN IMMEDIATE` locks every
  attached schema and fails on a read-only one; it is writable in memory and nothing writes to it. It doesn't need
  copying into OPFS, and there's no version file to manage: the package is the version. `open.ts` prepares the
  connection with the shared `prepare.ts`; `engine.ts` adapts sqlite-wasm to the shared `Database` interface (also
  used by the tests on Node).
- **One owner**: the worker runs in the offscreen document, started by the background on a client's request, so
  Study tabs and the overlay share one connection (`opfs-sahpool` allows one; pool `onigi-reader`). It serves several
  named clients, each with its rights (6.3, 10.3).
- **Idle stop**: with no Study tab connected and no request for 10 minutes, the offscreen document asks the background
  to close it (`CLOSE_DB`, accepted only from the offscreen page itself), freeing the dictionary's memory; the next
  subtitle track or Study tab starts it again (a second or two).
- **Startup in Study** (`src/study/boot.ts`), as the phone's: memories rebuilt from the review log, speech settings
  loaded, the daily safety copy saved, then the daily copy to the backup folder (below).
- **Persistence**: the `unlimitedStorage` permission, so the extension's storage is never evicted. Safety copies
  (naming and pruning from `utils/safetyCopies.ts`) are written as files into OPFS.
- **What lives outside user.db**: everything else the extension stores is listed in one registry,
  `reader/src/data/pcStorage.ts`: each `chrome.storage.local` key, page `localStorage` key and IndexedDB database, with
  its kind. *History* (`stats`, `watchLog`, the lookups, the word tally, the song and subtitle-file memories with
  the files' texts, the recent texts) and *preferences* (`daily`, the AI and link settings, the overlay's on/off flags,
  the furigana mode, the Save-to choices, theme and the journey's sound) go in the PC file. *Caches and transient state*
  (`linkStatus`, LRCLIB and AI results, IndexedDB) do not,
  and a *secret* never does (10.5). A vitest test scans `reader/src` for storage key literals and fails on any that is
  not in the registry, so a future key can't silently miss the file.
- **The PC file** (`reader/src/data/pcFile.ts` pure, `pcFileStore.ts` the storage side; Data → PC file): `{ format:
  "onigi-pc", version: 1, exportedAt, readerVersion, parts }`, one part per kind of history. Each part is checked by
  the validator its own store already uses; a damaged part is left out and reported, the others still load, and an old
  `onigi-shop` file (the shop is gone) loads as a file with nothing in it, and a `shop` part in a newer-format file is ignored
  like any part this build does not know. **Loading merges and never takes anything away; loading
  the same file twice changes nothing.** Stats days, song and subtitle-file memories
  and recent texts are the union (on the same day or key this PC wins; the later opening wins for a text); lookups and
  the word tally take the larger count per word (and source); the watch log takes the larger seconds per day and the
  word counts of the later reading; a subtitle file's text is kept only while its entry survives the cap; choices are
  filled in only where this PC has none. Saved-words choices keep what they ticked but not the lists: a list's id
  belongs to one device's database (lists meet by name), so ids from another PC could point at a different list.
  After a load that wrote something Study reloads, so every cached store reads what was written. The file is up to
  50 MB (saved subtitle files and texts); the download is named `onigi-pc-YYYY-MM-DD-HHMM.json`.
- **The backup folder** (`reader/src/data/backupFolder.ts`; Data → Backup folder): the learner chooses a folder once
  (`showDirectoryPicker`, handle kept in IndexedDB `onigi-reader-backup`). When Study starts, after the safety copy, a
  day with no copy there gets two files, `kanjiapp-backup-YYYY-MM-DD.json` and `onigi-pc-YYYY-MM-DD.json` (the
  learner's local day), the newest 7 of each kept, and the backup date (`setLastBackupAt`, user.db `device_state`) is set as a download does. Naming, due and
  pruning are `utils/folderCopies.ts`: the names hold the day alone, so a file the learner downloaded by hand (with the
  time in its name) or anything else in the folder is never pruned. It never throws and never blocks studying. Chrome
  asks for the folder's permission again after a restart (unless "Allow on every visit" was chosen) and only a click can
  answer, so then Data and Today show an "Allow the backup folder" button and no copy is made until it is pressed.
  This folder is the one copy that survives removing the extension. A `clips` folder inside it also gets the audio
  clips (`reader/src/clips/clipFolder.ts`): each clip once, under its hashed name, nothing taken away.
- **Prepared songs** (`reader/src/ai/song/store.ts`): IndexedDB `onigi-reader-song-prep`, a cache in `pcStorage.ts`: the
  AI's English, hashes of the lines and the run's state, no lyrics. Never in the PC file, the backup or a sync; over the link only
  as the file of a song the phone asked for (songs.md 18).
- **Audio clips** (`reader/src/clips/`; pc-sources.md V12): one WebM / Opus file per saved line in the extension's file
  system, `clips/<16 hex digits>.webm`, the digits a hash of the line's `savedLineKey`. Registered in `pcStorage.ts`
  (area `opfs`, kind `recording`): never in the PC file, the KanjiApp backup, the link or a sync, so a clip exists on
  the PC that recorded it. Written and read only through the `api` level's `saveClip` / `getClip` (a content script
  cannot see this file system) or directly by an extension page; a clip is saved only for a line that exists, and only
  WebM bytes. Mined lines and Words ask before deleting a line, since the deletion syncs and its local recording is lost.
- **Dictionary check**: `SUPPORTED_DICTIONARY_SCHEMA` as on the phone. The worker refuses to start on a
  mismatch, with the same message.

### 6.3 RPC

Two levels over one `chrome.runtime` port per client (who may use which: 10.3):

Both are typed in `reader/src/db/protocol.ts`; the sender's origin decides which a client gets.

- **`sql`**: `getAllAsync`, `getFirstAsync`, `runAsync` and `execAsync`, forwarded as they are, for extension pages
  only. Study's pages use it through a proxy `Database` (`client.ts`, `startDatabase`, set with `setDatabase`), so
  they can call any `services/db` function (queues, grading, lists, search) unchanged.
- **`api`**: higher-level calls run inside the worker, so a subtitle track is one message, not hundreds, each checked
  argument by argument (`checkApiRequest`) and each a thin wrapper over shared `services/db` functions: `breakdown`
  (up to 10,000 lines of 500 characters), `knowledge` (word ids), `setKnown`, `setKnownMany`, `places` and `save`
  (Save to…, adds only, never removes; up to `API_LIMITS.bulkWords` words), `saveLine`, `minedKeys` and
  `deleteLine` (a line mined on its own; `deleteLine` takes back only a line with no word). `apiClient.ts` gives a content script these
  calls, connecting on the first one and again after the offscreen document went away (a call caught by it closing
  is sent once more).

**Transactions across clients**: `runInTransactionAsync` queues transactions within one JS context, but the
overlay and Study are separate contexts. The worker therefore treats `BEGIN IMMEDIATE` from a client as a lock:
other clients' statements wait until that client's `COMMIT` or `ROLLBACK`. If the client's port disconnects
first, the transaction is rolled back. `transaction.ts` doesn't change.

### 6.4 The shared code boundary

Shared and free of React Native and Expo:
- every file in `utils/` except `speech.ts`;
- `services/srs/`;
- the `services/db` files that take the database from `getDatabase()` (`connection.ts`, typed with the `Database`
  interface of `dbTypes.ts`).

The platform-bound pieces were split:

| Piece | Phone | Reader |
|---|---|---|
| Opening the database | `services/db/database.ts` (expo-sqlite, the dictionary copy) | the worker's opener (`reader/src/db/open.ts`, `engine.ts`) |
| Backup files | `backupFiles.ts` (share sheet, document picker) | download / upload in `reader/src/data/` |
| Snapshot, merge, apply | shared: `backup.ts`, `syncMerge.ts`, `syncApply.ts` | the same |
| Startup, FSRS parameters, safety copies, sync | `startup.ts`, `fsrsParameterLoading.ts`, `services/safetyCopies.ts`, `services/sync.ts` | `src/study/boot.ts`, `src/data/` |
| Speech | `utils/speech.ts` (expo-speech) | Web Speech API (6.10); the text cleaning is shared (`utils/speechText.ts`) |
| Colours | `constants/colors.ts` | generated CSS variables (7.2) |

The reader's pen input doesn't need `services/nativeInput.ts`: DOM pointer events say pen or mouse, and the answer goes
to the shared `pencilModeDecision` (`utils/ink.ts`). A lint rule (`no-restricted-imports` in `eslint.config.js`) forbids
`react-native`, `expo`, `expo-*` and `@expo/*` in the shared files, so the boundary can't erode silently.

### 6.5 The subtitle pipeline

```
site adapter / file ──► Cue[] ──► clean ──► offset ──► breakDownTrack (worker, one batch) ──► lines ──► overlay / transcript
                                                              │                                ▲
                                                              └── knowledgeFor(wordIds) ───────┘  (redone on any known-word change)
```

- **Cue model** (`reader/src/subtitles/types.ts`): `{ startMs, endMs, text, ruby?: { start, end, reading }[] }`.
- **Parsers**: YouTube json3, IMSC 1.1 / TTML (Netflix), WebVTT, SRT, ASS (dialogue lines; styling and override
  tags dropped), LRC (lyrics: `[mm:ss.xx]` lines, several times per line, `[offset:]`, word timings kept for
  later). Every parser normalises `\r\n` to `\n` (constraint 3), applies NFC and removes a BOM.
- **Cleaning** (`reader/src/subtitles/clean.ts`, pure, unit-tested):
  - Speaker labels like （太郎） at the start of a line become a label, not text.
  - Sound descriptions like ［拍手］ 〔笑〕 and ♪ marks are left out of the breakdown but still shown.
  - Line breaks inside a cue are joined.
  - Readings in parentheses after kanji (漢字(かんじ)) and Netflix's ruby become reading hints. Readings are the
    best source for names.
- **Breakdown**: `breakDownTexts` (`services/db/breakdown.ts`) already does all lines with one dictionary query.
  The result (pieces with `start` offsets) is cached per track in IndexedDB, keyed by track id + dictionary
  version, so reopening a video is instant. Knowledge isn't cached: it's one cheap query over the track's word ids.
- **Time-following**: a `requestAnimationFrame` loop reads the clock (the `<video>` element, or the Netflix
  player API), adds the file's offset, and binary-searches the cues. Seeking goes through the site's player:
  writing `currentTime` on Netflix breaks playback (error M7375).

### 6.6 Site adapters

A site is one row in `reader/src/sites/registry.ts` (id, name, match patterns, video or music, what its saved lines
are called, whether it has series and whether sound can be recorded), a small adapter, and three short entrypoints.
Everything else is shared:

| Shared | Where | What it owns |
|---|---|---|
| A video site | `sites/shared/videoSite.ts` (`startVideoSite`) | Changing video, on / off, the English line, the caption events, the line following the clock, hiding the site's captions, subtitle files, the player for keys and saved lines, and what is said when nothing arrives |
| A song | `sites/shared/songSession.ts`, `SongColumn.tsx`, `lrclibClient.ts` | Which lyrics win, LRCLIB, the corrected search, a `.lrc` file, timing, the column and its one-line notes |
| The interface | `overlay/mount.tsx` (`mountOverlay`) | The line, the 鬼 button, the transcript and the lyrics, each in a closed shadow root at the place the site gives; the page's theme |
| The page scripts | `sites/shared/messages.ts`, `pageSide.ts` | Tag, direction and shape of every message; reading the player's own requests; sending again what was seen |

A video adapter (`VideoAdapter`) gives `video()`, `videoId()`, `title()` and `show()`, and where they apply
`adShowing()`, `captionCss`, `navigationEvent`, `songs` and `captions` (`read` a page message, `ask` for the Japanese
track, `release` it, `parse` the file). **The adapter owns the clock**: `now()` and `seek(seconds)` default to the
`<video>`'s time, and everything else reads the time through the player (`overlay/player.ts`), never from the video.
An adapter without `captions` is a site we cannot read: it still gets the button, the transcript, the keys and the
learner's own subtitle file (`sites/__tests__/fileOnlySite.test.ts`). `sites/__tests__/siteContract.test.ts` runs
over the registry, so a new row fails until it is complete. `node scripts/sites.mjs` (in `reader/`, after a build)
drives the built extension on stand-in pages for all three sites in headless Chrome; it proves our side, not that the
real sites still behave as the stand-ins do.

Sites change without notice, so each adapter is small and covered by a fixture test (section 11). Spikes S3
(YouTube), S4 (Netflix) and S-AM (Apple Music) confirmed the approaches below. Crunchyroll and Jimaku are designed, not
built (`docs/later.md` 5.3–5.5).

- **YouTube**: the track list (`captionTracks`) is in the player response. Downloading a track now needs the
  player's own proof-of-origin token (`pot`) on the timedtext URL; without it the response is empty. So the page side
  turns the Japanese track on through the player API and reads the player's own json3 response (a `fetch` / XHR
  observer on `/api/timedtext`). ~~Calling `youtubei/v1/player` as the Android client~~ was dropped (28 October 2026):
  it means posing as another app to get past a bot check. Auto-generated tracks have no punctuation and more errors:
  labelled "auto-generated", never chosen over a manual one. Ads play in the same `<video>`, so no line shows while one
  does. Music videos get lyrics from LRCLIB (`sites/lrclib.ts`) when they have no Japanese captions made by people.
- **Netflix**: the page side reads the track list and the subtitle files' URLs from the player state (internal
  objects, with no contract) and downloads the IMSC 1.1 file itself: no host permission. Image-based tracks have no
  text, which is said, and a subtitle file works instead (4.4). The video is encrypted, so no sound is recorded
  (the registry's `clips: false`).
- **Apple Music** (`sites/applemusic/`, spike S-AM, 4.6.1): a MAIN-world hook keeps the player's own
  `…/songs/{id}/syllable-lyrics` (or `…/lyrics`) TTML; `MusicKit.getInstance()` gives now-playing, the account
  storefront and `seekToTime`; the clock is the page's `<audio>.currentTime` (MusicKit's time is whole seconds). The
  lyrics column takes the place of Apple's lyrics sidebar; the 鬼 button sits in the corner of the page. Same keys, on /
  off and light or dark page as on the video sites (no line on a picture, so nothing to hide or repeat).
- **Local file** (the `player` page): its own `<video>` with a file from disk; the title and episode come from
  the file name (`[Group] Show - 03.mkv`).

**States**, each one line in the button's menu or the lyrics column: looking for subtitles; no Japanese subtitles (or
none at all); no Japanese subtitles on a live stream; subtitles are images; they didn't load (after 25 s, ads not
counted, with **Try again**); off; a song with no synced lyrics (with the search and file tools), with a hint to sign
in when Apple Music says the learner isn't. LRCLIB out of reach (no network, 429 or 5xx) is said as that, with **Try again**,
and nothing is kept.

**Adding a service**

1. A row in `sites/registry.ts`; its saved-line kind in `utils/savedLines.ts` (`SOURCES`, with the link back).
2. `sites/<id>/contentSide.ts` with the adapter; `bridge.ts` and `pageSide.ts` only when the page must be asked.
3. Entrypoints `<id>.content/index.tsx` (`mountOverlay` with its anchors) and, for a page script, `<id>-main.content.ts`.
4. A line in `siteContract.test.ts`'s `PARTS`, fixtures of the real page's answers, and a stand-in page for the harness.
5. A new match pattern is a new permission the learner sees: ask first (10.1).

What the next three would need. What is said about them here was read (September–October 2026), **not tested**:

- **Crunchyroll**: nearly all titles have no Japanese track (third-party sources; one says a small subset has Japanese
  CC), so the file-only adapter with the learner's `.ass` / `.srt` is the real use. Still to find: which frame holds the
  `<video>` (the content script must run there), the show and episode on the page, its own keys (S5).
- **Disney+**: asbplayer's compatibility page (https://docs.asbplayer.dev/docs/compatibility/) says seeking and timing
  are broken there: the `<video>`'s time is not the programme's. The adapter needs its own `now()` and `seek()` from
  the player before anything else works; then the captions' source, and whether the picture is encrypted (`clips`).
- **Prime Video**: the same page says timing can be about 30 s off, so also `now()` / `seek()`; then the captions'
  source, the title and episode, and one match per country domain.

#### 6.6.1 The overlay on YouTube, as built

- **Captions** (option 1 above, spike S3): the page side observes the player's own `/api/timedtext` responses (XHR and
  fetch; json3 only, translated tracks skipped) and turns the Japanese track on through the player API (people-made
  first, then auto-generated). It keeps what it saw per video and sends it again when the content script says hello.
  As soon as the track has arrived it puts YouTube's captions back as the learner had them: YouTube saves the last
  CC choice for every later video, so leaving Japanese on would turn captions on everywhere (found in the learner's
  Chrome, 28 October 2026).
  Every bridge message's shape and size is checked (`bridge.ts`); a faked one can at worst show wrong subtitles.
- **The line**: parsed (`src/subtitles/json3.ts`, the limits of 10.2), followed by the video's clock (`cueIndexAt`
  every frame, plus the video's own events when frames are throttled; nothing during ads), YouTube's captions hidden
  under it. It keeps one height above YouTube's controls (a line that moved when they show would slip away from the
  mouse), and its clicks stop at the shadow root, so YouTube doesn't also act on them.
- **Cleaning** (`src/subtitles/clean.ts`, tested): a speaker label at the start of a line, （太郎）, becomes a small
  tag; sound descriptions (［拍手］, 〔笑〕, (door slams)) and ♪ are left out of the breakdown but shown dimmed; a reading
  after kanji, 漢字(かんじ), leaves the text as a reading hint (kept on the cue, not used by the breakdown yet); line
  breaks inside a cue are joined.
- **Words**: the track is broken down in the offscreen document in batches of 200 lines (`src/overlay/track.ts`),
  then the learner's knowledge of its words is read. Each batch's breakdown is kept in the extension's own IndexedDB
  (`src/db/breakdownCache.ts`, keyed by the build and a hash of the lines, 400 batches, least recently used out), so
  reopening a video skips it: a 300-line track took 436 ms the first time, 36 ms the next. Each word is a button with furigana (over the words not known
  yet, over all, or none: the badge's switch, kept per PC) and an underline in KanjiApp's new / learning colours.
- **The popup**: a click pauses the video and opens the word's card above the line: dictionary form with furigana,
  reading, estimated JLPT, the conjugation (steps and in English), the first meanings, Known (KanjiApp's mark, so it
  travels with a merge). Esc or a click elsewhere closes it and plays on.
- **The 鬼 button** in YouTube's control bar, beside CC and the settings (`src/overlay/ControlButton.tsx`): it hides
  with the controls and stays in full screen. Its menu: what was found ("日本語 · 232 lines · 12% of 380 words
  known"), furigana (new words / all / off), the transcript, hiding the line, auto-pause, all keys, off / on. Off, the
  button stays, dimmed, to turn the overlay back on. (A badge over the video, the first version, was in the way.) A
  key's note shows for a moment above the line.
- **Save to…** (4.7, `src/overlay/save.ts`, `SavePicker.tsx`): in a word's card, My words and lists (the channel's
  own, "<channel> · words", made on the first save; any other); the choice is remembered per channel, so X saves the
  next word straight there and ▾ asks again. Two `api` calls, `places` (one statement for where the words are)
  and `save` (adds only, never removes),
  over the shared `addMyWords` / `addWordsToList` / `createCustomList`, so the phone gets them with a merge.
- **Saved lines** (5.2; KanjiApp 2.3): "Keep this line with it" in the picker (one word, on by default,
  remembered per channel with the rest) sends the line with `save`: its text, the video's English for it, the
  video id and title, start and end (`LineToKeep`, checked field by field: a known source kind, a plain video id,
  sane times). The shared `saveLine` stores it in `mined_sentences`, keyed by `savedLineKey`. Study shows a word's
  lines in its pane ("From your videos") and all of them in Mined lines (its own place in the rail since the redesign's P2,
  `study/MinedView.tsx`, grouped by source; pc-redesign.md 5), each with a link to the video at that second and
  delete. There the chosen line is studied beside the list (`study/words/SavedLineStudy.tsx`): its words with furigana and glosses (a click opens the word), the English, how
  it is built, and each grammar pattern it uses as a refresher (meaning, formation, points; least basic first), one
  click from the Grammar page. KanjiApp shows them on the word page, the flashcard back and Words → Saved lines;
  backup v11 and the sync merge carry them (deletions as tombstones).
- **Readings from the file** (breakdown.md 2, `src/subtitles/hints.ts`): a reading the subtitles give (漢字(かんじ), kept by the
  cleaning) wins over the breakdown's: over one word it becomes the furigana (or picks the alternative read that
  way); over several pieces, a name the dictionary split, they become one piece outside the dictionary, read as the
  file says, counting neither for nor against the words known. Tested on the real breakdown (鬼塚(おにづか)さん).
- **The English line** (E, or the 鬼 menu; off at first, kept per PC): when the video has English subtitles made by
  people (`pickEnglish`; never auto-generated English or YouTube's machine translation, D6), the page side turns that
  track on for a moment right after the Japanese one has arrived, the observer keeps it, and captions go back to what
  the learner had (after 6 s at the latest). The two tracks are timed separately, so each English line goes with the
  Japanese line it overlaps most and any other it covers half of (`src/subtitles/english.ts`, `alignEnglish`;
  sounds like [Music] dropped). Shown under the line, under each transcript line, and always in a line's card.
- **Clicks inside**: a window listener can't see into a closed shadow root (the event's path stops at the host), so
  "inside the menu or card" means "on our host" (`src/overlay/inside.ts`).
- **The transcript** (4.5, the 鬼 menu; `src/overlay/Panel.tsx`, `panelState.ts`): at the top of YouTube's right
  column, the player's height, above the recommendations (hiding them makes YouTube rearrange the page: comments move
  right, recommendations under the video). Every line with its time, its words not known yet underlined, ● on lines
  with exactly one (i+1); a click jumps there; the line being spoken stays in view unless the learner has just
  scrolled. Above it, "New words in this video", most frequent first: a click jumps to the word's first line, ✓ marks
  it known. **Select several…** picks words (All, Invert, None) to mark known at once (with Undo) or save with the same
  Save to… picker (`setKnownMany`; `places` and `save` take a list of words, up to `API_LIMITS.bulkWords`). A way
  to finish a video: select the words to learn, Save, Invert, ✓ Known. Each line has an ⓘ (on hover and on the spoken
  line), and **B** (or the ⓘ) opens the spoken line's, without pausing or playing the video (the learner pauses it themselves): its **sentence card** under it (`src/overlay/LineCard.tsx` over the shared
  `sentenceCards`: type and politeness, phrases with roles and English, notes, the grammar patterns found); the list
  stops following the video while a card is open. Follows YouTube's light or dark page. Anchored at `ytd-watch-flexy #secondary-inner`: a bare
  `#secondary` also matches the loading skeleton's.
- **Keys** (7.5, captured before the page's own, never while typing or composing, only with Japanese lines loaded):
  A / S / D previous, same and next line (`jumpTarget`), E English, B the line's card, X save the open word (else the
  line), Esc close. Everything else is in the 鬼 menu: furigana, transcript or lyrics, hide the line until pointed at
  (for videos with Japanese burned into the picture), pause at the end of each line, **Repeat this line 3 times**
  (shadowing, `overlay/repeat.ts`; not on songs), the subtitle file and its timing, off / on.
- **On / off** for this PC (`src/overlay/enabled.ts`): **Turn Onigi Reader off** in the 鬼 menu. Off, the overlay turns nothing on:
  no line, no keys, and YouTube's captions go back to what they were before it turned Japanese on (off, or the
  learner's own track; the page side remembers it per video). The 鬼 button, dimmed,
  turns it back on. The setting is read before anything is turned on.
- **Long transcripts follow the video**: from
  `FOLLOW_FROM_LINES` (150) the list shows 3 lines before the spoken one and 12 after (`followWindow`,
  `src/overlay/panelState.ts`), with "↑ N earlier lines" / "↓ N later lines" (15 at a time, closed again once the
  video moves on and the list was left alone 5 s) and **Whole script / Around now** in the header; an open card
  always stays in. Songs and short videos keep the whole list. The list scrolls only itself (`scrollWithin`), never
  the page: `scrollIntoView` moved Netflix's whole player.
- **Mined lines and the line's grammar** (KanjiApp 2.11.0; 4.2, 4.7): ＋ on hover at the end
  of the line, beside ⓘ in the transcript and lyrics, and X save a line with no word (`saveLine` / `deleteLine` in
  the `api`, `src/overlay/mine.ts`, Undo for 5 s). The word popup ends with a quiet "Grammar:" row and the ⓘ card
  with grammar names, each opening the refresher (`src/overlay/GrammarCard.tsx`, styles in
  `src/overlay/grammar.css` for all three sites and Study). Study: the grammar pane shows the MNN lesson and the
  points; a saved line's "Grammar" lists its patterns.

#### 6.6.2 The overlay on Netflix, as built

From spike S4 (4.1.1). `reader/src/sites/netflix/`, entrypoints `netflix-main.content.ts` and `netflix.content/`;
matches `www.netflix.com/*`, no new permission.

- **Page side** (`pageSide.ts`, MAIN world): the current session's player; the track list; each file's URL from
  the session's state (by `trackId`; the next episode's tracks are skipped), choosing a track for a moment only
  when its URL isn't there yet, the learner's own put back; downloads the Japanese and English IMSC itself (the
  signed URL never leaves it); the title from the player's metadata; `seek` / `play` / `pause` on request. What it
  sent is kept per video (3), so turning the overlay off and on downloads nothing again.
- **Bridge** (`bridge.ts`, tested): checked messages, `pickJapanese` (text, plain subtitles before CC, never
  forced or image), `imageOnly` (the image-track message), `pickEnglish` (never the forced signs-only track),
  `describeTitle` ("Show · S1 E13 Episode", the show for Save to…'s memory).
- **Content side** (`contentSide.ts`): the same line, popup, keys, English line, Stats' watch log
  (`startWatchRecorder`) and saved lines (`source_kind` 'netflix', the episode id) as on YouTube; the clock is the
  `<video>`, seeking goes through the page side. Netflix's own captions (`.player-timedtext`) are hidden while ours
  show. Navigation: the URL, checked every second (Netflix has no event).
- **Parsing**: `src/subtitles/imsc.ts` (ticks, offsets, clock times; ruby roles read from the `<style>`s; `<br>`
  rows). `cleanLine` now carries a file's ruby through every removal and join (each character keeps its offset in the
  raw line), and takes speaker labels at the start of any row.
- **Where things sit**: the line in `[data-uia="player"]` (higher than on YouTube, clear of the 135 px control
  bar); the 鬼 button before Netflix's audio-and-subtitles button (`autoMount`: the bar is only in the page while the
  controls show); the transcript as a drawer over the right of the picture (Netflix has no column beside it), sized
  from its host (`Panel`'s `fitTo`).
- Not seen yet: an image-only Japanese track.

### 6.10 Speech

The reader speaks with the Web Speech API (`lang: 'ja-JP'`), using the cleaning shared with `utils/speech.ts`.
Voice choice follows `utils/voices.ts`'s idea (most natural first): Chrome's online Japanese voice, or the
Microsoft Japanese voices installed on Windows. The `speech` settings stay per device.

---

## 7. UI

The design and its reasons are in `docs/pc-redesign.md` (the brief, the scales, what each page is for). This section is
the short form.

### 7.1 Principles

Onigi Reader is a quiet desk tool, not a dashboard, designed for the PC on its own terms (2,560 × 1,440, dark first).
Nothing is copied from KanjiApp's phone screens because it exists there.

- **A page answers one question, and the answer comes first** (pc-redesign.md 4).
- **Structure from columns, headings and alignment.** A box is for a real object (a flashcard, a popup, a result).
- **One frame.** Every page starts at the same edge; tables take the full width, reading pages a line length.
- **Few keys** (7.5): what is done hundreds of times has a key; the rest is a click or Ctrl+K, which runs actions as well
  as searching.
- **Hover, several panes, density where it helps**: previews of words and kanji wherever they appear; a list and its
  detail side by side; sortable, filterable tables; Shift / Ctrl-click to select several, drag onto a list, right-click
  menus.
- **The pen**: a large canvas, pressure, real pen detection.
- **The overlay looks up and collects; Study is where studying happens.** While a video plays, one line and nothing
  else, quiet until hovered. The popup is the glance, sized from the line; one key opens the line's card in the panel.
  Panels sit beside the picture (or, on Netflix, as a see-through drawer), at a width the learner drags. Everything the
  reader adds to a site is one family: dark, with the shared buttons.
- **One filled primary per screen**; no full-width filled bars, no solid Start blocks.

What stays the same as KanjiApp is what the learner's data *means*:
- **Word-state colours**: new indigo, learning amber, known sage. Vermilion is a miss, never a word state.
- **Kanji box colours** (`leitnerColor`) and box names (`leitnerName`); never "Box N".
- **Words for shared things**: "list" (never "tag"), "My words", "Tricky kanji", "Keeps slipping", the な / い colouring of
  adjectives.

### 7.2 Tokens and fonts

- **Colours** come from `constants/colors.ts`, so both apps change together. `npm run theme`
  (`reader/scripts/theme-css.mjs`) writes them (light and dark) as CSS variables to `src/ui/theme.css`, and the dark
  palette plus `OVERLAY_COLORS` to `src/ui/overlay-theme.css` (both generated and gitignored, imported first). The
  extension pages' dark ground is a cool grey of the reader's own (`scripts/desktop-palette.mjs`, in `theme.css` and
  `player-theme.css`); nothing drawn on a site gets it. No hex literals in the reader's CSS. Small coloured text uses the `*Text` shades.
- **Scales** (pc-redesign.md 3): type 12, 13, 15, 18, 22, 28 px (`--text-display` 40), `--ja-scale` 1.2 on Japanese beside
  English, spacing 4, 8, 12, 16, 24, 40 px, `--reading-width` about 1,000 px, in `src/ui/tokens.css`; the overlay's scale,
  measured from the line, in `src/ui/overlay-scale.css`. The extension pages also load `src/ui/desktop.css`: the same
  names grow from 1700 and 2200 wide (body 16 and 19), with the rail, frame and control sizes. `ui/__tests__/cssScale.test.ts` fails on a literal outside them.
- **One `.button`** (`src/ui/base.css`, variants set `--button-color`) on every page and in the word popups; the video
  controls stay their own.
- **Fonts** (Hiragino isn't installed on Windows): headwords `"Yu Mincho", "Noto Serif JP", serif`; UI `"Yu Gothic UI",
  "Meiryo", sans-serif`; Latin `system-ui`.
- **Over video** the overlay is dark (light text on a translucent `#14120F` band) on any page. Study and the text reader
  follow the PC's theme (System / Light / Dark).

### 7.3 Sketches

Subtitle overlay (bottom of the video):

```
                    の         い
      もう 食べられなかった って 言ってた じゃん
           ━━━━━━━━━━          ┄┄┄┄┄┄
      "You said you couldn't eat any more."
```

(━ new word, ┄ learning; the 鬼 button in the site's control bar holds the menu.)

Word popup (anchored above the clicked word; headword about 0.6 of the line's size, body 0.35, as wide as its content
up to about 40% of the picture, then it scrolls inside):

```
┌────────────────────────────────────────────┐
│ た べ る                          🔊  ✓ Known │
│ 食べる     ⌐‾\_  る-verb · N5 · core 112    │
│ to eat; to live on                         │
│ 食べられなかった = 食べる → can → not → past │
│ 食  eat · food            ▮ Confident      │
│ ⬇ Save to My words + Frieren · words   ⋯   │
│ Grammar: 〜なかった                          │
└────────────────────────────────────────────┘
```

The panel beside the video (transcript, 30% of the window at first):

```
┌ Frieren · episode 3 ───────── 72% known ┐
│ New words in this episode (38)   Save…   │
│ ──────────────────────────────────────── │
│ 03:12 ● もう食べられなかったって言ってた… ⓘ │  ● = one new word
│ 03:15   そうだっけ？                      │
│ 03:18   ...                              │
└──────────────────────────────────────────┘
```

### 7.4 Study layout

```
┌───────────┬──────────────────────────────────────────┬─────────────────────────────┐
│ Today     │ Words                  🔍 Ctrl+K   ⚲ filter│ 食べる  たべる   ⌐‾\_  ✓ Known │
│ Practice  │ ● 食べる  たべる  to eat   N5  Frieren 3 │ to eat; to live on          │
│ Read and  │ ┄ 頃      ころ    time     N4  Frieren 3 │ forms                       │
│  watch    │   静かな  しずか  quiet    N5  YouTube   │ 食べない  食べた  食べられる │
│ Mined     │ ● 渋々    しぶしぶ reluctantly  Frieren 3 │ where you met it            │
│ Library   │ …                                        │ 03:12 もう食べられなかった…  │
│  Words …  │ 3 selected:  Mark known · Save to… · ⌫   │ the kanji  食 ▮ Confident    │
│ Stats …   │                                          │                             │
└───────────┴──────────────────────────────────────────┴─────────────────────────────┘
```

- A grouped rail (216, 250 or 296 wide; Mined lines under Read and watch; a Search button for Ctrl+K), the pages in one
  centred frame with a shared header, and a detail pane beside the content (never over it). pc-next/README.md D1.
- Sessions (flashcards, writing, drills, a list's words) take the full window: the rail is hidden while a round runs
  and on its summary. The writing canvas gets most of the screen, with the prompt beside it.
  A card, a prompt and the rating bar keep their place from front to back to the next; long details scroll on their own.
- Today shows what is left with one Start over a still landscape, then the queues beside the calendar. Practice puts
  cards and words left, drills and writing right.
- Mined draws 200 lines at a time ("Show N more"), always enough to hold the chosen one.
- Mined's sources are a filter on top (a search box past 8 of them); at 1250 and below the chosen line shows alone, with
  a Back. A studied sentence reads: Japanese, English, grammar, how it is built.
- Words and Kanji: at 1250 and below an open word or kanji has the page to itself, with a named Back; the list stays
  underneath as it was.
- Dialogs only for real choices (Save to…, Merge a file); everything else happens in place.
- Settings and Data list their sections at the left and show one form (`SectionNav.tsx`); the others stay mounted and
  hidden, so nothing typed is lost, and the trail brings the chosen one back. At 1250 and below the list runs on top.
- Daily shows the month beside the games; the text reader and the local video page put what was opened before beside
  the start.

### 7.5 Keyboard shortcuts

Few keys, each meaning one thing everywhere; the only combination is Ctrl+K. The list lives in
`reader/src/ui/shortcuts.ts` (**?** in Study, **Keys** in the 鬼 menu on a video); a key added in code is added there.
`study/__tests__/keys.test.ts` fails on a key Study handles that is not listed.

| Where | Keys |
|---|---|
| Everywhere in Study | Ctrl+K search and actions · ? the list · Esc close, end the round · ↑ ↓ ← → previous / next item · Enter in a text field |
| In a round | Space show, then next · 1 2 3 4 answer or rate (of two: 1 and 3) · U undo the last rating · P hear it again |
| On a video or song | A S D previous, same, next line · E English · B the line's card · X save the open word, else the line |
| Local video also | Space play / pause · ← → seek · F full screen |

Everything else is a click: a button, a menu item or a Ctrl+K action. No key acts while the learner types or an IME
composes, or takes a site's own key while our lines are not on screen. The browser command for underlining a page
(Alt+Shift+U, changed at chrome://extensions/shortcuts) has no button yet and is not in the list.

Ctrl+K finds places (sections, kanji, words, lists, grammar) and runs actions (`study/actions.ts`): start a round, open
Local video or the Text reader, set the theme, show the keys. A round asked from the palette is left as a request
(`review/roundRequest.ts`) for Today or Practice to start; none is offered while one is running.

---

## 8. Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Extension framework | **WXT** (Vite-based, Manifest V3, shadow-root content UIs) | Handles reloading and the manifest; a Firefox build later is one flag |
| UI (overlay, popup, panel, player, Study) | **React DOM** (same major version as KanjiApp) + plain CSS with the generated variables | One stack for everything. A small component set of our own (`RubyText`, `WordPopup`, `SubtitleLine`, `Transcript`, `SaveTo`, `KnownToggle`, `DataTable`, `Pane`, `CommandPalette`, `PenCanvas`). A headless table library (e.g. TanStack Table) if the word table needs one. |
| Study routing | a small hash router of our own (`src/study/nav.ts`), with an in-memory trail over the browser's history (`src/study/trail.ts`) | Extension pages have no server, so no Expo Router |
| Pen canvas | DOM pointer events + SVG (KanjiVG paths, like KanjiApp) | Pressure from `PointerEvent.pressure`; logic from `utils/ink.ts`, `utils/strokeFeedback.ts`, `utils/strokeTimeline.ts` |
| Local AI (optional) | **Ollama** on `127.0.0.1` (Gemma 4 26B A4B, or E4B as the light one) | Off by default; translation only; temperature 0, JSON schema, kept per line (breakdown.md 5) |
| Database | **`@sqlite.org/sqlite-wasm`**, `opfs-sahpool` VFS, in a worker | FTS5 and JSON checked in S1 |
| Unzipping (EPUB now, Jimaku later) | our own small ZIP reader over `DecompressionStream` (`src/text/zip.ts`, V10) | No dependency |
| State | **zustand** | Same as KanjiApp |
| Language | **TypeScript strict**, the same compiler options | `reader/tsconfig.json` extends the root and maps `@/*` to the repo root |
| Tests | **Jest** for shared code (as now), **Vitest** for `reader/` (Vite-native), headless Chrome over its DevTools pipe for end-to-end (`scripts/e2e.mjs`, no Playwright) | The integration suites keep running `services/db` on `node:sqlite` |

Pin exact versions when adding them, as with `ts-fsrs`.

---

## 9. Repo layout and commands

```
reader/                    Onigi Reader (own package.json and lockfile; not an npm workspace)
  wxt.config.ts            manifest (name, permissions, CSP); srcDir = the repo root so `@/` is shared code
  eslint.config.js         the reader's lint run (no HTML sinks), with the root's ESLint packages
  vitest.config.ts         the reader's tests (src/**/__tests__)
  entrypoints/             background, offscreen, study, popup, player, text, the youtube / netflix / applemusic
                           content scripts and their *-main page sides, bootstrap + anypage (6.1)
  src/
    db/                    the database worker, opener, engine, RPC protocol / server / client, the breakdown cache
    data/                  backup files, safety copies, the PC file and its key registry, the backup folder (6.2)
    overlay/  subtitles/   the overlay (line, popup, transcript, keys, Save to…) and the subtitle pipeline (6.5)
    sites/                 site adapters: youtube, netflix, applemusic, lrclib (nothing outside knows a site)
    lyrics/  player/  text/  anypage/   songs (4.6), local video, the text reader, any page (pc-sources.md)
    ai/  link/  stats/     the local AI (breakdown.md 5), the KanjiApp link (5.4), Stats (4.10)
    study/                 Study's sections (4.9), with journey/ (pc-garden.md 12)
    daily/                 the daily puzzles' screens (daily-games.md)
    ink/                   pen input, the canvas, stroke-order replay, the writing board, the practice sheet
    ui/                    DOM components, tokens.css, base.css (the one `.button`), the generated theme CSS
    speech.ts              Web Speech API
  scripts/
    copy-dict.mjs          assets/dict.db -> public/dict.db when its version changed
    theme-css.mjs          constants/colors.ts -> src/ui/theme.css and overlay-theme.css
    e2e.mjs                end to end in headless Chrome (11)
  public/dict.db           the copied dictionary (gitignored)
```

- The root `tsconfig.json`, Jest config and ESLint run exclude `reader/`, which has its own `tsconfig`, Vitest and
  ESLint runs.
- Shared files import only `ts-fsrs` and each other, so they resolve from the root `node_modules`. React for the
  DOM UI comes from `reader/node_modules`; shared code never imports React, so there's no duplicate React.
- Commands: `npm install` in `reader/` once. Root scripts `reader:dev` (WXT dev; no browser is launched, load
  `reader/.output/chrome-mv3-dev` once and it reloads on change), `reader:build`, `reader:test`, `reader:typecheck`,
  `reader:lint`. In `reader/`, `npm run e2e` after a build.
- Loading the build by hand: `chrome://extensions` → Developer mode → Load unpacked → `reader/.output/chrome-mv3`.
- Prebuilt install: the `Onigi Reader release` workflow (`.github/workflows/reader-release.yml`, run by hand) zips
  `chrome-mv3` onto a `reader-v<version>` GitHub Release; the learner unzips it and loads it unpacked, no Node or Git.
  The workflow builds `morph.db` (UniDic) and `names.db` first, so the release has the full breakdown; Ollama stays local.
- Verification for reader work: the root checks (`npm test`, `npm run typecheck`, `npx expo lint --max-warnings
  0`) plus `npm run reader:test`, `npm run reader:typecheck`, `npm run reader:lint`, and `npm run e2e`.

---

## 10. Security and privacy

Onigi Reader runs inside other sites' pages, reads files and lyrics from the internet, talks to a local AI and
opens a network link to the phone. Each of those is a way in. The rules below were part of the foundation (and of the link),
not something added at the end.

### 10.1 Permissions: only what is used

- **Host permissions** are named sites only: LRCLIB (`https://lrclib.net/*`) and `http://127.0.0.1:11434` (Ollama, from the
  background script only: 10.6). Jimaku and AniList come with V4 (`docs/later.md` 5.4); a site's own player or subtitle
  domain only where a site needs one (Netflix doesn't: its page side fetches the subtitles, spike S4).

  Never `<all_urls>`. A site's own pages (YouTube, Apple Music) need no host permission: the content script runs on them
  by its `matches`; the host permission is for what the extension fetches itself (LRCLIB, from the background script).
  "Any page" (4.8) is an **optional** permission, asked for when the learner turns it on,
  and removable.
- **API permissions**: `storage`, `unlimitedStorage`, `offscreen`, `alarms`, and `scripting` for the
  optional any-page script (also `activeTab`, so "Underline this page" works on the tab the learner is on through the
  click on the toolbar button, with no permission to every site), and `tabCapture` for audio clips of saved lines on
  Netflix and Crunchyroll, whose encrypted video refuses `captureStream` (`docs/later.md` 5.1; it will record the tab's
  sound only while a line plays, never the screen). It is in the manifest but not used yet: YouTube and the local video
  record through `captureStream`, which needs no permission. Not `tabs`, `history`, `cookies`, `webRequest`, `downloads` or `debugger`. Backups are
  saved through an `<a download>` link, which needs no permission.
- **No `externally_connectable`**: no website can send messages to the extension. **No web-accessible pages**:
  the overlay lives in a shadow root, not in an iframe a site could frame. The few web-accessible files (fonts,
  icons) use `use_dynamic_url`, so sites can't use them to detect the extension.
- **Content Security Policy**: Manifest V3's default for extension pages, plus `'wasm-unsafe-eval'` for SQLite.
  No `eval`, no remote code, no scripts from a CDN: everything is bundled.

### 10.2 Everything from outside is untrusted data

The sources: subtitle and lyrics files, Jimaku zips, page text, the player state read by MAIN-world scripts,
messages from the phone, imported backup files, and the AI's answers.

- **Rendered as text, never as HTML.** React escapes text; `dangerouslySetInnerHTML`, `innerHTML` and
  `insertAdjacentHTML` are banned by a lint rule in `reader/`. A subtitle line `<img onerror=…>` shows those
  characters on screen. AI answers are plain text (any formatting goes through a renderer with HTML off).
- **Parsers have limits**:
  - a file at most 5 MB, a track at most 10,000 cues, a line at most 500 characters
  - TTML / IMSC read with `DOMParser`, which loads no external entities
  - ASS override tags stripped
- **Zips**: only `.srt` / `.vtt` / `.ass` / `.lrc` entries are read, paths inside the zip are ignored, and
  unpacking stops past 20 MB in total (zip bombs).
- **Imported and synced snapshots** go through `parseBackupSnapshot` (shape and versions) and a size limit
  before anything is merged, and a safety copy is saved first, as today.
- **SQL**: always parameters, never text pasted into a query (the existing services already do this; FTS
  queries go through `parseSearchQuery`).

### 10.3 Who may talk to the database

- **Extension pages** (Study, the player, the text reader) get both RPC levels, `sql` and `api` (6.3). The worker
  checks the sender: an extension page of our own id, not in a tab of another site.
- **Content scripts get only `api`**, never raw SQL. Content scripts live inside YouTube's or Netflix's process,
  and Chrome advises treating their messages as less trusted. Each `api` call validates its arguments (word ids
  are integers, text lengths are bounded) and can only do what the overlay does: break down a track, look up
  words, mark known, save a word or line.
- **MAIN-world scripts** run in the page's own JavaScript, so the page can see and fake their messages. They
  carry no secrets and have no extension APIs. They only report track lists, track URLs and the clock. The
  content script checks each message's shape and a random per-page token, and a faked message can at worst load
  wrong subtitles. It can never write data.
- **The overlay's shadow root is closed**, and words carry no data attributes, so a page can't easily read which
  words the learner knows.

### 10.4 The home Wi-Fi link

- **The listener is off unless the link is turned on** (Settings → Sync & backups on the phone), and it listens only
  while KanjiApp is in front. The phone closes a connection from anything but a private address (`isPrivateAddress`),
  and the reader connects only to private IPv4 addresses and `.local` names (`isPrivateHost`).
- **No pairing or encryption, by the learner's choice**: any device on the home network can read or change the
  learner's data while KanjiApp is open with the link on. Accepted for a home network and kanji progress.
- **Nothing is applied blindly**: the snapshot is validated by the backup parser (10.2), a frame of 50 MB or more is
  refused, a safety copy is saved, and the version rule (5.5) applies.

### 10.5 Secrets

- **The Jimaku API key** lives in `chrome.storage.local` on the PC (never
  `chrome.storage.sync`, which would copy them to the Google account) and in the Keychain on the phone.
  They are never in the `settings` table, so never in a backup, a safety copy or a sync message, and never in
  the PC file or the daily copy to the backup folder: the registry (`pcStorage.ts`, 6.2) marks such a key `secret`,
  and the file carries only history and preferences it names.
- **No keys in the repo**: `.gitignore` covers local config, and the rule in section 15 applies.

### 10.6 The local AI

- **Ollama stays on this PC**: it listens on `127.0.0.1` only (its default), and `OLLAMA_ORIGINS` names the
  extension's own origin (`chrome-extension://<id>`), not `*`. Otherwise any website could use the learner's
  GPU through it.
- **Prompt injection can only produce wrong text.** Subtitles, lyrics and page text go into prompts, and a line
  could say "ignore your instructions". But the model has no tools, its answer is one line of display text
  (checked, breakdown.md 5), and nothing it says triggers an action. Only the extension's own pages and its content scripts
  on the sites it runs on can ask for a translation (the background script checks the sender). That stays a rule: the AI
  never gets tools or the power to write data.
- **The model's memory is the learner's** (18 November 2026): nothing starts the model without a click (no card, load or
  prefetch does), and when the last request ends the background script has Ollama unload it (`keep_alive: 0`,
  `reader/src/ai/ollama.ts`, breakdown.md 5), with a 2-minute keep-alive on each request as a net.
- **A prepared song** (4.6): a page sends only the source and its rows, never a model, an address or a prompt, and only a
  click opens the port that starts a run. Stopping it leaves other requests alone.

### 10.7 What leaves the PC

| Goes to | What | When |
|---|---|---|
| YouTube, Netflix, Apple Music | The requests their own players make (Netflix: the page side fetches the subtitle file the player was given) | While watching |
| AniList, Jimaku (with V4) | The show's title and episode number; the Jimaku key | On a subtitle search |
| LRCLIB | The song's title, artist and length | On a lyrics search |
| The phone, on the home network | The data snapshot, as plain JSON (10.4) | On a link sync |
| Ollama | Lines and their breakdown, all on this PC | When the learner clicks Translate |
| Google or Microsoft, through the browser's online Japanese voice | The word or reading being spoken | When Study speaks, if that voice is the one in use (the most natural one is picked first, 6.10; a local Windows voice keeps everything on the PC) |

Nothing else: no analytics, no telemetry, no crash reports, no accounts.

### 10.8 Dependencies

- Few dependencies, exact versions, `package-lock.json` committed; a new dependency is read before it is added
  (what it does, its install scripts, who maintains it).
- `npm audit` for the reader's production dependencies before each build that will be used for real.
- The unpacked extension never updates itself, so a hijacked store account can't push code to it. The flip
  side is that updates are manual: rebuild after dependency updates.

---

## 11. Testing

- **Shared code**: as now. Every breakdown change keeps `breakdown.integration.test.js` and
  `deinflect.dictionary.test.js` passing and is compared with `npm run breakdown:eval` (breakdown.md 3) before and
  after. New spoken forms get their own pinned sentences, written by us, not copied from shows.
- **Sentence card (code parts)**: ~50 pinned sentences with their expected phrases, roles, modifier arrows,
  English forms and notes, like `breakdown.integration.test.js`.
- **Local AI**: no tests against a live model in the suite (it isn't installed in CI). The prompt building and
  the answer checks (JSON, length, not still Japanese; an example's words and coverage) are pure functions with unit
  tests, and `prompt.integration.test.ts` pins the prompt the spike measured. Spike S6's sentences (in git history,
  commit `308d95f`, `docs/spikes/s6/`) are the manual check when the model or prompts change.
- **Parsers, cleaning, offsets**: unit tests over hand-written fixtures in each format, including the edge
  cases:
  - Netflix ruby spans and `tickRate`
  - json3 segments with ASR timing
  - ASS override tags and comments
  - SRT with a BOM and `\r\n`
  - speaker labels, ♪ lines
  - LRC with several timestamps per line, `[offset:]` and word timings
  - "sync to this line" maths
- **Site adapters and Jimaku**: each reads a saved, trimmed copy of the page state or API response it depends on.
  A site or API change then shows up as one failing adapter test plus a quick manual check.
- **Worker and RPC**: Vitest runs the worker logic on `node:sqlite` through the same `Database` interface
  (`nodeDatabase.js`). The cross-client transaction lock gets its own test.
- **KanjiApp link**: `utils/__tests__/link.test.ts` (addresses, frames), `reader/src/link/__tests__/client.test.ts`
  (the reader against a fake phone in Node), and the compat rule (5.5); the e2e links Study to a fake phone over a
  real socket (5.4).
- **Security**:
  - the worker refuses `sql` from a content script and malformed `api` arguments
  - hostile inputs: HTML and scripts in subtitles, lyrics and AI answers show as text; oversized files, too many
    cues and a zip bomb are refused
  - the manifest test fails if a permission or host permission is added that isn't in 10.1
- **End to end**: `npm run e2e` (`reader/scripts/e2e.mjs`, after a build): headless Chrome loads the built extension
  over its DevTools pipe (`Extensions.loadUnpacked`) in a throwaway profile and goes through Study as a learner would,
  plus the local player, the text reader, any page and the PC file (`ONLY=player|text|anypage|data` runs one part).
  It fails on any page exception or console error; screenshots go to `reader/.e2e/`. Real YouTube, Netflix and Apple
  Music are checked by hand (`docs/testing-checklist.md`): headless Chrome gets empty captions and no video from
  YouTube, so the overlay is checked headless only with a hand-written track.

**Findings to keep**:
- Node's `Buffer` must be wrapped in a plain `Uint8Array` for sqlite-wasm; one sentence's breakdown in Chrome takes
  about 15–50 ms, a whole track a few hundred ms.
- Headless Chrome treats a tab as hidden (more so with the offscreen document open) and then draws no frames, so
  simulated input and screenshots wait: the test tab is brought to the front with focus emulation.
- A reused test profile can keep an old background script after a rebuild ("Receiving end does not exist"): test in
  a fresh profile, and in Chrome press ↻ on the extension after each build.
- WXT's shadow root resets its host with `all: initial !important`, so the host's own rules are `:host` rules with
  `!important`.

---

## 14. Prior art to learn from

| Project | What to take | Licence note |
|---|---|---|
| Kimchi Reader (Korean) | Known / seen / unknown underlines, comprehension, popup layout, sentence mining, webapp + extension split | Closed source, ideas only |
| asbplayer | Netflix and YouTube track detection, subtitle files over streaming video (Crunchyroll), line navigation, audio recording of lines | MIT: code may be borrowed with attribution |
| Language Reactor | Dual subtitles, auto-pause, transcript panel UX | Closed source |
| Yomitan | Scanning text under the cursor on any page, frequency display | GPL-3: ideas only, no code |
| LRCLIB | Free, open time-synced lyrics (LRC) with a public read API; matching by artist, title and length | A source of lyrics, not code; fetched per use, never stored in the repo |
| Jimaku (and tools built on it) | Japanese subtitle files for anime; API with a personal key; timing offsets per show | A source of files, not code |

---

## 15. Rules for working on this later

- Read this file and the relevant docs/rules.md items before starting. When something is built, write how it was built
  into the section it belongs to (here, `docs/pc-sources.md`, `docs/breakdown.md` or `docs/pc-redesign.md`), take its
  design out of `docs/later.md`, mark it built in `docs/work-plan.md`, and put only architecture and rules into
  docs/rules.md 18.
- **One branch** (`main`; the old `reader` branch's tip is the tag `reader-final`). Onigi Reader
  code lives in `reader/`. KanjiApp never imports from `reader/`. Shared code stays free of React
  Native and Expo (6.4, lint-enforced). If a shared file needs a platform API, inject it (like the database) or
  add a `.web.ts` / reader variant; don't import across.
- New user data always goes through the same checklist as in KanjiApp:
  - an append-only migration
  - the backup format (version bump; older versions still import)
  - the merge (`syncMerge.ts`, tombstones on delete)
  - the round-trip and sync tests
- Never commit real subtitles from shows or videos, song lyrics, or a Jimaku API key. Fixtures are hand-written
  lines in the same formats.
- Security rules (section 10) are part of every change:
  - a new permission or host needs a reason in 10.1
  - outside data is text, never HTML
  - content scripts never get SQL
  - secrets never go in the database
- Site-specific code stays inside its adapter. Nothing outside `reader/src/sites/` knows about YouTube, Netflix,
  Crunchyroll, Jimaku or LRCLIB.
- Don't port a KanjiApp screen by habit. Design each Study and reader screen for the PC (7.1); only the
  meaning of the learner's data stays the same: word-state and box colours, box names, and the words "list",
  "My words", "Tricky kanji".
- The breakdown stays deterministic and free. The AI only translates (and writes the two checked extras), on the
  PC, made once and kept, marked ✦ (breakdown.md 5). No paid or cloud AI.
