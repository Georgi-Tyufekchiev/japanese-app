// Copies the dictionary into the extension package (docs/pc-reader.md 6.2): assets/dict.db -> reader/public/dict.db.
// Skipped when the copy already has assets/dict-version.json's version. The package is the version, so the
// worker needs no version file of its own; reader/.dict-version (outside the package) only spares re-copying 39 MB.
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const reader = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const assets = resolve(reader, '..', 'assets');
const source = join(assets, 'dict.db');
const target = join(reader, 'public', 'dict.db');
const marker = join(reader, '.dict-version');

// The morphological dictionary (UniDic, `npm run parser:build` in the repo root) is optional and too big to commit:
// copied next to dict.db when it exists, removed when it does not, so the extension never ships a stale one.
const morphSource = join(reader, '..', '.etl-cache', 'parser', 'morph.db');
const morphTarget = join(reader, 'public', 'morph.db');
if (existsSync(morphSource)) {
  const a = statSync(morphSource);
  const b = existsSync(morphTarget) ? statSync(morphTarget) : null;
  if (!b || b.size !== a.size || b.mtimeMs < a.mtimeMs) {
    copyFileSync(morphSource, `${morphTarget}.partial`);
    renameSync(`${morphTarget}.partial`, morphTarget);
    console.log('Copied morph.db into reader/public.');
  }
} else if (existsSync(morphTarget)) {
  rmSync(morphTarget);
}

if (!existsSync(source)) {
  console.error('assets/dict.db is missing: run `npm run db:build` in the repo root first.');
  process.exit(1);
}
const { version } = JSON.parse(readFileSync(join(assets, 'dict-version.json'), 'utf8'));
const copied = existsSync(marker) ? readFileSync(marker, 'utf8').trim() : null;
if (existsSync(target) && copied === version) process.exit(0);

mkdirSync(dirname(target), { recursive: true });
// Through a temporary name, so an interrupted copy never leaves a truncated dictionary behind.
copyFileSync(source, `${target}.partial`);
renameSync(`${target}.partial`, target);
writeFileSync(marker, `${version}\n`);
console.log(`Copied dict.db (${version}) into reader/public.`);
