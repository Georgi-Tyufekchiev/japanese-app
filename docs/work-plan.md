# Work plan: what is left, and how to run it in parallel sessions

Written 29 October 2026. The entry point for every new Claude session: pick a track, read its row and its handoff,
work in its own worktree. The PC garden keeps its own detailed plan (`docs/pc-garden.md` §11); everything else
left is here (from `docs/pc-reader.md` 16.7 and Phases 4–10), plus two new ideas: **Apple Music lyrics** and a
**PC-only shop**.

The learner's choices (29 October 2026): order Garden → Songs → Shop → phone link → the rest; the learner has an
Apple Music subscription; the shop sells all four kinds of items below; shop purchases stay on the PC.

Models: **Opus 5.5** for spikes, design docs, security and AI work; **Sonnet 5.5** for building to a written
design; **Haiku 5.5** for version bumps and doc lines.

## 1. Tracks

Each track is one line of work for one session at a time; its steps go in order.

### G — the PC garden

`docs/pc-garden.md` §11, steps 4–9, as written there (Sonnet 5.5, medium/high per step). Release: Onigi Reader 0.2.

**Progress (1 November 2026): steps 4–9 are built** on the `reader` branch (watering, veranda and Tama, pond and hill, life, postcards, gifts, sound and Ctrl+K), plus a backdrop pass (a long house behind the beds).
The sideways road was replaced on 1-3 November by the painted **Journey map** and a two-page **stamp book**, with the arrival frame on the
postcards (`docs/pc-garden-journey.md`, J0-J5 built; the learner has still to look at the book and the stamp). What is left is by hand: look at
it in Chrome by day, on a long journey and on a rainy or windy day, listen to the sound, and measure a full garden on the tablet (the
lists are at the end of each step's notes in pc-garden.md §11). Then bump the version and release 0.2.

### S — Songs (Phase 4), Apple Music first

Apple Music hands over its own time-synced lyrics, so it comes first; YouTube + LRCLIB reuse the same core.

| Step | What | Model / effort |
|---|---|---|
| S1 | **Spike S-AM** (scratchpad code, results written into pc-reader.md as a new §4.6.1 and an adapter row in §6.6): can a MAIN-world fetch hook read the web player's synced lyrics (amp-api `…/songs/{id}/syncedLyrics` or `lyrics`, TTML), as the YouTube adapter reads captions? Does `MusicKit.getInstance()` give now-playing (title, artist, duration, id), `currentPlaybackTime` and seeking? Does the TTML carry word or syllable timings? Where does a panel fit (over Apple's lyrics pane, or beside)? Fallback: Apple's lyrics DOM. | Opus 5.5, high |
| S2 | **Lyrics core**, any source, `reader/src/lyrics/`: a `LyricLine { start, end, text, words? }` model, TTML and LRC parsers with tests, the layout of pc-reader 4.6 (current line large, sung lines dimmed, click a line to seek, furigana, underlines, the popup, comprehension %, New words in this song with Save to…). Reuse the per-track breakdown and cache (`reader/src/subtitles/`) and the overlay's words and popup (`reader/src/overlay/`). | Sonnet 5.5, high |
| S3 | **Apple Music adapter** `reader/src/sites/applemusic/`: music.apple.com added to the manifest's matches and host permissions only (pc-reader 10.1); saved lines with `source_kind` 'song' and a link back to the song (an Apple Music case in `savedLineUrl`, on `main`, merged into `reader`); LRCLIB when Apple has no synced lyrics. | Sonnet 5.5, high |
| S4 | **YouTube songs**: song detection, LRCLIB search with the learner's correction remembered per video, `.lrc` drop, offset tools, full-screen lyrics. | Sonnet 5.5, medium |
| S5 | ~~**Song Japanese in the breakdown**~~ (done 2 November 2026, in KanjiApp 2.7.0; see Progress, S5) (Q4 songs, on `main`): sung readings from bracketed lyrics (運命[さだめ]), the ～ぬ negative, ゆく; the card's "songs read kanji freely" note. Pin cases in `breakdown.integration.test.js`; `npm run breakdown:eval` not worse. | Sonnet 5.5, high |
| S6 | ~~**Local AI**~~ (done 2 November 2026; see Progress, S6) (Q6, engine and model from spike S6): the translation of lines without English, cached and consistent; Prepare this song later. Optional, on the PC only, free (no paid or cloud service). | Opus 5.5, high |

