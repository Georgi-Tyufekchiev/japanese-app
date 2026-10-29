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
| S5 | **Song Japanese in the breakdown** (Q4 songs, on `main`, ships to KanjiApp): sung readings from bracketed lyrics (運命[さだめ]), the ～ぬ negative, ゆく; the card's "songs read kanji freely" note. Pin cases in `breakdown.integration.test.js`; `npm run breakdown:eval` not worse. | Sonnet 5.5, high |
| S6 | **Local AI** (Q6, engine and model from spike S6): translation, meaning, ✦ Explain, cached and consistent; Prepare this song. Optional, on the PC only, free (no paid or cloud service). | Opus 5.5, high |

Releases: Onigi Reader 0.3 (S1–S4), 0.4 (S6); KanjiApp 2.4 (S5 and the `savedLineUrl` case).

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

### By hand (the learner)

The tablet checks (spike S2: pen detection, pressure, press-and-hold menu, fonts), data after a full browser
restart, the overlay on real videos, installing each IPA.

## 2. Waves: what can run at the same time

Tracks in one wave touch different files, so each can be its own session.

| Wave | Sessions side by side | Starts when |
|---|---|---|
| 1 | G (garden 4–9) · S1 then S2 · S5 (on `main`) · H1 (a doc only) · L1 | now |
| 2 | S3 + S4 (one session, or two once S3 has set the adapter's shape) · S6 · H2 · D practice sheet · D stats | S2 done; H2 also needs garden step 6 (the slots) |
| 3 | L2 · D daily puzzles · V | wave 2's songs and shop merged |

Never at the same time: two sessions on one track; two sessions changing Study's navigation
(`reader/src/study/`) or the manifest (`reader/wxt.config.ts`): merge one, then start the other.

## 3. Releases at a glance

| Release | Contents |
|---|---|
| KanjiApp 2.3.0 | v11 backups (saved lines): L1, now |
| KanjiApp 2.4 | S5 song breakdown, the Apple Music saved-line link, anything else merged on `main` in waves 1–2 |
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

## 6. Your checklist: starting each session (the learner)

Written 29 October 2026. Do these in order; each session then starts without questions. Terminals are PowerShell
(Windows Terminal, one tab per session, named after the track). Claude Code runs in the folder you start it in.

### 6.1 Once, before the first parallel session

1. **Clean tree**: in `C:\japanese-app` run `git status`; it must say clean on `reader`. Commit or restore the stray
   `docs/4beb3c0e-….png` (pc-garden.md §11) so no session trips over it. Same in `C:\japanese-app-main` on `main`.
2. **Permissions**: sessions run tests, git and `npm`, and ask for each. Either run `/fewer-permission-prompts` once
   per worktree (it adds a read-only allowlist to `.claude/settings.json`), or allow these by hand when asked:
   `npm *`, `npx *`, `node *`, `git status|diff|log|add|commit|rebase|merge|worktree *`. Never allow `git push`,
   `git reset --hard`, `git branch -D` or `rm -rf` globally; approve those one at a time.
3. **Auto-memory carries over** (same project path family), so the token rules and "commit directly on main" are
   known; track branches are the stated exception.
4. **Logins you need on hand**: Apple Music in Chrome (S1/S3), a YouTube video with Japanese captions, GitHub (IPA
   build, L1). Claude never types passwords: log in yourself in the Chrome it drives, then say "logged in".

### 6.2 A new track's worktree (do this before starting its session)

Replace `<track>` (`songs`, `shop`, `link`, `practice`, `stats` …) and the base (`reader` for anything in
`reader/`; `main` for S5 and L). From `C:\japanese-app`:

```powershell
git worktree add ..\ja-<track> -b <track> reader      # or: … -b <track> main
cd ..\ja-<track>
npm install
npm --prefix reader install
Copy-Item ..\japanese-app\assets\dict.db assets\dict.db
Copy-Item ..\japanese-app\assets\dict-version.json assets\dict-version.json
npm run reader:typecheck                               # sanity: should pass (one known /offscreen.html error in background.ts is fine)
```

Skip the last two `Copy-Item` lines only if the folder already has `assets\dict.db`. Do not run `npm run db:build`
unless a session says the dictionary changed (it downloads for a while). Garden (G) needs no new worktree: it keeps
`C:\japanese-app`.

### 6.3 Start the session

In the worktree's folder:

```powershell
claude
```

Then set the model and effort from the table below (`/model`, `/effort`), and paste the opening message:

> Track <X>, step <n>. Read docs/work-plan.md for the track and its handoff; work in this folder; follow the token rules.

| Session | Folder | Model · effort | Extra for you |
|---|---|---|---|
| G, garden 5 (Tama), 6 (pond, hill) | `C:\japanese-app` | Sonnet 5.5 · high | none |
| G, garden 7 (life) | same | Sonnet 5.5 · high | none |
| G, garden 8, 9 (road, sound, e2e) | same | Sonnet 5.5 · medium | none |
| S1 spike Apple Music | `ja-songs` | Opus 5.5 · high | Chrome with the extension loaded (`reader/.output/chrome-mv3`, `chrome://extensions` → Load unpacked), Apple Music open and logged in, a song playing with lyrics. Run `npm --prefix reader run build` first. |
| S2 lyrics core | `ja-songs` | Sonnet 5.5 · high | after S1's §4.6.1 is merged |
| S3, S4 Apple adapter, YouTube songs | `ja-songs` | Sonnet 5.5 · high / medium | one real Apple Music song and one YouTube music video to test (§5) |
| S5 song breakdown | `ja-songbreakdown`, base `main` | Sonnet 5.5 · high | run `npm run breakdown:eval` yourself or let it; needs `assets/dict.db` |
| S6 local AI | `ja-ai` | Opus 5.5 · high | spike first; the PC's GPU/RAM decides the model; free tools only |
| H1 shop design | `ja-shop` | Opus 5.5 · medium | a doc only; answer its questions about prices |
| H2 shop build | `ja-shop` | Sonnet 5.5 · high | after garden step 6 is merged |
| L1 build IPA 2.3.0 | none (GitHub) | Haiku 5.5 · low | GitHub → Actions → "ios-unsigned-ipa" → Run workflow; download the IPA, sign and install with SideStore (docs/ios-sideload.md), then merge a v11 backup from the reader's Data section on the phone |
| L2 Wi-Fi link | `ja-link`, base `main` | Opus 5.5 · high | an iPhone with the installed app (not Expo Go) on the same Wi-Fi |
| D practice sheet, stats | `ja-practice`, `ja-stats` | Sonnet 5.5 · medium | a pen/tablet for the practice sheet check |
| D daily puzzles generators | `ja-daily` | Opus 5.5 · high | after H2 for the coin hook |
| V Netflix / Crunchyroll / any page | `ja-<name>` | see §1 | accounts logged in in Chrome |

Use two sessions at once only if they are in the same wave (§2) and in different folders.

### 6.4 During a session

- If a session reports the context near 500k, tell it to write its handoff (pc-garden.md §11 or the track's place,
  §4) and `/clear`, then restart with the opening message above.
- When a step needs your hands (tablet, real videos, installing an IPA) it will say so; do it, report back.
- Reload the extension after a build: `chrome://extensions` → reload Onigi Reader; check the e2e screenshots in
  `reader\.e2e\` if a session says a visual check passed.

### 6.5 Finishing a step (the session does it; you check)

Ask the session: "Rebase on reader, run the §5 checks, and tell me the result." Only if all are green, merge from
the main folder (it must be clean):

```powershell
cd C:\japanese-app                       # on reader
git merge --ff-only <track>              # fast-forward; if it refuses, the track must rebase first
```

Shared code goes the other way: finish it in `C:\japanese-app-main` on `main`, commit, then in `C:\japanese-app`
run `git merge main`. When a track is completely done: `git worktree remove ..\ja-<track>` and
`git branch -d <track>`.

### 6.6 Releases

- **Onigi Reader**: bump `reader/package.json` (Haiku 5.5, low), `npm --prefix reader run build`, load
  `reader/.output/chrome-mv3` as unpacked, run `npm run e2e`.
- **KanjiApp**: bump `app.json` and `package.json` together on `main`, run the three root checks, run the
  `ios-unsigned-ipa.yml` workflow on GitHub, sideload with SideStore (3 app slots: app + widget + SideStore).

### 6.7 Suggested order for this week and next

1. Now: tidy the tree (6.1), do **L1** (30 minutes, mostly waiting on the build).
2. Open `ja-songs` and run **S1** (Opus, high) while **G step 5** runs in `C:\japanese-app`.
3. **H1** (Opus, medium) in `ja-shop` whenever you want to decide prices; it is only a document.
4. Wave 2 after S2 and garden step 6 are merged (§2).
