/**
 * `npm run parser:eval` (with the others): what the particle roles change in grammar detection (docs/breakdown.md 6.5).
 * Over every `EVERY`th sentence of the Tanaka corpus (10 by default) it finds each pattern with the roles the analysis
 * gave and with them taken off (what the phone sees), and counts the sentences where the answer differs: patterns that
 * appear only with roles, and patterns that disappear. The flips of the patterns that use roles, and of every pattern
 * that changes by 20 or more, are written to .etl-cache/grammar-flips.txt for spot-checking, 30 per pattern and
 * direction. It also checks that every pattern is still found in its own example with roles on.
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
const EVERY = Number(process.env.EVERY ?? 10);
const SHOWN = Number(process.env.SHOWN ?? 30);

const stripRoles = (pieces) =>
  pieces.map((piece) => {
    if (piece.kind === 'punctuation') return piece;
    const { pos, role, ...rest } = piece;
    return rest;
  });

(hasDictionary && fs.existsSync(path.join(CACHE, 'parser/unidic-2.1.2.sqlite')) ? describe : describe.skip)('grammar detection with roles', () => {
  it('counts the flips', async () => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { analyse } = require('../../../utils/parse/lattice');
    const { GRAMMAR_PATTERNS, findPattern } = require('../../../utils/grammarPatterns');
    const { parseRubyText, rubyPlainText } = require('../../../utils/ruby');
    const { openMorphDictionary } = require('../nodeDictionary');
    mockDb = createNodeDatabase();
    const morph = openMorphDictionary('2.1.2');
    const options = { analyse: (t) => analyse(t, morph) };

    const rows = await mockDb.getAllAsync('SELECT id, japanese FROM sentences WHERE (flags & 256) = 0 AND id % ? = 0 ORDER BY id', EVERY);
    const stats = new Map(GRAMMAR_PATTERNS.map((p) => [p.id, { both: 0, onlyRoles: 0, onlyLegacy: 0, dropped: {}, flips: { gained: [], lost: [] } }]));
    for (let from = 0; from < rows.length; from += 500) {
      const batch = rows.slice(from, from + 500);
      const results = await breakDownTexts(batch.map((r) => r.japanese), options);
      results.forEach((result, i) => {
        const plain = stripRoles(result.pieces);
        for (const pattern of GRAMMAR_PATTERNS) {
          const a = findPattern(pattern, result.pieces).length > 0;
          const b = findPattern(pattern, plain).length > 0;
          const s = stats.get(pattern.id);
          if (a && b) s.both += 1;
          else if (a) {
            s.onlyRoles += 1;
            s.flips.gained.push(batch[i].japanese);
          } else if (b) {
            s.onlyLegacy += 1;
            s.flips.lost.push(batch[i].japanese);
            // What the dropped hit was: the last highlighted piece, by its text and part of speech.
            const last = result.pieces[findPattern(pattern, plain).at(-1)];
            const key = `${last.text}:${last.pos ?? '-'}`;
            s.dropped[key] = (s.dropped[key] ?? 0) + 1;
          }
        }
      });
    }

    const lines = [`Tanaka sentences: ${rows.length} (every ${EVERY}th)`, ''];
    const detail = [];
    for (const pattern of GRAMMAR_PATTERNS) {
      const s = stats.get(pattern.id);
      const usesRoles = (pattern.detect.roles ?? []).length + (pattern.detect.onlyRoles ?? []).length > 0;
      if (!usesRoles && s.onlyRoles + s.onlyLegacy === 0) continue;
      lines.push(`${pattern.id.padEnd(22)} same ${String(s.both).padStart(5)}  gained with roles ${String(s.onlyRoles).padStart(4)}  lost with roles ${String(s.onlyLegacy).padStart(4)}${usesRoles ? '' : '  (no roles: changed by part of speech)'}`);
      if (usesRoles || s.onlyRoles + s.onlyLegacy >= 20) {
        detail.push('', `== ${pattern.id}: ${pattern.title}`);
        const top = Object.entries(s.dropped).sort((x, y) => y[1] - x[1]).slice(0, 40);
        if (top.length) detail.push(`-- what the dropped hits were (text:part of speech, count): ${top.map(([k, n]) => `${k} ${n}`).join('  ')}`);
        for (const [label, list] of [['gained', s.flips.gained], ['lost', s.flips.lost]]) {
          if (list.length) detail.push(`-- ${label} (${list.length}, first ${Math.min(SHOWN, list.length)})`, ...list.slice(0, SHOWN));
        }
      }
    }

    // Every pattern is still found in its own example, with roles on.
    const texts = GRAMMAR_PATTERNS.map((p) => rubyPlainText(parseRubyText(p.example.ja)));
    const own = await breakDownTexts(texts, options);
    const missed = GRAMMAR_PATTERNS.filter((p, i) => findPattern(p, own[i].pieces).length === 0).map((p) => p.id);
    const missedPlain = GRAMMAR_PATTERNS.filter((p, i) => findPattern(p, stripRoles(own[i].pieces)).length === 0).map((p) => p.id);
    const caused = missed.filter((id) => !missedPlain.includes(id));
    lines.push(
      '',
      `not found in their own example, roles on: ${missed.length ? missed.join(', ') : 'none'}`,
      `not found in their own example, roles off (same split): ${missedPlain.length ? missedPlain.join(', ') : 'none'}`,
      `missed because of the roles: ${caused.length ? caused.join(', ') : 'none'}`,
    );

    fs.writeFileSync(path.join(CACHE, 'grammar-flips.txt'), [...lines, ...detail].join('\n'));
    console.log(lines.join('\n'));
    morph.close();
    expect(caused).toEqual([]);
  }, 1800000);
});
