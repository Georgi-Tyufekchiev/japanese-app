// Spike S6 (second run, 2 Nov 2026): the card's AI parts under the 6.9 Q6 rules (short, grounded in the
// code-made card, no tone, no story), at temperature 0 with a JSON schema.
// Usage: node run.js <model> [<model> ...]   (writes results-<model>.json next to this file)
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const DIR = __dirname;
const OLLAMA = 'http://127.0.0.1:11434/api/chat';
const REPEAT = 10; // the first N lines are asked twice: is the answer identical?
const EXAMPLE = '俺はもう誰にも負けない。';
const LIMITS = { translation: 200, meaning: 240, nuance: 160, note: 140, notes: 2, sentences: 3 };

const SYSTEM = `You explain one Japanese line (from a show, a song or a conversation) to an English-speaking learner around JLPT N5-N4.
You get the line, an analysis made by code (the sentence type and politeness, the phrases with their roles, notes already shown to the learner) and a word-by-word breakdown with numbered dictionary senses. Trust the analysis, except where a piece is "unknown" or split oddly: then go by the line itself.
Return JSON:
- translation: a natural English translation.
- meaning: 1 or 2 short sentences. First say what kind of line it is (a declaration, an excuse, a refusal, a promise, a memory...), then the one or two Japanese pieces that build its meaning, written in Japanese, with what they do. Do not rephrase the translation.
- nuance: usually "". At most one sentence, only for something the rest of the card does not say (why ちゃった and not た, what slang means, what a song image stands for).
- senses: for each word piece with more than one sense, the index of the sense that fits here.
- notes: usually []. At most 2 short grammar notes, only for points the code's notes do not cover.
Rules: never describe tone, politeness, register or feelings (the type line already says them). No guesses about the speaker, the scene or the story. Explain the Japanese. Plain text, no markdown.`;

const SCHEMA = {
  type: 'object',
  properties: {
    translation: { type: 'string', maxLength: LIMITS.translation },
    meaning: { type: 'string', maxLength: LIMITS.meaning },
    nuance: { type: 'string', maxLength: LIMITS.nuance },
    senses: {
      type: 'array',
      items: { type: 'object', properties: { word: { type: 'string' }, sense: { type: 'integer' } }, required: ['word', 'sense'] },
    },
    notes: { type: 'array', maxItems: LIMITS.notes, items: { type: 'string', maxLength: LIMITS.note } },
  },
  required: ['translation', 'meaning', 'nuance', 'senses', 'notes'],
};

function describePiece(piece, i) {
  if (piece.kind === 'unknown') return `${i + 1}. ${piece.text}: unknown`;
  if (piece.kind === 'grammar') return `${i + 1}. ${piece.text}: grammar, ${piece.meaning}`;
  const steps = piece.steps.length ? `; form: ${piece.steps.join(' > ')}` : '';
  const senses = piece.senses.map((s) => `[${s.index}] ${s.glosses.join('; ')}`).join(' ');
  return `${i + 1}. ${piece.text}: ${piece.dictionaryForm} (${piece.reading})${steps}; senses: ${senses}`;
}

function prompt(line) {
  const phrases = line.phrases
    .map((p) => `- ${p.text}: ${p.label}${p.english ? ` ("${p.english}")` : ''}${p.describes ? `, describes ${p.describes}` : ''}`)
    .join('\n');
  const notes = line.notes.length ? line.notes.map((n) => `- ${n}`).join('\n') : '- (none)';
  return `Line: ${line.text}\nType: ${line.type}\nPhrases:\n${phrases}\nNotes already shown:\n${notes}\nBreakdown:\n${line.pieces.map(describePiece).join('\n')}`;
}

const sentenceCount = (text) => (text.trim() ? text.trim().split(/(?<=[.!?。])\s+/).filter(Boolean).length : 0);
const TONE = /\b(polite(ness)?|casual|formal|informal|tone|register|rude|rough|confiden\w*|proud|boast\w*|emotion\w*|feelings?|likely|speaker (is|seems|feels))\b/i;
/** The Japanese a code note is about ("もう: With a negative…" → もう). */
const notedPieces = (notes) => notes.map((n) => n.split(':')[0].trim()).filter(Boolean);

