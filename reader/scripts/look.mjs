// The look tool (docs/pc-design-review.md): the real extension in Chrome, steered by commands over HTTP, so a design can
// be looked at on the real app with the learner's own data. `npm run look` in reader/ after `npm run build`.
//
// Development only: nothing here enters the extension package. It starts Chrome with the built extension (the same
// permission-granted copy the e2e makes) and a KEPT profile, reader/.e2e/review-profile, so restored data stays between
// runs. HEADED=1 shows the window. CHROME overrides Chrome's path, PORT the port (default 5199).
//
// Commands: POST http://127.0.0.1:5199/<command> with the arguments as a JSON body or as a query string, e.g.
//   curl -s -X POST "127.0.0.1:5199/open?page=words"
//   curl -s -X POST 127.0.0.1:5199/shot -d '{"name":"words.png"}'
// Japanese in the arguments: Git Bash's curl turns it (and \uXXXX in -d) into "?", so send it as a UTF-8 file
// (--data-binary @file.json) or from a Node script (fetch), where it arrives as written. Numbers and 1/true all count as on.
// Only this PC answers (127.0.0.1), only POST, never a request that comes from a web page (Origin / Sec-Fetch-Site) or
// with another Host (DNS rebinding); files are read only from inside this repository.
//
//   open     page = today|practice|mined|words|kanji|grammar|lists|breakdown|journey|data|settings|stats|daily|player|text|popup,
//            or url (https://…, or /path of the extension); fresh=1 reloads even when Study is already open
//   size     width, height (or size=1920x1080)           theme   light | dark | system
//   click    selector and/or text (index=n), or x,y, or word (a word inside a text); right=1, ctrl=1, shift=1, alt=1
//   hover    the same targets (shift=1 for the any-page popup)
//   key      key (a letter, Enter, Escape, ArrowDown, ?, …), ctrl/shift/alt=1, times=n
//   type     text (Japanese too), into selector/text first if given; clear=1 selects all first, submit=1 presses Enter
//   scroll   dy (dx) at a target or the main pane; to=top|bottom; into=<selector> brings an element into view
//   upload   path, and what opens the chooser (selector/text), or none for the page's file input
//   drop     path onto a target (as click): a file dragged onto the page, e.g. a subtitle file onto .pl-picture
//   wait     text or selector, ms (default 10000)
//   shot     name (a .png under .e2e/review/), selector/text for one element, full=1 for the whole scrolling page
//   text     what the page says (selector to limit, max characters)
//   measure  font sizes, colours, contrast, spacing, radii and the empty space actually on the page (selector to limit)
//   style    the computed outline of the focused element (or of selector)
//   css      css (or file) = a trial stylesheet over the page and every shadow root; off=1 takes it off
//   tour     sizes=1400x900,1920x1080  themes=light,dark  only=id,id  → every screen (look-tour.mjs); sheet dir=… pictures it
//   eval     js = an expression run in the page, its value returned (elementFromPoint, scroll positions, …)
//   status   the page, its size and theme, and the page errors seen since the last status         stop
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { prepareExtension, sleep, startChrome } from './chrome.mjs';
import { tourCommands } from './look-tour.mjs';

const READER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(READER, '..');
const OUT = join(READER, '.e2e');
const SHOTS = join(OUT, 'review');
const PORT = Number(process.env.PORT ?? 5199);
const SECTIONS = ['today', 'practice', 'mined', 'words', 'kanji', 'grammar', 'lists', 'breakdown', 'journey', 'data', 'settings', 'stats', 'daily'];
const PAGES = { player: '/player.html', text: '/text.html', popup: '/popup.html' };
const THEME_KEY = 'onigi-reader:theme';

const flag = (v) => v === true || v === 1 || v === 'true' || v === '1' || v === '';
const num = (v, fallback) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? fallback : Number(v));

