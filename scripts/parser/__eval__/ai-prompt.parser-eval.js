/**
 * `AI_COMPARE=1 npm run parser:eval` (skipped otherwise: it calls the learner's Ollama on this PC): the local AI's
 * translation of Tanaka sentences with the prompt built without the parse and with it, next to the corpus English, for
 * reading. `AI_MODEL=gemma4:e4b|gemma4:26b` (e4b by default), `AI_LINES=n` (20). Only sentences where the two prompts differ.
 * Written to .etl-cache/ai-prompt.txt. docs/breakdown.md 5, 6.6.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../../../services/db/__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../../../services/db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const CACHE = path.resolve(__dirname, '../../../.etl-cache');
const WEIGHTS = path.join(CACHE, 'parser/structure.json');
const MODEL = process.env.AI_MODEL ?? 'gemma4:e4b';
const LINES = Number(process.env.AI_LINES ?? 20);

(process.env.AI_COMPARE && hasDictionary && fs.existsSync(WEIGHTS) ? describe : describe.skip)('the AI prompt with the parse', () => {
  it('translates both ways', async () => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { analyse } = require('../../../utils/parse/lattice');
    const { translationPrompt, chatBody, readTranslation, DEFAULT_AI_SETTINGS } = require('../../../reader/src/ai/translate');
    const { openMorphDictionary } = require('../nodeDictionary');
    mockDb = createNodeDatabase();
    const morph = openMorphDictionary('2.1.2');
    const trained = JSON.parse(fs.readFileSync(WEIGHTS, 'utf8'));
    const structure = { split: new Map(trained.split), attach: new Map(trained.attach) };
    const settings = { ...DEFAULT_AI_SETTINGS, model: MODEL };
    const rows = await mockDb.getAllAsync("SELECT japanese, english FROM sentences WHERE (flags & 256) = 0 AND id % 10 = 3 AND length(japanese) BETWEEN 14 AND 40 ORDER BY id LIMIT 600");
    const lines = await breakDownTexts(rows.map((r) => r.japanese), { analyse: (t) => analyse(t, morph), structure });
    // node:http, not fetch: the Expo jest preset replaces fetch with a polyfill.
    const post = (body) =>
      new Promise((resolve, reject) => {
        const request = require('node:http').request(
          { host: '127.0.0.1', port: 11434, path: '/api/chat', method: 'POST', headers: { 'content-type': 'application/json' }, timeout: 180000 },
          (response) => {
            let data = '';
            response.on('data', (chunk) => (data += chunk));
            response.on('end', () => resolve(JSON.parse(data)));
          },
        );
        request.on('error', reject);
        request.on('timeout', () => request.destroy(new Error('Ollama timed out')));
        request.end(JSON.stringify(body));
      });
    const ask = async (prompt) => readTranslation(await post(chatBody(settings, prompt))) ?? '(no usable answer)';
    const out = [];
    let differ = 0;
    for (let i = 0; i < lines.length && out.length < LINES; i += 1) {
      const without = translationPrompt({ ...lines[i], phrases: undefined });
      const withParse = translationPrompt(lines[i]);
      if (without === withParse) continue;
      const [a, b] = [await ask(without), await ask(withParse)];
      if (a !== b) differ += 1;
      out.push(`${rows[i].japanese}\n  corpus:     ${rows[i].english}\n  no parse:   ${a}\n  with parse: ${b}${a === b ? '   (same)' : ''}`);
    }
    out.unshift(`${MODEL}: ${out.length} sentences whose prompts differ, answers differ in ${differ}`, '');
    fs.writeFileSync(path.join(CACHE, 'ai-prompt.txt'), out.join('\n'));
    console.log(out[0]);
    morph.close();
  }, 3600000);
});
