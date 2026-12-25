/**
 * No API key in the repo, and the rules that keep one from leaking (services/explain/), checked on the source.
 *
 * @jest-environment node
 */
export {};

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT: string = process.cwd();
/** Tracked and new files; .gitignore'd ones never leave the PC. */
const files: string[] = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: ROOT, maxBuffer: 1 << 26 })
  .toString('utf8')
  .split('\0')
  .filter((f: string) => /\.(ts|tsx|js|jsx|mjs|cjs|json|md|swift|yml|yaml|sh|html|css|txt)$|(^|\/)\.env[^/]*$/.test(f) && !f.endsWith('package-lock.json'));
const read = (file: string): string => {
  try {
    return fs.readFileSync(path.join(ROOT, file), 'utf8');
  } catch {
    return ''; // deleted and not yet committed
  }
};
const sources = files.filter((f) => /\.(ts|tsx|js|jsx)$/.test(f) && !/(^|\/)(__tests__|__testSupport__|node_modules)\//.test(f));

/** Each on its own, not a run of letters inside embedded base64. */
const KEYS = [/sk-ant-[A-Za-z0-9_-]{20,}/, /sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}/, /AIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z+/_-])/, /AQ\.[A-Za-z0-9_-]{35,}/].map(
  (k) => new RegExp(`(?<![A-Za-z0-9+/_-])${k.source}`),
);
const PHONE = ['services/explain/keys.ts', 'services/explain/send.ts', 'services/explain.ts'];

it('has no key in any file', () => {
  expect(files.length).toBeGreaterThan(100);
  expect(files.filter((f) => KEYS.some((k) => k.test(read(f))))).toEqual([]);
});

it('logs nothing where a key is handled', () => {
  expect(PHONE.filter((f) => /console\s*[.[]/.test(read(f)))).toEqual([]);
});

it('keeps the keychain in keys.ts and the key itself in send.ts', () => {
  expect(sources.filter((f) => /(from\s+|require\(\s*|import\(\s*)['"]expo-secure-store['"]/.test(read(f)))).toEqual(['services/explain/keys.ts']);
  expect(sources.filter((f) => /\bwithKey\b/.test(read(f))).sort()).toEqual(['services/explain/keys.ts', 'services/explain/send.ts']);
});

it('sends to the three services only', () => {
  const hosts = new Set<string>();
  for (const file of [...PHONE, 'utils/explainModels.ts']) for (const [, host] of read(file).matchAll(/\b(?:https?|wss?):\/\/([^/'"`\s)]+)/g)) hosts.add(host);
  expect([...hosts].sort()).toEqual(['api.anthropic.com', 'api.openai.com', 'generativelanguage.googleapis.com']);
  expect(PHONE.concat('utils/explainModels.ts').filter((f) => /http:\/\//.test(read(f)))).toEqual([]);
});
