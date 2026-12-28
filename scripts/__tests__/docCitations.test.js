/**
 * @jest-environment node
 *
 * Every "<doc>.md <n.n>" citation in a tracked file names a real numbered
 * heading of docs/<doc>.md, and every docs/*.md named exists. Keeps code
 * comments and docs pointing at sections that are still there when the docs
 * are reorganised.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const DOCS = path.join(ROOT, 'docs');

// Use the git index so a private or generated file cannot make a broken link pass locally.
const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean));
const SCANNED = /\.(ts|tsx|js|mjs|css|swift|md|ps1|psd1)$/;
const CITATION = /(?:docs\/)?([a-z0-9-]+)\.md(?:,|:)?\s+(?:section\s+|§\s?)?(\d+(?:\.\d+)*)/g;
const HEADING = /^#{1,4}\s+(?:§\s?)?(\d+(?:\.\d+)*)[.\s:)]/;
const DOC_PATH = /docs\/([A-Za-z0-9._-]+\.md)\b/g;

function trackedFiles() {
  return [...tracked].filter((file) => SCANNED.test(file) && !file.startsWith('docs/spikes/'));
}

// Inline links and images in the guides. Skip code samples, fragment-only links and external URLs.
function localTargets(file, text) {
  const links = new Set();
  const prose = text.replace(/^```[^\n]*\n[\s\S]*?^```.*$/gm, '').replace(/`[^`\n]*`/g, '');
  for (const [, href] of prose.matchAll(/\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) {
    const target = href.split(/[?#]/)[0];
    if (!target || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) continue;
    links.add(path.posix.join(path.posix.dirname(file), decodeURIComponent(target)));
  }
  return links;
}

const headingCache = new Map();
function headingsOf(doc) {
  if (!headingCache.has(doc)) {
    const file = path.join(DOCS, `${doc}.md`);
    const numbers = new Set();
    if (fs.existsSync(file)) {
      for (const line of fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n')) {
        const match = HEADING.exec(line);
        if (match) numbers.add(match[1]);
      }
    }
    headingCache.set(doc, fs.existsSync(file) ? numbers : null);
  }
  return headingCache.get(doc);
}

function scan() {
  const citations = [];
  const missingDocs = [];
  for (const file of trackedFiles()) {
    const full = path.join(ROOT, file);
    if (!fs.existsSync(full)) continue; // deleted in the working tree
    const text = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
    const lines = text.split('\n');
    lines.forEach((line, index) => {
      for (const match of line.matchAll(CITATION)) {
        const [, doc, section] = match;
        const headings = headingsOf(doc);
        if (!headings) continue; // only citations whose doc exists count
        citations.push({ where: `${file}:${index + 1}`, doc, section, ok: headings.has(section) });
      }
      for (const match of line.matchAll(DOC_PATH)) {
        if (!fs.existsSync(path.join(DOCS, match[1]))) {
          missingDocs.push(`${file}:${index + 1} docs/${match[1]}`);
        }
      }
    });
  }
  return { citations, missingDocs };
}

describe('doc citations', () => {
  const { citations, missingDocs } = scan();

  it('links every top-level guide from the docs index', () => {
    const index = 'docs/README.md';
    const links = localTargets(index, fs.readFileSync(path.join(ROOT, index), 'utf8'));
    const guides = [...tracked].filter((file) => /^docs\/[^/]+\.md$/.test(file) && file !== index);
    expect(guides.filter((file) => !links.has(file))).toEqual([]);
  });

  it('resolves relative guide links and images to tracked files or folders', () => {
    const missing = [];
    const folders = new Set([...tracked].map((file) => path.posix.dirname(file)));
    for (const file of tracked) {
      if (!/^(?:docs\/.*\.md|README\.md|CLAUDE\.md)$/.test(file)) continue;
      const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
      for (const target of localTargets(file, text)) {
        const name = target.replace(/\/$/, '');
        if ((!tracked.has(name) && !folders.has(name)) || !fs.existsSync(path.join(ROOT, name))) {
          missing.push(`${file} -> ${target}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('finds citations to check', () => {
    expect(citations.length).toBeGreaterThan(100);
  });

  it('every <doc>.md <n.n> names a real heading', () => {
    const broken = citations
      .filter((citation) => !citation.ok)
      .map((citation) => `${citation.where} ${citation.doc}.md ${citation.section}`);
    expect(broken).toEqual([]);
  });

  it('every docs/*.md named exists', () => {
    expect(missingDocs).toEqual([]);
  });
});

module.exports = { scan };
