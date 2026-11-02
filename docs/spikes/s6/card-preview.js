// Spike S6, third run: the new card (AI translation only, meaning from code) for the learner to judge.
// Needs coverage.json (dump.js with the card's notes and points) and tr-<model>.json (translate.js).
// Usage: node card-preview.js   (writes card-preview.html)
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const lines = read('coverage.json');
const models = [read('tr-gemma4_e4b.json'), read('tr-qwen3.5_9b.json')];
const names = ['Gemma 4 E4B', 'Qwen3.5 9B'];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/** Claude's read: translation slips per model, and lines the breakdown gets wrong (S5 fixes ぬ). */
const SLIPS = {
  0: { 17: 'drops だけ ("you, of all people")', 33: 'loose: "for every tear" (as many tears as …)' },
  1: { 17: 'drops だけ ("you, of all people")', 21: 'loose: "Don\'t give up yet!" (it says: it\'s still too early to give up)', 27: 'drops ひとりで (alone)', 33: 'loose: "for every tear shed"' },
};
const BREAKDOWN = { 30: 'the breakdown misreads 逆らえぬ (S5 adds ぬ): "Command form" is wrong', 31: 'the breakdown splits 届かぬ wrongly (S5 adds ぬ)' };

const rows = lines.map((l, i) => {
  const tr = models
    .map((m, k) => {
      const slip = SLIPS[k][i];
      return `<p><span class="who">${names[k]}</span> ✦ ${esc(m.results[i].translation)}${slip ? ` <span class="soft">· ${esc(slip)}</span>` : ''}</p>`;
    })
    .join('');
  const points = l.points.length ? `<ul>${l.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '';
  const notes = l.notes.length ? `<div class="label">Notes</div><ul class="notes">${l.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '';
  const bad = BREAKDOWN[i] ? `<p class="bad">✗ ${esc(BREAKDOWN[i])}</p>` : '';
  return `<section><div class="kind">${esc(l.kind)}</div><div class="ja">${esc(l.text)}</div>
<div class="label">Translation <span class="ai">AI on this PC, may be wrong</span></div>${tr}
<div class="label">Meaning <span class="code">code</span></div><p class="type">${esc(l.type)}</p>${points}${notes}${bad}
<div class="rate">Translation: <label><input type="radio" name="t${i}" value="g"> Gemma</label> <label><input type="radio" name="t${i}" value="q"> Qwen</label> <label><input type="radio" name="t${i}" value="both"> both fine</label> <label><input type="radio" name="t${i}" value="neither"> neither</label>
 · Meaning: <label><input type="radio" name="m${i}" value="yes"> useful</label> <label><input type="radio" name="m${i}" value="no"> not useful</label></div></section>`;
});

const speed = models.map((m, k) => `${names[k]} ${(median(m.results.map((r) => r.ms)) / 1000).toFixed(1)} s a line, ${m.results.filter((r) => r.identical).length}/10 same on re-run`).join(' · ');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Spike S6 new card</title>
<style>
:root{--bg:#F7F3EC;--fg:#22201c;--muted:#7a746a;--surface:#FFFDF8;--line:#e3dccf;--bad:#E5484D;--soft:#C27C0E;--indigo:#3E63DD;--sage:#30A46C}
@media (prefers-color-scheme:dark){:root{--bg:#14120F;--fg:#ece6dc;--muted:#9a9388;--surface:#1F1C18;--line:#2f2a24}}
body{background:var(--bg);color:var(--fg);font:15px/1.55 "Hiragino Sans","Yu Gothic UI","Segoe UI",sans-serif;margin:0 auto;padding:16px;max-width:820px}
h1{font-weight:500;margin:0 0 4px}.sub{color:var(--muted);margin:0 0 16px}
section{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px;margin:0 0 16px}
.ja{font:24px/1.4 "Hiragino Mincho ProN","Yu Mincho",serif;margin:2px 0 10px}.kind{color:var(--muted);font-size:12px}
.label{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:10px 0 2px}
.ai{color:var(--soft);text-transform:none;letter-spacing:0}.code{color:var(--sage);text-transform:none;letter-spacing:0}
.who{display:inline-block;min-width:7.5em;color:var(--muted);font-size:12px}.type{font-weight:600;margin:2px 0}
ul{margin:2px 0 4px;padding-left:20px}.notes{color:var(--muted)}p{margin:3px 0}.bad{color:var(--bad)}.soft{color:var(--soft);font-size:13px}
.rate{border-top:1px solid var(--line);margin-top:10px;padding-top:8px;font-size:13px;color:var(--indigo)}
#tally{position:sticky;top:0;background:var(--bg);padding:8px 0;z-index:1;font-size:14px}
button{font:inherit;padding:4px 12px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--fg)}
</style></head><body>
<h1>Spike S6 · the new card</h1>
<p class="sub">The AI only translates (${esc(speed)}). The meaning comes from code: the type line, up to 3 grammar points of the line, and the notes, the same every time and on the phone too. Amber marks are Claude's read of a translation. For each line, say which translation you prefer and whether the meaning line helps.</p>
<div id="tally"></div>
${rows.join('\n')}
<script>
const n=${lines.length};const tally=document.getElementById('tally');
function load(){try{return JSON.parse(localStorage.getItem('s6card')||'{}')}catch{return{}}}
function save(p){try{localStorage.setItem('s6card',JSON.stringify(p))}catch{}}
const picks=load();
for(const [k,v] of Object.entries(picks)){const el=document.querySelector('input[name="'+k+'"][value="'+v+'"]');if(el)el.checked=true}
function show(){const c={g:0,q:0,both:0,neither:0,yes:0,no:0};for(const v of Object.values(picks))c[v]++;
const text='Translation: Gemma '+c.g+', Qwen '+c.q+', both fine '+c.both+', neither '+c.neither+' · Meaning useful '+c.yes+', not useful '+c.no+' (of '+n+')';
tally.innerHTML=text+' <button id="copy">Copy</button>';document.getElementById('copy').onclick=()=>navigator.clipboard.writeText('S6 card: '+text+' · not useful: '+Object.entries(picks).filter(([k,v])=>v==='no'||v==='neither').map(([k])=>k).join(' '));}
document.addEventListener('change',e=>{if(e.target.type==='radio'){picks[e.target.name]=e.target.value;save(picks);show()}});
show();
</script></body></html>`;
fs.writeFileSync(path.join(__dirname, 'card-preview.html'), html);
console.log('wrote card-preview.html');
