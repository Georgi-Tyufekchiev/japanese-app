import { resolve } from 'node:path';

import { defineConfig } from 'wxt';

/**
 * Shared code (`utils/`, `services/`, `types/`, `constants/colors.ts`) is imported in place as `@/…`, as in
 * KanjiApp (docs/pc-reader.md D3). WXT points `@` at its source directory, so that is the repo root, with the
 * reader's entrypoints in `reader/entrypoints` and auto-imports off (they would scan KanjiApp's folders).
 */
const repoRoot = resolve(import.meta.dirname, '..');

// Onigi Reader (docs/pc-reader.md). For now Study only, the app on the PC in a full tab; the video overlay,
// side panel and popup come in later phases, each adding only the permissions it uses (pc-reader.md 10.1).
export default defineConfig({
  srcDir: repoRoot,
  entrypointsDir: 'reader/entrypoints',
  imports: false,
  modules: ['@wxt-dev/module-react'],
  // Branded Chrome ignores --load-extension, so dev doesn't launch a browser: load reader/.output/chrome-mv3-dev
  // once with chrome://extensions → Load unpacked, and WXT reloads it on every change.
  webExt: { disabled: true },
  manifest: {
    name: 'Onigi Reader',
    description: 'KanjiApp on the PC: reviews, words and kanji over the same data.',
    // Never evicted: user.db lives in the extension's Origin Private File System (pc-reader.md 6.2). The offscreen
    // document runs the database worker that Study and the overlay share (6.1). Alarms: looking for KanjiApp on the
    // home Wi-Fi once a minute (5.4).
    // `scripting` and `activeTab`: "Underline this page" on the tab the learner is on, and the optional any-page script
    // (pc-reader.md 4.8, 10.1). Neither reads a page by itself.
    // tabCapture: audio clips of saved lines on Netflix and Crunchyroll, where captureStream is refused (EME;
    // pc-sources.md V12s, pc-reader.md 10.1).
    permissions: ['storage', 'unlimitedStorage', 'offscreen', 'alarms', 'scripting', 'activeTab', 'tabCapture'],
    // LRCLIB, for the lyrics Apple Music has none of, and Ollama on this PC, for the AI's translations (the background
    // script asks both; pc-reader.md 10.1, 10.6). The sites' own pages need no host permission: content scripts run on
    // them by their `matches`.
    host_permissions: ['https://lrclib.net/*', 'http://127.0.0.1:11434/*'],
    // "Any page" (Shift + hover on every site), asked for when the learner turns it on, and removable. Never up front (pc-reader.md 10.1).
    optional_host_permissions: ['https://*/*', 'http://*/*'],
    action: { default_title: 'Open Onigi Reader' },
    // "Underline this page" on the tab you are on; the command grants activeTab for it (pc-sources.md V6).
    commands: {
      'underline-page': {
        suggested_key: { default: 'Alt+Shift+U' },
        description: 'Underline the words you do not know on this page (again: remove)',
      },
    },
    content_security_policy: {
      // The default for extension pages, plus WebAssembly for SQLite. No remote code (pc-reader.md 10.1).
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
  },
  vite: () => ({
    // SQLite's wasm build loads its .wasm file next to its script; pre-bundling would move one without the other.
    optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
    worker: { format: 'es' },
    server: { fs: { allow: [repoRoot] } },
    // Stamped into each build: the breakdown cache is keyed by it, so a new dictionary or breakdown code never
    // serves an old result (src/db/breakdownCache.ts).
    define: { __BUILD_ID__: JSON.stringify(new Date().toISOString()) },
  }),
});
