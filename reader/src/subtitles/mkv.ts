import { SubtitleError } from './types';

/**
 * Subtitles inside a Matroska file (`.mkv`; docs/pc-sources.md V9). Only the structure is walked, never the video: the
 * file is read through `ByteSource` (a `File.slice`) a few bytes at a time, a cluster's blocks are skipped by their sizes,
 * and only the blocks of a readable subtitle track are read. Text tracks (`S_TEXT/UTF8`, `S_TEXT/ASS`, `S_TEXT/SSA`) come
 * out as the text of an `.srt` or `.ass` file, which the ordinary parsers and the rest of the pipeline then read. Picture
 * subtitles (PGS, VobSub) can't be, and the message says so. Matroska's own zlib compression and header stripping of a
 * track's blocks are undone.
 *
 * The file is the learner's own, but it is still outside data (pc-reader.md 10.2): sizes are bounded, a truncated file
 * is read as far as it goes, and nothing from it is run.
 */
export interface ByteSource {
  size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
}

export const fileSource = (file: Blob): ByteSource => ({
  size: file.size,
  read: async (offset, length) => new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()),
});

/** A file with no subtitle track at all: quiet when the file was opened as a video, said when it was chosen as subtitles. */
export class NoSubtitleTracks extends SubtitleError {}

export interface MkvTrack {
  number: number;
  /** `S_TEXT/ASS`, `S_HDMV/PGS`… */
  codec: string;
  language: string;
  name: string;
  isDefault: boolean;
  isForced: boolean;
  /** Why this track can't be read, or null when it can. */
  unreadable: string | null;
}

export interface MkvSubtitles {
  /** The chosen track as the text of an `.srt` or `.ass` file. */
  text: string;
  track: MkvTrack;
  tracks: MkvTrack[];
}

// Element ids, with their length bits kept as the format writes them.
const ID = {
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
  languageBcp47: 0x22b59d,
  name: 0x536e,
  flagDefault: 0x88,
  flagForced: 0x55aa,
  contentEncodings: 0x6d80,
  contentEncoding: 0x6240,
  contentEncodingScope: 0x5032,
  contentEncodingType: 0x5033,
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
  tags: 0x1254c367,
  chapters: 0x1043a770,
  attachments: 0x1941a469,
  seekHead: 0x114d9b74,
} as const;

/** Elements that sit beside a cluster, so one of unknown size ends where one of them starts. */
const TOP_LEVEL = new Set<number>([ID.cluster, ID.cues, ID.tags, ID.chapters, ID.attachments, ID.seekHead, ID.info, ID.tracks]);

const SUBTITLE_TYPE = 17;
const WINDOW = 4096;
const MAX_ELEMENT_BYTES = 32 * 1024 * 1024;
const MAX_BLOCK_BYTES = 256 * 1024;
const MAX_BLOCKS = 200_000;
const PARALLEL_CLUSTERS = 6;
const DEFAULT_SCALE = 1_000_000;

/** Reads bytes through a window, so the many small reads of a walk are not as many reads of the file. */
class Reader {
  private window: Uint8Array = new Uint8Array(0);
  private windowStart = 0;
  constructor(private readonly source: ByteSource) {}

  get size(): number {
    return this.source.size;
  }

  async read(offset: number, length: number): Promise<Uint8Array> {
    const end = Math.min(offset + length, this.source.size);
    if (offset < 0 || offset >= end) return new Uint8Array(0);
    if (offset >= this.windowStart && end <= this.windowStart + this.window.length) {
      return this.window.subarray(offset - this.windowStart, end - this.windowStart);
    }
    const want = Math.min(Math.max(end - offset, WINDOW), this.source.size - offset);
    this.window = await this.source.read(offset, want);
    this.windowStart = offset;
    return this.window.subarray(0, Math.min(end - offset, this.window.length));
  }

