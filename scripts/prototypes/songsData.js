#!/usr/bin/env node
/**
 * Throwaway data builder for the PC song prototypes (docs/songs.md 9, step P0).
 *
 *   node scripts/prototypes/songsData.js "TWICE Candy Pop" [--pick N] [--backup <backup.json>] [--slug name]
 *
 * Searches LRCLIB (lrclib.net, no account, a generic client name, nothing about the learner), takes one hit's lyrics,
 * breaks every Japanese line down with the project's breakdown against the built assets/dict.db (a jest eval, like
 * scripts/breakdownSnapshot.js: services/db/__eval__/songs.prototype.eval.js), and writes
 *   prototypes/songs/data/<slug>.js   window.SONGS[slug] = { ... }
 *   prototypes/songs/data/index.js    window.SONG_LIST = [{ slug, artist, title }, ...]
 *   prototypes/songs/data/known.js    window.KNOWN = { "<wordId>": "known" | "learning" }  (from the learner's backup)
 * `.js`, not `.json`, so the pages open from file://. prototypes/songs/data/ is git-ignored: lyrics and the backup
 * never enter git, and nothing here prints lyrics or the backup's contents.
 *
 * Needs assets/dict.db (npm run db:build); uses .etl-cache/parser/unidic-2.1.2.sqlite when present. Exit 2: no hit has
 * Japanese text (paste the lyrics instead).
 */
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT, 'prototypes', 'songs', 'data');
const PRIVATE_DIR = path.join(ROOT, '.private');
const USER_AGENT = 'songs-prototype';
const KNOWN_STABILITY = 21; // services/db/wordStates.ts
const JP = /[\u3041-\u3096\u30A1-\u30FA\u3400-\u4DBF\u4E00-\u9FFF]/;

const HELP = `Usage: node scripts/prototypes/songsData.js "<artist title query>" [--pick N] [--backup <file>] [--slug name]

  --pick N        use hit number N of the printed list (default: the best hit with synced Japanese lyrics)
  --backup <file> the learner's KanjiApp backup for known.js (default: newest .private/kanjiapp-backup-*.json)
  --slug name     file name of the song under prototypes/songs/data/ (default: from artist and title)`;

function parseArgs(argv) {
  const opts = { query: null, pick: null, backup: null, slug: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--pick') opts.pick = Number(argv[++i]);
    else if (a === '--backup') opts.backup = argv[++i];
    else if (a === '--slug') opts.slug = argv[++i];
    else if (!a.startsWith('--') && opts.query === null) opts.query = a;
    else throw new Error(`unknown argument: ${a}`);
  }
  return opts;
}

// ---------------------------------------------------------------- LRCLIB

async function search(query) {
  const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`LRCLIB answered ${res.status}`);
  const hits = await res.json();
  if (!Array.isArray(hits)) throw new Error('LRCLIB answered something that is not a list');
  return hits;
}

const hasJapanese = (hit) => JP.test(`${hit.syncedLyrics || ''}`);

function printHits(hits) {
  hits.forEach((h, i) => {
    const d = typeof h.duration === 'number' ? `${Math.floor(h.duration / 60)}:${String(Math.round(h.duration % 60)).padStart(2, '0')}` : '?';
    const kind = h.syncedLyrics ? (hasJapanese(h) ? 'synced, ja' : 'synced') : h.plainLyrics ? 'plain only' : 'none';
    console.log(`${String(i + 1).padStart(2)}. ${h.artistName} | ${h.trackName} | ${h.albumName || '-'} | ${d} | ${kind}`);
  });
}

/** The default hit: synced with kana/kanji, best query match, then the duration most other hits agree on, then order. */
function chooseHit(hits, query) {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  const candidates = hits.map((h, i) => ({ h, i })).filter(({ h }) => h.syncedLyrics && hasJapanese(h));
  if (candidates.length === 0) return null;
  const score = ({ h }) => {
    const name = `${h.artistName} ${h.trackName}`.toLowerCase();
    return tokens.filter((t) => name.includes(t)).length;
  };
  const agree = ({ h }) => candidates.filter((o) => Math.abs((o.h.duration || 0) - (h.duration || 0)) <= 2).length;
  // A track name that repeats the artist ("TWICE - Candy Pop") loses a tie to the plain one.
  const repeatsArtist = ({ h }) => (h.trackName.toLowerCase().includes(h.artistName.toLowerCase()) ? 1 : 0);
  candidates.sort((a, b) => score(b) - score(a) || agree(b) - agree(a) || repeatsArtist(a) - repeatsArtist(b) || a.i - b.i);
  return candidates[0].h;
}

// ---------------------------------------------------------------- lyrics

