import { sha256 } from './sha256';

/**
 * The file that carries a song's prepared English from Onigi Reader to the phone (docs/songs.md 16;
 * docs/local-japanese-quality.md 6). It holds hashes, line numbers and the PC's AI English, never a lyric line, a
 * human translation or anything about the learner. It is outside data: a file is taken whole or refused, and all it can
 * ever give is English to show with ✦. Nothing in it can say that a line may be asked, or what a word means.
 *
 * `songKey` and `contextKey` are those of `scripts/japanese-quality/offline-policy.mjs` (vectors in `offline-vectors.json`).
 */

export const HINT_KIND = 'onigi-song-english';
export const HINT_VERSION = 1;
/** The numbering of `rows`: the lines as `parseLrc` gives them, before the phone drops and renumbers any. */
export const HINT_PARSER = 'lrc-v1';
export const MAX_HINT_BYTES = 512 * 1024;
export const MAX_HINT_ROWS = 1000;
export const MAX_HINT_CHARS = 200;

const hash = (data: unknown): string => sha256(JSON.stringify(data));

export const songKey = (source: string, texts: readonly string[]): string => hash(['jp-song-v1', source, texts.map((t) => t.normalize('NFC'))]);

export const contextKey = (texts: readonly string[], i: number): string =>
  hash(['jp-context-v1', ...[i - 1, i, i + 1].map((n) => texts[n]?.normalize('NFC') ?? null)]);

/** What the English was made with; its hash is the pack's `profile`. */
export interface HintProfile {
  digest: string;
  model: string;
  template: string;
  ollama: string;
  prompt: string;
  schema: string;
  options: Record<string, number>;
  think: false;
  language: 'en';
  normalization: 'nfc-v1';
}

export const profileKey = (p: HintProfile): string =>
  hash(['jp-profile-v1', p.digest, p.model, p.template, p.ollama, p.prompt, p.schema, p.options, p.think, p.language, p.normalization]);

export interface HintRow {
  /** The line's place in `parseLrc`'s lines. */
  index: number;
  context: string;
  english: string;
  /** Kept in the format for a later veto on questions. Version 1 makes none, so a file with one is from a newer reader. */
  withhold: false;
}

export interface HintPack {
  schema: 1;
  song: string;
  /** Null: nothing in the file depends on a dictionary build. */
  dictionary: null;
  parser: typeof HINT_PARSER;
  profile: string;
  rows: HintRow[];
}

export interface HintFile {
  kind: typeof HINT_KIND;
  version: typeof HINT_VERSION;
  /** `lrclib:<id>`, the record the PC read. */
  source: string;
  profile: HintProfile;
  /** SHA-256 of the pack's JSON: finds a damaged file. It proves nothing about who made it. */
  digest: string;
  pack: HintPack;
}

/**
 * `too-large`; `not-hints`: some other file; `newer`: a later format; `damaged`: one of ours, changed or cut short.
 */
export type HintFileProblem = 'too-large' | 'not-hints' | 'newer' | 'damaged';

export class HintFileError extends Error {
  constructor(readonly code: HintFileProblem) {
    super(code);
    this.name = 'HintFileError';
  }
}

const SOURCE = /^lrclib:([1-9]\d{0,15})$/;
const DIGEST = /^[0-9a-f]{64}$/;
const UNSAFE = /[\p{Cc}\p{Cf}\p{Cs}\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}<>]/u;

/** Plain English that may be shown: short, one line, no markup, no hidden characters, no Japanese. */
export const isHintEnglish = (text: unknown): text is string =>
  typeof text === 'string' && text.trim() !== '' && text.length <= MAX_HINT_CHARS && /[a-zA-Z]/.test(text) && !UNSAFE.test(text);

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const hasKeys = (x: Record<string, unknown>, keys: readonly string[]): boolean => Object.keys(x).sort().join('|') === [...keys].sort().join('|');
const isDigest = (x: unknown): x is string => typeof x === 'string' && DIGEST.test(x);
const isShort = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 200;

function isProfile(x: unknown): x is HintProfile {
  return (
    isObject(x) &&
    hasKeys(x, ['digest', 'model', 'template', 'ollama', 'prompt', 'schema', 'options', 'think', 'language', 'normalization']) &&
    [x.digest, x.template, x.prompt, x.schema].every(isDigest) &&
    isShort(x.model) &&
    // shown on the phone
    !/[\p{Cc}\p{Cf}\p{Cs}<>]/u.test(x.model) &&
    isShort(x.ollama) &&
    isObject(x.options) &&
    Object.keys(x.options).length <= 50 &&
    Object.values(x.options).every((v) => typeof v === 'number') &&
    x.think === false &&
    x.language === 'en' &&
    x.normalization === 'nfc-v1'
  );
}

