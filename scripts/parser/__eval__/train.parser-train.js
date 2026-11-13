/**
 * `npm run parser:train`: trains the phrase splitter and the attacher of utils/parse/dependency.ts on UD Japanese-GSD
 * (docs/breakdown.md 6.6) and writes .etl-cache/parser/structure.json, which `npm run parser:build` packs into morph.db.
 *
 * Features come from OUR analyser run on the text (utils/parse/lattice.ts), so training matches runtime. Train on the
 * GSD train split, report on dev; `FINAL=1` reports on test too (look at it once, never tune on it). `EPOCHS` (8),
 * `PRUNE` (smallest |weight| kept, 0.02). Averaged perceptrons, a seeded shuffle: the same run gives the same weights.
 * Reports phrase F1, the attacher alone (gold phrases given) and both together (an arc counts when its two phrases and
 * the head match). Arcs pointing left in UD are turned around first (scripts/parser/gsd.js).
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { analyse } = require('../../../utils/parse/lattice');
const { allArcFeatures, attachGraph, attachPhrases, bestHeadFinalTree, splitFeatures, splitIntoPhrases } = require('../../../utils/parse/dependency');
const { openMorphDictionary } = require('../nodeDictionary');
const { readGsd, usablePhrases, DIR } = require('../gsd');

const EPOCHS = Number(process.env.EPOCHS ?? 8);
const PRUNE = Number(process.env.PRUNE ?? 0.02);
// ORACLE=static (default, what ships) trains on the gold states only; dynamic follows the model's own answers after WARM
// epochs and learns the cheapest answer at each state it gets to. Measured on dev it gained 0.1 points (docs/breakdown.md 6.6).
const ORACLE = process.env.ORACLE ?? 'static';
const WARM = Number(process.env.WARM ?? 2);
// ATTACHER=graph trains the graph attacher instead (every arc scored, the best head-final tree decoded exactly; a
// structured perceptron), docs/breakdown.md 6.6. Its weights are written with `attacher: 'graph'`.
const ATTACHER = process.env.ATTACHER ?? 'shift-reduce';
// The graph attacher writes to its own file unless OUT says otherwise, so a trial never replaces the shipped weights.
const OUT = process.env.OUT ?? path.join(DIR, ATTACHER === 'graph' ? 'structure-graph.json' : 'structure.json');
// EVAL_ONLY=1: no training, report the weights in OUT on SPLITS (comma separated, dev by default; pud is UD Japanese-PUD, evaluation only).
const EVAL_ONLY = Boolean(process.env.EVAL_ONLY);
const SPLITS = (process.env.SPLITS ?? 'dev').split(',');
// NO_LEMMA=1: train and score without the attacher's lemma features (a headroom check for word classes, docs/breakdown.md 6.6).
const NO_LEMMA = Boolean(process.env.NO_LEMMA);
const LEMMA_FEATURES = ['t.hl=', 'k.hl=', 't.fl=', 'k.fl=', 'tend,khl=', 'thl,tend,khl=', 'thl,khl='];
const keepFeatures = (features) => (NO_LEMMA ? features.filter((f) => !LEMMA_FEATURES.some((p) => f.startsWith(p))) : features);
const SCRATCH = path.join(DIR, 'unidic-2.1.2.sqlite');
const haveData = fs.existsSync(SCRATCH) && fs.existsSync(path.join(DIR, 'ja_gsd-ud-train.conllu'));

/** A small seeded generator, so a run is reproducible. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled(items, random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** An averaged perceptron over string features. */
class Perceptron {
  constructor() {
    this.w = new Map();
    this.u = new Map();
    this.count = 1;
  }
  score(features) {
    let sum = 0;
    for (const f of features) sum += this.w.get(f) ?? 0;
    return sum;
  }
  /** One example: `positive` is the right answer. */
  learn(features, positive) {
    if (this.score(features) > 0 !== positive) {
      const delta = positive ? 1 : -1;
      for (const f of features) {
        this.w.set(f, (this.w.get(f) ?? 0) + delta);
        this.u.set(f, (this.u.get(f) ?? 0) + this.count * delta);
      }
    }
    this.count += 1;
  }
  averaged() {
    const out = new Map();
    for (const [f, w] of this.w) out.set(f, w - (this.u.get(f) ?? 0) / this.count);
    return out;
  }
}

