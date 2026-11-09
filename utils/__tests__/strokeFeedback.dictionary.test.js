/**
 * Stroke feedback over every kanji in the built dictionary, with simulated imperfect handwriting:
 * correct writing must (almost) never be flagged, while reversed and swapped strokes mostly are.
 * Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');

const { analyseStrokes } = require('../strokeFeedback');
const { samplePath } = require('../strokeLabels');

const DICT_PATH = path.resolve(__dirname, '../../assets/dict.db');
const describeIfBuilt = fs.existsSync(DICT_PATH) ? describe : describe.skip;

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/**
 * Handwriting style: max rotation (radians, ±), skew, fraction trimmed off each stroke end, and how far
 * each stroke may be displaced on its own (viewBox units).
 */
const NEAT = { angle: 0.07, skew: 0.075, trim: 0.15, strokeOffset: 6 };
const SLOPPY = { angle: 0.14, skew: 0.15, trim: 0.3, strokeOffset: 14 };

/** Plausible handwriting of the reference: smaller, shifted, tilted, skewed, trimmed and jittery. */
function handwrite(paths, style, rand) {
  const scale = 0.55 + rand() * 0.45;
  const angle = (rand() - 0.5) * 2 * style.angle;
  const skew = (rand() - 0.5) * 2 * style.skew;
  const dx = (rand() - 0.5) * 30;
  const dy = (rand() - 0.5) * 30;
  return paths.map((d) => {
    const points = samplePath(d);
    const start = Math.floor(points.length * rand() * style.trim);
    const end = points.length - Math.floor(points.length * rand() * style.trim);
    const ox = (rand() - 0.5) * style.strokeOffset;
    const oy = (rand() - 0.5) * style.strokeOffset;
    return points.slice(start, Math.max(start + 2, end)).map(([x, y]) => {
      const cx = x - 54.5;
      const cy = y - 54.5;
      const rx = cx * Math.cos(angle) - cy * Math.sin(angle) + cy * skew;
      const ry = cx * Math.sin(angle) + cy * Math.cos(angle);
      return [54.5 + rx * scale + dx + ox + (rand() - 0.5) * 2, 54.5 + ry * scale + dy + oy + (rand() - 0.5) * 2];
    });
  });
}

function measure(style) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(DICT_PATH, { readOnly: true, timeout: 10000 });
  const rows = db.prepare('SELECT stroke_paths FROM kanji').all();
  db.close();
  const rand = seeded(42);
  let falseAlarms = 0;
  let reversedCaught = 0;
  let swapCaught = 0;
  let swaps = 0;
  for (const row of rows) {
    const paths = JSON.parse(row.stroke_paths);
    const drawing = handwrite(paths, style, rand);
    const feedback = analyseStrokes(drawing, paths);
    if (feedback.issues.length > 0 || feedback.orderLooksDifferent) falseAlarms += 1;

    const lengths = paths.map((d) => samplePath(d).length);
    const longest = lengths.indexOf(Math.max(...lengths));
    const reversed = drawing.map((s, i) => (i === longest ? [...s].reverse() : s));
    if (analyseStrokes(reversed, paths).issues.some((i) => i.kind === 'reversed' && i.reference === longest)) {
      reversedCaught += 1;
    }
    if (paths.length >= 2) {
      swaps += 1;
      const swapped = analyseStrokes([drawing[1], drawing[0], ...drawing.slice(2)], paths);
      if (swapped.issues.some((i) => i.kind === 'order') || swapped.orderLooksDifferent) swapCaught += 1;
    }
  }
  return {
    falseAlarmRate: falseAlarms / rows.length,
    reversedDetection: reversedCaught / rows.length,
    swapDetection: swapCaught / swaps,
  };
}

describeIfBuilt('stroke feedback across the dictionary', () => {
  it('stays quiet for neat handwriting and catches clear mistakes', () => {
    const rates = measure(NEAT);
    expect(rates.falseAlarmRate).toBeLessThan(0.005);
    expect(rates.reversedDetection).toBeGreaterThan(0.9);
    expect(rates.swapDetection).toBeGreaterThan(0.75);
  });

  it('rarely complains about sloppy but correct handwriting', () => {
    expect(measure(SLOPPY).falseAlarmRate).toBeLessThan(0.03);
  });
});
