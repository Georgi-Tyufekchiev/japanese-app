# Songs and Scroll (B built as 2.27.0, section 11; C built as 2.28.0, section 12)

Status: sections 1–8 are the plan of 20 December 2026; what was built is in sections 11 to 15. Rules that stay: CLAUDE.md, rules.md 13 / 15, `ui-standard-phone.md`.

## 1. Why

The app teaches kanji and words well and feels like homework. The learner's day is music (TWICE), anime and scrolling.
The one thing that is fun in language learning is **reading a line you already love**. This feature points the whole
study loop at that: pick songs you like, and every swipe is a word that opens lines of them.

Not wanted (the learner's words): "some shit songs". No bundled sample songs, no folk songs, no "starter pack". Every
song is one the learner chose.

## 2. The idea in one paragraph

A **song** is a page of lyrics. A word you don't know yet is a **black bar** over its place in the line; a line is
**open** when none of its words is barred. **Scroll** is a vertical feed of cards; each card is one word that would open
lines of your songs (the word that opens the most lines, chorus first). You answer, the bars over that word lift, and
the line you have sung along to becomes readable. The page of the song *is* the progress: no bar, count or percentage.

## 3. Where songs come from (copyright)

- **Not bundled, never committed.** Lyrics are fetched on the learner's own request from **LRCLIB** (lrclib.net: free,
  open, no account; the reader uses it too, docs/pc-reader.md 4.6) and cached on the device, like the reader's cache.
- Checked 20 Dec 2026 (metadata only, no lyrics read): LRCLIB has TWICE "Candy Pop", "Wake Me Up", "Fanfare",
  "Perfect World", "Doughnut" with synced lyrics. Coverage of any one song is not guaranteed, so two fallbacks:
  **paste** the lyrics, or **photograph** them (`PhotoTextButton`, the Words-from-a-photo path).
- Songs are **device-local**: a table in `user.db` like `device_state` (never backed up, never synced, not in
  `mergeSnapshots`). Backup format, sync and `MEMORY_RULE` are untouched. Losing them costs a re-search; what the learner
  *learned* (My words, known marks, cards) is ordinary data and travels as usual.
- Only the song's artist, title and LRCLIB id are ever stored beside the text; lyrics never appear in an export.
- Mixed-language songs (TWICE has Korean and English lines): only lines with kana or kanji take part; others are shown
  quietly and never barred.

## 4. How it is fun (the design)

1. **A goal you feel.** Pin a song ("Now learning"). Scroll leans on it. The song page shows it as lyrics, not a score.
2. **The hook first.** Repeated lines (the chorus) count by how often they repeat, so the first words you learn open the
   part you already sing. A line with exactly one barred word ("one word away") is the best card: learn it, line opens.
3. **Instant payoff, honest memory.** A word counts as readable the moment it is *learning* (kept to My words, so
   flashcards take over) or *known*. Learning words are drawn with a dotted underline ("wet ink"); the dots turn solid
   when the word is really held (`KNOWN_STABILITY`). The line opens now; the page tells the truth over the weeks.
4. **One moment per screen** (ui-standard 11): when a line opens, its bars lift in one 420 ms fade, one Success haptic.
   Nothing else on the screen moves. Reduce Motion: shown open at once.
5. **Not one card type.** The feed mixes (a) *Key card*: the word, the song line around it with other bars; (b) *Close
   call*: a one-bar line, pick the missing word from three of the song's own words; (c) *Read it*: an open line, clear
   with furigana, tap to hear it (`utils/speech.ts`); (d) *Kanji in this song*: a started kanji, its reading as used
   in the line. When songs run out, Tatoeba sentences and saved lines (anime, from the reader) fill in. No AI text ever
   (CLAUDE.md); no translation on the phone, so meanings are word glosses, never a translated line.
6. **No pressure.** No streak, timer, count-down or "you missed". The feed never ends; stopping costs nothing.
7. **Sing along (phase 3).** LRCLIB lyrics are time-synced. Start the song in Apple Music, tap Start at the same
   moment; lines scroll on the clock, open lines clear with furigana, barred lines barred. Nudge ±0.5 s, or tap a line
   when the song reaches it (the reader has the same tools, `reader/src/lyrics/offset.ts`). No audio plays in the app.
8. **Anime.** Opening songs go through the same path. Lines saved from episodes (`mined_sentences`, source kinds in
   `utils/savedLines.ts`) can open lines of a "show page" the same way (phase 4).

## 5. Flow and UI

- **Words → Yours → Songs** (a row beside My words, Lists, Saved lines). Empty state: one line and a search field.
- **Add a song**: search "artist title" → LRCLIB results (length shown, synced ones first) → pick → fetched, split into
  lines, broken down (rules.md 13: sung readings, poetic forms), cached. Fallbacks "Paste lyrics" and "From a photo".
- **Song page** (`app/(tabs)/words/songs/[id].tsx`): the lyrics, one line per row, furigana per the learner's setting,
  open lines clear, barred words as ink-grey bars the width of the word, learning words dotted. Tap a bar = word sheet;
  a **Scroll** button (the one filled primary) starts the feed on this song; pin lives in the header menu.
- **Scroll** (`app/scroll.tsx`, started from the Review tab's quiet row and from a song): full-screen cards, swipe up =
  next. Every gesture has a button (ui-standard 10): under the card **Know it** / **Show me**; on Show me the card
  reveals reading and gloss, with **Keep** (adds to My words and to a list named "Artist · Title", so Practice can take
  "this song") and **Skip**. Know it sets the learner's own known mark (`setWordKnown`).
- Copy: labels name ("Songs", "Scroll", "Know it", "Show me", "Keep"), no intros, how it works behind a `?`.
  Colour: indigo for the screen's kind (audio/active); vermilion only for a miss (a wrong Close call), as everywhere.
- **Music on the phone** (decide after the prototypes): the official video can play inside the app through a YouTube
  embed in a web view (`react-native-webview`, no native code of ours), which gives real playback time, so B's line
  clips and C's game work on the phone too. Without it the phone is text-only and the PC reader is the place to listen.
- Today: optionally one quiet row "Candy Pop · 2 lines to open" that opens Scroll (a count of what to do, not praise).

## 6. Logic (all pure, tested)

- `utils/lrc.ts`: parse LRC and plain lyrics. `reader/src/lyrics/lrc.ts` exists; if it is pure it moves to `utils/`
  and the reader imports it back (KanjiApp never imports from `reader/`). Keep the reader's tests green.
- `utils/songLines.ts`: lines → pieces (word ids, readings, `sung` hints) from the existing breakdown; Japanese-line test.
- `utils/songUnlock.ts` (pure; knowledge map in, plan out):
  - line state: `open` (all words known or learning), `near` (one barred word), `locked`;
  - repeats merged: a line's weight is its repeat count;
  - word score = Σ over lines it bars: `weight / (barredWordsInLine)`, so one-word-away and chorus lines win;
  - `rankKeyWords(songs, knowledge)` returns the feed's key cards; deterministic (a seed, never `Math.random` in utils).
- `services/db/songs.ts`: table `songs` (id, lrclib_id, artist, title, duration, plain, synced, lines_json, added_at,
  pinned), created on demand like `device_state`; `getSongKnowledge` through `getWordKnowledge`.
- `services/lrclib.ts` (network, installed app): search and get by id; generic client name, nothing about the learner sent.
- The feed builder `utils/scrollFeed.ts` interleaves card types from the plan, then fills from sentences and saved lines.

## 7. Steps (each ends with `npm test`, typecheck, lint; one commit each)

| # | Step | Done when |
|---|---|---|
| S1 | `utils/lrc.ts` (shared with the reader), `songLines.ts`, `songUnlock.ts` + tests | rule-level tests: positives and negatives for open / near / locked, repeats, mixed-language lines; fixtures are invented lines, never real lyrics |
| S2 | `songs` table, `services/db/songs.ts`, `services/lrclib.ts`, integration test against the built `dict.db` | a pasted song breaks down; a restore and a backup round trip leave `songs` alone (`backupRoundTrip` stays green) |
| S3 | Songs row, add flow, song page with bars and dotted words | the learner pastes or searches a TWICE song and sees bars |
| S4 | Scroll: key cards, Know it / Show me / Keep, the opening moment | one chorus line opens in one session |
| S5 | Close call, Read it, Kanji cards; filler from sentences / saved lines | feed never runs dry |
| S6 | Sing along | lines follow a song started by hand |
| S7 | Show pages from saved lines (anime) | |

Each step bumps nothing until a build is installed; then `expo.version` in `app.json` and `package.json` (2.26.2 now,
so 2.27.0 for S3-S4). Doc follow-ups when built: a rules.md item, README row, work-plan line.

## 8. Open questions for the learner

1. Is **Know it** trusted as said, or should it ask the meaning first (slower, honest)? Plan: trusted, and a wrong Close
   call takes the mark back.
2. A **sound** for a line opening (the app has none today)? Plan: none in S4; decide after trying it.
3. Does a Scroll session count as a **study day** for Tama's journey? Plan: no (nothing is logged); Keep's flashcards do.
   **Since 23 Dec 2026 yes**, when a word was answered (13.7).

## 9. Three PC prototypes (to judge before S1)

Goal: the learner sees three *different* ways to make this fun, in their own Chrome on the PC, and says which one (or
which parts) to build for the phone. They are **throwaway**: plain HTML, CSS and JS, no framework, no app code changed,
nothing shipped. Planner: the main session (this plan and the briefs). Builder: Sonnet subagents, one step each, with a
full brief (memory: subagent thrift). No agent runs a Chrome (memory: no agent Chrome runs); the builder checks with
`node --check`, a Node test of the pure logic, and a file-size look; **the learner opens the pages and judges**.

**Reviewed and changed, 20 Dec 2026** (before any page was built): the first C (a clock started by hand) was a worse copy
of what Onigi Reader already does beside Apple Music and YouTube, and none of the three played music. Now the songs
**play**: the official video through the YouTube embed, whose player gives the real time, so nothing is synced by hand
(only an offset for a video's intro). B became content first (a line playing, with its bars) instead of self-report
cards, C became a game, and A got a first look that clears the words the learner already knows.

**Fun pass, 20 Dec 2026** (the learner: "FUN", twice). In the prototypes the phone's calm rules (no score, no combo, no
progress meter, no sound, one quiet moment) are **deliberately off**: opening a line plays that line from the video and
breaks its bars into ink; A has a song meter with milestones and a chorus unlock; B has song rings, "+1 line" and a
timed Close call (with Relax); C scores like a rhythm game (Perfect / Great / Good, combo, Fever, rank, best per song).
Sounds are synthesised (WebAudio), quiet under the music, with a toggle. What the learner likes here decides which
calm rules (ui-standard-phone 1, 9, 11; "no combo badge") change for the phone. What stays: no coins, shops or plants,
no AI text, Reduce Motion, everything works without a video.

### 9.1 Shared ground

- Folder `prototypes/songs/` (ignored by lint, typecheck and Jest; plain `.js` + `.html`). `prototypes/songs/data/` is
  in `.gitignore`: **lyrics never enter git**.
- **P0, the data builder** `scripts/prototypes/songsData.js`: `node scripts/prototypes/songsData.js "TWICE Candy Pop"
  [--pick N] [--backup <backup.json>]`. It searches LRCLIB (the plan's 3, no account, generic client name), takes the
  synced lyrics, runs each Japanese line through the project's breakdown against the built `dict.db` (the way the
  integration tests open it), and writes `data/<slug>.js` as `window.SONGS[slug] = {...}`: lines with time, pieces
  (surface, reading, word id, a short gloss, `sung` hint) and a repeat count. The learner's known words come from their
  own backup file (known = card stability at least `KNOWN_STABILITY`, My words = learning, marks from `word_states`);
  with no `--backup` nothing is known. `.js`, not `.json`, so the pages open from `file://` without a server.
- **Shared state** `shared.js`: `localStorage` holds the learner's taps (Know it / Keep), so a word learned in one
  prototype is open in the other two. A "Reset" link clears it. The unlock rules are **one** pure module
  `unlock.js` (open / near / locked, repeats, key-word score, section 6), with a Node test, used by all three.
- Real lines only: no invented lyrics in data; test fixtures are invented lines, never real lyrics.
- Look: paper and ink like the app (`constants/colors.ts` values copied, Mincho headword), no sparkles, one moment per
  screen, Reduce Motion honoured (`prefers-reduced-motion`). They must still *feel* like something: judged on feel.

### 9.2 Music in the prototypes

- **Served, not opened from a file**: `npm run proto:songs-serve` (a tiny Node static server, no dependency) serves
  `prototypes/songs/` on `http://localhost:5178`; the YouTube embed refuses `file://`.
- **`player.js`** wraps the YouTube IFrame API: the learner pastes the official video's link once per song (kept in
  `localStorage`); the player's own time drives everything. One **offset** per song (the video's intro against the
  audio release the LRC was timed to), set with ± 0.5 s or "this line is now". Without a link every page still works
  as text.