/**
 * A sentence ready to train on: its morphemes, which of them start a gold phrase, and (when it can be used for the
 * attacher) the gold head of each phrase.
 */
function prepare(sentence, dict) {
  const gold = usablePhrases(sentence);
  const morphemes = analyse(gold.text, dict);
  const goldStarts = gold.phrases.map((p) => p.start);
  const starts = [];
  let g = 0;
  morphemes.forEach((m, i) => {
    const end = m.start + m.surface.length;
    let boundary = i === 0;
    while (g < goldStarts.length && goldStarts[g] < end) {
      if (goldStarts[g] >= m.start) boundary = true;
      g += 1;
    }
    if (boundary) starts.push(i);
  });
  const aligned = starts.length === gold.phrases.length && !gold.problem;
  return { text: gold.text, morphemes, starts, gold: gold.phrases, heads: aligned ? gold.phrases.map((p) => p.head) : null, snapped: starts.length !== gold.phrases.length };
}

/**
 * The graph attacher's averaged structured perceptron. Each sentence's arc features are turned into integer ids once
 * (`arcs[i][k - i - 1]`); an epoch decodes every sentence with the current weights and, for each phrase whose head is
 * wrong, adds the gold arc's features and takes away the predicted arc's.
 */
class GraphPerceptron {
  constructor(sentences) {
    this.ids = new Map();
    this.sentences = sentences.map((s) => ({
      heads: s.heads,
      arcs: allArcFeatures(s.morphemes, s.starts).map((row) => row.map((features) => Int32Array.from(keepFeatures(features), (f) => this.id(f)))),
    }));
    this.w = new Float64Array(this.ids.size);
    this.u = new Float64Array(this.ids.size);
    this.count = 1;
  }
  id(feature) {
    let id = this.ids.get(feature);
    if (id === undefined) {
      id = this.ids.size;
      this.ids.set(feature, id);
    }
    return id;
  }
  sum(ids) {
    let s = 0;
    for (const f of ids) s += this.w[f];
    return s;
  }
  add(ids, delta) {
    for (const f of ids) {
      this.w[f] += delta;
      this.u[f] += this.count * delta;
    }
  }
  epoch(random) {
    for (const s of shuffled(this.sentences, random)) {
      const n = s.heads.length;
      const predicted = bestHeadFinalTree(n, (i, k) => this.sum(s.arcs[i][k - i - 1]));
      for (let i = 0; i < n - 1; i += 1) {
        const gold = s.heads[i];
        if (gold <= i || predicted[i] === gold) continue;
        this.add(s.arcs[i][gold - i - 1], 1);
        this.add(s.arcs[i][predicted[i] - i - 1], -1);
      }
      this.count += 1;
    }
  }
  averaged() {
    const out = new Map();
    for (const [f, id] of this.ids) {
      const w = this.w[id] - this.u[id] / this.count;
      if (w !== 0) out.set(f, w);
    }
    return out;
  }
}

const pct = (a, b) => (b === 0 ? 0 : Math.round((1000 * a) / b) / 10);

const FUNCTION_POS = new Set(['助詞', '助動詞', '補助記号', '空白']);
/** The lemma of the morpheme that carries a phrase's meaning (the last that is not a particle, auxiliary or punctuation). */
function headLemma(m, phrase) {
  let h = phrase.last;
  while (h > phrase.first && FUNCTION_POS.has(m[h].pos[0])) h -= 1;
  return m[h].lemma;
}

