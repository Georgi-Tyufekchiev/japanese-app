/**
 * Spike S6: dumps the breakdown and the code-made card of sentences.json into breakdowns.json.
 * Not a test here: copy to services/db/__tests__/s6dump.test.js to run it (see README.md), then delete the copy.
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
const DIR = process.env.S6_DIR;

(hasDictionary && DIR ? describe : describe.skip)('S6 dump', () => {
  it('dumps', async () => {
    mockDb = createNodeDatabase();
    const { breakDownText } = require('../breakdown');
    const { sentenceCard } = require('../../../utils/sentenceCard');
    const sentences = JSON.parse(fs.readFileSync(path.join(DIR, 'sentences.json'), 'utf8'));
    const out = [];
    for (const s of sentences) {
      const { pieces } = await breakDownText(s.text);
      const card = sentenceCard(s.text, pieces);
      out.push({
        ...s,
        type: card.type.label,
        notes: card.notes,
        phrases: card.phrases.map((p) => ({
          text: p.text,
          label: p.label,
          english: p.english,
          describes: p.describes === null ? null : (card.phrases.find((q) => q.first === p.describes)?.text ?? null),
        })),
        pieces: pieces
          .filter((p) => p.kind !== 'punctuation')
          .map((p) => {
            if (p.kind === 'word') {
              const w = p.match.word;
              return {
                kind: 'word',
                text: p.text,
                dictionaryForm: w.word,
                reading: w.reading,
                steps: p.match.steps,
                senses: w.senses.slice(0, 5).map((sense, index) => ({ index, glosses: sense.glosses.slice(0, 4) })),
              };
            }
            if (p.kind === 'grammar') return { kind: 'grammar', text: p.text, meaning: p.grammar.meaning };
            return { kind: 'unknown', text: p.text };
          }),
      });
    }
    fs.writeFileSync(path.join(DIR, 'breakdowns.json'), JSON.stringify(out, null, 1));
  });
});
