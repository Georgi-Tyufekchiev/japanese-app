#!/usr/bin/env node
'use strict';

const fs = require('node:fs');

// Sentence-link checks that can indicate a wrong example or a misleading word boundary.
const HIGH_RISK = new Set(['link-surface-missing', 'link-kanji-foreign', 'link-sense', 'link-inside-word', 'link-read-otherwise', 'reviewed-wrong']);
const key = (f) => JSON.stringify([f.reason, f.wordId, f.sentenceId, f.surface]);

function parseReport(file) {
  const report = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!report || !Array.isArray(report.findings)) throw new Error(`${file}: expected audit report with findings`);
  return report;
}

function diffReports(previous, current) {
  if (!previous || !Array.isArray(previous.findings) || !current || !Array.isArray(current.findings)) {
    throw new Error('expected audit reports with findings arrays');
  }
  const oldKeys = new Set(previous.findings.map(key));
  return current.findings
    .filter((f) => HIGH_RISK.has(f.reason) && f.status !== 'fine' && !oldKeys.has(key(f)))
    .sort((a, b) => a.reason.localeCompare(b.reason) || a.wordId - b.wordId || a.sentenceId - b.sentenceId || (a.surface ?? '').localeCompare(b.surface ?? '', 'ja'));
}

function main(argv) {
  if (argv.length !== 2) throw new Error('usage: node scripts/diffN5Links.js <previous-audit.json> <current-audit.json>');
  const added = diffReports(parseReport(argv[0]), parseReport(argv[1]));
  console.log(JSON.stringify({ newHighRiskLinks: added }, null, 2));
  return 0;
}

if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (error) { console.error(`diffN5Links: ${error.message}`); process.exitCode = 2; }
}

module.exports = { diffReports };
