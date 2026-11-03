# Study on localhost, then a design review

## Context

The learner wants Claude to look at Onigi Reader's Study UI and core features first-hand and propose design
improvements. The Chrome tool cannot open `chrome-extension://` pages, so Study is served on `http://localhost`
with a small stand-in for the extension APIs, opened in the Chrome tab group, and reviewed with the learner's own
data (restored from a backup). The extension itself is not changed. No design changes are made in this round:
the outcome is a review the learner picks from.

## 1. Preview server — `reader/scripts/preview.mjs` (new), `npm run preview` in reader, `reader:preview` at the root

- Builds nothing itself: serves `reader/.output/chrome-mv3` (after `npm run build`) on `http://localhost:5199`
  with Node's `http` (no new dependency), correct types for `.wasm` (`application/wasm`), `.js`, `.css`, `.db`.
- Into `study.html` and `offscreen.html` it injects `<script src="/__preview/shim.js">` before the page's own
  scripts. Nothing is written into `.output`.
- `reader/scripts/preview-shim.js` (new, plain JS) defines `globalThis.chrome` / `browser` with only what Study and
  the offscreen document use (found by grep: `storage.local`, `storage.onChanged`, `runtime.sendMessage`,
  `runtime.connect`, `runtime.onConnect`, `runtime.onMessage`, `runtime.id`, `runtime.getURL`):
  - `runtime.getURL(p)` = `location.origin + p`, `runtime.id` = `'preview'`, so the offscreen document's own-page
    check (`extensionOrigin`, `port.sender.url`) passes.
  - `sendMessage({ type: ENSURE_DB })` (`src/db/client.ts`) adds a hidden `<iframe src="/offscreen.html">` once and
    waits for it to say it is listening; every other message (AI, lyrics, link) answers `null`, so those features
    show as unavailable.
  - `runtime.connect({ name })` in Study ↔ `runtime.onConnect` in the iframe: ports over `window.postMessage`
    between the two same-origin frames (`postMessage`, `onMessage`, `onDisconnect`, `sender.url`).
  - `storage.local` over `localStorage` (JSON per key), `onChanged` fired in the frame that wrote and, through the
    `storage` event, in the other.
- The database worker (`src/db/db.worker.ts`) runs unchanged: OPFS works on localhost (a secure context) and it
  already fetches `/dict.db` from the server root. Its data is the localhost origin's own, separate from the
  extension's.

## 2. The learner's data

- The learner exports a backup (Study → Data → Download a backup) to `C:\japanese-app\.private\` (git-ignored,
  checked before use). Claude restores it in the preview tab (Data → Restore, file upload tool). It stays in that
  origin's OPFS until replaced.

## 3. The review

- Open in the tab group, at the learner's screen width, light and dark: Today, Review (a few cards, a writing
  card), Words (table, word pane, Saved lines), Kanji (grid, detail, practice sheet), Grammar, Lists, Breakdown,
  Garden, Stats, Data, Settings, Ctrl+K. Few screenshots, zoom where needed.
- Judged against CLAUDE.md's design standards (editorial, negative space, the colour roles) and the wide-screen
  rule for Study: unused space, hierarchy, density, consistency between sections, what a click does, empty states.
- Result: a short ranked list in chat, each item with the screen, what is wrong, the proposed change and its
  size; screenshots for the main ones in `docs/pics/review/`. The learner chooses what to build next (a new plan).

## Verification

- `npm run build` then `npm run preview`: Study loads on localhost, "the database is ready", Words lists words,
  a review card grades, the extension build in `.output` is byte-for-byte unchanged (no files written).
- `npm run reader:lint` (the new scripts), reader tests unaffected.
