// End-to-end check of Study in headless Chrome: `npm run e2e` in reader/ after `npm run build`.
// Chrome is driven over its DevTools pipe and loads the built extension itself (branded Chrome ignores
// --load-extension), in a throwaway profile, so the learner's own Chrome and data are never touched. It goes through
// the sections as a learner would, checks what each shows, saves screenshots to reader/.e2e/ and lists any page
// errors. CHROME overrides Chrome's path.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const READER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(READER, '.e2e');
mkdirSync(OUT, { recursive: true });
// Chrome wants forward slashes in the extension's path.
// A copy of the build with the "any page" permission already granted: Chrome's permission prompt can't be answered
// headless, and the optional permission is what a learner grants there. Everything else in the build is as it is.
rmSync(join(OUT, 'extension'), { recursive: true, force: true });
cpSync(join(READER, '.output', 'chrome-mv3'), join(OUT, 'extension'), { recursive: true });
const manifestFile = join(OUT, 'extension', 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
manifest.host_permissions.push(...manifest.optional_host_permissions);
writeFileSync(manifestFile, JSON.stringify(manifest));
const EXT = join(OUT, 'extension').split('\\').join('/');
const profile = mkdtempSync(join(OUT, 'profile-'));
const chrome = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--mute-audio', '--window-size=1400,900', 'about:blank',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const t0 = Date.now();
const at = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let id = 0;
const waiting = new Map();
let buffer = '';
const problems = [];
let chooser = null;
class Done extends Error {}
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

let sid;
const within = (p, ms, label) => Promise.race([p, new Promise((_, j) => setTimeout(() => j(new Error('timeout: ' + label)), ms))]);
const cmd = (m, p) => send(m, p, sid);
const ev = async (expression) => {
  const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error('eval: ' + r.result.exceptionDetails.exception?.description);
  return r.result?.result?.value;
};
const shot = async (name) => { console.log(`${at()} shot ${name}`);
  let r; try { r = await within(cmd('Page.captureScreenshot', { format: 'png' }), 8000, 'screenshot ' + name).catch(async () => { await sleep(1000); return within(cmd('Page.captureScreenshot', { format: 'png' }), 8000, 'screenshot ' + name); }); } catch (e) { const alive = await within(cmd('Runtime.evaluate', { expression: 'document.title', returnByValue: true }), 5000, 'probe').then(() => 'page answers', (x) => 'page stuck: ' + x.message); console.log('SCREENSHOT TIMEOUT ' + name + ' / ' + alive); problems.push('screenshot timeout ' + name + ' / ' + alive); return; }
  writeFileSync(join(OUT, name), Buffer.from(r.result.data, 'base64'));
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
};
const clickText = (selector, text) =>
  ev(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.textContent.includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`);
const center = (selector, index = 0) =>
  ev(`(() => { const el = document.querySelectorAll(${JSON.stringify(selector)})[${index}]; if (!el) return null; const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
const KEYS = { '[': ['BracketLeft', 219], ']': ['BracketRight', 221], ' ': ['Space', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], ArrowDown: ['ArrowDown', 40], ArrowRight: ['ArrowRight', 39], Backspace: ['Backspace', 8] };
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
  const at = (f) => [rect.x + rect.w * f[0], rect.y + rect.h * f[1]];
  const [x1, y1] = at(from);
  const [x2, y2] = at(to);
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
const counter = () => ev(`document.querySelector('.board-counter')?.textContent ?? ''`);


/** The clip's WebM as an .mkv with a Japanese text track added (docs/pc-sources.md V9): the track in Tracks, the lines in a cluster at the end. */
function withEmbeddedSubtitles(webm) {
  const idBytes = (id) => { const out = []; for (let n = id; n > 0; n = Math.floor(n / 256)) out.unshift(n % 256); return out; };
  const size4 = (n) => [0x10 | ((n >> 24) & 0x0f), (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const el = (id, payload) => [...idBytes(id), ...size4(payload.length), ...payload];
  const num = (id, n) => el(id, [n]);
  const str = (id, s) => el(id, [...Buffer.from(s)]);
  const bytes = [...webm];
  // Find Tracks (0x1654AE6B) among the Segment's first elements.
  let pos = 0;
  const readId = () => { let len = 1; while (!(bytes[pos] & (0x80 >> (len - 1)))) len++; let id = 0; for (let i = 0; i < len; i++) id = id * 256 + bytes[pos + i]; pos += len; return id; };
  const readSize = () => { let len = 1; while (!(bytes[pos] & (0x80 >> (len - 1)))) len++; let v = bytes[pos] & (0xff >> len); let ones = v === (0xff >> len); for (let i = 1; i < len; i++) { v = v * 256 + bytes[pos + i]; if (bytes[pos + i] !== 255) ones = false; } pos += len; return ones ? null : v; };
  readId(); const headerSize = readSize(); pos += headerSize;
  if (readId() !== 0x18538067) throw new Error('no Segment');
  const segmentSizeAt = pos;
  readSize();
  const segmentDataStart = pos;
  if (segmentDataStart - segmentSizeAt !== 8) throw new Error('unexpected Segment size length');
  let tracksAt = -1, tracksEnd = -1;
  while (pos < bytes.length) {
    const start = pos; const id = readId(); const size = readSize();
    if (id === 0x1654ae6b) { tracksAt = start; tracksEnd = pos + size; break; }
    if (id === 0x1f43b675 || size === null) break;
    pos += size;
  }
  if (tracksAt < 0) throw new Error('no Tracks');
  const entry = el(0xae, [...num(0xd7, 9), ...el(0x73c5, [9]), ...num(0x83, 17), ...str(0x86, 'S_TEXT/UTF8'), ...str(0x22b59c, 'jpn'), ...str(0x536e, '日本語')]);
  // The Tracks header is the id and size just read; its payload runs to tracksEnd.
  pos = tracksAt; readId(); readSize(); const payloadStart = pos;
  const tracks = el(0x1654ae6b, [...bytes.slice(payloadStart, tracksEnd), ...entry]);
  const group = (rel, text, duration) => el(0xa0, [...el(0xa1, [0x89, (rel >> 8) & 255, rel & 255, 0, ...Buffer.from(text)]), ...el(0x9b, [(duration >> 8) & 255, duration & 255])]);
  const cluster = el(0x1f43b675, [...el(0xe7, [0x03, 0xe8]), ...group(0, '埋め込みの字幕です。', 4000), ...group(5000, '二行目の字幕です。', 3000)]);
  const out = Buffer.from([...bytes.slice(0, tracksAt), ...tracks, ...bytes.slice(tracksEnd), ...cluster]);
  // The Segment's size (8 bytes) now covers the added bytes.
  const segmentSize = out.length - segmentDataStart;
  out[segmentSizeAt] = 0x01;
  for (let i = 0; i < 7; i++) out[segmentSizeAt + 7 - i] = Math.floor(segmentSize / 256 ** i) % 256;
  return out;
}

/** The local video page (docs/pc-sources.md V3): a short WebM made in the page, a subtitle file dropped on it, the timing keys. */
async function playerChecks() {
  const origin = await ev('location.origin');
  await cmd('Page.navigate', { url: origin + '/player.html' });
  check('the player opens at its start screen', await waitFor('Watch a video from your computer', 20000));
  await cmd('Page.bringToFront');
  await shot('40-player-start.png');
  // A 9 s clip, recorded from a canvas. MediaRecorder's WebM has no index, so it plays but may not seek.
  const b64 = await ev(`(async () => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 180;
    const g = c.getContext('2d');
    const rec = new MediaRecorder(c.captureStream(15), { mimeType: 'video/webm' });
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise((r) => (rec.onstop = r));
    rec.start();
    const t0 = performance.now();
    await new Promise((done) => { const draw = () => { g.fillStyle = 'hsl(' + (((performance.now() - t0) / 8) % 360) + ',55%,35%)'; g.fillRect(0, 0, 320, 180); if (performance.now() - t0 < 9000) requestAnimationFrame(draw); else done(); }; draw(); });
    rec.stop(); await stopped;
    const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
    let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  })()`);
  const clip = join(OUT, 'clip.webm').split('\\').join('/');
  const srt = join(OUT, 'clip.srt').split('\\').join('/');
  writeFileSync(clip, Buffer.from(b64, 'base64'));
  writeFileSync(srt, '1\n00:00:00,000 --> 00:00:06,000\n日本語を勉強しています。\n\n2\n00:00:06,000 --> 00:01:00,000\n今日はいい天気ですね。\n');
  const chooseVideo = async (path = clip) => {
    // Under load the first click right after a navigation can open no chooser (seen in full runs): click again.
    chooser = null;
    for (let attempt = 0; attempt < 3 && !chooser; attempt++) {
      const [x, y] = await center('.pl-start-actions .pl-button');
      await mouse(x, y);
      for (let t = 0; t < 5000 && !chooser; t += 100) await sleep(100);
    }
    if (!chooser) return false;
    await cmd('DOM.setFileInputFiles', { files: [path], backendNodeId: chooser.backendNodeId });
    return true;
  };
  await cmd('Page.setInterceptFileChooserDialog', { enabled: true });
  check('Open a video opens the file chooser', await chooseVideo());
  check('the video is shown with its name', await waitFor('clip', 10000));
  await sleep(500);
  const stageShown = await ev(`!document.querySelector('.pl-stage').hidden && document.querySelector('.pl-video').videoWidth === 320`);
  check('the stage shows and Chrome decodes the picture', stageShown);
  const shadowText = (host, selector) => ev(`document.querySelector('.${host}').shadowRoot.querySelector('${selector}')?.textContent ?? ''`);
  const buttonTitle = () => ev(`document.querySelector('.pl-control-host').shadowRoot.querySelector('.onigi-control-button')?.title ?? ''`);
  check('without a subtitle file the button says so', (await buttonTitle()).includes('no subtitles'));
  check('a WebM with no subtitles opens quietly (no scan note)', !/subtitle|Reading/i.test(await shadowText('pl-overlay-host', '.onigi-note')));
  // A subtitle file dropped on the picture.
  const [px, py] = await center('.pl-picture');
  for (const type of ['dragEnter', 'dragOver', 'drop'])
    await cmd('Input.dispatchDragEvent', { type, x: px, y: py, data: { items: [], files: [srt], dragOperationsMask: 1 } });
  const loaded = async (text) => { for (let t = 0; t < 8000; t += 200) { if ((await buttonTitle()).includes(text)) return true; await sleep(200); } return false; };
  check('a dropped .srt is read: two lines', await loaded('2 lines'));
  await sleep(600);
  check('the line is drawn over the picture, word by word', (await ev(`document.querySelector('.pl-overlay-host').shadowRoot.querySelectorAll('.onigi-line .onigi-token').length`)) >= 2 && (await shadowText('pl-overlay-host', '.onigi-line')).includes('しています'));
  await shot('41-player-line.png');
  // The timing keys: ] five times is half a second later.
  for (let i = 0; i < 5; i++) await key(']');
  check('] moves the file later, with a note', (await shadowText('pl-overlay-host', '.onigi-note')).includes('+0.5 s'));
  await key('g');
  await sleep(500);
  check('G opens the transcript beside the video with both lines', await ev(`document.querySelector('.pl-side').classList.contains('open') && document.querySelector('.pl-side > div').shadowRoot.querySelectorAll('.panel-lines li[data-line]').length === 2`));
  check('each line has "this line starts now"', await ev(`document.querySelector('.pl-side > div').shadowRoot.querySelectorAll('.panel-sync').length === 2`));
  await shot('42-player-transcript.png');
  // Opening the same video again: the file and its timing come back by themselves.
  await sleep(800);
  await cmd('Page.navigate', { url: origin + '/player.html' });
  await waitFor('Watch a video from your computer', 20000);
  await chooseVideo();
  check('the same video opens ready: its file and timing remembered', await loaded('2 lines'));
  await key('[');
  check('timing carries on from the remembered half second', (await shadowText('pl-overlay-host', '.onigi-note')).includes('+0.4 s'));
  // An .mkv with a Japanese text track (V9): its lines are read from inside the file, without a subtitle file.
  const mkv = join(OUT, 'clip2.mkv').split('\\').join('/');
  writeFileSync(mkv, withEmbeddedSubtitles(Buffer.from(b64, 'base64')));
  await cmd('Page.navigate', { url: origin + '/player.html' });
  await waitFor('Watch a video from your computer', 20000);
  check('the file chooser opens for the .mkv', await chooseVideo(mkv));
  check('an .mkv opens', await waitFor('clip2', 10000));
  check('its embedded Japanese track is read: two lines', await loaded('2 lines'));
  await sleep(300);
  if (!(await ev(`document.querySelector('.pl-side').classList.contains('open')`))) await key('g');
  await sleep(500);
  check('the transcript shows the lines from inside the file', (await ev(`document.querySelector('.pl-side > div').shadowRoot.querySelector('.panel-lines')?.textContent ?? ''`)).includes('埋め込みの字幕です'));
  await shot('57-player-mkv.png');
  await cmd('Page.setInterceptFileChooserDialog', { enabled: false });
}

/** Any page (docs/pc-sources.md V6): Shift + hover on a Japanese article opens the word popup, V saves it with its page as the source, and the toolbar popup's underline marks the page without touching its markup. */
const ARTICLE = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>テスト記事</title>
<style>body{font:24px/1.9 sans-serif;margin:40px;max-width:760px}</style></head><body>
<h1>見出し</h1>
<p id="p1">今日は<ruby>天気<rt>てんき</rt></ruby>がいいので、公園で日本語を勉強しています。明日は雨が降るでしょう。</p>
<p id="p2">これは新しい本です。<b>とても</b>面白いです。</p>
<p>English only paragraph.</p>
<input id="field" value="入力欄の日本語">
</body></html>`;

async function anyPageChecks() {
  const studySid = sid;
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(ARTICLE);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const { result } = await send('Target.createTarget', { url: base + '/article.html?id=7&t=1#frag' });
  const pageSid = (await send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  const pcmd = (m, p) => send(m, p, pageSid);
  const pev = async (expression) => {
    const r = await pcmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error('page eval: ' + r.result.exceptionDetails.exception?.description);
    return r.result?.result?.value;
  };
  await pcmd('Runtime.enable');
  await pcmd('Page.enable');
  await pcmd('DOM.enable');
  await pcmd('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
  await pcmd('Emulation.setFocusEmulationEnabled', { enabled: true });
  await pcmd('Page.bringToFront');
  for (let t = 0; t < 10000 && (await pev('document.readyState')) !== 'complete'; t += 200) await sleep(200);
  const pageShot = async (name) => {
    const r = await within(pcmd('Page.captureScreenshot', { format: 'png' }), 8000, 'screenshot ' + name);
    writeFileSync(join(OUT, name), Buffer.from(r.result.data, 'base64'));
  };
  const bodyBefore = await pev('document.body.innerHTML');
  const rectOf = (needle) =>
    pev(`(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const i = n.data.indexOf(${JSON.stringify(needle)}); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + ${needle.length}); const b = r.getBoundingClientRect(); return [b.x + b.width / 4, b.y + b.height / 2]; } } return null; })()`);
  const cardHtml = async () => {
    const doc = await pcmd('DOM.getDocument', { depth: -1, pierce: true });
    const find = (n) => {
      if (n.nodeName === 'ONIGI-READER-CARD') return n;
      for (const c of [...(n.children ?? []), ...(n.shadowRoots ?? [])]) {
        const found = find(c);
        if (found) return found;
      }
      return null;
    };
    const container = find(doc.result.root)?.shadowRoots?.[0]?.children?.find((c) => c.nodeName === 'DIV');
    if (!container) return '';
    return (await pcmd('DOM.getOuterHTML', { backendNodeId: container.backendNodeId })).result?.outerHTML ?? '';
  };
  const cardHas = async (text, ms = 20000) => {
    for (let t = 0; t < ms; t += 250) {
      if ((await cardHtml()).includes(text)) return true;
      await sleep(250);
    }
    return false;
  };
  const pkey = async (k, modifiers = 0) => {
    const code = k.length === 1 ? `Key${k.toUpperCase()}` : k === 'Enter' ? 'Enter' : k === 'Escape' ? 'Escape' : k;
    const vk = { Enter: 13, Escape: 27, Shift: 16 }[k] ?? k.toUpperCase().charCodeAt(0);
    await pcmd('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers, text: k.length === 1 ? k : undefined });
    await pcmd('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers });
    await sleep(200);
  };
  const SHIFT = 8;

  // Nothing is loaded before the first Shift: no card on the page.
  check('before Shift the page has no card', (await cardHtml()) === '');
  // Shift + hover over 公園: the bootstrap asks the background for the script, which looks the word up.
  const [x, y] = await rectOf('公園');
  await pcmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: SHIFT });
  for (let i = 0; i < 3; i++) {
    await pcmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + i, y, modifiers: SHIFT });
    await sleep(200);
  }
  check('Shift + hover opens the word popup', await cardHas('popup-head'));
  const html = await cardHtml();
  check('the popup is about 公園 (park), picked from the whole sentence', html.includes('こうえん') && html.includes('(public) park'));
  check('the word under the pointer is marked on the page', await pev(`CSS.highlights.has('onigi-hover')`));
  await pageShot('50-anypage-popup.png');
  check('the page itself is unchanged', (await pev('document.body.innerHTML')) === bodyBefore);

  // A word with furigana: the <rt> is not part of the sentence, and 勉強 is found after it.
  const [x2, y2] = await rectOf('勉強');
  await pcmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x2, y: y2, modifiers: SHIFT });
  await sleep(300);
  await pcmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x2 + 1, y: y2, modifiers: SHIFT });
  check('moving to another word of the sentence changes the popup', await cardHas('勉強'));
  // Esc closes it.
  await pkey('Escape');
  check('Esc closes the popup and takes the mark off the word', !(await cardHtml()).includes('onigi-popup') && !(await pev(`CSS.highlights.has('onigi-hover')`)));

  // Save: V has no remembered choice yet, so the picker opens; Enter saves with the line.
  await pcmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x2 + 2, y: y2, modifiers: SHIFT });
  await cardHas('popup-head', 8000);
  await pkey('v');
  check('V opens "Save to…" for the word', await cardHas('save-picker', 8000));
  await pkey('Enter');
  check('Enter saves it', await cardHas('Saved', 8000));
  const saved = await within(
    send('Runtime.evaluate', {
      expression: `new Promise((resolve, reject) => {
        const port = chrome.runtime.connect({ name: 'onigi-reader:db' });
        port.onMessage.addListener((m) => {
          if (m.kind === 'status') { if (m.status.kind !== 'ready') return reject(new Error(m.status.kind)); port.postMessage({ id: 1, kind: 'sql', op: 'all', sql: "SELECT source_kind, source_ref, source_title, text, word_id FROM mined_sentences WHERE source_kind = 'web'", params: [] }); }
          else if (m.id === 1) { port.disconnect(); m.ok ? resolve(m.value) : reject(new Error(m.error)); }
        });
      })`,
      awaitPromise: true,
      returnByValue: true,
    }, studySid),
    10000,
    'saved lines',
  );
  const lines = saved.result?.result?.value ?? [];
  check(
    'the saved line is a web line: this page (no fragment) as the source, its title, the sentence',
    lines.length === 1 && lines[0].source_ref === `${base}/article.html?id=7&t=1` && lines[0].source_title === 'テスト記事' && lines[0].text.includes('公園で日本語を勉強しています') && lines[0].word_id > 0,
  );
  await pkey('Escape');

  // Underline this page: the toolbar popup's calls, from an extension page, on the article's tab.
  const tabOf = await within(
    send('Runtime.evaluate', {
      expression: `chrome.tabs.query({ url: ${JSON.stringify(base + '/*')} }).then((tabs) => tabs[0]?.id ?? null)`,
      awaitPromise: true,
      returnByValue: true,
    }, studySid),
    8000,
    'tab id',
  );
  const tabId = tabOf.result?.result?.value;
  check('the article is a tab the extension can reach', Number.isInteger(tabId));
  const command = async (name) => {
    const r = await send('Runtime.evaluate', {
      expression: `chrome.runtime.sendMessage({ type: 'onigi-reader:anypage-inject', tabId: ${tabId} }).then(() => chrome.tabs.sendMessage(${tabId}, { type: 'onigi-reader:anypage', command: ${JSON.stringify(name)} }, { frameId: 0 }))`,
      awaitPromise: true,
      returnByValue: true,
    }, studySid);
    return r.result?.result?.value;
  };
  await command('underline');
  let status = null;
  for (let t = 0; t < 30000; t += 400) {
    status = await command('status');
    if (status?.state === 'done' || status?.state === 'error') break;
    await sleep(400);
  }
  check(`the page is read (${JSON.stringify(status)})`, status?.state === 'done' && status.words >= 8);
  const marks = await pev(`({ fresh: CSS.highlights.get('onigi-new')?.size ?? 0, learning: CSS.highlights.get('onigi-learning')?.size ?? 0 })`);
  check(`new words are underlined (${marks.fresh}) and the saved word is dotted as learning (${marks.learning})`, marks.fresh >= 5 && marks.learning >= 1);
  check('the English paragraph and the field are left alone', status.words < 30);
  await pageShot('51-anypage-underlined.png');
  check('underlining changed nothing in the page', (await pev('document.body.innerHTML')) === bodyBefore);
  await command('clear');
  check('Remove underlines clears them', (await pev(`CSS.highlights.has('onigi-new') || CSS.highlights.has('onigi-learning')`)) === false);
  server.close();
}

/** A small EPUB (a ZIP with a package file, two chapters and a cover with no Japanese), made by hand for the text reader (V10). */
function makeEpub() {
  const files = {
    mimetype: 'application/epub+zip',
    'META-INF/container.xml': '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    'OEBPS/content.opf': '<?xml version="1.0"?><package><metadata><dc:title>テスト小説</dc:title></metadata><manifest><item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="cover"/><itemref idref="c1"/><itemref idref="c2"/></spine></package>',
    'OEBPS/cover.xhtml': '<html><body><p>Cover</p></body></html>',
    'OEBPS/ch1.xhtml': '<html><body><h1>第一章</h1><p>私は毎日、<ruby>駅<rt>えき</rt></ruby>まで歩きます。</p></body></html>',
    'OEBPS/ch2.xhtml': '<html><body><h1>第二章</h1><p>二つ目の章は短いです。</p></body></html>',
  };
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content);
    const data = deflateRawSync(raw);
    const nameBytes = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    chunks.push(local, nameBytes, data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(raw.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, directory, end]);
}

/** The text reader (docs/pc-sources.md V7): a pasted text is underlined with its %, a click opens the card, V + Enter saves a `text` line, and it is listed under Recent. */
async function textChecks() {
  const origin = await ev('location.origin');
  await cmd('Page.navigate', { url: origin + '/text.html' });
  check('the text reader opens', await waitFor('Paste Japanese text', 20000));
  await cmd('DOM.enable');
  await cmd('Page.bringToFront');
  check('Read waits for a text', await ev(`document.querySelector('.tx-actions .button:not(.quiet)').disabled`));
  await ev(`document.querySelector('textarea').focus()`);
  await cmd('Input.insertText', { text: '今日は天気がいいので、公園で日本語を勉強しています。\n明日は雨が降るでしょう。' });
  await sleep(200);
  const [rx, ry] = await center('.tx-actions .button:not(.quiet)');
  await mouse(rx, ry);
  check('the text is read with its share known', await waitFor('% known', 30000));
  check('its words are underlined', (await ev(`CSS.highlights.get('onigi-new')?.size ?? 0`)) >= 5);
  await shot('53-text-reader.png');
  const cardHtml = async () => {
    const doc = await cmd('DOM.getDocument', { depth: -1, pierce: true });
    const find = (n) => {
      if (n.nodeName === 'ONIGI-READER-CARD') return n;
      for (const c of [...(n.children ?? []), ...(n.shadowRoots ?? [])]) {
        const found = find(c);
        if (found) return found;
      }
      return null;
    };
    const container = find(doc.result.root)?.shadowRoots?.[0]?.children?.find((c) => c.nodeName === 'DIV');
    if (!container) return '';
    return (await cmd('DOM.getOuterHTML', { backendNodeId: container.backendNodeId })).result?.outerHTML ?? '';
  };
  const cardHas = async (text, ms = 15000) => {
    for (let t = 0; t < ms; t += 250) {
      if ((await cardHtml()).includes(text)) return true;
      await sleep(250);
    }
    return false;
  };
  const [wx, wy] = await ev(`(() => { const w = document.createTreeWalker(document.querySelector('.tx-article'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const i = n.data.indexOf('公園'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 2); const b = r.getBoundingClientRect(); return [b.x + b.width / 4, b.y + b.height / 2]; } } return null; })()`);
  await mouse(wx, wy);
  check('a click on a word opens its card', (await cardHas('popup-head')) && (await cardHtml()).includes('(public) park'));
  await shot('54-text-card.png');
  await key('v');
  await cardHas('save-picker', 8000);
  await key('Enter');
  check('V and Enter save the word', await cardHas('Saved', 8000));
  const lines = await ev(`new Promise((resolve, reject) => {
    const port = chrome.runtime.connect({ name: 'onigi-reader:db' });
    port.onMessage.addListener((m) => {
      if (m.kind === 'status') { if (m.status.kind !== 'ready') return reject(new Error(m.status.kind)); port.postMessage({ id: 1, kind: 'sql', op: 'all', sql: "SELECT source_ref, source_title, text FROM mined_sentences WHERE source_kind = 'text'", params: [] }); }
      else if (m.id === 1) { port.disconnect(); m.ok ? resolve(m.value) : reject(new Error(m.error)); }
    });
  })`);
  check('the saved line is a text line with the text as its source', lines.length === 1 && /^t[0-9a-f]{8}[0-9a-z]+$/.test(lines[0].source_ref) && lines[0].text.includes('公園で日本語を勉強しています'));
  check('the saved word is dotted as learning', (await ev(`CSS.highlights.get('onigi-learning')?.size ?? 0`)) >= 1);
  await key('Escape');
  await clickText('button', 'Texts');
  check('back at the start, the text is listed under Recent with its share', await waitFor('% known', 5000) && (await body()).includes('今日は天気がいいので'));
  await shot('55-text-recent.png');
  // Opening it from Recent reads it again.
  await clickText('.tx-recent button.open', '今日は');
  check('a recent text opens again', await waitFor('% known', 30000) && (await ev(`document.querySelectorAll('.tx-article p').length`)) === 2);
  // An EPUB (V10): chosen through the real file chooser, its chapters listed, one read, the next one, and back.
  const epub = join(OUT, 'book.epub').split('\\').join('/');
  writeFileSync(epub, makeEpub());
  await clickText('button', 'Texts');
  await waitFor('Open a .txt or .epub', 5000);
  await cmd('Page.setInterceptFileChooserDialog', { enabled: true });
  chooser = null;
  await clickText('button', 'Open a .txt or .epub');
  for (let w = 0; w < 5000 && !chooser; w += 100) await sleep(100);
  check('Open a .txt or .epub opens the file chooser', !!chooser);
  if (chooser) await cmd('DOM.setFileInputFiles', { files: [epub], backendNodeId: chooser.backendNodeId });
  await cmd('Page.setInterceptFileChooserDialog', { enabled: false });
  check('the book is listed with its two Japanese chapters (the cover is left out)', (await waitFor('2 chapters', 10000)) && (await body()).includes('テスト小説') && (await body()).includes('第二章'));
  await shot('58-epub-chapters.png');
  await clickText('.tx-recent button.open', '第一章');
  check('a chapter is read, furigana left out of its text', (await waitFor('% known', 30000)) && (await ev(`document.querySelector('.tx-article').textContent`)).includes('駅まで歩きます'));
  check('Next chapter is offered', (await body()).includes('Next chapter'));
  await clickText('button', 'Next chapter');
  check('Next chapter reads the second chapter', await waitFor('% known', 30000) && (await ev(`document.querySelector('.tx-article').textContent`)).includes('二つ目の章'));
  await clickText('button', 'Chapters');
  check('back to the chapter list', await waitFor('2 chapters', 5000));
  await clickText('button', 'Texts');
  // Looked up 3+ (V8): opening a card counted a lookup, and a new word looked up three times is in Words.
  const looked = await ev(`chrome.storage.local.get('onigi-reader:lookups').then((r) => Object.values(r['onigi-reader:lookups'] ?? {}).map((e) => e.n))`);
  check('opening a word card counted a lookup', looked.length >= 1 && looked.every((n) => n >= 1));
  const weather = await ev(`new Promise((resolve, reject) => {
    const port = chrome.runtime.connect({ name: 'onigi-reader:db' });
    port.onMessage.addListener((m) => {
      if (m.kind === 'status') { if (m.status.kind !== 'ready') return reject(new Error(m.status.kind)); port.postMessage({ id: 1, kind: 'sql', op: 'all', sql: "SELECT id FROM words WHERE word = '天気' LIMIT 1", params: [] }); }
      else if (m.id === 1) { port.disconnect(); m.ok ? resolve(m.value[0]?.id) : reject(new Error(m.error)); }
    });
  })`);
  await ev(`chrome.storage.local.set({ 'onigi-reader:lookups': { [${weather}]: { n: 3, at: Date.now() } } })`);
  await cmd('Page.navigate', { url: (await ev('location.origin')) + '/study.html#/words' });
  check('Words opens', await waitFor('Next to learn', 30000));
  await clickText('.segmented button', 'Looked up 3+');
  check('Looked up 3+ lists a new word looked up 3 times, with its count', (await waitFor('×3', 15000)) && (await body()).includes('天気'));
  await shot('56-words-looked-up.png');
}

/**
 * The PC file and the backup folder (docs/pc-reader.md 6.2). `ONLY=data npm run e2e` runs just this. A PC with history in
 * the extension's storage downloads its PC file, the storage is wiped (as removing the extension does), the file is
 * loaded, and the history is back; then a folder is chosen (Chrome's chooser can't be answered headless, so the chooser is
 * replaced by a folder in the extension's own file system, which behaves like any other directory handle) and gets today's
 * two files, and older copies beyond a week are pruned without touching other files.
 */
async function dataChecks() {
  const setFile = async (selector, path) => {
    await cmd('DOM.enable');
    const doc = await cmd('DOM.getDocument', { depth: 0 });
    const node = await cmd('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector });
    await cmd('DOM.setFileInputFiles', { files: [path], nodeId: node.result.nodeId });
  };
  const hookBlobs = () => ev(`(() => { window.__blobs = []; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { b.text().then((t) => window.__blobs.push(t)); return make(b); }; })()`);
  const stored = (key) => ev(`chrome.storage.local.get(${JSON.stringify(key)}).then((r) => r[${JSON.stringify(key)}] ?? null)`);
  const folderNames = () =>
    ev(`(async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('e2e-backups', { create: true }); const names = []; for await (const [name, handle] of dir.entries()) if (handle.kind === 'file') names.push(name); return names.sort(); })()`);
  const today = await ev(`(() => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })()`);

  check('Today opens', await waitFor('Kanji of the day', 60000));
  await ev(`location.hash = '/data'`);
  check('Data has the PC file and the backup folder', (await waitFor('Download the PC file', 20000)) && (await body()).includes('Choose a backup folder'));
  await shot('60-data-pc-file.png');

  // History in the extension's storage: two purchases, two days of Stats, lookups, a watched video, a subtitle file, a text, a choice.
  const history = {
    shop: { version: 1, purchases: [{ item: 'theme-sumi', price: 80, at: '2026-11-01T10:00:00.000Z' }, { item: 'tama-tenugui', price: 200, at: '2026-11-02T10:00:00.000Z' }], placements: {}, worn: {}, choices: { theme: 'theme-sumi' }, seenStockStation: 0, updatedAt: '2026-11-02T10:00:00.000Z' },
    stats: { version: 1, days: { '2026-10-30': { known: 90, words: 250 }, '2026-10-31': { known: 95, words: 260 } } },
    watchLog: { version: 1, entries: { 'youtube:e2eVideo': { site: 'youtube', videoId: 'e2eVideo', title: 'An e2e video', show: 'An e2e channel', seconds: { '2026-11-01': 600 }, words: 80, known: 50, firstAt: '2026-11-01T09:00:00.000Z', at: '2026-11-01T09:30:00.000Z' } } },
    'onigi-reader:lookups': { 1001: { n: 4, at: 1760000000000 }, 1002: { n: 2, at: 1760000001000 } },
    'onigi-reader:wordTally': { 1001: { 'youtube:e2eVideo': 3 } },
    'onigi-reader:song-memory': [['youtube:e2eSong', { offsetMs: -400 }]],
    'onigi-reader:file-memory': [['ep:file:e2e', { offsetMs: 250, name: 'e2e.srt', hasText: true }]],
    'onigi-reader:file-text:ep:file:e2e': '1\n00:00:01,000 --> 00:00:02,000\nテスト\n',
    'onigi-reader:text-recent': [{ id: 'te2e', title: 'An e2e text', text: '日本語のテスト', at: 1760000000000, counts: null }],
    'onigi-reader:english': true,
    daily: { day: '2026-11-02', auto: 3, levels: { hive: 4 }, relaxed: true },
    // Not carried:
    'onigi-reader:lrclib': { cached: true },
    linkStatus: { state: 'off', message: null, lastSyncAt: null },
  };
  await ev(`chrome.storage.local.set(${JSON.stringify(history)})`);
  await cmd('Page.reload');
  check('Data opens again with that history', await waitFor('Download the PC file', 60000));

  await hookBlobs();
  await clickText('button', 'Download the PC file');
  await sleep(1200);
  const text = await ev('window.__blobs.at(-1)');
  const file = JSON.parse(text);
  const kinds = Object.keys(file.parts).sort();
  check('the PC file is an onigi-pc file with the history in its parts', file.format === 'onigi-pc' && file.version === 1 && ['fileMemory', 'fileTexts', 'lookups', 'preferences', 'recentTexts', 'shop', 'songMemory', 'stats', 'watchLog', 'wordTally'].every((k) => kinds.includes(k)));
  check('and not the caches', !JSON.stringify(file).includes('lrclib') && !JSON.stringify(file).includes('linkStatus'));
  const PC_FILE = join(OUT, 'pc-file.json');
  writeFileSync(PC_FILE, text);

  // The extension is removed: its storage goes.
  await ev(`chrome.storage.local.clear()`);
  await cmd('Page.reload');
  check('a fresh PC has none of it', (await waitFor('Download the PC file', 60000)) && (await stored('onigi-reader:lookups')) === null && (await stored('shop'))?.purchases?.length !== 2);

  writeFileSync(join(OUT, 'not-an-onigi-file.json'), JSON.stringify({ hello: 'world' }));
  await setFile('[aria-label="PC file"] input[type=file]', join(OUT, 'not-an-onigi-file.json'));
  check('a file that is not an Onigi Reader file is refused plainly', await waitFor('This is not an Onigi Reader file.'));

  await setFile('[aria-label="PC file"] input[type=file]', PC_FILE);
  check('loading the PC file says what it added (Study reloads, the line stays)', await waitFor('Loaded. Added', 30000));
  await sleep(1000);
  await shot('61-data-pc-file-loaded.png');
  const shop = await stored('shop');
  check('the shop is back', shop?.purchases?.length === 2 && shop.choices.theme === 'theme-sumi');
  const days = Object.keys((await stored('stats'))?.days ?? {});
  check('the Stats history is back, with today’s snapshot beside it', days.includes('2026-10-30') && days.includes('2026-10-31') && days.includes(today));
  check('the looked-up words are back', (await stored('onigi-reader:lookups'))?.['1001']?.n === 4);
  check('the watch log is back', (await stored('watchLog'))?.entries?.['youtube:e2eVideo']?.seconds?.['2026-11-01'] === 600);
  check('the subtitle file and its timing are back', (await stored('onigi-reader:file-text:ep:file:e2e'))?.includes('テスト') && (await stored('onigi-reader:file-memory'))?.[0]?.[0] === 'ep:file:e2e');
  check('the recent text, the choices and the Daily levels are back', (await stored('onigi-reader:text-recent'))?.[0]?.id === 'te2e' && (await stored('onigi-reader:english')) === true && (await stored('daily'))?.levels?.hive === 4);
  check('the caches were not carried', (await stored('onigi-reader:lrclib')) === null);

  await ev(`location.hash = '/data'`);
  await waitFor('Load a PC file');
  await setFile('[aria-label="PC file"] input[type=file]', PC_FILE);
  check('loading the same file twice changes nothing', await waitFor('Nothing new in this file.', 15000));

  // A damaged part is left out; the others load.
  const damaged = JSON.parse(text);
  damaged.parts.lookups = [1, 2, 3];
  damaged.parts.stats.days['2026-10-29'] = { known: 80, words: 200 };
  writeFileSync(join(OUT, 'pc-file-damaged.json'), JSON.stringify(damaged));
  await setFile('[aria-label="PC file"] input[type=file]', join(OUT, 'pc-file-damaged.json'));
  check('a damaged part is skipped and said so, the rest still loads', (await waitFor('Left out because they were damaged: looked-up words.', 30000)) && Object.keys((await stored('stats')).days).includes('2026-10-29'));
  await sleep(1500);

  // The backup folder: today's two files, then pruning beyond a week.
  await ev(`location.hash = '/data'`);
  await waitFor('Choose a backup folder');
  await ev(`window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('e2e-backups', { create: true })`);
  // Older copies and a file that is not one, already in the folder.
  await ev(`(async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('e2e-backups', { create: true }); for (const name of ['holiday.txt', 'onigi-pc-2026-01-01-0900.json', ...Array.from({ length: 8 }, (_, i) => 'onigi-pc-2026-02-0' + (i + 1) + '.json')]) { const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); await w.write('old'); await w.close(); } })()`);
  await clickText('button', 'Choose a backup folder');
  check('the chosen folder is named and has a last copy', (await waitFor('Folder: e2e-backups', 30000)) && !(await body()).includes('Last copy: none yet'));
  const names = await folderNames();
  check('it holds today’s KanjiApp backup and PC file', names.includes(`kanjiapp-backup-${today}.json`) && names.includes(`onigi-pc-${today}.json`));
  check('only the newest week of PC copies is kept', names.filter((n) => /^onigi-pc-\d{4}-\d{2}-\d{2}\.json$/.test(n)).length === 7);
  check('a file that is not a copy is left alone', names.includes('holiday.txt') && names.includes('onigi-pc-2026-01-01-0900.json'));
  const copy = JSON.parse(await ev(`(async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('e2e-backups'); return (await (await dir.getFileHandle('onigi-pc-${today}.json')).getFile()).text(); })()`));
  check('the copied PC file is a PC file with the history', copy.format === 'onigi-pc' && !!copy.parts.shop && Object.keys(copy.parts.lookups ?? {}).length === 2);
  const backup = JSON.parse(await ev(`(async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('e2e-backups'); return (await (await dir.getFileHandle('kanjiapp-backup-${today}.json')).getFile()).text(); })()`));
  check('the copied backup is a KanjiApp backup', typeof backup.exportedAt === 'string' && Array.isArray(backup.reviewLog));
  await shot('62-data-backup-folder.png');

  // The next start finds the folder again and does not write a second copy for the same day.
  await ev(`(async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('e2e-backups'); await dir.removeEntry('holiday.txt'); })()`);
  await cmd('Page.reload');
  await waitFor('Folder: e2e-backups', 60000);
  await sleep(1500);
  check('a restart keeps the folder and makes no duplicate', (await folderNames()).filter((n) => n.includes(today)).length === 2);

  await clickText('button', 'Stop');
  check('Stop forgets the folder but leaves its files', (await waitFor('Choose a backup folder', 10000)) && (await folderNames()).includes(`onigi-pc-${today}.json`));
  await ev(`(async () => { await (await navigator.storage.getDirectory()).removeEntry('e2e-backups', { recursive: true }); })()`);
}


try {
  await sleep(1500);
  const loaded = await send('Extensions.loadUnpacked', { path: EXT });
  if (loaded.error) throw new Error(JSON.stringify(loaded.error));
  const url = `chrome-extension://${loaded.result.id}/study.html`;
  const { result } = await send('Target.createTarget', { url });
  sid = (await send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  await cmd('Runtime.enable');
  await cmd('Page.enable');
  // Silent: the system voice (speechSynthesis) ignores --mute-audio, so Study never speaks during the run.
  const SILENT = 'speechSynthesis.speak = () => {};';
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: SILENT });
  await ev(SILENT);
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
  await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  // Headless can treat the tab as in the background (the offscreen document is a page too): then it draws no
  // frames, and simulated input and screenshots wait for one. In front and focused, it draws.
  await cmd('Page.bringToFront');
  await cmd('Emulation.setFocusEmulationEnabled', { enabled: true });

  // `ONLY=player npm run e2e` runs just the local video page.
  if (process.env.ONLY === 'player') {
    await playerChecks();
    throw new Done();
  }
  // `ONLY=data npm run e2e` runs just the PC file and the backup folder.
  if (process.env.ONLY === 'data') {
    await dataChecks();
    throw new Done();
  }
  // `ONLY=text npm run e2e` runs just the text reader.
  if (process.env.ONLY === 'text') {
    await waitFor('Kanji of the day', 60000);
    await textChecks();
    throw new Done();
  }
  // `ONLY=anypage npm run e2e` runs just the any-page check.
  if (process.env.ONLY === 'anypage') {
    await waitFor('Kanji of the day', 60000);
    await anyPageChecks();
    throw new Done();
  }
  // The first start after a build reads the 39 MB dictionary from a cold cache.
  const opened = await waitFor('Kanji of the day', 60000);
  check('Today opens', opened);
  if (!opened) console.log('PAGE SAYS: ' + (await ev('document.body.innerText')).slice(0, 400));
  await shot('01-today.png');

  // Lists: the course lists up to the last lesson.
  await ev(`location.hash = '/lists'`);
  await waitFor('Add course lists');
  await clickText('button', 'Add course lists');
  await waitFor('Core vocabulary');
  await ev(`(() => { const s = document.querySelector('select[aria-label="Up to lesson"]'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, s.options[s.options.length - 1].value); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(300);
  await ev(`document.querySelectorAll('.course .button')[0].click()`);
  check('course lists added', await waitFor('lists made or topped up', 30000));
  await shot('02-lists-courses.png');
  check('a course list opens', (await clickText('.lists-index button', 'MNN')) && (await waitFor('Words ·')));
  await shot('03-list.png');

  // Words: the words met, a row, Ctrl-click, K, right-click.
  await ev(`location.hash = '/words'`);
  await waitFor('Words I');
  await sleep(1000);
  const rows = await ev(`document.querySelectorAll('.word-table tbody tr').length`);
  check(`words met listed (${rows})`, rows > 10);
  let p = await center('.word-table tbody tr', 0);
  await mouse(...p);
  check('word pane opens', await waitFor('Meanings'));
  p = await center('.word-table tbody tr', 2);
  await mouse(...p, 2);
  check('Ctrl-click selects two', await waitFor('2 selected'));
  await key('k');
  check('K marks them known', await waitFor('marked known'));
  await sleep(800);
  await shot('04-words.png');
  const knownDots = await ev(`document.querySelectorAll('.state-dot.known').length`);
  check(`known dots shown (${knownDots})`, knownDots >= 2);
  p = await center('.word-table tbody tr', 4);
  await cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: p[0], y: p[1], button: 'right', clickCount: 1 });
  await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p[0], y: p[1], button: 'right', clickCount: 1 });
  await sleep(300);
  check('right-click menu', await ev(`!!document.querySelector('.context-menu')`));
  await shot('05-words-menu.png');
  await key('Escape');

  // Kanji: open 一, set it to Learning, step on.
  await ev(`location.hash = '/kanji'`);
  await waitFor('Any progress');
  await sleep(800);
  await clickText('.kanji-tile', '一');
  check('kanji pane opens', await waitFor('Readings in words'));
  await sleep(500);
  await clickText('.box-selector button', 'Starting');
  await sleep(1000);
  check('box set', (await ev(`document.querySelector('.box-selector button.on')?.textContent`)) === 'Starting');
  await shot('06-kanji.png');

  // Practice sheet: strokes land in the squares (the pen rule is kept for the writing round, which tests it: it is global) they start in, Undo takes the newest back, Esc closes the sheet only.
  await clickText('.kanji-tools .tool', 'Practice sheet');
  check('practice sheet opens', await waitFor('Nothing here is graded'));
  await sleep(300);
  const sheetRect = await ev(`(() => { const r = document.querySelector('.pen-sheet').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  await stroke(sheetRect, [0.1, 0.1], [0.25, 0.1]);
  await stroke(sheetRect, [0.5, 0.5], [0.6, 0.5]);
  const inked = () => ev(`document.querySelectorAll('.pen-sheet path.ink').length`);
  const drawn = await inked();
  check('two strokes on the sheet', drawn >= 2);
  await shot('06b-practice-sheet.png');
  await key('Backspace');
  check('Undo takes the newest stroke back', (await inked()) < drawn);
  await key('Escape');
  await sleep(300);
  check('Esc closes the sheet and keeps the kanji pane', (await ev(`!document.querySelector('.practice-sheet') && !!document.querySelector('.kanji-pane')`)) === true);

  await key('ArrowRight');
  await sleep(800);
  await shot('07-kanji-next.png');

  // Review: flashcards (the started kanji), Space, 3, U.
  await ev(`location.hash = '/review'`);
  await waitFor('My words');
  await sleep(800);
  await shot('08-review.png');
  check('English → Japanese practice tile, nothing to practise on a fresh profile', await ev(`(() => { const t = [...document.querySelectorAll('.practice-tile')].find(d => d.textContent.includes('English → Japanese')); const b = t?.querySelector('.button'); return !!b && b.disabled; })()`));
  const started = await ev(`(() => { const b = [...document.querySelectorAll('.deck')].find(d => d.textContent.startsWith('Flashcards'))?.querySelector('.button'); if (!b) return false; b.click(); return true; })()`);
  if (started) {
    await sleep(1200);
    await shot('09-card-front.png');
    for (let i = 0; i < 20 && (await body()).toLowerCase().includes('got it'); i++) {
      await key(' ');
      await sleep(400);
    }
    if ((await body()).toLowerCase().includes('got it') || !(await body()).toLowerCase().includes('show the answer')) {
      // Every card was new: the round is introductions until its tests come.
      check('flashcard introductions shown', true);
    } else {
      await key(' ');
      await sleep(900);
      await shot('10-card-back.png');
      check('flashcard back with ratings', (await body()).toLowerCase().includes('again'));
      await key('3');
      await sleep(600);
      check('Undo offered after rating', (await body()).toLowerCase().includes('undo'));
      await key('u');
      await sleep(600);
      check('Undo shows the back again', (await body()).toLowerCase().includes('again'));
    }
    await key('Escape');
    await sleep(500);
    await shot('11-card-summary.png');
    await clickText('button', 'Done');
    await sleep(500);
  } else check('a flashcard deck to start', false);

  // Grammar: the Making questions tab lists the question words and finds checked corpus sentences for the first one.
  await ev(`location.hash = '/grammar'`);
  await waitFor('Making questions');
  check('Making questions tab opens', (await clickText('[role=tab]', 'Making questions')) && (await waitFor('Question words')));
  let corpusFound = false;
  for (let i = 0; i < 75 && !corpusFound; i++) {
    corpusFound = (await ev(`document.querySelectorAll('.grammar-pane .grammar-sentence').length > 0`)) === true;
    if (!corpusFound) await sleep(200);
  }
  check('a question word shows sentences from the corpus', corpusFound);
  await shot('08b-making-questions.png');
  check('Connectors tab opens', (await clickText('[role=tab]', 'Connectors')) && (await waitFor('Joining clauses')));
  let startersFound = false;
  for (let i = 0; i < 75 && !startersFound; i++) {
    startersFound = (await ev(`document.querySelectorAll('.grammar-pane .grammar-sentence').length > 0`)) === true;
    if (!startersFound) await sleep(200);
  }
  check('a sentence starter shows corpus sentences that open with it', startersFound);
  await shot('08c-connectors.png');

  // Writing: two strokes with the mouse, one with the pen, then the mouse is ignored.
  await ev(`location.hash = '/today'`);
  await sleep(300);
  await ev(`location.hash = '/review'`);
  await waitFor('My words');
  await sleep(800);
  check('writing session starts', await ev(`(() => { const b = document.querySelector('.deck-indigo .button'); if (!b) return false; b.click(); return true; })()`));
  await waitFor('Drawn:');
  await sleep(1000);
  let rect = await ev(`(() => { const r = document.querySelector('.pen-canvas svg').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  for (let i = 0; i < 20 && (await body()).toLowerCase().includes('got it'); i++) {
    await key(' ');
    await sleep(600);
  }
  const intro = (await body()).toLowerCase().includes('got it');
  rect = await ev(`(() => { const r = document.querySelector('.pen-canvas svg').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  await stroke(rect, [0.2, 0.5], [0.8, 0.5]);
  await stroke(rect, [0.5, 0.2], [0.5, 0.8]);
  check(`mouse strokes drawn (${await counter()})`, (await counter()).startsWith('Drawn: 2'));
  await stroke(rect, [0.3, 0.3], [0.7, 0.7], 'pen');
  const inkPaths = await ev(`document.querySelectorAll('.pen-canvas .ink').length`);
  check(`pen stroke drawn, pressure-shaped (${inkPaths} ink paths)`, (await counter()).startsWith('Drawn: 3') && inkPaths > 3);
  await stroke(rect, [0.3, 0.7], [0.7, 0.3]);
  check(`the mouse is ignored once the pen drew (${await counter()})`, (await counter()).startsWith('Drawn: 3'));
  await shot('12-writing.png');
  if (intro) {
    await key(' ');
    await sleep(900);
  } else {
    await key(' ');
    await sleep(600);
    await shot('13-writing-revealed.png');
    await key('3');
    await sleep(800);
    check('writing graded', (await body()).toLowerCase().includes('next review'));
    // U takes the grade back: the same kanji, revealed, waiting for a grade again.
    await key('u');
    await sleep(800);
    check('writing grade undone', (await body()).includes('Did you write it correctly'));
    await key('3');
    await sleep(800);
  }
  await key('Escape');
  await sleep(400);

  // Garden: the scroll with its labels, a plant's tooltip and pane, zooming, the zone bar, the List view.
  await ev(`location.hash = '/garden'`);
  check('Garden opens', await waitFor('thirsty'));
  await sleep(600);
  const labels = await ev(`document.querySelectorAll('.garden-label').length`);
  check(`scroll drawn with plant labels (${labels})`, labels > 0);
  check('plants drawn as symbols', await ev(`document.querySelectorAll('.garden-plant use').length > 0`));
  await ev(`document.querySelector('.garden-label')?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))`);
  await sleep(200);
  check('hover tooltip', await ev(`!!document.querySelector('.garden-tip')`));
  await ev(`document.querySelector('.garden-label').click()`);
  await sleep(200);
  check('click opens the side pane', await ev(`!!document.querySelector('.garden-pane')`));
  await shot('garden-scroll');
  await key('-');
  await sleep(400);
  check('zoom out to the overview hides labels', await ev(`document.querySelectorAll('.garden-label').length === 0`));
  await key('+');
  await sleep(400);
  check('zoom back in shows labels', await ev(`document.querySelectorAll('.garden-label').length > 0`));
  check('zone bar lists the zones', await ev(`document.querySelectorAll('.garden-zone').length >= 5`));

  // Tama and the veranda: Tama is drawn (basket or garden) unless away, a click pets and opens Tama's card, a pet shows a note.
  await key('Home');
  await sleep(600);
  const tamaDrawn = await ev(`document.querySelectorAll('.garden-tama').length`);
  // The test data decides whether Tama is home or on the road (then nothing is drawn but the basket's note).
  check(`Tama drawn once, or away (${tamaDrawn})`, tamaDrawn <= 1);
  if (tamaDrawn === 1) {
    await ev(`document.querySelector('.garden-tama').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
    await sleep(300);
    check('petting Tama opens Tama’s card', await ev(`!!document.querySelector('.garden-tama-pane')`));
    check('petting Tama shows a note', await ev(`!!document.querySelector('.garden-bubble')`));
    check('the card links to the gate', await ev(`[...document.querySelectorAll('.garden-tama-pane button')].some((b) => b.textContent.includes('gate'))`));
  }
  await shot('garden-veranda');
  await key('g');
  await sleep(800);
  await shot('garden-gate');
  // The stamp book, the gifts list and the road beyond the gate.
  await key('b');
  await sleep(300);
  check('B opens the stamp book as a spread of four stations', await ev(`document.querySelectorAll('.book-cell').length === 4 && document.querySelectorAll('.book-cell.blank').length === 3`));
  await shot('garden-book.png');
  await key('ArrowRight');
  await sleep(600);
  check('→ turns to the next spread (all blank, none reached)', await ev(`document.querySelectorAll('.book-cell').length === 4 && document.querySelectorAll('.book-cell.blank').length === 4 && document.querySelector('.book-caption').textContent.includes('Stations 4-7')`));
  await shot('garden-book-turned.png');
  await key('ArrowLeft');
  await sleep(600);
  check('← turns back to the first spread', await ev(`document.querySelectorAll('.book-cell.blank').length === 3`));
  await ev(`document.querySelector('button.book-cell').click()`);
  await sleep(400);
  check('a stamp book page opens its postcard', await ev(`!!document.querySelector('.garden-postcard img')`));
  check('the postcard front is framed with a cartouche and Tama', await ev(`!!document.querySelector('.garden-postcard-cartouche') && !!document.querySelector('.garden-postcard-tama')`));
  await shot('garden-postcard-front.png');
  await ev(`[...document.querySelectorAll('.garden-postcard-pane button')].find((b) => b.textContent.includes('Turn over')).click()`);
  await sleep(900);
  await shot('garden-postcard-back');
  await key('f');
  await sleep(400);
  check('F shows the postcard at full width', await ev(`!!document.querySelector('.garden-body.pane-full')`));
  await shot('garden-postcard-full');
  await key('f');
  await sleep(200);
  await key('t');
  await sleep(300);
  check('T opens the gifts list with every gift', await ev(`document.querySelectorAll('.garden-gifts li').length === 11`));
  await shot('garden-gifts');
  await key('Escape');
  await key('g');
  await sleep(1000);
  check('the scroll has the milestone and no road', await ev(`!!document.querySelector('button[aria-label^="The Tōkaidō"]')`));
  await shot('garden-gate-square.png');
  // The Journey view (docs/pc-garden.md 12, J1): R opens it, the arrows step, Enter opens the postcard, R or Esc goes back.
  await key('r');
  await sleep(500);
  check('R opens the Journey view with 55 stations', await ev(`document.querySelectorAll('.journey-hit').length === 55`));
  check('a hanko stands on each reached station and Tama is on the map', await ev(`document.querySelectorAll('.journey-hanko').length >= 1 && !!document.querySelector('.journey-map .garden-tama')`));
  await ev(`document.querySelector('.journey-hit.reached')?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))`);
  await sleep(200);
  check('hovering a reached station shows its print', await ev(`!!document.querySelector('.journey-card img')`));
  await shot('journey-stamps.png');
  await ev(`document.querySelector('.journey-hit.reached')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  await sleep(300);
  check('clicking a reached station opens its postcard beside the map', await ev(`!!document.querySelector('.garden-postcard-pane') && !!document.querySelector('.journey-map')`));
  await key('Escape');
  await sleep(200);
  const stationAt = () => ev(`document.querySelector('.journey-caption-name')?.textContent`);
  const first = await stationAt();
  await key('ArrowLeft');
  await sleep(150);
  check('← steps one station on toward 京都', (await stationAt()) !== first);
  await key('ArrowRight');
  await sleep(150);
  check('→ steps back', (await stationAt()) === first);
  await shot('journey-bare.png');
  await key('Enter');
  await sleep(400);
  check('Enter opens the postcard beside the map', await ev(`!!document.querySelector('.garden-postcard-pane') && !!document.querySelector('.journey-map')`));
  await key('Escape');
  await key('Escape');
  await sleep(300);
  check('Esc goes back to the garden', await ev(`!document.querySelector('.journey-map') && !!document.querySelector('.garden-scroll')`));
  await key('r');
  await sleep(300);
  await key('r');
  await sleep(300);
  check('R again goes back to the garden', await ev(`!document.querySelector('.journey-map')`));
  await key('r');
  await sleep(300);
  await key('s');
  await sleep(600);
  check('S from the Journey view opens the shop in the garden', await ev(`!document.querySelector('.journey-map') && !!document.querySelector('.garden-scroll')`));
  await key('Escape');
  await sleep(300);
  await key('Home');
  await key('-');
  await sleep(900);
  await shot('garden-overview');
  await key('+');
  await key('Escape');
  await key('l');
  await sleep(300);
  check('List view shows the columns', await ev(`document.querySelectorAll('.garden-column').length === 6`));
  await key('l');
  await sleep(300);

  // The watering can: C picks it up, two plants are picked, Enter starts a round of exactly those, Exit returns here.
  await key('Home');
  await sleep(900);
  await key('c');
  await sleep(200);
  await ev(`document.querySelectorAll('.garden-label')[0].click()`);
  await ev(`document.querySelectorAll('.garden-label')[1].click()`);
  await sleep(200);
  check('the can counts the picked plants', await ev(`document.querySelector('.garden-can-count')?.textContent === '2'`));
  await key('Enter');
  await sleep(1500);
  check('Enter starts a writing round of the picked kanji', await waitFor('Drawn:'));
  await ev(`location.hash = '/today'`);
  await sleep(500);
  await ev(`location.hash = '/garden'`);
  await sleep(1000);
  check('back in the garden, the can put away', await ev(`!!document.querySelector('.garden-bar') && !document.querySelector('.garden-can-count')`));

  // Performance: frames per second over two seconds in the garden at overview (the whole scroll drawn, particles, koi) and in a zone.
  const fps = () =>
    ev(`new Promise((resolve) => { let n = 0; const t0 = performance.now(); const tick = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else resolve(Math.round((n * 1000) / (performance.now() - t0))); }; requestAnimationFrame(tick); })`);
  await ev(`location.hash = '/garden'`);
  await sleep(1200);
  await key('Home');
  await key('-');
  await sleep(700);
  const overviewFps = await fps();
  await key('+');
  await key('3');
  await sleep(700);
  const zoneFps = await fps();
  console.log(`garden frames per second: overview ${overviewFps}, zone ${zoneFps}`);
  check(`the garden keeps a smooth frame rate (overview ${overviewFps}, zone ${zoneFps} fps)`, overviewFps >= 30 && zoneFps >= 30);

  // The garden's sound: off until M, remembered, off again.
  await ev(`location.hash = '/garden'`);
  await sleep(1200);
  check('sound starts off', await ev(`document.querySelector('.garden-bar [aria-pressed]')?.textContent === '🔇'`));
  await key('m');
  await sleep(300);
  check('M turns the sound on and remembers it', await ev(`localStorage.getItem('onigi.garden.sound') === 'on' && document.querySelector('.garden-bar [aria-pressed]')?.textContent === '🔈'`));
  await key('m');
  await sleep(200);
  check('M turns it off again', await ev(`localStorage.getItem('onigi.garden.sound') === 'off'`));

  // Ctrl+K: the garden's places and panels.
  await key('k', 2);
  await sleep(300);
  await cmd('Input.insertText', { text: 'stamp' });
  await sleep(700);
  check('Ctrl+K finds the stamp book', await ev(`[...document.querySelectorAll('.palette-results li')].some((li) => li.textContent.includes('Stamp book'))`));
  await key('Enter');
  await sleep(700);
  check('the stamp book opens from Ctrl+K', await ev(`!!document.querySelector('.book-spread')`));
  await key('Escape');

  // Ctrl+K: a word, then a sentence.
  await key('k', 2);
  await sleep(300);
  check('Ctrl+K opens', await ev(`!!document.querySelector('.palette')`));
  await cmd('Input.insertText', { text: '食べる' });
  await sleep(1000);
  await shot('14-palette.png');
  await ev(`[...document.querySelectorAll('.palette-results li')].find(li => li.textContent.startsWith('Word'))?.click()`);
  check('a word from Ctrl+K opens in Words', (await waitFor('Forms')) && (await ev('location.hash')) === '#/words');
  await sleep(500);
  await shot('15-palette-word.png');
  await key('k', 2);
  await sleep(300);
  await cmd('Input.insertText', { text: '明日は雨が降るかもしれません' });
  await sleep(1000);
  await key('Enter');
  check('a sentence from Ctrl+K is broken down', await waitFor('Broken down in'));
  await shot('16-breakdown.png');

  // The morphological dictionary (docs/breakdown.md 6.4) reaches Study's breakdown: plain, もっている splits as もって
  // (以て) + いる; with UniDic's second opinion it is one word, 持つ. Skipped when morph.db was not built.
  if (existsSync(join(READER, 'public', 'morph.db'))) {
    await key('k', 2);
    await sleep(300);
    await cmd('Input.insertText', { text: '彼は大きな家と車をもっている' });
    await sleep(800);
    await key('Enter');
    await sleep(2500);
    check(
      'the morphological dictionary makes もっている one word',
      await ev(`[...document.querySelectorAll('.token-word .token-text')].some((e) => e.textContent === 'もっている')`),
    );
    await shot('16b-breakdown-morph.png');
  }

  // The names dictionary (docs/pc-sources.md V11) makes a person's name one piece, with a guessed reading. Skipped when
  // names.db was not built (`npm run names:build`).
  if (existsSync(join(READER, 'public', 'names.db'))) {
    await key('k', 2);
    await sleep(300);
    await cmd('Input.insertText', { text: '田中さんは学生です' });
    await sleep(800);
    await key('Enter');
    await sleep(2500);
    check(
      'the names dictionary makes 田中 one piece',
      await ev(`[...document.querySelectorAll('.token-unknown .token-text')].some((e) => e.textContent.includes('田中'))`),
    );
    await shot('16c-breakdown-names.png');
  }

  // Data: Download a backup runs (headless saves it nowhere).
  await ev(`location.hash = '/data'`);
  await waitFor('Download a backup');
  await clickText('button', 'Download a backup');
  await sleep(800);

  // The link with KanjiApp (pc-reader.md 5.4): a fake phone on this PC's home-network address answers as the phone
  // does; Data links to it, and the offscreen document syncs over a real socket.
  const lan = Object.values(networkInterfaces()).flat()
    .find((a) => a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))?.address;
  if (!lan) console.log(`${at()} SKIP the link: no home-network address on this PC`);
  else {
    const { WebSocketServer } = await import('ws');
    const phone = new WebSocketServer({ host: lan, port: 0 });
    await new Promise((r) => phone.once('listening', r));
    let snapshots = 0;
    phone.on('connection', (socket) => {
      socket.on('message', (data) => {
        const message = JSON.parse(Buffer.from(data).toString('utf8'));
        if (message.type !== 'snapshot') return;
        snapshots += 1;
        // Merging the PC's own data with itself: the reply is the same data back.
        socket.send(Buffer.from(JSON.stringify({ type: 'merged', device: 'iPhone', compat: message.compat, snapshot: message.snapshot })));
      });
    });
    const typeInto = async (selector, text) => {
      await ev(`document.querySelector(${JSON.stringify(selector)}).focus()`);
      await cmd('Input.insertText', { text });
    };
    check('Data has the link with KanjiApp', await waitFor('Link with KanjiApp'));
    await typeInto('input[aria-label="Phone address"]', `${lan}:${phone.address().port}`);
    await clickText('button', 'Link');
    check('the link syncs with a phone on the home network', await waitFor('Last synced just now', 25000));
    check('the phone got the data once', snapshots === 1);
    await shot('16b-link.png');
    await clickText('button', 'Turn the link off');
    for (const socket of phone.clients) socket.terminate();
    phone.close();
  }

  // Shop (docs/pc-shop.md 10): about 1,400 文 of history merged in (20 days of 70 reviews), then preview, buy, undo, use, the shop file and
  // backups that no shop action changes. The extras (print editions, sound packs) are not built yet (pc-shop.md 11).
  const setFile = async (selector, path) => {
    await cmd('DOM.enable');
    const doc = await cmd('DOM.getDocument', { depth: 0 });
    const node = await cmd('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector });
    await cmd('DOM.setFileInputFiles', { files: [path], nodeId: node.result.nodeId });
  };
  const hookBlobs = () => ev(`(() => { window.__blobs = []; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { b.text().then((t) => window.__blobs.push(t)); return make(b); }; })()`);
  const exportBackup = async () => {
    await hookBlobs();
    await ev(`location.hash = '/data'`);
    await waitFor('Download a backup');
    await clickText('button', 'Download a backup');
    await sleep(1200);
    const text = await ev('window.__blobs.at(-1)');
    // The export's own time and "last backup" setting are the only things an export itself changes.
    const snapshot = JSON.parse(text);
    delete snapshot.exportedAt;
    if (snapshot.settings) delete snapshot.settings.ui;
    if (snapshot.settingsUpdatedAt) delete snapshot.settingsUpdatedAt.ui;
    return JSON.stringify(snapshot);
  };
  const coinBalance = async () => Number((await ev(`document.querySelector('.coin-count')?.textContent ?? ''`)).replace(/,/g, ''));
  const rowClick = (row, button) =>
    ev(`(() => { const r = [...document.querySelectorAll('.shop-row')].find((e) => e.querySelector('.shop-name')?.textContent.includes(${JSON.stringify(row)})); const b = r && [...r.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(button)}); if (!b || b.disabled) return false; b.click(); return true; })()`);
  const buyIn = async (row) => {
    await rowClick(row, 'Buy');
    await sleep(200);
    await ev(`[...document.querySelectorAll('.shop-confirm button')].find((b) => b.textContent.trim() === 'Buy')?.click()`);
    await sleep(300);
  };
  const lookOf = () => ev(`({ theme: document.documentElement.dataset.shopTheme ?? null, cursor: document.documentElement.dataset.shopCursor ?? null, paper: document.documentElement.style.getPropertyValue('--paper-texture') !== '' })`);

  const DAY = 86400000;
  const seed = { format: 'kanjiapp-backup', version: 11, exportedAt: new Date().toISOString(), leitner: [], srsCards: [], customSentences: [], customLists: [], reviewLog: [] };
  for (let d = 20; d >= 1; d--) {
    const noon = new Date(Date.now() - d * DAY);
    noon.setHours(12, 0, 0, 0);
    for (let i = 0; i < 70; i++) seed.reviewLog.push({ literal: '一', mode: 'writing', grade: 1, reviewedAt: new Date(noon.getTime() + i * 1000).toISOString(), durationMs: null });
  }
  // Two saved lines (one kept on its own) for Words → Saved lines.
  const line = (text, translation, title, startMs) => ({ key: `youtube:e2eLine0000a:${startMs}:line:${text.length}`, text, translation, translationBy: null, card: null, wordId: null, sourceKind: 'youtube', sourceRef: 'e2eLine0000a', sourceTitle: title, startMs, endMs: startMs + 2000, createdAt: new Date(Date.now() - startMs).toISOString() });
  seed.version = 13;
  seed.minedSentences = [line('窓を開けてもいいですか', 'May I open the window?', 'Lesson video', 37000), line('雨が降ったら、家にいます', "If it rains, I'll stay home", 'Lesson video', 95000)];
  const SEED = join(OUT, 'shop-seed.json');
  writeFileSync(SEED, JSON.stringify(seed));
  await ev(`location.hash = '/data'`);
  await waitFor('Merge a backup file');
  await setFile('input[type=file]', SEED);
  check('shop seed history merged', await waitFor('Merged:', 30000));
  await sleep(1500);
  const coins0 = await coinBalance();
  check(`the coin badge shows the history's coins (${coins0})`, coins0 >= 1000);
  await ev(`location.hash = '/words'`);
  await waitFor('Saved lines');
  check('saved lines open beside their study pane', (await clickText('.list-chip', 'Saved lines')) && (await waitFor('Grammar in this line', 15000)));
  await sleep(800);
  await shot('04b-saved-lines.png');
  check('a pattern of the line shows its points', await ev(`document.querySelectorAll('.line-pattern li').length > 0`));
  await ev(`location.hash = '/data'`);
  await waitFor('Merge a backup file');
  const backupBefore = await exportBackup();

  await ev(`location.hash = '/garden'`);
  await sleep(1500);
  await key('s');
  await sleep(500);
  check('S opens the shop in the garden’s side pane', await ev(`!!document.querySelector('.shop-pane')`));
  // The garden's things: the stall, preview the mossy stone in its slot (ghost, season strip), buy, undo, place on the path.
  await sleep(600);
  await shot('shop-stall.png');
  check('the stall stands by the gate with a click area', await ev(`!!document.querySelector('.garden-stall-hit')`));
  await rowClick('苔石', 'Preview');
  await sleep(900);
  check('previewing a garden item shows its ghost with the "trying" label and the season strip', (await ev(`!!document.querySelector('.garden-ghost-ring')`)) && (await ev(`document.querySelector('.garden-trying')?.textContent.includes('trying')`)) && (await ev(`document.querySelector('.shop-poses')?.textContent.includes('春')`)));
  await shot('shop-preview-moss-stone.png');
  await key('Escape');
  await sleep(300);
  check('Esc ends the garden preview, the pane stays', !(await ev(`!!document.querySelector('.garden-ghost-ring')`)) && (await ev(`!!document.querySelector('.shop-pane')`)) && (await coinBalance()) === coins0);
  await buyIn('苔石');
  check('buying the stone takes 80 文', (await coinBalance()) === coins0 - 80);
  await ev(`[...document.querySelectorAll('.shop-toast button')].find((b) => b.textContent.trim() === 'Undo')?.click()`);
  await sleep(300);
  check('Undo gives them back', (await coinBalance()) === coins0);
  await buyIn('苔石');
  await rowClick('苔石', 'Place it');
  await sleep(900);
  check('Place it makes the scroll arrange: slots that fit glow', (await ev(`document.querySelectorAll('.garden-slot').length`)) >= 2 && (await ev(`!!document.querySelector('.garden-arranging')`)));
  await ev(`[...document.querySelectorAll('.garden-slot')].find((b) => b.getAttribute('aria-label').includes('Beside the path'))?.click()`);
  await sleep(500);
  const mossAt = await ev(`chrome.storage.local.get('shop').then((r) => Object.entries(r.shop.placements))`);
  check('clicking a slot puts the stone there, and arranging ends', mossAt.some(([slot, item]) => slot.startsWith('path.side-') && item === 'moss-stone') && !(await ev(`!!document.querySelector('.garden-arranging')`)));
  await shot('shop-placed-moss-stone.png');
  check('the placed stone is drawn in the garden', await ev(`document.querySelectorAll('.garden-placed').length >= 1`));
  await clickText('.shop-tab', 'Study');
  await sleep(300);
  check('the stall lists what has arrived, and what is coming', (await body()).includes('墨') && (await body()).includes('Arriving with the journey') && (await body()).includes('美濃和紙'));

  await rowClick('藍', 'Preview');
  await sleep(500);
  check('previewing a theme puts it on all of Study, with the bar', (await lookOf()).theme === 'theme-ai' && (await ev(`document.querySelector('.preview-bar')?.textContent.includes('Trying')`)));
  await shot('shop-preview-theme-ai.png');
  await key('Escape');
  await sleep(300);
  check('Esc ends the preview first, the pane stays', (await lookOf()).theme === null && !(await ev(`!!document.querySelector('.preview-bar')`)) && (await ev(`!!document.querySelector('.shop-pane')`)));
  check('previewing spent nothing', (await coinBalance()) === coins0 - 80);

  await buyIn('墨');
  check('buying shows "is yours" and takes the price', (await ev(`document.querySelector('.shop-toast')?.textContent.includes('is yours')`)) && (await coinBalance()) === coins0 - 80 - 600);
  await ev(`[...document.querySelectorAll('.shop-toast button')].find((b) => b.textContent.trim() === 'Undo')?.click()`);
  await sleep(300);
  check('Undo gives the coins back', (await coinBalance()) === coins0 - 80);
  await buyIn('墨');
  check('buying again works', (await coinBalance()) === coins0 - 80 - 600);
  await rowClick('墨', 'Use');
  await sleep(500);
  check('using a theme applies it', (await lookOf()).theme === 'theme-sumi' && (await ev(`getComputedStyle(document.body).backgroundColor`)) === 'rgb(238, 237, 234)');
  await shot('shop-theme-sumi.png');
  await buyIn('肉球');
  await buyIn('半紙');
  await rowClick('肉球', 'Use');
  await rowClick('半紙', 'Use');
  await sleep(400);
  const look = await lookOf();
  check('a cursor and a paper apply', look.cursor === 'cursor-paw' && look.paper);
  check('too dear: Buy is disabled and the row says how many 文 to go', await ev(`(() => { const r = [...document.querySelectorAll('.shop-row')].find((e) => e.querySelector('.shop-name')?.textContent.includes('藍')); const b = [...r.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Buy'); return !!b && b.disabled && /[0-9]+ to go/.test(r.textContent); })()`));
  await shot('shop-pane-study.png');
  await key('ArrowRight');
  await sleep(300);
  check('→ switches to Yours, which lists what is owned', (await ev(`document.querySelector('.shop-tab.on')?.textContent.includes('Yours')`)) && (await body()).includes('肉球'));
  await shot('shop-pane-yours.png');

  await ev(`location.hash = '/data'`);
  await waitFor('Download the PC file');
  check('Data says how many items are not in a PC file yet', (await body()).includes('Bought since the last PC file: 4 items.'));
  await hookBlobs();
  await clickText('button', 'Download the PC file');
  await sleep(800);
  check('downloading the PC file clears that line', !(await body()).includes('Bought since the last PC file'));

  // A fresh PC: the shop's storage is cleared, the coins come back from the history, and the file brings the purchases back.
  const stored = await ev(`chrome.storage.local.get('shop').then((r) => r.shop)`);
  check('four purchases are stored on this PC', stored?.purchases?.length === 4);
  // The old shop file (before the PC file) must still load; the PC file itself is checked by ONLY=data.
  const SHOP_FILE = join(OUT, 'shop-file.json');
  writeFileSync(SHOP_FILE, JSON.stringify({ format: 'onigi-shop', ...stored }));
  writeFileSync(join(OUT, 'not-a-shop-file.json'), JSON.stringify({ hello: 'world' }));
  await ev(`chrome.storage.local.remove('shop')`);
  await cmd('Page.reload');
  await waitFor('Download the PC file', 60000);
  await sleep(1500);
  check('with the shop cleared the look is the default again (the first-paint mirror is only a cache)', (await lookOf()).theme === null && (await lookOf()).cursor === null);
  check('the coins are the same on a fresh PC', (await coinBalance()) === coins0);
  await setFile('[aria-label="PC file"] input[type=file]', join(OUT, 'not-a-shop-file.json'));
  check('a file that is not an Onigi Reader file is refused plainly', await waitFor('This is not an Onigi Reader file.'));
  await setFile('[aria-label="PC file"] input[type=file]', SHOP_FILE);
  // Study reloads after a load that wrote something, and the line comes back with it.
  check('loading the old shop file brings the purchases back', await waitFor('Added 4 purchases of the shop.', 30000));
  await sleep(1500);
  const back = await lookOf();
  check('and the theme, cursor and paper that were chosen', back.theme === 'theme-sumi' && back.cursor === 'cursor-paw' && back.paper);
  check('the coins pay for them again', (await coinBalance()) === coins0 - 80 - 600 - 200 - 300);
  await setFile('[aria-label="PC file"] input[type=file]', SHOP_FILE);
  check('loading the same file twice changes nothing', await waitFor('Nothing new in this file.'));

  // Tama and Yuki's wear: preview the hat on the road, buy the scarf, wear it, take it off.
  await ev(`location.hash = '/garden'`);
  await sleep(1500);
  await key('s');
  await sleep(500);
  await clickText('.shop-tab', 'Tama & Yuki');
  await sleep(300);
  check('the Tama & Yuki tab sells the scarf and the hat, Yuki’s collar from station 3, and the basket and toys', (await body()).includes('手ぬぐい') && (await body()).includes('三度笠') && (await body()).includes('首輪') && (await body()).includes('毛糸玉'));
  await rowClick('三度笠', 'Preview');
  await sleep(1200);
  const tamaHome = await ev(`!!document.querySelector('.garden-tama')`);
  check('previewing the hat shows the pose strip, and the hat on Tama (or says Tama is out)',
    (await ev(`!!document.querySelector('.shop-poses')`)) &&
      (tamaHome ? await ev(`document.querySelectorAll('.garden-tama [style*="--g-straw"]').length > 0`) : (await body()).includes('Tama is out on the road')));
  await shot('shop-preview-kasa.png');
  await key('Escape');
  await sleep(300);
  check('the preview ends and the hat is off again', !(await ev(`document.querySelectorAll('.garden-tama [style*="--g-straw"]').length > 0`)));
  const coinsW = await coinBalance();
  await buyIn('手ぬぐい');
  check('buying the scarf takes 150 文', (await coinBalance()) === coinsW - 150);
  await rowClick('手ぬぐい', 'Wear');
  await sleep(600);
  const wornNow = await ev(`chrome.storage.local.get('shop').then((r) => r.shop.worn)`);
  check('wearing it is stored', wornNow?.tamaNeck === 'tama-tenugui');
  if (tamaHome) check('Tama is drawn in the scarf', await ev(`document.querySelectorAll('.garden-tama [style*="--g-cloth"]').length > 0`));
  await shot('shop-wear-tenugui.png');
  await rowClick('手ぬぐい', 'Take off');
  await sleep(400);
  check('taking it off leaves it owned', (await ev(`chrome.storage.local.get('shop').then((r) => !r.shop.worn.tamaNeck && r.shop.purchases.some((p) => p.item === 'tama-tenugui'))`)));
  await key('Escape');

  const backupAfter = await exportBackup();
  check('a backup exported after the shop actions is identical to the one before', backupAfter === backupBefore);

  await ev(`location.hash = '/garden'`);
  await sleep(1000);
  await key('Escape');
  await ev(`location.hash = '/today'`);
  await sleep(500);
  await key('k', 2);
  await sleep(300);
  await cmd('Input.insertText', { text: 'shop' });
  await sleep(800);
  await key('Enter');
  await sleep(800);
  check('Ctrl+K "Shop" opens the shop', (await ev('location.hash')) === '#/garden' && (await ev(`!!document.querySelector('.shop-pane')`)));
  await key('Escape');


  // Stats: the learning sections load against the real database (they replay the review log).
  await ev(`location.hash = '/stats'`);
  check('Stats shows what to learn next, the schedule fit and time', (await waitFor('Does the schedule fit you?')) && (await waitFor('Where it works and where it slips')) && (await waitFor('Time and workload')) && (await waitFor('What to learn next')));
  check('Stats has no error', !(await body()).includes("couldn't") && !(await ev(`!!document.querySelector('.error')`)));
  await shot('20-stats.png');

  // Settings: change the daily new kanji, check it is saved.
  await ev(`location.hash = '/settings'`);
  check('Settings opens', await waitFor('Desired retention'));
  await ev(`(() => { const i = document.querySelector('.settings-group input[type=number]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, '7'); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(800);
  await shot('18-settings.png');
  await ev(`location.hash = '/today'`);
  await sleep(500);
  await ev(`location.hash = '/settings'`);
  await sleep(1000);
  check('a setting is saved', (await ev(`document.querySelector('.settings-group input[type=number]').value`)) === '7');

  // Translation by AI (breakdown.md 5 Q6): the section is there, and, when Ollama runs on this PC and lets this
  // extension in (OLLAMA_ORIGINS), a real line comes back through the background script, then from its store.
  check('the AI translation settings', await waitFor('Translation by AI'));
  await ev(`chrome.storage.local.set({ 'onigi-reader:ai': { enabled: true, model: '${process.env.AI_MODEL ?? 'gemma4:e4b'}', threads: 6 } })`);
  const ask = `chrome.runtime.sendMessage({ type: 'onigi-reader:ai-translate', text: '窓を開けてもいいですか。', prompt: 'Line: 窓を開けてもいいですか。\\nType: A question · polite' })`;
  const translated = await within(ev(ask), 120000, 'AI translation').catch((e) => ({ ok: false, problem: e.message }));
  if (translated?.ok) {
    check(`the AI translates a line ("${translated.translation}")`, /window/i.test(translated.translation));
    const again = await ev(ask);
    check('the same line comes back the same', again?.ok && again.translation === translated.translation);
  } else console.log(`(the AI's translation not checked: ${translated?.problem ?? 'no answer'})`);
  await ev(`chrome.storage.local.remove('onigi-reader:ai')`);

  // Hover: rest the mouse on a kanji in the words table.
  await ev(`location.hash = '/words'`);
  await sleep(1500);
  const glyph = await ev(String.raw`(() => {
    const cell = [...document.querySelectorAll('.cell-word')].find((c) => /\p{Script=Han}/u.test(c.textContent));
    if (!cell) return null;
    const node = [...cell.childNodes].find((n) => n.nodeType === 3);
    const i = node.textContent.search(/\p{Script=Han}/u);
    const r = document.createRange();
    r.setStart(node, i);
    r.setEnd(node, i + 1);
    const b = r.getBoundingClientRect();
    return [b.x + b.width / 2, b.y + b.height / 2];
  })()`);
  if (glyph) {
    await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: glyph[0], y: glyph[1] });
    let hover = false;
    for (let t = 0; t < 5000 && !hover; t += 250) {
      await sleep(250);
      hover = await ev(`!!document.querySelector('.kanji-hover')`);
    }
    check('a kanji preview on hover', hover);
    await shot('19-hover.png');
  } else check('a kanji in the table to hover', false);

  // Daily (docs/daily-games.md 4): the tiles, Wadō played to the end by trying kanji (a wrong try only costs 10 points),
  // the row it left, the word list with its detail pane, the coins, Hive's Done, and the toolbar popup.
  await ev(`location.hash = '/daily'`);
  check('the Daily section opens', await waitFor('Days you played', 15000));
  check('six tiles, five of them playable', (await ev(`document.querySelectorAll('.daily-tile').length`)) === 6 && (await ev(`document.querySelectorAll('.daily-tile:not(.soon)').length`)) === 5);
  await shot('20-daily.png');
  const dailyCoins0 = await coinBalance();
  await ev(`document.querySelectorAll('.daily-tile')[1].querySelector('button.button').click()`);
  check('Play opens Wadō', await waitFor('Which kanji goes in the square'));
  const GUESSES = '日一国人年大十二本中長出三同時政事自行社見月分議後前民生連五発間対上部東者党地合市業内相方四定今回新場金員九入選立開手力米学高校気九小目話言語読書聞食飲水火木土山川田休先白百千万円右左外名文字男女子父母友会天雨花犬猫車駅店道電何来北南西午半毎週午';
  const marksDone = () => ev(`[...document.querySelectorAll('.wado-tabs .segment')].filter(b => b.textContent.includes('✓')).length`);
  for (let puzzle = 0; puzzle < 3; puzzle++) {
    for (const k of GUESSES) {
      if ((await marksDone()) > puzzle || !(await ev(`!!document.querySelector('.daily-input input')`))) break;
      await ev(`(() => { const input = document.querySelector('.daily-input input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, ${JSON.stringify(k)}); input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await sleep(40);
      await ev(`document.querySelector('.daily-input')?.requestSubmit()`);
      await sleep(40);
    }
    check(`Wadō puzzle ${puzzle + 1} solved`, (await marksDone()) > puzzle);
  }
  check('the game ends on its result, a share text and the words', await waitFor('Copy to share', 10000) && (await ev(`document.querySelectorAll('.game-word-table tr').length`)) >= 12);
  check('the share text names the game and gives no answer', await ev(`(() => { const t = document.querySelector('.share-text')?.textContent ?? ''; return t.startsWith('和同開珎 Wadō') && /[🟩🟨]/u.test(t); })()`));
  await shot('21-daily-wado.png');
  await ev(`document.querySelector('.game-word-table tr .cell-word').click()`);
  check('a word opens in the detail pane beside the game', await ev(`new Promise((r) => setTimeout(() => r(!!document.querySelector('.word-pane') && !!document.querySelector('.daily.with-pane')), 800))`));
  await key('Escape');
  check('Esc closes the pane first', await ev(`!document.querySelector('.word-pane') && !!document.querySelector('.daily-game')`));
  await ev(`document.querySelector('.game-word-table .link').click()`);
  check('Save adds a word to My words', await waitFor('added to My words'));
  await sleep(800);
  check('a solved daily earns 10 coins', (await coinBalance()) === dailyCoins0 + 10);
  const dailyBackup = JSON.parse(await exportBackup());
  const wadoRow = dailyBackup.dailyResults?.find((r) => r.game === 'wado');
  check('Wadō left one finished, solved row in the backup', !!wadoRow && wadoRow.solved === true && wadoRow.finishedAt && JSON.parse(wadoRow.result).puzzles.length === 3);
  await ev(`location.hash = '/daily'`);
  await waitFor('Days you played');
  check('the Wadō tile shows its three ticks', await ev(`document.querySelectorAll('.daily-tile')[1].querySelector('.tile-summary').textContent.startsWith('✓ ✓ ✓')`));
  await ev(`document.querySelectorAll('.daily-tile')[2].querySelector('button.button').click()`);
  check('Hive opens with its seven kanji', (await waitFor('Type the reading', 15000)) && (await ev(`document.querySelectorAll('.hive-comb .hex').length`)) === 7);
  await shot('22-daily-hive.png');
  await clickText('button', 'Done: show every word');
  check('Done shows every word and the words to save', (await waitFor('Copy to share', 10000)) && (await sleep(1000), await ev(`document.querySelectorAll('.game-word-table tr').length`)) >= 6);
  await shot('23-daily-hive-done.png');
  // Nakama: four different sets of the first tiles until the board ends (a loss or a win), then its result and words.
  await clickText('button', 'All puzzles');
  await waitFor('Days you played');
  await ev(`document.querySelectorAll('.daily-tile')[0].querySelector('button.button').click()`);
  check('Nakama opens with sixteen words', (await waitFor('Pick four words', 15000)) && (await ev(`document.querySelectorAll('.nakama-tile').length`)) === 16);
  await shot('24-daily-nakama.png');
  for (let attempt = 0; attempt < 30 && (await ev(`!!document.querySelector('.nakama-grid')`)); attempt++) {
    await ev(`(() => { const t = [...document.querySelectorAll('.nakama-tile')]; const n = t.length; const i = ${attempt} % Math.max(1, n - 3); t.slice(i, i + 4).forEach((b) => b.click()); })()`);
    await sleep(60);
    await ev(`[...document.querySelectorAll('.nakama-board button.button')].find((b) => b.textContent.startsWith('Submit'))?.click()`);
    await sleep(120);
  }
  check('Nakama ends on a result with a share text and all sixteen words', (await waitFor('Copy to share', 10000)) && (await sleep(1000), await ev(`document.querySelectorAll('.game-word-table tr').length`)) === 16);
  check('the Nakama share text is coloured squares, not words', await ev(`(document.querySelector('.share-text')?.textContent ?? '').startsWith('仲間 Nakama')`));
  await shot('25-daily-nakama-done.png');

  // Chintō: Relaxed takes the timer away; answer what it takes, pass the rest.
  await clickText('button', 'All puzzles');
  await waitFor('Days you played');
  await ev(`document.querySelectorAll('.daily-tile')[3].querySelector('button.button').click()`);
  check('Chintō opens with its timer', (await waitFor('Name a word', 15000)) && (await ev(`!!document.querySelector('.chinto-timer')`)));
  await ev(`document.querySelector('.chinto-relaxed input').click()`);
  await sleep(300);
  check('Relaxed removes the timer', await ev(`!document.querySelector('.chinto-timer')`));
  await shot('26-daily-chinto.png');
  const CANDS = ['日本', '人', '学生', '先生', '大きい', '食べる', '書く', '行く', 'きれい', '静か', '好き', '海', '水', '学校', 'かばん', 'かわいい', 'ぎゅうにゅう', 'くすり', '新しい', '高い'];
  for (let p = 0; p < 7; p++) {
    const label = () => ev(`document.querySelector('.chinto-head span')?.textContent ?? ''`);
    const before = await label();
    let moved = false;
    for (const cand of CANDS) {
      await ev(`(() => { const input = document.querySelector('.daily-input input'); if (!input) return; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, ${JSON.stringify(cand)}); input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await sleep(40);
      await ev(`document.querySelector('.daily-input')?.requestSubmit()`);
      await sleep(80);
      if ((await label()) !== before) { moved = true; break; }
    }
    if (!moved) await clickText('.daily-input button', 'Pass');
    await sleep(80);
  }
  check('Chintō ends on its points, a share text and the words', (await waitFor('Copy to share', 10000)) && (await sleep(1000), await ev(`document.querySelectorAll('.game-word-table tr').length`)) >= 7);
  check('the Chintō share text is squares and a score', await ev(`/^珍答 Chintō[^]*[🟪🟦🟩⬜⬛]/u.test(document.querySelector('.share-text')?.textContent ?? '')`));
  await shot('27-daily-chinto-done.png');
  // Crossword: the day's grid is in the shipped file, so the test types the solution (romaji for one cell, katakana for the rest).
  await clickText('button', 'All puzzles');
  await waitFor('Days you played');
  await ev(`document.querySelectorAll('.daily-tile')[4].querySelector('button.button').click()`);
  check('the crossword opens with its grid and clues', (await waitFor('Across', 15000)) && (await ev(`document.querySelectorAll('.cw-cell').length`)) >= 25);
  await shot('31-daily-crossword.png');
  const cwFile = JSON.parse(readFileSync(join(READER, 'public', 'daily', 'crosswords', 'N5.json'), 'utf8'));
  const today = new Date();
  const dayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const cwIndex = Math.round((Date.parse(dayKey + 'T00:00:00Z') - Date.parse(cwFile.start + 'T00:00:00Z')) / 86400000);
  const cwRows = cwFile.grids[cwIndex].rows;
  const cwSize = cwRows.length;
  const typeInto = (text) => ev(`(() => { const input = document.querySelector('.cw-input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, ${JSON.stringify(text)}); input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  for (let r = 0; r < cwSize; r++) {
    for (let c = 0; c < cwSize; c++) {
      const ch = cwRows[r][c];
      if (ch === '#') continue;
      await ev(`document.querySelectorAll('.cw-cell')[${r * cwSize + c}].click()`);
      await sleep(30);
      await typeInto(ch);
      await sleep(40);
    }
  }
  check('the finished crossword ends on its result, a share text and its words', (await waitFor('Copy to share', 10000)) && (await sleep(1000), await ev(`document.querySelectorAll('.game-word-table tr').length`)) >= 4);
  check('the crossword share text is a grid of squares', await ev(`/^クロスワード Crossword[^]*[🟩⬛]/u.test(document.querySelector('.share-text')?.textContent ?? '')`));
  await shot('32-daily-crossword-done.png');
  await clickText('button', 'All puzzles');
  await waitFor('Days you played');
  const solvedNow = Number(await ev(`(document.body.textContent.match(/(\\d) of 6 solved/) ?? [])[1] ?? -1`));
  check('the header counts the solved dailies', solvedNow >= 1);
  // The calendar: today is a button; it lists what was played, and Open shows a finished puzzle as it was left.
  await ev(`document.querySelector('.daily-calendar button.day.today')?.click()`);
  check('a day on the calendar lists the puzzles played', (await waitFor('Played on', 5000)) && (await ev(`document.querySelectorAll('.daily-played li').length`)) >= 2);
  await shot('33-daily-calendar-day.png');
  await ev(`[...document.querySelectorAll('.daily-played li')].find((li) => li.textContent.includes('Crossword'))?.querySelector('button')?.click()`);
  check('a puzzle reopened from the calendar shows its result and words', (await waitFor('Copy to share', 10000)) && (await ev(`document.querySelectorAll('.game-word-table tr').length`)) >= 4);
  await clickText('button', 'All puzzles');
  await waitFor('Days you played');
  const origin = await ev('location.origin');
  await cmd('Page.navigate', { url: origin + '/popup.html' });
  check('the toolbar popup says how many dailies are solved', await waitFor(`Daily · ${solvedNow} of 6`, 20000));
  // Any page (V6): this build has the optional permission granted (see the top of this file), so the box is on.
  check(
    'the toolbar popup offers Underline this page and shows Shift + hover on every page as on',
    (await waitFor('Underline this page', 5000)) && (await waitFor('Shift + hover on every page', 2000)) && (await ev(`document.querySelector('input[type=checkbox]')?.checked`)) === true,
  );
  await shot('52-popup.png');
  await cmd('Page.navigate', { url: origin + '/study.html#/today' });
  await waitFor('Kanji of the day', 30000);

  // The teahouse (docs/daily-games.md 6): a daily was solved today, so Tama has tea: a tray on the veranda, the treat in the
  // stamp book, a 茶 on the map.
  await ev(`location.hash = '/garden'`);
  await sleep(2500);
  await clickText('button', 'Veranda');
  await sleep(1800);
  check('a solved daily puts a tray beside the basket', await ev(`!!document.querySelector('.tea-tray')`));
  await shot('28-garden-tray.png');
  await key('b');
  await sleep(500);
  check('the stamp book shows the treat of the station', await ev(`document.querySelectorAll('.book-treat').length >= 1`));
  await shot('29-book-treat.png');
  await key('Escape');
  await sleep(300);
  await key('r');
  await sleep(700);
  check('the journey map marks the teahouse stop', await ev(`document.querySelectorAll('.journey-tea').length >= 1`));
  await shot('30-journey-tea.png');
  await key('Escape');
  await sleep(300);

  // Dark mode.
  await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await ev(`location.hash = '/kanji'`);
  await sleep(1000);
  await clickText('.kanji-tile', '人');
  await sleep(1000);
  await shot('17-kanji-dark.png');

  // Persistence: after a reload the marks are still there.
  await cmd('Page.reload');
  await waitFor('Kanji of the day');
  await ev(`location.hash = '/words'`);
  await sleep(2000);
  const knownAfter = await ev(`document.querySelectorAll('.state-dot.known').length`);
  check(`known words survive a reload (${knownAfter})`, knownAfter >= 2);
  await playerChecks();
  await cmd('Page.navigate', { url: (await ev('location.origin')) + '/study.html#/today' });
  await waitFor('Kanji of the day', 30000);
  await anyPageChecks();
  await cmd('Page.navigate', { url: (await ev('location.origin')) + '/study.html#/today' });
  await waitFor('Kanji of the day', 30000);
  await textChecks();
} catch (e) {
  if (!(e instanceof Done)) problems.push('SCRIPT: ' + (e.stack ?? e));
} finally {
  console.log('--- problems ---\n' + (problems.length ? problems.join('\n') : 'none'));
  // The throwaway profile goes once Chrome has let go of it.
  chrome.once('exit', () => rmSync(profile, { recursive: true, force: true }));
  chrome.kill();
  process.exitCode = problems.some((p) => !p.startsWith('screenshot timeout')) ? 1 : 0;
}
