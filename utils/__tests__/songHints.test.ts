import vectors from '../../scripts/japanese-quality/offline-vectors.json';
import { sha256 } from '../sha256';
import { contextKey, HintFileError, hintsFit, MAX_HINT_BYTES, profileKey, readHintFile, songKey, writeHintFile, type HintFile, type HintProfile } from '../songHints';

// Invented lines only.
const LINES = ['つきがでた', 'うみへいこう', 'かぜのうた', 'つきがでた'];
const profile: HintProfile = {
  digest: 'a'.repeat(64),
  model: 'invented-model:26b',
  template: 'b'.repeat(64),
  ollama: '0.12.0',
  prompt: 'c'.repeat(64),
  schema: 'd'.repeat(64),
  options: { temperature: 0, num_ctx: 4096 },
  think: false,
  language: 'en',
  normalization: 'nfc-v1',
};
const rows = [
  { index: 0, english: 'Invented moon' },
  { index: 2, english: 'Invented wind' },
];
const good = writeHintFile('lrclib:42', LINES, profile, rows) as string;

/** The good file, changed, with the pack's digest made right again: what is wrong is what was changed. */
function altered(change: (file: any) => void, resign = true): string {
  const file = JSON.parse(good);
  change(file);
  if (resign) file.digest = sha256(JSON.stringify(file.pack));
  return JSON.stringify(file);
}
const codeOf = (text: string): string => {
  try {
    readHintFile(text);
    return 'ok';
  } catch (error) {
    if (!(error instanceof HintFileError)) throw error;
    return error.code;
  }
};

describe('keys', () => {
  it.each(vectors.songs.map((v) => [v.name, v] as const))('matches the vectors: %s', (_name, v) => {
    expect(songKey(v.source, v.lines)).toBe(v.song);
    expect(v.lines.map((_, i) => contextKey(v.lines, i))).toEqual(v.contexts);
  });
});

describe('a PC file', () => {
  it('reads back what was written, with no lyric in it', () => {
    const file = readHintFile(good);
    expect(file.source).toBe('lrclib:42');
    expect(file.profile).toEqual(profile);
    expect(file.pack.profile).toBe(profileKey(profile));
    expect(file.pack.rows.map((r) => [r.index, r.english])).toEqual([[0, 'Invented moon'], [2, 'Invented wind']]);
    for (const line of LINES) expect(good).not.toContain(line);
    expect(hintsFit(file, LINES)).toBe(true);
  });

  it.each<[string, string, string]>([
    ['a letter flipped in the English', good.replace('Invented moon', 'Invented noon'), 'damaged'],
    ['a key given twice', good.replace('"version":1,', '"version":1,"version":1,'), 'damaged'],
    ['an extra key', altered((f) => (f.note = 'x')), 'damaged'],
    ['pretty-printed', JSON.stringify(JSON.parse(good), null, 2), 'damaged'],
    ['cut short', good.slice(0, -20), 'damaged'],
    ['other JSON', '{"format":"kanjiapp-backup"}', 'not-hints'],
    ['plain text', 'hello there', 'not-hints'],
    ['over 512 KiB', 'x'.repeat(MAX_HINT_BYTES + 1), 'too-large'],
    ['version 2', altered((f) => (f.version = 2)), 'newer'],
    ['withhold true', altered((f) => (f.pack.rows[0].withhold = true)), 'newer'],
    ['english null', altered((f) => (f.pack.rows[0].english = null)), 'newer'],
    ['the same index twice', altered((f) => (f.pack.rows[1].index = 0)), 'damaged'],
    ['indexes out of order', altered((f) => f.pack.rows.reverse()), 'damaged'],
    ['HTML in the English', altered((f) => (f.pack.rows[0].english = 'A <b>moon</b>')), 'damaged'],
    ['a bidi character', altered((f) => (f.pack.rows[0].english = 'A \u202emoon')), 'damaged'],
    ['Japanese in the English', altered((f) => (f.pack.rows[0].english = 'The 月 came')), 'damaged'],
    ['a wrong profile hash', altered((f) => (f.pack.profile = 'e'.repeat(64))), 'damaged'],
    ['record id 0', altered((f) => (f.source = 'lrclib:0'), false), 'damaged'],
  ])('refuses %s', (_name, text, code) => {
    expect(codeOf(text)).toBe(code);
  });

  it('fits the same lyrics under another LRCLIB number, and no changed ones', () => {
    const under = (source: string): HintFile => readHintFile(writeHintFile(source, LINES, profile, rows) as string);
    expect(hintsFit(under('lrclib:7'), LINES)).toBe(true);
    const file = readHintFile(good);
    const changed = [...LINES];
    changed[1] = 'うみへかえろう';
    expect(hintsFit(file, changed)).toBe(false);
    expect(hintsFit(file, [...LINES, 'あたらしいうた'])).toBe(false);
    expect(hintsFit(file, LINES.slice(0, -1))).toBe(false);
    expect(hintsFit(file, [LINES[1], LINES[0], LINES[2], LINES[3]])).toBe(false);
  });
});
