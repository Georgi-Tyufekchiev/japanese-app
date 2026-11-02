// Spike S6: summary in the terminal + model-trial.html for the learner to read and pick.
// Usage: node report.js results-a.json results-b.json ...
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const review = fs.existsSync(path.join(__dirname, 'review.json')) ? JSON.parse(fs.readFileSync(path.join(__dirname, 'review.json'), 'utf8')) : {};
const errorsOf = (model, i) => review[model]?.[String(i)] ?? [];
const runs = process.argv.slice(2).map((f) => JSON.parse(fs.readFileSync(path.resolve(__dirname, f), 'utf8')));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const words = (c) => c ? `${c.meaning} ${c.nuance}`.trim().split(/\s+/).length : 0;

const stats = runs.map(({ model, results }) => {
  const rs = results.filter((r) => !r.example);
  const reruns = results.filter((r) => r.identical !== null);
  const ms = rs.map((r) => r.totalMs);
  const errs = results.flatMap((r, i) => errorsOf(model, i));
  const linesWith = (kind) => results.filter((r, i) => errorsOf(model, i).some(([k]) => k === kind)).length;
  return {
    model,
    wrong: linesWith('wrong'),
    minor: errs.filter(([k]) => k === 'minor').length,
    fromCode: linesWith('code'),
    medianS: median(rs.map((r) => r.ms)) / 1000,
    meanS: ms.reduce((a, b) => a + b, 0) / ms.length / 1000,
    same: `${reruns.filter((r) => r.identical).length}/${reruns.length}`,
    failing: `${rs.filter((r) => r.problems.hard.length).length}/${rs.length}`,
    retried: rs.filter((r) => r.retried).length,
    softDrops: rs.reduce((a, r) => a + r.problems.soft.length, 0),
    nuanceEmpty: `${rs.filter((r) => r.card && !r.card.nuance.trim()).length}/${rs.length}`,
    words: median(rs.map((r) => words(r.card))),
    song50min: (50 * ms.reduce((a, b) => a + b, 0)) / ms.length / 60000,
    maxPrompt: Math.max(...results.map((r) => r.promptTokens)),
    thinking: results.some((r) => r.thinking > 0),
  };
});
console.table(stats.map((s) => ({ ...s, medianS: s.medianS.toFixed(1), meanS: s.meanS.toFixed(1), song50min: s.song50min.toFixed(1) })));
for (const { model, results } of runs) {
  for (const r of results) if (r.problems.hard.length) console.log(`${model} | ${r.text} | ${r.problems.hard.join('; ')}`);
}