### 9.3 The three

**A. The song page** (`a-page.html`). *Bet: the fun is the page of a song you love revealing itself.*
- **First look** (once per song): the song's barred words as a grid of chips; tap the ones you already know, Done.
  This is the cold start: the learner knows many basic words that have no flashcard.
- Then the lyrics: barred words as ink bars the width of the word, learning words dotted, open lines clear with
  furigana; the chorus marked by a thin rule at the left. Tap a bar: a small card (reading, gloss, Know it, Keep).
  When a line opens, its bars lift in one ink-fade. Tap a line's time to play that line from the video.
- Judge: does opening lines feel good? Is the first look quick enough?

**B. Lyric reels** (`b-scroll.html`). *Bet: doomscrolling, but every card is a line of your songs.* (As built after
three rounds of the learner's notes; the first "bars over unknown words" version confused.)
- One **line** per full-screen card over its video clip, with furigana; new words underlined amber, saved ones dotted
  sage. Tap a word for its meaning and Save (the control beside it picks where); Explain glosses the line's words, not its
  particles and endings; the gear's Underlines row says what the underlines mean; the Words rail lists the saved pool.
- Every few cards a quiz ("Which word did you hear?", or "What does this mean?" when there is no video), a
  "Remember?" card for saved words, and saved words' lines come back. No end, no count.
- Judge: does it hold you? Does saving a word feel worth it?

**C. Gap game** (`c-game.html`). *Bet: a real game, with the song playing.* Like LyricsTraining:
- The video plays with the lyrics under it, karaoke style. Gaps are words you don't know yet; pick from four (with
  furigana) in Read, Meaning or Listen mode. Replay line is free; after a miss the line replays.
- **Wait for me** (on by default) pauses at the end of a line until you answer. Scoring like a rhythm game (Perfect /
  Great / Good, combo, Fever, rank); the learner asked for it ("FUN"). A miss is vermilion.
- At the end: a quick review of missed words, then the seal, rank, readable % before → after and the words with Keep.
- Judge: is it fun? Is it too hard with TWICE's speed?

All three share `unlock.js` (the rules) and `shared.js` (taps in `localStorage`, so a word kept in one is open in all).

### 9.4 Steps for Sonnet (P0, P0b, P0c first or alongside; P1-P3 in parallel, different files; P4 last)

| # | Step | Check |
|---|---|---|
| P0 | `scripts/prototypes/songsData.js` (LRCLIB + the breakdown in a Jest eval, `known.js` from the backup) | runs for three TWICE songs; summaries printed |
| P0b | `unlock.js`, `shared.js`, their `*.nodetest.js`; `prototypes/` out of lint and Jest | `npm run proto:songs-test` |
| P0c | `player.js`, `scripts/prototypes/serve.js`, `npm run proto:songs-serve` | Node test of the offset and clip maths |
| P1 | `a-page.html` / `.js` / `.css` | `node --check`; first-look logic in a Node test |
| P2 | `b-scroll.html` / `.js` / `.css`, `b-feed.js` | feed order and card mix in a Node test |
| P3 | `c-game.html` / `.js` / `.css`, `c-gaps.js` | gap choice and distractors in a Node test |
| P4 | `index.html`: the three, the songs, video links, Reset, the judging questions | the learner opens it |

