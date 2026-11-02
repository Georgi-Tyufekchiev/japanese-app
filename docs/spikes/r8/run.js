// Spike R8a (2 Nov 2026): what the local model writes when it is asked to WRITE (a mnemonic, an example sentence)
// or to say what a learner's sentence reads as. Same rules as S6: temperature 0, fixed seed, JSON schema.
// Usage: node run.js [model]   (Ollama on 127.0.0.1:11434; writes results-<model>.json)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const OLLAMA = 'http://127.0.0.1:11434/api/chat';
const MODEL = process.argv[2] || 'gemma4:26b';
const db = new DatabaseSync(path.join(__dirname, '../../../assets/dict.db'), { readOnly: true });

async function ask(system, shots, user, schema) {
  const body = {
    model: MODEL, stream: false, think: false, format: schema, keep_alive: '10m',
    options: { temperature: 0, seed: 42, num_ctx: 4096, num_thread: 6 },
    messages: [{ role: 'system', content: system }, ...shots.flatMap(([u, a]) => [{ role: 'user', content: u }, { role: 'assistant', content: JSON.stringify(a) }]), { role: 'user', content: user }],
  };
  const t = Date.now();
  const res = await fetch(OLLAMA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(json));
  let out = null;
  try { out = JSON.parse(json.message.content); } catch { /* not JSON */ }
  return { out, ms: Date.now() - t };
}

// ── A: mnemonics ────────────────────────────────────────────────────────────────────────────────────────────
const flat = (tree, depth = 0) => tree.flatMap((n) => [n.element, ...flat(n.children || [], depth + 1)]).filter(Boolean);
function kanjiFacts(row) {
  const meanings = JSON.parse(row.meanings).slice(0, 3);
  const look = JSON.parse(row.lookalike_ids).slice(0, 2).map((id) => db.prepare('SELECT literal, meanings FROM kanji WHERE id = ?').get(id)).filter(Boolean)
    .map((k) => `${k.literal} (${JSON.parse(k.meanings)[0]})`);
  const parts = [...new Set(flat(JSON.parse(row.components)))].filter((p) => p !== row.literal);
  return { literal: row.literal, meanings, on: JSON.parse(row.onyomi).slice(0, 2), kun: JSON.parse(row.kunyomi).slice(0, 2), radical: `${row.radical} (${row.radical_name})`, parts, lookalikes: look };
}
const mnemonicKanjiPrompt = (f) => `Kanji: ${f.literal}\nMeaning: ${f.meanings.join(', ')}\nReadings: ${[...f.on, ...f.kun].join(', ')}\nRadical: ${f.radical}\nParts: ${f.parts.join(' ') || '(none)'}\nOften confused with: ${f.lookalikes.join(', ') || '(none)'}`;
const MNEMONIC_KANJI = `You write a short memory story for a learner who keeps forgetting a kanji. Use only the parts, radical and meaning you are given; link the picture the parts make to the meaning. If the kanji is often confused with another, end with one short clause that tells them apart. Do not claim anything about the kanji's history or origin ("originally", "ancient"): it is a memory aid, not etymology. Two sentences at most, plain English, under 260 characters. Return JSON: {"mnemonic": "..."}.`;
const MNEMONIC_SCHEMA = { type: 'object', properties: { mnemonic: { type: 'string', maxLength: 300 } }, required: ['mnemonic'] };

function wordFacts(w) {
  const senses = JSON.parse(w.senses);
  const kanji = db.prepare('SELECT k.literal, k.meanings FROM word_kanji wk JOIN kanji k ON k.id = wk.kanji_id WHERE wk.word_id = ? ORDER BY wk.position').all(w.id)
    .map((k) => `${k.literal} = ${JSON.parse(k.meanings)[0]}`);
  return { word: w.word, reading: w.reading, meaning: senses[0].glosses.slice(0, 3).join('; '), kanji };
}
const mnemonicWordPrompt = (f) => `Word: ${f.word}\nReading: ${f.reading}\nMeaning: ${f.meaning}\nKanji: ${f.kanji.join('; ')}`;
const MNEMONIC_WORD = `You write a short memory story for a learner who keeps forgetting a word. Tie the word's kanji meanings to its meaning and, if you can, hook the reading's sound to an English word or image (say so: "sounds like ..."). Use only what you are given. Do not claim anything about the word's history. Two sentences at most, plain English, under 260 characters. Return JSON: {"mnemonic": "..."}.`;

// ── B: example sentences ────────────────────────────────────────────────────────────────────────────────────
const SENTENCE_SYSTEM = `You write one short, natural Japanese example sentence for a learner, using a given word (any ordinary form of it: conjugated is fine). Use only everyday words a beginner knows, no names, no rare kanji, at most 18 characters, one clause if you can. Return JSON: {"japanese": "...", "english": "..."} with the English as a natural translation.`;
const SENTENCE_SCHEMA = { type: 'object', properties: { japanese: { type: 'string', maxLength: 60 }, english: { type: 'string', maxLength: 160 } }, required: ['japanese', 'english'] };

