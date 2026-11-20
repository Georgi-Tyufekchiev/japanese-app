'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const { bunzip2, untar } = require('./bzip2');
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

/**
 * The EDRDG export of Tatoeba's Japanese index (the B lines) is pinned: `usage`, `word_bigrams` and the held-out
 * sample of `breakdown:eval` are counted over it, and EDRDG keeps no old versions (docs/tatoeba.md 4). Copy of
 * 21 October 2026; the 14 November copy has the same ids in the same order and 128 changed B lines. A refresh that
 * downloads another file keeps the pinned one and saves the new one beside it as `examples.utf.gz.latest`.
 * Moving the pin is a decision: rebuild, then re-baseline `breakdown:eval`.
 */
const TANAKA_SHA256 = 'c1283036f130e0459bcc3df7ff245d09dc789210671dfd5bd07b549069ed37a9';

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const sha256File = (file) => sha256(fs.readFileSync(file));

const SOURCES = [
  { key: 'kanjidic2', file: 'kanjidic2.xml.gz', resolve: fixed('http://www.edrdg.org/kanjidic/kanjidic2.xml.gz', 'latest') },
  { key: 'kanjivg', file: 'kanjivg.xml.gz', resolve: () => latestGithubAsset('KanjiVG/kanjivg', /^kanjivg-\d+\.xml\.gz$/) },
  { key: 'jmdict', file: 'JMdict_e.gz', resolve: fixed('http://ftp.edrdg.org/pub/Nihongo/JMdict_e.gz', 'latest') },
  {
    key: 'jmdictFurigana',
    file: 'JmdictFurigana.txt',
    resolve: () => latestGithubAsset('Doublevil/JmdictFurigana', /^JmdictFurigana\.txt$/),
  },
  {
    key: 'tanaka',
    file: 'examples.utf.gz',
    resolve: fixed('http://ftp.edrdg.org/pub/Nihongo/examples.utf.gz', 'latest'),
    pin: TANAKA_SHA256,
  },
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
      if (source.pin && sha256File(target) !== source.pin) {
        console.warn(`  WARNING     ${source.file} is not the pinned copy (SHA-256 differs from the pin in etl/sources.js)`);
      }
      versions[source.key] ??= `unknown (downloaded ${fs.statSync(target).mtime.toISOString().slice(0, 10)})`;
      continue;
    }
    const { url, version } = await source.resolve();
    console.log(`  downloading ${source.file} (${version})`);
    const body = Buffer.from(await (await fetchOk(url, source.timeoutMs)).arrayBuffer());
    if (source.pin) {
      const sameAsPin = sha256(body) === source.pin;
      if (!sameAsPin && fs.existsSync(target) && sha256File(target) === source.pin) {
        fs.writeFileSync(`${target}.latest`, body);
        console.warn(
          `  WARNING     the new ${source.file} differs from the pinned copy: kept the pin, saved the download as ${source.file}.latest`,
        );
        continue;
      }
      if (!sameAsPin) console.warn(`  WARNING     the downloaded ${source.file} is not the pinned copy (SHA-256 differs from the pin)`);
    }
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

/**
 * The Tatoeba exports (docs/tatoeba.md 2), cached in `<cacheDir>/tatoeba/`. Their versions live in that folder's own
 * versions.json, not in the one of `ensureSources`, so adding them leaves dict.db's `meta` as it was until the store
 * reads them (T3). A version is the export's Last-Modified date. The audio list is not used (a licence per recording).
 */
const TATOEBA_BASE = 'https://downloads.tatoeba.org/exports/';
const TATOEBA_SOURCES = [
  { key: 'sentences', file: 'jpn_sentences_detailed.tsv.bz2', url: 'per_language/jpn/jpn_sentences_detailed.tsv.bz2' },
  { key: 'english', file: 'eng_sentences.tsv.bz2', url: 'per_language/eng/eng_sentences.tsv.bz2' },
  { key: 'links', file: 'jpn-eng_links.tsv.bz2', url: 'per_language/jpn/jpn-eng_links.tsv.bz2' },
  { key: 'indices', file: 'jpn_indices.tar.bz2', url: 'jpn_indices.tar.bz2', entry: 'jpn_indices.csv' },
  { key: 'tags', file: 'jpn_tags.tsv.bz2', url: 'per_language/jpn/jpn_tags.tsv.bz2' },
  { key: 'skills', file: 'jpn_user_languages.tsv.bz2', url: 'per_language/jpn/jpn_user_languages.tsv.bz2' },
  { key: 'base', file: 'jpn_sentences_base.tsv.bz2', url: 'per_language/jpn/jpn_sentences_base.tsv.bz2' },
  // All languages, 99 MB, no per-language file: parsed as a stream (readReviews), never read whole.
  { key: 'reviews', file: 'users_sentences.csv', url: 'users_sentences.csv' },
];

/** Downloads missing Tatoeba exports (or all, with refresh) and returns { key: "YYYY-MM-DD (downloaded date)" }. */
async function ensureTatoebaSources(cacheDir, refresh) {
  const dir = path.join(cacheDir, 'tatoeba');
  fs.mkdirSync(dir, { recursive: true });
  const versionsFile = path.join(dir, 'versions.json');
  const versions = fs.existsSync(versionsFile) ? JSON.parse(fs.readFileSync(versionsFile, 'utf8')) : {};
  for (const source of TATOEBA_SOURCES) {
    const target = path.join(dir, source.file);
    if (!refresh && fs.existsSync(target)) {
      console.log(`  cached      tatoeba/${source.file}`);
      // The exports keep their Last-Modified date as the file date when they were fetched with it; say so, not more.
      versions[source.key] ??= `unknown (file dated ${fs.statSync(target).mtime.toISOString().slice(0, 10)})`;
      continue;
    }
    const response = await fetchOk(TATOEBA_BASE + source.url);
    const modified = response.headers.get('last-modified');
    const date = modified ? new Date(modified).toISOString().slice(0, 10) : 'unknown';
    console.log(`  downloading tatoeba/${source.file} (${date})`);
    await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(`${target}.part`));
    fs.renameSync(`${target}.part`, target);
    versions[source.key] = `${date} (downloaded ${new Date().toISOString().slice(0, 10)})`;
    fs.writeFileSync(versionsFile, `${JSON.stringify(versions, null, 2)}
`);
  }
  return versions;
}

/** The cached file of a Tatoeba export (for the streamed `reviews`). */
function tatoebaFile(cacheDir, key) {
  const source = TATOEBA_SOURCES.find((s) => s.key === key);
  if (!source) throw new Error(`Unknown Tatoeba export: ${key}`);
  return path.join(cacheDir, 'tatoeba', source.file);
}

/** The decompressed, line-end-normalised text of a Tatoeba export (not `reviews`, which is streamed). */
function readTatoebaText(cacheDir, key) {
  const source = TATOEBA_SOURCES.find((s) => s.key === key);
  if (!source || !source.file.endsWith('.bz2')) throw new Error(`Not a compressed Tatoeba export: ${key}`);
  const data = bunzip2(fs.readFileSync(tatoebaFile(cacheDir, key)));
  if (!source.entry) return normalizeText(data.toString('utf8'));
  const entry = untar(data)[source.entry];
  if (!entry) throw new Error(`${source.file} has no ${source.entry}`);
  return normalizeText(entry.toString('utf8'));
}

module.exports = {
  ensureSources,
  ensureTatoebaSources,
  fetchOk,
  readSource,
  readTatoebaText,
  sha256File,
  tatoebaFile,
  TANAKA_SHA256,
  TATOEBA_SOURCES,
};