/** Runs the attacher the weights are for over phrases starting at `starts`. */
function runAttacher(m, starts, weights) {
  const sum = (features) => {
    let s = 0;
    for (const f of keepFeatures(features)) s += weights.attach.get(f) ?? 0;
    return s;
  };
  if (weights.attacher === 'graph') return attachGraph(m, starts, sum);
  return attachPhrases(m, starts, ({ features }) => sum(features) > 0);
}

function evaluate(sentences, weights, label, counts) {
  const model = { split: weights.split, attach: weights.attach };
  let ms = 0;
  let goldStarts = 0;
  let ourStarts = 0;
  let rightStarts = 0;
  let arcs = 0;
  let rightGoldPhrases = 0;
  let rightEnd = 0;
  let endArcs = 0;
  const wrong = { all: 0, rare: 0, arcsRare: 0 };
  const rare = (lemma) => (counts?.get(lemma) ?? 0) < 5;
  for (const s of sentences) {
    const m = s.morphemes;
    const ours = new Set(splitIntoPhrases(m, model));
    for (const i of s.starts) if (ours.has(i)) rightStarts += 1;
    goldStarts += s.starts.length;
    ourStarts += ours.size;
    if (!s.heads) continue;
    // The attacher alone, on the gold phrases.
    const phrases = runAttacher(m, s.starts, weights);
    phrases.forEach((p, k) => {
      if (s.heads[k] < 0) return;
      arcs += 1;
      // An arc is "rare" when the dependent's or the gold head's lemma was seen under 5 times in train.
      const isRare = counts && (rare(headLemma(m, p)) || rare(headLemma(m, phrases[s.heads[k]])));
      if (isRare) wrong.arcsRare += 1;
      if (p.head === s.heads[k]) rightGoldPhrases += 1;
      else {
        wrong.all += 1;
        if (isRare) wrong.rare += 1;
      }
    });
    // Both together: the phrases we found, an arc is right when the dependent and the head are gold phrases and the arc is gold.
    const t0 = performance.now();
    const found = runAttacher(m, [...ours].sort((a, b) => a - b), weights);
    ms += performance.now() - t0;
    const goldSpan = new Map(s.gold.map((p, k) => [`${p.start}-${p.end}`, k]));
    found.forEach((p) => {
      const k = goldSpan.get(`${p.start}-${p.end}`);
      if (k === undefined || s.heads[k] < 0 || p.head < 0) return;
      const h = found[p.head];
      if (goldSpan.get(`${h.start}-${h.end}`) === s.heads[k]) rightEnd += 1;
    });
    endArcs += s.heads.filter((h) => h >= 0).length;
  }
  const precision = rightStarts / ourStarts;
  const recall = rightStarts / goldStarts;
  console.log(
    [
      `${label}: ${sentences.length} sentences`,
      `  phrase starts: precision ${pct(rightStarts, ourStarts)}%, recall ${pct(rightStarts, goldStarts)}%, F1 ${Math.round(2000 * precision * recall / (precision + recall)) / 10}%`,
      `  attachment with the gold phrases (the attacher alone): ${pct(rightGoldPhrases, arcs)}% of ${arcs} arcs (${rightGoldPhrases} right)`,
      `  attachment end to end (phrases and arc both right): ${pct(rightEnd, endArcs)}% of ${endArcs} arcs (${rightEnd} right)`,
      `  attacher time: ${(ms / Math.max(1, sentences.filter((x) => x.heads).length)).toFixed(3)} ms a sentence (${weights.attacher ?? 'shift-reduce'})`,
      ...(counts ? [`  wrong arcs (gold phrases) with a lemma seen under 5 times in train (dependent or gold head): ${wrong.rare} of ${wrong.all}; such arcs are ${wrong.arcsRare} of ${arcs}, wrong ${pct(wrong.rare, wrong.arcsRare)}%, the others wrong ${pct(wrong.all - wrong.rare, arcs - wrong.arcsRare)}%`] : []),
    ].join('\n'),
  );
}

