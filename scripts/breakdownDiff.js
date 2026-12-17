#!/usr/bin/env node
/**
 * How the sentence breakdown of real lines changed between two snapshots (scripts/breakdownSnapshot.js).
 * It reports; it does not judge, and exits non-zero only on malformed input.
 *
 * Checking a dictionary rebuild by its effect on the breakdown:
 *   1. npm run breakdown:snapshot -- before.json      (with the current assets/dict.db)
 *   2. npm run db:build                               (rebuild assets/dict.db)
 *      npm run breakdown:snapshot -- after.json
 *   3. npm run breakdown:diff -- before.json after.json
 *
 * Snapshot format 1: { format, every, offset, variants: { base: Line[], hybrid?: Line[] } } where a Line is
 * { ja, pieces: [{ t: text, k: kind, id?, w?: headword, r?: reading, s?: steps, g?: grammar }] }. The older throwaway
 * dumps (an array of "text|kind|id:steps ..." strings) are read too, without readings.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const HELP = `Usage: npm run breakdown:diff -- <before.json> <after.json>

Prints how the breakdown of the sampled real lines changed: lines changed, pieces changed by kind (word chosen
differently, reading differently, inflection read differently, split differently, newly unread, newly read), and sample
before -> after lines. Exits non-zero only when an input is missing or malformed.

Checking a dictionary rebuild:
  1. npm run breakdown:snapshot -- before.json
  2. npm run db:build, then npm run breakdown:snapshot -- after.json
  3. npm run breakdown:diff -- before.json after.json`;

const GROUPS = [
  ['word', 'word chosen differently'],
  ['reading', 'reading differently'],
  ['inflection', 'inflection read differently'],
  ['split', 'split differently'],
  ['unread', 'newly unread'],
  ['read', 'newly read'],
];
const SAMPLES = 15;

function legacyLine(text) {
  const pieces = text.split(/ (?=[^ |]+\|(?:word|grammar|punctuation|unknown)\|)/).map((raw) => {
    const [t, k, rest = ''] = raw.split('|');
    const piece = { t, k };
    if (k === 'word') {
      const colon = rest.indexOf(':');
      piece.id = Number(rest.slice(0, colon));
      piece.s = rest.slice(colon + 1).trim();
    } else if (k === 'grammar') piece.g = rest;
    return piece;
  });
  // The sentence is rebuilt from the pieces, so it may lack spaces: not compared with a newer snapshot's.
  return { ja: pieces.map((p) => p.t).join(''), pieces, approx: true };
}

/** Variants of a parsed snapshot as { name: Line[] }; throws an Error naming the problem when it is malformed. */
function readVariants(data) {
  if (Array.isArray(data)) return { base: data.map((l) => (typeof l === 'string' ? legacyLine(l) : l)) };
  if (!data || typeof data !== 'object' || !data.variants || typeof data.variants !== 'object') {
    throw new Error('not a breakdown snapshot (no "variants")');
  }
  return data.variants;
}

function validate(name, lines) {
  if (!Array.isArray(lines)) throw new Error(`variant "${name}" is not a list of lines`);
  lines.forEach((line, i) => {
    if (!line || typeof line.ja !== 'string' || !Array.isArray(line.pieces)
      || line.pieces.some((p) => !p || typeof p.t !== 'string' || typeof p.k !== 'string')) {
      throw new Error(`variant "${name}" line ${i} is malformed`);
    }
  });
}

const same = (a, b) => a === undefined || b === undefined || a === b;

/** The changes of one line: [{ group, before: Piece[], after: Piece[] }], walking the two piece lists by offset. */
function diffLine(before, after) {
  const changes = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    const a = before[i];
    const b = after[j];
    if (a && b && a.t === b.t) {
      i += 1;
      j += 1;
      const change = comparePiece(a, b);
      if (change) changes.push({ group: change, before: [a], after: [b] });
      continue;
    }
    // Different spans: collect pieces on each side until both reach the same offset.
    const bs = [];
    const as = [];
    let x = 0;
    let y = 0;
    do {
      if (x <= y && i < before.length) {
        x += before[i].t.length;
        bs.push(before[i]);
        i += 1;
      } else if (j < after.length) {
        y += after[j].t.length;
        as.push(after[j]);
        j += 1;
      } else {
        x = y;
      }
    } while (x !== y);
    const unread = (ps) => ps.every((p) => p.k === 'unknown');
    let group = 'split';
    if (unread(bs) && !unread(as)) group = 'read';
    else if (unread(as) && !unread(bs)) group = 'unread';
    changes.push({ group, before: bs, after: as });
  }
  return changes;
}

