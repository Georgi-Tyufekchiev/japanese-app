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

### S — Songs (Phase 4), Apple Music first

Apple Music hands over its own time-synced lyrics, so it comes first; YouTube + LRCLIB reuse the same core.

| Step | What | Model / effort |
|---|---|---|
| S1 | **Spike S-AM** (scratchpad code, results written into pc-reader.md as a new §4.6.1 and an adapter row in §6.6): can a MAIN-world fetch hook read the web player's synced lyrics (amp-api `…/songs/{id}/syncedLyrics` or `lyrics`, TTML), as the YouTube adapter reads captions? Does `MusicKit.getInstance()` give now-playing (title, artist, duration, id), `currentPlaybackTime` and seeking? Does the TTML carry word or syllable timings? Where does a panel fit (over Apple's lyrics pane, or beside)? Fallback: Apple's lyrics DOM. | Opus 5.5, high |
| S2 | **Lyrics core**, any source, `reader/src/lyrics/`: a `LyricLine { start, end, text, words? }` model, TTML and LRC parsers with tests, the layout of pc-reader 4.6 (current line large, sung lines dimmed, click a line to seek, furigana, underlines, the popup, comprehension %, New words in this song with Save to…). Reuse the per-track breakdown and cache (`reader/src/subtitles/`) and the overlay's words and popup (`reader/src/overlay/`). | Sonnet 5.5, high |
| S3 | **Apple Music adapter** `reader/src/sites/applemusic/`: music.apple.com added to the manifest's matches and host permissions only (pc-reader 10.1); saved lines with `source_kind` 'song' and a link back to the song (an Apple Music case in `savedLineUrl`, on `main`, merged into `reader`); LRCLIB when Apple has no synced lyrics. | Sonnet 5.5, high |
| S4 | **YouTube songs**: song detection, LRCLIB search with the learner's correction remembered per video, `.lrc` drop, offset tools, full-screen lyrics. | Sonnet 5.5, medium |
| S5 | ~~**Song Japanese in the breakdown**~~ (done 2 November 2026, in KanjiApp 2.7.0; see Progress, S5) (Q4 songs, on `main`): sung readings from bracketed lyrics (運命[さだめ]), the ～ぬ negative, ゆく; the card's "songs read kanji freely" note. Pin cases in `breakdown.integration.test.js`; `npm run breakdown:eval` not worse. | Sonnet 5.5, high |
| S6 | **Local AI** (Q6, engine and model from spike S6): translation, meaning, ✦ Explain, cached and consistent; Prepare this song. Optional, on the PC only, free (no paid or cloud service). | Opus 5.5, high |

Releases: Onigi Reader 0.3 (S1–S4), 0.4 (S6); KanjiApp 2.7.0 (S5; the `savedLineUrl` case comes with S3).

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
| H1 | **Design, `docs/pc-shop.md`**: a stall by the garden gate (土産屋), drawn in the garden's ink style; item catalogue, prices, preview before buying, where items go. Decisions already made are listed below. | Opus 5.5, medium |
| H2 | **Build**: the shop screen, a coin badge in Study's header, buy with undo, the render hooks (garden slots, the veranda, Study's tokens), e2e path. | Sonnet 5.5, high |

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

### L — the link with KanjiApp (Phase 7)

| Step | What | Model / effort |
|---|---|---|
| L1 | Build and install the KanjiApp **2.3.0** IPA (`app.json` is already 2.3.0: run `ios-unsigned-ipa.yml`, sideload by hand), then merge a v11 backup from Onigi Reader on the phone. | Haiku 5.5, low |
| L2 | **Stage B, home Wi-Fi** (pc-reader 5.4, 10.4): the WebSocket listener in `modules/kanji-sync`, pairing, the handshake and encryption, the secret in the Keychain, the reader's connect loop, the security tests. | Opus 5.5, high |

Releases: KanjiApp 2.3.0 (L1, now), KanjiApp 2.5 + Onigi Reader 0.5 (L2).

### D — Study's leftovers

| What | Model / effort |
|---|---|
| The practice sheet for the pen (pc-reader 4.9; reuse `utils/practiceSheet.ts`, `reader/src/ink/`) | Sonnet 5.5, medium |
| Stats (pc-reader 4.10, a daily snapshot table on the PC) | Sonnet 5.5, medium |
| Daily puzzles (`docs/daily-games.md` §10, `daily_results` synced, the teahouse; coins hook into H): the generators (hive, crossword) | Opus 5.5, high |
| … the game screens, one per session | Sonnet 5.5, medium |

Release: Onigi Reader 0.5 (KanjiApp 2.5 carries `daily_results` in its backups).

### V — more sources and the rest

| What | Model / effort |
|---|---|
| Netflix (Phase 5): spike S4, then the adapter | Opus 5.5 high, then Sonnet 5.5 high |
| Crunchyroll + Jimaku + local video (Phase 6, spikes S5, S7) | Sonnet 5.5, high |
| Any page and the text reader (Phase 9) | Sonnet 5.5, medium |
| Phase 10 (pc-reader 12), as listed there | per item |

Release: Onigi Reader 0.6 and on.

### P — the phone's reviews (on `main`)

From `docs/roadmap.md` "Next for the phone app". Release: KanjiApp 2.4.

| Step | What | Model / effort |
|---|---|---|
| P1 | **Bug**: the practice sheet opened during a review (introduction step → Practice sheet) sometimes comes up empty and must be closed and reopened. Reproduce, find the cause, fix, add a test where it can be pinned. | Sonnet 5.5, high |
| P2 | **English → Japanese** in list word reviews (a direction choice in `app/drills/words.tsx`), and check the flashcards' production cards cover the rest. | Sonnet 5.5, medium |
| P3 | **Mixed review over any lists**: several lists, each with its own word count, plus the kanji cards (`getMixedFlashcards`, `MixSheet`, the `mix` setting; keep old settings working). | Sonnet 5.5, high |

### By hand (the learner)

The tablet checks (spike S2: pen detection, pressure, press-and-hold menu, fonts), data after a full browser
restart, the overlay on real videos, installing each IPA.

## 2. Waves: what can run at the same time

Tracks in one wave touch different files, so each can be its own session.

| Wave | Sessions side by side | Starts when |
|---|---|---|
| 1 | G (garden 4–9) · S1 then S2 · ~~S5~~ (done) · P (on `main`) · H1 (a doc only) · L1 | now |
| 2 | S3 + S4 (one session, or two once S3 has set the adapter's shape) · S6 · H2 · D practice sheet · D stats | S2 done; H2 also needs garden step 6 (the slots) |
| 3 | L2 · D daily puzzles · V | wave 2's songs and shop merged |

Never at the same time: two sessions on one track; two sessions changing Study's navigation
(`reader/src/study/`) or the manifest (`reader/wxt.config.ts`): merge one, then start the other.

## 3. Releases at a glance

| Release | Contents |
|---|---|
| KanjiApp 2.3.0 | v11 backups (saved lines): L1, now |
| KanjiApp 2.4 | P review fixes (the empty practice sheet, English → Japanese, mixed review over any lists), S5 song breakdown, the Apple Music saved-line link, anything else merged on `main` in waves 1–2 |
| KanjiApp 2.5 | L2 the Wi-Fi link, `daily_results` |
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