// ---------------------------------------------------------------------------------------------------------------------
// What runs inside the page. One source string, evaluated afresh for every command; it reaches into open shadow roots,
// where the overlay and the word popup live.
const PAGE_SRC = String.raw`(() => {
  const deep = (root, selector) => {
    const out = [];
    const walk = (r) => { out.push(...r.querySelectorAll(selector)); for (const el of r.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot); };
    walk(root);
    return out;
  };
  const rectOf = (el) => el.getBoundingClientRect();
  const visible = (el) => { const r = rectOf(el); if (r.width <= 0 || r.height <= 0) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const label = (el) => (el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '') + ' "' + (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) + '"');

  /** The point to act on: x, y; a word inside a text; or an element by selector and/or text (the deepest match for text alone). */
  const find = (a) => {
    if (a.x !== undefined && a.y !== undefined && a.x !== '' && a.y !== '') return { x: +a.x, y: +a.y, what: 'point' };
    if (a.word) {
      const scope = a.selector ? deep(document, a.selector)[0] : document.body;
      if (!scope) return null;
      const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
      let n, skip = +(a.index || 0);
      while ((n = w.nextNode())) {
        const i = n.data.indexOf(a.word);
        if (i < 0) continue;
        if (skip-- > 0) continue;
        const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + a.word.length);
        n.parentElement.scrollIntoView({ block: 'center', behavior: 'instant' });
        const b = r.getBoundingClientRect();
        return { x: b.x + b.width / 4, y: b.y + b.height / 2, what: 'word ' + a.word };
      }
      return null;
    }
    let list = deep(document, a.selector || '*').filter((e) => !/^(SCRIPT|STYLE|HEAD|META|LINK|TITLE|NOSCRIPT|HTML)$/.test(e.tagName));
    if (a.text) {
      const t = String(a.text).toLowerCase();
      const has = (e) => (e.textContent || '').toLowerCase().includes(t) || (e.getAttribute && ((e.getAttribute('aria-label') || '') + (e.title || '') + (e.value || '')).toLowerCase().includes(t));
      list = list.filter(has);
      if (!a.selector) list = list.filter((e) => ![...e.children].some(has));
    }
    list = list.filter(visible);
    const el = list[+(a.index || 0)];
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = rectOf(el);
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, what: label(el) };
  };

  const clipOf = (a) => {
    const f = find(a);
    if (!f || f.w === undefined) return null;
    const el = deep(document, a.selector || '*');
    return { x: f.x - f.w / 2 + scrollX, y: f.y - f.h / 2 + scrollY, width: f.w, height: f.h, scale: 1, what: f.what };
  };

  const textOf = (node, out) => {
    if (node.nodeType === 3) { const t = node.data.replace(/\s+/g, ' '); if (t.trim()) out.push(t); return; }
    if (node.nodeType !== 1 && node.nodeType !== 11) return;
    if (node.nodeType === 1) {
      if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD)$/.test(node.tagName)) return;
      const cs = getComputedStyle(node);
      if (cs.display === 'none') return;
      const block = !/^inline/.test(cs.display) && cs.display !== 'contents';
      if (block) out.push('\n');
      if (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA') out.push('[' + (node.value || node.placeholder || '') + ']');
      if (node.shadowRoot) textOf(node.shadowRoot, out);
      for (const ch of node.childNodes) textOf(ch, out);
      if (block) out.push('\n');
      return;
    }
    for (const ch of node.childNodes) textOf(ch, out);
  };

  const parse = (c) => {
    let m = /^rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.%]+))?\)/.exec(c);
    if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4] };
    m = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.%]+))?\)/.exec(c);
    if (m) return { r: +m[1] * 255, g: +m[2] * 255, b: +m[3] * 255, a: m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4] };
    return null;
  };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const backdrop = (el) => {
    for (let e = el; e; e = e.parentElement || (e.getRootNode() && e.getRootNode().host)) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c.a > 0.95) return c;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };

  const measure = (a) => {
    const scope = a.selector ? deep(document, a.selector)[0] : document.body;
    if (!scope) return { error: 'no such element' };
    const bump = (map, key, by, extra) => { const e = map.get(key) || { n: 0, chars: 0, ...extra }; e.n += 1; e.chars += by; map.set(key, e); };
    const sizes = new Map(), faces = new Map(), colours = new Map(), fills = new Map(), contrast = new Map();
    const gaps = new Map(), pads = new Map(), margins = new Map(), radii = new Map();
    const CELL = 32, cx = Math.ceil(innerWidth / CELL), cy = Math.ceil(innerHeight / CELL);
    const grid = new Uint8Array(cx * cy); // 0 empty, 1 media or control, 2 text
    const mark = (r, v) => {
      if (r.width <= 0 || r.height <= 0) return;
      for (let y = Math.max(0, Math.floor(r.top / CELL)); y <= Math.min(cy - 1, Math.floor((r.bottom - 0.01) / CELL)); y++)
        for (let x = Math.max(0, Math.floor(r.left / CELL)); x <= Math.min(cx - 1, Math.floor((r.right - 0.01) / CELL)); x++) grid[y * cx + x] = Math.max(grid[y * cx + x], v);
    };
    const count = (map, v) => { const n = parseFloat(v); if (n > 0 && n <= 240) map.set(n, (map.get(n) || 0) + 1); };
    const els = [];
    const walk = (root) => { for (const el of root.querySelectorAll('*')) { els.push(el); if (el.shadowRoot) walk(el.shadowRoot); } };
    if (a.selector) { els.push(scope); }
    if (scope.shadowRoot) walk(scope.shadowRoot);
    walk(scope);
    for (const el of els) {
      if (/^(SCRIPT|STYLE|HEAD|META|LINK|TITLE|NOSCRIPT|OPTION)$/.test(el.tagName)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none') continue;
      const r = rectOf(el);
      if (r.width <= 0 || r.height <= 0 || cs.visibility === 'hidden') continue;
      if (/^(IMG|CANVAS|VIDEO|svg|INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName)) mark(r, 1);
      for (const k of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft']) count(pads, cs[k]);
      for (const k of ['marginTop', 'marginRight', 'marginBottom', 'marginLeft']) count(margins, cs[k]);
      count(gaps, cs.rowGap); count(gaps, cs.columnGap);
      count(radii, cs.borderTopLeftRadius);
      const bg = parse(cs.backgroundColor);
      if (bg && bg.a > 0.05) {
        const w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)), h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
        bump(fills, hex(bg) + (bg.a < 0.95 ? ' @' + bg.a.toFixed(2) : ''), 0, { area: 0 }); fills.get(hex(bg) + (bg.a < 0.95 ? ' @' + bg.a.toFixed(2) : '')).area += Math.round(w * h);
      }
      const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());
      if (!own.length) continue;
      const chars = own.reduce((s, n) => s + n.data.trim().length, 0);
      const range = document.createRange();
      for (const n of own) { range.selectNodeContents(n); for (const q of range.getClientRects()) mark(q, 2); }
      bump(sizes, cs.fontSize, chars);
      bump(faces, cs.fontFamily.split(',')[0].replace(/["']/g, '').trim() + ' ' + cs.fontWeight, chars);
      const fg = parse(cs.color), back = backdrop(el);
      if (fg) {
        bump(colours, hex(fg) + (fg.a < 0.95 ? ' @' + fg.a.toFixed(2) : ''), chars);
        // Text with some transparency is blended over what is behind it.
        const eff = { r: fg.r * fg.a + back.r * (1 - fg.a), g: fg.g * fg.a + back.g * (1 - fg.a), b: fg.b * fg.a + back.b * (1 - fg.a) };
        const px = parseFloat(cs.fontSize), large = px >= 24 || (px >= 18.66 && +cs.fontWeight >= 700);
        const rt = ratio(eff, back);
        const key = hex(eff) + ' on ' + hex(back) + (large ? ' large' : '');
        const e = contrast.get(key) || { ratio: Math.round(rt * 100) / 100, need: large ? 3 : 4.5, chars: 0, sample: (own[0].data.trim()).slice(0, 30) };
        e.chars += chars; contrast.set(key, e);
      }
    }
    const top = (map, by, n) => [...map.entries()].sort((p, q) => q[1][by] - p[1][by]).slice(0, n);
    const tally = (map) => [...map.entries()].sort((p, q) => q[1] - p[1]).slice(0, 12).sort((p, q) => p[0] - q[0]).map(([v, n]) => v + 'px×' + n);
    const rows = [];
    let empty = 0;
    const thirds = [0, 0, 0], thirdCells = [0, 0, 0];
    for (let y = 0; y < cy; y++) {
      let line = '';
      for (let x = 0; x < cx; x++) {
        const v = grid[y * cx + x];
        line += v === 2 ? '#' : v === 1 ? '+' : '.';
        const t = Math.min(2, Math.floor((x * 3) / cx));
        thirdCells[t]++;
        if (!v) { empty++; thirds[t]++; }
      }
      rows.push(line);
    }
    const pct = (n, d) => Math.round((100 * n) / d) + '%';
    return {
      viewport: innerWidth + 'x' + innerHeight,
      fontSizes: top(sizes, 'chars', 14).map(([k, v]) => k + '×' + v.n + ' elements, ' + v.chars + ' characters'),
      fontSizeCount: sizes.size,
      faces: top(faces, 'chars', 8).map(([k, v]) => k + ': ' + v.chars + ' characters'),
      textColours: top(colours, 'chars', 10).map(([k, v]) => k + ': ' + v.chars + ' characters'),
      fills: [...fills.entries()].sort((p, q) => q[1].area - p[1].area).slice(0, 10).map(([k, v]) => k + ': ' + Math.round((100 * v.area) / (innerWidth * innerHeight)) + '% of the viewport, ' + v.n + ' elements'),
      lowContrast: [...contrast.entries()].filter(([, v]) => v.ratio < v.need).sort((p, q) => q[1].chars - p[1].chars).slice(0, 10).map(([k, v]) => k + ' = ' + v.ratio + ' (needs ' + v.need + ') "' + v.sample + '" ' + v.chars + ' characters'),
      spacing: { gap: tally(gaps), padding: tally(pads), margin: tally(margins), radius: tally(radii) },
      space: { emptyShare: pct(empty, cx * cy), emptyLeftThird: pct(thirds[0], thirdCells[0]), emptyMiddleThird: pct(thirds[1], thirdCells[1]), emptyRightThird: pct(thirds[2], thirdCells[2]), cell: CELL + 'px', legend: '# text, + control or picture, . empty' },
      map: rows,
    };
  };

  const setCss = (css) => {
    for (const s of deep(document, 'style[data-look]')) s.remove();
    if (!css) return 0;
    const roots = [document.head];
    const walk = (r) => { for (const el of r.querySelectorAll('*')) if (el.shadowRoot) { roots.push(el.shadowRoot); walk(el.shadowRoot); } };
    walk(document);
    for (const root of roots) { const s = document.createElement('style'); s.dataset.look = '1'; s.textContent = css; root.appendChild(s); }
    return roots.length;
  };

  return { deep, find, clipOf, textOf, measure, setCss, visible };
})()`;