/** The group a same-span piece changed in, or null when it did not change. */
function comparePiece(a, b) {
  if (a.k !== b.k) {
    if (a.k === 'unknown') return 'read';
    if (b.k === 'unknown') return 'unread';
    return 'word';
  }
  if (a.k === 'grammar') return same(a.g, b.g) ? null : 'word';
  if (a.k !== 'word') return null;
  if (!same(a.r, b.r)) return 'reading';
  if (!same(a.id, b.id)) return 'word';
  return same(a.s, b.s) ? null : 'inflection';
}

function render(pieces) {
  return pieces
    .map((p) => {
      if (p.k === 'word') return `${p.t}=${p.w ?? p.id}${p.r ? `/${p.r}` : ''}${p.s ? `[${p.s}]` : ''}`;
      if (p.k === 'grammar') return `${p.t}:${p.g ?? ''}`;
      return p.k === 'unknown' ? `${p.t}?` : p.t;
    })
    .join(' ');
}

/** Compares two parsed snapshots; throws an Error on malformed input or snapshots of different samples. */
function diffSnapshots(beforeData, afterData) {
  const before = readVariants(beforeData);
  const after = readVariants(afterData);
  const names = Object.keys(before).filter((n) => n in after);
  if (names.length === 0) throw new Error('the snapshots have no variant in common');
  const variants = names.map((name) => {
    validate(name, before[name]);
    validate(name, after[name]);
    if (before[name].length !== after[name].length) {
      throw new Error(`variant "${name}": ${before[name].length} lines before, ${after[name].length} after (different samples)`);
    }
    const counts = Object.fromEntries(GROUPS.map(([g]) => [g, 0]));
    const changed = [];
    before[name].forEach((line, n) => {
      const other = after[name][n];
      if (line.ja !== other.ja && !line.approx && !other.approx) throw new Error(`variant "${name}" line ${n}: different sentences (different samples)`);
      const changes = diffLine(line.pieces, other.pieces);
      if (changes.length === 0) return;
      for (const c of changes) counts[c.group] += 1;
      changed.push({ ja: line.ja, before: line.pieces, after: other.pieces });
    });
    const step = Math.max(1, changed.length / SAMPLES);
    const samples = changed.length === 0
      ? []
      : Array.from({ length: Math.min(SAMPLES, changed.length) }, (_, k) => changed[Math.floor(k * step)]);
    return { name, lines: before[name].length, changedLines: changed.length, counts, samples };
  });
  return { variants };
}

function format(result) {
  const out = [];
  for (const v of result.variants) {
    out.push(`== ${v.name}: ${v.changedLines} of ${v.lines} lines changed`);
    for (const [g, label] of GROUPS) out.push(`  ${String(v.counts[g]).padStart(6)}  ${label}`);
    if (v.samples.length) out.push(`  samples (${v.samples.length} of ${v.changedLines}):`);
    for (const s of v.samples) {
      out.push(`  ${s.ja}`, `    before: ${render(s.before)}`, `    after:  ${render(s.after)}`);
    }
  }
  return out.join('\n');
}

function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(HELP);
    return 0;
  }
  if (argv.length !== 2) {
    console.error(HELP);
    return 1;
  }
  try {
    const [b, a] = argv.map((file) => JSON.parse(fs.readFileSync(path.resolve(file), 'utf8').replace(/\r\n/g, '\n')));
    console.log(format(diffSnapshots(b, a)));
    return 0;
  } catch (e) {
    console.error(`breakdown:diff: ${e.message}`);
    return 1;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { diffSnapshots, diffLine, format, HELP };
