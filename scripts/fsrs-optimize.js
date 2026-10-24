#!/usr/bin/env node
/**
 * Optimizes FSRS parameters from a KanjiApp backup, separately for writing reviews and for flashcards,
 * with the official FSRS optimizer (fsrs-rs, as in Anki). Writes a parameters file to load in the app
 * (Review settings → FSRS parameters → Load). See docs/fsrs-optimization.md.
 *
 *   npm run fsrs:optimize -- <backup.json> [--out fsrs-parameters.json] [--force]
 *
 * --force optimizes even below the recommended number of reviews.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { historiesFromBackup, trainingItems, reviewCount } = require('./fsrs/history');

/** Below this many reviews the defaults (fitted on millions of reviews) are usually as good or better. */
const MIN_REVIEWS = 400;

function parseArgs(argv) {
  const args = { backup: null, out: null, force: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out') args.out = argv[++i];
    else if (argv[i] === '--force') args.force = true;
    else if (!args.backup) args.backup = argv[i];
  }
  return args;
}

async function optimize(binding, label, histories, force) {
  const reviews = reviewCount(histories);
  const items = trainingItems(histories);
  console.log(`${label}: ${reviews} reviews of ${histories.length} items, ${items.length} training examples.`);
  if (reviews < MIN_REVIEWS && !force) {
    console.log(`  Skipped: fewer than ${MIN_REVIEWS} reviews; the defaults are better for now (--force to try anyway).`);
    return null;
  }
  if (items.length === 0) {
    console.log('  Skipped: no item has been reviewed on two different days yet.');
    return null;
  }
  const trainSet = items.map(
    (steps) => new binding.FSRSBindingItem(steps.map((s) => new binding.FSRSBindingReview(s.rating, s.deltaT))),
  );
  let lastShown = -1;
  const parameters = await binding.computeParameters(trainSet, {
    enableShortTerm: false,
    progress: (current, total) => {
      const percent = total ? Math.floor((current / total) * 10) * 10 : 0;
      if (percent !== lastShown) {
        lastShown = percent;
        process.stdout.write(`  ${percent}%\r`);
      }
    },
  });
  console.log(`  Optimized: [${parameters.map((p) => p.toFixed(4)).join(', ')}]`);
  return { parameters, optimizedAt: new Date().toISOString(), reviews };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.backup) {
    console.error('Usage: npm run fsrs:optimize -- <backup.json> [--out fsrs-parameters.json] [--force]');
    process.exit(1);
  }
  const backup = JSON.parse(fs.readFileSync(path.resolve(args.backup), 'utf8'));
  const { writing, flashcards } = historiesFromBackup(backup);
  const binding = require('@open-spaced-repetition/binding');

  const result = {
    format: 'kanjiapp-fsrs-parameters',
    version: 1,
    createdAt: new Date().toISOString(),
    backupExportedAt: backup.exportedAt ?? null,
    writing: await optimize(binding, 'Writing reviews', writing, args.force),
    flashcards: await optimize(binding, 'Flashcards', flashcards, args.force),
  };
  if (!result.writing && !result.flashcards) {
    console.log('\nNothing to save yet. Keep reviewing and run this again later.');
    return;
  }
  const out = path.resolve(args.out ?? path.join(path.dirname(path.resolve(args.backup)), 'fsrs-parameters.json'));
  fs.writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`\nSaved ${out}\nCopy it to the iPhone (iCloud Drive or AirDrop) and load it in Review settings → FSRS parameters.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