// ---------------------------------------------------------------------------------------------------------------------
const profile = join(OUT, 'review-profile');
const EXT = prepareExtension(READER, join(OUT, 'review-extension'));
const headed = flag(process.env.HEADED);
const c = startChrome({ profile, outDir: SHOTS, headless: !headed });
const { cmd, ev, send } = c;
const state = { size: [1400, 900], theme: 'light', css: '', base: '' };
let exiting = false;

const inPage = (call) => ev(`(${PAGE_SRC}).${call}`);
const arg = (o) => JSON.stringify(o);

/** A path the learner or Claude gave, kept inside this repository. */
function insideRepo(path) {
  const full = resolve(String(path));
  const root = REPO.toLowerCase() + sep;
  if (!(full.toLowerCase() + sep).startsWith(root)) throw new Error('only files inside ' + REPO + ' can be used');
  if (!existsSync(full)) throw new Error('no such file: ' + full);
  return full.split('\\').join('/');
}

const MODS = { alt: 1, ctrl: 2, meta: 4, shift: 8 };
const mods = (a) => Object.entries(MODS).reduce((m, [k, v]) => (flag(a[k]) ? m | v : m), 0);

async function target(a) {
  const f = await inPage(`find(${arg(a)})`);
  if (!f) throw new Error('nothing found for ' + JSON.stringify(a));
  return f;
}

