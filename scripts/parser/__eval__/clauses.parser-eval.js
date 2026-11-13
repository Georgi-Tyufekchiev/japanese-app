/**
 * `npm run parser:eval` (with the others): the two grammar points that need the phrase parse (docs/breakdown.md 6.7) against
 * UD Japanese-GSD. (A) a predicate phrase that describes a noun (a clause before a noun) against the gold `acl` words; (B)
 * a が phrase whose predicate is inside a noun-describing clause (私が作った料理) or a clause that ends (雨が降ったので), against
 * gold が words whose noun is the `nsubj` of an `acl` / `advcl`. Precision and recall per split, from our own breakdown, parse
 * and card. `SPLIT=dev|test` (dev by default; test is looked at once). Needs `npm run parser:train`.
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
const WEIGHTS = path.join(CACHE, 'parser/structure.json');
const SPLIT = process.env.SPLIT ?? 'dev';
/** A verb or い-adjective (not a な-adjective's prenoun form, ような, という): what a clause before a noun is made of. */
const isClausePredicate = (phrase) => {
  const c = phrase.head?.kind === 'word' ? phrase.head.match.word.conjugation : null;
  return c !== null && (c.startsWith('v') || c === 'adj-i' || c === 'adj-ix') && !/^(vs)$/.test(c);
};
/** A clause that is subordinate to what follows: a clause before a noun, a condition, or a reason / time / concession. */
const isSubordinate = (phrase) =>
  (phrase.role === 'describes' && isClausePredicate(phrase)) ||
  phrase.role === 'condition' ||
  (phrase.role === 'connector' && /^(because|when .{1,3} if|although|even if)/.test(phrase.label));
const pct = (a, b) => (b === 0 ? 'n/a' : `${Math.round((1000 * a) / b) / 10}%`);

(hasDictionary && fs.existsSync(WEIGHTS) && fs.existsSync(path.join(CACHE, 'parser/unidic-2.1.2.sqlite')) ? describe : describe.skip)(`clauses vs GSD ${SPLIT}`, () => {
  it('measures', async () => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { analyse } = require('../../../utils/parse/lattice');
    const { sentenceStructure } = require('../../../utils/sentenceCard');
    const { openMorphDictionary } = require('../nodeDictionary');
    mockDb = createNodeDatabase();
    const morph = openMorphDictionary('2.1.2');
    const trained = JSON.parse(fs.readFileSync(WEIGHTS, 'utf8'));
    const structure = { split: new Map(trained.split), attach: new Map(trained.attach) };

    const sentences = readGsd(SPLIT).map((s) => {
      let at = 0;
      const tokens = s.tokens.map((t) => {
        const token = { ...t, start: at, end: at + t.form.length };
        at += t.form.length;
        return token;
      });
      return { text: tokens.map((t) => t.form).join(''), tokens };
    });
    const results = await breakDownTexts(sentences.map((s) => s.text), { analyse: (t) => analyse(t, morph), structure });

    const A = { ours: 0, right: 0, gold: 0, found: 0, wrong: [], missed: [] };
    const B = { ours: 0, right: 0, gold: 0, found: 0, wrong: [], missed: [] };
    sentences.forEach((sentence, i) => {
      const { tokens } = sentence;
      const pieces = results[i].pieces;
      const phrases = sentenceStructure(pieces, results[i].phrases);
      const spanOf = (p, k) => [pieces[p.first].start, k + 1 < phrases.length ? pieces[phrases[k + 1].first].start : sentence.text.length];
      const inSpan = (span, token) => token.start >= span[0] && token.start < span[1];
      const tokenAt = (n) => tokens[n - 1];

      // (A) a predicate phrase that describes a noun, against the gold acl words.
      const goldAcl = tokens.filter((t) => t.deprel.startsWith('acl'));
      A.gold += goldAcl.length;
      phrases.forEach((p, k) => {
        if (p.role !== 'describes' || p.describes === null || !isClausePredicate(p)) return;
        A.ours += 1;
        const span = spanOf(p, k);
        if (goldAcl.some((t) => inSpan(span, t))) A.right += 1;
        else A.wrong.push(`${sentence.text}   [${p.text}]`);
      });
      for (const t of goldAcl) {
        if (phrases.some((p, k) => p.role === 'describes' && isClausePredicate(p) && inSpan(spanOf(p, k), t))) A.found += 1;
        else A.missed.push(`${sentence.text}   [${t.form}]`);
      }

      // (B) a が phrase whose predicate is in a describing clause or a clause that ends.
      const goldGa = tokens.filter((t) => {
        if (t.form !== 'が' || t.deprel !== 'case') return false;
        const noun = tokenAt(t.head);
        if (!noun || noun.deprel !== 'nsubj') return false;
        const verb = tokenAt(noun.head);
        return !!verb && /^(acl|advcl)/.test(verb.deprel);
      });
      B.gold += goldGa.length;
      const ours = [];
      phrases.forEach((p, k) => {
        if (p.dependsOn === null || p.dependsOn === undefined) return;
        const isGa = pieces.slice(p.first, phrases[k + 1]?.first ?? pieces.length).some((x) => x.kind === 'grammar' && x.grammar.text === 'が');
        if (!isGa || p.role !== 'subject') return;
        const head = phrases[p.dependsOn];
        if (isSubordinate(head)) ours.push([k, spanOf(p, k)]);
      });
      for (const [, span] of ours) {
        B.ours += 1;
        if (goldGa.some((t) => inSpan(span, t))) B.right += 1;
        else B.wrong.push(`${sentence.text}   [${sentence.text.slice(span[0], span[1])}]`);
      }
      for (const t of goldGa) {
        if (ours.some(([, span]) => inSpan(span, t))) B.found += 1;
        else B.missed.push(`${sentence.text}   [が after ${tokenAt(t.head)?.form}]`);
      }
    });
    const line = (name, s) => `${name}: ours ${s.ours}, right ${pct(s.right, s.ours)} (precision); gold ${s.gold}, found ${pct(s.found, s.gold)} (recall)`;
    const lines = [`clauses vs GSD ${SPLIT} (${sentences.length} sentences)`, line('A, a predicate phrase that describes a noun vs gold acl', A), line('B, が inside a describing or ending clause vs gold nsubj of acl/advcl', B)];
    const show = (title, list) => [`\n== ${title} (${list.length}, first 25)`, ...list.slice(0, 25)];
    fs.writeFileSync(path.join(CACHE, `clauses-eval-${SPLIT}.txt`), [...lines, ...show('A wrong', A.wrong), ...show('A missed', A.missed), ...show('B wrong', B.wrong), ...show('B missed', B.missed)].join('\n'));
    console.log(lines.join('\n'));
    morph.close();
  }, 900000);
});