const lines = runs[0].results;
const cardHtml = (r, model, i) => {
  if (!r) return '<td>—</td>';
  const c = r.card;
  const flags = [...errorsOf(model, i).map(([k, t]) => `<span class="${k === 'wrong' ? 'bad' : k === 'code' ? 'code' : 'soft'}">${k === 'code' ? 'from the code: ' : k === 'wrong' ? '✗ ' : ''}${esc(t)}</span>`), ...r.problems.hard.map((p) => `<span class="bad">${esc(p)}</span>`), ...r.problems.soft.map((p) => `<span class="soft">${esc(p)}</span>`)];
  if (r.retried) flags.push('<span class="soft">asked again: shorter</span>');
  const body = c
    ? `<p class="tr">${esc(c.translation)}</p><p><b>Meaning</b> ${esc(c.meaning)}</p>${c.nuance ? `<p><b>Nuance</b> ${esc(c.nuance)}</p>` : ''}${c.notes.length ? `<ul>${c.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}`
    : '<p class="bad">no card</p>';
  return `<td><label class="pick"><input type="radio" name="l${i}" value="${esc(model)}"> best</label>${body}<p class="meta">${(r.ms / 1000).toFixed(1)} s${r.identical === null ? '' : r.identical ? ' · same on re-run' : ' · <span class="soft">different on re-run</span>'}</p>${flags.length ? `<p class="flags">${flags.join(' ')}</p>` : ''}</td>`;
};

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Spike S6 cards</title>
<style>
:root{--bg:#F7F3EC;--fg:#22201c;--muted:#7a746a;--surface:#FFFDF8;--line:#e3dccf;--bad:#E5484D;--soft:#C27C0E;--accent:#3E63DD}
@media (prefers-color-scheme:dark){:root{--bg:#14120F;--fg:#ece6dc;--muted:#9a9388;--surface:#1F1C18;--line:#2f2a24}}
body{background:var(--bg);color:var(--fg);font:14px/1.5 "Hiragino Sans","Yu Gothic UI","Segoe UI",sans-serif;margin:0;padding:16px}
h1{font-weight:500;margin:0 0 4px}.sub{color:var(--muted);margin:0 0 16px;max-width:70em}
table{border-collapse:collapse;width:100%}th,td{border-top:1px solid var(--line);padding:10px;vertical-align:top;text-align:left}
td{background:var(--surface)}th{font-weight:500}.ja{font:20px/1.4 "Hiragino Mincho ProN","Yu Mincho",serif}
.kind,.meta,.code{color:var(--muted);font-size:12px}.tr{font-style:italic}.bad{color:var(--bad)}.soft{color:var(--soft)}
.flags span{display:block;font-size:12px;margin-right:6px}ul{margin:4px 0;padding-left:18px}p{margin:4px 0}
.pick{float:right;font-size:12px;color:var(--accent)}#tally{position:sticky;top:0;background:var(--bg);padding:8px 0;z-index:1}
button{font:inherit;padding:4px 12px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--fg)}
.stats td{background:transparent}
</style></head><body>
<h1>Spike S6 · local AI cards</h1>
<p class="sub">${lines.length} lines, temperature 0, the card's code parts in the prompt, the rules of pc-reader 6.9 (meaning 1–2 sentences, nuance usually empty, no tone). The grey line under each sentence is what the code already shows. Red ✗ marks wrong Japanese, amber a loose bit, grey an error that comes from the code's own card (Claude's read; the checks only catch form, not meaning). Pick the best card on each line; the tally shows which model you prefer. The 俺はもう… line is the example given in the prompt, so it doesn't count.</p>
<table class="stats"><tr><th>Model</th><th>Median s/card</th><th>Same on re-run</th><th>Lines with wrong Japanese</th><th>Loose bits</th><th>Code's error passed on</th><th>Failing checks</th><th>Asked again</th><th>Nuance empty</th><th>Median words</th><th>50-line song</th></tr>
${stats.map((s) => `<tr><td>${esc(s.model)}</td><td>${s.medianS.toFixed(1)}</td><td>${s.same}</td><td>${s.wrong}</td><td>${s.minor}</td><td>${s.fromCode}</td><td>${s.failing}</td><td>${s.retried}</td><td>${s.nuanceEmpty}</td><td>${s.words}</td><td>${s.song50min.toFixed(1)} min</td></tr>`).join('')}</table>
<div id="tally"></div>
<table><tr><th style="width:22%">Line</th>${runs.map((r) => `<th>${esc(r.model)}</th>`).join('')}</tr>
${lines.map((l, i) => `<tr><td><div class="kind">${esc(l.kind)}${l.example ? ' · the prompt\'s example' : ''}</div><div class="ja">${esc(l.text)}</div><p class="code">${esc(l.type)}${l.codeNotes.length ? '<br>' + l.codeNotes.map(esc).join('<br>') : ''}</p></td>${runs.map((run) => cardHtml(run.results[i], run.model, i)).join('')}</tr>`).join('\n')}
</table>
<script>
const models=${JSON.stringify(runs.map((r) => r.model))};
const tally=document.getElementById('tally');
function load(){try{return JSON.parse(localStorage.getItem('s6picks')||'{}')}catch{return{}}}
function save(p){try{localStorage.setItem('s6picks',JSON.stringify(p))}catch{}}
const picks=load();
for(const [name,model] of Object.entries(picks)){const el=document.querySelector('input[name="'+name+'"][value="'+model+'"]');if(el)el.checked=true}
function show(){const n=Object.fromEntries(models.map(m=>[m,0]));for(const m of Object.values(picks))if(m in n)n[m]++;
tally.innerHTML='Your picks: '+models.map(m=>'<b>'+m+'</b> '+n[m]).join(' · ')+' <button id="copy">Copy picks</button>';
document.getElementById('copy').onclick=()=>navigator.clipboard.writeText('S6 picks: '+models.map(m=>m+' '+n[m]).join(', '));}
document.addEventListener('change',e=>{if(e.target.type==='radio'){picks[e.target.name]=e.target.value;save(picks);show()}});
show();
</script></body></html>`;
fs.writeFileSync(path.join(__dirname, 'model-trial.html'), html);
console.log('wrote model-trial.html');
