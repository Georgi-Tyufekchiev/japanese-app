/** @jest-environment node */
/**
 * Measures how many words of the hand-checked beginner lines a song line gets wrong (cut, reading, meaning), and how many
 * of those a Reels quiz would grade. Not a pass/fail test. Run:
 *   npx jest --testMatch "**\/__eval__/beginnerLines.measure.js"
 * PROBE_SET=beginnerLinesHeldOut takes the lines no rule may be tuned on; PROBE_OUT=<file> writes there, not to the console.
 */
const { createNodeDatabase } = require('../__testSupport__/nodeDatabase');
const { readLines, judge } = require('../__testSupport__/beginnerLines');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('../../lrclib', () => ({ ...jest.requireActual('../../lrclib'), getSongLyrics: jest.fn() }));
it('measures the beginner lines', async () => {
  mockDb = createNodeDatabase();
  const { getSongLyrics } = require('../../lrclib');
  const songImport = require('../songImport');
  const { asksMeaning } = require('../../../utils/reelsFeed');
  const lines = readLines(process.env.PROBE_SET || 'beginnerLines');
  const lrc = lines.map((l, i) => `[${String(Math.floor(i * 4 / 60)).padStart(2, '0')}:${String((i * 4) % 60).padStart(2, '0')}.00]${l.text}`).join('\n');
  getSongLyrics.mockResolvedValue({ id: 1, title: 'x', artist: 'y', durationSec: lines.length * 4 + 10, synced: lrc, plain: null });
  const song = await songImport.loadReelSong(await songImport.importSong(1, new Date(2026, 11, 22)));
  const out = []; const n = { words: 0, cut: 0, reading: 0, meaning: 0, wrong: 0, graded: 0, askable: 0, uncertain: 0 };
  for (const line of lines) {
    const pieces = song.lines.find((l) => l.text === line.text)?.pieces;
    if (!pieces) { out.push('NO LINE ' + line.text); continue; }
    for (const word of line.words) {
      n.words++;
      const { wrong, piece } = judge(line, word, pieces);
      const asks = piece && piece.kind === 'word' && asksMeaning(piece);
      if (asks) n.askable++; if (piece?.uncertain) n.uncertain++;
      if (!wrong) continue;
      n[wrong]++; n.wrong++; if (asks) n.graded++;
      out.push(`${asks ? 'GRADED ' : piece?.uncertain ? 'doubt  ' : '       '}${wrong.padEnd(8)}${word.text}  → ${piece ? `${piece.surface}[${piece.reading ?? ''}] ${piece.gloss}` : '-'}   | ${line.text}  «${pieces.map((p) => p.surface).join('/')}»`);
    }
  }
  const report = `${JSON.stringify(n)}\n${out.join('\n')}\n`;
  if (process.env.PROBE_OUT) require('fs').writeFileSync(process.env.PROBE_OUT, report);
  else process.stdout.write(report);
}, 120000);