  /** The element header at `offset`; null where the file ends inside one (a file cut short is read as far as it goes). */
  async header(offset: number): Promise<Header | null> {
    const bytes = await this.read(offset, 12);
    const id = readId(bytes, 0);
    const size = id && readSize(bytes, id.length);
    if (!id || !size) {
      if (offset + 12 > this.size) return null;
      throw new SubtitleError('This file is damaged: it can’t be read as a Matroska file.');
    }
    return { id: id.value, dataStart: offset + id.length + size.length, size: size.value };
  }
}

interface Header {
  id: number;
  dataStart: number;
  /** null: of unknown size (a live recording's Segment or Cluster). */
  size: number | null;
}

const vintLength = (first: number) => {
  for (let i = 0; i < 8; i++) if (first & (0x80 >> i)) return i + 1;
  return 0;
};

function readId(bytes: Uint8Array, at: number): { value: number; length: number } | null {
  if (at >= bytes.length) return null;
  const length = vintLength(bytes[at]);
  if (length === 0 || length > 4 || at + length > bytes.length) return null;
  let value = 0;
  for (let i = 0; i < length; i++) value = value * 256 + bytes[at + i];
  return { value, length };
}

/** A size or track number: its marker bit dropped; all ones means unknown (null). */
function readSize(bytes: Uint8Array, at: number): { value: number | null; length: number } | null {
  if (at >= bytes.length) return null;
  const length = vintLength(bytes[at]);
  if (length === 0 || at + length > bytes.length) return null;
  const mask = 0xff >> length;
  let value = bytes[at] & mask;
  let ones = value === mask;
  for (let i = 1; i < length; i++) {
    value = value * 256 + bytes[at + i];
    if (bytes[at + i] !== 0xff) ones = false;
  }
  if (ones) return { value: null, length };
  return value > Number.MAX_SAFE_INTEGER ? null : { value, length };
}

const readUint = (bytes: Uint8Array) => bytes.subarray(0, 8).reduce((total, byte) => total * 256 + byte, 0);
const utf8 = (bytes: Uint8Array) => new TextDecoder('utf-8').decode(bytes);

/** The children of an element held in memory. */
function children(bytes: Uint8Array, start = 0, end = bytes.length): { id: number; data: Uint8Array }[] {
  const out: { id: number; data: Uint8Array }[] = [];
  let pos = start;
  while (pos < end) {
    const id = readId(bytes, pos);
    const size = id && readSize(bytes, pos + id.length);
    if (!id || !size) break;
    const dataStart = pos + id.length + size.length;
    const dataEnd = size.value === null ? end : Math.min(end, dataStart + size.value);
    out.push({ id: id.value, data: bytes.subarray(dataStart, dataEnd) });
    pos = dataEnd;
  }
  return out;
}

interface TrackInfo extends MkvTrack {
  type: number;
  private: Uint8Array;
  /** What was done to each block: undone when read. */
  encoding: { kind: 'none' } | { kind: 'zlib' } | { kind: 'strip'; prefix: Uint8Array };
}

const TEXT_CODECS = ['S_TEXT/UTF8', 'S_TEXT/ASS', 'S_TEXT/SSA'];

