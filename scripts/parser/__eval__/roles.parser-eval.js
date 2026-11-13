/**
 * `npm run parser:eval` (with the others): the particle roles of utils/parse/roles.ts against UD Japanese-GSD. For the
 * particles where one spelling does different jobs (が subject / "but", から "from" / "because", と "with" / "when", の
 * linking / nominalising, に, で, も, て) it counts, on the gold tokens our analyser also cuts out, how often the role we
 * read from UniDic's tags is the role the gold tag gives, and, through the whole breakdown, how often the piece that
 * begins there carries the right role. `SPLIT=dev|test` (dev by default; test is looked at once, never tuned on).
 * docs/breakdown.md 6.5.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../../../services/db/__testSupport__/nodeDatabase');
const { readGsd } = require('../gsd');

let mockDb;
jest.mock('../../../services/db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const CACHE = path.resolve(__dirname, '../../../.etl-cache');
const SPLIT = process.env.SPLIT ?? 'dev';
const FORMS = ['が', 'から', 'と', 'の', 'に', 'で', 'も', 'て', 'は', 'を'];
const pct = (a, b) => (b === 0 ? 'n/a' : `${Math.round((1000 * a) / b) / 10}%`);

(hasDictionary && fs.existsSync(path.join(CACHE, 'parser/unidic-2.1.2.sqlite')) ? describe : describe.skip)(`roles vs GSD ${SPLIT}`, () => {
  it('measures', async () => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { analyse } = require('../../../utils/parse/lattice');
    const { particleRole } = require('../../../utils/parse/roles');
    const { openMorphDictionary } = require('../nodeDictionary');
    mockDb = createNodeDatabase();
    const morph = openMorphDictionary('2.1.2');
    const sentences = readGsd(SPLIT).map((s) => {
      const text = s.tokens.map((t) => t.form).join('');
      let at = 0;
      const tokens = s.tokens.map((t) => {
        const token = { ...t, start: at };
        at += t.form.length;
        return token;
      });
      return { text, tokens };
    });
    const stats = {};
    const at = (form) => (stats[form] ??= { gold: 0, cut: 0, same: 0, wrong: 0, piece: 0, pieceRight: 0, pieceNone: 0, confusions: {}, roles: {} });
    const breakdowns = await breakDownTexts(
      sentences.map((s) => s.text),
      { analyse: (t) => analyse(t, morph) },
    );
    sentences.forEach((sentence, i) => {
      const ours = new Map(analyse(sentence.text, morph).map((m) => [m.start, m]));
      const pieces = new Map(breakdowns[i].pieces.map((p) => [p.start, p]));
      for (const token of sentence.tokens) {
        if (!FORMS.includes(token.form)) continue;
        const goldRole = particleRole({ pos: token.xpos.split('-'), surface: token.form, lemma: token.lemma });
        const s = at(token.form);
        s.gold += 1;
        s.roles[goldRole ?? 'none'] = (s.roles[goldRole ?? 'none'] ?? 0) + 1;
        const m = ours.get(token.start);
        if (!m || m.surface !== token.form) s.cut += 1;
        else {
          const role = particleRole(m);
          if (role === goldRole) s.same += 1;
          else {
            s.wrong += 1;
            const key = `${goldRole ?? 'none'} → ${role ?? 'none'}`;
            s.confusions[key] = (s.confusions[key] ?? 0) + 1;
          }
        }
        const piece = pieces.get(token.start);
        if (piece && piece.text === token.form) {
          s.piece += 1;
          if (piece.role === goldRole) s.pieceRight += 1;
          if (piece.role === undefined) s.pieceNone += 1;
        }
      }
    });
    const lines = [`roles vs GSD ${SPLIT} (${sentences.length} sentences)`, ''];
    for (const form of FORMS) {
      const s = stats[form];
      if (!s) continue;
      lines.push(
        `${form}  gold ${s.gold}  ours cut differently ${s.cut}  role right ${pct(s.same, s.same + s.wrong)} of ${s.same + s.wrong}` +
          `  | as a piece: ${s.piece} of ${s.gold} are a piece of their own, role right ${pct(s.pieceRight, s.piece)}, no role ${s.pieceNone}` +
          `  | gold roles ${JSON.stringify(s.roles)}  mistakes ${JSON.stringify(s.confusions)}`,
      );
    }
    fs.writeFileSync(path.join(CACHE, `roles-eval-${SPLIT}.txt`), lines.join('\n'));
    console.log(lines.join('\n'));
    morph.close();
  }, 600000);
});