After P4 the **learner judges** (a few minutes each, with the music on). Outcomes: keep one, merge (A's page with
B's feed and C as its game is likely), or drop the idea. Then S1 of section 7 starts, with the winner as its brief.
If the winner needs the music, it may be built **in Onigi Reader first** (the PC already plays the songs), and the
phone follows with the web-view embed (section 5).

### 9.5 Risks to watch

- The breakdown on song lines is rough (sung readings, fragments, dropped particles; rules.md 13): the prototypes show
  how rough, which is itself a result. Unknown pieces (names, English, misreads) are never barred: they never block a
  line, and P0 prints how many there are.
- LRCLIB may have no entry, or only a Korean version, for a song: P0 reports it and the learner pastes lyrics.
- An official video can forbid embedding: the page says so and stays text-only.
- Known words come from the learner's backup; it is read, never written back, and never printed.

## 10. Decisions after the prototypes (20 Dec 2026)

- **A (the song page) is dropped** as its own screen: the learner found no purpose in it. Its good parts live on in B
  (saved words, the line opening up) and C (readable % on the end screen).
- **B (lyric reels) and C (gap game) are both built, on the phone first.** B is the one the learner is most excited
  about. Both play the official video through a YouTube embed in a web view; both share one pool of saved words
  (saved = learning = My words, so flashcards take over).
- **FUN is the motto for this feature, and the app as a whole should be livelier.** The calm rules of
  `ui-standard-phone.md` (no score, no combo, one quiet moment, no sound, no progress praise) are to be rewritten for
  this, not just bent for Songs: a separate step that proposes the new rules to the learner before any screen changes.
  What stays: no coins, shops or plants; no AI text in drills or games; Reduce Motion; vermilion for a miss.
- **Video link on the phone:** not decided yet; the default is a one-tap "Use the copied link" when adding a song
  (YouTube app → Share → Copy link), automatic search later if pasting is a chore.
- **Known rough edges to fix in the real build:** slang and sung forms in the breakdown (それな glossed as "that / don't"),
  YouTube's own pause badge inside the embed, music-video intro offsets.

## 11. Phone build of B, lyric reels (plan, 21 Dec 2026)

This section replaces sections 4-7 for B: the bars, Know it / Show me and the song page there are the old, dropped
design. The prototype (`prototypes/songs/b-*`, after the phone-polish round) is the spec for the look and the feel;
where this section and the prototype disagree, this section wins. C comes after B, on the same pieces.

### 11.1 What the learner gets

- (Add a song also takes a YouTube link since 25 Dec 2026: section 17.)
- **Songs** (since 21 Dec 2026 the **Songs tab**, section 15; first built as `app/(tabs)/words/songs/index.tsx`, a row on the Words tab): the songs added, each with the video's
  thumbnail, title, artist and "N new words". One filled button, **Mix all songs** (section 15); a song's row plays
  that song only. **Add a song**: search "artist title" on LRCLIB → results (synced first, with length) → pick →
  **Video**: a field plus a **Paste** button (YouTube app → Share → Copy link), or **No video**. Saved on the device.
- **Reels** (`app/reels.tsx`; the look has changed since, 11.6): full-screen, swipe up for the next line. Exactly the prototype: the line over its
  clip with furigana and the karaoke sweep; new words amber-underlined, saved ones dotted sage; tap a word → bubble
  (meaning, **Save**, **Hear it**); double-tap = save; the rail (Explain,
  Save all, Replay, Timing, Sound); quizzes ("Which word did you hear?", "What does this mean?"); **Remember?** cards;
  saved words' lines come back. Sound started at 20; since 24 Dec 2026 every clip is at full volume (`CLIP_VOLUME`), so
  the phone's buttons set it: the learner heard a question's clip very low until it was answered.
- **Saved = the app's own data, nothing new to learn** (section 11.5 has the calls). Save does three things in one
  transaction: the word joins **My words** (so the "mine" flashcard deck takes it), the **list** "Artist · Title"
  (created on first save, so Practice and the Lists screen can take "this song"), and the line is kept as the word's
  **saved line** (so the word page shows the lyric as its example, with a link back to the video at that moment).
  Undo (4 s) takes all three back, with tombstones as usual. A word saved anywhere else in the app (reader, a list, C) shows
  as saved in Reels too. The rail's **Words** button (My words that are in these songs) went on 25 Dec 2026: often empty, and its play button
  left the reel. Saved words are in Words → My words.

### 11.2 Rules this keeps (and the one it changes)

- No translation: English lyric lines are the song's own text; meanings are word glosses. No AI text. No coins,
  shops or plants. Vermilion only for a quiz miss. Reduce Motion: no sweep, flight or pulse. Furigana per the
  learner's setting. `typeScaleGuard` holds (the lyric line uses `Type` or `// kanji size`).
- **Changed for this screen, with the learner's yes (20 Dec):** Reels is dark, full-bleed and lively like the
  prototype. The app-wide "livelier" rewrite of `ui-standard-phone.md` stays a separate step proposed first.
- Lyrics are fetched on the phone on the learner's own request and cached in `user.db`; never bundled, never in a
  backup (they can be fetched again), never committed. Fixtures are invented lines.

### 11.3 Pieces and where they live

| Piece | File | Notes |
|---|---|---|
| LRC parsing | `utils/lrc.ts` | moved from `reader/src/lyrics/lrc.ts` (it is pure apart from two imports of `reader/src/subtitles/types`; those limits move with it); the reader imports it back; reader tests stay green |
| Lines | `utils/songLines.ts` | LRC → lines (time, text, Japanese or not, repeat groups) |
| Feed logic | `utils/reelsFeed.ts` | the port of `b-feed.js` + `unlock.js` parts B uses: card order, clip spans and auto offset, quiz picks and choices, Remember cards, meets rules; tests port `b-feed.nodetest.js` (invented lines) |
| Storage | `services/db/songs.ts` | tables `songs` (id, lrclib_id, artist, title, duration, synced, lines_json, video_id, offset_ms, list_id, added_at) and `song_meets` (word_id, n), created on demand like `device_state`: device-local, not in backups or sync, so `backupRoundTrip` and `mergeSnapshots` stay as they are |
| Breakdown | `services/db/songs.ts` | lines go through `breakDownTexts` when a song is added; pieces (surface, reading, furigana, word id) are stored with the dictionary version and redone when `dict.db` changes. The phone has the plain breakdown, not UniDic: slang and sung forms are a known gap (section 10) |
| LRCLIB | `services/lrclib.ts` | search and get by id, 10 s timeout, a generic client name, nothing about the learner sent; the app's first network call, so offline shows one line, not an error page |
| Player | `components/songs/YouTubePlayer.tsx` | `react-native-webview` (Expo library, autolinked; none of our native code) holding the YouTube IFrame API page; one player behind the whole feed, cards scroll over it; bridge: ready, time every 250 ms, state, error (code and text); commands: cue, seek, play, pause, mute, volume. Jest mocks it. `allowsInlineMediaPlayback`, no user action needed for playback. **Strategies** (`utils/youtubeBridge.ts`, the page that tried them, Settings > Video test, was removed on 25 Dec 2026; a choice stored in `device_state` still holds, `getVideoStrategy`; default `html-local`, the one that plays on the learner's iPhone: `html-youtube` gets error 152-4, `nocookie` a black screen): our own IFrame page with a given origin (`html-local`, `html-youtube`, `nocookie`, `html-app` with the app's own origin), or a YouTube page as the top-level page with `kp` injected over its `<video>` (`utils/youtubeTopPage.ts`: `app-referer` sends the app id as the Referer, `embed-top`, `watch-mobile`), or `hosted` (`player/index.html`, hidden until `HOSTED_PLAYER_URL` is set). Reels and the gap game take the stored one. A failed player (error, or not ready in 5 s) turns the cards into the no-video behaviour with one amber note |
| Paste | `expo-clipboard` | the Paste button; parse the id with the prototype's `parseId` rules |
| Screens | `app/(tabs)/songs/index.tsx` (the Songs tab, section 15), `…/songs/add.tsx`, `app/reels.tsx`, `components/songs/*` | Reels is a full-screen stack screen |

### 11.5 How B links to the app's data (existing calls; no parallel copies)

| Need | Use | Notes |
|---|---|---|
| new / learning / known per word | `knowledgeSql` / `getWordKnowledge` (`services/db/wordStates.ts`) | the same rule as everywhere: known = stability ≥ `KNOWN_STABILITY` or a known mark; learning = a card or in My words. Reels' underlines read this, never a local copy |
| save to My words | `addMyWordsIn(txn, ids, now)` (`services/db/myWords.ts`) | inside one `runInTransactionAsync` with the next two |
| the song's list | `createCustomList` once (id kept in `songs.list_id`), then `addWordsToListIn` (`services/db/queries.ts`) | list name "Artist · Title"; renaming the list in the app is fine, the id is what counts |
| the lyric as the word's example | `saveLine` (`services/db/savedLines.ts`) with `word_id`, `start_ms`/`end_ms` = the clip | `source_kind` `youtube` + video id when the song has a video; otherwise `song` with `source_ref` `lrclib:<id>` (never bare digits: `utils/savedLines.ts` turns bare digits into an Apple Music link). Saved lines are in backups, as the reader's song lines already are |
| Undo | `removeMyWord`, `setWordInList(…, false)`, `deleteSavedLine` | each records its tombstone already |
| "I know this" (bubble, second button) | `setWordKnown` (word_states) | the learner's own mark, as in the word sheet |
| glosses, readings, furigana | the dictionary rows the breakdown returns (`Piece.match`) and the furigana setting | no glosses stored in `songs`: a dictionary rebuild improves old songs |
| hear a word | the clip; without a video `utils/speech.ts` | speech only through `utils/speech.ts` |
| Practice "this song" | the list | no new drill code; C later uses the same list |

Tests: an integration test saves a word from an invented song line and checks My words, the list, the saved line and
`knowledgeSql` = learning; Undo leaves none of them and three tombstones. `backupRoundTrip` stays green.

### 11.4 Steps (Opus plans and play-tests, Sonnet builds; each step: `npm test`, typecheck, lint, one commit)

| # | Step | Done when |
|---|---|---|
| R1 | `utils/lrc.ts` (moved), `utils/songLines.ts`, `utils/reelsFeed.ts` + tests | the ported prototype tests pass in Jest; reader tests and typecheck green |
| R2 | `services/db/songs.ts` (incl. `songs.list_id`), `services/lrclib.ts`, breakdown at add time, `saveSongWord` / `undoSongWord` per 11.5 | integration test against the built `dict.db` with invented lines: add, list, set video, set offset, delete; save / undo per 11.5; LRCLIB mocked |
| R3 | `YouTubePlayer` (+ `react-native-webview`, `expo-clipboard` via `npx expo install`) | Jest mock in place; a dev-only screen plays a video id and logs time (the learner checks on the installed app: the one risk, YouTube's embed rules in a web view) |
| R4 | Songs screen, Add a song, the Words tab row | the learner searches a TWICE song, pastes the link, sees it listed |
| R5 | Reels: cards, player, sweep, bubble, Save / Hear it / double-tap, rail, Explain, status line | one song plays as reels, saving goes to My words and the list |
| R6 | Quizzes, Remember cards, returning lines, pips, the Words sheet | the prototype's loop is all there |
| R7 | 2.27.0: version bump, rules.md item, README row, work-plan line; the learner installs | the learner plays it on the phone |

R1 and R3 touch different files and can run in parallel; R2 after R1; R4-R6 in order. Play-testing: the pure parts by
tests; the screens on the installed app (the learner); the prototype stays the reference to compare against.

### 11.6 The look and the timing, second pass (22 Dec 2026)

After the learner's first weeks with it ("just make it like TikTok or Reels, but nicer for learning"). Where this and
11.1 disagree, this wins.

- **Picture:** a real video is full screen and left alone; only the words at the bottom stand on a dark fade. Most album
  tracks are YouTube "audio" uploads, a still of the cover: such a song, and one with no video, shows the **album cover as a
  picture** over a blur of itself (`Sleeve`, `songArt` in `utils/songStarter.ts`; a song without a video borrows the cover of
  its album's audio track; no cover known: the song's colours and its title). A pasted audio upload that is not in the
  starter list is treated as a video.
- **Sound:** a clip goes round until the learner swipes, opens a word or a sheet, or 20 rounds are over; under Reduce Motion
  it plays once. A card with nothing to play (no video, one that fails, a line without a time) is **read aloud** by itself
  (Settings › Speech decides) and says "read aloud"; never a question before it is answered. A tap stops the voice, the next one
  reads the line again.
- **A word** opens a panel at the bottom (`WordPanel`, before: a bubble at the word): the word stays lit in the line, the
  line and the cover move up. Hear it, Save with its place, I know this.
- **Rail:** Words, Save all, Breakdown (was Explain), EN, Replay; a question has only Replay. Sound, Furigana, Timing and the underlines'
  legend are in Settings (top right), Back is top left.
- **Timing has parts** (`utils/songTiming.ts`): most songs need one shift (`songs.offset_ms`), a music video that cuts or adds
  a part needs another from some line on (`songs.offset_marks`, JSON of `{fromMs, offsetMs}` in lyric time; gone when the
  song gets another video). `offsetAt` gives a line its shift, `lyricAt` and `videoAt` the clocks; both games use them.
- **The Timing sheet** (both games): the song plays on behind it and the line it should be at is lit. The learner **taps the
  line they hear**, for the **Whole song** (every part moves by the same) or **From this line** on; −0.5 / +0.5 s plays the
  line again. "From this line" is preset once a timing is set. Reset timing goes back to the guess from the video's length.
  In the gap game the round stays where it was and goes on from there.
- **Why songs drifted (found 22 Dec 2026):** LRCLIB's length of a song is only what the uploader's file was, and many entries
  carry a music video's length with the album's line times (BDZ: 373 s, the last line at 179 s). Video and lyrics then looked
  equal, no shift was made, and all but the start was off. So lyrics are never matched to a video by length alone.
- **Album recordings:** eleven music videos in the starter list were other cuts than the lyrics; those songs, and one that had
  no video, now play the official album upload (`videoId`, the old one in `wasVideoId`, null where there was none). Songs
  already on the phone switch **once** (`correctVideos` in `services/songStarter.ts`, `songVideosFixed` in `device_state`)
  and lose the timing set for the old video; a music video pasted afterwards stays. `timedLengthSec` (`utils/songStarter.ts`)
  says what length to compare a video with: none for the list's own fitting video, and not LRCLIB's when nothing is sung for
  the last half minute.
- **Never a clip that may be wrong:** in Reels a song whose timing is unsure is read aloud over its picture, also when the
  video's length only arrives while the card plays. Timing still plays the song, and once it is set the clips play.

### 11.7 A card is a phrase (22 Dec 2026)

The learner: "cut off lines or lines with mainly English and just 1 Japanese word". Cards are made from `songPhrases`
(`utils/reelsPhrases.ts`), not from the LRC's lines. On 26 real songs, 784 different lines became 413 cards; 149 lines had ended
in the middle of a sentence and 190 were mostly English, and none of the cards is either.

- **Joining:** a line that ends open (a particle, a て-form, a modifier) takes the next one or two, unless there is a break in
  the singing or English follows; so do two lines the translator read as one sentence, and a short line with a last word after
  it. A joined card (`FeedLine.until`, `parts`) is one clip, each line brightens in its own time, and its English shows once.
- **Weak:** mostly English, still open, or a single word. No card, but the line stays findable (a saved word may be in it).
  A song with fewer than six whole phrases shows its lesser ones too.
- **Order:** few new words first, choruses early, phrases without English last, songs mixed and not twice in a row when another
  can go; another song may open the feed each time.
- **Sweep:** a kanji takes the time of its reading, and a line is swept in at most 0.35 s a kana, so the light does not lag into
  the pause after it.

### 11.8 Third pass: the picture, the clip's end, breakdown and grammar (22 Dec 2026)

After the learner's screenshots of the second pass. Where this and 11.6 disagree, this wins.

- **Picture:** the video is a full-width 16:9 band (`videoBand` in `utils/reelsView.ts`: a third down the screen, lower on a
  question), not cropped to fill the screen: filling it blew a 16:9 picture up about four times. Behind it stands the blurred
  still. The player keeps its large layout and is scaled down into the band, because YouTube picks the quality from the
  player's size. There is no way to ask it for a quality (its API ignores that), so the first seconds may still be soft.
  The player moves with its card while the learner swipes.
- **The clip ends 0.3 s after the line** (`CLIP_TAIL_MS`, was 0.8 s, which sang the start of the next line). A file's own
  `[offset:]` tag is ignored: LRCLIB's times are already right without it, and a song with one was ahead throughout.
  A shift the learner had set under the old rule is converted once (`withoutTagOffset` in `services/db/songImport.ts`).
- **Every Japanese piece can be tapped** (`isTappable`): a particle opens its grammar, a word the dictionary lacks says
  "Not in the dictionary". English words are not tappable. A spelling the dictionary has in another form gets its reading from
  that form (`readAround`). Credit lines at the start of a file are no Japanese lines, but keep their line numbers.
- **Breakdown and grammar:** the rail's **Breakdown** (11.10). The chips under the line are gone. All grammar text is
  `utils/grammarPatterns.ts`'s.
- **One card in three moves** (`moving` in `buildFeed`): only 8 songs of the starter list have a music video that fits their lyrics, the
  others an album recording over its cover. Both counted as "a video", so the preference for songs with one did nothing and
  about one card in fifteen moved. Songs with a moving video now get a third of the new lines while they have easy ones left.
- **English that covers half a phrase is not shown** (`phraseTranslation` is null): it read as a wrong translation of the
  whole.

### 11.9 Fancams behind the songs with only a cover (22 Dec 2026)

For TWICE's and MISAMO's songs that have no moving video (an album upload is only its cover), in the normal Reels. It began as a
window of its own; the learner kept it.

- **Two players.** The song sings in the reels' own player, hidden; over it a second one (`FancamLayer.tsx`) plays a vertical
  YouTube Short that is **silent for good** (`muted` in `utils/youtubeBridge.ts`: `mute: 1`, and it is never unmuted), which
  is what lets iOS run both. If iOS still holds the clip, it is started again up to three times. The second player stays
  behind a card with a picture of its own, paused, so the next clip starts at once. A clip that goes on is **loaded anew, not
  resumed**: a resumed video shows YouTube's title bar and pause mark for seconds.
- **Never zoomed:** the whole 9:16 picture as wide as the phone, at the top (`clipFrame`); the foot fades to black where it
  ends and carries the words. The page is laid out twice as large and scaled down (a sharper stream, smaller YouTube marks).
- **The clips** (`utils/fancams.ts`): 117 ids, most from TWICE's two own channels. Each was checked: vertical, may play in an
  app, has a vertical poster (`oardefault.jpg`), no writing across it. 36 have their song's title printed at
  the top (`titled`; `'tall'`: two lines of it): that strip is black on those (`TITLE_END` in `CardBackdrop.tsx`, measured on the
  posters), since they play with other songs too. Only ids are in the repo. To add one, check the same
  four things.
- **Which clip** (`utils/footage.ts`, pure): one per card, seeded. Sana, Momo and Mina three times as often as another member;
  a clip filmed to the very song comes first unless it was just on; a MISAMO
  song only its own three members; none again within 12 cards;
  a clip that returns goes on where it was. A clip that will not play is replaced; after five, or when the player itself
  fails, the album cover is back.
- Pinned by `utils/__tests__/footage.test.ts` and "Reels with fancams" in `reelsScreen.test.tsx`. Two players at once with sound
  can only be seen on the phone.

### 11.10 The breakdown says how the line works, and a calmer card (22 Dec 2026)

The learner: "i open it and i say ahaaaa i get it, this is how this sentence works", and "i already have a breakdown of the
word anyways in the lines themselves". So the sheet (`BreakdownSheet.tsx`, logic `utils/lineBreakdown.ts`) has no word list.

- **The line and its English** first. (An "In English order" part stood here for a day; the learner found it "confusing and out
  of place", 23 Dec 2026.)
- **The phrases, all drawn the same way (24 Dec 2026).** The learner: "still inconsistent so many different variations". Every row has the
  same three parts and nothing else: the phrase (a word with its particle, its ending and what leads it), what it says **in this
  line** beside it, and under that one small label for each particle and ending ("は topic", "に where", "ない not", "た past"); a tap on a
  label opens its grammar. The endings are in one colour on both sides. The same thing always has the same label
  (`utils/breakdownTags.ts`, with an entry for every step a word can be taken apart by, so a "not" is never left out).
- **Gone with that:** the lines of words under a phrase ("→ 舟, says which one", "の: 奥 of 瞳"), amber for new grammar, and "as for" for は. The
  chain says what belongs together.
- **The chain (23 Dec 2026):** a line beside the phrases (`utils/lineChain.ts`, two lanes at most) runs each into the one it belongs to and
  lands on the verb; 決して goes on to the verb with the "not". Nothing is drawn past a mark, って, よ or ね: a missing line is better than a
  wrong one.
- **A の B is one row**, in English order: 心の奥で "deep inside the heart", 今日の気持ち "today's feeling" (`joined`). Two nouns at most: a third
  stands on its own row (瞳の奥の / 素直な心).
- **A particle has one meaning here** (`utils/songParticles.ts`, from the noun before it and the verb after it), never the
  dictionary's "at / by / with", and its label says what the phrase tells: where, when, how, to whom. Not sure: no
  meaning is claimed. 時 and せい after a verb are "when" and "because".
- **English said by one word is not another's too** (`fitLineGlosses`): 奥 was "heart" because 心 is in the translation.
- **No English pieces**, marks or sung sounds.
- **"No matter" and "even" (23 Dec 2026):** the learner had to look up どんな私でも, which the sheet called "me too". A question word
  that でも, だって, も or a verb in ても closes is "no matter what / who / when …" (`noMatter`), told in one label; でも
  after a noun is "even", and "or something" only in an offer (お茶でも飲もう).
- **する is not always "do"** (`notDone`): 形をしている "have", 歌にする "make it", 恋をしてる "be in love", 気にしないで "don't mind".
- **Copy (23 Dec 2026):** a copy button beside the line, its English can be selected, and a phrase held down is copied (19); the word panel has the
  button too. On the card a word or the English held down is copied, in the gap game the word card and the end screen's words.
  Always the text as it is sung, with a "Copied" toast (`components/songs/reels/copy.ts`).
- **Where the words come from:** glosses are the dictionary's, forms `utils/formEnglish.ts`, grammar the pattern table. The
  line's translation only decides between them (に: "in", "at" or "to"). Without it nothing is claimed. It is rules, not a
  translation: a "not" is never dropped, the rest may sound stiff.
- **Better pieces for songs** (at import. `LINES_FORMAT` 8 refreshed stored lines for このままいる, このままいれたら and あとは任せた and keeps manual timing):
  words it cuts in two are whole again when the dictionary has them (踏み出そう, 振りむく, 必要ない; `withWholeWords`), a set phrase
  has its own meaning (手に入れる; `withSetPhrases`), a word is read as it is sung (風 かぜ, 日 ひ; `utils/songReadings.ts`), and a word
  with several meanings shows the one the translation has (携帯 "mobile phone"; `utils/fittingGloss.ts`, when the songs are loaded).
- **Read through, every word (the audit, 22 Dec 2026):** all 2,400 words of the 74 songs in their lines; about 150 were wrong or
  misleading. What fixes them, each entry from a real line: `services/db/songCuts.ts` cuts again (傷も is "wound, too", not "let's hurt")
  and gives a sound no dictionary has no meaning (リンリンリン); `utils/songSenses.ts` picks the meaning from the words around it (嘘をつく
  "to tell (a lie)", 涙を流す "to shed", 前 after a verb "before") and marks the piece `settled`, so the translation is not asked.
  A gloss is never cut inside a word (`shortGloss`). A new song may bring new mistakes: read its words once.
- **Read through again (24 Dec 2026, `LINES_FORMAT` 9):** every word with its meaning, 1,325 of them, on the rebuilt dictionary. 73
  were still wrong or misleading: どうして "how" → "why", 着信 "arrival" → "incoming call", 炭酸 "carbonic acid" → "carbonated drink", the で
  of 見ないで "at / by / with" → "don't … / without …", その時まで じ → とき. A な-word before its noun has its describing meaning (自然な "natural",
  憂鬱な "gloomy"). Each rule was then tried on ordinary dictionary sentences, where a dozen went too far (ビート the vegetable, 誰一人).
- **Every line read (24 Dec 2026, `LINES_FORMAT` 10):** all 1,708 different lines of the 74 songs, each phrase with its English and its arrow.
  The mistakes were of a few kinds, and each kind has a pinned test:
  - one ending cut in two: 〜なくていい "don't have to", 〜ていい "may", 〜ようとする "try to", しかない "nothing but", and helper verbs
    (続ける, 合う, 出す, きる) in a row of their own;
  - set phrases said word by word: 気を許す, 目が合う, 待ちに待った (`utils/songIdioms.ts`, whole phrases and nothing looser);
  - a の that marks the subject called "of": 意味のない, 氷の溶けた;
  - the wrong one of two meanings: そう "that's right" or "in that way", 胸 heart or chest, まで a place or a time, って after a past "even if".
  What the dictionary cannot back shows no meaning. After a change here, break the songs down again and read every line that changed.
- **The breakdown says** ように ("so that", "as if"), まま ("still", "just as"), だけ, よりも, and a state as a state (分かっている "understand").
- **The card:** the line, its English, the song. The furigana stands on its own word and leaves no gap over the others, a word's
  tap area reaches down to the next line, English words are smaller. No chips, no credit (it is in the sheet).
- **After a quiz** the right choice shows for 0.65 s, then the card is a line with the word and its meaning under it. No tick, no
  "Again soon".
- Pinned by `services/db/__tests__/songBreakdown.integration.test.js` (invented lines) and `utils/__tests__/fittingGloss.test.ts`.

- **Everyday sentences right too (24 Dec 2026, `LINES_FORMAT` 11):** which word and meaning is now decided for every screen, not for songs alone, and
  a meaning the line does not settle is not asked ([japanese-quality.md](japanese-quality.md), with the figures).

- **What may be asked is decided in one place (24 Dec 2026, `LINES_FORMAT` 12):** a word in kana that could be cut another way is `contested` and not asked, the choices show
  whole meanings, and the words that share one of the answer's meanings are stored with it (`near`): [japanese-quality.md](japanese-quality.md), section 5.

- **After an independent review (25 Dec 2026, `LINES_FORMAT` 13):** 何冊かいました, ここまできた and おれたち are cut rightly ([breakdown.md](breakdown.md) 7.13), a settled meaning no longer hides a doubtful
  cut, and kana two everyday verbs share is not asked.

### 11.11 Which word it is, and words the line leaves open (23 Dec 2026)

Many everyday words are written alike in kana, and a quiz once marked お金がいる as "to exist" right. So:

- **The words around it say which word it is** (`utils/songContext.ts`, after `settleReadings`): いる "to be there" or 要る "to need",
  the かける / かかる of what is hung, called, spent, bridged or caught, あめ, 段々, かぎ, かく, あれ. It only ever takes one of the words
  the breakdown itself offers for that spelling, so word, reading and meaning are always one dictionary entry's.
- **Numbers** (`utils/songNumbers.ts`, entries from `services/db/songWords.ts`): 一日 after a month is ついたち, 十分かかる is ten minutes and
  もう十分だ is enough, 三日後 is ご, a number and its counter are read together (ひゃっかい, さんびき).
- **`uncertain`**: the line does not say which word, or the database has no fitting meaning. Such a word is shown with its
  likeliest meaning and is **never** asked, blanked, a wrong meaning, counted as met, logged, or brought back (it may be a wrong word to hear); `options`
  lists the words it may be. The same word standing clear in another line is still asked.
- In the 74 songs only two words are left open, so this costs next to no questions. A rule that would leave many open is
  too careful: measure it on the songs.
- **Saving an open word**: the word panel asks "Which word?" and saves the one chosen. A double tap opens the panel. Save all
  leaves out every `uncertain` word, also one doubtful only in its meaning (三人目 shows "-th", the card of 目 says "eye"): a tap saves it.
- The sentence links of the dictionary come from the same chain (`npm run tatoeba:link`): a change here bumps `LINK_RULES`
  (`scripts/etl/tatoebaLinks.js`) and `LINES_FORMAT`.
- Pinned by `songBreakdown.integration.test.js` (each word with its contrast) and `songImport.integration.test.js` (40 invented
  lines, 20 seeds: no wrong word is asked and there are at least as many questions as before).

### 11.12 Before there is something to play, and the EN button (23 Dec 2026)

- `components/songs/LoadState.tsx` is what Reels and the gap game show before they start. A failure is never shown as "No songs yet": it
  has **Try again**. No songs has Add songs (the Library). A song with nothing to study, or one that is gone, offers the other
  songs. One song that will not load does not take the others down (`loadListed`); none of them loading is a failure.
- **EN** is lit only when the line on screen shows English. On a line without it the button stays in its place, dimmed ("No English
  for this line"), and the learner's choice is kept for the next line. An unanswered question has no EN button at all.

### 11.13 The phone's one look (24 Dec 2026)

The player keeps its layout and every gesture; `docs/ui-standard-phone.md` sets its colours and type.

- **Always dark:** the phone's dark palette (`components/songs/reels/palette.ts`). `AlwaysDark` (`hooks/useTheme.ts`) makes the shared
  rows, tabs and buttons on Reels and its sheets dark too, also in light mode and under the gap game's sheets.
- **The fade** under the words is the page's indigo, laid to where the words are measured (`Words` in `CardBackdrop.tsx`): at least
  `SHADE_AT_WORDS` dense at the line, the rail or the choices, so light text reads over a white frame. Back and the gear stand on a disc.
- **Japanese is Mincho**; indigo is the one chosen or active state (EN on, the picked word, the progress line); mint and persimmon
  only for saved, right and wrong.


## 12. Phone build of C, the gap game (plan, 21 Dec 2026)

The prototype (`prototypes/songs/c-game.*`, `c-gaps.js`, after the phone-polish round) was the spec for the look, the
rules and the feel; where this section and the prototype disagree, this section wins (the prototype's scoring is gone, 12.6). C stands on B's pieces: the same
songs, breakdown, player, offset, furigana setting, saved pool and `saveSongWord`.

### 12.1 What the learner gets

- **Gap game** (`app/gaps.tsx`, full-screen, dark like Reels): from **Songs** (first a second button beside the mix button,
  and **Gap game** in a song's menu, which opens with that song picked).
- **Start:** the songs as cards (thumbnail, title, best as a percentage), one **Play** button, a gear for the settings sheet (Wait for me, More
  gaps, Furigana, Sound effects, Video volume, Timing).
- **Play:** the video on top (16:9), under it the lyrics karaoke-style with the gaps, and under them four choices
  with furigana.
  Wait for me (on) pauses at the line's end (0.3 s after it). The word card after every answer (word, reading, gloss:
  every answer teaches), a missed word comes back later in the round. A countdown 3-2-1 at the start. Without a video:
  text mode, a line at a time with Next. The top bar says how many were right (`7 right`); there are no points (12.6).
- **A solved line is heard again** (12.6): when everything asked on a line is answered, right or missed, the line is sung
  once more from its start and the song plays on into the next line, with no pause. Answered at the pause, that starts
  0.8 s later; answered while the line is still being sung, it is sung to its end first. The last asked line is heard
  again before the round ends. With Wait for me off (and no line that always waits) nothing is replayed.
- **Replay line:** with something still open, the line as a clip and then "Your turn"; on an answered line, back to its
  start and on.
- **End:** a quick review of the missed words (Meaning, 3 choices, no timer), then the seal
  (よくできました / がんばりました), **10 of 12 right**, New best (only when it beats the song's saved best),
  **Readable % before → after**, **Play again**, **Retry my misses**, and **Words from this song** with **Keep** / **Keep all**.
- **Sound:** short synthesised tones (hit; miss; line clear; countdown), quiet, off with the switch; haptics with them
  (light on a hit, an error buzz on a miss, success on a cleared line and on the end).

### 12.2 How C links to the app's data

| Need | Use | Notes |
|---|---|---|
| which words are gaps | `knowledgeSql` via the same knowledge map Reels uses | learning (My words, cards) first, then new: C practises what B saved |
| Keep / Keep all | `saveSongWord` (My words + the song's list + the line as saved line), `undoSongWord` for Undo | **a right answer does not save a word** (the prototype's auto-save was a stand-in): saving is the learner's Keep |
| meets | `bumpMeet` once per round for a saved word answered right | counted for Reels; the game shows no pips |
| bests | device-local table `song_best (song_id, level, mode, score, rank, at)` in `services/db/songs.ts`, created on demand; `score` is the percentage right under `mode` `percent` (older rows under other modes hold points and are not read) | not in backups or sync, like `songs` |
| timing | `songs.offset_ms` + `effectiveOffsetMs`, the Timing sheet | one offset for both games |
| furigana | `getReelsFurigana` / `setReelsFurigana` | one setting for both games |
| reviews | none | the game logs no reviews and touches no FSRS state; Keep hands words to flashcards |
| a missed word | `recordWordQuiz(id, false)` (13.1) | a miss (the round's first answer) opens the next Reels session with the word; a hit writes nothing there: Reels' "right" means asked for its meaning |

Rules kept: no AI text, no coins or shops, vermilion only for a miss, Reduce Motion (no
flights or sweep), `typeScaleGuard`, colours from the theme (the Reels palette).

### 12.3 Pieces

| Piece | File | Notes |
|---|---|---|
| Gap rules | `utils/gapGame.ts` | the port of `c-gaps.js` (gaps, choices, distractors, retry, line end, pause point, replay range, share right, Mix types, wrap units, readable share), times in ms, on `FeedSong`; tests port `c-gaps.nodetest.js` with invented lines |
| Round | `utils/gapRound.ts` | a pure reducer for one round (start, tick(lyricMs) → commands pause / seek / finish, answer, replay, leave line, text-mode next, retry plan, end summary, review): the screen only renders and sends commands to the player |
| Sound | `scripts/make-sfx.js` → `assets/sfx/*.wav` (generated tones, committed), `services/sfx.ts` (expo-audio players, mixing with the video, volume low) | risk: the audio session against the web view's video; haptics stay if sound has to go |
| Bests | `services/db/songs.ts` | `getBests`, `recordBest` |
| Screens | `app/gaps.tsx`, `components/songs/gaps/*`; the Songs button and menu row | reuses `YouTubePlayer`, `TimingSheet`, `Sheet`, `palette` |

### 12.4 Steps (Opus plans and audits, Sonnet builds; each step: tests, typecheck, lint, one commit)

| # | Step | Done when |
|---|---|---|
| G1 | `utils/gapGame.ts` + `utils/gapRound.ts` + tests | the ported prototype tests and the round tests pass (done) |
| G2 | `song_best` + `services/sfx.ts` + generated tones (parallel with G1: different files) | integration test for best scores; sfx mocked in Jest (done) |
| G3 | Start and play screens, text mode, entries from Songs | a song plays as the game, answers score, the word card shows (done) |
| G4 | Review, end screen, Keep / Keep all with Undo, pips, best; 2.28.0, rules.md 19, README, work plan | the prototype's loop is all there; the learner installs (done, 2.28.0) |

### 12.5 More than gaps, and a song that flows (22 Dec 2026)

The learner: "the next line is a bit chopped at the start", "I can't do much with this game, just fill gaps", and it has to
differ from Reels.

- **Line tasks** (`utils/gapTasks.ts`): one gap line in three asks for the whole line instead, the two kinds in turn.
  **Build the line**: put its three to six chunks in order (a wrong tile is shaken off, the third is a miss). **Line
  meaning**: pick its English out of three; only with a human translation of its own. The song always waits for a task,
  whatever Wait for me says. A missed one comes back in Retry my misses.
  The other gaps ask one way: pick the word that is sung, choices shown from the line's start. Meaning went on 23 Dec 2026 (it is what Reels
  ask), Listen (the line hidden until it was sung) on 25 Dec 2026, at the learner's wish: "it's bad".
- **Flow:** the song stops 0.3 s after the line (`GRACE_MS`). It went on from 0.6 s before the next one; since 12.6 the
  solved line is heard again instead. It goes on about 0.8 s after the answer while the word card stays up.
- **Look:** the blurred song picture under a dark veil, no panel or ring round the line, the round's progress as a thin line under
  the video, larger words, furigana on every line and choice.

**One game (22 Dec 2026):** no modes on the start screen: pick a song, Play. **More gaps** in the settings is what All was.

### 12.6 No chop, no points (24 Dec 2026)

The learner, after playing it: "When I solve a gap just replay that line again and move to the next that way it never
chops and does not break the flow entirely. The combo score also does not make sense really just points accumulating."

- **Why the chop:** the song went on by jumping into the middle of nowhere (just before the next line), and after a miss
  it played a clip and paused again. Now the one jump is back to the start of the line just solved, and the song plays on.
  `again` on the line's record keeps it to once; `hearing` keeps a report from before the seek from moving the round.
- **Gone:** points, the multiplier, combo, Fever, Echo, Perfect / Great / Good, the rank, the sparks, the sounds that rose
  with the combo, and the slow words in the review. In their place one number: how many were right.
- **Best** is the percentage right (0-100) of a whole round; a retry round sets none.

### 12.7 The line before, the line after, and Pause (25 and 26 Dec 2026)

The learner: "I need a previous and next line so I can go back between lines if I want to and pause. If the line is solved it just
continues without asking question else it asks its question like normal". (The day before, Pause had opened a sheet with the past lines: not what was meant.)

- **The foot is a player's:** Like, line before, **Pause / Play**, line after, Replay. Without a video: Like, line before, Skip / Next line.
- **Going to a line** (`goToLine`, `stepTarget`) plays it from its start, on every sung line up to the last asked one; in a retry round only its own.
  An answered line (right or wrong) is only sung and the song goes on. One with something open is asked as ever.
- **A line left open is no miss.** It is asked when come back to, and counts as missed at the end of the round. With Wait for me off a line
  the song passed unanswered is asked again too (`reopen`), and the dim line under the current one doesn't show its answer.
- **Pause** only stands still: the line can be read and answered, and the other lines gone through, still paused. Play sings the line on
  screen. At "Your turn" the button is Play: the line once more. Coming back to the app is the same pause.
- **Breakdown** on an answered line, while paused (without a video, always): the sheet of 11.10 with ‹ 4 of 9 › through the other answered lines (`pastLines`):
  never one with something still open, nor a chorus that reads the same: it would give the answer away.
- While the screen is held no timer moves the round on, and a replay stopped midway plays on after it. After a step a report from outside the new
  line is an old one for up to 1.5 s (`hearing.until`).

## 13. B round 2, after the learner's first look (plan, 21 Dec 2026)

The learner's notes on the B prototype: a quiz ends too flatly ("got it wrong, oh well, next"); the card logic and
its replay loop needed thinking through (does a quiz use up a part of the song? does it come back?); "Not yet / Got it"
on Remember is self-grading that means little. Pending, not in this round: a line translation (paste a translation /
colorcodedlyrics / Apple's on-device translator, the learner decides), and a second, preloaded player if swipes are
slow on the phone too.

### 13.1 The card logic (how a song is used, and what comes back)

- A song is its line **groups** (a line and its repeats, e.g. a chorus line, are one group). A card shows one group;
  nothing is used up: a group shown (plain, quiz or Remember) only stays away for the next 20 cards (`GAP`).
- **Memory across sessions** (new, device-local, like `songs`): per group the last time shown; per word the last
  quiz result and time. Opening Reels again does not replay the same opening cards: the groups shown in the last
  20 cards of the previous session stay away, and never-shown groups come before long-ago ones.
- **A quiz picks its word by need**: in the chosen line, a word last answered wrong first, then one never asked, then
  the one asked longest ago; so the same line asks different words over time.
- **A miss comes back soon**: a quiz or Remember answered wrong (even if right on the second try) returns as the same
  question 5-8 cards later; the next session starts its quiz slots with words last missed. A right answer goes back to
  the normal rotation.

### 13.2 A quiz is a learning moment, not a gate

**Since 22 Dec 2026 Reels only asks "What does this mean?"**: catching words by ear is the gap game's, so the two differ.
`NO_HEARING` in `reelsBoot.ts` is the switch; the hearing question below still exists behind it. The other words of an
unanswered question can be tapped. The marks after an answer are gone (11.10).

- **Which words are asked** (`asksMeaning`): the gloss is the dictionary form's, so 止まらない is not asked ("to stop" would be called
  right). The wrong answers share no word with the right one, and a verb stands among verbs.
- **Wrong:** the chosen choice turns vermilion, the clip replays and the right word lights up amber as it is sung
  (no video: the right gloss is shown with the word); the wrong choice is dimmed and the learner tries again. The
  second try gives no pip; the question comes back (13.1).
- **Answered (right, or right on the retry):** the card becomes a full line card: every word can be tapped (meaning,
  Save, Hear it), Breakdown works, Replay plays the clip; swipe on when ready.

### 13.3 Remember becomes a real test

- "Remember this word?" with Not yet / Got it is gone. A saved word's card is a quiz on that word in one of its
  lines: with a video, the clip plays with the word hidden and three choices ("Which word did you hear?"); without a
  video, its meaning from three.
- Right counts one meet (not shown, 13.10); wrong shows the answer, replays, and comes back 5-8
  cards later. Then the card opens up like a quiz (13.2).
- Saved words take turns: the one tested longest ago comes first, over sessions too, and a card shown has had its turn.

### 13.4 Steps

| # | Step | Done when |
|---|---|---|
| B2-1 | `utils/reelsMemory.ts` (pure rules 13.1) + `buildFeed` / session use it; device-local tables in `services/db/songs.ts` (`reel_group_seen`, `reel_word_quiz`); Remember cards carry choices | tests: across-session start, quiz word by need, a miss returns in 5-8 cards, nothing used up |
| B2-2 | Quiz and Remember UI (13.2, 13.3) in `QuizCards`, `ReelCard`, `ReelsScreen`; record results; the PC prototype plays a clip once like the app | screen tests; the loop as written |

B2-2 is built: `utils/reelsQuiz.ts` holds the picks (`tries`, `wrongPicks`, `open`; the FIRST pick decides the pip and the return); a wrong
pick is dimmed and the answer shows (the word lit in the blank as the clip is sung, or the gloss under a meaning question), a
right pick opens the card as a line card (tick or amber "Again soon"); a clip played to its end on a quiz, Remember or opened
card gives no pip, only a right first answer does. The screen reads and writes the card memory (recent keys at start and at the
end, groups seen when a card shows, the word's quiz result at the first answer).

These go into 2.28.0 (not yet pushed) with the gap game.

**Unsure timing** (22 Dec 2026): a song with no stored offset whose video is 1.5 s or more longer or shorter than the song
(`timingUnsure`, `utils/reelsPlay.ts`) gets no hearing question: its words are asked by meaning. The length arrives when the
video loads; unanswered hearing cards from the card on screen are then replaced in place (meaning, else the plain line).
The Timing sheet offers **Timing is right**, which stores the offset in use; hearing returns from the next batch.

### 13.5 Small loops: meet, see again, be asked (23 Dec 2026)

Looked at as an N5 student, Reels showed about 60 new words in 60 cards, 4 to 10 of them twice, and 87% of the questions were about a
word not seen before in the session. The learner asked for this to be fixed.

- **A loop** (`utils/reelsLoop.ts`, picked in `utils/reelsFeed.ts`): a new word is **met** with its meaning under the line (`LineCard.meet`,
  the same place a question's answer stands), **seen again** at least 3 cards later in another line, of another song when there is one, with
  nothing pointed out, and then **asked**. At most 4 words at once; with no room for another, one waiting for its question is seen once more.
- **The same meaning throughout** (`loopKey`): 前 met as "before" is not seen again as "front". A word is only met where its form keeps
  its meaning (`asksMeaning`), and only when another line has it.
- **No question about a word not seen**, in this session or an earlier one, or saved. So the first questions come a little later. Every third
  one asks again a word of an earlier session, the one asked longest ago.
- **Over sessions:** the last words met and not asked go on in the next session (from `reel_group_seen`; nothing new is stored).
- **Useful words first** (`wordCost`, `lineCost`): a line costs its hardest new word (N5, N4, N3, the rest; a word on no list by its use) and
  one more for grammar past the learner's lesson. Near lines come first over all songs. With no lesson set, grammar counts nothing.
- **Start-up:** making the cards of 74 songs took over 2 s (wrong answers were made for every word only to see whether they exist); now
  about 45 ms, on the same machine.
- Pinned by `utils/__tests__/reelsLoop.test.ts`.

### 13.6 A word of a song on its flashcard (23 Dec 2026)

- **In kana when it is usually written so** (JMdict `uk` on the first meaning, `usuallyKana`): あなた was asked as 貴方, いつも as 何時も. All word
  cards, in KanjiApp and Onigi Reader (`toFlashcard`); the kanji is on the back. The memory of a card is not touched.
- **Play the line** (`components/songs/LineClip.tsx`): a saved line with a video and times plays on the card, on the front when the card asks
  in context, else on the back. The video loads with the tap and stops at the line's end. Also for lines saved from YouTube on the PC.
- Pinned by `songCards.integration.test.js`, `LineClip.test.tsx`.

### 13.7 Songs count for the day (23 Dec 2026)

- A word answered in Reels (its first answer) or in the gap game (once a round, its first answer; a gap the song passed by does not count)
  is a `practice_log` row of format `'song'` (`recordSongAnswer`). The day is a study day: streak, Tama's journey, Today's "practised".
- Watching alone does not count. Practice, its misses, FSRS, boxes and Tricky kanji never read these rows.
- Migration 24 → 25 (rows and ids kept), backup v18. Onigi Reader has to be rebuilt before it syncs with this version.

### 13.8 English a moment later (23 Dec 2026)

- On a line card where every word is known, the English fades in 3 s (`LATE_MS`) after the card settles, so the learner tries first. Its room
  is kept. A line with a new or saved word shows it at once, and so does an answered question. VoiceOver always reads it.

### 13.9 A lesson's grammar in the learner's songs (23 Dec 2026)

- **In your songs** on a lesson page's Lines (`components/lesson/SongLineRow.tsx`): up to 8 lines, two before "Show all"; the grammar is marked,
  its name, the singer and the song stand under the English (✦ on Apple's). A tap plays the line in Reels.
- **Which lines** (`utils/songPatternLines.ts`): Reels' whole phrases, at most 30 letters, nearest to the learner first (`costOf` with this
  page's lesson), with English before without; the lesson's patterns take turns and so do the songs.
- **Only clear finds** (`utils/clearPatterns.ts`): the finder goes by looks and songs are full of look-alikes (いつと聞けない is no "and",
  知って欲しい no が欲しい). Every pattern was read over the 74 songs of the starter list; one not in the table is never shown. A new pattern needs
  reading over before it goes in.
- Songs broken down by an older version are left out until Reels has opened them once.
- Pinned by `songPatternLines.test.ts`, `songCards.integration.test.js`.

### 13.10 The first five minutes (23 Dec 2026)

- **No songs yet** — Reels offers **Add a song**. If starter albums are available, **Add albums** opens the picker in place. The sheet stays
  open when the first songs arrive, and says how it went.
- **Four cues, one at a time** (`utils/reelsCues.ts`, `CuePill.tsx`). A pill can say “Tap a word”, “Tap twice to save” or “Hear it again”, or show an ending that opens Breakdown.
  Each cue retires after its action or three displays. It never shows on a question. It lies over the picture, so no word moves between two taps.
  Counts persist per phone (`reelsCues` in `device_state`). With no valid counts, a saved learning word in the loaded songs or previous quiz history leaves only the ending cue eligible.
- **The ending** is 〜たい, 〜ている or ない, and only when the phrase ends in it, has no other grammar and its English says just that:
  譲れない ("can't"), 似ている ("resemble") and 寒くない ("isn't cold") are left alone. Read over the 74 songs; most lines have none.
- **How often a word was met is counted, not shown (24 Dec 2026).** The three pips ("Met") and "Recognised" are gone from every card and
  sheet: "I don't understand its purpose … just keep it backend". `bumpMeet` and `recordWordQuiz` go on as before.
- Pinned by `utils/__tests__/reelsCues.test.ts`, `reelsScreen.test.tsx`, `songsTab.test.tsx`, `songBreakdown.integration.test.js`.

### 13.11 Reels without questions (23 Dec 2026)

- **Settings › Questions**, on by default and for this session only. Off, every question not answered yet is the plain line it was made from, in
  its place, so the clip and the position stay; new batches and a returning miss too. Nothing is written to the quiz or practice history. A pip
  for a saved word whose clip has played still counts, and so do saving and timing.
- **On again**, the card on screen stays a line and the ones after it are the questions they were (`withoutQuestions`, `withQuestions`,
  `utils/reelsSession.ts`, which keep each question by its line card because cards move).
- A question scrolled past while off has had its turn for this session.
- Pinned by `reelsSession.test.ts`, `reelsScreen.test.tsx`, and on a real database by `reelsChain.integration.test.tsx`.

## 14. Line translations from LyricsTranslate and Color Coded Lyrics (plan, 21 Dec 2026)

Only human translations guide word meanings and phrase grouping in Reels. Apple translations stay available for display with ✦. Switching EN on or off does not change the quiz answer.

The learner wants a translation of the whole line next to the word glosses ("songs can be abstract"), from the human
translations online rather than a machine. Checked 21 Dec 2026: colorcodedlyrics.com has TWICE's Japanese songs with
Romanization / Japanese / Translation side by side, line by line, in two layouts (an older `<table>` with one cell per
column; newer block columns, a heading paragraph then stanza paragraphs with `<br>` lines). It is WordPress, so its
REST API (`/wp-json/wp/v2/categories?search=<artist>`, `/wp-json/wp/v2/posts?categories=<id>&search=<title>`,
`/wp-json/wp/v2/posts/<id>?_fields=content,link,title`) gives search and the page without scraping HTML pages.
robots.txt allows general use (only AI training is refused); the terms claim copyright and forbid nothing for reading.

- **LyricsTranslate first** (the learner finds its translations better; checked 21 Dec 2026): no API, and its
  search pages are disallowed in robots.txt, so the app goes artist page (`/en/<artist>-lyrics.html`) → song page →
  its English translation(s) → the translation page, where every line is a `ll-<stanza>-<line>` div, once in the
  original and once in the translation: exact pairs, no guessing. Its rules only forbid re-posting translations on
  other websites. Several English versions: the first by default, the others offered. Color Coded Lyrics is the
  fallback.
- **Same rule as the lyrics:** fetched on the phone on the learner's request, cached in a device-local table, never
  bundled, committed or backed up; the source is credited with a link ("Translation: Color Coded Lyrics"). It is a
  human translation, so no ✦. This changes the learner's "no translation on the phone" rule for song lines only,
  at the learner's request (21 Dec 2026). A machine translation is only the backup below.
- **Machine backup (21 Dec 2026):** for a song with no human translation (not when a site was unreachable), Apple's on-device Translation (`modules/kanji-translate`, iOS 26, ja to en, free and offline once both languages are downloaded; `services/songTranslation.ts`) translates its distinct Japanese lines and stores `source: 'machine'`, title "Apple Translation". It is machine text: an amber ✦ (EN ✦ on Songs, "Machine translation ✦" in the sheet, ✦ before the line in Reels), shown on Reels line cards and in the breakdown only, never on a quiz or Remember card (even opened) and never in the gap game (`GapGameScreen` leaves it out). A human one found later (Find, Find translations for all) replaces it, never the other way. Not downloaded: one amber line says to download Japanese and English in Settings › Apps › Translate. The Swift side only translates.
- **By itself (24 Dec 2026):** while Reels is open, a song with no translation at all gets Apple's, one song after another
  (`fillMissingEnglish`, `useSongEnglish.ts`), and its cards show it with ✦ as soon as it is there. Nothing leaves the phone. Only where
  Japanese and English are already downloaded; a stored translation is never touched. A song whose every Japanese line has the PC's English (16) is left out. (A song neither site has showed a greyed EN.)
- **Which of Apple's models (23 Dec 2026):** the learner found the machine lines poor. They are translated one by one, without the
  song around them, and until now without asking for a model. From iOS 26.4 Apple has two, and the module asks for `highFidelity` (Apple
  Intelligence) when Japanese and English are on the phone for it, otherwise the older ones (`model`: "fluent" / "standard"). Its lines are stored with the
  title "Apple Intelligence"; **Find translations** does the machine songs again once when the better model is there. Unverified until
  built on a device; whether Japanese is offered depends on the phone (Apple's pages do not list the languages).
- **Find:** the artist's category, then its posts matched to the title (Japanese Ver. preferred for a Japanese
  song); the learner confirms the page. On adding a song it is tried at once; **Find translations** (Reels and Library; Reels only for songs with none) does all
  songs without one. A page without a translation column says so.
- **Paste a translation** (any site: lyricstranslate, Genius, blogs): the learner copies the page (Japanese and
  English) and pastes; the same aligner pairs the lines.
- **Align:** the page's Japanese column paired with its translation stanza by stanza, line by line (a stanza whose
  line counts differ gives nothing); then the pairs matched to the song's LRC lines by the page's Japanese, as
  normalised text (width and case folded, katakana as hiragana, spaces and punctuation dropped), in order. LRCLIB
  splits and joins lines differently from the pages, so a step is 1:1, two LRC lines to one page line, or one LRC line
  to two page lines (both translations, joined); since 22 Dec 2026 also three. **One page line over two or three LRC
  lines is the translation of each of them** (before: of the first only, so the second one's card in Reels had none): the
  English is one sentence and cannot be cut honestly. Repeats take the same
  translation. Whatever is unsure shows nothing; a count shows how many matched. All of it is pure
  (`utils/lyricTranslation.ts`).
- **Aligner 4 (22 Dec 2026):** a song line spelt another way than the page's is matched by its place between two sure ones,
  if the page has a line left over there; backing vocals in brackets don't count. Under nine lines in ten found
  (`NEARLY_ALL`) the second site is asked too, and the better of the two is kept.
- **Stored rows carry the aligner's version** (`ALIGN_VERSION`, `services/db/songTranslations.ts`). A fetched or pasted
  row from before version 2 is not shown; Find (or Find translations) fetches it again. An old paste is kept, and only the
  learner replaces it. The page's own lines are not stored. A fetched row of an older version with lines missing stays shown
  and is counted by Find translations (`songsWithGaps`), which fetches it once more.
- **Known pages (22 Dec 2026):** the starter list holds each track's LyricsTranslate song page (`ltPath`) and Color Coded
  Lyrics post (`cclPostId`); they are read first, and the sites' own lists are searched only when that page is gone or does
  not fit (`knownPages`, `bestPage`). Before, only the title search was used and a miss ended in Apple's translation. Of a
  song page up to three English versions are tried until one fits the lines; a newer page's links without ".html" count
  even when an older ".html" link stands beside them.
- **LyricsTranslate leaves the original out (seen 22 Dec 2026):** its translation pages no longer hold the Japanese lines (the
  site loads them later), so every page read as "no translation" and Apple's stood in. The song's own page still has them
  under the same line keys: `getLyricsTranslatePage` reads it once and pairs the two by stanza (`parseLyricsTranslatePage`,
  `originalPageLink`). Tried on nine pages of the starter list's songs: eight pair, one song has no English there.
- **Paste a link:** a LyricsTranslate translation page or a Color Coded Lyrics post. `https` and the exact host only
  (`parseTranslationUrl`), one fetch, the same parser and aligner as Find.
- **Shown:** in Reels under the line when the **EN** switch on the rail is on (remembered), and in the breakdown; in the gap
  game on the word card's line and the end screen's review. Never in quizzes before they are answered.

| # | Step | Done when |
|---|---|---|
| T1 | `services/ccl.ts` (REST client, 10 s timeout, generic client name), `utils/lyricTranslation.ts` (parse both layouts from HTML text with no DOM, paste parser, aligner), `services/db/songTranslations.ts` (device-local table) | tests with invented HTML fixtures of both layouts (never real lyrics); the aligner on invented songs |
| T2 | UI: Songs (Find / Paste / Remove translation, Find translations for all), Reels EN switch + Explain, gap game card and review | screen tests; after B2-2 (both touch ReelsScreen) |

T2 is built: Songs' menu has a **Translation** sheet (`components/songs/TranslationPanel.tsx`: the current one with its credit, Find, Other versions, Paste a translation, Paste a link, Remove); rows show an **EN** fact; **Find translations** runs the songs without one, one after another, 3 s apart (`services/songBatch.ts`), and stops on a busy answer; **Add albums** (`StarterPanel`, from `assets/songs-starter.json`) and **Paste a list** on Add a song (`ListImport`) add songs one after another (lyrics, video, translation) with Cancel; adding a song tries a translation once in the background. Reels has an **EN** switch (`getReelsTranslation`, default on), the breakdown shows it at the top with a credit link, an unanswered quiz never shows it; the gap game shows it on the word card and in the review.

**MISAMO (22 Dec 2026):** the starter list has *Masterpiece*, *HAUTE COUTURE* and *PLAY* (27 songs; Identity and Do not touch stand
on PLAY too, with the same ids, so they are added once). Three have no Japanese lyrics on LRCLIB, only Latin letters (It's not easy
for you, Deep Eden, Red Diamond): "No lyrics". Catch My Eye is timed on LRCLIB only in Latin letters (28976941), line for line
the untimed Japanese one, so the starter list carries the times (`lineTimes`, `timedByStarter`); a song added before gets them as it is loaded. Do not touch plays its music
video (its lyrics are timed to that), the others the album recording. English was found for ten: eight on LyricsTranslate
(Baby I'm good, Confetti, Daydream, Identity, Jealousy, NEW LOOK, RUNWAY, Wah Wah Wah) and Do not touch and Marshmallow on Color Coded
Lyrics; the rest get Apple's ✦.

## 15. The Songs tab (21 Dec 2026)

The new features were hard to find under Words, so Songs is the sixth bottom tab (Today, Lessons, Kanji, Words, **Songs**,
Review; a music icon; a row in the iPad column and the iPhone drawer after Lists). Its screen
(`app/(tabs)/songs/index.tsx`, a stack with `add.tsx` for Add a song) has three text tabs (`SegmentedControl`);
only the tab shown is mounted, and the last one shown is kept while the app runs (`components/songs/songsTabState.ts`).

- **Reels** (`components/songs/ReelsHome.tsx`): one song up front (cover, title, artist, under **Easiest now** once the known share can be
  worked out, else **Newest**; it says **Play this song**, and a tap plays that song alone), **Mix all songs** (the one filled
  button, every song's reels mixed) with "N songs · N saved words" (My words that occur in the songs) under it. With one song there
  is nothing to mix: the song up front is not a button and the filled button is **Play this song**. Then the songs by album with **Add albums** beside the heading and **Find translations** while a
  song has none; a row plays that song (`/reels?songId=`). No songs: Tama, "No songs yet", **Add albums** and **Add a song** (13.10).
- **Saved lines** (25 Dec 2026), a row under the Mix button once there is one: the same page as under Words.
- **Gap game** (`GapGameScreen` with `embedded`): the start screen inline (**Chosen song** with its cover, artist and gaps, the settings
  gear beside the heading, then the songs by album with bests; Play stays in reach). **Play** pushes the full-screen `/gaps` with
  `songId`, `level` and `play=1`, which starts the round at once; leaving the round goes back to the tab. `/reels` and `/gaps` stay
  stack routes over the tabs.
- **Library** (`components/songs/SongsLibrary.tsx`, the former Songs screen): Add a song (`/songs/add`, also the header's **+** on
  every part), Add albums, Find translations, rows with the menu (Gap game, Video link, Translation, Remove). Its Play reels and
  Gap game buttons are gone (the other two tabs).
- **Songs by album** (22 Dec 2026, `SongSections.tsx` in all three tabs, `utils/songGroups.ts`): a search box (title, artist,
  album), then the starter list's albums, artists by name and the newest album first, a song of no known album under its artist.
  With more than 12 songs the albums stand closed; what was opened stays open in all three tabs while the app runs, and the open
  album's title stays on top while scrolling.
- **Easier first** (23 Dec 2026, Reels only, `utils/songReach.ts`): "By album | Easier first" under the albums heading, kept on the
  phone (`reelsSongOrder` in `device_state`). One list without albums, the largest share of known words first, and each row says "52% known".
  - Each distinct Japanese line counts once, so a repeated chorus changes nothing. K = words known (still learning is not known), R = words that
    are one dictionary word, U = open words and Japanese the breakdown could not identify. Shown: K/R. Ranked by K/(R + U).
  - "Not enough data", last in the list: fewer than five lines with a sure word, or U above R. Grammar and speed are not counted (the `?` says so).
  - The control appears once the words are read and at least one word in the songs is known; until then the list is by album.
- Pinned by `utils/__tests__/songReach.test.ts`, `components/__tests__/songsTab.test.tsx`, `songsScreen.test.tsx`
  (the Library), `songsAddScreen.test.tsx`, `gapGameScreen.test.tsx`.

## 16. English prepared on the PC (25 Dec 2026)

Onigi Reader makes better AI English than the phone can (`batch-c-song-translation.md`). **Save for phone** in its Prepare song entry
writes a small file; on the phone **Open a PC file**, in the song's Translation sheet, reads it. No network, nothing by itself.

- **The file** (`utils/songHints.ts`, both apps): line numbers, hashes, the English and what made it. Never a lyric line, a human
  translation, a title (only the file's own name has it, on the PC) or anything about the learner. It is taken whole or refused: over
  512 KiB, over 1,000 lines, a key given twice, text that is not plain English, a changed letter. `utils/sha256.ts` is there because
  Hermes has no `crypto.subtle`.
- **It fits by the words**: the same lines in the same order, each beside the same neighbours. The LRCLIB number may differ (the same
  lyrics stand under several); one other line and the file is refused. Never by title.
- **Kept apart** in the device-local `song_hints` (`services/db/songHints.ts`), never in `song_translations`, a backup or a sync, so every
  check of a translation's `source` stays right as it is. Each read compares the song's lyrics again; changed lyrics show nothing. The
  phone numbers lines its own way (`SongLine.i`): the file's numbers are `parseLrc`'s and are mapped on reading.
- **Shown** with ✦ on Reels line cards, in the breakdown and on a lesson's song lines: human English first, then the PC's, then Apple's
  (`utils/songEnglish.ts`), a card's from one source only. **Never** on a quiz or Remember card, even answered; nor in the gap game,
  the daily lines, a saved line, word meanings, or how lines are grouped into phrases. The breakdown's choice of a particle's meaning
  doesn't read it either. A test lists the files that may import the store.
- **A line sung twice may have two meanings**: the PC reads each beside its neighbours. A link to one of them (a lesson's song line, a
  saved line, the Lyric of the day) opens that one, with its own clip and English, not the first time it is sung (`utils/reelsStart.ts`).
  In the feed the repeats are still one group, one card (13.1).
- **A card of two or three lines** shows a human translation only when it has all of them; else the PC's, when that has. The human
  lines stay stored.
- **Not as in the plan** (`local-japanese-quality.md` 6): no earlier version is kept (the older file can be opened again); a dictionary rebuild
  refuses nothing, as English does not depend on it; a file that vetoes questions is refused as newer, since no reader makes one yet.

## 17. Add a song by its YouTube link (25 Dec 2026)

The learner, looking for one YOASOBI song among 20 results: "it was a big pain to find the exact". The search field of **Add a song**
also takes a YouTube link (words around it are fine).

- **The same choice as the PC.** `utils/videoSong.ts` (which song a video is) and `utils/lrclibPick.ts` (which LRCLIB record it is: the
  title, timed, within 2 s of the video) moved out of the reader and are used by both. So the phone has the lyrics the PC has, and a PC
  file (16) made from that video fits.
- `services/youtubeVideo.ts` asks for the video's page, once, on Search: title, channel, length. Without them (a consent page)
  YouTube's oEmbed gives the title and channel; the length is then unknown and the first timed record is taken.
- The record that fits is first and says **Best match**; the others follow, nearest in length first. With none in that length there is no
  mark. A pick adds the song with that video and goes back: no Video step, unless the song was there with another video.
- Eleven letters alone are a song's name here, never a video id.

## 18. Translate on the PC, asked from the phone (25 Dec 2026)

The learner: "I like a song, I add it in the phone, I have an option to click to connect to the PC, the PC translates if no other is
available, [...] with a status tracker [...] and on the PC when the translation is ready it stops the model to not eat my RAM."

**Translate on the PC**, in a song's Translation sheet, is offered while the song has no human translation and no PC English. With the
link to Onigi Reader off it first says that turning it on syncs the study data too, and offers the PC file instead. The sheet and the
song's row in the Library then say how far it is, and the English comes in by itself, exactly as a file (16) would: the same checks, the same store, the same places it is shown. **Open a PC file** stays, for no Wi-Fi.

- **The conversation** goes over the home link (pc-reader.md 5.4), beside the sync and never part of it (`utils/songWire.ts`, both apps). The
  phone says `want`: all songs it still wants, the LRCLIB number and the lyrics' hash, no lyric, title or translation. The PC says `state`
  (waiting, 12 / 56, why not) and sends the `file`. The phone stops wanting a song once it is stored, so anything lost is simply said again.
  Each side says in its `compat` that it understands (`songs`); an older app is never sent one.
- **The phone** keeps its requests in the device-local `song_requests` (`services/db/songRequests.ts`, `services/songRequests.ts`): never in a
  backup or a sync, gone with the song, when its lyrics change or when a human translation is found. It takes a file only for a song it asked for.
- **The PC** (`reader/src/ai/song/phoneQueue.ts` in the offscreen document, `phonePort.ts` in the background script) fetches the lyrics from LRCLIB
  itself and goes on only if their hash is the phone's. One song at a time through the job of `batch-c-song-translation.md`; a song made
  before is sent without starting the model. After the last song, a Stop or a failure the model is unloaded within seconds.
- **The phone leaving stops nothing**: iOS suspends the app when it is not in front. Cancel does stop it, and so does **Stop** in the PC's
  Data → Link with KanjiApp, which shows the count while a song is made.
- **Waiting or over**: with Ollama closed, the AI off, no model or no internet the PC tries again each minute while the phone is connected.
  Other lyrics, no usable English or a Stop end it, until **Try again**.
- **The one start without a click on the PC**: the tap on the phone. `noAutoStart.test.ts` names it and allows no other.

## 19. Explain, and Liked (25 Dec 2026)

The learner, on the first version: "Long scroll, much information … simpler, not overlap, intuitive".

- **One breakdown** in Reels, the gap game's pause and a saved line's page: the phrase rows of 11.10, and, once asked for, the AI's
  explanation behind a switch, never both at once (ai-explanations.md 1). The saved
  line's page lost its lists of words, grammar, structure and notes, which said the same things again.
- **Like** (♥, indigo; the rail, the sheet, the gap game's foot; `components/songs/useLineLike.ts`) puts the line in **Liked** (Songs → Reels), a library of
  its own for lines the learner simply loves, explained or not. The page (`app/(tabs)/songs/liked.tsx`) lists them, newest first; **Play** or a tap
  plays them as reels (`/reels?liked=1`): only those lines, no questions, round and round. Taken back with the same heart.
- **Saved lines** (bookmark icon) is for study: a line explained by a tap goes there (`useLineKeep.ts`; Undo in the toast) and is not liked by it, and a
  Like doesn't put a line there. Lines liked before the two were parted stay in Saved lines.
- `liked_lines` (`services/db/likedLines.ts`) is made on demand and in no sync, like the songs; every backup has it, and a restore only adds.
  A like names the song by its lyrics (`lrclib:<id>`), so it stays when the song gets another video.
- **Asked first:** finding or replacing a stored translation, the PC again, the AI again.

**Prepare songs** explains the songs the learner ticks. All of it, the spending limit and the key:
[ai-explanations.md](ai-explanations.md). A line saved from a song is stored without the song's English, which stays device-local (14); Saved lines
looks it up in the library when it shows the line (`services/db/savedLineEnglish.ts`).

## 20. The learner's own videos behind the songs (26 Dec 2026)

Asked for by the learner: a hidden place to change what plays behind a song in Reels, their own videos from Photos included,
"as easy as possible: I just upload the video and at most tune something".

**Where.** Settings → hold **Problem log**. *Reel videos* lists the songs by album, what each has and the space it all takes; a song's page has
one filled button, **Add video**, which opens Photos: choosing the video is the whole job. Its sheet then shows a small phone
screen with the video where Reels puts it (`ClipPreview.tsx`, the same frame and the same players), and the one thing to tune: **Whole
picture** or **Fill screen**. **YouTube link** adds one from YouTube, asked over oEmbed first (is it there, may it play in apps, its shape).
**App's clips** lists the fancams of 11.9 with a switch each.

**What plays.** A song with videos of the learner's plays only those, any artist, also over a music video, in turns when there are
several (`assignOwn`). They are always silent: the song's sound stays the reels' own YouTube player. Without one it is as before, minus the app's clips
turned off (`hidden_clips`). A file that breaks gives way to the next (`workingOwn`); files play on when YouTube fails. With none left
the card shows the song's own video or its cover.

**Size on the screen** (`clipFrame`). The whole picture in its own shape, never cut or stretched: up to 4:5 wide it stands at the top, like a
fancam; squarer or wider it stands where a music video does, over the blurred cover. Fill screen cuts the sides, only when chosen.

**Size on the phone.** iOS makes the picked video 1080p HEVC at most (a 4K original takes several times the space and looks the same here); the
picker's own copies are cleared afterwards. *Free up space* deletes the file and keeps the video's place on the song; *Choose it again* puts it back.

**What is kept, and where.**
- `song_clips` and `hidden_clips` (`services/db/songClips.ts`), made on demand. A video belongs to the song's LRCLIB id, so a song removed and added again has it back.
- The files are in the app's documents folder (`reel-videos`), by name only, since iOS moves the folder with an update. iOS never clears it.
  The row is written before the file and deleted after it: an interruption leaves a video "Not on this phone", never a lost file.
- Every backup and safety copy holds both tables, without the files; a restore only adds; neither is ever in a sync (`backupFormat.ts`).
- YouTube's videos are never saved: its terms don't allow it. So offline there is a picture, but not the song.

`expo-video` plays the files (`OwnClipLayer.tsx`), only in the installed app; muted and `mixWithOthers`, so it never takes the sound from the song.
Pinned by `songClips.integration.test.js`, `footage.test.ts`, `reelVideos.test.tsx`, `ownClipLayer.test.tsx` and "Reels with the learner's own videos" in
`reelsScreen.test.tsx`. Sound beside a playing file can only be heard on the phone.

## Translation review and learner edits

In a Reels lyric breakdown, use **Edit** to write your own English or **Translation options** to check it. A mismatch offers **Compare wording**. The explanation is a separate reading aid. A suggestion changes nothing until you accept it or save an edit. **Keep current** dismisses that comparison. **Undo** restores the previous local choice, and **Use current source** follows the English currently available for the song. Changing a source does not overwrite your edits.

From the Library, open a song's Translation panel and choose **Review translations**. The list shows the Japanese, English, repeated occurrences and review counts. You can compare existing suggestions offline without an API key. A paid batch needs confirmation. Pause takes effect between requests. Reopening the list uses completed reviews and estimates the remaining work again. No automatic correction is enabled.

A choice belongs to a phrase in a specific LRCLIB source and lyric revision. Matching repeats may share analysis, but you choose whether to edit multiple occurrences. The key uses raw line positions, including positions skipped by the reader. A change to timing alone keeps the choice. Different lyrics, a changed phrase boundary or a different song never get a guessed correction. If you delete a song and later reimport the same source and lyrics, matching choices can reappear.

Linked lesson examples and unambiguously matched saved song lines can display the choice. A saved line's own English takes precedence. The original source is still used for learning evidence, question eligibility and gloss fitting. The review controls and edits are excluded from quiz and Remember cards, even after answering. See [AI help](ai-explanations.md) for what leaves the device and [sync](sync.md) for backup compatibility.
