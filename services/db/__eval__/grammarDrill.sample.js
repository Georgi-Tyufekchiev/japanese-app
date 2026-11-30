/**
 * Run through `npm run grammar:drill-eval` (scripts/grammar-drill-eval.js): sample items of the lesson grammar drill
 * per lesson, from the pool (assets/grammar-drill-pool.json) and the real rules (utils/grammarDrill.ts), for the learner
 * to judge (docs/grammar-drill.md, Verification); anything they flag joins grammarDrill.integration.test.js's fixture.
 * A lesson's vocabulary is what its lesson pages show, as the session will take it: the course preset's words and the
 * learner's notes' words (from the notes export in .private/, when it is there), lessons 1..N; then with the JLPT
 * augmentation (`vocab_jlpt` 5 up to lesson 25, 4 or 5 after). Needs the built dict.db. Not part of `npm test`.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const ROOT = path.resolve(__dirname, '../../..');
const options = JSON.parse(process.env.GRAMMAR_DRILL_EVAL || '{}');
const NOTES = path.join(ROOT, '.private/lesson-notes/kanjiapp-lesson-notes.json');

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('grammar drill eval', () => {
  const { getLessonWordsForList } = require('../lesson');
  const { breakDownTexts } = require('../breakdown');
  const { readGrammarDrillPool } = require('../grammarDrillPool');
  const { createRandom } = require('../../../utils/daily/seed');
  const drill = require('../../../utils/grammarDrill');
  const { getPattern } = require('../../../utils/grammarPatterns');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  /** The learner's notes words into lesson_notes, as a partial backup's merge puts them. */
  async function loadNotes(file) {
    const { lessonNotes } = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const n of lessonNotes) {
      await mockDb.runAsync(
        `INSERT INTO lesson_notes (preset, lesson, key, kind, position, word_id, text, example, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        n.preset, n.lesson, n.key, n.kind, n.position, n.wordId ?? null, n.text, n.example ?? null, n.updatedAt,
      );
    }
    return lessonNotes.length;
  }

  /** Where a point's blank lies in the text. */
  function blanked(text, pieces, point) {
    const first = pieces[point.index];
    const last = pieces[point.index + (point.count ?? 1) - 1];
    return `${text.slice(0, first.start)}＿＿${text.slice(last.start + last.text.length)}`;
  }

  const patternOf = (point) => (point.kind === 'particle' ? point.patternId : drill.formPattern(point.form));

  /** A point's choices at lesson `upTo` with the pool's evidence, or null (dropped). */
  function choicesOf(point, entry, pieces, upTo, rng) {
    if (point.kind === 'form') return drill.buildFormChoices(point, upTo, rng);
    const evidence = entry.e.find((e) => e[0] === point.index && e[1] === point.answer);
    if (!evidence) return null;
    const attested = new Set(evidence.slice(2));
    return drill.buildParticleChoices({ answer: point.answer, upTo, rng, attested: (p) => attested.has(p), nounAfter: drill.followedByNoun(pieces, point.index) });
  }

  it('prints sample items per lesson', async () => {
    const poolFile = path.resolve(ROOT, options.pool || 'assets/grammar-drill-pool.json');
    const out = path.resolve(ROOT, options.out || '.etl-cache/grammar-drill-eval.txt');
    const lessons = options.lessons || [4, 8, 12, 20];
    const perLesson = options.samples || 16;
    const pool = readGrammarDrillPool(JSON.parse(fs.readFileSync(poolFile, 'utf8')));
    const lines = [];
    const say = (line = '') => lines.push(line);

    const notesFile = options.notes || (fs.existsSync(NOTES) ? NOTES : null);
    const notes = notesFile ? await loadNotes(notesFile) : 0;
    say(`Grammar drill eval: pool ${path.relative(ROOT, poolFile)} (${pool.entries.length} sentences, dict ${pool.dictVersion})`);
    say(notesFile ? `Lesson words: the course preset + the learner's notes (${notes} rows, lessons 1-12)` : 'Lesson words: the course preset only (no notes export in .private/)');
    say('Columns: sentences after the lesson-words filter / with the JLPT augmentation; items = points with 3-4 choices.');

    const english = new Map();
    const breakdowns = new Map();
    async function piecesOf(entries) {
      const missing = entries.filter((e) => !breakdowns.has(e.id));
      for (let at = 0; at < missing.length; at += 300) {
        const batch = missing.slice(at, at + 300);
        const rows = await mockDb.getAllAsync(
          'SELECT id, japanese, english FROM sentences WHERE id IN (SELECT value FROM json_each(?))',
          JSON.stringify(batch.map((e) => e.id)),
        );
        const byId = new Map(rows.map((r) => [r.id, r]));
        const made = await breakDownTexts(batch.map((e) => byId.get(e.id).japanese));
        batch.forEach((e, i) => {
          breakdowns.set(e.id, { text: byId.get(e.id).japanese, pieces: made[i].pieces });
          english.set(e.id, byId.get(e.id).english);
        });
      }
    }

    const vocabulary = new Set();
    let lessonDone = 0;
    for (const lesson of lessons) {
      for (; lessonDone < lesson; lessonDone += 1) for (const id of (await getLessonWordsForList(lessonDone + 1)).wordIds) vocabulary.add(id);
      const levels = lesson <= 25 ? [5] : [4, 5];
      const jlpt = new Set(
        (await mockDb.getAllAsync('SELECT id FROM words WHERE vocab_jlpt IN (SELECT value FROM json_each(?))', JSON.stringify(levels))).map((r) => r.id),
      );
      const taught = pool.entries.filter((e) => e.m <= lesson);
      const own = taught.filter((e) => e.w.every((w) => vocabulary.has(w)));
      const augmented = taught.filter((e) => e.w.every((w) => vocabulary.has(w) || jlpt.has(w)));
      await piecesOf(augmented);

      const rng = createRandom(lesson * 7919);
      const ownIds = new Set(own.map((e) => e.id));
      const byPattern = new Map();
      const drillable = [];
      for (const entry of augmented) {
        const { pieces } = breakdowns.get(entry.id);
        const items = drill
          .drillPoints(pieces, lesson, english.get(entry.id))
          .map((point) => ({ point, choices: choicesOf(point, entry, pieces, lesson, rng) }))
          .filter((item) => item.choices !== null);
        if (items.length === 0) continue;
        drillable.push({ entry, items });
        for (const { point } of items) {
          const id = patternOf(point);
          const counts = byPattern.get(id) ?? { own: 0, all: 0 };
          counts.all += 1;
          if (ownIds.has(entry.id)) counts.own += 1;
          byPattern.set(id, counts);
        }
      }
      const drillableOwn = drillable.filter((d) => ownIds.has(d.entry.id)).length;

      say();
      say(`══ Lesson ${lesson} ══ vocabulary ${vocabulary.size} lesson words (+${jlpt.size} JLPT N${levels.join('/N')} words)`);
      say(`sentences: ${own.length} lesson words / ${augmented.length} with the augmentation (pool, patterns ≤ L${lesson}: ${taught.length})`);
      say(`drillable sentences: ${drillableOwn} lesson words / ${drillable.length} with the augmentation`);
      say('items by pattern (lesson words / with the augmentation):');
      const rows = [...byPattern.entries()].sort((a, b) => (getPattern(a[0])?.mnn ?? 99) - (getPattern(b[0])?.mnn ?? 99) || b[1].all - a[1].all);
      for (const [id, c] of rows) say(`  L${String(getPattern(id)?.mnn ?? '?').padEnd(3)}${id.padEnd(20)}${String(c.own).padStart(5)} / ${c.all}`);

      say('samples:');
      const pickFrom = (list, count) => rng.shuffle(list).slice(0, count);
      const samples = [
        ...pickFrom(drillable.filter((d) => ownIds.has(d.entry.id)), Math.ceil(perLesson / 2)).map((d) => ({ ...d, source: 'lesson words' })),
        ...pickFrom(drillable.filter((d) => !ownIds.has(d.entry.id)), perLesson).map((d) => ({ ...d, source: '+JLPT' })),
      ].slice(0, perLesson);
      for (const { entry, items, source } of samples) {
        const { text, pieces } = breakdowns.get(entry.id);
        const { point, choices } = items[Math.floor(rng.next() * items.length)];
        const hint = point.kind === 'form' ? ` (${point.hint.written})` : '';
        say(`  ${blanked(text, pieces, point)}${hint}`);
        say(`      ${choices.choices.join(' / ')}   answer: ${choices.answer}   [${patternOf(point)}${point.kind === 'form' ? ` ${point.form}` : ''}; ${source}; #${entry.id}]`);
        say(`      "${english.get(entry.id)}"`);
      }
    }
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, `${lines.join('\n')}\n`);
    process.stdout.write(`${lines.filter((l) => /^(══|sentences|drillable)/.test(l)).join('\n')}\n→ ${out}\n`);
  }, 3600000);
});
