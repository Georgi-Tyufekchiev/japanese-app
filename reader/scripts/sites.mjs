// Runs the three site interfaces in headless Chrome: `node scripts/sites.mjs [out]` in reader/ after `npm run build`.
// www.youtube.com, www.netflix.com and music.apple.com are answered over DevTools with small stand-in pages
// (`sites/`), lrclib.net with one made-up song; no name resolves, so nothing leaves this PC. The built extension is
// loaded as it is, except that its shadow roots are opened in the copy under test so the script can look inside.
// Screenshots go to reader/.e2e/review/sites/<out>/. CHROME overrides Chrome's path; ONLY=youtube|netflix|applemusic.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { prepareExtension, sleep, startChrome } from './chrome.mjs';
import * as data from './sites/data.mjs';

const READER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(READER, 'scripts', 'sites');
const OUT = join(READER, '.e2e', 'review', 'sites', process.argv[2] ?? 'after');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const WORK = mkdtempSync(join(READER, '.e2e', 'sites-'));
// BUILD=<a folder holding .output/> runs an earlier build (to compare before and after a change).
const EXT = prepareExtension(process.env.BUILD ?? READER, join(WORK, 'extension'));
for (const name of ['youtube', 'netflix', 'applemusic']) {
  const file = join(EXT, 'content-scripts', `${name}.js`);
  writeFileSync(file, `{const a=Element.prototype.attachShadow;Element.prototype.attachShadow=function(o){return a.call(this,{...o,mode:'open'})}}\n${readFileSync(file, 'utf8')}`);
}
const subtitles = join(WORK, 'mine.srt').split('\\').join('/');
writeFileSync(subtitles, data.srt(data.FILE_LINES));

