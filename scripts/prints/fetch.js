#!/usr/bin/env node
/**
 * Fetches the journey's postcards (docs/journey.md 6): one print per station of each road Tama walks, into
 * assets/prints/<road>/:
 *
 *   NN.jpg         one print per station, 800 px wide
 *   sources.json   where each print comes from and its licence
 *
 * and assets/prints/index.ts, the road -> station -> image map the app requires (phone only).
 *
 * Each road is a config in scripts/prints/roads/<road>.js (the Commons category and, per station, its NDL id or file
 * title); ROADS lists them in journey order, as utils/roads.ts does. Prints are fetched through Wikimedia Commons,
 * which mirrors the museums' public-domain scans with licence metadata.
 *
 * Downloads are cached in .etl-cache/prints/<road>/.
 * Usage: npm run prints:fetch [-- <road> …] [-- --refresh] [-- --index-only]
 *   --refresh     re-download instead of using the cache
 *   --index-only  only rewrite assets/prints/index.ts from the prints already there
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..', '..');
const CACHE = path.join(ROOT, '.etl-cache', 'prints');
const OUT = path.join(ROOT, 'assets', 'prints');
const API = 'https://commons.wikimedia.org/w/api.php';
const USER_AGENT = 'KanjiApp-prints/1.0 (personal learning app; prints fetched once)';
const WIDTH = 800;
const QUALITY = 72;

/** The roads, in journey order (as ROADS in utils/roads.ts). */
const ROADS = ['tokaido'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pad2 = (n) => String(n).padStart(2, '0');

/** Commons limits request rates: pause between requests and wait out a 429 (its Retry-After, else growing). */
async function politeFetch(url) {
  for (let attempt = 0; ; attempt += 1) {
    await sleep(1200);
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (res.status !== 429 || attempt >= 5) {
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return res;
    }
    const wait = Number(res.headers.get('retry-after')) || 10 * (attempt + 1);
    console.log(`  rate limited, waiting ${wait} s`);
    await sleep(wait * 1000);
  }
}

async function api(params) {
  const res = await politeFetch(`${API}?${new URLSearchParams({ format: 'json', ...params })}`);
  return res.json();
}

async function categoryFiles(category) {
  const titles = [];
  let cont;
  do {
    const j = await api({ action: 'query', list: 'categorymembers', cmtitle: category, cmlimit: '500', ...(cont ? { cmcontinue: cont } : {}) });
    titles.push(...j.query.categorymembers.map((m) => m.title));
    cont = j.continue?.cmcontinue;
  } while (cont);
  return titles;
}

async function imageInfo(title) {
  const j = await api({ action: 'query', titles: title, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960' });
  const page = Object.values(j.query.pages)[0];
  const info = page.imageinfo?.[0];
  if (!info) throw new Error(`No image info for ${title}`);
  const meta = info.extmetadata ?? {};
  const plain = (v) => (v ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  return {
    thumb: info.thumburl,
    page: info.descriptionurl,
    licence: plain(meta.LicenseShortName?.value),
    credit: plain(meta.Credit?.value).slice(0, 200),
  };
}

async function download(url, file, refresh) {
  if (!refresh && fs.existsSync(file)) return fs.readFileSync(file);
  const res = await politeFetch(url);
  const bytes = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(file, bytes);
  return bytes;
}

async function fetchRoad(id, refresh) {
  const road = require(`./roads/${id}.js`);
  const cache = path.join(CACHE, id);
  const out = path.join(OUT, id);
  fs.mkdirSync(cache, { recursive: true });
  fs.mkdirSync(out, { recursive: true });

  const files = await categoryFiles(road.category);
  const ndlIds = road.stations.filter(([source]) => typeof source === 'number').map(([source]) => source);
  if (new Set(ndlIds).size !== ndlIds.length) throw new Error(`${id}: an NDL id is used twice`);

  const sources = [];
  let total = 0;
  for (const [index, [source, check]] of road.stations.entries()) {
    const title = typeof source === 'number' ? files.find((t) => t.startsWith(`File:NDL-DC ${source}-`)) : source;
    if (!title) throw new Error(`${id} ${index}: no Commons file for NDL ${source}`);
    if (!title.includes(check)) throw new Error(`${id} ${index}: ${title} does not mention ${check}`);
    const info = await imageInfo(title);
    const original = await download(info.thumb, path.join(cache, `${pad2(index)}.jpg`), refresh);
    const file = path.join(out, `${pad2(index)}.jpg`);
    await sharp(original).resize({ width: WIDTH }).jpeg({ quality: QUALITY, mozjpeg: true }).toFile(file);
    const size = fs.statSync(file).size;
    total += size;
    sources.push({
      station: index,
      file: title.replace(/^File:/, ''),
      page: info.page,
      source: typeof source === 'number' ? `${road.ndlSource} ${source}` : road.otherSources[source],
      licence: info.licence,
      credit: info.credit,
    });
    console.log(`${id} ${pad2(index)}  ${(size / 1024).toFixed(0).padStart(4)} KB  ${info.licence}  ${title.slice(5, 70)}`);
  }
  fs.writeFileSync(path.join(out, 'sources.json'), `${JSON.stringify(sources, null, 2)}\n`);
  console.log(`${id}: ${road.stations.length} prints, ${(total / 1024 / 1024).toFixed(1)} MB\n`);
}

/** assets/prints/index.ts: every road's prints and sources, for the roads whose prints are there. */
function writeIndex() {
  const roads = ROADS.filter((id) => fs.existsSync(path.join(OUT, id, 'sources.json')));
  const imports = roads.map((id) => `import ${id}Sources from './${id}/sources.json';`).join('\n');
  const prints = roads
    .map((id) => {
      const count = JSON.parse(fs.readFileSync(path.join(OUT, id, 'sources.json'), 'utf8')).length;
      const requires = Array.from({ length: count }, (_, i) => `    require('./${id}/${pad2(i)}.jpg'),`).join('\n');
      return `  ${id}: [\n${requires}\n  ],`;
    })
    .join('\n');
  fs.writeFileSync(
    path.join(OUT, 'index.ts'),
    `// Generated by scripts/prints/fetch.js: do not edit. One print per station of each road (utils/roads.ts);\n` +
      `// sources and licences in <road>/sources.json.\n` +
      `import type { ImageSourcePropType } from 'react-native';\n\n` +
      `import type { RoadId } from '@/utils/roads';\n\n` +
      `${imports}\n\n` +
      `export interface PrintSource {\n  station: number;\n  file: string;\n  page: string;\n  source: string;\n  licence: string;\n  credit: string;\n}\n\n` +
      `export const PRINTS: Record<RoadId, ImageSourcePropType[]> = {\n${prints}\n};\n\n` +
      `export const PRINT_SOURCES: Record<RoadId, PrintSource[]> = {\n${roads.map((id) => `  ${id}: ${id}Sources,`).join('\n')}\n};\n`,
  );
  console.log(`assets/prints/index.ts: ${roads.join(', ')}`);
}

async function main() {
  const args = process.argv.slice(2);
  const refresh = args.includes('--refresh');
  const named = args.filter((a) => !a.startsWith('--'));
  for (const id of named) if (!ROADS.includes(id)) throw new Error(`Unknown road ${id} (roads: ${ROADS.join(', ')})`);
  if (!args.includes('--index-only')) {
    for (const id of named.length > 0 ? named : ROADS) await fetchRoad(id, refresh);
  }
  writeIndex();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
