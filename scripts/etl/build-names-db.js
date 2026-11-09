'use strict';
/**
 * `npm run names:build`: writes .etl-cache/names.db, the people's names for the PC reader's breakdown (docs/pc-sources.md
 * V11), from JMnedict (downloaded to .etl-cache/ when missing; kept out of `db:build`'s sources because only the reader
 * uses it). Needs assets/dict.db for the kanji set and the JMdict download (`npm run db:build`) for the spellings that are
 * words, which stay words: 大寒 is a solar term, not a surname. Katakana names only give way to the words in dict.db,
 * because JMdict has ジョン and ジョージ as words too. Not committed.
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { DatabaseSync } = require('node:sqlite');
const { fetchOk } = require('./sources');
const { parseNames, rankNames } = require('./names');

const CACHE = path.resolve(__dirname, '../../.etl-cache');
const SOURCE = path.join(CACHE, 'JMnedict.xml.gz');
const JMDICT = path.join(CACHE, 'JMdict_e.gz');
const OUT = path.join(CACHE, 'names.db');
const DICT = path.resolve(__dirname, '../../assets/dict.db');
/** The table layout services/db/names.ts reads. */
const NAMES_SCHEMA = 1;
const KATAKANA = /^[ァ-ヶー]+$/;
/** The UniDic scratch file (`npm run parser:load -- 2.1.2`): its person-name entries say which reading is usual. */
const UNIDIC = path.join(CACHE, 'parser', 'unidic-2.1.2.sqlite');
const toHiragana = (text) => text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/**
 * JMnedict does not say which reading of 花子 is usual, UniDic's person-name entries do: their cost is how common the
 * reading is in the corpus it was built from. The cheapest one goes first, the learned ranking keeps the rest.
 */
function usualReadings() {
  const usual = new Map();
  if (!fs.existsSync(UNIDIC)) return usual;
  const unidic = new DatabaseSync(UNIDIC, { readOnly: true });
  for (const r of unidic.prepare("SELECT surface, kana FROM lexicon WHERE pos LIKE '名詞-固有名詞-人名%' ORDER BY cost").all()) {
    if (!usual.has(r.surface) && r.kana) usual.set(r.surface, toHiragana(r.kana));
  }
  unidic.close();
  return usual;
}

/** Common names with the readings they should come out with first (the spike's hand key, extended): a quality check. */
const HAND_KEY = {
  田中: 'たなか', 山田: 'やまだ', 小林: 'こばやし', 佐藤: 'さとう', 鈴木: 'すずき', 高橋: 'たかはし', 渡辺: 'わたなべ',
  伊藤: 'いとう', 中村: 'なかむら', 加藤: 'かとう', 吉田: 'よしだ', 松本: 'まつもと', 井上: 'いのうえ', 木村: 'きむら',
  清水: 'しみず', 山崎: 'やまざき', 池田: 'いけだ', 橋本: 'はしもと', 阿部: 'あべ', 石川: 'いしかわ', 前田: 'まえだ',
  藤田: 'ふじた', 後藤: 'ごとう', 近藤: 'こんどう', 村上: 'むらかみ', 遠藤: 'えんどう', 青木: 'あおき', 坂本: 'さかもと',
  斎藤: 'さいとう', 福田: 'ふくだ', 太田: 'おおた', 西村: 'にしむら', 藤井: 'ふじい', 金子: 'かねこ', 岡田: 'おかだ',
  五条: 'ごじょう', 美咲: 'みさき', 恵子: 'けいこ', 洋子: 'ようこ', 太郎: 'たろう', 健太: 'けんた', 陽子: 'ようこ',
  翔太: 'しょうた', 大輝: 'だいき', 結衣: 'ゆい', 花子: 'はなこ', 真由: 'まゆ', 直樹: 'なおき', 拓也: 'たくや',
  大翔: 'ひろと', 陽菜: 'ひな', 佐々木: 'ささき', 智子: 'ともこ', 一郎: 'いちろう', 由美: 'ゆみ', 真知子: 'まちこ',
};

