// Spike S6, third run (2 Nov 2026): the AI translates only; the meaning comes from code.
// Usage: node translate.js <model> [<model> ...]   (writes tr-<model>.json)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { prompt } = require('./run.js');

const OLLAMA = 'http://127.0.0.1:11434/api/chat';
const SYSTEM = `You translate one Japanese line (from a show, a song or a conversation) into natural English for a learner.
You also get an analysis made by code (sentence type, phrases, notes) and a word-by-word breakdown; use them to read the line correctly, except where a piece is "unknown" or split oddly: then go by the line itself.
Return JSON with one field, translation: one natural English sentence (or two short ones if the line has two). Keep the meaning exact: negatives, who does what to whom, and words like only, still, already. No notes, no quotes around it.`;
const SCHEMA = { type: 'object', properties: { translation: { type: 'string', maxLength: 200 } }, required: ['translation'] };

async function ask(model, messages) {
  const body = { model, stream: false, think: false, format: SCHEMA, keep_alive: '10m', options: { temperature: 0, seed: 42, num_ctx: 4096 }, messages };
  const t = Date.now();
  const res = await fetch(OLLAMA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(json));
  return { raw: json.message.content, ms: Date.now() - t, promptTokens: json.prompt_eval_count };
}

async function run(model) {
  const lines = JSON.parse(fs.readFileSync(path.join(__dirname, 'breakdowns.json'), 'utf8'));
  const ex = lines.find((l) => l.text === '俺はもう誰にも負けない。');
  const shots = [{ role: 'user', content: prompt(ex) }, { role: 'assistant', content: JSON.stringify({ translation: "I won't lose to anyone anymore." }) }];
  const messages = (line) => [{ role: 'system', content: SYSTEM }, ...shots, { role: 'user', content: prompt(line) }];
  await ask(model, messages(lines[0]));
  const results = [];
  for (const [i, line] of lines.entries()) {
    const first = await ask(model, messages(line));
    const identical = i < 10 ? (await ask(model, messages(line))).raw === first.raw : null;
    let translation = null;
    try { translation = JSON.parse(first.raw).translation; } catch { /* not JSON */ }
    results.push({ text: line.text, translation, ms: first.ms, promptTokens: first.promptTokens, identical });
  }
  fs.writeFileSync(path.join(__dirname, `tr-${model.replace(/[^a-z0-9.]+/gi, '_')}.json`), JSON.stringify({ model, results }, null, 1));
}
(async () => { for (const m of process.argv.slice(2)) await run(m); })().catch((e) => { console.error(e); process.exit(1); });