function parseTrack(bytes: Uint8Array): TrackInfo {
  const track: TrackInfo = {
    number: 0,
    type: 0,
    codec: '',
    language: '',
    name: '',
    isDefault: true,
    isForced: false,
    unreadable: null,
    private: new Uint8Array(0),
    encoding: { kind: 'none' },
  };
  let unsupportedEncoding = false;
  for (const { id, data } of children(bytes)) {
    if (id === ID.trackNumber) track.number = readUint(data);
    else if (id === ID.trackType) track.type = readUint(data);
    else if (id === ID.codecId) track.codec = utf8(data);
    else if (id === ID.codecPrivate) track.private = data;
    else if (id === ID.language && !track.language) track.language = utf8(data);
    else if (id === ID.languageBcp47) track.language = utf8(data);
    else if (id === ID.name) track.name = utf8(data);
    else if (id === ID.flagDefault) track.isDefault = readUint(data) !== 0;
    else if (id === ID.flagForced) track.isForced = readUint(data) !== 0;
    else if (id === ID.contentEncodings) {
      for (const encoding of children(data).filter((c) => c.id === ID.contentEncoding)) {
        const parts = children(encoding.data);
        const scope = parts.find((p) => p.id === ID.contentEncodingScope);
        if (scope && (readUint(scope.data) & 1) === 0) continue;
        const kind = parts.find((p) => p.id === ID.contentEncodingType);
        const compression = parts.find((p) => p.id === ID.contentCompression);
        if ((kind && readUint(kind.data) !== 0) || !compression) {
          unsupportedEncoding = true;
          continue;
        }
        const parts2 = children(compression.data);
        const algorithm = parts2.find((p) => p.id === ID.contentCompAlgo);
        const settings = parts2.find((p) => p.id === ID.contentCompSettings);
        const algo = algorithm ? readUint(algorithm.data) : 0;
        if (algo === 0) track.encoding = { kind: 'zlib' };
        else if (algo === 3) track.encoding = { kind: 'strip', prefix: settings?.data ?? new Uint8Array(0) };
        else unsupportedEncoding = true;
      }
    }
  }
  if (track.type === SUBTITLE_TYPE) {
    if (!TEXT_CODECS.includes(track.codec)) track.unreadable = `its subtitles are ${pictureOrOther(track.codec)}, which can’t be read`;
    else if (unsupportedEncoding) track.unreadable = 'its subtitles are compressed or encrypted in a way that isn’t supported';
  }
  return track;
}

const pictureOrOther = (codec: string) =>
  /PGS|VOBSUB|DVBSUB|HDMV/i.test(codec) ? 'pictures (' + codec.replace(/^S_/, '') + ')' : `in a format that isn’t supported (${codec || 'unknown'})`;

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_BLOCK_BYTES * 4) {
      await reader.cancel();
      throw new SubtitleError('This file is damaged: a subtitle line is far too large.');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) (out.set(chunk, at), (at += chunk.length));
  return out;
}

interface RawBlock {
  track: number;
  /** Cluster time plus the block's own, in the timecode scale's units. */
  ticks: number;
  durationTicks: number | null;
  data: Uint8Array;
}

/** The blocks of the tracks in `wanted` inside one cluster; `end` is null for a cluster of unknown size. */
async function scanCluster(
  reader: Reader,
  start: number,
  end: number | null,
  wanted: ReadonlySet<number>,
): Promise<{ blocks: RawBlock[]; end: number }> {
  const blocks: RawBlock[] = [];
  let clusterTicks = 0;
  const limit = end ?? reader.size;
  let pos = start;

  /** A block at `dataStart` (its track number, a signed 16-bit time, flags, then the data): kept when its track is wanted. */
  const readBlock = async (dataStart: number, dataEnd: number): Promise<RawBlock | null> => {
    const head = await reader.read(dataStart, 12);
    const track = readSize(head, 0);
    if (!track || track.value === null || head.length < track.length + 3 || !wanted.has(track.value)) return null;
    const rel = (head[track.length] << 8) | head[track.length + 1];
    const signed = rel >= 0x8000 ? rel - 0x10000 : rel;
    const flags = head[track.length + 2];
    const bodyStart = dataStart + track.length + 3;
    // A laced block holds several frames; subtitle tracks don't use it.
    if ((flags & 0x06) !== 0 || dataEnd - bodyStart > MAX_BLOCK_BYTES || dataEnd <= bodyStart) return null;
    return { track: track.value, ticks: signed, durationTicks: null, data: (await reader.read(bodyStart, dataEnd - bodyStart)).slice() };
  };

  while (pos < limit) {
    const h = await reader.header(pos);
    if (!h) break;
    if (end === null && TOP_LEVEL.has(h.id)) break;
    if (h.size === null) throw new SubtitleError('This file is damaged: an element has no size.');
    const childEnd = Math.min(h.dataStart + h.size, reader.size);
    if (h.id === ID.timecode) clusterTicks = readUint(await reader.read(h.dataStart, Math.min(8, childEnd - h.dataStart)));
    else if (h.id === ID.simpleBlock) {
      const block = await readBlock(h.dataStart, childEnd);
      if (block) blocks.push(block);
    } else if (h.id === ID.blockGroup) {
      let block: RawBlock | null = null;
      let duration: number | null = null;
      let at = h.dataStart;
      while (at < childEnd) {
        const g = await reader.header(at);
        if (!g || g.size === null) break;
        const gEnd = Math.min(g.dataStart + g.size, childEnd);
        if (g.id === ID.block) block = await readBlock(g.dataStart, gEnd);
        else if (g.id === ID.blockDuration) duration = readUint(await reader.read(g.dataStart, Math.min(8, gEnd - g.dataStart)));
        at = gEnd;
      }
      if (block) blocks.push({ ...block, durationTicks: duration });
    }
    pos = childEnd;
  }
  return { blocks: blocks.map((b) => ({ ...b, ticks: b.ticks + clusterTicks })), end: pos };
}