async function settle() {
  for (let t = 0; t < 90000; t += 250) {
    const ready = await ev(`document.readyState === 'complete' && !document.body.textContent.includes('Opening the dictionary')`).catch(() => false);
    if (ready) break;
    await sleep(250);
  }
  if (new URL(await ev('location.href')).pathname.endsWith('study.html')) {
    for (let t = 0; t < 30000; t += 250) {
      if (await ev(`!!document.querySelector('.rail-item.active') && !document.querySelector('main .muted:only-child')`).catch(() => false)) break;
      await sleep(250);
    }
  }
  await applyTheme();
  if (state.css) await inPage(`setCss(${arg(state.css)})`).catch(() => 0);
  // Another tab (the contact sheet's) takes the front, and a page in the background draws no frames and gets no keys.
  await cmd('Page.bringToFront');
  await sleep(450);
}

async function applyTheme() {
  const t = state.theme;
  await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: t === 'dark' ? 'dark' : 'light' }] });
  await ev(`(() => { try { ${t === 'system' ? `localStorage.removeItem('${THEME_KEY}')` : `localStorage.setItem('${THEME_KEY}', '${t}')`}; } catch {} ${t === 'system' ? 'delete document.documentElement.dataset.theme' : `document.documentElement.dataset.theme = '${t}'`}; })()`).catch(() => {});
}