/** LRC "[mm:ss.xx] text" (several stamps per line allowed) or plain lyrics (t = null); empty lines dropped. */
function parseLyrics(synced, plain) {
  const out = [];
  if (synced) {
    for (const raw of synced.replace(/\r\n/g, '\n').split('\n')) {
      const stamps = [...raw.matchAll(/\[(\d+):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
      if (stamps.length === 0) continue; // [ar:..] tags and the like
      const text = raw.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      for (const m of stamps) out.push({ t: Math.round((Number(m[1]) * 60 + Number(m[2].replace(':', '.'))) * 100) / 100, text });
    }
    out.sort((a, b) => a.t - b.t);
    return out;
  }
  for (const raw of (plain || '').replace(/\r\n/g, '\n').split('\n')) {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (text) out.push({ t: null, text });
  }
  return out;
}

const normaliseLine = (text) => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');

function markRepeats(lines) {
  const groups = new Map();
  lines.forEach((l, i) => {
    const key = normaliseLine(l.text) || `#${i}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  });
  for (const members of groups.values()) {
    for (const i of members) {
      lines[i].repeat = members.length;
      lines[i].firstIndex = members[0];
    }
  }
}

// ---------------------------------------------------------------- breakdown (jest eval)

function breakDown(texts) {
  const dict = path.join(ROOT, 'assets', 'dict.db');
  if (!fs.existsSync(dict)) {
    console.error('songsData: assets/dict.db is missing (npm run db:build makes it; nothing was rebuilt)');
    process.exit(1);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'songs-proto-'));
  const input = path.join(dir, 'in.json');
  const output = path.join(dir, 'out.json');
  try {
    fs.writeFileSync(input, JSON.stringify({ lines: texts }));
    const jest = path.join(ROOT, 'node_modules', 'jest', 'bin', 'jest.js');
    const run = spawnSync(process.execPath, [jest, '--runInBand', '--testMatch', '**/__eval__/songs.prototype.eval.js'], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, SONGS_PROTO_IN: input, SONGS_PROTO_OUT: output },
    });
    if (run.status !== 0 || !fs.existsSync(output)) {
      console.error(`songsData: the breakdown (jest eval) failed, exit ${run.status}`);
      console.error(`${run.stderr || ''}`.split('\n').slice(-30).join('\n'));
      process.exit(1);
    }
    return JSON.parse(fs.readFileSync(output, 'utf8'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- the learner's backup

function newestBackup() {
  if (!fs.existsSync(PRIVATE_DIR)) return null;
  const names = fs.readdirSync(PRIVATE_DIR).filter((n) => /^kanjiapp-backup-.*\.json$/.test(n)).sort();
  return names.length > 0 ? path.join(PRIVATE_DIR, names[names.length - 1]) : null;
}

/** Reads the backup only (v17 format, services/db/backupFormat.ts); returns { known: {id: 'known'|'learning'}, counts }. */
function readKnown(file) {
  if (!file) return { known: {}, counts: null };
  const backup = JSON.parse(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
  const cards = new Set();
  const held = new Set();
  for (const c of backup.srsCards || []) {
    if (c.kind !== 'word' || typeof c.wordId !== 'number') continue;
    cards.add(c.wordId);
    if (c.memory && typeof c.memory.stability === 'number' && c.memory.stability >= KNOWN_STABILITY) held.add(c.wordId);
  }
  const mine = new Set((backup.myWords || []).map((m) => m.wordId));
  const marks = new Map((backup.wordStates || []).map((s) => [s.wordId, s.state]));
  const known = {};
  for (const id of new Set([...cards, ...mine, ...marks.keys()])) {
    const learning = cards.has(id) || mine.has(id);
    const mark = marks.get(id);
    if (mark === 'known') known[id] = 'known';
    else if (mark === 'unknown') {
      if (learning) known[id] = 'learning';
    } else if (held.has(id)) known[id] = 'known';
    else if (learning) known[id] = 'learning';
  }
  const values = Object.values(known);
  return { known, counts: { known: values.filter((v) => v === 'known').length, learning: values.filter((v) => v === 'learning').length } };
}

// ---------------------------------------------------------------- output

const slugify = (s) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function writeIndex() {
  const list = [];
  for (const name of fs.readdirSync(DATA_DIR)) {
    if (!name.endsWith('.js') || name === 'index.js' || name === 'known.js') continue;
    const text = fs.readFileSync(path.join(DATA_DIR, name), 'utf8');
    const m = /window\.SONGS\["([^"]+)"\] = (\{.*\});\s*$/s.exec(text);
    if (!m) continue;
    try {
      const song = JSON.parse(m[2]);
      list.push({ slug: song.slug, artist: song.artist, title: song.title });
    } catch {
      // a file that is not one of ours
    }
  }
  list.sort((a, b) => a.slug.localeCompare(b.slug));
  fs.writeFileSync(path.join(DATA_DIR, 'index.js'), `window.SONG_LIST = ${JSON.stringify(list)};\n`);
  return list.length;
}

async function main(argv) {
  const opts = parseArgs(argv);
  if (opts.help || !opts.query) {
    console.log(HELP);
    return opts.help ? 0 : 1;
  }

  const hits = await search(opts.query);
  if (hits.length === 0) {
    console.error('songsData: LRCLIB found nothing for that query');
    return 1;
  }
  printHits(hits);
  let hit;
  if (opts.pick !== null) {
    hit = hits[opts.pick - 1];
    if (!hit) {
      console.error(`songsData: --pick ${opts.pick} is not in the list (1-${hits.length})`);
      return 1;
    }
    if (!hit.syncedLyrics && !hit.plainLyrics) {
      console.error('songsData: that hit has no lyrics');
      return 1;
    }
  } else {
    hit = chooseHit(hits, opts.query);
    if (!hit) {
      console.error('songsData: no hit has Japanese lyrics (kana or kanji); paste the lyrics instead');
      return 2;
    }
  }
  console.log(`picked: #${hits.indexOf(hit) + 1} (LRCLIB id ${hit.id})`);

  const slug = opts.slug || slugify(`${hit.artistName} ${hit.trackName}`) || slugify(opts.query) || `song-${hit.id}`;
  const lines = parseLyrics(hit.syncedLyrics, hit.plainLyrics);
  lines.forEach((l, i) => {
    l.i = i;
    l.jp = JP.test(l.text);
    l.pieces = [];
  });
  markRepeats(lines);

  const jpLines = lines.filter((l) => l.jp);
  const result = breakDown(jpLines.map((l) => l.text));
  let failedJoins = 0;
  jpLines.forEach((l, k) => {
    l.pieces = result.lines[k];
    if (l.pieces.map((p) => p.surface).join('') !== l.text.normalize('NFC')) failedJoins += 1;
  });

  const song = {
    slug,
    artist: hit.artistName,
    title: hit.trackName,
    durationSec: typeof hit.duration === 'number' ? hit.duration : null,
    source: 'lrclib',
    lrclibId: hit.id,
    lines: lines.map((l) => ({ i: l.i, t: l.t, text: l.text, jp: l.jp, repeat: l.repeat, firstIndex: l.firstIndex, pieces: l.pieces })),
  };

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, `${slug}.js`), `window.SONGS = window.SONGS || {}; window.SONGS[${JSON.stringify(slug)}] = ${JSON.stringify(song)};\n`);
  const songCount = writeIndex();

  const backupFile = opts.backup ? path.resolve(opts.backup) : newestBackup();
  if (opts.backup && !fs.existsSync(backupFile)) {
    console.error(`songsData: backup not found: ${backupFile}`);
    return 1;
  }
  const { known, counts } = readKnown(backupFile);
  fs.writeFileSync(path.join(DATA_DIR, 'known.js'), `window.KNOWN = ${JSON.stringify(known)};\n`);

  const pieces = jpLines.flatMap((l) => l.pieces);
  const ids = new Set(pieces.filter((p) => p.wordId !== null).map((p) => p.wordId));
  let nKnown = 0;
  let nLearning = 0;
  for (const id of ids) {
    if (known[id] === 'known') nKnown += 1;
    else if (known[id] === 'learning') nLearning += 1;
  }
  console.log('--- summary');
  console.log(`song: ${song.artist} - ${song.title} (${slug}), ${song.durationSec ?? '?'} s, ${hit.syncedLyrics ? 'synced' : 'plain'}, ${result.hybrid ? 'hybrid' : 'plain'} breakdown`);
  console.log(`lines: ${lines.length}, jp lines: ${jpLines.length}, pieces: ${pieces.length}, unknown pieces: ${pieces.filter((p) => p.kind === 'unknown').length}, failed joins: ${failedJoins}`);
  console.log(`distinct wordIds: ${ids.size} (known ${nKnown}, learning ${nLearning}, new ${ids.size - nKnown - nLearning})`);
  console.log(`backup: ${counts ? `${path.basename(backupFile)} -> known.js: ${counts.known} known, ${counts.learning} learning` : 'none found, nothing is known'}`);
  console.log(`written: ${path.relative(ROOT, path.join(DATA_DIR, `${slug}.js`))}; index.js lists ${songCount} song(s)`);
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    console.error(`songsData: ${err.message}`);
    process.exitCode = 1;
  },
);