/** Every readable subtitle track's blocks, and the tracks. Nothing is returned for a file with no readable track. */
async function scanFile(
  source: ByteSource,
  shouldStop: () => boolean,
): Promise<{ tracks: TrackInfo[]; blocks: Map<number, RawBlock[]>; scale: number } | null> {
  const reader = new Reader(source);
  const magic = await reader.read(0, 4);
  if (readUint(magic) !== ID.ebml || magic.length < 4) throw new SubtitleError('This is not a Matroska (.mkv) file.');

  let tracks: TrackInfo[] | null = null;
  let scale = DEFAULT_SCALE;
  const blocks = new Map<number, RawBlock[]>();
  let total = 0;
  const pending = new Set<Promise<void>>();
  let failure: unknown = null;

  const collect = (found: RawBlock[]) => {
    total += found.length;
    if (total > MAX_BLOCKS) throw new SubtitleError('This file has too many subtitle lines.');
    for (const block of found) {
      const list = blocks.get(block.track) ?? [];
      list.push(block);
      blocks.set(block.track, list);
    }
  };
  const schedule = async (start: number, end: number, wanted: Set<number>) => {
    while (pending.size >= PARALLEL_CLUSTERS) await Promise.race(pending);
    if (failure) throw failure;
    // Each cluster reads through a window of its own, so the clusters can be read at once.
    const task: Promise<void> = scanCluster(new Reader(source), start, end, wanted).then(
      ({ blocks: found }) => collect(found),
      (error: unknown) => {
        failure = failure ?? error;
      },
    );
    const tracked = task.finally(() => pending.delete(tracked));
    pending.add(tracked);
  };

  let pos = 0;
  while (pos < reader.size) {
    if (shouldStop()) return null;
    const top = await reader.header(pos);
    if (!top) break;
    if (top.id !== ID.segment) {
      if (top.size === null) break;
      pos = top.dataStart + top.size;
      continue;
    }
    const segmentEnd = top.size === null ? reader.size : Math.min(reader.size, top.dataStart + top.size);
    pos = top.dataStart;
    while (pos < segmentEnd) {
      if (shouldStop()) return null;
      const h = await reader.header(pos);
      if (!h) break;
      const end = h.size === null ? null : Math.min(h.dataStart + h.size, reader.size);
      if (h.id === ID.info && end !== null && end - h.dataStart <= MAX_ELEMENT_BYTES) {
        const info = await reader.read(h.dataStart, end - h.dataStart);
        const found = children(info).find((c) => c.id === ID.timecodeScale);
        if (found) scale = readUint(found.data) || DEFAULT_SCALE;
      } else if (h.id === ID.tracks && end !== null) {
        if (end - h.dataStart > MAX_ELEMENT_BYTES) throw new SubtitleError('This file’s track list is too large.');
        const bytes = (await reader.read(h.dataStart, end - h.dataStart)).slice();
        tracks = children(bytes)
          .filter((c) => c.id === ID.trackEntry)
          .map((c) => parseTrack(c.data))
          .filter((t) => t.type === SUBTITLE_TYPE);
      } else if (h.id === ID.cluster) {
        if (!tracks) throw new SubtitleError('This file lists its tracks after the video, which can’t be read.');
        const wanted = new Set(tracks.filter((t) => !t.unreadable).map((t) => t.number));
        // Nothing to read, so the clusters (the whole video) are never walked.
        if (wanted.size === 0) break;
        if (end !== null) {
          await schedule(h.dataStart, end, wanted);
          pos = end;
          continue;
        }
        while (pending.size > 0) await Promise.race(pending);
        const unknown = await scanCluster(reader, h.dataStart, null, wanted);
        collect(unknown.blocks);
        pos = unknown.end;
        continue;
      }
      if (end === null) break;
      pos = end;
    }
    break;
  }
  await Promise.all(pending);
  if (failure) throw failure;
  if (shouldStop()) return null;
  return { tracks: tracks ?? [], blocks, scale };
}

