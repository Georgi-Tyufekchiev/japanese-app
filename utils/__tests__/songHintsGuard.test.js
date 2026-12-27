/**
 * The PC's English is display only (services/db/songHints.ts): who may read it is a short list, and anything that grades,
 * saves, sends or shows on a widget is not on it. A new reader has to be added here, with that in mind.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const ALLOWED = [
  'components/songs/FindTranslations.tsx',
  'components/songs/TranslationPanel.tsx',
  'components/songs/reels/reelsBoot.ts',
  'services/db/lineStamps.ts',
  'services/db/songPatternLines.ts',
  'services/db/songs.ts',
  'services/songRequests.ts',
  'services/songReviewData.ts', // Local comparison. Provider calls require separate consent in services/explain.ts.
];
const NEVER = /gaps|dailyLines|savedLine|songGlosses|backup|sync|widget/i;

function sources(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return ['node_modules', '__tests__', '.output', '.wxt'].includes(entry.name) ? [] : sources(file);
    return /\.(?:ts|tsx|js)$/.test(entry.name) ? [file] : [];
  });
}

const importsHints = (file) =>
  [...fs.readFileSync(path.join(ROOT, file), 'utf8').matchAll(/(?:from|import|require\()\s*\(?['"]([^'"]*\/songHints)['"]/g)].some(([, to]) => {
    const target = to.startsWith('@/') ? to.slice(2) : path.posix.join(path.posix.dirname(file), to);
    return target === 'services/db/songHints';
  });

describe('who reads the PC English', () => {
  const found = ['app', 'components', 'hooks', 'services', 'utils', 'modules', 'targets', 'reader/src', 'reader/entrypoints']
    .filter((dir) => fs.existsSync(path.join(ROOT, dir)))
    .flatMap(sources)
    .filter(importsHints)
    .sort();

  it('only the files on the list', () => {
    expect(found).toEqual(ALLOWED);
  });

  it('none of them grades, saves, sends or shows on a widget', () => {
    expect(ALLOWED.filter((file) => NEVER.test(file))).toEqual([]);
  });
});