/** The checks Onigi Reader would run. Hard problems drop the AI part; soft ones are cleaned up. */
function check(line, card) {
  const hard = [];
  const soft = [];
  for (const { word, sense } of card.senses ?? []) {
    const piece = line.pieces.find((p) => p.kind === 'word' && (p.text === word || p.dictionaryForm === word));
    if (!piece) soft.push(`sense for "${word}": not a word of the breakdown (dropped)`);
    else if (!(sense >= 0 && sense < piece.senses.length)) hard.push(`"${word}" sense ${sense} doesn't exist`);
  }
  const sentences = sentenceCount(card.meaning) + sentenceCount(card.nuance);
  if (sentences > LIMITS.sentences) hard.push(`${sentences} sentences (max ${LIMITS.sentences})`);
  if (sentenceCount(card.meaning) > 2) hard.push('meaning over 2 sentences');
  if (sentenceCount(card.nuance) > 1) hard.push('nuance over 1 sentence');
  if (TONE.test(card.nuance)) soft.push('nuance about tone (dropped)');
  if (TONE.test(card.meaning)) hard.push(`tone/story in meaning: "${card.meaning.match(TONE)[0]}"`);
  const covered = notedPieces(line.notes);
  for (const note of card.notes ?? []) if (covered.some((c) => note.includes(c))) soft.push(`note repeats a code note (dropped): ${note}`);
  if (/[*#`]/.test(`${card.meaning} ${card.nuance} ${(card.notes ?? []).join(' ')}`)) hard.push('markdown');
  if (!card.translation.trim() || !card.meaning.trim()) hard.push('empty translation or meaning');
  return { hard, soft };
}

const SHORTER = 'Too long. Answer again, shorter: meaning in at most 2 short sentences, nuance "" unless essential, no tone words.';

let thinkSupported = true;
async function ask(model, messages) {
  const body = { model, stream: false, format: SCHEMA, keep_alive: '10m', options: { temperature: 0, seed: 42, num_ctx: 8192 }, messages };
  if (thinkSupported) body.think = false;
  const started = Date.now();
  let response = await fetch(OLLAMA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let json = await response.json();
  if (!response.ok && /think/i.test(JSON.stringify(json))) {
    thinkSupported = false;
    delete body.think;
    response = await fetch(OLLAMA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    json = await response.json();
  }
  if (!response.ok) throw new Error(`${model}: ${response.status} ${JSON.stringify(json)}`);
  return {
    raw: json.message.content,
    thinking: (json.message.thinking ?? '').length,
    ms: Date.now() - started,
    promptTokens: json.prompt_eval_count,
    tokens: json.eval_count,
  };
}

function exampleMessages(lines) {
  const ex = lines.find((l) => l.text === EXAMPLE);
  const answer = {
    translation: "I won't lose to anyone anymore.",
    meaning: 'A declaration. もう + negative = "not anymore", 誰にも + negative = "not to anyone".',
    nuance: '',
    senses: [],
    notes: [],
  };
  return [
    { role: 'user', content: prompt(ex) },
    { role: 'assistant', content: JSON.stringify(answer) },
  ];
}

async function card(model, line, shots) {
  const messages = [{ role: 'system', content: SYSTEM }, ...shots, { role: 'user', content: prompt(line) }];
  const first = await ask(model, messages);
  let parsed = null;
  try {
    parsed = JSON.parse(first.raw);
  } catch {
    return { first, card: null, problems: { hard: ['not valid JSON'], soft: [] }, retried: false };
  }
  let problems = check(line, parsed);
  let retried = false;
  let total = first.ms;
  if (problems.hard.some((p) => /sentences|over|tone/.test(p))) {
    retried = true;
    const again = await ask(model, [...messages, { role: 'assistant', content: first.raw }, { role: 'user', content: SHORTER }]);
    total += again.ms;
    try {
      const shorter = JSON.parse(again.raw);
      const recheck = check(line, shorter);
      parsed = shorter;
      problems = recheck;
    } catch {
      /* keep the first */
    }
  }
  return { first, card: parsed, firstCard: retried ? JSON.parse(first.raw) : undefined, problems, retried, totalMs: total };
}

async function run(model) {
  const lines = JSON.parse(fs.readFileSync(path.join(DIR, 'breakdowns.json'), 'utf8'));
  const shots = exampleMessages(lines);
  thinkSupported = true;
  await ask(model, [{ role: 'user', content: 'Say {}' }]).catch(() => {}); // load the model; not timed
  const results = [];
  for (const [i, line] of lines.entries()) {
    const r = await card(model, line, shots);
    let identical = null;
    if (i < REPEAT) identical = (await ask(model, [{ role: 'system', content: SYSTEM }, ...shots, { role: 'user', content: prompt(line) }])).raw === r.first.raw;
    results.push({
      text: line.text,
      kind: line.kind,
      type: line.type,
      codeNotes: line.notes,
      example: line.text === EXAMPLE,
      card: r.card,
      firstCard: r.firstCard,
      problems: r.problems,
      retried: r.retried,
      ms: r.first.ms,
      totalMs: r.totalMs ?? r.first.ms,
      promptTokens: r.first.promptTokens,
      tokens: r.first.tokens,
      thinking: r.first.thinking,
      identical,
    });
    const flag = r.problems.hard.length ? ' !' : r.retried ? ' r' : '';
    process.stdout.write(`${model} ${i + 1}/${lines.length} ${r.first.ms} ms p${r.first.promptTokens}${flag}\n`);
  }
  const file = path.join(DIR, `results-${model.replace(/[^a-z0-9.]+/gi, '_')}.json`);
  fs.writeFileSync(file, JSON.stringify({ model, think: thinkSupported, results }, null, 1));
}

if (require.main === module) {
  (async () => {
    for (const model of process.argv.slice(2)) await run(model);
  })().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
module.exports = { prompt, check, SYSTEM, SCHEMA };