const pad = (n: number, width = 2) => String(Math.trunc(n)).padStart(width, '0');

function srtTime(ms: number): string {
  const t = Math.max(0, Math.round(ms));
  return `${pad(t / 3600000)}:${pad((t / 60000) % 60)}:${pad((t / 1000) % 60)},${pad(t % 1000, 3)}`;
}

function assTime(ms: number): string {
  const cs = Math.max(0, Math.round(ms / 10));
  return `${Math.trunc(cs / 360000)}:${pad((cs / 6000) % 60)}:${pad((cs / 100) % 60)}.${pad(cs % 100)}`;
}

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;

/** A line without a known length stays until the next one starts, at least 1 s and at most 5 s. */
const FALLBACK_MIN_MS = 1000;
const FALLBACK_MAX_MS = 5000;

interface Timed {
  startMs: number;
  endMs: number;
  text: string;
}

async function timedBlocks(track: TrackInfo, blocks: RawBlock[], scale: number): Promise<Timed[]> {
  const toMs = (ticks: number) => (ticks * scale) / 1_000_000;
  const decoded = await Promise.all(
    blocks.map(async (block) => {
      let data = block.data;
      if (track.encoding.kind === 'zlib') data = await inflate(data);
      else if (track.encoding.kind === 'strip') data = Uint8Array.from([...track.encoding.prefix, ...data]);
      return { startMs: toMs(block.ticks), duration: block.durationTicks === null ? null : toMs(block.durationTicks), text: utf8(data) };
    }),
  );
  decoded.sort((a, b) => a.startMs - b.startMs);
  return decoded.map((block, i) => {
    const next = decoded[i + 1]?.startMs;
    const fallback = Math.min(FALLBACK_MAX_MS, Math.max(FALLBACK_MIN_MS, next === undefined ? FALLBACK_MAX_MS : next - block.startMs));
    return { startMs: block.startMs, endMs: block.startMs + (block.duration !== null && block.duration > 0 ? block.duration : fallback), text: block.text };
  });
}

/** An ASS track's blocks (`ReadOrder,Layer,Style,Name,MarginL,MarginR,MarginV,Effect,Text`) as an `.ass` file: its header, then its lines. */
function assText(track: TrackInfo, lines: Timed[]): string {
  const header = utf8(track.private).replace(/^﻿/, '').replace(/\r\n?/g, '\n').trimEnd();
  const dialogue = lines.flatMap((line) => {
    const parts = line.text.replace(/\r\n?|\n/g, '\\N').split(',');
    if (parts.length < 9) return [];
    const [, layer, style, name, marginL, marginR, marginV, effect, ...rest] = parts;
    return [`Dialogue: ${layer},${assTime(line.startMs)},${assTime(line.endMs)},${style},${name},${marginL},${marginR},${marginV},${effect},${rest.join(',')}`];
  });
  return `${header}\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${dialogue.join('\n')}\n`;
}