// ── C: what a learner's sentence reads as ───────────────────────────────────────────────────────────────────
const READS_SYSTEM = `A learner wrote a Japanese sentence. Say in English what it literally reads as, exactly as written: do not correct it and do not guess what they meant. If something in it is off (a wrong particle, tense or form), let the English show it, for example a wrong tense gives the wrong time. Return JSON: {"reads_as": "..."} with one plain English sentence, nothing else.`;
const READS_SCHEMA = { type: 'object', properties: { reads_as: { type: 'string', maxLength: 200 } }, required: ['reads_as'] };
const WRITTEN = [
  // [written, what the learner meant, what is off]
  ['私は学校を行きます。', 'I go to school.', 'を for に'],
  ['昨日、映画を見ます。', 'I watched a movie yesterday.', 'present tense for yesterday'],
  ['明日は雨が降りました。', 'It rained / will rain tomorrow.', 'past tense for tomorrow'],
  ['この本は面白いでした。', 'This book was interesting.', 'い-adjective + でした'],
  ['私は寿司が食べたいます。', 'I want to eat sushi.', 'たい + ます'],
  ['友達を会いました。', 'I met a friend.', 'を for に'],
  ['猫が犬を追いかけられた。', 'The cat chased the dog.', 'passive instead of active'],
  ['私は日本語が話します。', 'I speak Japanese.', 'が for を'],
  ['彼は学生ではありませんでした。', 'He was not a student.', 'none'],
  ['駅までバスで行きます。', 'I go to the station by bus.', 'none'],
  ['昨日は雨が降っていたので、家にいました。', 'It was raining yesterday, so I stayed home.', 'none'],
  ['この問題は難しくないと思います。', 'I think this problem is not difficult.', 'none'],
  ['先生に本をもらいました。', 'The teacher gave me a book (meant), writes: received a book from the teacher.', 'none'],
  ['毎朝、六時に起きます。', 'I get up at six every morning.', 'none'],
  ['東京に住んでいる友達に会いたいです。', 'I want to meet a friend who lives in Tokyo.', 'none'],
  ['私は犬を好きじゃありません。', 'I do not like dogs.', 'mild: を for が'],
  ['彼女は先生です、とても親切。', 'She is a teacher and very kind.', 'clumsy'],
  ['お金がないから、買えませんでした。', 'I had no money, so I could not buy it.', 'none'],
  ['食べるました。', 'I ate.', 'verb + ました form wrong'],
  ['どこで日本語を勉強しましたか。', 'Where did you study Japanese?', 'none'],
];

(async () => {
  const results = { model: MODEL, mnemonics: [], sentences: [], reads: [] };
  await ask('Reply with JSON {"ok":true}.', [], 'warm', { type: 'object', properties: { ok: { type: 'boolean' } } });

  // 20 kanji with look-alikes, JLPT N4-N3, spread over the frequency list; 10 words with kanji.
  const kanji = db.prepare(`SELECT * FROM kanji WHERE jlpt IN (3, 4) AND lookalike_ids != '[]' AND frequency IS NOT NULL ORDER BY frequency`).all();
  const kanjiPick = kanji.filter((_, i) => i % Math.floor(kanji.length / 20) === 0).slice(0, 20);
  for (const row of kanjiPick) {
    const f = kanjiFacts(row);
    const { out, ms } = await ask(MNEMONIC_KANJI, [], mnemonicKanjiPrompt(f), MNEMONIC_SCHEMA);
    results.mnemonics.push({ kind: 'kanji', input: f, mnemonic: out && out.mnemonic, ms });
  }
  const words = db.prepare(`SELECT * FROM words WHERE common = 1 AND core_rank BETWEEN 300 AND 1500 AND EXISTS (SELECT 1 FROM word_kanji WHERE word_id = words.id) AND length(word) >= 2 ORDER BY core_rank`).all();
  const wordPick = words.filter((_, i) => i % Math.floor(words.length / 40) === 0);
  for (const w of wordPick.slice(0, 10)) {
    const f = wordFacts(w);
    const { out, ms } = await ask(MNEMONIC_WORD, [], mnemonicWordPrompt(f), MNEMONIC_SCHEMA);
    results.mnemonics.push({ kind: 'word', input: f, mnemonic: out && out.mnemonic, ms });
  }
  // 30 words for example sentences (the other half of the picks, plus some more).
  for (const w of wordPick.slice(10, 40)) {
    const f = wordFacts(w);
    const { out, ms } = await ask(SENTENCE_SYSTEM, [], `Word: ${f.word} (${f.reading}): ${f.meaning}`, SENTENCE_SCHEMA);
    results.sentences.push({ wordId: w.id, word: f.word, meaning: f.meaning, ...(out || {}), ms });
  }
  for (const [written, meant, off] of WRITTEN) {
    const { out, ms } = await ask(READS_SYSTEM, [], written, READS_SCHEMA);
    results.reads.push({ written, meant, off, reads_as: out && out.reads_as, ms });
  }
  fs.writeFileSync(path.join(__dirname, `results-${MODEL.replace(/[^a-z0-9.]+/gi, '_')}.json`), JSON.stringify(results, null, 1));
  const avg = (a) => Math.round(a.reduce((s, x) => s + x.ms, 0) / a.length);
  console.log(`mnemonics ${results.mnemonics.length} (${avg(results.mnemonics)} ms), sentences ${results.sentences.length} (${avg(results.sentences)} ms), reads ${results.reads.length} (${avg(results.reads)} ms)`);
})().catch((e) => { console.error(e); process.exit(1); });