async function navigate(url) {
  await cmd('Page.navigate', { url });
  await sleep(300);
  await settle();
}

const commands = {
  async open(a) {
    const page = a.page;
    const here = await ev('location.href').catch(() => '');
    let url;
    if (SECTIONS.includes(page)) {
      const study = `${state.base}/study.html`;
      if (!flag(a.fresh) && here.split('#')[0] === study) {
        await ev(`location.hash = '/${page}'`);
        await sleep(300);
        await settle();
        return { url: await ev('location.href') };
      }
      url = `${study}#/${page}`;
    } else if (PAGES[page]) url = state.base + PAGES[page];
    else if (a.url) url = /^https?:|^chrome-extension:/.test(a.url) ? a.url : state.base + (a.url.startsWith('/') ? '' : '/') + a.url;
    else throw new Error('open: page = ' + [...SECTIONS, ...Object.keys(PAGES)].join('|') + ', or url');
    await navigate(url);
    return { url: await ev('location.href') };
  },
  async size(a) {
    let [w, h] = String(a.size ?? '').split('x').map(Number);
    w = num(a.width, w || state.size[0]);
    h = num(a.height, h || state.size[1]);
    state.size = [w, h];
    await cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: num(a.scale, 1), mobile: false });
    await sleep(300);
    return { size: `${w}x${h}` };
  },
  async theme(a) {
    if (!['light', 'dark', 'system'].includes(a.theme)) throw new Error('theme = light | dark | system');
    state.theme = a.theme;
    await applyTheme();
    await sleep(300);
    return { theme: a.theme };
  },
  async click(a) {
    const f = await target(a);
    const right = flag(a.right);
    const base = { x: f.x, y: f.y, button: right ? 'right' : 'left', clickCount: 1, modifiers: mods(a) };
    await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: f.x, y: f.y });
    await cmd('Input.dispatchMouseEvent', { ...base, type: 'mousePressed' });
    await cmd('Input.dispatchMouseEvent', { ...base, type: 'mouseReleased' });
    await sleep(num(a.wait, 350));
    return { clicked: f.what, at: [Math.round(f.x), Math.round(f.y)] };
  },
  async hover(a) {
    const f = await target(a);
    await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: f.x - 2, y: f.y, modifiers: mods(a) });
    await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: f.x, y: f.y, modifiers: mods(a) });
    await sleep(num(a.wait, 600));
    return { hovered: f.what, at: [Math.round(f.x), Math.round(f.y)] };
  },
  // A file dragged from the desktop onto a target (a subtitle file onto the player's picture).
  async drop(a) {
    const file = insideRepo(a.path);
    const f = await target(a);
    for (const type of ['dragEnter', 'dragOver', 'drop'])
      await cmd('Input.dispatchDragEvent', { type, x: f.x, y: f.y, data: { items: [], files: [file], dragOperationsMask: 1 } });
    await sleep(num(a.wait, 800));
    return { dropped: file, on: f.what };
  },
  async key(a) {
    if (!a.key) throw new Error('key = a key name');
    await cmd('Page.bringToFront');
    for (let i = 0; i < num(a.times, 1); i++) await c.key(String(a.key), mods(a));
    await sleep(num(a.wait, 250));
    return { key: a.key };
  },
  async type(a) {
    if (a.selector || a.text) await commands.click({ selector: a.selector, text: a.text, index: a.index });
    if (flag(a.clear)) {
      // A key event over the DevTools pipe edits nothing by itself: Select all is sent as the editing command.
      const sel = { key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: MODS.ctrl, commands: ['selectAll'] };
      await cmd('Input.dispatchKeyEvent', { type: 'keyDown', ...sel });
      await cmd('Input.dispatchKeyEvent', { type: 'keyUp', ...sel });
    }
    await cmd('Input.insertText', { text: String(a.value ?? a.string ?? '') });
    if (flag(a.submit)) await c.key('Enter');
    await sleep(250);
    return { typed: String(a.value ?? a.string ?? '').length + ' characters' };
  },
  async scroll(a) {
    if (a.into) { await target({ selector: a.into }); return { into: a.into }; }
    if (a.to) {
      const sel = a.selector ?? '.main';
      await ev(`(() => { const el = document.querySelector(${arg(sel)}) || document.scrollingElement; el.scrollTop = ${a.to === 'bottom' ? 'el.scrollHeight' : '0'}; })()`);
      await sleep(250);
      return { to: a.to };
    }
    let f = { x: state.size[0] / 2, y: state.size[1] / 2 };
    if (a.selector || a.text || a.x !== undefined) f = await target(a);
    else {
      const m = await ev(`(() => { const el = document.querySelector('.main'); if (!el) return null; const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      if (m) f = { x: m[0], y: m[1] };
    }
    await cmd('Input.dispatchMouseEvent', { type: 'mouseWheel', x: f.x, y: f.y, deltaX: num(a.dx, 0), deltaY: num(a.dy, 400) });
    await sleep(350);
    return { at: [Math.round(f.x), Math.round(f.y)] };
  },
  async upload(a) {
    const file = insideRepo(a.path);
    await cmd('DOM.enable');
    const viaInput = async (selector) => {
      const doc = await cmd('DOM.getDocument', { depth: 0 });
      const node = await cmd('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector });
      if (!node.result?.nodeId) return false;
      await cmd('DOM.setFileInputFiles', { files: [file], nodeId: node.result.nodeId });
      return true;
    };
    if (!(a.text || a.x !== undefined) && (await viaInput(a.selector ?? 'input[type=file]'))) { await sleep(400); return { uploaded: file, by: 'the file input' }; }
    // Otherwise a click opens the chooser and the file answers it.
    await cmd('Page.setInterceptFileChooserDialog', { enabled: true });
    c.chooser = null;
    try {
      await commands.click(a);
      for (let t = 0; t < 8000 && !c.chooser; t += 100) await sleep(100);
      if (!c.chooser) throw new Error('the click opened no file chooser');
      await cmd('DOM.setFileInputFiles', { files: [file], backendNodeId: c.chooser.backendNodeId });
    } finally {
      await cmd('Page.setInterceptFileChooserDialog', { enabled: false });
    }
    await sleep(400);
    return { uploaded: file, by: 'the file chooser' };
  },
  async wait(a) {
    const ms = num(a.ms, 10000);
    for (let t = 0; t < ms; t += 200) {
      const found = await ev(`(() => { const L = ${PAGE_SRC}; return ${a.selector ? `L.deep(document, ${arg(a.selector)}).some(L.visible)` : `(() => { const o = []; L.textOf(document.body, o); return o.join('').toLowerCase().includes(${arg(String(a.text ?? '').toLowerCase())}); })()`}; })()`).catch(() => false);
      if (found) return { found: true, after: t + 'ms' };
      await sleep(200);
    }
    throw new Error('not there after ' + ms + 'ms: ' + (a.selector ?? a.text));
  },
  async shot(a) {
    const name = String(a.name ?? `shot-${Date.now()}.png`);
    if (!/^[\w\-./]+\.png$/.test(name) || name.includes('..')) throw new Error('name = a file name ending .png (letters, digits, - _ . /)');
    let params = {};
    if (a.selector || a.text || a.word) {
      const clip = await inPage(`clipOf(${arg(a)})`);
      if (!clip) throw new Error('nothing found for ' + JSON.stringify(a));
      const pad = num(a.pad, 0);
      params = { clip: { x: Math.max(0, clip.x - pad), y: Math.max(0, clip.y - pad), width: clip.width + 2 * pad, height: clip.height + 2 * pad, scale: 1 }, captureBeyondViewport: true };
    } else if (flag(a.full)) {
      const [w, h] = await ev('[document.documentElement.scrollWidth, document.documentElement.scrollHeight]');
      params = { clip: { x: 0, y: 0, width: w, height: h, scale: 1 }, captureBeyondViewport: true };
    }
    await sleep(num(a.wait, 250));
    const file = await c.shot(name, params);
    if (!file) throw new Error('the page would not draw a picture (see status)');
    return { file };
  },
  async text(a) {
    const max = num(a.max, 20000);
    const out = await ev(`(() => { const L = ${PAGE_SRC}; const scope = ${a.selector ? `L.deep(document, ${arg(a.selector)})[0]` : 'document.body'}; if (!scope) return null; const o = []; L.textOf(scope, o); return o.join('').replace(/[ \\t]*\\n[ \\t\\n]*/g, '\\n').replace(/ {2,}/g, ' ').trim(); })()`);
    if (out === null) throw new Error('no such element');
    return { chars: out.length, text: out.slice(0, max) };
  },
  async eval(a) {
    if (typeof a.js !== 'string' || !a.js) throw new Error('eval needs js');
    return { value: await ev(a.js) };
  },
  async measure(a) {
    return inPage(`measure(${arg({ selector: a.selector })})`);
  },
  async style(a) {
    // The computed outline of the focused element (or of `selector`), for checking a focus ring.
    const props = ['outlineStyle', 'outlineWidth', 'outlineOffset', 'outlineColor'];
    return ev(`(() => { let el = document.activeElement; while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement; ${a.selector ? `el = document.querySelector(${arg(a.selector)});` : ''} if (!el) return null; const s = getComputedStyle(el); return { element: el.tagName + '.' + el.className, ...Object.fromEntries(${arg(props)}.map((p) => [p, s[p]])) }; })()`);
  },
  async css(a) {
    state.css = flag(a.off) ? '' : a.file ? readFileSync(insideRepo(a.file), 'utf8') : String(a.css ?? '');
    const roots = await inPage(`setCss(${arg(state.css)})`);
    await sleep(300);
    return { css: state.css ? state.css.length + ' characters' : 'off', roots };
  },
  async status() {
    const problems = c.problems.splice(0);
    return { url: await ev('location.href'), title: await ev('document.title'), size: state.size.join('x'), theme: state.theme, css: state.css ? 'on' : 'off', problems };
  },
  async stop() {
    setTimeout(() => shutdown(0), 100);
    return { stopping: true };
  },
};
Object.assign(commands, tourCommands({ run: (name, a) => commands[name](a ?? {}), shots: SHOTS, state, c, send, sleep }));

// ---------------------------------------------------------------------------------------------------------------------
let chain = Promise.resolve();
const queued = (fn) => {
  const p = chain.then(fn);
  chain = p.catch(() => {});
  return p;
};

const server = createServer((req, res) => {
  const reply = (code, body) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body, null, 1)); };
  const host = req.headers.host;
  if (host !== `127.0.0.1:${PORT}` && host !== `localhost:${PORT}`) return reply(403, { ok: false, error: 'wrong host' });
  if (req.method !== 'POST' || req.headers.origin || req.headers['sec-fetch-site']) return reply(403, { ok: false, error: 'POST from a command line only' });
  let raw = '';
  req.on('data', (d) => { raw += d; if (raw.length > 2_000_000) req.destroy(); });
  req.on('end', () => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const name = url.pathname.replace(/^\/+/, '');
    const command = commands[name];
    if (!command || !Object.hasOwn(commands, name)) return reply(404, { ok: false, error: 'commands: ' + Object.keys(commands).join(', ') });
    let args;
    try {
      args = { ...Object.fromEntries(url.searchParams), ...(raw.trim() ? JSON.parse(raw) : {}) };
    } catch {
      return reply(400, { ok: false, error: 'the body must be JSON' });
    }
    queued(() => command(args)).then(
      (value) => reply(200, { ok: true, ...value }),
      (e) => reply(200, { ok: false, error: e instanceof Error ? e.message : String(e) }),
    );
  });
});

function shutdown(code) {
  if (exiting) return;
  exiting = true;
  server.close();
  c.proc.kill();
  setTimeout(() => process.exit(code), 500);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
c.proc.once('exit', () => {
  if (!exiting) console.log('Chrome closed: stopping.');
  shutdown(0);
});

try {
  await sleep(1500);
  if (c.proc.exitCode !== null) throw new Error('Chrome stopped at once: is another `npm run look` (or a Chrome using ' + profile + ') still open?');
  const loaded = await send('Extensions.loadUnpacked', { path: EXT });
  if (loaded.error) throw new Error(JSON.stringify(loaded.error));
  state.base = `chrome-extension://${loaded.result.id}`;
  const { result } = await send('Target.createTarget', { url: `${state.base}/study.html` });
  c.sid = (await send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  await cmd('Runtime.enable');
  await cmd('Page.enable');
  // Silent: the system voice ignores --mute-audio.
  const SILENT = 'speechSynthesis.speak = () => {};';
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: SILENT });
  await ev(SILENT);
  await cmd('Emulation.setDeviceMetricsOverride', { width: state.size[0], height: state.size[1], deviceScaleFactor: 1, mobile: false });
  // Headless can treat the tab as in the background: then it draws no frames. In front and focused, it draws.
  await cmd('Page.bringToFront');
  await cmd('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok, no) => { server.once('error', no); server.listen(PORT, '127.0.0.1', ok); });
  await settle();
  console.log(`Look is ready: http://127.0.0.1:${PORT}  (${headed ? 'window shown' : 'headless'}; profile ${profile})`);
  console.log(`Pictures go to ${SHOTS}. Try: curl -s -X POST "127.0.0.1:${PORT}/open?page=words"`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  shutdown(1);
}
