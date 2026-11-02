// Spike S6: turns the browser run of Chrome's built-in model (nano-raw.json, from nano.html) into
// results-chrome_gemini-nano.json, the format run.js writes, with the same checks. No "shorter" retry in the browser.
// Usage: node nano.js <path to nano-raw.json>
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { check } = require('./run.js');

const raw = JSON.parse(fs.readFileSync(path.resolve(process.argv[2]), 'utf8'));
const lines = JSON.parse(fs.readFileSync(path.join(__dirname, 'breakdowns.json'), 'utf8'));
const results = raw.results.map((r, i) => {
  const line = lines[i];
  let card = null;
  let problems;
  try {
    card = JSON.parse(r.raw);
    problems = check(line, card);
  } catch {
    problems = { hard: ['not valid JSON'], soft: [] };
  }
  return {
    text: line.text,
    kind: line.kind,
    type: line.type,
    codeNotes: line.notes,
    example: line.text === '俺はもう誰にも負けない。',
    card,
    problems,
    retried: false,
    ms: r.ms,
    totalMs: r.ms,
    promptTokens: 0,
    tokens: 0,
    thinking: 0,
    identical: r.identical,
  };
});
const model = 'chrome:gemini-nano';
fs.writeFileSync(path.join(__dirname, 'results-chrome_gemini-nano.json'), JSON.stringify({ model, sampling: raw.results[0]?.sampling, availability: raw.availability, params: raw.params, results }, null, 1));
console.log(`${results.length} cards, sampling: ${raw.results[0]?.sampling}`);
