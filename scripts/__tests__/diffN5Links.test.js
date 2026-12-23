'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { diffReports } = require('../diffN5Links');

const finding = (overrides = {}) => ({
  reason: 'link-sense', wordId: 1100, sentenceId: 10, surface: 'かぎ', status: 'open', ...overrides,
});

describe('diffN5Links', () => {
  it('reports newly introduced high risk links, preserving uncertain candidates for review', () => {
    const old = { findings: [finding()] };
    const current = { findings: [
      finding(),
      finding({ sentenceId: 11, status: 'open' }),
      finding({ reason: 'link-kanji-foreign', sentenceId: 12, status: 'open' }),
      finding({ reason: 'n5-register', sentenceId: 13 }),
      finding({ sentenceId: 14, status: 'fine' }),
      finding({ sentenceId: 15, reason: 'reviewed-wrong', status: 'wrong' }),
      finding({ reason: 'link-read-otherwise', sentenceId: 16 }),
    ] };
    expect(diffReports(old, current).map(({ reason, sentenceId }) => [reason, sentenceId])).toEqual([
      ['link-kanji-foreign', 12], ['link-read-otherwise', 16], ['link-sense', 11], ['reviewed-wrong', 15],
    ]);
  });

  it('matches on reason, word, sentence and surface, so a changed replacement example is reported', () => {
    expect(diffReports({ findings: [finding()] }, { findings: [finding({ surface: '鍵' })] })).toHaveLength(1);
    expect(diffReports({ findings: [finding()] }, { findings: [finding({ wordId: 1200 })] })).toHaveLength(1);
    // A reviewed valid variant is fine even when it replaces an earlier example.
    expect(diffReports({ findings: [finding()] }, { findings: [finding({ sentenceId: 11, status: 'fine' })] })).toEqual([]);
  });

  it('runs as a small JSON CLI', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diff-n5-links-'));
    try {
      const before = path.join(dir, 'before.json');
      const after = path.join(dir, 'after.json');
      fs.writeFileSync(before, JSON.stringify({ findings: [] }));
      fs.writeFileSync(after, JSON.stringify({ findings: [finding()] }));
      const script = path.resolve(__dirname, '../diffN5Links.js');
      const result = spawnSync(process.execPath, [script, before, after], { encoding: 'utf8' });
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout).newHighRiskLinks).toEqual([finding()]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
