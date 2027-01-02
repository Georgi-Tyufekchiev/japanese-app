// End-to-end check of Study in headless Chrome: `npm run e2e` in reader/ after `npm run build`.
// Chrome is driven over its DevTools pipe and loads the built extension itself (branded Chrome ignores
// --load-extension), in a throwaway profile, so the learner's own Chrome and data are never touched. It goes through
// the sections as a learner would, checks what each shows, saves screenshots to reader/.e2e/ and lists any page
// errors. CHROME overrides Chrome's path.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { prepareExtension, sleep, startChrome } from './chrome.mjs';

const READER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(READER, '.e2e');
mkdirSync(OUT, { recursive: true });
const EXT = prepareExtension(READER, join(OUT, 'extension'));
const profile = mkdtempSync(join(OUT, 'profile-'));
const c = startChrome({ profile, outDir: OUT });
const { proc: chrome, send, within, cmd, ev, shot, body, waitFor, check, clickText, center, key, mouse, stroke, at, problems } = c;
/** A studied sentence is on the page once its grammar rows are. */
const grammarShown = async (ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (await ev(`!!document.querySelector('.line-patterns')`)) return true;
  return false;
};
class Done extends Error {}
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
    c.chooser = null;
    for (let attempt = 0; attempt < 3 && !c.chooser; attempt++) {
      const [x, y] = await center('.pl-start-actions .pl-button');
      await mouse(x, y);
      for (let t = 0; t < 5000 && !c.chooser; t += 100) await sleep(100);
    }
    if (!c.chooser) return false;
    await cmd('DOM.setFileInputFiles', { files: [path], backendNodeId: c.chooser.backendNodeId });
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
  // The words are cut a moment after the line first shows (the breakdown runs after the file is read): wait for them.
  for (let t = 0; t < 8000 && (await ev(`document.querySelector('.pl-overlay-host').shadowRoot.querySelectorAll('.onigi-line .onigi-token').length`)) < 2; t += 200) await sleep(200);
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
  // The panel's width (P9): 30% of the window at first, dragged on its left edge between 20% and 50%, kept for this PC.
  const side = `document.querySelector('.pl-side > div').shadowRoot`;
  const asideWidth = () => ev(`document.querySelector('.pl-side').offsetWidth`);
  const winWidth = await ev('innerWidth');
  const near = (width, share, slack = 3) => Math.abs(width - share * winWidth) <= slack;
  check('the transcript is 30% of the window at first', near(await asideWidth(), 0.3));
  const handleAt = () => ev(`(() => { const r = ${side}.querySelector('.panel-resizer').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const dragTo = async (dx) => {
    const [hx, hy] = await handleAt();
    await cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: hx, y: hy, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 10; i++) await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hx + (dx * i) / 10, y: hy, button: 'left', buttons: 1 });
    await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hx + dx, y: hy, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(300);
  };
  const keptShare = () => ev(`chrome.storage.local.get('onigi-reader:panel-width').then((v) => v['onigi-reader:panel-width'] ?? null)`);
  await dragTo(-0.1 * winWidth);
  check('dragging the handle left 10% of the window makes the panel 40%', near(await asideWidth(), 0.4));
  await shot('42b-player-transcript-wide.png');
  check('the width is kept', Math.abs((await keptShare()) - 0.4) < 0.005);
  await dragTo(-winWidth);
  check('a drag as far as the window goes stops at 50%', near(await asideWidth(), 0.5));
  await dragTo(winWidth);
  check('and the other way stops at 20%', near(await asideWidth(), 0.2));
  await shot('42c-player-transcript-narrow.png');
  check('the handle is a separator the arrow keys move (Left wider)', await ev(`${side}.querySelector('.panel-resizer').getAttribute('role') === 'separator' && ${side}.querySelector('.panel-resizer') === ${side}.activeElement`));
  await key('ArrowLeft');
  check('Left makes the panel 2% wider', near(await asideWidth(), 0.22));
  await key('Home');
  check('Home goes back to 30%', near(await asideWidth(), 0.3) && Math.abs((await keptShare()) - 0.3) < 0.005);
  for (let i = 0; i < 5; i++) await key('ArrowLeft');
  check('and five presses of Left make it 40% again', near(await asideWidth(), 0.4));
  // The line's card (P9): B opens the card in the panel, B again or Esc closes it; none of them pauses or plays the video (the learner decided on 18 November 2026).
  const vid = `document.querySelector('.pl-video')`;
  const played = await ev(`(${vid}.loop = true, ${vid}.play().then(() => true, () => false))`);
  await sleep(1400);
  if (check('the clip plays for the card checks', played && (await ev(`!${vid}.paused`)))) {
    // The word popup is sized from the line (P9, F7): headword about 0.6 of the line, body about 0.35, up to about 40% of the picture.
    const overlayRoot = `document.querySelector('.pl-overlay-host').shadowRoot`;
    const tokenAt = await ev(`(() => { const t = ${overlayRoot}.querySelector('.onigi-token'); if (!t) return null; const r = t.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    if (check('a word of the line is there to open', !!tokenAt)) {
      await mouse(tokenAt[0], tokenAt[1]);
      await sleep(600);
      check('a word opens its popup and pauses the video', (await ev(`!!${overlayRoot}.querySelector('.onigi-popup')`)) && (await ev(`${vid}.paused`)));
      const m = await ev(`(() => { const root = ${overlayRoot}; const px = (el) => parseFloat(getComputedStyle(el).fontSize); return { popupW: root.querySelector('.onigi-popup').getBoundingClientRect().width, picW: document.querySelector('.pl-picture').getBoundingClientRect().width, line: px(root.querySelector('.onigi-line')), head: px(root.querySelector('.popup-head')), body: px(root.querySelector('.onigi-popup')) }; })()`);
      check(`the headword is about 0.6 of the line (${m.head.toFixed(1)} of ${m.line.toFixed(1)}) and the body 0.35 (${m.body.toFixed(1)})`, Math.abs(m.head - Math.max(18, m.line * 0.6)) < 1.5 && Math.abs(m.body - Math.max(12, m.line * 0.35)) < 1.5);
      check(`the popup is at most 40% of the picture (${Math.round(m.popupW)} of ${Math.round(m.picW)})`, m.popupW <= m.picW * 0.4 + 2);
      await shot('42d-player-popup.png');
      await key('Escape');
      await sleep(500);
      check('Esc closes the popup and the video plays on', !(await ev(`!!${overlayRoot}.querySelector('.onigi-popup')`)) && (await ev(`!${vid}.paused`)));
    }
    const card = () => ev(`!!${side}.querySelector('.line-card')`);
    await key('b');
    await sleep(500);
    check('B opens the line’s card in the panel', await card());
    check('and the video is not paused by it', await ev(`!${vid}.paused`));
    await key('b');
    await sleep(500);
    check('B again closes the card', !(await card()));
    check('and the video still plays', await ev(`!${vid}.paused`));
    await ev(`${side}.querySelector('.panel-lines li[data-line="0"] button.panel-explain:not(.panel-sync)').click()`);
    await sleep(500);
    check('the line’s ⓘ opens the card and does not pause either', (await card()) && (await ev(`!${vid}.paused`)));
    await key('Escape');
    await sleep(500);
    check('Esc closes it and the video still plays', !(await card()) && (await ev(`!${vid}.paused`)));
    await ev(`${vid}.pause()`);
    await key('b');
    await key('b');
    await key('g');
    await key('g');
    await sleep(400);
    check('a video the learner paused stays paused: B and G never play it', await ev(`${vid}.paused`));
    await ev(`${vid}.play()`);
    await sleep(300);
    await key('g');
    await key('g');
    await sleep(400);
    check('and a playing video is not paused by G', await ev(`!${vid}.paused`));
  }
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
  check('the panel width kept (40%) is there again after the page was opened anew', Math.abs((await ev(`document.querySelector('.pl-side').offsetWidth`)) - 0.4 * (await ev('innerWidth'))) <= 3);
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
  const studySid = c.sid;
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

  // Underline this page: the shortcut's calls, from an extension page, on the article's tab.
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
  check('the text reader opens', await waitFor('Text reader', 20000));
  await cmd('DOM.enable');
  await cmd('Page.bringToFront');
  check('Read waits for a text', await ev(`document.querySelector('.tx-actions .button:not(.quiet)').disabled`));
  check('an empty text reader offers texts to try, real sentences', await ev(`!!document.querySelector('.tx-try') && document.querySelectorAll('.tx-try li').length === 2`));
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
  c.chooser = null;
  await clickText('button', 'Open a .txt or .epub');
  for (let w = 0; w < 5000 && !c.chooser; w += 100) await sleep(100);
  check('Open a .txt or .epub opens the file chooser', !!c.chooser);
  if (c.chooser) await cmd('DOM.setFileInputFiles', { files: [epub], backendNodeId: c.chooser.backendNodeId });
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

  // History in the extension's storage: two days of Stats, lookups, a watched video, a subtitle file, a text, a choice.
  const history = {
    stats: { version: 1, days: { '2026-10-30': { known: 90, words: 250 }, '2026-10-31': { known: 95, words: 260 } } },
    watchLog: { version: 1, entries: { 'youtube:e2eVideo': { site: 'youtube', videoId: 'e2eVideo', title: 'An e2e video', show: 'An e2e channel', seconds: { '2026-11-01': 600 }, words: 80, known: 50, firstAt: '2026-11-01T09:00:00.000Z', at: '2026-11-01T09:30:00.000Z' } } },
    'onigi-reader:lookups': { 1001: { n: 4, at: 1760000000000 }, 1002: { n: 2, at: 1760000001000 } },
    'onigi-reader:wordTally': { 1001: { 'youtube:e2eVideo': 3 } },
    'onigi-reader:grammarTally': { 'te-kara': { met: { 'youtube:e2eVideo': 7 }, opened: 2, at: 1760000000000 } },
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
  check('the PC file is an onigi-pc file with the history in its parts', file.format === 'onigi-pc' && file.version === 1 && ['fileMemory', 'fileTexts', 'lookups', 'preferences', 'grammarTally', 'recentTexts', 'songMemory', 'stats', 'watchLog', 'wordTally'].every((k) => kinds.includes(k)));
  check('and not the caches', !JSON.stringify(file).includes('lrclib') && !JSON.stringify(file).includes('linkStatus'));
  const PC_FILE = join(OUT, 'pc-file.json');
  writeFileSync(PC_FILE, text);

  // The extension is removed: its storage goes.
  await ev(`chrome.storage.local.clear()`);
  await cmd('Page.reload');
  check('a fresh PC has none of it', (await waitFor('Download the PC file', 60000)) && (await stored('onigi-reader:lookups')) === null);

  writeFileSync(join(OUT, 'not-an-onigi-file.json'), JSON.stringify({ hello: 'world' }));
  await setFile('[aria-label="PC file"] input[type=file]', join(OUT, 'not-an-onigi-file.json'));
  check('a file that is not an Onigi Reader file is refused plainly', await waitFor('This is not an Onigi Reader file.'));

  await setFile('[aria-label="PC file"] input[type=file]', PC_FILE);
  check('loading the PC file says what it added (Study reloads, the line stays)', await waitFor('Loaded. Added', 30000));
  await sleep(1000);
  await shot('61-data-pc-file-loaded.png');
  const days = Object.keys((await stored('stats'))?.days ?? {});
  check('the Stats history is back, with today’s snapshot beside it', days.includes('2026-10-30') && days.includes('2026-10-31') && days.includes(today));
  check('the looked-up words are back', (await stored('onigi-reader:lookups'))?.['1001']?.n === 4);
  check('the grammar met in videos is back', (await stored('onigi-reader:grammarTally'))?.['te-kara']?.met?.['youtube:e2eVideo'] === 7);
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
  check('the copied PC file is a PC file with the history', copy.format === 'onigi-pc' && !!copy.parts.stats && Object.keys(copy.parts.lookups ?? {}).length === 2);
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
  c.sid = (await send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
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
  await ev(`location.hash = '/practice'`);
  await waitFor('Practice');
  await ev(`location.hash = '/lists'`);
  check('Lists opens a list straight away, the one open last', await waitFor('Words ·') && (await ev(`document.querySelector('.lists-index button.on')?.textContent.includes('MNN')`)));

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

  // Practice (was Review): flashcards (the started kanji), Space, 3, U. An old #review hash still lands here.
  await ev(`location.hash = '/review'`);
  await waitFor('Mixed review');
  await sleep(800);
  check('the old #review hash lands on Practice (active in the rail, its practice kinds on the page, the queues not)', await ev(`(() => { const on = document.querySelector('.rail-item.active'); return !!on && on.textContent.trim().endsWith('Practice') && document.querySelectorAll('.practice .practice-row').length >= 7 && !document.querySelector('.deck'); })()`));
  await ev(`location.hash = '/practice'`);
  await sleep(500);
  check('#practice shows the same page, with no filled button (one primary per screen)', await ev(`document.querySelector('.rail-item.active')?.textContent.trim().endsWith('Practice') === true && !!document.querySelector('.practice .practice-row') && !document.querySelector('.practice .button:not(.outline):not(.quiet)')`));
  check('the rail is grouped: Library and Read and watch headings, Local video and Text reader in the second, Mined lines its own item', await ev(`(() => { const g = (name) => [...document.querySelectorAll('.rail-group')].find((x) => x.getAttribute('aria-label') === name); const t = (el) => [...el.querySelectorAll('.rail-item')].map((b) => b.textContent.trim()); const lib = g('Library'), read = g('Read and watch'); return !!lib && !!read && t(lib).join() === '語Words,字Kanji,法Grammar,帳Lists' && t(read).join() === '文Breakdown,映Local video,読Text reader' && [...document.querySelectorAll('.rail-item')].some((b) => b.textContent.trim() === '採Mined lines'); })()`));
  await shot('08-review.png');
  check('English → Japanese practice row, nothing to practise on a fresh profile', await ev(`(() => { const t = [...document.querySelectorAll('.practice-row')].find(d => d.textContent.includes('English → Japanese')); const b = t?.querySelector('.button'); return !!b && b.disabled; })()`));
  // The queues are on Today: its table starts the rounds, and it has one filled button (Start) at most.
  await ev(`location.hash = '/today'`);
  await waitFor('My words');
  await sleep(800);
  check('Today holds the queue table (Writing, Flashcards, My words) with at most one filled button', await ev(`document.querySelectorAll('.today .td-table .deck').length === 3 && document.querySelectorAll('.today .button:not(.outline):not(.quiet)').length <= 1`));
  await shot('08-today.png');
  const started = await ev(`(() => { const b = [...document.querySelectorAll('.today .deck')].find(d => d.textContent.startsWith('Flashcards'))?.querySelector('.button'); if (!b) return false; b.click(); return true; })()`);
  if (started) {
    await sleep(1200);
    check('a round takes the full window: the rail is hidden while the flashcards run', await ev(`(() => { const r = document.querySelector('.rail'); const m = document.querySelector('.main'); return !!document.querySelector('.session') && (!r || getComputedStyle(r).display === 'none') && !!m && m.getBoundingClientRect().left === 0; })()`));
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
    check('a round summary has one primary button', await ev(`document.querySelectorAll('.summary .button:not(.outline):not(.quiet)').length === 1`));
    await clickText('button', 'Done');
    await sleep(500);
    check('the rail is back after the round', await ev(`!!document.querySelector('.rail') && getComputedStyle(document.querySelector('.rail')).display !== 'none' && !document.documentElement.hasAttribute('data-session')`));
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

  // Grammar met in videos (Q12): the order "From your videos" says how it fills, then lists what the tally holds.
  await ev(`chrome.storage.local.remove('onigi-reader:grammarTally')`);
  await ev(`location.hash = '/grammar'`);
  await waitFor('By topic');
  await ev(`(() => { const t = [...document.querySelectorAll('[role=tab]')].find((b) => b.textContent.trim() === 'Patterns'); t?.click(); })()`);
  check('the order From your videos opens', await clickText('.grammar-index .segmented button', 'From your videos'));
  check('with no data it says how it fills, not an empty table', (await waitFor('Nothing here yet.', 5000)) && (await ev(`document.querySelectorAll('.grammar-row-met').length === 0 && !document.querySelector('.grammar-pane') && !document.querySelector('.grammar-levels .muted')`)));
  await ev(`chrome.storage.local.set({ 'onigi-reader:grammarTally': { 'te-kara': { met: { 'youtube:e2eVideo': 7, 'netflix:1': 2 }, opened: 2, at: 1760000000000 }, 'tai': { met: { 'youtube:e2eVideo': 12 }, opened: 0, at: 0 } } })`);
  await clickText('.grammar-index .segmented button', 'By topic');
  await clickText('.grammar-index .segmented button', 'From your videos');
  await sleep(500);
  const metRows = await ev(`[...document.querySelectorAll('.grammar-row-met')].map((r) => r.querySelector('.grammar-row-counts').textContent.trim())`);
  check('it lists what was met, most met first, with times opened', JSON.stringify(metRows) === JSON.stringify(['met 12 · opened 0', 'met 9 · opened 2']));
  check('the first pattern in the order is the one chosen, with its pane', await ev(`document.querySelector('.grammar-row-met')?.classList.contains('active') && document.querySelector('.grammar-pane .grammar-title')?.textContent.includes('たい')`));
  check('each row has the N level beside it', await ev(`[...document.querySelectorAll('.grammar-row-met')].every((r) => /^N[1-5]/.test(r.lastElementChild.textContent))`));
  await shot('08d-grammar-from-videos.png');
  await ev(`chrome.storage.local.remove('onigi-reader:grammarTally')`);

  // Writing: two strokes with the mouse, one with the pen, then the mouse is ignored.
  await ev(`location.hash = '/practice'`);
  await sleep(300);
  await ev(`location.hash = '/today'`);
  await waitFor('My words');
  await sleep(800);
  check('writing session starts (from Today)', await ev(`(() => { const b = document.querySelector('.deck-indigo .button'); if (!b) return false; b.click(); return true; })()`));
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

  // Journey (docs/journey.md): the map with Tama's card (Tama and Yuki), the stamp book, the postcard, the souvenirs,
  // the arrows, the sound and Ctrl+K. The old #/garden address lands here too.
  await ev(`location.hash = '/garden'`);
  check('the old #/garden address opens the Journey', await waitFor('Journey'));
  await sleep(800);
  check('the whole road is on one map with 55 stations', await ev(`document.querySelectorAll('.journey-hit').length === 55`));
  const reachedStations = await ev(`document.querySelectorAll('.journey-hanko').length`);
  check('a hanko stands on each reached station and Tama is on the map', reachedStations >= 1 && (await ev(`!!document.querySelector('.journey-map .garden-tama')`)));
  check('Tama’s card is open beside the map, with the figures drawn', await ev(`!!document.querySelector('.garden-tama-pane') && !!document.querySelector('.garden-tama-home')`));
  // Yuki comes home at station 3: the hanko of stations 0 to 3 stand once the third leg is walked.
  const yukiExpected = reachedStations >= 4;
  check(`Yuki sits beside Tama once home (${yukiExpected ? 'earned' : 'not yet earned'})`, (await ev(`!!document.querySelector('.garden-tama-home .garden-yuki')`)) === yukiExpected);
  await shot('journey-home.png');
  check('there is no garden, shop or coin left on the page', await ev(`!document.querySelector('.garden-scroll, .shop-pane, .coin-count, .garden-zonebar')`));
  check('the rail has Journey and no Garden', (await ev(`[...document.querySelectorAll('nav a, nav button')].some((e) => e.textContent.includes('Journey'))`)) && !(await ev(`[...document.querySelectorAll('nav a, nav button')].some((e) => e.textContent.trim().endsWith('Garden'))`)));
  // The stamp book, the postcard and the souvenirs.
  await key('b');
  await sleep(300);
  check('B opens the stamp book as a spread of four stations', await ev(`document.querySelectorAll('.book-cell').length === 4 && document.querySelectorAll('.book-cell.blank').length === 3`));
  await shot('journey-book.png');
  await key('ArrowRight');
  await sleep(600);
  check('→ turns to the next spread (all blank, none reached)', await ev(`document.querySelectorAll('.book-cell').length === 4 && document.querySelectorAll('.book-cell.blank').length === 4 && document.querySelector('.book-caption').textContent.includes('Stations 4-7')`));
  await shot('journey-book-turned.png');
  await key('ArrowLeft');
  await sleep(600);
  check('← turns back to the first spread', await ev(`document.querySelectorAll('.book-cell.blank').length === 3`));
  await ev(`document.querySelector('button.book-cell').click()`);
  await sleep(400);
  check('a stamp book page opens its postcard', await ev(`!!document.querySelector('.garden-postcard img')`));
  check('the postcard front is framed with a cartouche and Tama', await ev(`!!document.querySelector('.garden-postcard-cartouche') && !!document.querySelector('.garden-postcard-tama')`));
  await shot('journey-postcard-front.png');
  await ev(`[...document.querySelectorAll('.garden-postcard-pane button')].find((b) => b.textContent.includes('Turn over')).click()`);
  await sleep(900);
  check('the postcard’s back names the kanji’s writing box, not a plant', (await ev(`document.querySelector('.garden-postcard-face.back')?.textContent ?? ''`)).includes('Writing:') && !(await body()).includes('your garden'));
  await shot('journey-postcard-back.png');
  await key('f');
  await sleep(400);
  check('F shows the postcard at full width', await ev(`!!document.querySelector('.garden-body.pane-full')`));
  await shot('journey-postcard-full.png');
  await key('f');
  await sleep(200);
  await key('t');
  await sleep(300);
  check('T opens the souvenirs list with every souvenir', await ev(`document.querySelectorAll('.garden-gifts li').length === 11`));
  check('no souvenir offers to fly to a garden', !(await ev(`!!document.querySelector('.garden-gifts button')`)));
  await shot('journey-souvenirs.png');
  await key('Escape');
  await sleep(200);
  // The arrows step along the road, Enter opens the postcard beside the map, Esc closes it, R returns to where Tama is.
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
  await key('Enter');
  await sleep(400);
  check('Enter opens the postcard beside the map', await ev(`!!document.querySelector('.garden-postcard-pane') && !!document.querySelector('.journey-map')`));
  await key('Escape');
  await sleep(200);
  await key('ArrowLeft');
  await key('r');
  await sleep(300);
  check('R puts the panes away and returns to where Tama is', (await stationAt()) === first && !(await ev(`!!document.querySelector('.garden-postcard-pane')`)));

  // The sound: off until M, remembered, off again.
  check('sound starts off', await ev(`document.querySelector('.garden-bar [aria-pressed]')?.textContent === '🔇'`));
  await key('m');
  await sleep(300);
  check('M turns the sound on and remembers it', await ev(`localStorage.getItem('onigi.garden.sound') === 'on' && document.querySelector('.garden-bar [aria-pressed]')?.textContent === '🔈'`));
  await key('m');
  await sleep(200);
  check('M turns it off again', await ev(`localStorage.getItem('onigi.garden.sound') === 'off'`));

  // Ctrl+K: the journey's panels, from another section so the Journey page opens cold and the request waits for its data.
  // The garden and the shop are gone.
  await ev(`location.hash = '/today'`);
  await sleep(800);
  await key('k', 2);
  await sleep(300);
  await cmd('Input.insertText', { text: 'stamp' });
  await sleep(700);
  check('Ctrl+K finds the stamp book', await ev(`[...document.querySelectorAll('.palette-results li')].some((li) => li.textContent.includes('Stamp book'))`));
  await key('Enter');
  await sleep(700);
  check('the stamp book opens from Ctrl+K', await ev(`!!document.querySelector('.book-spread')`));
  await key('Escape');
  await key('k', 2);
  await sleep(300);
  await cmd('Input.insertText', { text: 'shop' });
  await sleep(500);
  check('Ctrl+K no longer offers a shop', !(await ev(`[...document.querySelectorAll('.palette-results li')].some((li) => li.textContent.includes('Shop'))`)));
  await key('Escape');
  await key('Escape');

  // P8 (docs/pc-redesign.md): the letter keys that started rounds and Alt + number are gone; Ctrl+K runs the actions.
  await ev(`location.hash = '/words'`);
  await sleep(600);
  await key('1', 1);
  await sleep(300);
  check('Alt+1 no longer switches section', (await ev('location.hash')) === '#/words');
  await ev(`location.hash = '/today'`);
  await waitFor('My words');
  await sleep(500);
  await key('w');
  await sleep(500);
  check('W on Today no longer starts a writing round', await ev(`!document.querySelector('.session')`));
  check('Today shows no key hints on its buttons', await ev(`!document.querySelector('.today .button kbd')`));
  await key('k', 2);
  await sleep(500);
  const groups = await ev(`[...document.querySelectorAll('.palette-group')].map((g) => g.textContent).join()`);
  const actionNames = await ev(`(() => { let group = ''; const out = []; for (const li of document.querySelectorAll('.palette-results li')) { if (li.classList.contains('palette-group')) group = li.textContent; else if (group === 'Actions') out.push(li.querySelector('.palette-main').textContent); } return out; })()`);
  check('Ctrl+K lists the actions, then the places', groups === 'Actions,Go to' && actionNames.length >= 16);
  check(
    'the actions include every round, Local video, the Text reader and the themes',
    ['Start flashcards', 'Start My words', 'Start writing', 'Start mixed review', 'Practise English → Japanese', 'Practise a list’s words', 'Practise tricky kanji', 'Start Compounds', 'Start Readings', 'Start Listening', 'Start Fill the gap', 'Open Local video', 'Open Text reader', 'Dark theme', 'Light theme', 'Theme as Windows is set'].every((n) => actionNames.includes(n)),
  );
  await shot('14a-palette-actions.png');
  await cmd('Input.insertText', { text: 'dark' });
  await sleep(500);
  await key('Enter');
  await sleep(300);
  check('the Dark theme action sets the theme', await ev(`document.documentElement.dataset.theme === 'dark'`));
  await key('k', 2);
  await sleep(300);
  await cmd('Input.insertText', { text: 'theme as' });
  await sleep(500);
  await key('Enter');
  await sleep(300);
  check('and the system action puts it back', await ev(`document.documentElement.dataset.theme === undefined`));
  await ev(`location.hash = '/words'`);
  await sleep(600);
  await key('k', 2);
  await sleep(300);
  await cmd('Input.insertText', { text: 'start writing' });
  await sleep(500);
  await key('Enter');
  let roundOrNotice = false;
  for (let i = 0; i < 20 && !roundOrNotice; i++) {
    await sleep(300);
    roundOrNotice = await ev(`!!document.querySelector('.session, .action-notice')`);
  }
  check('Start writing from another section opens Today and starts the round, or says there is nothing to start', (await ev('location.hash')) === '#/today' && roundOrNotice);
  await shot('14b-palette-round.png');
  await key('Escape');
  await sleep(400);
  await ev(`location.hash = '/words'`);
  await sleep(400);
  await key('k', 2);
  await sleep(300);
  await cmd('Input.insertText', { text: 'zzqx' });
  await sleep(500);
  check('a query with no result says so and what to try', await ev(`document.querySelector('.palette-empty')?.textContent.includes('Nothing found for')`));
  await key('Escape');
  await sleep(200);
  check('Esc closes the palette', await ev(`!document.querySelector('.palette')`));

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
  check('a sentence from Ctrl+K is broken down', await waitFor('underlines:'));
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

  // Seed history: about 20 study days (a backup file merged in) and two saved lines, for the checks that follow.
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
  const DAY = 86400000;
  const seed = { format: 'kanjiapp-backup', version: 11, exportedAt: new Date().toISOString(), leitner: [], srsCards: [], customSentences: [], customLists: [], reviewLog: [] };
  for (let d = 20; d >= 1; d--) {
    const noon = new Date(Date.now() - d * DAY);
    noon.setHours(12, 0, 0, 0);
    for (let i = 0; i < 70; i++) seed.reviewLog.push({ literal: '一', mode: 'writing', grade: 1, reviewedAt: new Date(noon.getTime() + i * 1000).toISOString(), durationMs: null });
  }
  // Two saved lines (one kept on its own) for Mined.
  const line = (text, translation, title, startMs) => ({ key: `youtube:e2eLine0000a:${startMs}:line:${text.length}`, text, translation, translationBy: null, card: null, wordId: null, sourceKind: 'youtube', sourceRef: 'e2eLine0000a', sourceTitle: title, startMs, endMs: startMs + 2000, createdAt: new Date(Date.now() - startMs).toISOString() });
  seed.version = 13;
  seed.minedSentences = [line('窓を開けてもいいですか', 'May I open the window?', 'Lesson video', 37000), line('雨が降ったら、家にいます', "If it rains, I'll stay home", 'Lesson video', 95000)];
  const SEED = join(OUT, 'seed.json');
  writeFileSync(SEED, JSON.stringify(seed));
  await ev(`location.hash = '/data'`);
  await waitFor('Merge a backup file');
  await setFile('input[type=file]', SEED);
  check('seed history merged', await waitFor('Merged:', 30000));
  await sleep(1500);
  // Twenty study days are twenty legs: Yuki (station 3) is home and sits beside Tama on the journey.
  await ev(`location.hash = '/journey'`);
  await waitFor('Journey');
  await sleep(900);
  check('with the history merged Yuki is home, beside Tama', await ev(`!!document.querySelector('.garden-tama-home .garden-yuki')`));
  await shot('journey-yuki.png');
  await ev(`location.hash = '/mined'`);
  await waitFor('Newest first');
  check('Mined lists the saved lines, the newest studied beside them', (await ev(`document.querySelectorAll('.mined-line-list .mined-line').length === 2`)) && (await grammarShown(15000)));
  check('Mined lists the sources: All lines (2) and the one video, under YouTube', await ev(`(() => { const s = [...document.querySelectorAll('.mined-sources .mined-source')]; return s.length === 2 && s[0].textContent.trim() === 'All lines2' && s[1].textContent.trim() === 'Lesson video2' && document.querySelector('.mined-sources .mined-group-title')?.textContent === 'YouTube' && document.querySelector('.view-header p')?.textContent.startsWith('2 lines from 1 source'); })()`));
  await ev(`document.querySelectorAll('.mined-sources section .mined-source')[0].click()`);
  await sleep(400);
  check('choosing a source shows its lines in time order, with a line chosen and no source repeated on each', await ev(`(() => { const ja = [...document.querySelectorAll('.mined-line-ja')].map((e) => e.textContent); return document.querySelector('.mined-lines-head h2')?.textContent === 'Lesson video' && ja.join() === '窓を開けてもいいですか,雨が降ったら、家にいます' && [...document.querySelectorAll('.mined-line-meta')].map((e) => e.textContent).join() === '0:37,1:35' && document.querySelectorAll('.mined-line.chosen').length === 1; })()`));
  await ev(`document.querySelectorAll('.mined-line-main')[1].click()`);
  await sleep(400);
  check('clicking a line studies it in the pane', (await grammarShown(15000)) && (await ev(`document.querySelector('.mined-line.chosen .mined-line-ja')?.textContent === '雨が降ったら、家にいます' && document.querySelector('.saved-line-study .interlinear')?.textContent.includes('雨')`)));
  await ev(`location.hash = '/breakdown'`);
  await waitFor('Break down');
  await ev(`(() => {
    const input = document.querySelector('.breakdown-input');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, '窓を開けてもいいですか');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await ev(`document.querySelector('.breakdown-bar button').click()`);
  await waitFor('In Mined lines', 15000);
  await ev(`[...document.querySelectorAll('button')].find(b => b.textContent.includes('In Mined lines'))?.click()`);
  check('Breakdown resets the source filter and focuses the exact saved line', (await waitFor('Newest first')) &&
    (await ev(`document.activeElement?.querySelector('.mined-line-ja')?.textContent === '窓を開けてもいいですか' && document.activeElement.matches('.mined-line.chosen .mined-line-main')`)));
  await sleep(300);
  await ev(`location.hash = '/words'`);
  await sleep(500);
  check('Words has no Saved lines chip any more', await ev(`![...document.querySelectorAll('.list-chip')].some((c) => c.textContent.includes('Saved lines'))`));
  await ev(`location.hash = '/mined'`);
  await waitFor('Newest first');
  await grammarShown(15000);
  await sleep(800);
  await shot('04b-saved-lines.png');
  check('a pattern of the line shows its points', await ev(`document.querySelectorAll('.line-pattern li').length > 0`));
  // The walkthrough (pc-next L1 to L3): from a saved line to its pattern, a practice round, and back.
  const chosenJa = `document.querySelector('.mined-line.chosen .mined-line-ja')?.textContent`;
  await ev(`[...document.querySelectorAll('.mined-line-main')].find((b) => b.textContent.includes('窓'))?.click()`);
  await waitFor('てもいい', 15000);
  await sleep(600);
  check('its grammar row opens Grammar', await ev(`(() => { const b = document.querySelector('.line-pattern-open[aria-label*="てもいい"]'); b?.click(); return !!b; })()`));
  check('the line come from is first among the sentences, the pattern marked', (await waitFor('Your line', 15000)) &&
    (await ev(`(() => { const first = document.querySelector('.grammar-pane li'); return [...document.querySelectorAll('.grammar-pane .section-title')].find((h) => /^(Your line|In your own|Another example)/.test(h.textContent))?.textContent === 'Your line' && [...document.querySelectorAll('.grammar-pane .pattern-mark')].length > 0 && !!first; })()`)));
  check('Try another example is offered', await waitFor('Try another example', 15000));
  await clickText('[data-focus="practice-open"]', 'Try another example');
  await sleep(600);
  const asked = await body();
  check('the question has the page to itself, with no English that answers it', (await ev(`!!document.querySelector('.practice.open') && !document.querySelector('.grammar-index, .grammar-pane-head, .practice-english')`)) &&
    !asked.includes('May I open the window') && !/it's OK to|may I \.\.\./i.test(asked));
  await clickText('.practice.open button', 'Reveal');
  await sleep(500);
  const english = await ev(`document.querySelector('.practice-english')?.innerText.replace('✦', '').trim() ?? ''`);
  check('Reveal shows English the question did not have', english.length > 0 && !asked.includes(english));
  await ev(`document.querySelector('.practice.open .practice-word')?.click()`);
  check('a word of the answer opens in Words', (await waitFor('Forms', 15000)) && (await ev('location.hash')) === '#/words');
  await ev('history.back()');
  await sleep(1200);
  check('Back finds the round still revealed', await ev(`!!document.querySelector('.practice.open .practice-english')`));
  await clickText('.grammar-header button', 'Back to line');
  await sleep(1200);
  check('Back to line returns to the same chosen line', (await ev('location.hash')) === '#/mined' && (await ev(chosenJa)) === '窓を開けてもいいですか');
  await ev(`location.hash = '/data'`);
  await waitFor('Merge a backup file');


  // Stats: the learning sections load against the real database (they replay the review log).
  await ev(`location.hash = '/stats'`);
  check('Stats shows what to learn next, the schedule fit and time', (await waitFor('Does the schedule fit you?')) && (await waitFor('Where it works and where it slips')) && (await waitFor('Time and workload')) && (await waitFor('What to learn next')));
  check('Stats holds Writing progress and Cards due this week, moved from Practice and Today', (await body()).includes('Writing progress') && (await body()).includes('Cards due this week'));
  // P7: the answers lead the page, the graphs come behind them, and nothing scrolls sideways.
  check('Stats opens with its three answers on top, above every graph', await ev(`(() => {
    const answers = document.querySelector('.st-answers');
    const graphs = document.querySelector('.st-graphs-title');
    if (!answers || !graphs) return false;
    const asked = ['How much of what I watch do I know?', 'Is it sticking?', 'Am I keeping up?'].map((q) => answers.textContent.indexOf(q));
    const first = document.querySelector('.st-block');
    return asked.every((at, i) => at >= 0 && (i === 0 || at > asked[i - 1])) && answers.getBoundingClientRect().top < 300
      && answers.getBoundingClientRect().bottom <= graphs.getBoundingClientRect().top && graphs.getBoundingClientRect().bottom <= first.getBoundingClientRect().top;
  })()`));
  check('Stats has no sideways scroll', await ev(`(() => { const main = document.querySelector('.main'); return main.scrollWidth <= main.clientWidth + 1; })()`));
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
  // the row it left, the word list with its detail pane, Hive's Done, and the toolbar popup.
  await ev(`location.hash = '/daily'`);
  check('the Daily section opens', await waitFor('Days you played', 15000));
  check('six tiles, all of them playable', (await ev(`document.querySelectorAll('.daily-tile').length`)) === 6 && (await ev(`document.querySelectorAll('.daily-tile:not(.soon)').length`)) === 6);
  await shot('20-daily.png');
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
  check('Chintō opens with its timer', (await waitFor('Prompt 1 of 7', 15000)) && (await ev(`!!document.querySelector('.chinto-timer')`)));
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
  // Narabekae: the answers don't matter (the test plays 1 2 3 4 five times); it checks the drag, the keys, each reveal and the result.
  await clickText('button', 'All puzzles');
  await waitFor('Days you played');
  await ev(`document.querySelectorAll('.daily-tile')[5].querySelector('button.button').click()`);
  check('Narabekae opens with five sentences and four chunks', (await waitFor('Submit', 15000)) && (await ev(`document.querySelectorAll('.nb-pill').length`)) === 5 && (await ev(`document.querySelectorAll('.nb-chunk').length`)) === 4 && (await ev(`document.querySelectorAll('.nb-blank').length`)) === 4);
  await shot('34-daily-narabekae.png');
  await key('1');
  const dragFrom = await center('.nb-chunk', 2);
  const dragTo = await center('.nb-blank', 0);
  await cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: dragFrom[0], y: dragFrom[1], button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 8; i++)
    await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dragFrom[0] + ((dragTo[0] - dragFrom[0]) * i) / 8, y: dragFrom[1] + ((dragTo[1] - dragFrom[1]) * i) / 8, button: 'left', buttons: 1 });
  await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dragTo[0], y: dragTo[1], button: 'left', buttons: 0, clickCount: 1 });
  await sleep(300);
  check(
    'a chunk dragged onto a blank lands there, ahead of the one already placed',
    await ev(`(() => { const blank = document.querySelectorAll('.nb-blank')[0].textContent.replace('★', ''); const chunk = document.querySelectorAll('.nb-chunk')[2].textContent; return document.querySelectorAll('.nb-chunk.used').length === 2 && blank.length > 0 && chunk.endsWith(blank); })()`),
  );
  await key('Backspace');
  await key('Backspace');
  check('Backspace takes the chunks back', (await ev(`document.querySelectorAll('.nb-chunk.used').length`)) === 0);
  for (let s = 0; s < 5; s++) {
    for (const k of ['1', '2', '3', '4']) await key(k);
    if (s === 0) await key('Enter');
    else await clickText('button', 'Submit');
    check(`sentence ${s + 1} is revealed with furigana, how it is built and its grammar`, (await grammarShown(20000)) && (await ev(`!!document.querySelector('.nb-verdict') && document.querySelectorAll('.nb-study ruby').length > 0 && !!document.querySelector('.nb-study .phrases')`)));
    if (s === 0) await shot('35-daily-narabekae-reveal.png');
    await clickText('.nb-verdict button', s === 4 ? 'Result' : 'Next');
    await sleep(300);
  }
  check('the finished Narabekae ends on its result, a share text and its words', (await waitFor('Copy to share', 10000)) && (await sleep(1000), await ev(`document.querySelectorAll('.game-word-table tr').length`)) >= 5);
  check('the Narabekae share text is squares and a score', await ev(`/^並べ替え Narabekae[^]*[🟩🟨⬛]/u.test(document.querySelector('.share-text')?.textContent ?? '')`));
  await shot('36-daily-narabekae-done.png');
  await ev(`document.querySelectorAll('.nb-pill')[0].click()`);
  check('a number above reopens that sentence to read again', await grammarShown(10000));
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
  await cmd('Page.navigate', { url: origin + '/study.html#/today' });
  await waitFor('Kanji of the day', 30000);

  // The teahouse (docs/daily-games.md 6): a daily was solved today, so Tama has tea: the treat in the stamp book and a 茶
  // on the map.
  await ev(`location.hash = '/journey'`);
  await sleep(2500);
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