Releases: Onigi Reader 0.3 (S1–S4), 0.4 (S6); KanjiApp 2.7.0 (S5; the `savedLineUrl` case comes with S3).

**Progress, S6 (2 November 2026): built** on `reader` after four spike runs (pc-reader.md section 13, "Still open" 1;
files in `docs/spikes/s6/`). The AI only translates: a natural English line, marked ✦, on the card of a line without
English, made once and kept (`reader/src/ai/`; 6.9 Q6). Gemma 4 26B A4B by default (1.7 s a line, partly on the
processor), Gemma 4 E4B as the light option; off by default, in Study → Settings → Translation by AI · this PC. The
meaning comes from code (the card's `points`). In Ollama: gemma4:26b and gemma4:e4b only. To do by hand: set
`OLLAMA_ORIGINS` to the extension's origin (shown in Settings) and restart Ollama. Prepare this song is built (the lyrics panel's ✦ button), and the AI's English on saved lines (KanjiApp 2.10.0,
`translation_by`). Not yet: showing which Japanese became which English, if real use
shows it's needed.

**Progress, S1–S4 (2 November 2026): merged** into `reader`, with the later song fixes (the G key for lyrics, lyrics beside a video that has its own captions, a 16 s wait for caption tracks); still not seen on music.apple.com / youtube.com by the learner (pc-reader.md 4.6.2, "To check in Chrome").

**Progress, S5 (2 November 2026): done, in KanjiApp 2.7.0.** Readings in brackets (運命[さだめ], 行[ゆ]く, 本気[マジ]) leave the text and
become hints (`utils/readingHints.ts`: `extractBracketReadings`, `applyReadingHints`; only kana counts as a reading,
and a hint may cover just the kanji of a longer piece). A hint that differs from the dictionary is kept on the piece
(`sung`) and the card notes it: "Sung reading: … (usually …)" for song lines, "Read … here" elsewhere;
`sentenceCards(pieces, { song: true })` adds the "songs read kanji freely" note when the line gives no reading. ～ぬ
(せぬ, こぬ) is a deinflection rule with a grammar pattern, ゆく forms are pinned, and one-kana verb + ぬ never beats
いぬ / きぬ. `breakdown:eval` before/after: recall 91.5 → 91.6, precision 82.5 → 82.6, every word found 54.3 → 54.4.
On `reader`: `hints.ts` re-exports the shared function, lyrics keep their `[…]` readings, `clean.ts` takes 本気(マジ), and
the lyrics panel's ⓘ card passes `song`. Known small gap: bracket syntax typed into Study's Breakdown keeps the
brackets in the stored text, so the recent chip doesn't highlight.

### H — the shop (PC only)

| Step | What | Model / effort |
|---|---|---|
| H1 | ~~**Design, `docs/pc-shop.md`**~~ (done 1 November 2026; handoff in pc-shop.md 11): a stall by the garden gate (土産屋), drawn in the garden's ink style; item catalogue, prices, preview before buying, where items go. Decisions already made are listed below. | Opus 5.5, medium |
| H2 | ~~**Build**~~ (done, merged into `reader`, per the learner 2 November 2026): the shop screen, a coin badge in Study's header, buy with undo, the render hooks (garden slots, the veranda, Study's tokens), e2e path. | Sonnet 5.5, high |

Decided for H1:

- **Coins are derived, never stored**: a pure function (`reader/src/shop/coins.ts`, with tests) over synced data:
  reviews, practice at a lower rate, dailies solved, saved lines, words newly known. A **daily cap** so grinding
  practice or marking words known doesn't print coins. The same history gives the same coins.
- **Purchases stay on the PC**: `chrome.storage.local`, key `shop` (owned items, placements, the chosen theme), plus
  "Download / load the shop file" in Data so a PC reset doesn't lose them. Never in user.db: backups, merge and the
  phone are untouched. Balance = coins earned − coins spent.
- **Catalogue**: garden decorations (lanterns, a bridge over the pond, stones, rare koi, plants; on fixed slots of
  the garden scroll), Tama & Yuki items (scarf, hat, a new basket, toys on the veranda), Study themes (paper and ink
  palettes as token sets, a brush cursor, paper textures for the pen canvas), unlocks (alternate print series as
  postcard styles, sound packs).
- **The journey stays the same on both apps** (pc-reader 4.11): nothing bought may change roads, legs, stations or
  postcards earned, only how they look on the PC. No real money, ever.

Release: Onigi Reader 0.4.

**Progress (2 November 2026): H2 done** and merged; the release checklist is pc-shop.md section 11.

