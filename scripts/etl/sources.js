'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const { normalizeText } = require('./text');

async function fetchOk(url, timeoutMs) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'kanjiapp-etl' },
    signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
  });
  if (!response.ok) throw new Error(`GET ${url} -> HTTP ${response.status}`);
  return response;
}

async function latestGithubAsset(repo, namePattern) {
  const release = await (await fetchOk(`https://api.github.com/repos/${repo}/releases/latest`)).json();
  const asset = release.assets.find((a) => namePattern.test(a.name));
  if (!asset) throw new Error(`No asset matching ${namePattern} in ${repo} release ${release.tag_name}`);
  return { url: asset.browser_download_url, version: release.tag_name };
}

const fixed = (url, version) => async () => ({ url, version });

/**
 * Jonathan Waller's JLPT vocabulary lists (word levels, Creative Commons BY), from the Wayback Machine because
 * tanos.co.uk no longer resolves: the raw page (`id_`) of one snapshot each, the version being its timestamp.
 * The archive is slow, so these get a long timeout.
 */
const ARCHIVE_TIMEOUT_MS = 300_000;
const tanosList = (level, snapshot) => ({
  key: `tanosN${level}`,
  file: `tanos-n${level}.html`,
  timeoutMs: ARCHIVE_TIMEOUT_MS,
  resolve: fixed(`https://web.archive.org/web/${snapshot}id_/http://www.tanos.co.uk/jlpt/jlpt${level}/vocab/`, snapshot),
});

const SOURCES = [
  { key: 'kanjidic2', file: 'kanjidic2.xml.gz', resolve: fixed('http://www.edrdg.org/kanjidic/kanjidic2.xml.gz', 'latest') },
  { key: 'kanjivg', file: 'kanjivg.xml.gz', resolve: () => latestGithubAsset('KanjiVG/kanjivg', /^kanjivg-\d+\.xml\.gz$/) },
  { key: 'jmdict', file: 'JMdict_e.gz', resolve: fixed('http://ftp.edrdg.org/pub/Nihongo/JMdict_e.gz', 'latest') },
  {
    key: 'jmdictFurigana',
    file: 'JmdictFurigana.txt',
    resolve: () => latestGithubAsset('Doublevil/JmdictFurigana', /^JmdictFurigana\.txt$/),
  },
  { key: 'tanaka', file: 'examples.utf.gz', resolve: fixed('http://ftp.edrdg.org/pub/Nihongo/examples.utf.gz', 'latest') },
  {
    key: 'unicodeData',
    file: 'UnicodeData.txt',
    resolve: fixed('https://www.unicode.org/Public/UCD/latest/ucd/UnicodeData.txt', 'latest'),
  },
  {
    key: 'kanjiData',
    file: 'kanji-data.json',
    resolve: fixed('https://raw.githubusercontent.com/davidluzgouveia/kanji-data/master/kanji.json', 'master'),
  },
  {
    key: 'wordnetJa',
    file: 'wnja.xml',
    resolve: fixed('https://github.com/bond-lab/wnja/releases/download/v2.0/wnja-2.0.xml', 'v2.0'),
  },
  {
    key: 'kanjium',
    file: 'kanjium-accents.txt',
    resolve: fixed('https://raw.githubusercontent.com/mifunetoshiro/kanjium/master/data/source_files/raw/accents.txt', 'master'),
  },
  {
    key: 'cili',
    file: 'cili.ttl',
    resolve: fixed('https://raw.githubusercontent.com/globalwordnet/cili/master/ili.ttl', 'master'),
  },
  tanosList(5, '20200728231522'),
  tanosList(4, '20200629172633'),
  tanosList(3, '20200629172607'),
  tanosList(2, '20200629172602'),
  tanosList(1, '20200218172500'),
];

/** Downloads missing sources into cacheDir and returns { key: "version (downloaded date)" }. */
async function ensureSources(cacheDir, refresh) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const versionsFile = path.join(cacheDir, 'versions.json');
  const versions = fs.existsSync(versionsFile) ? JSON.parse(fs.readFileSync(versionsFile, 'utf8')) : {};
  for (const source of SOURCES) {
    const target = path.join(cacheDir, source.file);
    if (!refresh && fs.existsSync(target)) {
      console.log(`  cached      ${source.file}`);
      versions[source.key] ??= `unknown (downloaded ${fs.statSync(target).mtime.toISOString().slice(0, 10)})`;
      continue;
    }
    const { url, version } = await source.resolve();
    console.log(`  downloading ${source.file} (${version})`);
    const body = Buffer.from(await (await fetchOk(url, source.timeoutMs)).arrayBuffer());
    fs.writeFileSync(`${target}.part`, body);
    fs.renameSync(`${target}.part`, target);
    versions[source.key] = `${version} (downloaded ${new Date().toISOString().slice(0, 10)})`;
    fs.writeFileSync(versionsFile, `${JSON.stringify(versions, null, 2)}\n`);
  }
  return versions;
}

function readSource(cacheDir, file) {
  const raw = fs.readFileSync(path.join(cacheDir, file));
  return normalizeText((file.endsWith('.gz') ? zlib.gunzipSync(raw) : raw).toString('utf8'));
}

module.exports = { ensureSources, readSource, fetchOk };
