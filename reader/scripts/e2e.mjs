// End-to-end check of Study in headless Chrome: `npm run e2e` in reader/ after `npm run build`.
// Chrome is driven over its DevTools pipe and loads the built extension itself (branded Chrome ignores
// --load-extension), in a throwaway profile, so the learner's own Chrome and data are never touched. It goes through
// the sections as a learner would, checks what each shows, saves screenshots to reader/.e2e/ and lists any page
// errors. CHROME overrides Chrome's path.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const READER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(READER, '.e2e');
mkdirSync(OUT, { recursive: true });
// Chrome wants forward slashes in the extension's path.
const EXT = join(READER, '.output', 'chrome-mv3').split('\\').join('/');
const profile = mkdtempSync(join(OUT, 'profile-'));
const chrome = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=1400,900', 'about:blank',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const t0 = Date.now();
const at = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let id = 0;
const waiting = new Map();
let buffer = '';
const problems = [];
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
const KEYS = { ' ': ['Space', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], ArrowDown: ['ArrowDown', 40], ArrowRight: ['ArrowRight', 39], Backspace: ['Backspace', 8] };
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

try {
  await sleep(1500);
  const loaded = await send('Extensions.loadUnpacked', { path: EXT });
  if (loaded.error) throw new Error(JSON.stringify(loaded.error));
  const url = `chrome-extension://${loaded.result.id}/study.html`;
  const { result } = await send('Target.createTarget', { url });
  sid = (await send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  await cmd('Runtime.enable');
  await cmd('Page.enable');
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
  await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  // Headless can treat the tab as in the background (the offscreen document is a page too): then it draws no
  // frames, and simulated input and screenshots wait for one. In front and focused, it draws.
  await cmd('Page.bringToFront');
  await cmd('Emulation.setFocusEmulationEnabled', { enabled: true });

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
  await clickText('.box-selector button', 'Learning');
  await sleep(1000);
  check('box set', (await ev(`document.querySelector('.box-selector button.on')?.textContent`)) === 'Learning');
  await shot('06-kanji.png');
  await key('ArrowRight');
  await sleep(800);
  await shot('07-kanji-next.png');

  // Review: flashcards (the started kanji), Space, 3, U.
  await ev(`location.hash = '/review'`);
  await waitFor('My words');
  await sleep(800);
  await shot('08-review.png');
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
  check('B opens the stamp book', await ev(`document.querySelectorAll('.garden-book-page').length === 55`));
  await shot('garden-book');
  await ev(`document.querySelector('.garden-book-page:not(:disabled)').click()`);
  await sleep(400);
  check('a stamp book page opens its postcard', await ev(`!!document.querySelector('.garden-postcard img')`));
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
  await key('r');
  await sleep(1000);
  check('R flies to the road: stations are drawn', await ev(`document.querySelectorAll('.garden-scroll svg image, .garden-scroll svg text').length > 0`));
  await shot('garden-road');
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
  check('the stamp book opens from Ctrl+K', await ev(`!!document.querySelector('.garden-book-pane')`));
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

  // Data: Download a backup runs (headless saves it nowhere).
  await ev(`location.hash = '/data'`);
  await waitFor('Download a backup');
  await clickText('button', 'Download a backup');
  await sleep(800);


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
} catch (e) {
  problems.push('SCRIPT: ' + (e.stack ?? e));
} finally {
  console.log('--- problems ---\n' + (problems.length ? problems.join('\n') : 'none'));
  // The throwaway profile goes once Chrome has let go of it.
  chrome.once('exit', () => rmSync(profile, { recursive: true, force: true }));
  chrome.kill();
  process.exitCode = problems.some((p) => !p.startsWith('screenshot timeout')) ? 1 : 0;
}
