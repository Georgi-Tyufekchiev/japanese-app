#!/usr/bin/env node
/**
 * Fetches Hiroshige's Fifty-three Stations of the Tōkaidō (Hōeidō edition, 1833–34) for the garden's postcards
 * (docs/garden.md 6), into assets/prints/:
 *
 *   NN.jpg         one print per station, 00 日本橋 … 54 京都, 800 px wide
 *   sources.json   where each print comes from and its licence
 *   index.ts       the station number -> image map the app requires (phone only)
 *
 * Sources, both public domain: the National Diet Library's set (NDL Digital Collections, 54 sheets) and the Met's
 * 原 Hara (CC0), fetched through Wikimedia Commons, which mirrors both with licence metadata. Stations are matched by
 * NDL id, never by the file title: two NDL files on Commons are titled 吉田, and 1309881 is really 御油.
 *
 * Downloads are cached in .etl-cache/prints/. Usage: npm run prints:fetch [-- --refresh]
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
const CATEGORY = 'Category:The Fifty-three Stations of the Tōkaidō (Hoeidō Edition) original prints-variants';
const WIDTH = 800;
const QUALITY = 72;

/**
 * Station number -> NDL id (or the Met file for 原), with the name the file title is checked against. The NDL titles
 * use older spellings, so `check` is the spelling in the title.
 */
const STATIONS = [
  [1309914, '日本橋'],
  [1309862, '品川'],
  [1309887, '川崎'],
  [1309883, '神奈川'],
  [1309872, '保土ケ谷'],
  [1309894, '戸塚'],
  [1309892, '藤沢'],
  [1309895, '平塚'],
  [1309893, '大礒'],
  [1309890, '小田原'],
  [1309898, '箱根'],
  [1309897, '三島'],
  [1309896, '沼津'],
  ['File:東海道五十三次之内 原 朝の富士-Hara; Asa no Fuji MET DP122187.jpg', '原'],
  [1309891, '吉原'],
  [1309876, '蒲原'],
  [1309899, '由井'],
  [1309902, '興津'],
  [1309901, '江尻'],
  [1309900, '府中'],
  [1309875, '鞠子'],
  [1309861, '岡部'],
  [1309907, '藤枝'],
  [1309905, '嶋田'],
  [1309908, '金谷'],
  [1309906, '日坂'],
  [1309904, '掛川'],
  [1309909, '袋井'],
  [1309910, '見附'],
  [1309903, '浜松'],
  [1309874, '舞坂'],
  [1309878, '荒井'],
  [1309865, '白須賀'],
  [1309880, '二川'],
  [1309866, '吉田'],
  // Titled 吉田 on Commons, but its cartouche reads 御油 (women stopping travellers).
  [1309881, '吉田'],
  [1309867, '赤阪'],
  [1309879, '藤川'],
  [1309911, '岡崎'],
  [1309877, '池鯉鮒'],
  [1309868, '鳴海'],
  [1309873, '宮'],
  [1309863, '桑名'],
  [1309885, '四日市'],
  [1309864, '石薬師'],
  [1309884, '庄野'],
  [1309913, '亀山'],
  [1309882, '関'],
  [1309869, '阪之下'],
  [1309886, '土山'],
  [1309870, '水口'],
  [1309889, '石部'],
  [1309871, '草津'],
  [1309888, '大津'],
  [1309912, '京師'],
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

async function categoryFiles() {
  const titles = [];
  let cont;
  do {
    const j = await api({ action: 'query', list: 'categorymembers', cmtitle: CATEGORY, cmlimit: '500', ...(cont ? { cmcontinue: cont } : {}) });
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

async function main() {
  const refresh = process.argv.includes('--refresh');
  fs.mkdirSync(CACHE, { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });

  const files = await categoryFiles();
  const ndlIds = STATIONS.filter(([source]) => typeof source === 'number').map(([source]) => source);
  if (new Set(ndlIds).size !== ndlIds.length) throw new Error('An NDL id is used twice');

  const sources = [];
  let total = 0;
  for (const [index, [source, check]] of STATIONS.entries()) {
    const title =
      typeof source === 'number' ? files.find((t) => t.startsWith(`File:NDL-DC ${source}-`)) : source;
    if (!title) throw new Error(`Station ${index}: no Commons file for NDL ${source}`);
    if (!title.includes(check)) throw new Error(`Station ${index}: ${title} does not mention ${check}`);
    const info = await imageInfo(title);
    const cached = path.join(CACHE, `${String(index).padStart(2, '0')}.jpg`);
    const original = await download(info.thumb, cached, refresh);
    const out = path.join(OUT, `${String(index).padStart(2, '0')}.jpg`);
    await sharp(original).resize({ width: WIDTH }).jpeg({ quality: QUALITY, mozjpeg: true }).toFile(out);
    const size = fs.statSync(out).size;
    total += size;
    sources.push({
      station: index,
      file: title.replace(/^File:/, ''),
      page: info.page,
      source: typeof source === 'number' ? `National Diet Library, NDL Digital Collections ${source}` : 'The Metropolitan Museum of Art, DP122187',
      licence: info.licence,
      credit: info.credit,
    });
    console.log(`${String(index).padStart(2, '0')}  ${(size / 1024).toFixed(0).padStart(4)} KB  ${info.licence}  ${title.slice(5, 70)}`);
  }

  fs.writeFileSync(path.join(OUT, 'sources.json'), `${JSON.stringify(sources, null, 2)}\n`);
  const requires = STATIONS.map((_, i) => `  require('./${String(i).padStart(2, '0')}.jpg'),`).join('\n');
  fs.writeFileSync(
    path.join(OUT, 'index.ts'),
    `// Generated by scripts/prints/fetch.js: do not edit. Hiroshige's Tōkaidō, one print per station (00 日本橋 … 54 京都);\n` +
      `// sources and licences in sources.json.\n` +
      `import type { ImageSourcePropType } from 'react-native';\n\n` +
      `export const PRINTS: ImageSourcePropType[] = [\n${requires}\n];\n`,
  );
  console.log(`\n${STATIONS.length} prints, ${(total / 1024 / 1024).toFixed(1)} MB in assets/prints/`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
