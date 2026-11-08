import type { ByteSource } from '../mkv';

/** A Matroska writer for tests: just enough elements to hold tracks, clusters and blocks. */

export const concat = (...parts: (number[] | Uint8Array)[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

const idBytes = (id: number): number[] => {
  const out: number[] = [];
  for (let n = id; n > 0; n = Math.floor(n / 256)) out.unshift(n % 256);
  return out;
};

/** A size as a variable-length integer: the shortest that fits, or `length` bytes, or all ones for unknown. */
export function sizeBytes(size: number | null, length?: number): number[] {
  if (size === null) return [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
  let len = length ?? 1;
  while (size >= 2 ** (7 * len) - 1) len++;
  const out: number[] = [];
  let rest = size;
  for (let i = 0; i < len; i++) {
    out.unshift(rest % 256);
    rest = Math.floor(rest / 256);
  }
  out[0] |= 0x80 >> (len - 1);
  return out;
}

export const el = (id: number, payload: number[] | Uint8Array = [], unknownSize = false): Uint8Array =>
  concat(idBytes(id), sizeBytes(unknownSize ? null : payload.length), payload);

const uintBytes = (n: number): number[] => {
  const out: number[] = [];
  for (let v = n; v > 0; v = Math.floor(v / 256)) out.unshift(v % 256);
  return out.length ? out : [0];
};
export const uint = (id: number, n: number) => el(id, uintBytes(n));
export const text = (id: number, s: string) => el(id, [...new TextEncoder().encode(s)]);

export const ID = {
  ebml: 0x1a45dfa3,
  segment: 0x18538067,
  info: 0x1549a966,
  timecodeScale: 0x2ad7b1,
  tracks: 0x1654ae6b,
  trackEntry: 0xae,
  trackNumber: 0xd7,
  trackType: 0x83,
  codecId: 0x86,
  codecPrivate: 0x63a2,
  language: 0x22b59c,
  name: 0x536e,
  flagDefault: 0x88,
  flagForced: 0x55aa,
  contentEncodings: 0x6d80,
  contentEncoding: 0x6240,
  contentCompression: 0x5034,
  contentCompAlgo: 0x4254,
  contentCompSettings: 0x4255,
  cluster: 0x1f43b675,
  timecode: 0xe7,
  simpleBlock: 0xa3,
  blockGroup: 0xa0,
  block: 0xa1,
  blockDuration: 0x9b,
  cues: 0x1c53bb6b,
  void: 0xec,
};

export interface TrackSpec {
  number: number;
  /** 1 video, 2 audio, 17 subtitle */
  type: number;
  codec: string;
  language?: string;
  name?: string;
  private?: string;
  forced?: boolean;
  isDefault?: boolean;
  /** `zlib`, or `strip` with the bytes every block starts with. */
  encoding?: 'zlib' | { strip: number[] };
}

export function track(spec: TrackSpec): Uint8Array {
  const parts = [uint(ID.trackNumber, spec.number), uint(ID.trackType, spec.type), text(ID.codecId, spec.codec)];
  if (spec.language) parts.push(text(ID.language, spec.language));
  if (spec.name) parts.push(text(ID.name, spec.name));
  if (spec.private !== undefined) parts.push(text(ID.codecPrivate, spec.private));
  if (spec.forced) parts.push(uint(ID.flagForced, 1));
  if (spec.isDefault === false) parts.push(uint(ID.flagDefault, 0));
  if (spec.encoding) {
    const compression =
      spec.encoding === 'zlib'
        ? el(ID.contentCompression, uint(ID.contentCompAlgo, 0))
        : el(ID.contentCompression, concat(uint(ID.contentCompAlgo, 3), el(ID.contentCompSettings, spec.encoding.strip)));
    parts.push(el(ID.contentEncodings, el(ID.contentEncoding, compression)));
  }
  return el(ID.trackEntry, concat(...parts));
}

/** A block: track number, signed 16-bit time from the cluster's, flags, data. */
const blockBody = (trackNumber: number, rel: number, data: Uint8Array) =>
  concat(sizeBytes(trackNumber, 1), [(rel >> 8) & 0xff, rel & 0xff, 0], data);

export const simpleBlock = (trackNumber: number, rel: number, data: Uint8Array | string) =>
  el(ID.simpleBlock, blockBody(trackNumber, rel, typeof data === 'string' ? new TextEncoder().encode(data) : data));

export const blockGroup = (trackNumber: number, rel: number, data: Uint8Array | string, duration?: number) =>
  el(
    ID.blockGroup,
    concat(
      el(ID.block, blockBody(trackNumber, rel, typeof data === 'string' ? new TextEncoder().encode(data) : data)),
      duration === undefined ? [] : uint(ID.blockDuration, duration),
    ),
  );

export const cluster = (timecode: number, children: Uint8Array[], unknownSize = false) =>
  el(ID.cluster, concat(uint(ID.timecode, timecode), ...children), unknownSize);

export interface FileSpec {
  tracks: Uint8Array[];
  clusters: Uint8Array[];
  timecodeScale?: number;
  unknownSegment?: boolean;
}

export function mkvFile(spec: FileSpec): Uint8Array {
  const info = el(ID.info, spec.timecodeScale ? uint(ID.timecodeScale, spec.timecodeScale) : []);
  const body = concat(info, el(ID.tracks, concat(...spec.tracks)), ...spec.clusters, el(ID.cues, [1, 2, 3]));
  return concat(el(ID.ebml, text(0x4282, 'matroska')), idBytes(ID.segment), sizeBytes(spec.unknownSegment ? null : body.length, 8), body);
}

/** A memory source that counts what is read from it. */
export function memorySource(bytes: Uint8Array): ByteSource & { bytesRead: number; reads: number } {
  const source = {
    size: bytes.length,
    bytesRead: 0,
    reads: 0,
    async read(offset: number, length: number) {
      const slice = bytes.slice(offset, offset + length);
      source.bytesRead += slice.length;
      source.reads += 1;
      return slice;
    },
  };
  return source;
}
