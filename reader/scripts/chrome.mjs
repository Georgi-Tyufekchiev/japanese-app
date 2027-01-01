// Chrome plumbing for the development scripts: `e2e.mjs` (the test run) and `look.mjs` (the look tool, docs/pc-redesign.md 7).
// Chrome is driven over its DevTools pipe and loads the built extension itself (branded Chrome ignores --load-extension).
// Development only: nothing here enters the extension package.
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A copy of the build with the "any page" permission already granted: Chrome's permission prompt can't be answered
 * headless, and the optional permission is what a learner grants there. Everything else in the build is as it is.
 * Returns the copy's path with forward slashes, as Chrome wants it.
 */
export function prepareExtension(readerDir, dest) {
  rmSync(dest, { recursive: true, force: true });
  cpSync(join(readerDir, '.output', 'chrome-mv3'), dest, { recursive: true });
  const manifestFile = join(dest, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  manifest.host_permissions.push(...manifest.optional_host_permissions);
  writeFileSync(manifestFile, JSON.stringify(manifest));
  return dest.split('\\').join('/');
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const KEYS = { '[': ['BracketLeft', 219], ']': ['BracketRight', 221], ' ': ['Space', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], ArrowDown: ['ArrowDown', 40], ArrowUp: ['ArrowUp', 38], ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39], Backspace: ['Backspace', 8], Tab: ['Tab', 9] };

/**
 * Starts Chrome on the DevTools pipe with `profile` as its user-data folder (a throwaway one for the e2e, a kept one for
 * the look tool). `outDir` is where `shot` saves. `headless: false` shows the window. CHROME overrides Chrome's path.
 */
export function startChrome({ profile, outDir, headless = true, width = 1400, height = 900, args = [] }) {
  mkdirSync(outDir, { recursive: true });
  const chrome = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
    ...(headless ? ['--headless=new'] : []), '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--mute-audio', `--window-size=${width},${height}`, ...args, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const t0 = Date.now();
  const at = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
  let id = 0;
  const waiting = new Map();
  let buffer = '';
  const problems = [];
  let chooser = null;
  let sid;
  const listeners = [];
  chrome.stdio[4].on('data', (chunk) => {
    buffer += chunk.toString();
    let end;
    while ((end = buffer.indexOf('\0')) >= 0) {
      const m = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (m.id && waiting.has(m.id)) {
        waiting.get(m.id)(m);
        waiting.delete(m.id);
        continue;
      }
      for (const listener of listeners) listener(m);
      if (m.method === 'Page.javascriptDialogOpening') { console.log('DIALOG: ' + m.params.message); problems.push('dialog: ' + m.params.message); send('Page.handleJavaScriptDialog', { accept: true }, m.sessionId); }
      if (m.method === 'Page.fileChooserOpened') chooser = m.params;
      if (m.method === 'Runtime.exceptionThrown')
        problems.push('exception: ' + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
      if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type))
        problems.push(`console.${m.params.type}: ` + m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300));
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((r) => {
      const i = ++id;
      waiting.set(i, r);
      chrome.stdio[3].write(JSON.stringify({ id: i, method, params, sessionId }) + '\0');
    });
  const within = (p, ms, label) => Promise.race([p, new Promise((_, j) => setTimeout(() => j(new Error('timeout: ' + label)), ms))]);
  const cmd = (m, p) => send(m, p, sid);
  const ev = async (expression) => {
    const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error('eval: ' + r.result.exceptionDetails.exception?.description);
    return r.result?.result?.value;
  };
  /** Saves a screenshot of the page as `name` in `outDir`; returns its path, or null if the page would not draw. */
  const shot = async (name, params = {}) => { console.log(`${at()} shot ${name}`);
    const capture = () => within(cmd('Page.captureScreenshot', { format: 'png', ...params }), 8000, 'screenshot ' + name);
    let r; try { r = await capture().catch(async () => { await sleep(1000); return capture(); }); } catch (e) { const alive = await within(cmd('Runtime.evaluate', { expression: 'document.title', returnByValue: true }), 5000, 'probe').then(() => 'page answers', (x) => 'page stuck: ' + x.message); console.log('SCREENSHOT TIMEOUT ' + name + ' / ' + alive); problems.push('screenshot timeout ' + name + ' / ' + alive); return null; }
    const file = join(outDir, name);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, Buffer.from(r.result.data, 'base64'));
    return file;
  };
  const body = () => ev('document.body.textContent');
  const waitFor = async (text, ms = 20000) => {
    for (let t = 0; t < ms; t += 200) {
      if ((await body())?.toLowerCase().includes(text.toLowerCase())) return true;
      await sleep(200);
    }
    return false;
  };
  const check = (label, ok) => {
    console.log(`${at()} ${ok ? 'PASS' : 'FAIL'} ${label}`);
    if (!ok) problems.push('FAILED CHECK: ' + label);
    return !!ok;
  };
  const clickText = (selector, text) =>
    ev(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.textContent.includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`);
  const center = (selector, index = 0) =>
    ev(`(() => { const el = document.querySelectorAll(${JSON.stringify(selector)})[${index}]; if (!el) return null; const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  async function key(k, modifiers = 0) {
    const [code, vk] = KEYS[k] ?? [/^[0-9]$/.test(k) ? `Digit${k}` : `Key${k.toUpperCase()}`, k.toUpperCase().charCodeAt(0)];
    const text = k.length === 1 && !(modifiers & 2) ? k : undefined;
    await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers, text });
    await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers });
    await sleep(150);
  }
  async function mouse(x, y, modifiers = 0) {
    for (const type of ['mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, modifiers });
    await sleep(150);
  }
  /** A stroke on the canvas between two points (fractions of it), as the mouse or the pen. */
  async function stroke(rect, from, to, pointerType = 'mouse') {
    const pt = (f) => [rect.x + rect.w * f[0], rect.y + rect.h * f[1]];
    const [x1, y1] = pt(from);
    const [x2, y2] = pt(to);
    const pen = pointerType === 'pen';
    await cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', buttons: 1, clickCount: 1, ...(pen ? { pointerType: 'pen', force: 0.4 } : {}) });
    for (let i = 1; i <= 12; i++)
      await cmd('Input.dispatchMouseEvent', {
        type: 'mouseMoved', x: x1 + ((x2 - x1) * i) / 12, y: y1 + ((y2 - y1) * i) / 12, button: 'left', buttons: 1,
        ...(pen ? { pointerType: 'pen', force: 0.3 + i / 20 } : {}),
      });
    await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', buttons: 0, clickCount: 1, ...(pen ? { pointerType: 'pen' } : {}) });
    await sleep(120);
  }
  return {
    onEvent: (listener) => listeners.push(listener),
    proc: chrome, send, within, cmd, ev, shot, body, waitFor, check, clickText, center, key, mouse, stroke, at, problems,
    /** The session of the page the helpers talk to. */
    get sid() { return sid; },
    set sid(v) { sid = v; },
    /** The last file chooser Chrome opened (with `Page.setInterceptFileChooserDialog` on), or null. */
    get chooser() { return chooser; },
    set chooser(v) { chooser = v; },
  };
}
