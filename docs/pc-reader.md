# Onigi Reader: the plan

**Onigi Reader** is a separate PC app (a Chrome extension) for learning Japanese from video, songs and text,
in the spirit of [Kimchi Reader](https://kimchi-reader.app) (Korean):

- Japanese subtitles on YouTube, Netflix and Crunchyroll, and in local anime files, become clickable, with
  furigana and a word popup. Songs get a lyrics panel beside the music video.
- Words not known yet are underlined, and each video gets a comprehension %.
- Each line can be opened as a **sentence card**: translation, deconstruction, meaning, notes.
- Words and lines are saved, with one click, into the learner's study data.

It is its own app next to **KanjiApp** (the iPhone / iPad app), and it shares the learner's data with it. A word
saved while watching comes up as a flashcard on the phone, and a word known on the phone isn't underlined on
the PC. Onigi Reader also has a **Study** section, designed for the PC (not a copy of the phone screens), for
flashcards, words, kanji, lists and writing with the pen tablet.

Written 26 October 2026 and updated the same day with the learner's answers (section 13). On the `reader` branch
(28 October 2026), Study (the app on the PC) and the overlay on YouTube are built: what exists and how it is made is
in **section 16**; the rest of this file is the plan. `docs/roadmap.md` has KanjiApp's plans. When a part of Onigi Reader is built,
section 16 and CLAUDE.md (item 19) describe it, and its row in the status table below is updated.

| Phase | What | Status |
|---|---|---|
| 0 | Spikes: SQLite in the extension, pen and fonts in Chrome, YouTube, Netflix, Crunchyroll + Jimaku, local AI, lyrics | S1, S3, S4, S6 **done**; S2 waits for the learner's tablet; S5, S7 planned |
| 1 | Foundation: shared code boundary, extension skeleton, the reader's database | **built** (16.1–16.2): the database in an offscreen document for Study and the overlay; the browser-restart check by hand is left |
| 2 | YouTube: subtitle overlay and word popup | **built** (16.4): the line word by word with furigana, the popup, Known, the keys, cleaning, the per-track cache; with the subtitles' own readings |
| 3 | Known words, comprehension %, transcript, saving words and lines | underlines, the comprehension %, the transcript with i+1 marks and new words, Save to… for words, saved lines **built** (16.4, 5.2) |
| 4 | Songs: lyrics beside the video (YouTube captions or LRCLIB, Apple Music); the local AI for translations and cards | lyrics **built** 1 Nov 2026 (4.6.2), checked by the learner 7 Nov 2026; the local AI built (Q6) |
| 5 | Netflix | **built** 2 Nov 2026 (16.4.1): the overlay, transcript drawer, English line, saved lines; checked by the learner 7 Nov 2026 |
| 6 | Subtitle files: Crunchyroll (Jimaku files over its video) and local video files | planned |
| 7 | Link with KanjiApp (files, then home Wi-Fi) | Stage A's PC side **built** early (Merge a backup file, Download a backup); the rest planned |
| 8 | Study, designed for the PC: reviews (writing with the pen), words, kanji, lists, Ctrl+K | **built** (16.3): Today, Review with the drills, Words, Kanji, Grammar, Lists, Breakdown, Data, Settings, Ctrl+K, saved lines, the garden (庭, 16.3) |
| 9 | Any web page, text reader | planned |
| 10 | Later: audio clips, EPUB, stats history, more sites | planned |

Alongside the phases, a **breakdown quality** track (sections 6.8–6.9), shared by both apps:

| Step | What | When | Status |
|---|---|---|---|
| Q1 | Measure the breakdown against the Tanaka corpus' word index (`npm run breakdown:eval`) | Phase 2 | **done** 26 Oct 2026 |
| Q2 | Fix the measured causes: less common words, kana-written words | Phase 2 | **done** 26 Oct 2026 (recall 89.2 → 91.0%, precision 78.2 → 82.2%) |
| Q3 | Learn context from the corpus (which word follows which) | after Q2 | **done** 26 Oct 2026 (sentences fully right 52.2 → 54.3%) |
| Q4 | Spoken Japanese: contractions, names, emphasis; song Japanese | Phases 2, 4 | contractions and endings **done** 26 Oct 2026; song Japanese **done** 2 Nov 2026 (S5, on `main`, wired into the lyrics panel); names, emphasis planned |
| Q5 | The sentence card's code parts: deconstruction, forms in English, sentence type, notes (both apps) | Phase 3 | **done** in KanjiApp 26 Oct 2026 (`utils/sentenceCard.ts`, `utils/formEnglish.ts`) |
| Q6 | Local AI on the PC (free, consistent, cached): the translation of lines without English | Phase 4 | **built** 2 Nov 2026 |

Q1–Q4 and Q5 also improve KanjiApp's breakdown on the phone, so they can start before any reader work.

---

## 1. Goals and non-goals

**Goals**

- Learn from real Japanese on the PC. The learner watches a show, clicks a word they don't know, and sees:
  - its dictionary form, reading, pitch and meaning
  - how it was conjugated
  - its kanji, and how well they write them
- Each line can be understood, not only looked up: a sentence card says what it means, how it is built and
  what to notice (6.9).
- Words and lines picked in Onigi Reader reach KanjiApp. The learner chooses where each word goes: My words
  and/or a list (4.7). Saved lines become the examples on those words' flashcard backs.
- One idea of "known" everywhere: what KanjiApp knows (cards held 21+ days, words marked known) decides the
  underlines and comprehension %, and a word marked known in the reader is known on the phone.
- Free, offline and fast, like KanjiApp: no server and no paid services. The breakdown needs no AI; an optional
  AI runs on the PC itself (6.9).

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

- **name and design**: its own icon, toolbar popup and screens, designed for a PC: mouse, keyboard, pen tablet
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

- the **sentence card** on the breakdown screen (its code parts: deconstruction, forms in English, notes; 6.9)
- **Merge a file** (Settings → Backup), next to Restore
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
| D3 | **Shared code stays where it is.** `reader/` imports `@/utils`, `@/services/srs` and `@/services/db` through the same `@/` alias. A lint rule keeps those folders free of React Native and Expo, and database access goes through a small `Database` interface. This replaces the roadmap's "move the core into `packages/core`". | Moving files into a package means Metro monorepo configuration and touching every import, with no change in behaviour. |
| D4 | **One UI stack, designed for the PC**: React DOM for everything (the overlay in a shadow root on the sites, and the extension's own pages: side panel, player, Study). Study is designed for the PC over the shared logic. It is *not* KanjiApp's Expo screens built for the web. | Phone screens on a monitor waste the PC's strengths (hover, keys, several panes, tables, a large pen canvas). One stack (WXT + React DOM) instead of two avoids react-native-web and the open question of running Expo Router inside an extension. The cost is that Study's screens are written anew, but the logic under them (`services/db`, `utils/`, `services/srs/`) is shared, so only the UI is new. Study starts with what the PC does best (4.9), not a port of all ~40 screens. |
| D5 | **Subtitles and lyrics come from whole files**: the player's own data where the site has Japanese text tracks (YouTube json3, Netflix IMSC 1.1), and a file where it doesn't (Crunchyroll and local video: a Jimaku file or the learner's own; songs: LRCLIB or an `.lrc` file). Reading captions off the screen is only a fallback. Image-based tracks are not supported. | The whole file is needed for the transcript, comprehension %, "new words in this episode", and jumping a line back or forward. |
| D6 | **Free: no paid services, no cloud.** The breakdown is deterministic and shared with KanjiApp, made smarter by measuring it against the Tanaka corpus and learning context from it (section 6.8). On top, a **sentence card** (6.9) made by code: deconstruction, type, notes and grammar points. **The AI only translates**: a natural English line for a line that has none of its own (a real track's English comes first), made by an optional model on the PC itself (Ollama), once, and kept. It never explains: the meaning comes from the dictionary and the grammar tables. | The breakdown has to be instant (~2 ms a line), repeatable (pinned tests) and tied to dictionary ids (known words), and it has to run on the phone in Expo Go. A language model is none of these. Spike S6 (section 13) showed small local models translate well but invent grammar when they explain, so the AI's part is the translation alone. Free, and it stays on the PC. |
| D7 | **Link to KanjiApp: files first ("Merge a file", never replace), then automatically over home Wi-Fi**: the installed iPhone app listens on the local network, and the reader connects with the same snapshot → merge protocol as iPhone ↔ iPad. | The merge (`mergeSnapshots`) is already pure, commutative, idempotent and tested with two devices, so only the transport is new. Home Wi-Fi keeps "no internet, no account". |
| D8 | **Known words use what exists**: `word_states` + `knowledgeSql` (new / learning / known). No separate "seen" state. | Kimchi's "seen" is KanjiApp's "learning" (has a card or is in My words; a word only in a list is new, though the Words table's "Met" shows it). One model, already in backups and sync. |
| D9 | **Security by default** (section 10): the fewest permissions, everything from outside treated as untrusted data, the database reachable only from the extension's own pages (content scripts get a narrow API), secrets outside the database and backups, and a link to the phone that stays on the home network (no pairing, by the learner's choice: 10.4). | The extension runs inside other sites' pages, reads files and lyrics from the internet, talks to a local AI and opens a network link to the phone. Each of those is a way in, so each gets a rule from the start, not a fix later. |

---

## 4. Features

The tags mark the first version (**MVP**) and **later**. The phase that builds each is in section 12.

### 4.1 Video: YouTube, Netflix, Crunchyroll, local files

- **MVP** The Japanese subtitle line is drawn by Onigi Reader over the video. Each word can be clicked, and the
  text can be selected and copied. The site's own Japanese captions are hidden. On Crunchyroll, its own English
  subtitles stay visible below the reader's line.
- **MVP** Furigana over the line, in one of four modes (`R` cycles):
  - off
  - over words I don't know (the default)
  - over kanji I haven't started: uses KanjiApp's writing progress, which no other reader has
  - all
- **MVP** The word popup opens on click (4.2). The video pauses while it is open and plays again when it closes
  (a setting).
- **MVP** Line controls for listening practice: previous line (`A`), repeat line (`S`), next line (`D`),
  auto-pause at the end of each line (`Q`).
- **MVP** Second line in English (`E`) where a real English track exists: YouTube and Netflix tracks.
  Crunchyroll shows its own English subtitles.
- **Phase 4 (Q6), built 2 November 2026** For lines with no English, a translation by the local AI (6.9), marked ✦,
  on the line's sentence card.
- **MVP for files** Timing tools for subtitle files, whose timing often differs from the stream (different intro
  or recap):
  - an offset in ±100 ms (`[` `]`) and ±1 s (Shift + `[` `]`) steps
  - **sync to this line**: click a line in the transcript the moment it is heard, and the offset is set from it
  - the offset is remembered per show
- **later** Hide the Japanese until hovered (`W`): listen first, then check.
- **later** Slow repeat of a line (0.75×).

#### 4.1.1 Netflix (spike S4, 2 November 2026)

Tried in the learner's Chrome, signed in, on a film and an anime series (`docs/spikes/s4/`: the probe and the
counts). Both had a **text** Japanese track; neither had an image one.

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
- **Not seen**: an image-based Japanese track (`isImageBased`); the message for it is still as planned (6.6).

### 4.2 The word popup

It opens when a word in a subtitle is clicked, or with Shift + hover on any page (4.8). It reuses what KanjiApp
already computes for a breakdown piece:

- The headword as on KanjiApp's word page (`WordHeadword`, な / い in their colours), furigana, **pitch accent**,
  the part-of-speech label, JLPT estimate and core rank or corpus frequency.
- The first senses, with the rest behind "More".
- **How it was conjugated**: 食べられなかった = 食べる → can → not → past (from `utils/deinflect.ts`).
- **The line's grammar**, quietly (built 3 November 2026): one small row at the end, "Grammar: 〜てから · 〜ない"
  (`reader/src/overlay/GrammarCard.tsx`, the line's patterns from `utils/grammarPatterns.ts`; none, no row). A name
  opens its **refresher** in the popup (← back): where it sits (≈ N level, Minna no Nihongo lesson), the meaning,
  how it is built, 2-3 points to keep in mind and one example. A reminder for a learner who has had it in class,
  never a lesson. The ⓘ sentence card's grammar names open the same refresher under the card.
- **Its kanji**, each with its meaning and writing box colour (`leitnerColor`), or "New". A kanji can be added
  to a list from here.
- A **known toggle** (`KnownToggle`), **Save** (4.7) and 🔊 (speech).
- Other possible words for the same text (`alternatives`), as on the breakdown card.
- A "Break down the line" link opens the line's **sentence card** in the side panel (4.5, 6.9).
- **Phase 4 (Q6)** The sentence card's ✦ translation when the line has no English (6.9). The AI doesn't explain
  words or forms (spike S6): the card's notes and grammar points do, from code.

### 4.3 Known words and comprehension

- **MVP** Underlines by state:
  - **new**: solid indigo
  - **learning**: dotted amber
  - **known**: none (holding `Shift` shows known words in sage)

  Vermilion stays reserved for a miss, as in KanjiApp.
- **MVP** Comprehension % for the whole video, in a small badge, with a per-line figure in the transcript. It
  counts dictionary words only: no particles or grammar pieces, punctuation, numbers, names or unknown pieces.
  Two figures: "72% known · 84% with learning".
- **MVP** Changing a word's state updates every line at once. Only the knowledge lookup is redone, not the
  breakdown.
- **MVP** A **starting point for known words**, so day one isn't all underlines. The first run offers bulk marks:
  - every word with a card held 21+ days (already known)
  - words up to JLPT N5 / N4
  - "Core 1–500"
  - "everything in this video I don't mark now" (LingQ-style, with an undo)
- **built (V8, 8 November 2026)** "Words I've looked up 3+ times": Study → Words → Looked up 3+ (`docs/pc-sources.md`).

### 4.4 Subtitle files: Crunchyroll and local video

Crunchyroll almost never offers Japanese subtitles, so on Crunchyroll and for local video the Japanese comes from
a subtitle file:

- **Jimaku search** (needs the learner's free Jimaku API key, kept in the extension's local storage and never
  in a backup, 10.5). From the show's
  title and episode number, Onigi Reader:
  1. finds the show on AniList (public API, no key)
  2. lists its Jimaku files
  3. picks the file for this episode and offers it with one click

  Jimaku files are often zipped. `.zip` is unpacked in the extension; other archive formats are not supported.
- **Drop a file** (`.srt`, `.vtt`, `.ass`) onto the video, or choose one from disk.
- **Local video**: an Onigi Reader player page plays a video file from disk with the same overlay, transcript
  and timing tools. MP4 and WebM play in Chrome; MKV usually does when it holds H.264 / AAC. Subtitles inside an
  MKV are read (V9, 8 November 2026): its Japanese text track (`S_TEXT/UTF8`, `S_TEXT/ASS`) is taken when there is no file given
  or beside the video; picture subtitles (PGS) can't be, and the message says so.
- The file and its offset are remembered per show, so the next episode starts ready.

### 4.5 The panel beside the video: transcript and sentence cards

On YouTube the panel sits **in the page**, in the column beside the player where YouTube's recommendations are
(they come back when it closes), and below the player in theater mode. Chrome's own side panel is the option
for other sites and layouts. Songs get their own layout in the same panel (4.6).

- **MVP (with 4.3)** The whole subtitle track as a list: time, the line with underlines, and its own
  comprehension. Clicking a line jumps there, and the current line follows playback.
- Lines with exactly **one new word** are marked: they are the best lines to save (i+1).
- **New words in this video**, most frequent first, with bulk actions: mark known, or save (4.7). This lets the
  learner study an episode's words before watching it.
- **The sentence card of one line** (6.9): translation, deconstruction (phrases, roles, what describes what),
  meaning and notes, with the pieces, conjugation steps and grammar links underneath. Pinned to "current
  line", it follows the video.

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
│ ‹A  S↻  D›   R ふりがな        │ New words (12)  Save…  ⚙     │
└──────────────────────────────┴──────────────────────────────┘
```

- **Layout**: the current line is large, sung lines dimmed above it, the next lines below, and the panel scrolls
  with the music.
  - Each line has furigana (by the reader's mode), underlines and its English line under it (a toggle).
  - Clicking a word opens the popup; clicking a line jumps there; opening a line shows its sentence card (6.9).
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
- **Translation**: songs rarely come with an English track, so their English comes from the local AI (6.9).
  Songs are short (40–60 lines), so **Prepare this song** makes every line's card in a few minutes; the
  translation and meaning then follow the music.
- **Studying a song**: New words in this song with Save to… (a list per song or artist), the song's
  comprehension %, and saved lines from songs (`source_kind` 'song', with artist and title) reach KanjiApp
  like any other.
- **Songs are their own Japanese**, and the card says so (6.7):
  - **sung readings**: kanji that are sung another way (運命 as さだめ, 地球 as ほし, 本気 as マジ), when the
    lyrics give the reading in brackets. Otherwise the card notes that songs often read kanji freely.
  - **poetic and older forms**: ゆく for 行く, the ～ぬ negative, 君 / 僕
  - **fragments and dropped particles**: the card's structure takes them as they are
- **Copyright**: lyrics are fetched for listening, cached on this PC, never committed or shared.
- **Later**: YouTube Music, and word-by-word highlighting when the LRC file has word timings.

#### 4.6.1 Apple Music (spike S-AM, 1 November 2026)

Tried in the learner's Chrome, signed in, on YOASOBI 夜に駆ける (catalog id 1490256995). Apple Music comes before
LRCLIB: its lyrics are timed **word by word**, with romaji, from the same API the player uses.

- **Storefront**: use the account's storefront (`MusicKit.getInstance().storefrontCountryCode`, `bg` for this
  learner), not the one in the URL. On `music.apple.com/jp/…` the player plays 90-second previews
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
    here: there's no English for this song in this storefront, so English still comes from the local AI (S6).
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

#### 4.6.2 Progress

Built 1 November 2026 (S1–S4: reader tests, typecheck, lint, build and e2e pass; checked by the learner on music.apple.com and
youtube.com on 7 November 2026). S6 is done: the AI translates lines without English (2 November 2026; 6.9 Q6).

- **S1, the spike**: 4.6.1 and the Apple Music row in 6.6.
- **S2, the lyrics core** (`reader/src/lyrics/`, source-independent):
  - `types.ts` (`LyricLine { startMs, endMs, text, words?, romaji?, translation?, part?, agent? }`, `ParsedLyrics`
    with `timing: 'Word' | 'Line' | 'None'`), `ttml.ts` (Apple's TTML: word, line or no timing, background voices,
    `ja-Latn` romaji, English translations, parts, songwriters), `lrc.ts` (repeated and enhanced word tags,
    `[offset:]`, plain lyrics as 'None'), `timing.ts` (`lyricIndexAt`, `sungLength`, `wordProgress`, `shiftLyrics`).
    Same limits as subtitles (size, 10,000 lines, 500 characters).
  - `load.ts` `showLyrics()` puts lyrics in the store and the cues through the overlay's `readTrack` (the same
    breakdown, cache and knowledge as a video). `LyricsPanel.tsx` + `lyrics.css`: current line large, sung dimmed, click
    a line to seek, furigana by mode, known-word underlines, words lit as they are sung, ⓘ sentence card (reads
    "sung" notes, see 4.6 / 6.7), romaji and English toggles, % known, New words in this song with Save all…;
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
  - LRCLIB: `sites/lrclib.ts` (pure: search, `pickResult` = same title, within ±2 s, synced first, never an
    instrumental) and `lrclibBackground.ts` (the background fetch, a 100-song cache; Apple's page policy blocks a
    request from the page, hence the background). Manifest: `host_permissions: ['https://lrclib.net/*']`.
  - Saved lines are `source_kind` 'song' with the song id and "title · artist"; "Save to…" remembers its list per
    artist. KanjiApp's `savedLineUrl` links such a line to `https://music.apple.com/song/{id}`.
- **S4, YouTube songs and the tools every song gets**:
  - Detection: `sites/youtube/song.ts` `videoToSong` makes a song of the title and channel (`Artist「Song」`,
    `Artist - Song` either way round, a Topic channel, or a bare title) and drops brackets that only describe the video;
    only music is taken (Music category, a music video type, a Topic channel, or a title written like a song's).
  - `songController.ts` (pure): within 16 s, a Japanese caption track made by people means the captions are the lyrics;
    otherwise the learner's own file, else LRCLIB with the learner's corrected search. Lyrics on screen hide the
    subtitle line and transcript.
  - Remembered per video or Apple song on this PC (`lyrics/memory.ts`, 80 songs): the corrected artist and title, the
    timing, a dropped `.lrc`. The panel offers "Wrong or missing lyrics?" (search, or "Use a .lrc file…", or drop a
    file) and a Timing row (−1 s, −0.1, +0.1, +1 s, Reset; ⏱ on a line says "this is being sung now"). Timing applies
    to LRCLIB and file lyrics only; a learner's search or file beats every source. A and D move through lines.
  - Where: beside the video above the transcript, and over the video in full screen. **L** turns full-screen lyrics
    (or the side panel) off and on; **G** opens and closes the lyrics while a song's lyrics are shown. A video that has its
    own captions can still be offered the song's lyrics.
- **Not built**: Apple's DOM lyrics as a third fallback (`nolyrics` goes straight to LRCLIB), word-by-word timing for
  LRCLIB's plain lines, a pick list when LRCLIB has several versions, keys A/S/D/R on Apple Music (they would fight its
  own shortcuts).
- **To check in Chrome** (signed in): on Apple Music, the song is announced (console "Apple Music content script
  started"), lyrics follow the music with the words lit, a click seeks, the popup opens over the panel, Save to… gives a
  'song' saved line, a song with no Apple lyrics gets LRCLIB's, `<audio>` is the element that plays (else `time()`
  reads 0), the panel's place (`top: 56px` is a guess). On YouTube, a music video with no captions finds lyrics
  (console "lyrics (lrclib, …)"), a Topic track, the corrected search and timing come back on the same video, dropping
  a `.lrc` works, ⏱ and the Timing buttons move the lines, full screen shows the large lyrics and L toggles them, an
  ordinary video shows nothing, a video with Japanese captions still shows the subtitle line.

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

- `V` saves to the same place as last time for this show, and `Shift+V` opens the picker. The first save for a
  show always opens it.
- My words and lists already exist and sync. On the phone, saved words come in as My words flashcards (their own
  daily limit), and a show's list can be reviewed like any list.
- **Keep this line** stores the line, its translation, the source (site, video id, title, start / end time) and
  the word. In KanjiApp (section 5):
  - the word page shows its saved lines ("From your videos")
  - the word's flashcard back shows a saved line instead of a corpus example
  - a saved line opens the video at that second (YouTube `&t=<s>`, Netflix `?t=<s>`; for Crunchyroll and local
    files, the title and time)
- **Mine a line on its own** (built 3 November 2026): ＋ at the end of the line over the video, shown only while
  the mouse is over it, and beside ⓘ in the transcript and lyrics; **X** for the line on screen. It is a saved line
  with no word (`api` call `saveLine`; `mined_sentences.word_id` null, so no schema change): in KanjiApp a
  reading-list entry in Saved lines, whose page shows its words and grammar, never a flashcard. "✓ Line saved ·
  Undo" shows for 5 s (`deleteLine` takes back only a line with no word); ＋ turns ✓ for lines mined on this visit
  (`reader/src/overlay/mine.ts`). The AI's English is kept with it when it was made already (✦).
- **later** Audio clip of the line, recorded from the tab. Screenshots are out: Netflix frames are protected
  (DRM).

### 4.8 Any web page and text (later)

- Shift + hover over Japanese text on any page opens the same popup. Onigi Reader takes the sentence around the
  cursor, breaks it down whole and picks the piece under the cursor. This beats matching from the cursor onward,
  because the whole sentence decides the split.
- "Underline this page" (toolbar popup): underlines and comprehension % on an article.
- A text reader: paste or import text (`.txt`) with the same underlines, popup and comprehension %. Recent items
  are kept with their comprehension %.
- EPUB, later still.

### 4.9 Study: learning on the PC

Study opens from the toolbar popup in its own tab. It is designed for a wide screen, a keyboard and the pen
tablet, over the same data and logic as KanjiApp. It starts with what the PC does better, and adds other screens
only when they are missed.

**First version**, in this order:

1. **Review**: today's flashcards (both decks) and writing reviews, the same FSRS queues as KanjiApp
   (`services/db/flashcards.ts`, `writing.ts`).
   - Flashcards are keyboard-only: Space shows the back, 1–4 rate, `U` undoes the last rating, `P` plays the
     sound. The back has room for everything at once: meanings, the saved line from the video, kanji, notes.
   - Writing is for the pen: a large canvas (as much of the screen as the tablet's mapped area covers), real pen
     detection, pressure-shaped strokes, the stroke feedback and replay of KanjiApp (`utils/strokeFeedback.ts`,
     `utils/strokeTimeline.ts`).
2. **Words**: one searchable table of every word the learner has met.
   - Columns: state, kanji, reading, meaning, JLPT, frequency, where it was seen (shows, episodes), saved lines,
     lists.
   - Sorting and filtering; Shift / Ctrl-click to select several words; drag words onto a list; right-click for
     Mark known / Save to… / Open.
   - Selecting a row opens the word in a pane beside the table: KanjiApp's word page content (conjugation table,
     pitch, grammar notes, similar & opposite words, notes) laid out in columns.
3. **Kanji**: grid and detail side by side, with the stroke order, components, lookalikes, words and writing
   progress in one view. Hovering any kanji anywhere in Study shows a preview.
4. **Lists and saved lines**: manage lists with drag and drop. Saved lines are grouped by show and episode, with
   a click to jump back to the moment.
5. **Everywhere**: **Ctrl+K**, one search over words, kanji, lists, grammar patterns and saved lines (the same
   FTS search as KanjiApp, `services/db/search.ts`), opening the result in place. A pasted Japanese sentence
   opens its sentence card instead (6.9).

**Later, as needed**: grammar patterns, こそあど, counters & numbers, drills (cloze,
reading, listening, Compounds; the Numbers quiz was removed in the consolidation), mixed review, practice sheet, settings for reviews, stats (4.10).
Each one reuses the logic its KanjiApp screen uses.

**Daily** (PC only, planned 27 October 2026; the plan is `docs/daily-games.md`): six daily puzzles generated from
the dictionary, the same for everyone at a level (N5–N1 or Auto): 仲間 groups, 和同開珎, a kanji hive, 珍答 rare
answers, a kana crossword and ★ sentence order. Practice only (never FSRS reviews); each ends on its words with
Save to…. Results are a new synced table (`daily_results`), and a solved daily sends Tama to a teahouse (4.11).

**Not on the PC**: haptics, widgets, text from photos, iPhone ↔ iPad Multipeer sync (the reader links over home
Wi-Fi instead, 5.4).

**Other platform pieces**:

- **Speech**: the browser's Japanese voices (Web Speech API: Chrome's own, or the installed Microsoft voices),
  with KanjiApp's cleaning of dictionary notation.
- **Backup**: download and upload a file. Safety copies are kept in the extension's storage.
- **FSRS optimization**: stays the PC command (`npm run fsrs:optimize`); it could later read the reader's own
  data directly.

**Pen tablet setup**: Windows Ink on in the tablet's driver, so Chrome reports `pen` and not `mouse` (spike S2
checks this with the learner's tablet).

- The browser says which device touched (`PointerEvent.pointerType`), so the shared `pencilModeDecision`
  (`utils/ink.ts`) gets a real answer. The pen always draws, and once it has been used the mouse doesn't, as in
  the installed iPhone app.
- The canvas sets `touch-action: none` and blocks the context menu Windows opens on press-and-hold.

### 4.10 Stats

Built (Study → Stats, `reader/src/study/StatsView.tsx`, `StatsLearning.tsx`, `reader/src/stats/`):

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
- **Phone**: Review settings adds one sentence to "Remembered over the last 90 days" when the schedule is off by 5
  points or more (a higher or lower target would help).

Cannot be measured from the log: which card style (read, listen, produce, context) a review used, and the
introduction step (not graded, so not logged). Logging the style would need a `review_log` column (a migration and a
backup change), so it waits for a reason.
Known-word history isn't stored by the app (knowledge is derived), hence the snapshot.

### 4.11 Garden & journey (from KanjiApp's gamification)

KanjiApp has a small game world, designed and built on the phone on 26 October 2026 (`docs/garden.md`):

- **庭 the garden**: a shelf of pots, one per started kanji with the kanji on it, growing with its box and
  thirsty when due. Mastered kanji graduate to **the kanji tree**, one leaf each, always in the same place.
- **猫 Tama the cat**: sleeps in a basket on the shelf; when the day's reviews are done, sets off on the 東海道.
- **The journey**: the next day Tama is back with a Hiroshige postcard, its hanko, and at some stations a gift
  (a local speciality) that decorates the shelf or the Dashboard.

Ink-brush drawing in code, kaomoji for Tama's notes, no extra time beyond reviews, and nothing dies. The shared rules
are already pure (`utils/garden.ts`, `utils/journey.ts`, `utils/tokaido.ts`, `utils/kanjiTree.ts`); the prints are
in `assets/prints/` with their sources.

**Rules, so the two apps never drift apart**:

- **Computed, never stored**: plant size from the box, thirst from the due date, departure from today's reviews.
  Trips, postcards and stamps are derived from the review log and the date, as the kanji of the day is. The same
  history gives the same garden, cat and stamp book on both apps, with nothing new to sync. If a state ever has
  to be stored (a choice the learner makes), it goes through the usual checklist (migration, backup, merge).
  The one so far is `postcardSeenLeg` in the `ui` settings (the newest postcard opened, after which Tama naps
  again); the PC reads it from the same settings.
- **Shared code from day one**: the rules live in pure files (`utils/garden.ts`, `utils/journey.ts`,
  `utils/tokaido.ts`, `utils/kanjiTree.ts`), kept free of React Native by the lint rule (6.4). Onigi Reader imports
  them unchanged.
- **Rewards only from synced data**: reviews, saved lines and known words may move the cat or change a postcard.
  Minutes watched on the PC may not, unless they are synced too, or the phone's stamp book would miss them.
- **Only the drawing and the detail differ** between the apps.

**On the PC (Phase 8, Study's Today view)**:

- **The real Tōkaidō map**: Hiroshige's *Fifty-three Stations of the Tōkaidō* is the journey itself. The cat walks
  the route station by station, and each stop shows its print. The phone shows the postcard on arrival.
- **An explorable garden**: hover a plant for its kanji, box and due date; click to open it, or start a review of
  the thirsty ones.
- **Watching can feed it, through synced data**: lines saved and words marked known while watching can earn a
  different postcard.
- **Never over the video**: the garden lives in Study, and at most a tiny cat sits in the toolbar popup. The
  overlay stays quiet (7.1).
- **Tama's teahouse** (`docs/daily-games.md` 6): on a day with a daily puzzle solved, Tama stops at the teahouse of
  the station it is at, and the station's 名物 (a local treat) sits on a tray by the basket and goes into a 名物帳.
  Derived from `daily_results` (synced) and the journey, so it follows the rules above. A PC-only detail by the
  learner's choice: the phone shows nothing new, but could later from the same data.
- **Koi in the pond** (`docs/pc-garden.md` 3.4): one koi per 100 known words (`wordStates`, synced), up to 12,
  colours fixed by index. Derived, never stored; a PC-only detail by the learner's choice (29 October 2026).
- **The PC's own design**: the garden on the PC is a whole garden to walk through, not the phone's shelf
  (`docs/pc-garden.md`, art accepted in `docs/pc-garden-art/`).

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
  card         TEXT,                        -- sentence card JSON (6.9): code + AI parts, model, prompt version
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
  learner's), `ai:<model>` = written by the local AI on the PC (6.9 Q6). The phone shows the AI's with an amber ✦ and
  never as a human translation; saving the line again with another English replaces the mark with it.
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

- **Merge a file** on both sides (Settings → Backup), next to Restore, which *replaces*. It saves a safety copy,
  then runs `mergeSnapshots(local, file)` and `mergeAndApply`, exactly as a sync does.
- Onigi Reader: **Export for KanjiApp** downloads the snapshot. KanjiApp: the existing backup export, then Merge
  in the reader.
- The file moves however is convenient between Windows and the iPhone: a OneDrive or iCloud for Windows folder,
  or e-mail to self. It's manual, but it can't lose data, and it works in Expo Go.

### 5.4 Stage B: home Wi-Fi (built 2 November 2026)

- **KanjiApp listens.** While the app is in front and Settings → Onigi Reader → Link is on, the installed app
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
  `LinkMessage` in `services/db/syncCompat.ts`.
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
dictionary }`). iPhone ↔ iPad keeps its same-version rule.

---

## 6. Architecture

```
 YouTube / Netflix / Crunchyroll tab            Onigi Reader pages
┌──────────────────────────────┐              ┌──────────────────────────────┐
│ MAIN-world script            │              │ side panel   toolbar popup   │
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
| `background` | MV3 service worker | Routes RPC to the DB worker; creates and closes the offscreen document; downloads subtitle and lyrics files (host permissions for the subtitle domains, Jimaku, AniList and LRCLIB); alarms for the KanjiApp link |
| `offscreen` + `db.worker` | Offscreen document (reason `WORKERS`) and its worker | Owns SQLite; runs the shared services; answers RPC; holds the WebSocket to KanjiApp; makes the sentence cards' AI parts (Ollama on `http://localhost:11434`, a host permission) and stores them |
| `youtube-main`, `netflix-main` | Content scripts, `world: "MAIN"` | Read the page's player API: track list, track URLs, current time, play / pause / seek. They patch nothing unless a spike shows it's needed (6.6). |
| `youtube`, `netflix`, `crunchyroll` content | Content scripts (isolated; Crunchyroll's in the player's frame if it has one) | Overlay, popup, shortcuts, the time-following loop; on YouTube also the in-page panel (transcript, lyrics, cards, 4.5–4.6). They talk to MAIN-world scripts through `window.postMessage` and to the worker through RPC. |
| `any-page` content | Content script, optional permission (later) | Shift + hover popup, "Underline this page" |
| `sidepanel` | Chrome's side panel | The same panel for sites and layouts where it can't sit in the page |
| `popup` | Toolbar popup | On / off for this site, furigana mode, today's counts from KanjiApp's data, link status, open Study |
| `player` | Extension page | Local video + subtitle file |
| `study` | Extension page (full tab) | Study (4.9), settings, backup, the KanjiApp link setup |

The overlay is mounted in a shadow root, so the site's CSS doesn't leak in and ours doesn't leak out.

### 6.2 The database in the extension

- **Engine**: the official `@sqlite.org/sqlite-wasm` build, opened in the DB worker. It needs FTS5 and the JSON
  functions (`json_each` is used by the breakdown); spike S1 checks both.
- **user.db**: in OPFS through the `opfs-sahpool` VFS, which allows one connection and suits a single owner.
  Migrations are `USER_MIGRATIONS` from `services/db/userSchema.ts`, as on the phone (`PRAGMA user_version`).
- **dict.db**: copied into the extension package at build time (`reader/public/dict.db`, from `assets/dict.db`).
  At startup it is fetched from the package and loaded into memory with `sqlite3_deserialize` into an attached,
  read-only `dict` schema (`ATTACH ':memory:' AS dict`, then deserialize). It doesn't need copying into OPFS,
  and there's no version file to manage: the package is the version. Fallback if deserialize into an attached
  schema fails: copy it into the same OPFS pool and `ATTACH` it.
- **Persistence**: the `unlimitedStorage` permission, so the extension's storage is never evicted. Safety copies
  (naming and pruning from `utils/safetyCopies.ts`) are written as files into OPFS.
- **What lives outside user.db**: everything else the extension stores is listed in one registry,
  `reader/src/data/pcStorage.ts`: each `chrome.storage.local` key, page `localStorage` key and IndexedDB database, with
  its kind. *History* (`shop`, `stats`, `watchLog`, the lookups, the word tally, the song and subtitle-file memories with
  the files' texts, the recent texts) and *preferences* (`daily`, the AI and link settings, the overlay's on/off flags,
  the furigana mode, the Save-to choices, theme and garden choices) go in the PC file. *Caches and transient state*
  (`linkStatus`, LRCLIB and AI results, the shop-theme mirror, the garden's visit / snapshot / camera, IndexedDB) do not,
  and a *secret* never does (10.5). A vitest test scans `reader/src` for storage key literals and fails on any that is
  not in the registry, so a future key can't silently miss the file.
- **The PC file** (`reader/src/data/pcFile.ts` pure, `pcFileStore.ts` the storage side; Data → PC file): `{ format:
  "onigi-pc", version: 1, exportedAt, readerVersion, parts }`, one part per kind of history. Each part is checked by
  the validator its own store already uses; a damaged part is left out and reported, the others still load, and an old
  `onigi-shop` file loads as a file holding only the shop. **Loading merges and never takes anything away; loading
  the same file twice changes nothing.** The shop merges by `mergeShops`; Stats days, song and subtitle-file memories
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
  learner's local day), the newest 7 of each kept, and `lastBackupAt` is set as a download does. Naming, due and
  pruning are `utils/folderCopies.ts`: the names hold the day alone, so a file the learner downloaded by hand (with the
  time in its name) or anything else in the folder is never pruned. It never throws and never blocks studying. Chrome
  asks for the folder's permission again after a restart (unless "Allow on every visit" was chosen) and only a click can
  answer, so then Data and Today show an "Allow the backup folder" button and no copy is made until it is pressed.
  This folder is the one copy that survives removing the extension.
- **Dictionary check**: `SUPPORTED_DICTIONARY_SCHEMA` as on the phone. The worker refuses to start on a
  mismatch, with the same message.

### 6.3 RPC

Two levels over one `chrome.runtime` port per client (who may use which: 10.3):

- **`sql`**: `getAllAsync`, `getFirstAsync`, `runAsync` and `execAsync`, forwarded as they are. Study's pages
  use it through a proxy `Database`, so they can call any `services/db` function (queues, grading, lists,
  search) unchanged.
- **`api`**: higher-level calls run inside the worker, so a subtitle track is one message, not hundreds. Each is
  a thin wrapper over an existing `services/db` function:
  - `breakDownTrack(cues)`
  - `knowledgeFor(wordIds)`, `setWordKnown`
  - `saveWord(wordId, { myWords, listIds, line })`
  - `wordDetails(wordId)`, `kanjiDetails(literal)`

**Transactions across clients**: `runInTransactionAsync` queues transactions within one JS context, but the
overlay and Study are separate contexts. The worker therefore treats `BEGIN IMMEDIATE` from a client as a lock:
other clients' statements wait until that client's `COMMIT` or `ROLLBACK`. If the client's port disconnects
first, the transaction is rolled back. `transaction.ts` doesn't change.

### 6.4 The shared code boundary

Already free of React Native and Expo (checked 26 October 2026):

- every file in `utils/` except `speech.ts`
- `services/srs/`
- the `services/db` files that only take the database from `getDatabase()`

**Done on 26 October 2026** (ahead of Phase 1): `services/db/dbTypes.ts` (`Database`), `services/db/connection.ts`
(`getDatabase` / `setDatabase`), `services/db/backupFiles.ts`, `utils/speechText.ts`, and the lint rule. Still to do
when the reader needs them: the reader's own opener, speech and backup files. The table as planned:

| File | What's platform-bound | Split into |
|---|---|---|
| `services/db/database.ts` | opens expo-sqlite; copies the dictionary with expo-asset / expo-file-system | `connection.ts` (`getDatabase` / `setDatabase`, shared) + `database.ts` (phone opener) + the reader worker's opener |
| `services/db/transaction.ts`, `writing.ts`, `tombstones.ts` | only `import type { SQLiteDatabase }` | a shared `Database` interface (`services/db/dbTypes.ts`): the four async methods `services/db/__testSupport__/nodeDatabase.js` already mirrors |
| `services/db/backup.ts` | expo-file-system and expo-sharing around the snapshot code | `backup.ts` (snapshot create / restore, shared) + `backupFiles.ts` (phone: share sheet, pick file) + reader equivalents (download / upload) |
| `services/db/index.ts` | re-exports the above | export only shared modules, or give the reader its own index |
| `services/db/startup.ts`, `fsrsParameterLoading.ts`, `legacyImport.ts`, `services/safetyCopies.ts`, `services/sync.ts` | files, document picker, Multipeer | stay phone-only; the reader gets its own small versions. The merge and apply logic is already shared (`syncMerge.ts`, `syncApply.ts`). |
| `utils/speech.ts` | expo-speech, expo-audio around the text cleaning | the cleaning of dictionary notation (は.れる) into a shared file; the reader speaks with the Web Speech API (6.10). `spokenReadings` (`utils/reviewPrompt.ts`) is already shared. |
| `constants/theme.ts` | `Platform.select` for fonts | a generator reads its colour tokens and writes them as CSS variables for the reader (7.2). The reader picks its own fonts and layout. |

The reader's pen input doesn't need `services/nativeInput.ts`: DOM pointer events say pen or mouse, and the
answer goes to the shared `pencilModeDecision` (`utils/ink.ts`).

A lint rule (`no-restricted-imports` in `eslint.config.js`) forbids `react-native`, `expo`, `expo-*` and
`@expo/*` in the shared files, so the boundary can't erode silently. KanjiApp must behave identically after
Phase 1, and the existing test suites are the check.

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

Each site is one module implementing:

```ts
interface SiteAdapter {
  matches(url: URL): boolean;
  videoKey(): string | null; // video id, watch id, or file name
  title(): { show: string; episode: number | null } | null; // for "Save to…" memory and Jimaku search
  tracks(): Promise<TrackInfo[]>; // language, kind (manual / auto / forced / image / file), label
  load(track: TrackInfo): Promise<Cue[]>;
  clock(): { now(): number; seek(ms: number): void; play(): void; pause(): void; paused(): boolean };
  hideNativeCaptions(hide: boolean): void;
  onNavigate(cb: () => void): () => void; // the sites are single-page apps
}
```

Sites change without notice, so each adapter is small, isolated and covered by a fixture test (section 11). The
approaches below are what other extensions use in 2026. Spikes S3–S5 and S7 confirm them before building.

- **YouTube**: the track list (`captionTracks`) is in the player response. Downloading a track now needs the
  player's own proof-of-origin token (`pot`) on the timedtext URL; without it the response is empty. The options,
  in order:
  1. Turn on the Japanese track through the player API, then read the player's own json3 response with a
     MAIN-world observer of `fetch` / XHR on `/api/timedtext`. This is the most robust, but it is a small patch of
     the page.
  2. ~~The service worker calls `youtubei/v1/player` as the Android client.~~ Dropped (28 October 2026): it means
     posing as another app to get past YouTube's token check, which is getting around a bot check. Option 1 only
     reads what the player already downloaded for the learner, in the learner's own browser.
  3. Fallback: read the on-screen caption DOM (current line only, no transcript).

  Auto-generated tracks (ASR) have no punctuation and more errors. They're labelled "auto-generated" and are
  never the default when a manual track exists. Ads play in the same `<video>`, so time-following pauses while an
  ad shows.
- **Netflix**:
  - A MAIN-world script reads the track list and the timed-text URLs from the player state: the player's
    internal session objects, with no contract, so they can change.
  - The page side downloads the IMSC 1.1 file from that URL (spike S4, 4.1.1): no host permission.
  - The URLs of the profile's languages are there before any choice; for another track the page side selects it
    briefly through the player and puts the learner's track back.
  - Image-based tracks (`nflx-cmisc`) have no text. The adapter says so ("This title's Japanese subtitles are
    images; Onigi Reader can't read them") and offers a subtitle file instead (4.4).
- **Crunchyroll**:
  - No Japanese tracks to read. The adapter finds the `<video>` (possibly inside the player's iframe, so the
    content script runs in all frames of the player's origin) and gives its clock.
  - The show title and episode number for the Jimaku search and per-show memory come from the page.
  - It leaves Crunchyroll's own English subtitles on.
- **Songs on YouTube**: the YouTube adapter also answers `song()`, `{ artist, title, seconds } | null`, from the
  music metadata or the title. `reader/src/sites/lrclib.ts` searches LRCLIB (exact match first, then search,
  filtered by length) and caches what it finds.
- **Apple Music** (`reader/src/sites/applemusic/`, spike S-AM, 4.6.1): a MAIN-world hook keeps the
  player's own `…/songs/{id}/syllable-lyrics` (or `…/lyrics`) TTML; `MusicKit.getInstance()` gives now-playing,
  the account storefront and `seekToTime`; the clock is the page's `<audio>.currentTime` (MusicKit's time is
  whole seconds). `song()` comes from `nowPlayingItem`. The panel takes the place of Apple's lyrics sidebar.
  Fallbacks: Apple's lyrics DOM, then LRCLIB.
- **Local file** (the `player` page): its own `<video>` with a file from disk; the title and episode come from
  the file name (`[Group] Show - 03.mkv`).
- **Jimaku** (`reader/src/sites/jimaku.ts`, used by Crunchyroll and local files): AniList search by title, then
  Jimaku entries by AniList id, the files of an entry, and a download (unzipping `.zip`). It needs the learner's
  API key; the endpoints are confirmed in spike S5.

### 6.7 What the breakdown needs for subtitles

KanjiApp's breakdown was tuned on textbook and corpus sentences, and subtitles are spoken Japanese. These gaps
matter. They are fixed in the shared code, so KanjiApp's breakdown improves too:

- **Spoken contractions** (`utils/deinflect.ts` rules + the grammar table):
  - てる / てた (ている), とく (ておく), ちゃう / じゃう / ちまう (てしまう)
  - なきゃ / なくちゃ, んだ / んです (のだ), ねえ / ねー for ない (知らねえ)
  - たって, ちゃ (ては), っす, じゃん, かな, っけ, って (quotative)

  Each gets a round-trip test like `deinflect.dictionary.test.js`, and the pinned splits in
  `breakdown.integration.test.js` must keep passing.
- **Names**: an unknown kanji or katakana run followed by さん / くん / ちゃん / 様 / 先生 is shown as "name", and
  so is any piece with a ruby reading that no dictionary word matches. Names count neither for nor against
  comprehension. Anime is full of names, so a names dictionary (JMnedict) may be worth it later. It's large, so
  check the size first.
- **Long vowels and small kana for emphasis** (すごーい, ええっ): normalised before lookup, shown as written.
- **Song Japanese** (4.6):
  - sung readings given in brackets in the lyrics (運命[さだめ], 行[ゆ]く, 本気[マジ]) become reading hints, as Netflix's
    ruby does (`utils/readingHints.ts`, shared; only kana counts as a reading, 君[Chorus] is a note). A hint that
    differs from the dictionary is kept on the piece (`sung`) and the card says so; for song lines
    (`sentenceCards(pieces, { song: true })`) it also warns that songs read kanji freely
  - poetic forms: ゆく (a reading of 行く), ～ぬ (and せぬ, こぬ) and ～ず have deinflection rules
  - fragments stay fragments
- **All-kana lines** (children's shows, auto-generated captions) split less reliably. This is a known limit, and
  ruby hints don't help there.

### 6.8 A smarter breakdown, for free

The breakdown should get context right (マッチをすった is 擦る "strike", not 吸う "inhale"; そのあいだ is その + 間)
without paying for anything. This section makes the pieces right: measure (Q1), fix what the measurement
shows (Q2), learn context from the corpus (Q3), spoken Japanese (Q4). They fix most mistakes, cost nothing at
runtime, and improve KanjiApp too. Section 6.9 then builds the sentence card on top.

**Q1: measure (baseline, 26 October 2026).** The Tanaka corpus, already downloaded by the ETL, indexes the words
of each of its 147,836 sentences (its B lines: dictionary form, sometimes the JMdict entry, and the form in the
sentence). That is a free answer key. A one-off run over 3,000 of its sentences gave:

| Measure | Result |
|---|---|
| Speed | ~2 ms a sentence (3,000 in 5.7 s, batched as `breakDownTexts` does), so a 500-line episode takes ~1 s |
| Corpus words found by the breakdown (recall) | 85.0% plain; 89.5% when helpers folded into a conjugated word count (勉強しています = 勉強 + する: KanjiApp folds する, ない, てしまう into the verb on purpose) |
| Breakdown words the corpus agrees with (precision) | 78.6% |
| Sentences with every corpus word found | 45.2% |

The corpus and the breakdown also split differently by convention: the corpus keeps set phrases (頭がいい,
大学を出る) and separates helpers. So a disagreement isn't always a mistake. In a sample of 40 disagreements
about 15 were real mistakes, roughly 1 word in 12, with three causes:

1. **Less common words are left out of the breakdown** (`AND common = 1` in `breakDownTexts`), so words in the
   dictionary go unseen and the text is split into wrong pieces: ペンキ (corpus usage 51), 渋々, 善人, 世間体,
   逆上, ひけらかす, かんかん. This is the largest cause and the easiest fix.
2. **Words written in kana** are split into kanji words by reading:
   - そのあいだ → あい (藍)
   - 目をさました → さま (様)
   - したとしぶしぶ → としぶ (都市部)
   - いっている → 要る
   - こつこつ → こ (子)

   Kana matches of kanji words are weak by rule, so between two weak options the rule can't tell which fits
   here.
3. **True context**: one spelling, two words (すった: 吸う or 擦る). The rarest of the three.

**Q1 as a tool**: `npm run breakdown:eval` (a script over the cached corpus, with a fixed held-out sample)
prints these numbers and the most frequent disagreements, so every scoring change is judged by them, alongside
the pinned sentences in `breakdown.integration.test.js`. The plan doesn't promise target numbers: the
conventions cap the agreement below 100%.

**Q2: fix the measured causes** (deterministic, in `utils/sentence.ts` and `services/db/breakdown.ts`):

- Let less common words in, with a penalty, so they win only where the common words can't cover the text well.
  This keeps the current guard against compounds swallowing a split the learner knows (読み終わる, お腹が空く).
- Missing onomatopoeia (こつこつ) is a dictionary-coverage question for the ETL (`EXTRA_MIN_USAGE`), and part
  of the roadmap's onomatopoeia item.

**Q2 + Q4 as built (26 October 2026)**, in `utils/sentence.ts`, `services/db/breakdown.ts`, `utils/deinflect.ts`,
`utils/grammar.ts`:

- Less common words and other spellings from `word_forms` (嘘 for うそ, ダメ for 駄目, ゆく for 行く) take part,
  a little behind common words (`UNCOMMON_WEIGHT`), and only where common words and grammar pieces can't tile
  the same text. 読み終わる stays 読み + 終わる and 彼の stays 彼 + の, while 善人, 世間体 and ペンキ are words.
- A single kana is never a kanji word by its reading (ら is not 等), except prefixes and suffixes (お as 御).
- Spoken forms: てん (してんの), ちゃ (ては), ちゃダメ, ねえ (知らねえ), てゆく. Endings in the grammar table: じゃん,
  じゃないか, ぞ, ぜ, さ, よな, っけ, っす, もん, だって.
- Result on the held-out sample: recall 89.2 → 91.0%, precision 78.2 → 82.2%, sentences with every word found
  45.6 → 52.2%. The spoken forms are pinned in `breakdown.integration.test.js` (the corpus is written Japanese,
  so it can't measure them).

**Q3: learn context from the corpus** (the "smart" part, still no AI). This is what Japanese analyzers like
MeCab and Sudachi do with costs learned from annotated text:

- The ETL counts, over the corpus' indexed sentences, which word follows which (word pairs, and part-of-speech
  pairs for words seen too rarely). The counts go into a small `dict.db` table (pruned to pairs seen at least
  twice; size checked before committing).
- The breakdown already scores every split. It adds "how likely is this word after the previous one" to the
  score, and picks the best path through the sentence (Viterbi).
- その + 間 and 目を + 覚ます are frequent pairs, so the kana cases in cause 2 resolve themselves.
- Weights are tuned on one part of the corpus and checked on the held-out sample, so the numbers stay honest.
- Limits: the corpus is written and translated sentences, not anime dialogue (Q4 covers speech), and its index
  was made semi-automatically and has mistakes.
- It runs in milliseconds, is repeatable, and works on the phone in Expo Go. KanjiApp's breakdown gets the same
  improvement.

**Q3 as built (26 October 2026)**: `word_bigrams` in `dict.db` (72,447 pairs, +0.7 MB) with each pair's PMI;
the breakdown's path search adds `CONTEXT_WEIGHT` (0.3) × PMI between neighbours and tries up to 3 words per
span. Raw counts made it worse (they reward splitting next to frequent particles); PMI helped. Held-out sample:
recall 91.0 → 91.5%, precision 82.2 → 82.5%, sentences with every word found 52.2 → 54.3%. Limits: the corpus
indexes some phrases as one word (その間), so their parts never form a pair, and kana verbs like さました still
lose to a split; the AI layer (6.9) covers what's left.

**Q4: spoken Japanese**: 6.7.

Q1–Q4 make the breakdown *right*. Section 6.9 makes it *explain*.

### 6.9 The sentence card: translation, deconstruction, meaning, notes

Today a breakdown is a list of pieces: each word with its dictionary form, meaning and conjugation steps. The
sentence card explains the sentence as a tutor would, in four parts. Example:

```
先生に言われたことを、まだ全然やってないんだ。

TRANSLATION   I still haven't done any of what the teacher told me to do.
              (from the video's English track · ✦ AI on this PC when there is none)

DECONSTRUCTION
  ┌ 先生に言われた ─────────┐  describes こと (a clause in front of a noun)
  │  先生 teacher  に by     │
  │  言われた = 言う → passive → past   "was told"
  └──────────────────────────┘
  こと を        the thing(s)          ← object of やってない
  まだ           still / not yet
  全然           (not) at all          ← needs a negative: ない ✓
  やってない     やる → て-form + いる (spoken: てる) → negative   "haven't done"
  んだ           explaining the situation

MEANING     ✦ The speaker admits they haven't done what the teacher asked. んだ makes it an
              explanation of their situation (it can sound like an excuse), and 全然 stresses that
              nothing at all has been done yet.

NOTES
  · Casual speech: plain forms; やってない is やっていない with い dropped.
  · No subject is said: in a statement it is usually "I".
  · まだ + negative ている = "haven't … yet".
  · 全然 + negative = "not at all" (Good to know).
  · Passive + に: に marks who did it (the teacher told).
  · Grammar: ～んだ, ている, passive  → links to the pattern pages
```

A second example of the meaning part, which says what the sentence *does* and how its key pieces shape it:

```
あの時嘘をついてごめんなさい。

MEANING     An apology · polite                                  (code: ごめんなさい)
          ✦ This is an apology for having lied at some earlier time. The speaker is saying
            they are sorry for the act of lying, and あの時 makes it clear the lie happened
            in the past.
```

What makes each part, from the most reliable source down:

| Part | Made by | Same every time? |
|---|---|---|
| **Deconstruction** | **Code** (Q5): pieces grouped into phrases (a content word + its particles and helpers), each phrase's role from its particle (topic は, subject が, object を, time, place, by / with, to / from), what modifies what (Japanese modifiers come before what they modify, so a clause before a noun describes it: 言われた → こと), connectors (から, ので, けど, て-form chains), the sentence-final tone (ね, よ, か, んだ) | Yes: deterministic, pinned tests |
| **Forms in English** | **Code** (Q5): the conjugation steps (`utils/deinflect.ts`) turned into English from templates. Potential + negative + past → "couldn't …", progressive → "is …-ing" / "has …", passive → "was …-ed", たい → "want to …", conditional → "if …". Combined with the word's gloss: 食べられなかった → "couldn't eat". | Yes |
| **Notes** | **Code** (Q5), rules over the structure and the words: politeness level, casual contractions, an unsaid subject, adverbs with a fixed partner (`ADVERB_PARTNERS`, checked: is the negative there?), the transitive / intransitive partner, counters, the grammar patterns found (`utils/grammarPatterns.ts`, linked) | Yes |
| **Translation** | **The video's English line** at the same time (a human translation of this very line), else the Tanaka corpus' English if the sentence is in it, else **the local AI** (Q6), marked ✦ | Human ones yes; AI ones fixed once made (below) |
| **Meaning**: what the sentence *does* (the type line: a question, a request, an apology, thanks, an invitation, a prohibition, plus the politeness level) and its key grammar points (`sentencePoints`: up to 3 from `GRAMMAR_PATTERNS` and the grammar table) | **Code** only. Where the translation's English differs from a word's dictionary meaning, the deconstruction under it shows the word itself. | Yes |

**Q5: the deterministic card** (shared code, pure: `utils/sentenceCard.ts` for phrases, roles, type and notes;
`utils/formEnglish.ts` for forms in English; built 26 October 2026 and shown on KanjiApp's breakdown screen):

- It builds on the breakdown's pieces and the grammar table, and gets better as Q2–Q4 make the pieces right.
- Tested like the breakdown: ~50 pinned sentences, each with its expected phrases, roles, modifier arrows and
  notes, written by us.
- Spoken Japanese is loose: particles get dropped (ケーキ食べた？) and order gets turned around (食べた？それ). A
  phrase without a particle gets the role "?" rather than a guess, and a predicate that comes first is marked
  "turned around (said first)".
- It runs in milliseconds and needs nothing, so **KanjiApp's breakdown screen gets the same card** (without the
  AI parts), on the phone, in Expo Go.

**Q6: the local AI translates, and nothing else** (built 2 November 2026, `reader/src/ai/`). Spike S6 (section 13,
"Still open" 1) found that models of a size this PC runs translate well but invent grammar when asked to explain, and
the learner wants natural English (a word-for-word translation read too clunky). So:

- **One job**: a natural English line (`translation`, at most 200 characters) for a line that has no English of its
  own. Meaning, notes and grammar stay code (Q5).
- **Same input, same output**: temperature 0, a fixed seed, one model named in Settings, one fixed prompt
  (`PROMPT_VERSION`), and a JSON schema Ollama enforces (`format`).
- **Grounded**: the prompt is the line, the code-made card (type, phrases, notes) and the breakdown with each word's
  dictionary senses, after one worked example (俺はもう誰にも負けない。); `translationPrompt` builds it exactly as the
  spike measured it (`prompt.integration.test.ts`).
- **Checked**: an answer that isn't JSON, is empty, too long, or still Japanese is dropped; the card then shows only
  its code-made parts.
- **Made once, kept**: in the extension's own storage, keyed by line + model + prompt version, so the learner sees the
  same English every time; a new model or prompt makes it anew. Not in user.db, except on a saved line: when a word
  is saved with its line and the line has no English of its own, the AI's English that was *already made* goes
  with it, marked (`translation_by` = `ai:<model>`, 5.2; `keptTranslationFor`). Saving never asks the model.
- **Marked**: ✦ and "Translated by the AI on this PC; it may be wrong".
- **Never in the way**: off by default (Study → Settings → Translation by AI · this PC). Asked only when a card opens
  on a line without English. A transcript or song without English loads the model ahead (Gemma 4 26B takes about
  35 s from disk; checked through the extension: 32 s cold, then under 1 s), with the same options as the lines
  (else Ollama loads it again), and Ollama keeps it 15 minutes after the last line, then frees its memory. The processor threads
  it may use are capped (6 by default).
- **Models** (spike S6 runs 3–4, an RTX 4060 with 8 GB and 32 GB of memory): **Gemma 4 26B A4B**, the default (a
  mixture of experts, about 4B active, 1.7 s a line, partly on the processor, about 18 GB while loaded; the better
  translations, songs above all), and **Gemma 4 E4B**, the light one (0.3 s, fully on the graphics card).

The rules the earlier design had for an AI *meaning* and *nuance* (short, never tone, checked sense indexes) are in
this file's history; they come back only if a model ever explains well enough.

**Engines, both free, on this PC** (an RTX 4060 with 8 GB of video memory handles both):

- **Ollama** (the one used): a free local server running open models on the GPU, spilling to the processor and
  memory when a model is bigger than the graphics card; the two Gemma 4 models above. The background script talks
  to it on `127.0.0.1:11434`; `OLLAMA_ORIGINS` must name the extension (10.6), or Ollama refuses (403) and the card
  says so.
- **Chrome's built-in model** (Gemini Nano through the Prompt API): not used; in spike S6 it was the weakest and
  never the same twice.

**Two more writing jobs** (R8b, R8d; built 2 November 2026, `reader/src/ai/tasks.ts`, `example.ts`; spike R8a,
`docs/spikes/r8/`). Same rules as the translation: off by default, on a click, ✦, kept per input and prompt version
(`EXAMPLE_VERSION`, `READS_VERSION`), the model never grades.

- **An example for a word** (Words → a word → "Example by the AI"): the model writes a short sentence; code shows it
  only if the breakdown covers every part, it holds the word (by entry, so another spelling counts), and at most one
  other word is new to the learner (`checkExample`, `knowledgeSql` through `getWordKnowledge`). A refused sentence is
  named to the model on the next try, up to three; if none passes there is no example. **Keep as a saved line** saves
  it (`source_kind` 'text', `source_ref` `ai:<model>`, `translation_by` `ai:<model>`, so KanjiApp shows it as the
  AI's); anything not kept is only in the cache. In a live run with a stand-in learner who knows the core
  vocabulary, 8 of 12 words got a sentence (3 needed a second or third try).
- **What it reads as** (Breakdown → "What it reads as"): the model says in English what a sentence literally says, as
  written, so a wrong tense or particle shows in the English ("Yesterday, I watch a movie"). An answer that mentions
  particles, grammar, corrections or "wrong" is dropped (`readReading`). It does not say right or wrong and is never
  a review.
- **Not built, on purpose**: mnemonics for slipping cards (R8c): the stories invented parts and false look-alike
  differences in the trial.

**When translations are made**:

- **Built**: on request, when a line's card opens on a line without English.
- **Built** (KanjiApp 2.10.0): saved lines carry the AI's English when it has been made (a card opened, or Prepare
  this song), marked ✦ on the phone and in Study. A line saved before its English exists has none, as before.
- **Prepare this song** (built 2 November 2026): in the lyrics panel's tools, "✦ Prepare N lines" (when the AI is on and
  some lines have no English) translates them one after another, with a count and a stop; each is kept, so every
  card then opens at once. A line with no usable English is skipped; Ollama off, refused or missing ends it with the
  reason. `reader/src/ai/prepare.ts`, `usePrepareSong.ts`.
- **Prepare this episode** (optional): cards for every line of an episode made in the background before
  watching, about 500 lines at a few seconds each, so roughly half an hour of GPU time. Comprehension and
  underlines never wait for it.
- Later, maybe: KanjiApp's breakdown asks Onigi Reader for a card over the home Wi-Fi link while it is
  connected.

**Not used**: paid APIs, and free tiers of cloud AI (limits and terms change, and the learner's text would leave
the PC). Apple's on-device model on the iPhone (Foundation Models, iOS 26) is free but needs native code and
an Apple Intelligence iPhone; cards made on the PC cover the need.

### 6.10 Speech

The reader speaks with the Web Speech API (`lang: 'ja-JP'`), using the cleaning shared with `utils/speech.ts`.
Voice choice follows `utils/voices.ts`'s idea (most natural first): Chrome's online Japanese voice, or the
Microsoft Japanese voices installed on Windows. The `speech` settings stay per device.

---

## 7. UI

### 7.1 Principles

Onigi Reader is designed for the PC on its own terms. Nothing is copied from KanjiApp's phone screens just
because it exists there. When the PC can do something better, the reader does it the PC way:

- **Keyboard first.** Every action has a key, and **Ctrl+K** searches everything.
- **Hover.** Previews of words and kanji wherever they appear, not only on video.
- **Several panes.** A list and its detail side by side, and the transcript beside the video.
- **Density where it helps.** Sortable, filterable tables of words, lists and saved lines.
- **Direct manipulation.** Shift / Ctrl-click to select several, drag onto a list, right-click menus.
- **The pen.** A large canvas, pressure, real pen detection.

What stays the same as KanjiApp is only what the learner's data *means*, so nothing reads differently between
the two apps:

- **Word-state colours**: new is indigo, learning amber, known sage. Vermilion is a miss, never a word state.
- **Kanji box colours** (`leitnerColor`) and box names (`leitnerName`).
- **Words for shared things**: "list" (never "tag"), "My words", "Tricky kanji", the な / い colouring of
  adjectives.

Typography, layout, density, navigation and motion are the reader's own choice. A calm, editorial look still fits
learning; the overlay in particular stays quiet (one line, no controls until hovered) and never covers the
video.

### 7.2 Tokens and fonts

- The meaning colours above come from `constants/theme.ts`, so both apps change together. A generator
  (`reader/scripts/theme-css.ts`) writes them (light and dark) as CSS variables. The reader's own tokens
  (spacing, radii, type scale for a desktop screen) live in `reader/src/ui/tokens.css`.
- Fonts: Hiragino isn't installed on Windows. Starting point, to be tried on screen:
  - headwords: `"Yu Mincho", "Noto Serif JP", serif`
  - UI: `"Yu Gothic UI", "Meiryo", sans-serif`
  - Latin: `system-ui`

  Furigana needs a font with clean small kana; check Yu Gothic at 10–11 px in spike S2.
- Over video the overlay is dark (light text on a translucent `#14120F` band). The side panel and Study follow
  the system theme.

### 7.3 Sketches

Subtitle overlay (bottom of the video):

```
                    の         い
      もう 食べられなかった って 言ってた じゃん          [72%]
           ━━━━━━━━━━          ┄┄┄┄┄┄
      "You said you couldn't eat any more."
      ‹ A    S ↻    D ›    Q auto-pause    R ふりがな    E English
```

(━ new word, ┄ learning; the controls row shows on hover only.)

Word popup (anchored above the clicked word, 360 px wide):

```
┌────────────────────────────────────────────┐
│ た べ る                          🔊  ✓ Known │
│ 食べる     ⌐‾\_  る-verb · N5 · core 112    │
│ to eat; to live on                         │
│ 食べられなかった = 食べる → can → not → past │
│ 食  eat · food            ▮ Confident      │
│ ⬇ Save to My words + Frieren · words   ⋯   │
└────────────────────────────────────────────┘
```

The panel beside the video (transcript):

```
┌ Frieren · episode 3 ───────── 72% known ┐
│ New words in this episode (38)   Save…   │
│ Timing  −0.4 s   [ sync to this line ]   │
│ ──────────────────────────────────────── │
│ 03:12 ● もう食べられなかったって言ってた… │  ● = one new word
│ 03:15   そうだっけ？                      │
│ 03:18   ...                              │
└──────────────────────────────────────────┘
```

### 7.4 Study layout

```
┌──────┬──────────────────────────────────────────┬─────────────────────────────┐
│ Today│ Words                  🔍 Ctrl+K   ⚲ filter│ 食べる  たべる   ⌐‾\_  ✓ Known │
│ Review│ ● 食べる  たべる  to eat   N5  Frieren 3 │ to eat; to live on          │
│ Words│ ┄ 頃      ころ    time     N4  Frieren 3 │ ─ forms ──────────────────── │
│ Kanji│   静かな  しずか  quiet    N5  YouTube   │ 食べない  食べた  食べられる │
│ Lists│ ● 渋々    しぶしぶ reluctantly  Frieren 3 │ ─ from your videos ───────── │
│ Saved│ …                                        │ 03:12 もう食べられなかった…  │
│ ⚙    │ 3 selected:  Mark known · Save to… · ⌫   │ ─ kanji ── 食 ▮ Confident    │
└──────┴──────────────────────────────────────────┴─────────────────────────────┘
```

- A left rail of sections, the main pane, and a detail pane that opens beside it (never over it). Panes resize,
  and the detail pane can be pinned.
- Review uses the full window: the card centred, with room for the whole back at once. Writing gives the canvas
  most of the screen, with the prompt beside it, not above.
- Dialogs only for real choices (Save to…, Merge a file); everything else happens in place.

### 7.5 Keyboard shortcuts

Every key lives in one list, `reader/src/ui/shortcuts.ts`, which the app shows: **?** anywhere in Study (or Keys at
the foot of the rail) opens all of them, and **Keys** in the badge on a video shows the video's. A key added in code
is added there. Keys never act while the learner types in a box, and on a video they avoid YouTube's, Netflix's and
Crunchyroll's own (Space, K, J, L, F, M, C, the arrows, the digits outside the popup).

On a video (built for YouTube, 16.4):

| Key | Action |
|---|---|
| `A` / `S` / `D` | previous line / repeat line / next line |
| `Q` | auto-pause at the end of each line |
| `R` | cycle furigana mode (new words / all / off) |
| `W` | hide the line until hovered |
| `G` | the transcript beside the video (also in the 鬼 menu) |
| `B` | the spoken line's sentence card in the transcript (again: close) |
| `X` | save the line on its own (also ＋ at the end of the line): a saved line with no word |
| click a word | its popup (pauses the video) |
| In the popup: `1` / `3` | mark not known / known |
| `Esc` | close the popup (or the Keys card) and play on |
| `Alt` + `O` | Onigi Reader off / on (also in the 鬼 menu) |
| `E` | English line on / off (the video's English track made by people; kept per PC) |
| `[` / `]` (Shift: ×10) | subtitle file timing −100 ms / +100 ms (built 8 November 2026, only while a file is on the video) |
| `Shift` (hold) | show known words; with hover, the popup anywhere (later) |
| In the popup: `V` / `Shift+V` | save as last time for this channel / choose where |

Study's keys (sections, Review, flashcards, writing, drills, Words, Kanji, Grammar, Breakdown) are listed in the same
file and in Study's Keys panel; they can be changed in the `reader` settings later.

---|---|
| `A` / `S` / `D` | previous line / repeat line / next line |
| `Q` | auto-pause at the end of each line |
| `R` | cycle furigana mode |
| `E` | English line on / off |
| `[` / `]` (Shift: ×10) | subtitle file offset −100 ms / +100 ms |
| `W` | hide Japanese until hovered (later) |
| `Shift` (hold) | show known words; with hover, the popup anywhere |
| In the popup: `V` / `Shift+V` | save as last time for this show / choose where |
| In the popup: `1` / `3` | mark new / known |
| `Esc` | close the popup |

---

## 8. Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Extension framework | **WXT** (Vite-based, Manifest V3, shadow-root content UIs) | Handles reloading and the manifest; a Firefox build later is one flag |
| UI (overlay, popup, panel, player, Study) | **React DOM** (same major version as KanjiApp) + plain CSS with the generated variables | One stack for everything. A small component set of our own (`RubyText`, `WordPopup`, `SubtitleLine`, `Transcript`, `SaveTo`, `KnownToggle`, `DataTable`, `Pane`, `CommandPalette`, `PenCanvas`). A headless table library (e.g. TanStack Table) if the word table needs one. |
| Study routing | a small client router over extension pages (e.g. TanStack Router or a hash router) | Extension pages have no server, so no Expo Router |
| Pen canvas | DOM pointer events + SVG (KanjiVG paths, like KanjiApp) | Pressure from `PointerEvent.pressure`; logic from `utils/ink.ts`, `utils/strokeFeedback.ts`, `utils/strokeTimeline.ts` |
| Local AI (optional) | **Ollama** on `127.0.0.1` (Gemma 4 26B A4B, or E4B as the light one) | Off by default; translation only; temperature 0, JSON schema, kept per line (6.9 Q6) |
| Database | **`@sqlite.org/sqlite-wasm`**, `opfs-sahpool` VFS, in a worker | FTS5 and JSON checked in S1 |
| Unzipping Jimaku files | a small pure-JS unzip library (e.g. fflate) | `.zip` only |
| State | **zustand** | Same as KanjiApp |
| Language | **TypeScript strict**, the same compiler options | `reader/tsconfig.json` extends the root and maps `@/*` to the repo root |
| Tests | **Jest** for shared code (as now), **Vitest** for `reader/` (Vite-native), **Playwright** with the unpacked extension for end-to-end | The integration suites keep running `services/db` on `node:sqlite` |

Pin exact versions when adding them, as with `ts-fsrs`.

---

## 9. Repo layout and commands

As built (section 16 says what each part does); planned parts are marked.

```
reader/                    Onigi Reader (own package.json and lockfile; not an npm workspace)
  wxt.config.ts            manifest (name, permissions, CSP); srcDir = the repo root so `@/` is shared code
  eslint.config.js         the reader's lint run (no HTML sinks), with the root's ESLint packages
  vitest.config.ts         the reader's tests (src/**/__tests__)
  entrypoints/
    background.ts          the toolbar button opens or focuses Study
    study/                 Study's page (index.html, main.tsx)
    offscreen/  *.content/  sidepanel/  popup/  player/      (planned, with the reader)
  src/
    db/                    the database worker, opener, engine, RPC protocol / server / client
    data/                  backup files and safety copies on the PC
    ink/                   pen input, the canvas, stroke-order replay, the writing board
    study/                 Study: App, sections, nav, Today, Review (review/), Words (words/), Kanji (kanji/),
                           Lists (lists/), Breakdown, Data, Settings, Ctrl+K, the kanji hover
    ui/                    DOM components (RubyText, WordRuby, ConjugationTable, PitchAccent, KanjiGlyph, Bars...),
                           tokens.css, the generated theme.css
    speech.ts              Web Speech API
    link/  subtitles/  sites/  ai/                          (planned, with the reader)
  scripts/
    copy-dict.mjs          assets/dict.db -> public/dict.db when its version changed
    theme-css.mjs          constants/colors.ts -> src/ui/theme.css
    e2e.mjs                Study end to end in headless Chrome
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
- Verification for reader work: the root checks (`npm test`, `npm run typecheck`, `npx expo lint --max-warnings
  0`) plus `npm run reader:test`, `npm run reader:typecheck`, `npm run reader:lint`, and `npm run e2e`.

---

## 10. Security and privacy

Onigi Reader runs inside other sites' pages, reads files and lyrics from the internet, talks to a local AI and
opens a network link to the phone. Each of those is a way in. The rules below are part of Phase 1 (and Phase 7
for the link), not something added at the end.

### 10.1 Permissions: only what is used

- **Host permissions** are named sites only:
  - the video sites: YouTube, Netflix, Crunchyroll and their player and subtitle domains where a site needs one
    (Netflix doesn't: its page side fetches the subtitles, spike S4)
  - Jimaku, AniList and LRCLIB
  - `http://127.0.0.1:11434` (Ollama, from the background script only: 10.6)

  Never `<all_urls>`. A site's own pages (YouTube, Apple Music) need no host permission: the content script runs on them
  by its `matches`; the host permission is for what the extension fetches itself (LRCLIB, from the background script).
  "Any page" (4.8) is an **optional** permission, asked for when the learner turns it on,
  and removable.
- **API permissions**: `storage`, `unlimitedStorage`, `offscreen`, `sidePanel`, `alarms`, and `scripting` for the
  optional any-page script (built: also `activeTab`, so "Underline this page" works on the tab the learner is on through the
  click on the toolbar button, with no permission to every site). Not `tabs`, `history`, `cookies`, `webRequest`, `downloads` or `debugger`. Backups are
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

- **Extension pages** (Study, side panel, popup, player) get both RPC levels, `sql` and `api` (6.3). The worker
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

- **The listener is off unless the link is turned on** (Settings → Onigi Reader on the phone), and it listens only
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
  (checked, 6.9 Q6), and nothing it says triggers an action. Only the extension's own pages and its content scripts
  on the sites it runs on can ask for a translation (the background script checks the sender). That stays a rule: the AI
  never gets tools or the power to write data.

### 10.7 What leaves the PC

| Goes to | What | When |
|---|---|---|
| YouTube, Netflix, Crunchyroll | The requests their own players make; for YouTube option 2 (6.6), one player request per video | While watching |
| AniList, Jimaku | The show's title and episode number; the Jimaku key | On a subtitle search |
| LRCLIB | The song's title, artist and length | On a lyrics search |
| The phone, on the home network | The data snapshot, encrypted (10.4) | On a link sync |
| Ollama / Chrome's model | Lines and their breakdown, all on this PC | On a card |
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
  `deinflect.dictionary.test.js` passing and is compared with `npm run breakdown:eval` (6.8 Q1) before and
  after. New spoken forms get their own pinned sentences, written by us, not copied from shows.
- **Sentence card (code parts)**: ~50 pinned sentences with their expected phrases, roles, modifier arrows,
  English forms and notes, like `breakdown.integration.test.js`.
- **Local AI**: no tests against a live model in the suite (it isn't installed in CI). The prompt building and
  the answer checking (a sense index must exist, a referenced word must be in the breakdown) are pure functions
  with unit tests. Spike S6's 30 sentences are kept as a manual check when the model or prompts change.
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
- **KanjiApp link**: `sync.integration.test.js` gets a third device (the reader) with saved lines and the compat
  rule (5.5). Encryption gets a round-trip test with fixed vectors on both sides.
- **Security**:
  - the worker refuses `sql` from a content script and malformed `api` arguments
  - hostile inputs: HTML and scripts in subtitles, lyrics and AI answers show as text; oversized files, too many
    cues and a zip bomb are refused
  - the manifest test fails if a permission or host permission is added that isn't in 10.1
- **End to end**: Playwright loads the unpacked extension against a local fixture page (a `<video>` with a test
  clip and a fixture track) and checks the overlay, popup, known toggle, Save to… and timing tools. Real YouTube,
  Netflix and Crunchyroll are checked by hand with a short checklist (in `docs/testing-checklist.md`).

---

## 12. Phases

Each phase ends usable and tested, with CLAUDE.md updated for what it built.

### Phase 0: spikes (throwaway code in the scratchpad; results written back here)

Spike numbers here are this file's own (S1–S7); work-plan.md numbers its Songs track S1–S6 separately.

- **S1, SQLite in the extension**: **done** 28 October 2026 (kept as `reader/src/db/__tests__/open.integration.test.ts`).
  FTS5 and `json_each` are there; deserializing the 39 MB dict.db takes ~6 ms; 500 lines break down in ~0.5 s (16.2).
- **S2, pen and type in Chrome**: waits for the learner's tablet. Questions: does Chrome report `pointerType: 'pen'`
  and pressure, is the latency fine on an SVG canvas, does Windows' press-and-hold menu stay away, how do furigana
  look in Yu Gothic at 10–11 px. Decides the pen canvas and the fonts.
- **S3, YouTube**: **done** 28 October 2026 (6.6 option 1). The full Japanese json3 track arrives in the learner's
  Chrome and the line follows playback, a seek, a pause and full screen. Some channels burn Japanese text into the
  picture, so the line can show twice (a "hide the line" key covers it).
- **S4, Netflix**: **done** 2 November 2026 (4.1.1, `docs/spikes/s4/`). Two titles, both with a text IMSC 1.1
  Japanese track with ruby, its URL in the player's state before any choice; the page side fetches it; seeking
  through the player API is exact. No image track was seen.
- **S5, Crunchyroll + Jimaku**: planned. Where the `<video>` is, the title and episode from the page, the Jimaku API
  (search by AniList id, list, download, unzip), an `.ass` file following the stream with an offset.
- **S6, local AI on the RTX 4060**: **done** 2 November 2026 after four runs (section 13, "Still open" 1;
  `docs/spikes/s6/`): the AI translates only, with Gemma 4 26B A4B (6.9 Q6).
- **S7, lyrics**: planned as a listening check of 20 songs (YouTube captions vs LRCLIB, metadata matching, timing
  offset); the song code is built already (4.6.2).

### Phases 1–3: foundation, YouTube overlay, known words

**Built** (28 October 2026, section 16; saved lines 5.2): the shared code boundary (6.4), `reader/` with WXT and the
database worker (6.2, 6.3), the security baseline (10.1–10.2), the YouTube adapter and overlay with the keys, the word
popup, known-word underlines, the comprehension %, the transcript with i+1 marks and new words, **Save to…** with
per-show memory, and the sentence card. The browser-restart check of the database was done by the learner (7 November 2026).


### Phase 4: songs

- **Built** 1 November 2026 (4.6.2): the lyrics layout, the LRC and TTML parsers, song detection from the video,
  Apple Music and LRCLIB, the learner's correction, `.lrc` drop, timing tools, full-screen lyrics, New words in this
  song, saved lines with `source_kind` 'song'; song Japanese in the card (6.7, done on `main` 2 November 2026).
- **Built 2 November 2026**: the local AI's ✦ translation on the card of a line without English (6.9 Q6). Not
  yet: Prepare this song. The meaning stays code (spike S6, section 13).
- **Done when**: a Japanese music video plays with its lyrics scrolling beside it, line by line in time, with
  furigana, underlines, the popup and each line's full card (translation and meaning included), and the song's new
  words can be saved. The same card opened twice reads the same.

### Phase 5: Netflix

- The Netflix adapter; the IMSC parser with ruby hints and `tickRate`; the image-track message; seeking through
  the player API.
- **Done when**: Netflix titles with text subtitles work the same as YouTube.
- **Built** 2 November 2026 (16.4.1); seen working by the learner on an anime episode.

### Phase 6: subtitle files (Crunchyroll and local video)

Steps, order and handoffs: `docs/pc-sources.md` (track V). **Subtitle files on YouTube and Netflix built 8 November 2026
(V2)** (the parsers, drop or choose, timing keys and memory), and **the local video page (V3, 8 November 2026)**: a file or a
folder of episodes in an extension page with the same overlay. Jimaku (V4) and Crunchyroll (V5, after the spike S5 = V1, which
the learner put last) are still to do.

- SRT / VTT / ASS parsers; drop or choose a file; the timing tools (offset keys, sync to this line, remembered per
  show).
- The Crunchyroll adapter, the Jimaku client (key in local storage, search, unzip), and the `player` page for local
  video.
- **Done when**: a Crunchyroll episode and a local episode play with a Jimaku file following them, found in a
  click or two, and the next episode starts with the right file and offset.

### Phase 7: link with KanjiApp

- Stage A (5.3): Merge a file on both sides, Export for KanjiApp, the compat rule (5.5).
- KanjiApp's side of saved lines (5.2): the word page section, card backs, the Saved lines screen, links to the
  moment.
- Stage B (5.4): the WebSocket listener in `modules/kanji-sync`, pairing, the handshake and encryption (10.4),
  and the reader's connect loop (no pairing, by the learner's choice).
- **Done when**:
  - a word saved in Onigi Reader comes up as a My words flashcard on the phone, with the saved line on its back
  - a word marked known on the phone has no underline in the reader
  - both happen by themselves at home with KanjiApp open
  - only addresses on the home network connect

### Phase 8: Study (designed for the PC)

- The `study` page with the layout of 7.4 and the first version of 4.9, in its order:
  1. Review (keyboard flashcards, pen writing with feedback and replay)
  2. Words table with detail pane
  3. Kanji
  4. Lists and saved lines
  5. Ctrl+K
- Backup download / upload, safety copies in OPFS, speech (6.10).
- **Done when**: a day's writing reviews (with the pen) and flashcards can be done on the PC, and the phone has
  them after the next link. Words can be found, sorted, selected and put into lists faster than on the phone.
- **First version built** 28 October 2026 (section 16), before Phases 2–7 at the learner's request; "the next link"
  is a backup file until Stage B.

### Phase 9: any page and text

Steps and decisions: `docs/pc-sources.md` (V6, V7). **V6 and V7 built 8 November 2026** (Shift + hover, "Underline this page" and the text reader; what is built and what is not: their sections there).

- Shift + hover popup on any page, "Underline this page", and the text reader with recent items.

### Phase 10: later

- audio clips of saved lines
- subtitles inside MKV files (built, V9)
- EPUB (built, V10)
- stats history (4.10)
- Study's later screens (4.9)
- the garden & journey on the PC (4.11), once KanjiApp has it
- daily games and Tama's teahouse (`docs/daily-games.md`)
- a names dictionary
- a Firefox build
- "words I've looked up 3+ times"

The order is as numbered. Phase 7 (the link) can move before 4, 5 or 6 if getting saved words onto the phone
matters more than songs or more sites: it doesn't depend on them.

---

## 13. Answers and open questions

Answered by the learner on 26 October 2026:

| Question | Answer | Where it shows |
|---|---|---|
| Browser | **Chrome** | D1, sections 8–9 |
| Sites after YouTube and Netflix | **Crunchyroll and local files** | 4.4, 6.6, Phase 6 |
| Where a saved word goes | **The learner chooses each time** (remembered per show) | 4.7, Save to… |
| Automatic link with KanjiApp | **Home Wi-Fi** | D7, 5.4 |
| Pen tablet | **Yes**: writing reviews are part of Study | 4.9, Phase 8 |
| Separate app? | **Yes, "Onigi Reader"**, separate from KanjiApp but sharing code and data | Section 2 |
| Copy KanjiApp's UI? | **No**: where the PC can do it better, do it the PC way | D4, 4.9, 7.1, 7.4 |
| A smarter breakdown? | **Yes, but free**: no paid services doing the app's job | D6, 6.8 |
| What "smarter" means | **A context-based sentence card** (translation, deconstruction, meaning, notes) that gives the same answer every time, not a chat answer | 6.9 |
| Security | **Take it into account**: the extension lives in the browser | D9, section 10 |
| Jimaku | **Yes**, the learner makes a free account. The key is typed into Onigi Reader's settings (local storage, 10.5) once Phase 6 exists, never into a chat, a file or the repo. | 4.4, Phase 6 |
| PC hardware | **NVIDIA RTX 4060** (8 GB): Ollama with a 7–9B model, Chrome's built-in model as a fallback; AI translation for lines without English is in | 6.9 Q6 |

Still open:

1. **Which local model** (spike S6, three runs on the RTX 4060, 30–34 sentences, temperature 0; files and the
   per-card reads in `docs/spikes/s6/`; **paused by the learner on 2 November 2026**):
   - **Run 1 (26 October)**: Qwen3 8B 6.2 s a card, same on re-run 8/10, 2/30 cards failing the checks; Llama 3.1
     Swallow 8B 6.7 s, 3/10, 22/30; Gemma 3 12B 40 s (does not fit in 8 GB). Re-runs are not always identical even at
     temperature 0, which confirms "made once, kept"; models trust a wrong breakdown and invent grammar.
   - **Run 2 (2 November)**, with the code-made card and its notes in the prompt: Qwen3 8B 1.7 s a card, 5/33 lines with
     wrong Japanese; Qwen3.5 9B 2.1 s, 2/33 wrong but 9/33 failing the checks (ignores "no tone, no story"); Gemma 4
     E4B 0.7 s, 2/33 wrong; Chrome's Gemini Nano 3.6 s, never the same twice, 25/33 over the rules (the weakest, not
     good enough even as a fallback). The checks catch form, not meaning: all of them misread things like
     怒られちゃう, ぬ and 忘れてきた. The code's own mistakes leaked into the AI's (a wrong sentence type).
   - **The learner's read: none of them is good enough at explaining.** Run 3 split the work: **the AI only
     translates** (Gemma 4 E4B 0.3 s a line, Qwen3.5 9B 0.6 s, both identical on all 10 re-runs, fully on the GPU at
     `num_ctx` 4096; small slips such as dropping だけ), and **the meaning comes from code**: the type line, the
     card's `points` (`sentencePoints`: up to 3 key grammar points from `GRAMMAR_PATTERNS` and the grammar table,
     skipping basics and what the notes say) and the notes, with new patterns and notes for the spoken and song
     Japanese the models got wrong (on `main`).
   - **The learner's read of the card preview**: Qwen and Gemma about even (7–6). What matters is not fluent English
     but **a close translation that traces back to the Japanese**; a slip is a dropped or added word, never nonsense.
   - **Run 4 (2 November 2026)**, a "close" prompt (every word shows, nothing added, clunky English is fine;
     `PROMPT=close` in `translate.js`, files `tr-close-*.json`) and bigger mixture-of-experts models spilling to the
     CPU (6 threads, unloaded after 5 min): Gemma 4 E4B 0.3 s a line, now keeps だけ / ひとりで / ぞ, still garbles a
     few lines; **Gemma 4 26B A4B** 1.6 s median (2.5 s max), the most literal and traceable (まま, とく, なんて come
     through), CPU 19% average (46% peak), GPU full in bursts, about 18 GB of RAM (3.4 GB left free at the lowest);
     gpt-oss 20B 2.6 s (6.2 s max), drops だけ and swaps who did what (removed). Qwen3 / Qwen3.5 removed; Sakura
     (Japanese to Chinese) and dense 27B models ruled out; Qwen3.5 35B-A3B (~23 GB) too tight in 32 GB.
   - **Decided and built (2 November 2026)**: the AI gives a natural translation (run 3's prompt), code does the rest;
     Gemma 4 26B A4B by default, Gemma 4 E4B as the light option (6.9 Q6). The natural prompt on 26B: 1.7 s a line,
     9/10 identical on re-run, better than E4B on songs (泣いた分だけ "the more I cried", 届かぬ想い "unrequited
     feelings"), one swap of who promised (約束したじゃないか). Loading from disk: 34 s (26B), 13.5 s (E4B), hence the
     warm-up. The close prompt traced back better but read too clunky for the learner. Still open: showing which
     Japanese became which English, if real use shows it's needed; Prepare this song.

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

- Read this file and the relevant CLAUDE.md items before starting a phase. Update the status table at the top,
  and move the built design into CLAUDE.md (as a new numbered item: Onigi Reader) when a phase lands.
- **Onigi Reader is built on its own branch** (the learner's rule, 26 October 2026), not on main: `reader/` and
  every reader-only change go there. KanjiApp changes the reader needs (shared code, breakdown, Merge a file)
  stay on main and are merged into the reader branch.
- Onigi Reader code lives in `reader/`. KanjiApp never imports from `reader/`. Shared code stays free of React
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
- The breakdown stays deterministic and free. AI only explains on top of it (6.9): on the PC, made once and
  kept, marked ✦, and checked against the breakdown. No paid or cloud AI.

---

## 16. What is built (as of 28 October 2026)

On the `reader` branch. Two parts in one Chrome extension: **Study**, KanjiApp on the PC in a design for a wide
screen, a keyboard and a pen, and **the overlay on YouTube** (Phase 2): the Japanese line over the video, word by word,
with furigana, known-word underlines and a popup. Not built yet: the transcript panel, saving words and lines
(Phase 3), songs, subtitle files, the Wi-Fi link and the garden on the PC. (Netflix: 16.4.1.)

### 16.1 Shape

| Part | What it does | Where |
|---|---|---|
| Background | The toolbar button opens Study or brings its tab to the front (`runtime.getContexts`, no `tabs` permission); starts the offscreen document when a client asks (`ENSURE_DB`) | `entrypoints/background.ts` |
| Offscreen document | Starts the database worker and is the one place every client reaches it: extension pages get the `sql` level, content scripts only the `api` level, run here over the shared services (6.1, 6.3, 10.3) | `entrypoints/offscreen/`, `src/db/api.ts` |
| Database worker | SQLite WebAssembly; user.db in OPFS, the dictionary in memory; one connection, shared by every client (16.2) | `src/db/db.worker.ts` |
| Study | A full tab (`study.html`): the sections of 16.3 | `entrypoints/study/`, `src/study/` |
| YouTube, page side | MAIN world, `document_start`: reads the captions YouTube's player downloads itself, turns the Japanese track on | `entrypoints/youtube-main.content.ts`, `src/sites/youtube/pageSide.ts` |
| YouTube, content side | The overlay in a closed shadow root inside the player, the bridge, the clock, the keys (16.4) | `entrypoints/youtube.content/`, `src/sites/youtube/`, `src/overlay/` |

- **Permissions**: `storage`, `unlimitedStorage`, `offscreen`; content scripts on `www.youtube.com` only; CSP with
  `'wasm-unsafe-eval'`; no host permissions, no web-accessible files (the overlay's CSS is inlined).
  `src/__tests__/manifest.test.ts` fails on anything more.
- **Shared code in place**: WXT points `@` at its `srcDir`, so `srcDir` is the repo root, entrypoints are in
  `reader/entrypoints`, auto-imports are off (they would scan KanjiApp's `components/`), and `webExt` is off (branded
  Chrome ignores `--load-extension`).
- **Shared changes made on main** for it (the phone's behaviour unchanged): `constants/colors.ts` (colour tokens free
  of React Native), `services/db/prepare.ts` (migrations, the dictionary check, `SUPPORTED_DICTIONARY_SCHEMA`),
  `undoFlashcardReview`, the `met` / `learning` / `new` word filters, `browseAllWords`, `getWordListIds`, and My words
  as a word filter (`list: 'mine'`).

### 16.2 The database

- **One owner**: the worker runs in the offscreen document, started by the background on a client's request, so
  Study tabs and the overlay share one connection (OPFS's `opfs-sahpool` allows one). The worker serves several named clients, each
  with its rights; the server's transaction lock makes other clients wait while one has a transaction open, and
  rolls back the transaction of a client whose port closes.
- **Two levels** (`src/db/protocol.ts`): `sql`, the four methods of the shared `Database` interface, for extension
  pages only (the sender's origin decides); `api`, the overlay's calls checked argument by argument (`checkApiRequest`):
  `breakdown` (up to 10,000 lines of 500 characters), `knowledge` (word ids), `setKnown`, `setKnownMany`, `places` and
  `save` (Save to…). A content script never sends SQL.
- **Clients**: `client.ts` gives Study a proxy `Database` over a runtime port (`startDatabase`, set with
  `setDatabase`), so every `services/db` function runs unchanged; `apiClient.ts` gives a content script the `api`
  calls, connecting on the first one and again after the offscreen document went away (a call caught by it closing is
  sent once more).
- **Idle stop**: with no Study tab connected and no request for 10 minutes, the offscreen document asks the background
  to close it (`CLOSE_DB`, accepted only from the offscreen page itself), freeing the dictionary's memory; the next
  subtitle track or Study tab starts it again (a second or two). Checked with a 15-second build: closed after the idle
  time, back with the words on the next track.
- **Files**: user.db in OPFS (pool `onigi-reader`); dict.db fetched from the package and deserialized into an
  attached `dict`, **not read-only** (`BEGIN IMMEDIATE` locks every attached schema and fails on a read-only one; it is
  writable in memory and nothing writes to it). `open.ts` prepares the connection with the shared `prepare.ts`;
  `engine.ts` adapts sqlite-wasm to the shared `Database` interface (also used by the tests on Node).
- **Startup in Study**, as the phone's: memories rebuilt from the review log, speech settings loaded, the daily safety
  copy saved (`src/data/safetyCopies.ts`, OPFS, the shared naming and pruning).

### 16.3 Study

Sections in a left rail (Alt + number), each designed for the PC (7.1); Ctrl+K and the kanji hover work anywhere.

| Section | What it is | Where |
|---|---|---|
| Today | A stat bar (writing, flashcards, My words left; done; streak; minutes; Review →); the kanji of the day writing itself, with its source picker and words; Tama's line and note; a review calendar of 26 weeks; words known and in My words; writing progress, kanji per JLPT level, cards due this week, tricky kanji | `TodayView.tsx`, `today/calendar.ts` |
| Review | A headline as on the phone; today's queues as a table (W / F / M; the writing source on its row, kanji due outside it, practice round size, Learn more new once done); writing progress and the week ahead beside it; Practice: the drill difficulty, Compounds with the pen (K), Readings, Listening, Fill the gap (R L G, one keyboard frame: 1–4, Space, P, Esc), Mixed review set up in place (X), English → Japanese practice (E: only the production cards, the weakest first, logged as practice; `getProductionPracticeQueue`), a list's words (V), Tricky kanji as a writing practice round (T) | `review/ReviewView.tsx`, `drills/` |
| · Flashcards | Both decks and the mixed review on the keyboard: Space, 1–4 (practice 1 / 3), U undo, P hear, F furigana, Esc (ending early says what is left and offers Carry on). A split card (question left, answer right) with a rating bar along its bottom. The round's rules are KanjiApp's, as a pure, tested module (`session.ts`) | `review/FlashcardSession.tsx` |
| · Writing | The prompt beside a canvas as large as the window allows (`ink/useBoardSize.ts`); the pen always draws and once used the mouse doesn't; U takes the last grade back (`undoWritingReview`: its log row, the progress and the card it moved), back to that kanji revealed; pressure-shaped strokes; replay and stroke feedback from shared code; Space reveal, 1 Fail, 3 Pass, O, R, G, ⌫, Del. Also starts with the kanji due outside the source, or the tricky kanji | `review/WritingSession.tsx`, `src/ink/` |
| Words | A table of the words met (or the dictionary): search, kind / JLPT / state filters, the lists and ★ My words as chips (drop rows on one to add them), sort by any column, file-manager selection, K, a bulk bar, a right-click menu; the word page in a pane beside it | `words/` |
| Kanji | The grid (box colours, filters) and the kanji beside it: stroke numbers drawing themselves, readings, the box selector and "I know this kanji" (back to New asks first), lists, note, readings in words, components, lookalikes, a practice board in study mode | `kanji/` |
| Grammar | Patterns: a searchable list by level and topic beside the chosen pattern (formation, note, example, corpus sentences checked by the breakdown with the pattern marked, the learner's own sentences); Making questions (question words and ways to ask, each with its note, an example, its grammar point and sentences from the corpus and the saved lines, and a table of statements turned into questions); Connectors (sentence starters by job, and the clause endings linked to their patterns, with sentences from the corpus and the saved lines); こそあど and pronouns; Counters & numbers as tables, exceptions in amber | `grammar/` |
| Lists | An index with counts, each list's kanji (Paste kanji) and words, a Shirabe Jisho file imported from disk, course and core lists | `lists/` |
| Breakdown | Opens on the latest sentence; the sentence as an interlinear gloss (furigana, known-word underline, a few words of English), the grammar patterns it uses (links into Grammar), the sentence card's type, phrases and notes, the chosen word's details beside it; recent sentences as a strip | `BreakdownView.tsx` |
| Garden (庭) | The garden as a picture scroll (`docs/pc-garden.md`): a house along the back, a bed per JLPT level, the pond with koi (one per 100 known words), the hill with the kanji tree and its grove pane, the gate square with the shop and a milestone to the Tōkaidō, which is its own Journey view (R: one painted map, stations as hanko stamps, Tama on the route; docs/pc-garden-journey.md); Tama and Yuki live in it; time of day, season, weather and growth since the last visit; the watering can; postcards in an arrival frame, the stamp book (B, a two-page spread), the gifts (T); sound (M) off by default; a List view (L) | `garden/`, `journey/` |
| Data | Merge a backup file (a safety copy first, `mergeAndApply`), Download a backup: Phase 7's Stage A on the PC side | `DataView.tsx`, `src/data/` |
| Settings | KanjiApp's review settings (travel with a merge); Speech for this PC (voice picker, online voices marked); Appearance for this PC (System / Light / Dark, also at the foot of the rail; `ui/theme.ts`) | `SettingsView.tsx` |
| Ctrl+K | Sections, the garden's places and panels (stamp book, gifts, road, gate, pond …), grammar patterns (てもいい, must), kanji, words, lists; Japanese input opens its breakdown; results open in their section (`nav.ts`) | `CommandPalette.tsx` |
| Hover | A kanji's preview wherever the mouse rests on one | `KanjiHover.tsx` |

### 16.4 The overlay on YouTube (Phase 2)

- **Captions** (6.6 option 1, spike S3): the page side observes the player's own `/api/timedtext` responses (XHR and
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
  own, "<channel> · words", made on the first save; any other); the choice is remembered per channel, so V saves the
  next word straight there and Shift+V asks again. Two `api` calls, `places` and `save` (adds only, never removes),
  over the shared `addMyWords` / `addWordsToList` / `createCustomList`, so the phone gets them with a merge.
- **Saved lines** (5.2, built; KanjiApp 2.3): "Keep this line with it" in the picker (one word, on by default,
  remembered per channel with the rest) sends the line with `save`: its text, the video's English for it, the
  video id and title, start and end (`LineToKeep`, checked field by field: a known source kind, a plain video id,
  sane times). The shared `saveLine` stores it in `mined_sentences`, keyed by `savedLineKey`. Study shows a word's
  lines in its pane ("From your videos") and all of them under Words → ▶ Saved lines, each with a link to the video
  at that second and delete. Under Words → ▶ Saved lines the chosen line is studied beside the list
  (`study/words/SavedLineStudy.tsx`): its words with furigana and glosses (a click opens the word), the English, how
  it is built, and each grammar pattern it uses as a refresher (meaning, formation, points; least basic first), one
  click from the Grammar page. KanjiApp shows them on the word page, the flashcard back and Words → Saved lines;
  backup v11 and the sync merge carry them (deletions as tombstones).
- **Readings from the file** (6.7, `src/subtitles/hints.ts`): a reading the subtitles give (漢字(かんじ), kept by the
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
- **The transcript** (4.5, G or Lines; `src/overlay/Panel.tsx`, `panelState.ts`): at the top of YouTube's right
  column, the player's height, above the recommendations (hiding them makes YouTube rearrange the page: comments move
  right, recommendations under the video). Every line with its time, its words not known yet underlined, ● on lines
  with exactly one (i+1); a click jumps there; the line being spoken stays in view unless the learner has just
  scrolled. Above it, "New words in this video", most frequent first: a click jumps to the word's first line, ✓ marks
  it known. **Select several…** picks words (All, Invert, None) to mark known at once (with Undo) or save with the same
  Save to… picker (`setKnownMany`; `places` and `save` take a list of words, up to `API_LIMITS.bulkWords`). A way
  to finish a video: select the words to learn, Save, Invert, ✓ Known. Each line has an ⓘ (on hover and on the spoken
  line), and **B** opens the spoken line's: its **sentence card** under it (`src/overlay/LineCard.tsx` over the shared
  `sentenceCards`: type and politeness, phrases with roles and English, notes, the grammar patterns found); the list
  stops following the video while a card is open. Follows YouTube's light or dark page. Anchored at `ytd-watch-flexy #secondary-inner`: a bare
  `#secondary` also matches the loading skeleton's.
- **Keys** (7.5, captured before the page's own, never while typing): A / S / D previous, same and next line
  (`jumpTarget`); H shadowing (the line three times, a pause to say it along before each repeat; again stops it; not
  on songs); Q auto-pause at the end of each line; R furigana; W hide the line until the mouse is over it (for
  videos with Japanese burned into the picture); in the popup 1 / 3 new / known, Esc.
- **On / off** for this PC (`src/overlay/enabled.ts`): Off in the badge or Alt+O. Off, the overlay turns nothing on:
  no line, no keys, and YouTube's captions go back to what they were before it turned Japanese on (off, or the
  learner's own track; the page side remembers it per video). A faint 鬼 in the corner, with YouTube's controls,
  turns it back on. The setting is read before anything is turned on.
- **Checked in the learner's Chrome** with Claude in Chrome (28 October 2026): full tracks (367 and 232 lines), the line
  following playback, a seek, a pause and full screen.
- **Long transcripts follow the video** (2 November 2026, after the learner's Netflix screenshot): from
  `FOLLOW_FROM_LINES` (150) the list shows 3 lines before the spoken one and 12 after (`followWindow`,
  `src/overlay/panelState.ts`), with "↑ N earlier lines" / "↓ N later lines" (15 at a time, closed again once the
  video moves on and the list was left alone 5 s) and **Whole script / Around now** in the header; an open card
  always stays in. Songs and short videos keep the whole list. The list scrolls only itself (`scrollWithin`), never
  the page: `scrollIntoView` moved Netflix's whole player.
- **Mined lines and the line's grammar** (3 November 2026, with KanjiApp 2.11.0; 4.2, 4.7): ＋ on hover at the end
  of the line, beside ⓘ in the transcript and lyrics, and X save a line with no word (`saveLine` / `deleteLine` in
  the `api`, `src/overlay/mine.ts`, Undo for 5 s). The word popup ends with a quiet "Grammar:" row and the ⓘ card
  with grammar names, each opening the refresher (`src/overlay/GrammarCard.tsx`, styles in
  `src/overlay/grammar.css` for all three sites and Study). Study: the grammar pane shows the MNN lesson and the
  points; a saved line's "Grammar" lists its patterns. Not seen by the learner yet in Chrome.

### 16.4.1 The overlay on Netflix (Phase 5, built 2 November 2026)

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
  bar); the 字 button before Netflix's audio-and-subtitles button (`autoMount`: the bar is only in the page while the
  controls show); the transcript as a drawer over the right of the picture (Netflix has no column beside it), sized
  from its host (`Panel`'s `fitTo`).
- **Checked in the learner's Chrome** (2 November 2026): an anime episode with its CC track, furigana from the file,
  the popup and Save to…, the transcript drawer after the scrolling fix. Not seen: an image-only Japanese track.

### 16.5 Design

The learner's reviews of the screenshots set the direction: phone patterns (solid button blocks, a card per piece,
big numbers in boxes) read as small boxes on a monitor, and half-empty pages look unfinished. So: figures in one bar
or a table, not tiles; the answer beside the question; ratings as cells of one bar marked by a coloured top edge; a
sentence as an interlinear gloss; panes beside lists, never over them; pages filled with what helps (the calendar,
the kanji of the day's words, the practice grid). Pages grow to 2,000 px and stay centred. The meaning colours are
KanjiApp's (`theme.css` generated from `constants/colors.ts`, light and dark, `data-theme` for the learner's
choice; word states new indigo, learning amber, known sage; box and JLPT colours); type and layout are the reader's
(`src/ui/tokens.css`, Yu Mincho / Yu Gothic UI). The overlay is dark on any page, in the same colours.

### 16.6 Testing

- `npm run reader:test` (Vitest): the RPC server and its lock, the `api` checks, the opener on sqlite-wasm against
  the real dictionary (S1's checks), the flashcard round (cards left after Esc), the table's sort and selection, pen
  input, Ctrl+K's search, a whole review on sqlite-wasm, the review calendar, json3 parsing, the line at a time and the
  A / S / D jumps, the YouTube and Netflix bridges' checks, IMSC parsing and ruby through cleaning, the transcript's
  follow window, the manifest.
- `npm run e2e` (`reader/scripts/e2e.mjs`, after a build): headless Chrome loads the built extension over its DevTools
  pipe (`Extensions.loadUnpacked`) in a throwaway profile and goes through Study as a learner would: course lists, the
  words table (selection, K, right-click), the kanji pane and box, flashcards with Undo, writing with simulated mouse
  and pen strokes (the mouse ignored after the pen), Ctrl+K, Settings, the hover preview, data after a reload. 26
  checks, about a minute; screenshots in `reader/.e2e/`; it fails on any page exception or console error.
- **YouTube by hand**, in the learner's Chrome (`docs/testing-checklist.md`, Onigi Reader): headless Chrome gets empty
  captions and no video from YouTube, so the overlay is checked headless only with a hand-written track.

**Findings to keep**:
- Node's `Buffer` must be wrapped in a plain `Uint8Array` for sqlite-wasm; one sentence's breakdown in Chrome takes
  ~15–50 ms, a whole track a few hundred ms.
- Headless Chrome treats a tab as hidden (more so with the offscreen document open) and then draws no frames, so
  simulated input and screenshots wait: the test tab is brought to the front with focus emulation.
- A reused test profile can keep an old background script after a rebuild ("Receiving end does not exist"): test in
  a fresh profile, and in Chrome press ↻ on the extension after each build.
- YouTube: the captions need the player's own `pot` token (option 2, posing as the Android app, is dropped: it gets
  around a bot check); WXT's shadow root resets its host with `all: initial !important`, so the host's own rules are
  `:host` rules with `!important`.

### 16.7 Left to do

The order, tracks, releases and how to run them in parallel sessions: `docs/work-plan.md`.

- **By hand**: all done and fine (the learner, 7 November 2026): the tablet (S2), data after a full browser restart,
  the overlay on real videos, the link with the phone.
- **KanjiApp 2.3 on the phone** (a new IPA build): Onigi Reader's backups are v11 now, and KanjiApp 2.2 refuses them
  ("Unsupported backup version 11"), saved lines or not. Phone backups (v10) still merge into Onigi Reader.
- **Study, built 1 November 2026**: the practice sheet for the pen (Kanji pane → Practice sheet: `reader/src/ink/PenSheet.tsx`,
  `reader/src/study/kanji/PracticeSheet.tsx`, layout and routing shared from `utils/practiceSheet.ts`; full-screen, one pen surface,
  Undo ⌫, New page Del, Esc; never graded or logged).
- **Study, built 4 November 2026**: Daily (the twelfth section, `reader/src/daily/`): tiles, a level per game, the month's calendar, Wadō, Hive,
  Nakama and Chintō, the word list after each game with the detail pane, share text, the toolbar popup; the crossword and the teahouse came
  later; Narabekae is still to do (`docs/daily-games.md` 10).
- **The link with KanjiApp (5.4), built 2 November 2026**: both sides and their tests; built, installed and checked
  by the learner (7 November 2026).