/** A pack this version reads: true, false for a broken one, 'newer' for one that says more than version 1 can. */
function packState(x: unknown): boolean | 'newer' {
  if (!isObject(x) || !hasKeys(x, ['schema', 'song', 'dictionary', 'parser', 'profile', 'rows'])) return false;
  if (x.schema !== 1 || x.dictionary !== null || x.parser !== HINT_PARSER) return 'newer';
  if (!isDigest(x.song) || !isDigest(x.profile) || !Array.isArray(x.rows) || x.rows.length < 1 || x.rows.length > MAX_HINT_ROWS) return false;
  let last = -1;
  for (const row of x.rows as unknown[]) {
    if (!isObject(row) || !hasKeys(row, ['index', 'context', 'english', 'withhold'])) return false;
    if (row.withhold === true || row.english === null) return 'newer';
    // In order, so no line comes twice.
    if (typeof row.index !== 'number' || !Number.isSafeInteger(row.index) || row.index <= last) return false;
    if (!isDigest(row.context) || row.withhold !== false || !isHintEnglish(row.english)) return false;
    last = row.index;
  }
  return true;
}

/** The file's text, for a song's shown rows. `texts` are all its lines, as `parseLrc` gives them. Null: nothing to send. */
export function writeHintFile(source: string, texts: readonly string[], profile: HintProfile, rows: readonly { index: number; english: string }[]): string | null {
  const kept = rows.filter((r) => texts[r.index] !== undefined && isHintEnglish(r.english)).sort((a, b) => a.index - b.index);
  const { digest, model, template, ollama, prompt, schema, options } = profile;
  const own: HintProfile = { digest, model, template, ollama, prompt, schema, options, think: false, language: 'en', normalization: 'nfc-v1' };
  const pack: HintPack = {
    schema: 1,
    song: songKey(source, texts),
    dictionary: null,
    parser: HINT_PARSER,
    profile: profileKey(own),
    rows: kept.map((r) => ({ index: r.index, context: contextKey(texts, r.index), english: r.english, withhold: false })),
  };
  const file: HintFile = { kind: HINT_KIND, version: HINT_VERSION, source, profile: own, digest: hash(pack), pack };
  const text = JSON.stringify(file);
  try {
    readHintFile(text);
    return text;
  } catch {
    return null;
  }
}

/** Reads a file, or throws `HintFileError`. Whether it fits a song is `hintsFit`'s to say. */
export function readHintFile(text: string): HintFile {
  if (text.length > MAX_HINT_BYTES || new TextEncoder().encode(text).length > MAX_HINT_BYTES) throw new HintFileError('too-large');
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    // cut short, or never one of ours
    throw new HintFileError(text.startsWith(`{"kind":"${HINT_KIND}"`) ? 'damaged' : 'not-hints');
  }
  if (!isObject(file) || file.kind !== HINT_KIND) throw new HintFileError('not-hints');
  if (file.version !== HINT_VERSION) throw new HintFileError(typeof file.version === 'number' && file.version > HINT_VERSION ? 'newer' : 'damaged');
  // As written: a key given twice, or anything the parser would quietly drop, is a changed file.
  if (JSON.stringify(file) !== text) throw new HintFileError('damaged');
  if (!isObject(file.pack) || file.digest !== hash(file.pack)) throw new HintFileError('damaged');
  const state = packState(file.pack);
  if (state === 'newer') throw new HintFileError('newer');
  const id = typeof file.source === 'string' ? SOURCE.exec(file.source)?.[1] : undefined;
  if (!state || !hasKeys(file, ['kind', 'version', 'source', 'profile', 'digest', 'pack']) || !id || !Number.isSafeInteger(Number(id))) throw new HintFileError('damaged');
  const pack = file.pack as unknown as HintPack;
  if (!isProfile(file.profile) || profileKey(file.profile) !== pack.profile) throw new HintFileError('damaged');
  return file as unknown as HintFile;
}

/**
 * Whether the file's lines are exactly these, in this order, each beside the same neighbours. The words decide, not the
 * LRCLIB number: the same lyrics are there under several numbers, and never the title.
 */
export function hintsFit(file: Pick<HintFile, 'source' | 'pack'>, texts: readonly string[]): boolean {
  return songKey(file.source, texts) === file.pack.song && file.pack.rows.every((r) => r.index < texts.length && r.context === contextKey(texts, r.index));
}
