// The look tool's tour (docs/pc-design-review.md): every screen and how to reach it, captured at the chosen sizes in light
// and dark into reader/.e2e/review/<size>-<theme>/, with an index.html contact sheet and a `sheet.png` picture of it, so
// twelve screens can be seen in one image before any is opened in full. Development only.
//
// A step is a look command with its arguments (`{ cmd: 'click', selector: '.kanji-tile' }`); `optional` steps may find
// nothing (an empty profile has no words yet) and the screen is still captured. A screen that cannot be reached is
// listed in the sheet with the reason. Screens that need a login (Netflix, Apple Music) or a video file are not here:
// docs/pc-design-review.md 3.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const open = (page) => ({ cmd: 'open', page, fresh: true });
/** Ctrl+K, a query, Enter: an action of the palette (P8: the letter keys that started rounds are gone). */
const palette = (query) => [{ cmd: 'key', key: 'k', ctrl: 1 }, { cmd: 'type', value: query }, { cmd: 'key', key: 'Enter' }];
const SAMPLE = '今日は天気がいいので、公園で日本語を勉強しています。\n明日は雨が降るでしょう。';

/** The screens, in the order of the contact sheet. `size` is for the screens that are not window-sized (the toolbar popup). */
export const SCREENS = [
  { id: 'today', title: 'Today', steps: [open('today')] },
  { id: 'practice', title: 'Practice', steps: [open('practice')] },
  // Sessions (P6): started from Ctrl+K (P8) and left with Esc, never rated, so the kept profile's reviews are untouched.
  { id: 'session-card-front', title: 'Flashcard, front', steps: [open('words'), open('today'), { cmd: 'wait', text: 'to review', ms: 15000, optional: true }, ...palette('start flashcards'), { cmd: 'wait', selector: '.session', ms: 8000, optional: true }] },
  { id: 'session-card-back', title: 'Flashcard, back and rating bar', steps: [open('words'), open('today'), { cmd: 'wait', text: 'to review', ms: 15000, optional: true }, ...palette('start flashcards'), { cmd: 'wait', selector: '.session', ms: 8000, optional: true }, { cmd: 'key', key: ' ' }, { cmd: 'wait', selector: '.rate-bar', ms: 5000, optional: true }] },
  { id: 'session-writing', title: 'Writing card', steps: [open('words'), open('today'), { cmd: 'wait', text: 'to review', ms: 15000, optional: true }, ...palette('start writing'), { cmd: 'wait', selector: '.session', ms: 8000, optional: true }] },
  { id: 'session-summary', title: 'Round summary (left with Esc, nothing rated)', steps: [open('words'), open('today'), { cmd: 'wait', text: 'to review', ms: 15000, optional: true }, ...palette('start flashcards'), { cmd: 'wait', selector: '.session', ms: 8000, optional: true }, { cmd: 'key', key: 'Escape' }, { cmd: 'wait', selector: '.summary', ms: 5000, optional: true }] },
  { id: 'session-drill', title: 'Drill (readings)', steps: [open('words'), open('practice'), { cmd: 'wait', text: 'Readings', ms: 15000, optional: true }, ...palette('start readings'), { cmd: 'wait', selector: '.drill', ms: 8000, optional: true }] },
  { id: 'words', title: 'Words', steps: [open('words')] },
  { id: 'words-pane', title: 'Words, a row open', steps: [open('words'), { cmd: 'click', selector: '.word-table tbody tr', index: 0, optional: true }, { cmd: 'wait', text: 'Meanings', ms: 5000, optional: true }] },
  { id: 'words-verb', title: 'Words, a verb open', steps: [open('words'), { cmd: 'click', selector: '.search' }, { cmd: 'type', value: '食べる' }, { cmd: 'wait', text: 'to eat', ms: 8000, optional: true }, { cmd: 'click', selector: '.word-table tbody tr', index: 0, optional: true }, { cmd: 'wait', text: 'Meanings', ms: 5000, optional: true }] },
  { id: 'kanji', title: 'Kanji', steps: [open('kanji')] },
  { id: 'kanji-page', title: 'Kanji, one open', steps: [open('kanji'), { cmd: 'click', selector: '.kanji-tile', index: 0 }] },
  { id: 'grammar', title: 'Grammar', steps: [open('grammar')] },
  { id: 'lists', title: 'Lists', steps: [open('lists')] },
  { id: 'mined', title: 'Mined lines', steps: [open('mined')] },
  { id: 'mined-line', title: 'Mined, a line chosen', steps: [open('mined'), { cmd: 'click', selector: '.mined-line-main', index: 0, optional: true }, { cmd: 'wait', text: 'Grammar in this line', ms: 8000, optional: true }] },
  { id: 'mined-source', title: 'Mined, one source', steps: [open('mined'), { cmd: 'click', selector: '.mined-sources section .mined-source', index: 0, optional: true }, { cmd: 'wait', text: 'Grammar in this line', ms: 8000, optional: true }] },
  { id: 'breakdown', title: 'Breakdown', steps: [open('breakdown')] },
  { id: 'journey', title: 'Journey', steps: [open('journey')] },
  { id: 'data', title: 'Data', steps: [open('data')] },
  { id: 'settings', title: 'Settings', steps: [open('settings')] },
  { id: 'stats', title: 'Stats: the answers, then the graphs', steps: [open('stats'), { cmd: 'wait', text: 'Time and workload', ms: 15000, optional: true }] },
  { id: 'daily', title: 'Daily', steps: [open('daily')] },
  { id: 'search', title: 'Ctrl+K, nothing typed: the actions, then the places', steps: [open('today'), { cmd: 'key', key: 'k', ctrl: 1 }, { cmd: 'wait', selector: '.palette-group', ms: 5000, optional: true }] },
  { id: 'search-filtered', title: 'Ctrl+K, filtered (pra)', steps: [open('today'), { cmd: 'key', key: 'k', ctrl: 1 }, { cmd: 'type', value: 'pra' }] },
  { id: 'search-start', title: 'Ctrl+K, every round (start)', steps: [open('today'), { cmd: 'key', key: 'k', ctrl: 1 }, { cmd: 'type', value: 'start' }] },
  { id: 'search-none', title: 'Ctrl+K, nothing found', steps: [open('today'), { cmd: 'key', key: 'k', ctrl: 1 }, { cmd: 'type', value: 'zzqx' }] },
  { id: 'keys', title: 'Keys (?)', steps: [open('today'), { cmd: 'key', key: '?' }] },
  { id: 'player', title: 'Local video, start', steps: [open('player')] },
  { id: 'text', title: 'Text reader, start', steps: [open('text')] },
  {
    id: 'text-card',
    title: 'Text reader, a word card',
    steps: [
      open('text'),
      { cmd: 'click', selector: 'textarea' },
      { cmd: 'type', value: SAMPLE },
      { cmd: 'click', selector: '.tx-actions .button:not(.quiet)' },
      { cmd: 'wait', text: '% known', ms: 30000 },
      { cmd: 'click', selector: '.tx-article', word: '公園', wait: 1500 },
    ],
  },
  { id: 'popup', title: 'Toolbar popup', size: '380x620', steps: [open('popup')] },
];

