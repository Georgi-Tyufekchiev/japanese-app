/**
 * The bzip2 decoder the Tatoeba exports need. The fixtures were made with the bzip2 command (`bzip2 -9` and
 * `bzip2 -1`, so the second one has two blocks) from the texts below.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { bunzip2, untar } = require('../bzip2');

const fixture = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name));

// Runs of equal bytes (the first run-length step has four-equal-bytes-and-a-count), UTF-8, short lines.
const smallText = () =>
  ['日本語のテキスト', 'a'.repeat(1000), 'AAAA' + 'B'.repeat(300), 'ZZZZ', 'xyz'.repeat(5), '', 'end'].join('\n') + '\n';

const WORDS = ['kanji', 'sentence', '日本語', 'tatoeba', 'example', 'word', 'こんにちは', 'reading', 'stroke', 'review', 'ひらがな', 'meaning', 'corpus', 'index', 'native', 'quality'];
const multiBlockText = () => {
  let x = 12345;
  const lines = [];
  for (let i = 0; i < 6500; i++) {
    const pick = () => {
      x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
      return WORDS[(x >>> 16) % WORDS.length];
    };
    lines.push(`${pick()} ${pick()} ${pick()}`);
  }
  return lines.join('\n') + '\n';
};

describe('bunzip2', () => {
  it('refuses an empty input instead of returning no data', () => {
    expect(() => bunzip2(Buffer.alloc(0))).toThrow('bzip2: empty input');
  });

  it('decodes a small stream, with runs and multi-byte text', () => {
    expect(bunzip2(fixture('bzip2-small.txt.bz2')).toString('utf8')).toBe(smallText());
  });

  it('decodes a stream of several blocks', () => {
    const text = multiBlockText();
    expect(Buffer.byteLength(text)).toBeGreaterThan(100000);
    expect(bunzip2(fixture('bzip2-multiblock.txt.bz2')).toString('utf8')).toBe(text);
  });

  it('decodes concatenated streams', () => {
    const one = fixture('bzip2-small.txt.bz2');
    expect(bunzip2(Buffer.concat([one, one])).toString('utf8')).toBe(smallText() + smallText());
  });

  it('refuses damaged or foreign data', () => {
    expect(() => bunzip2(Buffer.from('not bzip2 at all'))).toThrow(/not a bzip2 stream/);
    const damaged = Buffer.from(fixture('bzip2-multiblock.txt.bz2'));
    damaged[damaged.length >> 1] ^= 0x55;
    expect(() => bunzip2(damaged)).toThrow(/bzip2/);
    expect(() => bunzip2(fixture('bzip2-small.txt.bz2').subarray(0, 40))).toThrow(/bzip2/);
  });
});

describe('untar', () => {
  const entry = (name, content, type = '0') => {
    const header = Buffer.alloc(512);
    header.write(name, 0, 'utf8');
    header.write(`${content.length.toString(8).padStart(11, '0')}\0`, 124, 'ascii');
    header.write(type, 156, 'ascii');
    const body = Buffer.alloc(Math.ceil(content.length / 512) * 512);
    Buffer.from(content).copy(body);
    return Buffer.concat([header, body]);
  };

  it('returns the regular files by name, skipping directories', () => {
    const archive = Buffer.concat([
      entry('dir/', '', '5'),
      entry('jpn_indices.csv', '1\t2\tabc\n'),
      entry('long.txt', 'x'.repeat(700)),
      Buffer.alloc(1024),
    ]);
    const files = untar(archive);
    expect(Object.keys(files)).toEqual(['jpn_indices.csv', 'long.txt']);
    expect(files['jpn_indices.csv'].toString()).toBe('1\t2\tabc\n');
    expect(files['long.txt'].length).toBe(700);
  });
});
