'use strict';
/**
 * `npm run parser:fetch [-- --only=2.1.2|3.1.1|gsd]`: downloads the parser's sources into .etl-cache/parser/
 * (UniDic 2.1.2 source + 3.1.1 full, UD Japanese-GSD) and extracts the UniDic zips. Kept apart from
 * scripts/etl/sources.js on purpose so `npm run db:build` never pulls gigabytes. docs/breakdown.md 6.3.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { fetchOk } = require('../etl/sources');

const DIR = path.resolve(__dirname, '../../.etl-cache/parser');
const GSD = 'https://raw.githubusercontent.com/UniversalDependencies/UD_Japanese-GSD/master/ja_gsd-ud-';
const SOURCES = [
  { key: '2.1.2', file: 'unidic-mecab-2.1.2_src.zip', url: 'https://clrd.ninjal.ac.jp/unidic_archive/cwj/2.1.2/unidic-mecab-2.1.2_src.zip', extract: 'unidic-2.1.2' },
  { key: '3.1.1', file: 'unidic-cwj-3.1.1-full.zip', url: 'https://clrd.ninjal.ac.jp/unidic_archive/cwj/3.1.1/unidic-cwj-3.1.1-full.zip', extract: 'unidic-3.1.1' },
  ...['train', 'dev', 'test'].map((s) => ({ key: 'gsd', file: `ja_gsd-ud-${s}.conllu`, url: `${GSD}${s}.conllu` })),
];
// Windows' own bsdtar reads zip; Git Bash's GNU tar does not (elsewhere `unzip` is used).
const TAR = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\Windows', 'System32', 'tar.exe') : 'tar';

async function download(url, target) {
  const response = await fetchOk(url);
  await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(`${target}.part`));
  fs.renameSync(`${target}.part`, target);
}

function extract(zip, into) {
  if (fs.existsSync(into) && fs.readdirSync(into).length > 0) return console.log(`  extracted   ${path.basename(into)}`);
  fs.mkdirSync(into, { recursive: true });
  // GNU tar (Linux, the release workflow) cannot read zip either, so `unzip` there.
  const result =
    process.platform === 'win32'
      ? spawnSync(TAR, ['-xf', zip, '-C', into], { stdio: 'inherit' })
      : spawnSync('unzip', ['-q', '-o', zip, '-d', into], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`tar failed on ${zip}`);
}

async function main() {
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
  fs.mkdirSync(DIR, { recursive: true });
  const versionsFile = path.join(DIR, 'versions.json');
  const versions = fs.existsSync(versionsFile) ? JSON.parse(fs.readFileSync(versionsFile, 'utf8')) : {};
  for (const source of SOURCES) {
    if (only && only !== source.key) continue;
    const target = path.join(DIR, source.file);
    if (fs.existsSync(target)) console.log(`  cached      ${source.file}`);
    else {
      console.log(`  downloading ${source.file}`);
      await download(source.url, target);
      versions[source.file] = `downloaded ${new Date().toISOString().slice(0, 10)}`;
      fs.writeFileSync(versionsFile, `${JSON.stringify(versions, null, 2)}\n`);
    }
    if (source.extract) extract(target, path.join(DIR, source.extract));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
