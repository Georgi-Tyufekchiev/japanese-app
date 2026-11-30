/**
 * `npm run examples:eval`: the card example (the shared choice, services/db/examples.ts, docs/example-sentences.md 5)
 * of every Minna no Nihongo lesson word (lessons 1-25 as the presets hold them) and every N5 word, for a fixed learner:
 * at lesson 10, with the kanji of lessons 1-10 started, no word known. Writes .etl-cache/examples-eval.txt, one line
 * per word (`word<TAB>reading<TAB>example`, sorted), so two runs diff cleanly, and prints a short summary. Not part of
 * `npm test`; needs the built assets/dict.db.
 *
 * The summary counts the chosen lines' hurdles (`hurdleList` in utils/exampleRanking.ts: words the learner can't read
 * yet plus grammar beyond the lesson) and the lines the breakdown doesn't find the word in, and counts the last run's
 * examples (the file as it was) the same way, so a run after a change to the ranking says how many examples changed
 * and whether they got easier.
 * `WORDS=猫,料理` also prints those words' ranked candidates with what each one's hurdles are.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../services/db/__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../services/db/connection', () => ({ getDatabase: () => mockDb }));

const OUT = path.resolve(__dirname, '../.etl-cache/examples-eval.txt');
const LESSON = 10;
const LESSONS = 25;
/** A fixed day: a word not known always shows its best line, so the day only matters for known words (none here). */
const DAY = new Date(2026, 10, 30, 12);
jest.setTimeout(30 * 60 * 1000);

/** Rows numbered by word and reading (a few words share both), keyed for comparing two runs. */
function keyed(rows) {
  const seen = new Map();
  return rows.map((r) => {
    const k = `${r.word}\t${r.reading}`;
    seen.set(k, (seen.get(k) ?? 0) + 1);
    return [`${k}#${seen.get(k)}`, r];
  });
}

/** The last run's file as rows, or null. */
function lastRun() {
  if (!fs.existsSync(OUT)) return null;
  const rows = fs
    .readFileSync(OUT, 'utf8')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [word, reading, example = ''] = line.split('\t');
      return { word, reading, example };
    });
  return new Map(keyed(rows).map(([k, r]) => [k, r.example]));
}

(hasDictionary ? it : it.skip)('prints the card example of the lesson and N5 words', async () => {
  mockDb = createNodeDatabase();
  const lesson = require('../services/db/lesson');
  const grammar = require('../services/db/grammar');
  const writing = require('../services/db/writing');
  const queries = require('../services/db/queries');
  const { breakDownTexts } = require('../services/db/breakdown');
  const { getCardExample } = require('../services/db/cardExample');
  const { rankSentences } = require('../services/db/examples');
  const { getLearnerView } = require('../services/db/examples');
  const { hasWord, hurdleList, lookupWordIds } = require('../utils/exampleRanking');

  await grammar.updateGrammarSettings({ lesson: LESSON });
  const literals = new Set();
  for (let n = 1; n <= LESSON; n += 1) for (const k of await lesson.getLessonKanjiLiterals(n)) literals.add(k);
  const started = await queries.getKanjiSummaries([...literals]);
  for (const k of started) await writing.setLeitnerStatus(k.id, 2);

  const ids = new Set();
  for (let n = 1; n <= LESSONS; n += 1) for (const id of (await lesson.getLessonWordsForList(n)).wordIds) ids.add(id);
  for (const { id } of await mockDb.getAllAsync('SELECT id FROM words WHERE vocab_jlpt = 5')) ids.add(id);
  const words = await mockDb.getAllAsync(
    'SELECT id, word, reading FROM words WHERE id IN (SELECT value FROM json_each(?)) ORDER BY id',
    JSON.stringify([...ids]),
  );

  /** The hurdles of a line for a card of word `id`, named, as the ranking counts them for this learner. */
  async function hurdles(pieces, id) {
    return hurdleList(pieces, await getLearnerView(lookupWordIds(pieces, id)), id);
  }

  const rows = [];
  let withExample = 0;
  let hurdleSum = 0;
  let absent = 0;
  for (const w of words) {
    const sentences = await queries.getSentencesForWord(w.id);
    const example = sentences.length > 0 ? await getCardExample(sentences, w.id, DAY) : null;
    rows.push({ word: w.word, reading: w.reading, id: w.id, example: example?.sentence.japanese ?? '' });
    if (!example) continue;
    withExample += 1;
    hurdleSum += (await hurdles(example.pieces, w.id)).length;
    if (!hasWord(example.pieces, w.id)) absent += 1;
  }

  for (const text of (process.env.WORDS ?? '').split(',').filter(Boolean)) {
    for (const w of words.filter((x) => x.word === text || x.reading === text)) {
      const { ranked } = await rankSentences(await queries.getSentencesForWord(w.id), { wordId: w.id });
      const out = [`${w.word} ${w.reading}`];
      for (const r of ranked) out.push(`  ${r.japanese}  q${r.quality ?? 0}  [${(await hurdles(r.pieces, w.id)).join(', ')}]`);
      console.log(out.join('\n'));
    }
  }

  rows.sort((a, b) => (a.word < b.word ? -1 : a.word > b.word ? 1 : a.reading < b.reading ? -1 : a.reading > b.reading ? 1 : a.id - b.id));
  const mean = (sum, n) => (n > 0 ? (sum / n).toFixed(3) : '-');
  const summary = [
    `examples:eval: ${rows.length} words, ${withExample} with an example, mean hurdles ${mean(hurdleSum, withExample)}, ${absent} without the word in the breakdown (lesson ${LESSON}, ${started.length} kanji started)`,
  ];
  const last = lastRun();
  if (last) {
    const current = keyed(rows);
    const changed = current.filter(([k, r]) => last.has(k) && last.get(k) !== r.example).length;
    const before = current.flatMap(([k, r]) => (last.get(k) ? [{ text: last.get(k), id: r.id }] : []));
    const broken = await breakDownTexts(before.map((b) => b.text));
    let lastSum = 0;
    let lastAbsent = 0;
    for (let i = 0; i < before.length; i += 1) {
      lastSum += (await hurdles(broken[i].pieces, before[i].id)).length;
      if (!hasWord(broken[i].pieces, before[i].id)) lastAbsent += 1;
    }
    summary.push(`last run: ${changed} examples changed; counted now, its examples' mean hurdles ${mean(lastSum, before.length)}, ${lastAbsent} without the word`);
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, rows.map((r) => `${r.word}\t${r.reading}\t${r.example}`).join('\n') + '\n');
  console.log(`${summary.join('\n')}\n→ ${OUT}`);
});