(haveData ? describe : describe.skip)('train the phrase parser', () => {
  it('trains on GSD train, reports on dev', () => {
    const dict = openMorphDictionary('2.1.2');
    const load = (split) => readGsd(split).map((s) => prepare(s, dict));
    const started = Date.now();
    const train = load('train');
    const dev = load('dev');
    console.log(`analysed ${train.length} + ${dev.length} sentences in ${Math.round((Date.now() - started) / 1000)} s; ` +
      `${train.filter((s) => s.snapped).length} train sentences where our morphemes merge two gold phrases, ` +
      `${train.filter((s) => !s.heads).length} left out of the attacher (crossing arcs or merged phrases)`);

    const counts = new Map();
    for (const s of train) for (const m of s.morphemes) counts.set(m.lemma, (counts.get(m.lemma) ?? 0) + 1);
    if (EVAL_ONLY) {
      const trained = JSON.parse(fs.readFileSync(OUT, 'utf8'));
      const weights = { split: new Map(trained.split), attach: new Map(trained.attach), attacher: trained.attacher };
      for (const name of SPLITS) evaluate(name === 'dev' ? dev : load(name), weights, `${name} with ${path.relative(process.cwd(), OUT)}`, counts);
      dict.close();
      return;
    }
    const split = new Perceptron();
    const attach = ATTACHER === 'graph' ? new GraphPerceptron(train.filter((t) => t.heads)) : new Perceptron();
    const random = seeded(20261109);
    for (let epoch = 1; epoch <= EPOCHS; epoch += 1) {
      for (const s of shuffled(train, random)) {
        const starts = new Set(s.starts);
        for (let i = 1; i < s.morphemes.length; i += 1) split.learn(splitFeatures(s.morphemes, i), starts.has(i));
      }
      if (ATTACHER === 'graph') {
        attach.epoch(random);
        const weights = { split: split.averaged(), attach: attach.averaged(), attacher: 'graph' };
        if (epoch === EPOCHS || process.env.EACH) evaluate(dev, weights, `epoch ${epoch}, dev`, counts);
        continue;
      }
      for (const s of shuffled(train.filter((t) => t.heads), random)) {
        attachPhrases(s.morphemes, s.starts, ({ features: all, waiting, current }) => {
          let features = all;
          const head = s.heads[waiting];
          features = keepFeatures(features);
          if (ORACLE === 'static') {
            const right = head === current;
            attach.learn(features, right);
            return right;
          }
          // The answer that costs the fewest gold arcs: attach when the head is the phrase just read, wait when it is
          // still ahead, and attach when it has been passed (the arc is lost either way, and waiting would bury the
          // phrases below that still need this one).
          const best = head <= current;
          const predicted = attach.score(features) > 0;
          attach.learn(features, best);
          return epoch > WARM ? predicted : best;
        });
      }
      const weights = { split: split.averaged(), attach: attach.averaged() };
      if (epoch === EPOCHS || process.env.EACH) evaluate(dev, weights, `epoch ${epoch}, dev`, counts);
    }

    const attacher = ATTACHER === 'graph' ? 'graph' : undefined;
    const weights = { split: split.averaged(), attach: attach.averaged(), attacher };
    if (process.env.FINAL) evaluate(load('test'), weights, 'test');
    const keep = (map) => [...map].filter(([, w]) => Math.abs(w) >= PRUNE).map(([f, w]) => [f, Math.round(w * 1000) / 1000]);
    const pruned = { split: keep(weights.split), attach: keep(weights.attach), ...(attacher ? { attacher } : {}) };
    fs.writeFileSync(OUT, JSON.stringify(pruned));
    console.log(
      `kept ${pruned.split.length} of ${weights.split.size} splitter and ${pruned.attach.length} of ${weights.attach.size} attacher weights ` +
        `-> ${path.relative(process.cwd(), OUT)} (${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB)`,
    );
    // The pruned weights are what ships: report them too.
    evaluate(dev, { split: new Map(pruned.split), attach: new Map(pruned.attach), attacher }, 'pruned, dev', counts);
    dict.close();
  }, 3600000);
});