const c = startChrome({ profile: join(WORK, 'profile'), outDir: OUT, args: ['--no-proxy-server', '--disable-component-update', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND', '--autoplay-policy=no-user-gesture-required'] });
const { send, cmd, ev, shot, mouse, key, check, problems } = c;

// --- the stand-in web -----------------------------------------------------------------------------------------------

const body64 = (text) => Buffer.from(text, 'utf8').toString('base64');
const answer = (status, type, text) => ({ responseCode: status, responseHeaders: [{ name: 'Content-Type', value: `${type}; charset=utf-8` }, { name: 'Access-Control-Allow-Origin', value: '*' }], body: body64(text) });
const page = (name, value) => answer(200, 'text/html', readFileSync(join(SITES, `${name}.html`), 'utf8').replace('/*DATA*/ null', JSON.stringify(value)));

function respond(url) {
  const u = new URL(url);
  const q = u.searchParams;
  if (u.pathname === '/fake.js') return answer(200, 'text/javascript', readFileSync(join(SITES, 'fake.js'), 'utf8'));
  if (u.hostname === 'www.youtube.com') {
    if (u.pathname === '/watch') return page('youtube', data.YOUTUBE);
    const v = data.YOUTUBE[q.get('v')];
    if (u.pathname === '/api/timedtext' && v && !v.fails) return answer(200, 'application/json', data.json3(v.lines, q.get('lang') === 'en' ? 1 : 0));
    if (u.pathname === '/api/timedtext') return answer(500, 'text/plain', '');
  }
  if (u.hostname === 'www.netflix.com') {
    if (u.pathname.startsWith('/watch/')) return page('netflix', data.NETFLIX);
    const [id, lang] = (u.pathname.split('/timedtext/')[1] ?? '').split('-');
    const t = data.NETFLIX[id];
    if (t && !t.fails) return answer(200, 'application/ttml+xml', data.imsc(t.lines, lang === 'en' ? 1 : 0, lang));
    if (t) return answer(500, 'text/plain', '');
  }
  if (u.hostname === 'music.apple.com' && u.pathname.startsWith('/jp/')) return page('applemusic', data.APPLE);
  if (u.hostname === 'amp-api.music.apple.com') {
    const m = /songs\/(\d+)\/(syllable-lyrics|lyrics)/.exec(u.pathname);
    const s = m && data.APPLE[m[1]];
    if (s?.apple && m[2] === 'syllable-lyrics') return answer(200, 'application/json', JSON.stringify({ data: [{ attributes: { ttml: data.appleTtml(s.lines) } }] }));
    return answer(404, 'application/json', '{}');
  }
  if (u.hostname === 'lrclib.net') {
    const title = q.get('track_name') ?? q.get('q') ?? '';
    return answer(200, 'application/json', JSON.stringify(title.includes(data.LRCLIB_SONG.trackName) ? [data.LRCLIB_SONG] : []));
  }
  return { responseCode: 204, responseHeaders: [], body: '' };
}

/** The stand-in Ollama: `ok` answers, `down` refuses the connection, `slow` never answers (to press Stop). */
let ollama = 'ok';
const chat = { message: { content: JSON.stringify({ translation: 'A stand-in translation.' }) }, done_reason: 'stop' };

c.onEvent((m) => {
  if (m.method !== 'Fetch.requestPaused') return;
  const { requestId, request } = m.params;
  if (!/^https?:/.test(request.url)) return void send('Fetch.continueRequest', { requestId }, m.sessionId);
  if (request.url.startsWith('http://127.0.0.1:11434/')) {
    if (ollama === 'down') return void send('Fetch.failRequest', { requestId, errorReason: 'ConnectionRefused' }, m.sessionId);
    if (ollama === 'slow' && request.url.endsWith('/api/chat')) return;
    return void send('Fetch.fulfillRequest', { requestId, ...answer(200, 'application/json', JSON.stringify(request.url.endsWith('/api/chat') ? chat : {})) }, m.sessionId);
  }
  void send('Fetch.fulfillRequest', { requestId, ...respond(request.url) }, m.sessionId);
});

// --- helpers --------------------------------------------------------------------------------------------------------

/** In the page: `one(host, selector)` and `all(…)` look inside our shadow roots. */
const HELPERS = `
  window.roots = (host) => [...document.querySelectorAll(host)].map((h) => h.shadowRoot).filter(Boolean);
  window.all = (host, selector) => roots(host).flatMap((r) => [...r.querySelectorAll(selector)]);
  window.one = (host, selector) => all(host, selector)[0] ?? null;
  window.plain = (el) => { if (!el) return ''; const copy = el.cloneNode(true); copy.querySelectorAll('rt, rp').forEach((ruby) => ruby.remove()); return copy.textContent; };
  window.text = (host, selector) => plain(one(host, selector));
  window.shown = (el) => !!el && el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden';
  speechSynthesis.speak = () => {};
  // The keys that get past the overlay to the page.
  window.seen = [];
  addEventListener('keydown', (e) => window.seen.push(e.key));
  // Contrast of an element's text on what is behind it (WCAG), through our shadow roots.
  window.contrast = (el) => {
    const rgba = (c) => { const n = (c.match(/[\d.]+/g) ?? []).map(Number); return [n[0], n[1], n[2], n[3] ?? 1]; };
    const behind = [];
    for (let e = el; e; e = e.parentElement ?? e.getRootNode().host) {
      const b = rgba(getComputedStyle(e).backgroundColor);
      if (b[3] > 0) behind.push(b);
      if (b[3] === 1) break;
    }
    const over = (top, under) => under.map((v, i) => top[i] * top[3] + v * (1 - top[3]));
    const back = behind.reverse().reduce((under, b) => over(b, under), [255, 255, 255]);
    const front = over(rgba(getComputedStyle(el).color), back);
    const light = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const [hi, lo] = [light(front), light(back)].sort((a, b) => b - a);
    return (hi + 0.05) / (lo + 0.05);
  };
`;
const J = JSON.stringify;
const until = async (expression, ms = 8000) => {
  for (let t = 0; t < ms; t += 200) {
    if (await ev(expression).catch(() => false)) return true;
    await sleep(200);
  }
  return false;
};
const expect = async (label, expression, ms) => check(label, await until(expression, ms));
/** A real click in the middle of an element inside one of our shadow roots. */
async function click(host, selector, index = 0) {
  await until(`shown(all(${J(host)}, ${J(selector)})[${index}])`, 5000);
  const at = await ev(`(() => { const el = all(${J(host)}, ${J(selector)})[${index}]; if (!el) return null; el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  if (!at) return false;
  await mouse(at[0], at[1]);
  await sleep(250);
  return true;
}
const clickText = async (host, selector, label) => {
  const index = await ev(`all(${J(host)}, ${J(selector)}).findIndex((e) => e.textContent.includes(${J(label)}))`);
  return index >= 0 && click(host, selector, index);
};
const media = `(document.querySelector('video') ?? document.querySelector('audio'))`;
const goTo = async (seconds) => ev(`(() => { const m = ${media}; m.pause(); m.currentTime = ${seconds}; })()`);
const play = () => ev(`void ${media}.play().catch(() => undefined)`);
const paused = () => ev(`${media}.paused`);
const time = () => ev(`${media}.currentTime`);
const line = (textPart) => `text('onigi-overlay', '.onigi-line').includes(${J(textPart)})`;
const noLine = `!one('onigi-overlay', '.onigi-line')`;
const current = (host, textPart) => `text(${J(host)}, 'li.current').includes(${J(textPart)})`;

async function open(url) {
  await cmd('Page.navigate', { url });
  await sleep(600);
  await cmd('Page.bringToFront');
}

/** The local AI on a video with no English of its own: a line card's Translate, Stop, not running, and the batch. */
async function ai(site, panel) {
  const card = `text(${J(panel)}, '.line-card')`;
  if (!(await ev(`!!one(${J(panel)}, '.line-card')`))) await click(panel, '.panel-explain[aria-expanded="false"]:not(.panel-sync):not(.lyrics-sync)');
  ollama = 'down';
  await clickText(panel, '.line-card button', 'Translate');
  await expect(`${site}: Ollama not running is said`, `${card}.includes('Ollama isn')`);
  await shot(`${site}-ai-1-down.png`);
  ollama = 'slow';
  await clickText(panel, '.line-card button', 'Try again');
  await expect(`${site}: translating shows Stop`, `${card}.includes('Translating')`);
  await clickText(panel, '.line-card button', 'Stop');
  await expect(`${site}: Stop ends it`, `!${card}.includes('Translating') && ${card}.includes('Translate')`);
  ollama = 'ok';
  await clickText(panel, '.line-card button', 'Translate');
  await expect(`${site}: the card gets its ✦ translation`, `${card}.includes('stand-in') && ${card}.includes('✦')`);
  await shot(`${site}-ai-2-card.png`);
  await clickText(panel, 'button', '✦ Translate');
  await expect(`${site}: Translate lines finishes`, `/✦ \\d+ of \\d+ translated|Every line has English/.test(text(${J(panel)}, '.onigi-panel'))`, 20000);
  await shot(`${site}-ai-3-batch.png`);
}

/** Every piece of text matched is readable on what is behind it. */
async function readable(label, host, selector) {
  const low = await ev(`all(${J(host)}, ${J(selector)}).filter((e) => shown(e)).map((e) => [e.textContent.trim().slice(0, 20), contrast(e).toFixed(2)]).filter(([, r]) => r < 4.5)`);
  const some = await ev(`all(${J(host)}, ${J(selector)}).some((e) => shown(e))`);
  check(`${label}: contrast 4.5:1${low.length ? ` (${JSON.stringify(low)})` : ''}`, some && low.length === 0);
}
const POPUP_TEXT = '.onigi-popup .popup-actions .button, .onigi-popup .popup-muted, .onigi-popup .popup-senses li, .onigi-popup .grammar-row button, .onigi-popup .popup-state';

/** An entry of the 鬼 menu, by its words: the click path of everything without a key. */
async function menu(label, selector = '.menu-item') {
  if (!(await ev(`!!one('onigi-control', '.onigi-menu')`))) await click('onigi-control', '.onigi-control-button');
  const done = await clickText('onigi-control', selector, label);
  if (await ev(`!!one('onigi-control', '.onigi-menu')`)) await click('onigi-control', '.onigi-control-button');
  return done;
}

/** The keys that are gone belong to the site again, and do nothing of ours; the ones that stay never reach it. */
const GONE = ['h', 'q', 'r', 'w', 'g', 'l', '[', ']', '1', '3', 'v'];
async function keySet(site) {
  await ev(`window.seen.length = 0`);
  for (const k of GONE) await key(k);
  await key('o', 1);
  check(`${site}: H Q R W G L [ ] 1 3 V and Alt+O reach the site`, await ev(`${J([...GONE, 'o'])}.every((k) => window.seen.map((s) => s.toLowerCase()).includes(k))`));
  await ev(`window.seen.length = 0`);
  await key('e');
  await key('e');
  check(`${site}: E is ours, not the site's`, await ev(`!window.seen.includes('e')`));
}

/** What every site with a picture does alike (YouTube, Netflix). */
async function videoSite(site, { first, second, navigate, nativeCaptions }) {
  await expect(`${site}: the overlay mounts`, `!!document.querySelector('onigi-overlay') && !!document.querySelector('onigi-panel')`, 20000);
  await goTo(1.5);
  await expect(`${site}: the line is shown, word by word`, `${line('天気')} && all('onigi-overlay', '.onigi-token').length > 1`, 90000);
  await expect(`${site}: the site's captions are hidden`, `getComputedStyle(document.querySelector(${J(nativeCaptions)})).visibility === 'hidden'`);
  await goTo(6.5);
  await expect(`${site}: the line follows the video`, line('駅'));
  await goTo(1.5);
  await sleep(300);
  await shot(`${site}-01-line.png`);
  await key('e');
  await expect(`${site}: E shows the English`, `text('onigi-overlay', '.onigi-english').includes('weather')`);
  await play();
  await click('onigi-overlay', '.onigi-token.token-word');
  await expect(`${site}: a word opens its card`, `!!one('onigi-overlay', '.onigi-popup .popup-head')`);
  check(`${site}: the video waits for the card`, await paused());
  await shot(`${site}-02-word.png`);
  await key('Escape');
  await expect(`${site}: Esc closes it and plays on`, `!one('onigi-overlay', '.onigi-popup') && !${media}.paused`);
  await goTo(1.5);
  await click('onigi-control', '.onigi-control-button');
  await expect(`${site}: the button opens its menu`, `!!one('onigi-control', '.onigi-menu')`);
  await shot(`${site}-03-menu.png`);
  await key('Escape');
  await keySet(site);
  check(`${site}: none of them did anything`, await ev(`!one('onigi-panel', '.onigi-panel') && !one('onigi-keys', '*') && shown(one('onigi-overlay', '.onigi-line')) && !one('onigi-overlay', '.hidden-line')`));
  await menu('All', '.menu-segmented button');
  await expect(`${site}: the menu sets furigana over every word`, `all('onigi-overlay', '.onigi-line rt').length >= 2`);
  await menu('New words', '.menu-segmented button');
  await menu('Hide the line');
  await expect(`${site}: the menu hides the line`, `!!one('onigi-overlay', '.hidden-line')`);
  await menu('Hide the line');
  await menu('Pause at the end');
  await goTo(2.5);
  await play();
  await expect(`${site}: the menu's auto-pause stops at the line's end`, `${media}.paused`);
  await menu('Pause at the end');
  await goTo(1.5);
  await sleep(300);
  await menu('Repeat this line');
  await sleep(500);
  await expect(`${site}: the menu repeats the line`, `!${media}.paused && ${media}.currentTime < 3.2`);
  await shot(`${site}-03b-repeat.png`);
  await menu('Stop repeating');
  await goTo(1.5);
  await menu('Transcript beside');
  await expect(`${site}: the panel lists every line`, `all('onigi-panel', '.panel-lines li[data-line]').length === 5`);
  await click('onigi-panel', '.panel-lines li[data-line="1"] .panel-line');
  await expect(`${site}: a click on a line jumps there`, `Math.abs(${media}.currentTime - 6) < 1.5`);
  await goTo(1.5);
  await key('b');
  await expect(`${site}: B opens the line's card`, `!!one('onigi-panel', '.line-card')`);
  await expect(`${site}: the panel's current line follows`, current('onigi-panel', '天気'));
  await shot(`${site}-04-panel-card.png`);
  await key('b');
  await key('d');
  check(`${site}: D goes to the next line`, Math.abs((await time()) - 6) < 1);
  await key('a');
  check(`${site}: A goes back`, Math.abs((await time()) - 1) < 1);
  await goTo(1.5);
  const before = await time();
  await ev(`(() => { const i = document.getElementById('search'); if (i) { i.focus(); } })()`);
  if (await ev(`!!document.getElementById('search')`)) {
    await key('d');
    check(`${site}: typing in the site's search is left alone`, (await time()) === before && (await ev(`document.getElementById('search').value.includes('d')`)));
    await ev(`document.getElementById('search').blur()`);
  }
  // A subtitle file of the learner's own, dropped on the picture.
  const at = await ev(`(() => { const r = document.querySelector('video').getBoundingClientRect(); return [r.x + r.width / 3, r.y + r.height / 3]; })()`);
  for (const type of ['dragEnter', 'dragOver', 'drop'])
    await cmd('Input.dispatchDragEvent', { type, x: at[0], y: at[1], data: { items: [], files: [subtitles], dragOperationsMask: 1 } });
  await goTo(1.5);
  await expect(`${site}: a dropped subtitle file is used`, line('字幕ファイル'));
  await menu('+1 s', '.menu-segmented button');
  await click('onigi-control', '.onigi-control-button');
  check(`${site}: and says by how much`, await ev(`text('onigi-control', '.onigi-menu').includes('Timing +1')`));
  await shot(`${site}-05b-timing.png`);
  await key('Escape');
  await menu('−1 s', '.menu-segmented button');
  await shot(`${site}-05-file.png`);
  await click('onigi-control', '.onigi-control-button');
  await clickText('onigi-control', '.menu-item', 'subtitles again');
  await goTo(1.5);
  await expect(`${site}: and taken off again`, line('天気'), 20000);
  await menu('Turn Onigi Reader off');
  await expect(`${site}: the menu turns it off`, `${noLine} && !one('onigi-panel', '.onigi-panel')`);
  await expect(`${site}: and gives the site's captions back`, `getComputedStyle(document.querySelector(${J(nativeCaptions)})).visibility === 'visible'`);
  await shot(`${site}-06-off.png`);
  await menu('Turn Onigi Reader on');
  await goTo(1.5);
  await expect(`${site}: and on again`, line('天気'), 20000);
  await key('b');
  await ev(`window.navigate(${J(navigate)})`);
  await sleep(1500);
  await goTo(1.5);
  await expect(`${site}: another video starts over`, `${line(second)} && !one('onigi-panel', '.line-card') && !text('onigi-panel', '.onigi-panel').includes(${J(first)})`, 25000);
  await expect(`${site}: the panel lists the new lines`, `all('onigi-panel', '.panel-lines li[data-line]').length === 2`);
  await shot(`${site}-07-next.png`);
  await ai(site, 'onigi-panel');
}

/** The menu's first line says where the overlay is with this video. */
const status = (textPart) => `(one('onigi-control', '.onigi-control-button')?.title ?? '').includes(${J(textPart)})`;

async function youtube() {
  await open('https://www.youtube.com/watch?v=aaaaaaaaaa1');
  await videoSite('youtube', { first: '天気', second: '朝', navigate: 'aaaaaaaaaa2', nativeCaptions: '.ytp-caption-window-container' });
  // A word inside a set phrase (気になる): the phrase first, the word under it.
  await goTo(6.5);
  await until(line('気'), 10000);
  const at = await ev(`all('onigi-overlay', '.onigi-token').findIndex((e) => plain(e) === '気')`);
  await click('onigi-overlay', '.onigi-token', at);
  await expect('youtube: a set phrase is said first, the word under it', `text('onigi-overlay', '.popup-phrase').includes('気になる') && text('onigi-overlay', '.popup-top').includes('気') && !!one('onigi-overlay', '.popup-phrase button')`);
  await shot('youtube-07b-phrase.png');
  await key('Escape');
  await ev(`window.navigate('aaaaaaaaaa1')`);
  await goTo(1.5);
  await until(line('天気'), 20000);
  await ev(`document.getElementById('movie_player').classList.add('ad-showing')`);
  await sleep(500);
  check('youtube: no line while an ad shows', await ev(noLine));
  await shot('youtube-08-ad.png');
  await ev(`document.getElementById('movie_player').classList.remove('ad-showing')`);
  await expect('youtube: the line is back after the ad', line('天気'));
  await ev(`document.documentElement.setAttribute('dark', '')`);
  await sleep(600);
  await shot('youtube-09-dark.png');
  await ev(`document.documentElement.removeAttribute('dark')`);
  // A music video: the song's lyrics from LRCLIB.
  await ev(`window.navigate('aaaaaaaaaa3')`);
  await expect('youtube: a song gets its lyrics', `all('onigi-lyrics', '.lyrics-row').length === 4`, 30000);
  await goTo(6.5);
  await expect('youtube: the lyrics follow the music', current('onigi-lyrics', '風'));
  await expect('youtube: the sung line is on the video', line('風'));
  await click('onigi-lyrics', '.lyrics-row.current .onigi-token.token-word');
  await expect('youtube: a word in the lyrics opens its card', `!!one('onigi-lyrics', '.onigi-popup')`);
  await shot('youtube-10-song-word.png');
  await readable('youtube: the word popup in a light panel', 'onigi-lyrics', POPUP_TEXT);
  await readable('youtube: a switched-on chip in a light panel', 'onigi-lyrics', '.lyrics-tools .button.on');
  await key('Escape');
  await click('onigi-lyrics', '.lyrics-row.current .panel-explain:not(.lyrics-sync)');
  await expect('youtube: a lyric line opens its card', `!!one('onigi-lyrics', '.line-card')`);
  await shot('youtube-11-song-card.png');
  await ev(`window.navigate('aaaaaaaaaa4')`);
  await expect('youtube: a song nobody has says so, with the search', `text('onigi-lyrics', '.lyrics-note').includes('No synced lyrics') && !!one('onigi-lyrics', '.lyrics-finder')`, 30000);
  await shot('youtube-12-song-none.png');
  await ev(`window.navigate('aaaaaaaaaa6')`);
  await expect('youtube: a song with captions keeps them and offers the lyrics', `text('onigi-lyrics', 'summary').includes('lyrics')`, 30000);
  await shot('youtube-13-song-captions.png');
  for (const [id, name, word] of [['aaaaaaaaaa5', 'no-japanese', 'No Japanese subtitles'], ['aaaaaaaaaa7', 'live', 'live'], ['aaaaaaaaaa8', 'failed', 'load']]) {
    await ev(`window.navigate('${id}')`);
    await expect(`youtube: ${name} is said`, status(word), 35000);
    await click('onigi-control', '.onigi-control-button');
    await shot(`youtube-14-${name}.png`);
    await key('Escape');
  }
}

async function netflix() {
  await open('https://www.netflix.com/watch/81000001');
  await videoSite('netflix', { first: '天気', second: '朝', navigate: '81000002', nativeCaptions: '.player-timedtext' });
  for (const [id, name, word] of [['81000003', 'image-track', 'images'], ['81000004', 'no-japanese', 'No Japanese subtitles'], ['81000005', 'failed', 'load']]) {
    await ev(`window.navigate('${id}')`);
    await expect(`netflix: ${name} is said`, status(word), 35000);
    await click('onigi-control', '.onigi-control-button');
    await shot(`netflix-08-${name}.png`);
    await key('Escape');
  }
}

async function applemusic() {
  const S = 'applemusic';
  await open('https://music.apple.com/jp/album/test/1');
  await expect(`${S}: the lyrics column mounts`, `!!document.querySelector('onigi-lyrics')`, 20000);
  await expect(`${S}: Apple's lyrics are listed`, `all('onigi-lyrics', '.lyrics-row').length === 4`, 90000);
  await expect(`${S}: Apple's pane is hidden`, `getComputedStyle(document.querySelector('[data-testid="lyrics-sidebar"]')).display === 'none'`);
  await goTo(6.5);
  await expect(`${S}: the lyrics follow the music`, current('onigi-lyrics', '風'));
  await shot(`${S}-01-lyrics.png`);
  await play();
  await click('onigi-lyrics', '.lyrics-row.current .onigi-token.token-word');
  await expect(`${S}: a word opens its card`, `!!one('onigi-lyrics', '.onigi-popup')`);
  check(`${S}: the music waits for the card`, await paused());
  await shot(`${S}-02-word.png`);
  await readable(`${S}: the word popup`, 'onigi-lyrics', POPUP_TEXT);
  await key('Escape');
  await expect(`${S}: Esc closes it and plays on`, `!one('onigi-lyrics', '.onigi-popup') && !${media}.paused`);
  await goTo(6.5);
  await click('onigi-lyrics', '.lyrics-row.current .panel-explain:not(.lyrics-sync)');
  await expect(`${S}: a line opens its card`, `!!one('onigi-lyrics', '.line-card')`);
  await shot(`${S}-03-card.png`);
  await clickText('onigi-lyrics', '.lyrics-tools button', 'English');
  await expect(`${S}: English is revealed`, `!!one('onigi-lyrics', '.lyrics-english')`);
  await key('d');
  check(`${S}: D goes to the next line`, Math.abs((await time()) - 11) < 1);
  await goTo(6.5);
  const before = await time();
  await keySet(S);
  await menu('Lyrics');
  await expect(`${S}: the menu closes the lyrics`, `!one('onigi-lyrics', '.lyrics-panel')`);
  await menu('Lyrics');
  await expect(`${S}: and opens them`, `all('onigi-lyrics', '.lyrics-row').length === 4`);
  await goTo(6.5);
  await ev(`(() => { window.siteKeys.length = 0; document.getElementById('search').focus(); })()`);
  await key('d');
  check(`${S}: typing in the site's search is left alone`, (await time()) === before && (await ev(`document.getElementById('search').value === 'd'`)));
  await ev(`document.getElementById('search').blur()`);
  await key('k');
  check(`${S}: the site's own keys still reach it`, await ev(`window.siteKeys.includes('k')`));
  await expect(`${S}: there is a 鬼 button`, `shown(one('onigi-control', '.onigi-control-button'))`);
  await click('onigi-control', '.onigi-control-button');
  await shot(`${S}-04-menu.png`);
  await key('Escape');
  await menu('Turn Onigi Reader off');
  await expect(`${S}: the menu turns it off`, `!one('onigi-lyrics', '.lyrics-panel') && getComputedStyle(document.querySelector('[data-testid="lyrics-sidebar"]')).display !== 'none'`);
  await shot(`${S}-05-off.png`);
  await menu('Turn Onigi Reader on');
  await expect(`${S}: and on again`, `all('onigi-lyrics', '.lyrics-row').length === 4`, 20000);
  // Their own .lrc file, through "Wrong or missing lyrics?".
  await click('onigi-lyrics', '.lyrics-wrong summary');
  await cmd('Page.setInterceptFileChooserDialog', { enabled: true });
  c.chooser = null;
  await clickText('onigi-lyrics', '.lyrics-finder button', '.lrc');
  for (let t = 0; t < 3000 && !c.chooser; t += 100) await sleep(100);
  const lrcFile = join(WORK, 'mine.lrc').split('\\').join('/');
  writeFileSync(lrcFile, data.lrc(data.FILE_LINES));
  if (c.chooser) await cmd('DOM.setFileInputFiles', { files: [lrcFile], backendNodeId: c.chooser.backendNodeId });
  await cmd('Page.setInterceptFileChooserDialog', { enabled: false });
  await expect(`${S}: a lyrics file is used`, `text('onigi-lyrics', '.lyrics-lines').includes('ファイル')`);
  await ev(`window.play(1000000002)`);
  await expect(`${S}: the next song starts over (LRCLIB's lyrics)`, `all('onigi-lyrics', '.lyrics-row').length === 4 && !one('onigi-lyrics', '.line-card') && !text('onigi-lyrics', '.lyrics-lines').includes('ファイル')`, 30000);
  await shot(`${S}-06-lrclib.png`);
  await goTo(6.5);
  await ai(S, 'onigi-lyrics');
  await ev(`window.play(1000000003)`);
  await expect(`${S}: a song nobody has says so, with the search`, `text('onigi-lyrics', '.lyrics-note').includes('No synced lyrics') && !!one('onigi-lyrics', '.lyrics-finder')`, 30000);
  await shot(`${S}-07-none.png`);
  await ev(`window.play(1000000001)`);
  await until(`all('onigi-lyrics', '.lyrics-row').length === 4`, 30000);
  await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await sleep(600);
  await shot(`${S}-08-dark.png`);
  await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
}

/** Empties the extension's settings and turns the local AI on, from one of the extension's own pages. */
async function settings(id) {
  const { result } = await send('Target.createTarget', { url: `chrome-extension://${id}/text.html` });
  const session = (await send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  await sleep(700);
  const done = await send('Runtime.evaluate', { expression: `chrome.storage.local.clear().then(() => chrome.storage.local.set({ 'onigi-reader:ai': { enabled: true } })).then(() => 'ok')`, awaitPromise: true, returnByValue: true }, session);
  if (done.result?.result?.value !== 'ok') problems.push('settings were not set: ' + JSON.stringify(done));
  await send('Target.closeTarget', { targetId: result.targetId });
}

// --- the run --------------------------------------------------------------------------------------------------------

try {
  await sleep(1500);
  const loaded = await send('Extensions.loadUnpacked', { path: EXT });
  if (loaded.error) throw new Error(JSON.stringify(loaded.error));
  // The background's own requests (LRCLIB) are caught on the browser.
  await send('Fetch.enable', { patterns: [{ urlPattern: 'https://lrclib.net/*' }, { urlPattern: 'http://127.0.0.1:11434/*' }] });
  await sleep(500);
  const { result } = await send('Target.createTarget', { url: 'about:blank' });
  c.sid = (await send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  await cmd('Runtime.enable');
  await cmd('Page.enable');
  await cmd('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: HELPERS });
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
  await cmd('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  const id = loaded.result.id;
  for (const [name, run] of Object.entries({ youtube, netflix, applemusic })) {
    if (process.env.ONLY && process.env.ONLY !== name) continue;
    // Each site starts from the same settings, with the AI on; the database stays.
    await settings(id);
    try {
      await run();
    } catch (error) {
      check(`${name}: the run went through (${error.message})`, false);
    }
  }
} catch (error) {
  problems.push(String(error.stack ?? error));
} finally {
  writeFileSync(join(OUT, 'problems.txt'), problems.join('\n') + '\n');
  console.log(problems.length ? `\n${problems.length} problems:\n${problems.join('\n')}` : '\nno problems');
  c.proc.kill();
  await sleep(800);
  rmSync(WORK, { recursive: true, force: true });
  process.exit(problems.some((p) => p.startsWith('FAILED')) ? 1 : 0);
}
