# Work plan: what is left

The entry point for every new Claude session: pick a step below and read its handoff. Rewritten 7 November 2026:
everything built up to then has been checked by the learner by hand (garden and journey, songs on Apple Music and
YouTube, the shop, the local AI and its R8 features, Netflix, the link with the phone, the tablet, data after a
browser restart, the KanjiApp 2.6–2.12 builds) and works. What remains is below.

Models: **Opus 5.5** for spikes, design docs, security and AI work; **Sonnet 5.5** for building to a written
design; **Haiku 5.5** for version bumps and doc lines. Sessions work in place (`C:\japanese-app` = `reader`,
`C:\japanese-app-main` = `main`); shared code goes on `main` first, then `git merge main` in `reader`.

## 1. Still to do

### D — daily puzzles (Onigi Reader 0.5)

D2–D8s are built (`docs/daily-games.md` §10). Left:

| Step | What | Model · effort | Key |
|---|---|---|---|
| D9 | Narabekae: generator, checker, preview (stage 1 built; stage 2 in progress: the pool yields about 1 puzzle in 5 days) | Opus 5.5 · high | `d9` |
| D9s | … its screen | Sonnet 5.5 · medium | `d9s` |

Later: the crossword on the phone (daily-games.md §12; the rules stay pure in `utils/daily/`).

### V — more sources (Onigi Reader 0.6+)

The plan, decisions and handoffs: **`docs/pc-sources.md`**. Reader only (`C:\japanese-app`, `reader`), one step after
another. The learner's order (8 November 2026): V2 → V3, V6 → V7, then V8–V10 and the spikes V11s–V13s, **V1 last**, then
V4 and V5 (they need V1). Prime Video and Disney+ are dropped.

| Step | What | Model · effort | Key |
|---|---|---|---|
| V2 ✔ | Subtitle files on every site (built 8 November 2026; not yet checked by hand, `docs/testing-checklist.md`) | Sonnet 5.5 · high | — |
| V3 ✔ | The local video player page (built 8 November 2026; checklist in `docs/testing-checklist.md`) | Sonnet 5.5 · high | — |
| V6 ✔ | Any page: Shift + hover and "Underline this page" (built 8 November 2026; checklist in `docs/testing-checklist.md`) | Sonnet 5.5 · high | — |
| V7 ✔ | The text reader (built 8 November 2026; checklist in `docs/testing-checklist.md`) | Sonnet 5.5 · medium | — |
| V8 ✔ | "Words I've looked up 3+ times" (built 8 November 2026) | Sonnet 5.5 · medium | — |
| V9 ✔ | MKV subtitles (built 8 November 2026) | Sonnet 5.5 · high | — |
| V10 ✔ | EPUB (built 8 November 2026; no fflate: V4 can reuse `reader/src/text/zip.ts`) | Sonnet 5.5 · medium | — |
| V11s | Spike: a names dictionary (JMnedict; may need `main` and a KanjiApp rebuild) | Opus 5.5 · high | `v11s` |
| V12s | Spike: audio clips of saved lines | Opus 5.5 · medium | `v12s` |
| V13s | Spike: a Firefox build | Opus 5.5 · medium | `v13s` |
| V1 | Spike S5: Crunchyroll + Jimaku, with the learner present (Chrome, a Crunchyroll login, a Jimaku key) | Opus 5.5 · high | `v1` |
| V4 | Jimaku + AniList client | Sonnet 5.5 · high | `v4` |
| V5 | The Crunchyroll adapter (Phase 6 done) | Sonnet 5.5 · high | `v5` |

Every new site adapter calls `startWatchRecorder(ctx)` so Stats counts its minutes.

### Phone, later (docs/roadmap.md)

Tama and Yuki in the Dynamic Island; onomatopoeia as a Words-tab kind; keigo when the course reaches N3. Left out of
the English → Japanese cards so far: production in mixed review, more-new, a "read but not said" badge, a separate
optimizer set (at about 1,000 production reviews). Recurring: optimize FSRS at about 1,000 reviews per kind.

## 2. Done (details in each doc)

- **G** garden and journey on the PC (`docs/pc-garden.md`, `docs/pc-garden-journey.md`).
- **T** the learner's TODO of 7 November 2026: English → Japanese practice round, Making questions, Connectors (`docs/track-t.md`; built, KanjiApp 2.13.0).
- **S** songs: Apple Music, YouTube + LRCLIB, song Japanese in the breakdown (2.7.0), local AI translation (pc-reader.md 4.6.2, 13).
- **H** the shop (`docs/pc-shop.md`).
- **L** the link with KanjiApp over home Wi-Fi (pc-reader.md 5.4, 10.4).
- **D** Study's practice sheet, Stats, daily puzzles D2–D8s.
- **V** Netflix (pc-reader.md 4.1.1, 16.4.1).
- **P** phone review fixes, English → Japanese in list reviews, mixed review over lists (2.7.0); English → Japanese cards (2.8.0).
- **R** learning features R1–R7 (2.6.0); R8 AI: checked example sentences and "What it reads as" (R8c mnemonics dropped after the trial, `docs/spikes/r8/`).

## 3. Releases

| Release | Contents |
|---|---|
| Onigi Reader 0.5 | daily puzzles with Narabekae (D9, D9s) |
| KanjiApp 2.13.0 | T1–T3 (`docs/track-t.md`); version bumped, still to run the IPA workflow and sideload |
| Onigi Reader 0.6 | subtitle files and local video (V2, V3) |
| Onigi Reader 0.7 | any page and the text reader (V6, V7) |
| Onigi Reader 0.8+ | V8–V10, then Crunchyroll + Jimaku (V1, V4, V5) |

Bump `reader/package.json` for each reader release; `app.json` + `package.json` together for each KanjiApp build,
then run the IPA workflow and sideload (`docs/ios-sideload.md`).

## 4. Running a session

```powershell
.\scripts\session.ps1 -List      # the sessions and their model / effort (scripts\sessions.psd1)
.\scripts\session.ps1 d9         # opens a new tab running claude with that step's model, effort and message
```

Opening message for a step without a key: "Step <X>. Read docs/work-plan.md and the step's doc; work in this folder;
follow the token rules." Token rules: search before reading, at most 200 lines per read, short replies, say when the
context reaches 500k. At the end: write the handoff (done, next, gotchas) in the step's doc, commit.

## 5. Checks before every merge

- `npm test`, `npm run typecheck`, `npx expo lint --max-warnings 0`.
- `npm run reader:test`, `reader:typecheck`, `reader:lint`; in `reader/`: `npm run build`, then `npm run e2e`.
- Breakdown changes: `npm run breakdown:eval` not worse.
- Shop: coin tests (caps; the same log gives the same coins), the shop file round-trip.