const parseSizes = (s) => String(s).split(',').map((x) => x.trim().split('x').map(Number)).filter(([w, h]) => w > 0 && h > 0);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const PAGE_CSS = `body{font:14px/1.4 system-ui,sans-serif;margin:16px;background:#f4f1ea;color:#222}h1{font-size:18px;margin:0 0 12px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}figure{margin:0;background:#fff;border:1px solid #d8d2c4;border-radius:6px;padding:6px}
figure img{width:100%;display:block;border:1px solid #e6e0d2}figcaption{padding:4px 2px 0;font-weight:600}figcaption small{display:block;font-weight:400;color:#777}
.miss{height:120px;display:flex;align-items:center;justify-content:center;background:#fbeaea;color:#a33;padding:8px;text-align:center}a{color:inherit}`;

function indexFor(dir, title, rows) {
  const figs = rows
    .map((r) =>
      r.ok
        ? `<figure><a href="${r.id}.png"><img src="${r.id}.png" alt="${esc(r.title)}"></a><figcaption>${esc(r.title)}${r.note ? `<small>${esc(r.note)}</small>` : ''}</figcaption></figure>`
        : `<figure><div class="miss">${esc(r.error)}</div><figcaption>${esc(r.title)}<small>not captured</small></figcaption></figure>`,
    )
    .join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PAGE_CSS}</style></head><body><h1>${esc(title)}</h1><div class="grid">\n${figs}\n</div></body></html>`;
}

/** The commands the look tool adds: `tour` and `sheet`. */
export function tourCommands({ run, shots, state, c, send, sleep }) {
  /** A picture of a directory's index.html, by a second tab (the look tab keeps the app). */
  async function sheet(dir) {
    const url = pathToFileURL(join(shots, dir, 'index.html')).href;
    const { result } = await send('Target.createTarget', { url: 'about:blank' });
    const sid = (await send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
    try {
      await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 900, deviceScaleFactor: 1, mobile: false }, sid);
      await send('Page.enable', {}, sid);
      await send('Page.navigate', { url }, sid);
      const evalIn = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sid)).result?.result?.value;
      for (let t = 0; t < 15000; t += 250) {
        if (await evalIn(`document.readyState === 'complete' && [...document.images].every((i) => i.complete)`)) break;
        await sleep(250);
      }
      const height = (await evalIn('document.documentElement.scrollHeight')) ?? 900;
      const r = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1500, height, scale: 1 }, captureBeyondViewport: true }, sid);
      const file = join(shots, dir, 'sheet.png');
      writeFileSync(file, Buffer.from(r.result.data, 'base64'));
      return file;
    } finally {
      await send('Target.closeTarget', { targetId: result.targetId });
      await c.cmd('Page.bringToFront');
    }
  }

  return {
    async sheet(a) {
      if (!a.dir || !/^[\w\-.]+$/.test(a.dir) || a.dir.includes('..')) throw new Error('sheet dir = a folder under .e2e/review (like 1400x900-light)');
      return { file: await sheet(a.dir) };
    },
    async tour(a) {
      const sizes = parseSizes(a.sizes ?? '1400x900,1920x1080');
      const themes = String(a.themes ?? 'light,dark').split(',').map((t) => t.trim());
      const only = a.only ? String(a.only).split(',') : null;
      const screens = SCREENS.filter((s) => !only || only.includes(s.id));
      if (!sizes.length || !screens.length || themes.some((t) => !['light', 'dark'].includes(t))) throw new Error('tour: sizes=1400x900,… themes=light,dark only=id,… (ids: ' + SCREENS.map((s) => s.id).join(' ') + ')');
      const before = { size: state.size, theme: state.theme };
      const dirs = [];
      const missed = [];
      try {
        for (const [w, h] of sizes) {
          for (const theme of themes) {
            const dir = `${w}x${h}-${theme}`;
            mkdirSync(join(shots, dir), { recursive: true });
            await run('theme', { theme });
            const rows = [];
            for (const screen of screens) {
              const row = { id: screen.id, title: screen.title, ok: false };
              try {
                await run('size', screen.size ? { size: screen.size } : { width: w, height: h });
                for (const { cmd, optional, ...step } of screen.steps) {
                  try {
                    await run(cmd, step);
                  } catch (e) {
                    if (!optional) throw e;
                    row.note = 'a step found nothing: ' + (e instanceof Error ? e.message : e);
                  }
                }
                await run('shot', { name: `${dir}/${screen.id}.png` });
                row.ok = true;
              } catch (e) {
                row.error = e instanceof Error ? e.message : String(e);
                missed.push(`${dir}/${screen.id}: ${row.error}`);
              }
              rows.push(row);
            }
            writeFileSync(join(shots, dir, 'index.html'), indexFor(dir, `Onigi Reader at ${w}×${h}, ${theme}`, rows));
            await sheet(dir);
            dirs.push(dir);
          }
        }
        writeFileSync(
          join(shots, 'index.html'),
          `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Onigi Reader tour</title><style>${PAGE_CSS}</style></head><body><h1>Onigi Reader tour</h1><div class="grid">${dirs
            .map((d) => `<figure><a href="${d}/index.html"><img src="${d}/sheet.png" alt="${d}"></a><figcaption>${d}</figcaption></figure>`)
            .join('')}</div></body></html>`,
        );
      } finally {
        await run('size', { width: before.size[0], height: before.size[1] });
        await run('theme', { theme: before.theme });
      }
      return { index: join(shots, 'index.html'), sheets: dirs.map((d) => join(shots, d, 'sheet.png')), screens: screens.length, missed };
    },
  };
}
