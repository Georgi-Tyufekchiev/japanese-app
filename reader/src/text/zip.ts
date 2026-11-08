/**
 * A small ZIP reader for EPUB files (docs/pc-sources.md V10), with no dependency: the browser's own
 * `DecompressionStream('deflate-raw')` does the inflating. Reads the central directory at the end of the file, then
 * only the entries asked for, through `Blob.slice`. Not supported, and said so: ZIP64, encryption, methods other than
 * stored and deflate. Outside data (pc-reader.md 10.2): entry sizes are bounded and an entry can't inflate past its
 * declared size.
 */
export class ZipError extends Error {}

export interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  size: number;
  headerOffset: number;
}

export interface Zip {
  entries: ZipEntry[];
  /** The entry's bytes, or null when there is no such entry. */
  read(name: string): Promise<Uint8Array | null>;
}

/** The biggest entry that is read (a chapter of text is far smaller; a book's images are never read). */
export const MAX_ENTRY_BYTES = 20 * 1024 * 1024;
const MAX_ENTRIES = 20_000;
const END_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

async function bytesOf(blob: Blob, start: number, end: number): Promise<Uint8Array> {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

async function inflateRaw(data: Uint8Array, size: number): Promise<Uint8Array> {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const out = new Uint8Array(size);
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > size) {
      await reader.cancel();
      throw new ZipError('This file is damaged: an entry is larger than it says.');
    }
    out.set(value, at);
    at += value.length;
  }
  if (at !== size) throw new ZipError('This file is damaged: an entry is shorter than it says.');
  return out;
}

export async function openZip(blob: Blob): Promise<Zip> {
  const tailStart = Math.max(0, blob.size - (0xffff + 22));
  const tail = await bytesOf(blob, tailStart, blob.size);
  const tailView = new DataView(tail.buffer);
  let end = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tailView.getUint32(i, true) === END_SIGNATURE) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new ZipError('This is not a ZIP-based file (an .epub is one).');
  const count = tailView.getUint16(end + 10, true);
  const directorySize = tailView.getUint32(end + 12, true);
  const directoryOffset = tailView.getUint32(end + 16, true);
  if (count === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff) {
    throw new ZipError('This file uses ZIP64, which isn’t supported.');
  }
  if (count > MAX_ENTRIES || directoryOffset + directorySize > blob.size) throw new ZipError('This file is damaged: its file list is wrong.');

  const directory = await bytesOf(blob, directoryOffset, directoryOffset + directorySize);
  const view = new DataView(directory.buffer);
  const entries: ZipEntry[] = [];
  const encrypted = new Set<string>();
  let pos = 0;
  for (let i = 0; i < count; i++) {
    if (pos + 46 > directory.length || view.getUint32(pos, true) !== CENTRAL_SIGNATURE) throw new ZipError('This file is damaged: its file list is wrong.');
    const flags = view.getUint16(pos + 8, true);
    const nameLength = view.getUint16(pos + 28, true);
    const extraLength = view.getUint16(pos + 30, true);
    const commentLength = view.getUint16(pos + 32, true);
    const name = new TextDecoder('utf-8').decode(directory.subarray(pos + 46, pos + 46 + nameLength));
    entries.push({
      name,
      method: view.getUint16(pos + 10, true),
      compressedSize: view.getUint32(pos + 20, true),
      size: view.getUint32(pos + 24, true),
      headerOffset: view.getUint32(pos + 42, true),
    });
    if (flags & 1) encrypted.add(name);
    pos += 46 + nameLength + extraLength + commentLength;
  }

  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  return {
    entries,
    async read(name: string) {
      const entry = byName.get(name);
      if (!entry) return null;
      if (encrypted.has(name)) throw new ZipError('This file is protected (DRM), which isn’t supported.');
      if (entry.size > MAX_ENTRY_BYTES || entry.compressedSize > MAX_ENTRY_BYTES) throw new ZipError('A file inside is too large to read.');
      const header = await bytesOf(blob, entry.headerOffset, entry.headerOffset + 30);
      const headerView = new DataView(header.buffer);
      if (header.length < 30 || headerView.getUint32(0, true) !== LOCAL_SIGNATURE) throw new ZipError('This file is damaged: an entry can’t be found.');
      const start = entry.headerOffset + 30 + headerView.getUint16(26, true) + headerView.getUint16(28, true);
      const data = await bytesOf(blob, start, start + entry.compressedSize);
      if (data.length !== entry.compressedSize) throw new ZipError('This file is damaged: it ends too early.');
      if (entry.method === 0) return data;
      if (entry.method === 8) return inflateRaw(data, entry.size);
      throw new ZipError('This file compresses its contents in a way that isn’t supported.');
    },
  };
}