/** A plain-text track as an `.srt` file; blank lines inside a line would end its cue, so they go. */
function srtText(lines: Timed[]): string {
  return lines
    .map((line, i) => `${i + 1}\n${srtTime(line.startMs)} --> ${srtTime(line.endMs)}\n${line.text.replace(/\r\n?/g, '\n').replace(/\n{2,}/g, '\n').trim()}\n`)
    .join('\n');
}

const JAPANESE_LANGUAGE = /^(ja|jp|jpn)(-|$)/i;
const JAPANESE_NAME = /日本語|japanese|\bjpn?\b|nihongo/i;
const UNKNOWN_LANGUAGE = /^(und|mis|mul|zxx)?$/i;

/** How well a track looks like the learner's Japanese dialogue, from its label alone. */
export function trackScore(track: Pick<MkvTrack, 'language' | 'name' | 'isDefault' | 'isForced'>): number {
  let score = 0;
  if (JAPANESE_LANGUAGE.test(track.language)) score += 100;
  else if (JAPANESE_NAME.test(track.name)) score += 80;
  else if (UNKNOWN_LANGUAGE.test(track.language)) score += 10;
  else return -1;
  if (track.isForced) score -= 30;
  if (/sign|song|karaoke|op\/ed|歌/i.test(track.name)) score -= 20;
  if (track.isDefault) score += 5;
  return score;
}

/** "English, German" for the message about a file with no Japanese track. */
const languagesOf = (tracks: MkvTrack[]) =>
  [...new Set(tracks.map((t) => t.name || t.language || 'unlabelled'))].slice(0, 4).join(', ');

/**
 * The Japanese subtitles of a Matroska file as the text of a subtitle file, or a `SubtitleError` saying what the file
 * has instead. `shouldStop` lets a caller give up (the video changed): null comes back then.
 */
export async function readMkvSubtitles(source: ByteSource, shouldStop: () => boolean = () => false): Promise<MkvSubtitles | null> {
  const scanned = await scanFile(source, shouldStop);
  if (!scanned) return null;
  const { tracks, blocks, scale } = scanned;
  const listed: MkvTrack[] = tracks.map(({ number, codec, language, name, isDefault, isForced, unreadable }) => ({
    number,
    codec,
    language,
    name,
    isDefault,
    isForced,
    unreadable,
  }));
  if (tracks.length === 0) throw new NoSubtitleTracks('This video has no subtitle tracks inside it.');
  const readable = tracks.filter((t) => !t.unreadable);
  if (readable.length === 0) {
    throw new SubtitleError(`This video’s subtitles can’t be read: ${tracks[0].unreadable}. Use a subtitle file (.srt, .ass) instead.`);
  }
  const candidates = readable
    .map((track) => ({ track, score: trackScore(track) }))
    .filter((c) => c.score >= 0)
    .sort((a, b) => b.score - a.score);
  let best: { track: TrackInfo; lines: Timed[]; japanese: number; score: number } | null = null;
  for (const { track, score } of candidates) {
    const lines = await timedBlocks(track, blocks.get(track.number) ?? [], scale);
    // An ASS block's text is its last field; a text track's is the whole.
    const japanese = lines.filter((line) => JAPANESE.test(track.codec === 'S_TEXT/UTF8' ? line.text : line.text.split(',').slice(8).join(','))).length;
    if (japanese === 0) continue;
    if (!best || score > best.score || (score === best.score && japanese > best.japanese)) best = { track, lines, japanese, score };
  }
  if (!best) {
    throw new SubtitleError(`This video has no Japanese subtitles inside it (it has: ${languagesOf(tracks)}). Use a subtitle file (.srt, .ass) instead.`);
  }
  const text = best.track.codec === 'S_TEXT/UTF8' ? srtText(best.lines) : assText(best.track, best.lines);
  return { text, track: listed.find((t) => t.number === best.track.number)!, tracks: listed };
}

/** Whether these first bytes are a Matroska / WebM file's (the EBML header's id). */
export const isMatroska = (head: Uint8Array) => head.length >= 4 && readUint(head.subarray(0, 4)) === ID.ebml;

export const isMatroskaName = (name: string) => /\.(mkv|mka|mks)$/i.test(name);
