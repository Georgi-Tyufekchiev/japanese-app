/**
 * The cached Tatoeba exports (.etl-cache/tatoeba/, docs/tatoeba.md 2) through the real decoder and parsers, and the
 * pin on the Tanaka corpus. Each part is skipped when its files are not cached.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');

const { readTatoebaText, sha256File, tatoebaFile, TANAKA_SHA256 } = require('../sources');
const {
  nativeUsers,
  parseBase,
  parseIndices,
  parseJapaneseSentences,
  parseLinks,
  parseSkillLevels,
  parseTags,
  readReviews,
} = require('../tatoeba');

const CACHE = path.resolve(__dirname, '../../../.etl-cache');
const cached = (...keys) => keys.every((key) => fs.existsSync(tatoebaFile(CACHE, key)));
const describeIf = (ok) => (ok ? describe : describe.skip);

describeIf(fs.existsSync(path.join(CACHE, 'examples.utf.gz')))('the pinned Tanaka corpus', () => {
  it('is the copy the pin names', () => {
    expect(sha256File(path.join(CACHE, 'examples.utf.gz'))).toBe(TANAKA_SHA256);
  });
});

describeIf(cached('sentences', 'links', 'tags', 'skills', 'base', 'indices'))('the Japanese exports', () => {
  it('parse to the sizes of a full export, with the same ids everywhere', () => {
    const sentences = parseJapaneseSentences(readTatoebaText(CACHE, 'sentences'));
    expect(sentences.length).toBeGreaterThan(200000);
    const ids = new Set(sentences.map((s) => s.id));
    expect(ids.size).toBe(sentences.length);
    expect(sentences.every((s) => s.text.length > 0 && !s.text.includes('\r'))).toBe(true);

    const links = parseLinks(readTatoebaText(CACHE, 'links'));
    expect(links.length).toBeGreaterThan(250000);
    expect(links.filter((l) => ids.has(l.jpn)).length).toBeGreaterThan(links.length * 0.99);

    expect(parseTags(readTatoebaText(CACHE, 'tags')).size).toBeGreaterThan(50000);
    expect(parseBase(readTatoebaText(CACHE, 'base')).size).toBeGreaterThan(30000);
    expect(nativeUsers(parseSkillLevels(readTatoebaText(CACHE, 'skills'))).size).toBeGreaterThan(300);

    const indices = parseIndices(readTatoebaText(CACHE, 'indices'));
    expect(indices.filter((i) => i.tokens).length).toBeGreaterThan(140000);
  });
});

describeIf(cached('sentences', 'reviews'))('the reviews', () => {
  it('stream and filter to Japanese ids', async () => {
    const ids = new Set(parseJapaneseSentences(readTatoebaText(CACHE, 'sentences')).map((s) => s.id));
    const tally = await readReviews(tatoebaFile(CACHE, 'reviews'), ids);
    expect(tally.size).toBeGreaterThan(10000);
    expect([...tally.keys()].every((id) => ids.has(id))).toBe(true);
    // Streams the 99 MB csv: a few seconds alone, more while the whole suite runs.
  }, 60_000);
});
