/**
 * What a video file's name says (docs/pc-sources.md V3): the show and the episode, for the memory of its subtitle timing
 * and for Stats, and the other files of its folder: the next episode, and the subtitle file that sits beside it. Pure.
 */

export const VIDEO_EXTENSIONS = ['.mp4', '.m4v', '.webm', '.mkv', '.mov', '.ogv'] as const;
export const VIDEO_ACCEPT = VIDEO_EXTENSIONS.join(',');
const SUBTITLE_PRIORITY = ['.ass', '.srt', '.vtt', '.ssa'] as const;

const lower = (name: string) => name.toLowerCase();
export const isVideoName = (name: string) => VIDEO_EXTENSIONS.some((ext) => lower(name).endsWith(ext));
export const isSubtitleFile = (name: string) => SUBTITLE_PRIORITY.some((ext) => lower(name).endsWith(ext));

const baseOf = (name: string) => name.replace(/\.[^./\\]{1,5}$/, '');

export interface FileDescription {
  /** The show or film, without release tags: null when the name is only an episode number. */
  show: string | null;
  season: number | null;
  episode: number | null;
  /** What to call it: "Show · 3" or the cleaned name. */
  title: string;
}

/** Release tags that end the title when there is no episode marker (resolution, source, codecs). */
const TAGS = /\b(\d{3,4}p|x26[45]|h\.?26[45]|hevc|web-?dl|web-?rip|blu-?ray|bdrip|bd|dvd|aac|flac|ac3|dts|10bit|8bit|multi|dual)\b.*$/i;
const SEPARATORS = /^[\s\-_.:·]+|[\s\-_.:·]+$/g;

const count = (text: string | undefined) => (text !== undefined && /^\d{1,3}$/.test(text) ? Number(text) : null);

/** The show and episode from names like `[Group] Show - 03 [1080p].mkv`, `Show.S01E03.1080p.mkv`, `Show 第3話.mp4`. */
export function describeFile(fileName: string): FileDescription {
  let name = baseOf(fileName).normalize('NFKC');
  // Scene names use dots for spaces.
  if (!name.includes(' ') && (name.match(/\./g) ?? []).length >= 2) name = name.replace(/\./g, ' ');
  name = name
    .replace(/_/g, ' ')
    // Release groups, hashes and tags in square brackets; round brackets only when they are tags (not a year).
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\(([^)]*)\)/g, (whole, inner: string) => (TAGS.test(inner) ? ' ' : whole))
    .replace(/\s+/g, ' ')
    .trim();

  let season: number | null = null;
  let episode: number | null = null;
  let show = name;
  let found: RegExpExecArray | null;
  if ((found = /\bS(\d{1,2})\s?E(\d{1,3})\b/i.exec(name))) {
    season = count(found[1]);
    episode = count(found[2]);
    show = name.slice(0, found.index);
  } else if ((found = /第\s?(\d{1,3})\s?[話回集]/.exec(name))) {
    episode = count(found[1]);
    show = name.slice(0, found.index);
  } else if ((found = /\b(?:episode|ep|e)\.?\s?(\d{1,3})\b/i.exec(name))) {
    episode = count(found[1]);
    show = name.slice(0, found.index);
  } else if ((found = /\s-\s(\d{1,3})(?:v\d)?(?=\s|$)/.exec(name))) {
    episode = count(found[1]);
    show = name.slice(0, found.index);
  } else if ((found = /\s(\d{1,3})(?:v\d)?$/.exec(name))) {
    episode = count(found[1]);
    show = name.slice(0, found.index);
  } else {
    show = name.replace(TAGS, '');
  }
  show = show.replace(TAGS, '').replace(SEPARATORS, '');
  const clean = show === '' ? null : show.slice(0, 120);
  const label = clean ?? baseOf(fileName).slice(0, 120);
  return { show: clean, season, episode, title: episode !== null ? `${label} · ${season !== null ? `S${season} ` : ''}${episode}` : label };
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
export const naturalCompare = (a: string, b: string) => collator.compare(a, b);

/** The folder's videos in watching order (episode 2 before episode 10). */
export const videosIn = (names: readonly string[]) => names.filter(isVideoName).sort(naturalCompare);

/**
 * The video `step` episodes from `current` (1: next, -1: before) among the folder's files, or null. When the folder
 * holds several shows, only the current show's files are walked.
 */
export function neighbour(names: readonly string[], current: string, step: 1 | -1): string | null {
  const videos = videosIn(names);
  const show = describeFile(current).show;
  const same = show ? videos.filter((v) => describeFile(v).show === show) : [];
  const walk = same.length >= 2 && same.includes(current) ? same : videos;
  const at = walk.indexOf(current);
  return at < 0 ? null : (walk[at + step] ?? null);
}

/**
 * The subtitle file that sits beside a video: the same name (`Show - 03.ass`) or the name and a language tag
 * (`Show - 03.ja.srt`, `.jpn.ass`); a Japanese tag wins over another language, then ASS over SRT over VTT.
 */
export function siblingSubtitle(names: readonly string[], video: string): string | null {
  const base = lower(baseOf(video));
  const candidates = names.filter((n) => isSubtitleFile(n) && (lower(baseOf(n)) === base || lower(n).startsWith(`${base}.`)));
  const score = (n: string) => {
    const tag = lower(baseOf(n)).slice(base.length);
    const japanese = /(^|\.)(ja|jp|jpn|japanese)(\.|$)/.test(tag) ? 0 : tag === '' ? 1 : 2;
    return japanese * 10 + SUBTITLE_PRIORITY.findIndex((ext) => lower(n).endsWith(ext));
  };
  return candidates.sort((a, b) => score(a) - score(b))[0] ?? null;
}