### L — the link with KanjiApp (Phase 7)

| Step | What | Model / effort |
|---|---|---|
| L1 | Build and install the KanjiApp **2.3.0** IPA (`app.json` is already 2.3.0: run `ios-unsigned-ipa.yml`, sideload by hand), then merge a v11 backup from Onigi Reader on the phone. | Haiku 5.5, low |
| L2 | **Stage B, home Wi-Fi** (pc-reader 5.4, 10.4): the WebSocket listener in `modules/kanji-sync`, pairing, the handshake and encryption, the secret in the Keychain, the reader's connect loop, the security tests. | Opus 5.5, high |

Releases: KanjiApp 2.3.0 (L1, now), KanjiApp 2.5 + Onigi Reader 0.5 (L2).

**Progress, L2 (2 November 2026): built** (pc-reader.md 5.4, 10.4). No pairing or encryption since 2.10.1 (the
learner's choice); Swift only moves bytes. Tested in Jest and Vitest and by the e2e against a fake phone on the LAN.
Left, by hand: run the IPA workflow (the Swift listener has never been compiled), then turn on Settings → Onigi
Reader on the phone, type its address into Data → Link with KanjiApp, and check both "Done when" items
of Phase 7. Bump the version for that build.

### D — Study's leftovers

| What | Model / effort |
|---|---|
| The practice sheet for the pen (pc-reader 4.9; reuse `utils/practiceSheet.ts`, `reader/src/ink/`) | Sonnet 5.5, medium |
| Stats (pc-reader 4.10, a daily snapshot table on the PC) | Sonnet 5.5, medium |
| Daily puzzles: steps D2–D9 in `docs/daily-games.md` §10 | see there |

**Progress (2 November 2026)**: the practice sheet and Stats are done and merged (Stats got coverage, schedule calibration and time/workload sections the same day, pc-reader 4.10; shared code on `main`).

**Daily puzzles (planned 3 November 2026, not started; the learner says when).** The steps are in
`docs/daily-games.md` §10, one session each (`.\scripts\session.ps1 <key>` opens it with this model and effort):

| Step | What | Model · effort | Key |
|---|---|---|---|
| D2 ✔ | Shared data on `main` (`daily_results`, backup v14, merge; KanjiApp 2.12.0), alongside D3 | Sonnet 5.5 · high | `d2` |
| D3 ✔ | Generators part 1: Wadō, Hive, the preview (the coins change is already in, with D2); Hive allows okurigana (daily-games.md 3.3) | Opus 5.5 · high | `d3` |
| D4 (built) | Generators part 2: Nakama, Chintō (built 4 November 2026); the learner reads a month of previews (`npm run daily:preview -- <game> <level> 30`) before D5 | Opus 5.5 · high | `d4` |
| D5 ✔ | The Daily view, Wadō and Hive screens, the word list, sharing | Sonnet 5.5 · high | `d5` |
| D6 ✔ | Nakama and Chintō screens (Onigi Reader 0.5) | Sonnet 5.5 · medium | `d6` |
| D7a ✔ | The treats data (18 checked 名物, tea and 団子 elsewhere), the sprite list and prompts (`docs/teahouse-art.md`) | Opus 5.5 · medium | `d7a` |
| D7b ✔ | The teahouse in the garden (tray, stamp-book cells, map mark) | Sonnet 5.5 · medium | `d7b` |
| D8 (built) | Crossword: templates, precompute, preview (built 4 November 2026; the learner reads the previews before D8s) | Opus 5.5 · high | `d8` |
| D8s ✔ | … its screen | Sonnet 5.5 · medium | `d8s` |
| D9 | Narabekae: generator and checker, preview | Opus 5.5 · high | `d9` |
| D9s | … its screen | Sonnet 5.5 · medium | `d9s` |

The games are on the PC first. The phone may get the crossword later (daily-games.md §12: the rules and play
reducers stay pure in `utils/daily/`, so a phone screen only needs a new view).

Release: Onigi Reader 0.5 (KanjiApp 2.12.0 carries `daily_results` in its backups).

### V — more sources and the rest

| What | Model / effort |
|---|---|
| Netflix (Phase 5): spike S4, then the adapter | Opus 5.5 high, then Sonnet 5.5 high |
| Crunchyroll + Jimaku + local video (Phase 6, spikes S5, S7) | Sonnet 5.5, high |
| Any page and the text reader (Phase 9) | Sonnet 5.5, medium |
| Phase 10 (pc-reader 12), as listed there | per item |

Release: Onigi Reader 0.6 and on.

**Progress, Netflix (2 November 2026): done** (Phase 5). Spike S4 (pc-reader.md 4.1.1, `docs/spikes/s4/`), then
the adapter (pc-reader.md 16.4.1): IMSC parser, ruby kept through cleaning, the overlay, 字 button, English line, saved
lines, Stats, and a transcript drawer; long transcripts on both sites now follow the video (Whole script on demand).
Seen working by the learner on an anime episode. Left by hand: the Netflix list in `docs/testing-checklist.md`
(a film, the next episode, an image-only track). Not planned: Netflix on the phone (iOS plays it only in Netflix's app).
Next in V: Crunchyroll + Jimaku + local video (Phase 6).

### P — the phone's reviews (on `main`)

From `docs/roadmap.md` "Next for the phone app". Release: KanjiApp 2.7.0.

| Step | What | Model / effort |
|---|---|---|
| P1 ✔ | **Bug**: the practice sheet opened during a review (introduction step → Practice sheet) sometimes comes up empty and must be closed and reopened. Reproduce, find the cause, fix, add a test where it can be pinned. | Sonnet 5.5, high |
| P2 ✔ | **English → Japanese** in list word reviews (a direction choice in `app/drills/words.tsx`), and check the flashcards' production cards cover the rest. | Sonnet 5.5, medium |
| P3 ✔ | **Mixed review over any lists**: several lists, each with its own word count, plus the kanji cards (`getMixedFlashcards`, `MixSheet`, the `mix` setting; keep old settings working). | Sonnet 5.5, high |

**Progress (2 November 2026)**: P1 is a defensive fix only (a missing kanji says so instead of spinning; the empty sheet could not be reproduced, so the learner confirms on the phone). P2 done ("English to Japanese" beside Meanings and Forms in a list's review; the flashcards' produce style already covers the card side). P3 done: Kanji, Verbs and Adjectives stay, and `extraLists` adds more lists, each with its own count and all its words (a word is asked once); the Reader has it too. KanjiApp 2.7.0.

**Progress (2 November 2026), English to Japanese cards** (asked for after P2; KanjiApp 2.8.0): a word's reading card, once it holds 7 days, gets a second card with its own FSRS memory (card kind `wordprod`, review mode `produce`, backup v12), a lower target (80%) and a daily share (25% of the reading reviews, at least 5); never the same day as the reading card; counted by the review limit; "Known needs English to Japanese" is a setting (off). Left out for now: mixed review, practice rounds, more-new, the optimizer (a separate parameter set at about 1,000 production reviews), a "read but not said" badge on the word page.

### R — the learning features teach better (shared parts on `main`)

From the review of 2 November 2026 (KanjiApp 2.5.0 fixed what it found). The data exists; these steps
connect it. R1–R6 and R7's pitch are shared code: on `main` first, then merged into `reader`. Release:
KanjiApp 2.6.

| Step | What | Model / effort |
|---|---|---|
| R1 ✔ | **Known words skip new cards in My words too** (`getFlashcardQueue`, the `word_states` filter the main deck has). | Sonnet 5.5, low |
| R2 ✔ | **Review a word in its saved line**: a `context` card style (`types/review.ts` `cardStyle`), in the rotation when the word has a saved line; front = the line with the word highlighted (`getCardExample`), phone `FlashcardContent.tsx` and Reader `CardFaces.tsx`. Also: the Reader's `cardDetails.ts` passes the word id, so its cards show saved lines. | Sonnet 5.5, high |
| R3 ✔ | **Examples you can almost read**: `getCardExample` picks the corpus sentence with the fewest other words not known or learning (`sentence_words` + `knowledgeSql`); the Reader marks lines with exactly one unknown word as good to save. | Sonnet 5.5, medium |
| R4 ✔ | **Cards that keep slipping** (lapses ≥ 6, derived, never stored; amber, target icon, never "leech"): after Again, the back shows the note to edit and the lookalikes (kanji) or same-reading words (word); a "Keeps slipping" entry beside Tricky kanji on both apps. | Sonnet 5.5, high |
| R5 ✔ | **Workload control**: `maxReviewsPerDay` (off by default) and fewer new cards while the due pile is large (`newWhenBacklog`), for flashcards and writing; "N more waiting" on Today and Review. | Sonnet 5.5, high |
| R6 ✔ | **Measured retention per kind** (writing, kanji cards, word cards; practice and same-day repeats left out) next to the target retention in Review settings, from 100 reviews. | Sonnet 5.5, medium |
| R7 ✔ | **Smaller**: pitch accent on word card backs (both apps); Reader: "Next words to learn" (unknown words ranked by how often they come up in your videos and songs, a capped tally in `chrome.storage.local`) and an `R` key that loops the current line for shadowing. | Sonnet 5.5, medium |
| R8 | **After S6**, AI that helps learning (PC, optional, cached, ✦ AI, never grades): a mnemonic for a slipping card or tricky kanji, saved only when accepted; example sentences the breakdown checks are readable; feedback on a sentence you write. Planned in detail once S6 is merged. | Opus 5.5, high |

**R8 in detail (planned 2 November 2026; nothing built yet).** The rule from S6 holds: the model *writes* (English, a
story, a sentence) and code *checks and explains*; it never grades, explains grammar or says a thing is right. All on
the PC in Onigi Reader, through the same background script, Ollama settings, per-input cache (`translationKey`-style
keys with a `PROMPT_VERSION`), off by default, only on a click, always marked ✦.

| Step | What | Model / effort |
|---|---|---|
| R8a ✔ | **Trial first** (done 2 November 2026: docs/spikes/r8/README.md; mnemonics no, example sentences yes, "reads as" yes with a filter) (spike, `docs/spikes/r8/`, like S6): the 26B model on ~30 cards that keep slipping or tricky kanji (mnemonics), ~30 words (example sentences) and ~20 sentences the learner wrote (back-translation); the learner reads the output and says which of the three are worth building. Mnemonics are creative text the S6 spike never measured, so this decides whether R8b is built at all. | Opus 5.5, high |
| R8b ✔ | **Example sentences the breakdown checks**: for a word, the model proposes a short sentence with it; code accepts it only if the breakdown tiles it, the target word is in it (by word id), every other word is known or learning except at most one new word (`knowledgeSql`; the i+1 rule of R3), and it is short. Up to three tries, else nothing. Shown ✦ on the word's card and page; "Keep" saves it as a saved line (`source_kind` 'text', `source_ref` `ai:<model>`, so it is never mistaken for a real video line; no schema change). Not kept = not stored (the cache holds it only). | Sonnet 5.5, high |
| R8c ✘ | ~~**Mnemonic for a slipping card or tricky kanji**: a two-sentence story from the kanji's parts and meaning, or the word's kanji and reading (from code: the component tree, `lookalikes`), on the Reader's "Keeps slipping" and "Tricky kanji" entries. Saved only on **Keep**, into the existing note (`kanji_notes` / `word_notes`, no schema change) as text starting "✦ ", which the learner can then edit; the phone shows it as any note. Never saved or shown on its own. | Sonnet 5.5, medium (only if R8a says yes)~~ Dropped after the trial: the stories invented parts and false look-alike differences. | — |
| R8d ✔ | **Check my sentence**, in Study: the learner writes Japanese; code breaks it down (unknown words, the sentence card as today), and the model says *in English what it reads as*, so the learner compares it with what they meant. No "correct / wrong", no corrections, no score, never logged as a review. | Sonnet 5.5, medium |

Order: R8a first (a few hours, the learner's judgement), then R8b and R8d (the safest: code-checked, or a plain
translation), then R8c if the mnemonics read well. No change on `main` for any of it: it all uses notes and saved lines
that exist. A new `PROMPT_VERSION` per feature, so changing a prompt makes every kept result anew.

**Progress (2 November 2026)**: R1–R7 done (KanjiApp 2.6.0 on `main`; the Reader parts on `reader`). S6 is merged (with Prepare this song and the AI's English on saved lines, KanjiApp 2.10.0). R8 is built (2 November 2026): R8a trial, R8b checked example sentences (Words pane), R8d "What it reads as" (Breakdown); R8c dropped. Not yet tried by the learner in Chrome.

### By hand (the learner)

The tablet checks (spike S2: pen detection, pressure, press-and-hold menu, fonts), data after a full browser
restart, the overlay on real videos, installing each IPA.

## 2. Waves: what can run at the same time

Tracks in one wave touch different files, so each can be its own session.

| Wave | Sessions side by side | Starts when |
|---|---|---|
| 1 | G (garden 4–9) · S1 then S2 · ~~S5~~ (done) · P (on `main`) · H1 (a doc only) · L1 | now |
| 2 | S3 + S4 (one session, or two once S3 has set the adapter's shape) · S6 · H2 · D practice sheet · D stats · R (on `main`, after P: both touch the flashcard queue) | S2 done; H2 also needs garden step 6 (the slots) |
| 3 | L2 · D daily puzzles · V | wave 2's songs and shop merged |

Never at the same time: two sessions on one track; two sessions changing Study's navigation
(`reader/src/study/`) or the manifest (`reader/wxt.config.ts`): merge one, then start the other.

## 3. Releases at a glance

| Release | Contents |
|---|---|
| KanjiApp 2.3.0 | v11 backups (saved lines): L1, now |
| KanjiApp 2.8.0 | English to Japanese cards (above), on top of 2.7.0's P steps |
| KanjiApp 2.7.0 | P review fixes (the empty practice sheet, English → Japanese, mixed review over any lists), S5 song breakdown, the Apple Music saved-line link, anything else merged on `main` in waves 1–2 |
| KanjiApp 2.5.0 | the learning-feature review fixes (2 November 2026): writing memory kept through sync, My words cards kept, known words skip new cards, local-day FSRS |
| KanjiApp 2.6.0 | track R's shared steps (R1–R6, pitch on cards), built 2 November 2026 |
| KanjiApp 2.7 | L2 the Wi-Fi link, `daily_results` |
| Onigi Reader 0.2 | the garden |
| Onigi Reader 0.3 | songs: Apple Music and YouTube |
| Onigi Reader 0.4 | the shop, the local AI |
| Onigi Reader 0.5 | the link, daily puzzles, stats, the practice sheet |
| Onigi Reader 0.6+ | Netflix, Crunchyroll and local video, any page |

Bump `reader/package.json` for each reader release, `app.json` + `package.json` for each KanjiApp build.

## 4. Running sessions in parallel

- **One worktree per session.** Today: `C:/japanese-app` is `reader`, `C:/japanese-app-main` is `main`. A track
  gets its own: `git worktree add ../ja-<track> -b <track> reader` (or `… main` for S5 and L). Two sessions in one
  folder see each other's half-done edits and failing tests. Each new worktree needs `npm install` (root and
  `reader/`) and `assets/dict.db` (copy it, or `npm run db:build`). Track branches are the one exception to
  "commit directly on main": they live only until merged.
- **Merge often, one at a time.** At the end of each step: rebase on `reader` (or `main`), run the checks (§5),
  fast-forward `reader`. Shared code goes to `main` first, then `main` is merged into `reader`.
- **Shared docs have one owner.** pc-reader.md's status table and §16, and CLAUDE.md item 19, are updated only while
  merging into `reader`. Each track keeps its progress and handoff in its own place: pc-garden.md §11, pc-shop.md,
  a "Progress" subsection in pc-reader.md 4.6 for songs, a "Progress" line under the track here for L, D and V.
- **Starting a session**: pick the model and effort from §1, then say: "Track <X>, step <n>. Read
  docs/work-plan.md for the track and its handoff; work in ../ja-<track>; follow the token rules."
- **Ending a session**: write the handoff (done, next, gotchas), commit, merge; `git worktree remove` when the
  track is finished.
- **Token rules**, every session: search before reading, at most 200 lines per read, short replies, say when the
  context reaches 500k.

## 5. Checks before every merge

- `npm test`, `npm run typecheck`, `npx expo lint --max-warnings 0`.
- `npm run reader:test`, `reader:typecheck`, `reader:lint`; in `reader/`: `npm run build`, then `npm run e2e`.
- Songs: one Apple Music song and one YouTube music video follow the music; `breakdown:eval` not worse.
- Shop: coin tests (caps; the same log gives the same coins), the shop file round-trip, backups unchanged by
  shop actions.

## 6. Your checklist: how to run the sessions (the learner)

Written 29 October 2026, rewritten the same day to be a walkthrough.

### 6.0 The idea in five lines

- **One session = one terminal tab running its own `claude`.** Sessions never share a chat. They share the git
  repository, so each needs **its own folder** (a "worktree") or they would overwrite each other's files.
- You start a session by opening a tab, going to its folder, typing `claude`, choosing the model, pasting one message.
- You can run **one** session (just do the steps for one tab) or several side by side; each tab is independent.
- A session ends with its work **committed on its own branch**. You (or that session) then merge it into `reader`.
- Ignore the rest of this file (tracks, waves) until needed; §6.2 says exactly what to open when.

### 6.0b The shortcut: two scripts do 6.2 and 6.3 for you

From any PowerShell tab in `C:\japanese-app`:

```powershell
.\scripts\session.ps1 -List        # the sessions and their model / effort
.\scripts\session.ps1 s1           # creates the worktree if needed (installs, dict.db), opens a new tab running claude
.\scripts\finish.ps1 s1            # rebase, all checks (with reader build + e2e), then the fast-forward merge
.\scripts\finish.ps1 s1 -Remove    # same, then removes the worktree and branch (the track is finished)
```

- Add `-DryRun` to either to see the steps without doing them.
- The table behind them is `scripts\sessions.psd1` (folder, branch, base, model, effort, opening message): change
  a model or add a step there.
- Model **and effort are passed per session** (`claude --model … --effort …`), so parallel sessions can differ;
  you do not need to match them. (`/effort` inside a session changes the saved default for *new* sessions.)
- Still by hand: the Chrome and tablet checks, GitHub's IPA build, SideStore, and approving permission prompts. If
  PowerShell refuses to run scripts: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.
- The manual steps below stay as the explanation of what the scripts do.

### 6.1 One-time setup (10 minutes, one tab, no Claude needed)

```powershell
cd C:\japanese-app
git status                      # must say "working tree clean"; if not, tell a Claude session to commit or restore
cd C:\japanese-app-main
git status                      # same
```

Permissions: the first time a session wants to run `npm` or `git` it asks you; choose "allow for this session/project".
Say no to anything with `push`, `reset --hard`, `branch -D` or `rm -rf`. Optional: type `/fewer-permission-prompts`
inside a session once and it adds the safe read-only ones for you.

### 6.2 This week, step by step

**Session A: the garden (Tama, step 5). Folder: `C:\japanese-app`. No setup needed.**

1. Open Windows Terminal, new tab.
2. Type these, one line at a time:
   ```powershell
   cd C:\japanese-app
   claude
   ```
3. Inside Claude type `/model` and choose **Sonnet 5.5**, then `/effort` and choose **high**.
4. Paste: `Track G, garden step 5. Read docs/work-plan.md and docs/pc-garden.md section 11; work in this folder; follow the token rules.`
5. Let it work. When it says done and the checks pass, it commits. Nothing to merge: this folder already is `reader`.

**Session B (optional, at the same time): the Apple Music spike (S1). Needs its own folder first.**

1. New terminal tab (leave Session A running).
2. Make the folder, once. Type these in order, waiting for each to finish (`npm install` takes a few minutes):
   ```powershell
   cd C:\japanese-app
   git worktree add ..\ja-songs -b songs reader
   cd ..\ja-songs
   npm install
   npm --prefix reader install
   Copy-Item ..\japanese-app\assets\dict.db assets\dict.db
   Copy-Item ..\japanese-app\assets\dict-version.json assets\dict-version.json
   ```
   (`..` means the folder next to `japanese-app`, so the new folder is `C:\ja-songs`.)
3. Get Chrome ready for the spike: open music.apple.com, log in, play a song that shows lyrics. Then
   `npm --prefix reader run build`, and in Chrome `chrome://extensions` → Developer mode → Load unpacked →
   `C:\ja-songs\reader\.output\chrome-mv3`.
4. Start Claude in that same tab:
   ```powershell
   claude
   ```
   `/model` → **Opus 5.5**, `/effort` → **high**.
5. Paste: `Track S, step S1. Read docs/work-plan.md for the track; work in this folder; follow the token rules.`
6. It will ask you to confirm things in Chrome (that lyrics are showing, etc.). Answer it. It writes its findings
   into `docs/pc-reader.md` and commits on branch `songs`.

**Session C (any time): the shop design (H1).** Same recipe as B with `git worktree add ..\ja-shop -b shop reader`
(the same installs and copies), **Opus 5.5 · medium**, message `Track H, step H1. Read docs/work-plan.md for the
track; work in this folder; follow the token rules.` It is a document only; it will ask you about prices.

**Not a Claude session: L1, the KanjiApp 2.3.0 phone build.** On github.com open the repo → Actions →
"ios-unsigned-ipa" → Run workflow. When it finishes, download the IPA, sign and install it with SideStore
(`docs/ios-sideload.md`), then on the phone merge a backup downloaded from the reader's Data section.

### 6.3 When a session finishes a step: merging

Do this only when the session says all checks passed (ask: "run the §5 checks and tell me the result"). Session A
skips this because it works directly on `reader`.

For a branch session (B, C and later ones), in **any new tab**:

```powershell
cd C:\japanese-app
git status                    # clean?
git merge --ff-only songs     # use the branch name: songs, shop, ...
```

If it says it cannot fast-forward, go back to that session and say: `Rebase on reader, re-run the checks.` then try
again. Never run two merges at the same moment.

When a whole track is finished: `git worktree remove ..\ja-songs` and `git branch -d songs`.

### 6.4 If something goes wrong

- **Context nearly full (a session says about 500k)**: tell it `write your handoff in the track's doc, commit`, close
  the tab, open a new one in the same folder, `claude`, choose the same model, paste the opening message again.
- **Tests fail for odd reasons or files change under you**: probably two sessions in one folder. Stop one and give it
  its own worktree (session B's steps).
- **Chrome does not show a change**: rebuild (`npm --prefix reader run build` in that folder) and press reload on
  Onigi Reader in `chrome://extensions`.

### 6.5 Later: model and folder for each other step

Same recipe as session B each time: new worktree (name and branch below), `claude`, `/model`, `/effort`, paste
`Track <X>, step <n>. Read docs/work-plan.md for the track and its handoff; work in this folder; follow the token rules.`

| Step | Folder / branch | Base | Model · effort | You also need |
|---|---|---|---|---|
| G 6 (pond, hill), 7 (life) | `C:\japanese-app` | (reader) | Sonnet 5.5 · high | none |
| G 8, 9 (road, sound, e2e) | `C:\japanese-app` | (reader) | Sonnet 5.5 · medium | none |
| S2 lyrics core | `ja-songs` / songs | reader | Sonnet 5.5 · high | S1 merged first |
| S3 Apple adapter, S4 YouTube songs | `ja-songs` | reader | Sonnet 5.5 · high / medium | an Apple Music song and a YouTube music video |
| S5 song breakdown | `ja-songbreakdown` / songbreakdown | **main** | Sonnet 5.5 · high | none |
| S6 local AI | `ja-ai` / ai | reader | Opus 5.5 · high | the model choice depends on your PC's GPU/RAM; free tools only |
| H2 shop build | `ja-shop` / shop | reader | Sonnet 5.5 · high | garden step 6 merged |
| L2 Wi-Fi link | `ja-link` / link | **main** | Opus 5.5 · high | iPhone with the installed app on the same Wi-Fi |
| D practice sheet / stats | `ja-practice`, `ja-stats` | reader | Sonnet 5.5 · medium | a pen or tablet for the practice sheet |

**Progress, D stats (branch `stats`)**: step 1 done. Daily snapshot of known words in `chrome.storage.local` key `stats` (`reader/src/stats/`, taken whenever Stats opens), Stats section (計, no Alt shortcut) with the known-words line plus lines saved and reviews per week. Step 2 done: snapshot at Study boot; the overlay (`reader/src/overlay/watchRecorder.ts`, started by the YouTube adapter) logs seconds played and the known-word share per video in `chrome.storage.local` key `watchLog` (`reader/src/stats/watchLog.ts`, 300 videos kept); Stats shows minutes per week and comprehension per show. Next: call `startWatchRecorder(ctx)` from every new site adapter (S3/S4, Netflix, Crunchyroll); skip ad time on YouTube; e2e on Chrome (watch a video, see minutes) is not yet run. Gotcha: `open.integration` 500-line timing test can flake under load. Not run: `npm run e2e` (needs Chrome).
| D daily puzzles D2–D9 | in place: `C:\japanese-app-main` (D2), `C:\japanese-app` (the rest) | main / reader | see daily-games.md §10 | `.\scripts\session.ps1 d2` … `d9` |
| V Netflix, Crunchyroll, any page | `ja-<name>` | reader | see §1 | accounts logged in in Chrome |

For a base of **main**, the first command is `git worktree add ..\ja-<name> -b <branch> main`; the `reader`
install line is only needed if it touches `reader/`. Code both apps use is finished on `main` first; then in
`C:\japanese-app` run `git merge main` to bring it into `reader`.

Two sessions at once are fine when they are in different folders and in the same wave (§2).

### 6.6 Releases

- **Onigi Reader**: a Haiku 5.5 · low session bumps `reader/package.json`; build and load it as in session B step 3;
  run `npm run e2e` in `reader/`.
- **KanjiApp**: bump `app.json` and `package.json` together on `main`, run the three root checks, run the GitHub
  workflow, sideload with SideStore (3 app slots: app + widget + SideStore).