async function ensureSource() {
  if (fs.existsSync(SOURCE)) return;
  console.log('downloading JMnedict.xml.gz');
  const body = Buffer.from(await (await fetchOk('http://ftp.edrdg.org/pub/Nihongo/JMnedict.xml.gz')).arrayBuffer());
  fs.writeFileSync(`${SOURCE}.part`, body);
  fs.renameSync(`${SOURCE}.part`, SOURCE);
}

async function main() {
  if (!fs.existsSync(DICT)) throw new Error('assets/dict.db is missing: run `npm run db:build` first.');
  await ensureSource();
  const dict = new DatabaseSync(DICT, { readOnly: true });
  const kanji = new Set(dict.prepare('SELECT literal FROM kanji').all().map((r) => r.literal));
  const appWords = new Set([
    ...dict.prepare('SELECT word FROM words').all().map((r) => r.word),
    ...dict.prepare('SELECT reading FROM words').all().map((r) => r.reading),
    ...dict.prepare('SELECT form FROM word_forms').all().map((r) => r.form),
  ]);
  dict.close();
  // Every spelling and reading of every JMdict entry, not only the 40,000 words in dict.db.
  if (!fs.existsSync(JMDICT)) throw new Error('.etl-cache/JMdict_e.gz is missing: run `npm run db:build` first.');
  const jmdict = zlib.gunzipSync(fs.readFileSync(JMDICT)).toString('utf8');
  const words = new Set([...jmdict.matchAll(/<(?:keb|reb)>([^<]+)<\/(?:keb|reb)>/g)].map((m) => m[1]));

  const xml = zlib.gunzipSync(fs.readFileSync(SOURCE)).toString('utf8').replace(/\r\n/g, '\n');
  const entries = parseNames(xml, (c) => kanji.has(c), (s) => (KATAKANA.test(s) ? appWords.has(s) : words.has(s)));
  const rows = rankNames(entries).filter((r) => r.readings.length > 0 || /^[ァ-ヶー]+$/.test(r.surface));
  const usual = usualReadings();
  let reordered = 0;
  for (const row of rows) {
    const reading = usual.get(row.surface);
    if (!reading || row.readings.length === 0 || row.readings[0] === reading) continue;
    row.readings = [reading, ...row.readings.filter((r) => r !== reading)].slice(0, 4);
    reordered += 1;
  }
  console.log(usual.size > 0 ? `UniDic puts another reading first for ${reordered} spellings` : 'UniDic scratch file not found: readings ranked by the learned model only');
  console.log(`${rows.length} spellings (${rows.filter((r) => r.readings.length === 0).length} katakana)`);

  const byName = new Map(rows.map((r) => [r.surface, r]));
  let first = 0;
  let top3 = 0;
  let checked = 0;
  for (const [surface, reading] of Object.entries(HAND_KEY)) {
    const row = byName.get(surface);
    if (!row) continue;
    checked += 1;
    if (row.readings[0] === reading) first += 1;
    else console.log(`  first: ${surface} wanted ${reading}, got ${row.readings[0]}`);
    if (row.readings.slice(0, 3).includes(reading)) top3 += 1;
    else console.log(`  ${surface}: wanted ${reading}, got ${row.readings.join(' ')}`);
  }
  console.log(`hand key: ${first}/${checked} first, ${top3}/${checked} in the first three (${Object.keys(HAND_KEY).length - checked} not names here)`);

  fs.rmSync(OUT, { force: true });
  const db = new DatabaseSync(OUT);
  db.exec(`
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE names (surface TEXT PRIMARY KEY, readings TEXT NOT NULL, kinds TEXT NOT NULL) WITHOUT ROWID;
  `);
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)').run('schema', String(NAMES_SCHEMA));
  db.exec('BEGIN');
  const insert = db.prepare('INSERT INTO names (surface, readings, kinds) VALUES (?, ?, ?)');
  for (const r of rows) insert.run(r.surface, JSON.stringify(r.readings), r.kinds.join(' '));
  db.exec('COMMIT');
  db.exec('VACUUM');
  db.close();
  console.log(`-> ${path.relative(process.cwd(), OUT)} (${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
