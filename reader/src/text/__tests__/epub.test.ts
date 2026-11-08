import { deflateRawSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import { EpubError, htmlToText, readEpub, resolvePath } from '../epub';
import { openZip, ZipError } from '../zip';

/** A ZIP file made by hand: each entry stored (method 0) or deflated (8). */
function makeZip(files: Record<string, string | Buffer>, options: { stored?: boolean; encrypt?: boolean } = {}): Blob {
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = typeof content === 'string' ? Buffer.from(content) : content;
    const method = options.stored ? 0 : 8;
    const data = method === 0 ? raw : deflateRawSync(raw);
    const nameBytes = Buffer.from(name);
    const flags = options.encrypt ? 1 : 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    chunks.push(local, nameBytes, data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(flags, 8);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(raw.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Blob([Buffer.concat([...chunks, directory, end])]);
}

const CONTAINER = '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';
const OPF = `<?xml version="1.0"?><package><metadata><dc:title>吾輩&amp;猫</dc:title></metadata>
<manifest>
  <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
  <item id="cover" href="text/cover.xhtml" media-type="application/xhtml+xml"/>
  <item id="c1" href="text/ch%201.xhtml" media-type="application/xhtml+xml"/>
  <item id="c2" href="../OEBPS/text/ch2.xhtml" media-type="application/xhtml+xml"/>
  <item id="img" href="images/a.png" media-type="image/png"/>
</manifest>
<spine><itemref idref="cover"/><itemref idref="c1"/><itemref idref="c2"/><itemref idref="img"/></spine></package>`;
const page = (body: string) => `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title><style>p{color:red}</style></head><body>${body}</body></html>`;
const BOOK = {
  'mimetype': 'application/epub+zip',
  'META-INF/container.xml': CONTAINER,
  'OEBPS/content.opf': OPF,
  'OEBPS/nav.xhtml': page('<nav>目次</nav>'),
  'OEBPS/text/cover.xhtml': page('<p>Cover only</p>'),
  'OEBPS/text/ch 1.xhtml': page('<h1>第一章</h1>\n<p>吾輩は<ruby>猫<rt>ねこ</rt></ruby>である。\n名前はまだ無い。</p><p>どこで生れたか&nbsp;とんと見当がつかぬ。</p>'),
  'OEBPS/text/ch2.xhtml': page('<div><p>二つ目の章です。</p><script>alert(1)</script></div>'),
};

describe('the ZIP reader', () => {
  it('reads stored and deflated entries by name, and lists them', async () => {
    for (const stored of [true, false]) {
      const zip = await openZip(makeZip({ 'a.txt': 'hello', 'dir/b.txt': 'こんにちは'.repeat(200) }, { stored }));
      expect(zip.entries.map((e) => e.name)).toEqual(['a.txt', 'dir/b.txt']);
      expect(new TextDecoder().decode((await zip.read('a.txt'))!)).toBe('hello');
      expect(new TextDecoder().decode((await zip.read('dir/b.txt'))!)).toBe('こんにちは'.repeat(200));
      expect(await zip.read('missing')).toBeNull();
    }
  });

  it('refuses what it can’t read, with a message', async () => {
    await expect(openZip(new Blob(['not a zip file at all, just text']))).rejects.toThrow('not a ZIP');
    const encrypted = await openZip(makeZip({ 'a.txt': 'secret' }, { encrypt: true }));
    await expect(encrypted.read('a.txt')).rejects.toThrow('protected');
  });
});

describe('htmlToText', () => {
  it('makes paragraphs from block elements, drops furigana, scripts and styles, and folds source line breaks', () => {
    expect(htmlToText(page('<p>吾輩は<ruby>猫<rt>ねこ</rt></ruby>である。\n名前は</p><p>無い&amp;</p><br/>最後'))).toBe('吾輩は猫である。名前は\n無い&\n最後');
    expect(htmlToText('<div><p>a</p><script>x</script><style>y</style></div>')).toBe('a');
  });

  it('keeps a space between Latin words', () => {
    expect(htmlToText('<p>Chapter 1\n  吾輩は</p>')).toBe('Chapter 1 吾輩は');
  });
});

describe('resolvePath', () => {
  it('resolves hrefs from the package folder', () => {
    expect(resolvePath('OEBPS', 'text/ch%201.xhtml#a')).toBe('OEBPS/text/ch 1.xhtml');
    expect(resolvePath('OEBPS/text', '../images/a.png')).toBe('OEBPS/images/a.png');
    expect(resolvePath('', 'a.xhtml')).toBe('a.xhtml');
  });
});

describe('readEpub', () => {
  it('reads the chapters in spine order, with the title, skipping non-Japanese pages and non-text items', async () => {
    const book = await readEpub(makeZip(BOOK));
    expect(book.title).toBe('吾輩&猫');
    expect(book.chapters.map((c) => c.title)).toEqual(['第一章', '二つ目の章です。']);
    expect(book.chapters[0].text).toBe('第一章\n吾輩は猫である。名前はまだ無い。\nどこで生れたかとんと見当がつかぬ。');
    expect(book.chapters[1].text).toBe('二つ目の章です。');
  });

  it('says what is wrong with a file that is not a book', async () => {
    await expect(readEpub(makeZip({ 'a.txt': 'x' }))).rejects.toBeInstanceOf(EpubError);
    await expect(readEpub(new Blob(['plain text']))).rejects.toBeInstanceOf(ZipError);
    const cover = { ...BOOK, 'OEBPS/text/ch 1.xhtml': page('<p>English</p>'), 'OEBPS/text/ch2.xhtml': page('<p>English</p>') };
    await expect(readEpub(makeZip(cover))).rejects.toThrow('No Japanese text');
  });
});
