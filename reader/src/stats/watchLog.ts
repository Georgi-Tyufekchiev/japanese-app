/**
 * Watch history on this PC (docs/pc-reader.md 4.10): seconds watched per video and day, and how much of each
 * video's words the learner knew when its track was read. `chrome.storage.local`, key `watchLog`, written by the
 * overlay's content script, read by Stats. Never user.db. Pure: log in, log out.
 */

export interface WatchSource {
  site: string;
  videoId: string;
  title: string;
  show: string | null;
}

export interface WatchEntry extends WatchSource {
  /** Local date -> seconds the video played that day. */
  seconds: Record<string, number>;
  /** Distinct words in the track, and how many were known when it was read (0 / 0 until read). */
  words: number;
  known: number;
  firstAt: string;
  at: string;
}

export interface WatchLog {
  version: 1;
  entries: Record<string, WatchEntry>;
}

export const MAX_ENTRIES = 300;
export const emptyWatchLog = (): WatchLog => ({ version: 1, entries: {} });
export const watchKey = (s: Pick<WatchSource, 'site' | 'videoId'>): string => `${s.site}:${s.videoId}`;

/** A watch-log entry's label: "show · title", unless the title already ends with it (a song's is "song · artist"). */
export function entryLabel(e: Pick<WatchSource, 'title' | 'show'>): string {
  return e.show && !e.title.endsWith(` · ${e.show}`) ? `${e.show} · ${e.title}` : e.title;
}

/** What Stats shows for a source: its title, else a plain name for its site (never the raw id, e.g. for songs met before titles were kept). */
export function sourceLabel(titles: ReadonlyMap<string, string>, key: string): string {
  const title = titles.get(key);
  if (title) return title;
  const site = key.slice(0, key.indexOf(':'));
  return site === 'applemusic' ? 'A song in Apple Music' : site === 'netflix' ? 'A Netflix title' : site === 'youtube' ? 'A YouTube video' : 'A video';
}

/** Cuts a label to `max` characters with an ellipsis, never in the middle of a surrogate pair. */
export function ellipsize(text: string, max: number): string {
  const chars = [...text];
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join('').trimEnd()}…`;
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** A stored value as a log; damaged entries are dropped, a foreign value throws (the store starts empty). */
export function validateWatchLog(value: unknown): WatchLog {
  const raw = value as { version?: unknown; entries?: unknown } | null;
  if (!raw || raw.version !== 1 || typeof raw.entries !== 'object' || raw.entries === null) throw new Error('Not a watch log');
  const entries: Record<string, WatchEntry> = {};
  for (const [key, item] of Object.entries(raw.entries)) {
    const e = item as Partial<WatchEntry> | null;
    if (!e || typeof e.site !== 'string' || typeof e.videoId !== 'string' || typeof e.title !== 'string') continue;
    if (!num(e.words) || !num(e.known) || typeof e.firstAt !== 'string' || typeof e.at !== 'string') continue;
    const seconds: Record<string, number> = {};
    for (const [day, s] of Object.entries(e.seconds ?? {})) if (/^\d{4}-\d{2}-\d{2}$/.test(day) && num(s)) seconds[day] = s;
    entries[key] = {
      site: e.site,
      videoId: e.videoId,
      title: e.title,
      show: typeof e.show === 'string' ? e.show : null,
      seconds,
      words: e.words,
      known: Math.min(e.known, e.words),
      firstAt: e.firstAt,
      at: e.at,
    };
  }
  return { version: 1, entries };
}

function upsert(log: WatchLog, source: WatchSource, at: string, change: (entry: WatchEntry) => WatchEntry): WatchLog {
  const key = watchKey(source);
  const old = log.entries[key] ?? { ...source, seconds: {}, words: 0, known: 0, firstAt: at, at };
  const entries = { ...log.entries, [key]: { ...change(old), title: source.title || old.title, show: source.show ?? old.show, at } };
  const keys = Object.keys(entries);
  if (keys.length > MAX_ENTRIES) {
    // Forget the longest-unwatched videos.
    keys.sort((a, b) => entries[a].at.localeCompare(entries[b].at));
    for (const gone of keys.slice(0, keys.length - MAX_ENTRIES)) delete entries[gone];
  }
  return { ...log, entries };
}

/** Adds `seconds` of playing to `day` for the video. */
export function withWatched(log: WatchLog, source: WatchSource, day: string, seconds: number, at: string): WatchLog {
  if (!(seconds > 0)) return log;
  return upsert(log, source, at, (e) => ({ ...e, seconds: { ...e.seconds, [day]: (e.seconds[day] ?? 0) + seconds } }));
}

/** Records the video's word counts (the latest reading wins: the learner's knowledge has moved on). */
export function withComprehension(log: WatchLog, source: WatchSource, words: number, known: number, at: string): WatchLog {
  if (!(words > 0)) return log;
  return upsert(log, source, at, (e) => ({ ...e, words, known: Math.min(known, words) }));
}

/** Minutes watched per local day, across every video. */
export function minutesByDay(log: WatchLog): Map<string, number> {
  const seconds = new Map<string, number>();
  for (const e of Object.values(log.entries))
    for (const [day, s] of Object.entries(e.seconds)) seconds.set(day, (seconds.get(day) ?? 0) + s);
  return new Map([...seconds].map(([day, s]) => [day, Math.round(s / 60)]));
}

export interface ShowSummary {
  show: string;
  minutes: number;
  /** Known share (0-100) of each video's words, in the order first watched. */
  episodes: { title: string; percent: number }[];
}

/** Per show (the channel or series): minutes watched and comprehension over its videos. Videos not yet read are left out of `episodes`. */
export function showSummaries(log: WatchLog): ShowSummary[] {
  const byShow = new Map<string, WatchEntry[]>();
  for (const e of Object.values(log.entries)) {
    const name = e.show ?? 'Other';
    byShow.set(name, [...(byShow.get(name) ?? []), e]);
  }
  return [...byShow]
    .map(([show, list]) => {
      const ordered = [...list].sort((a, b) => a.firstAt.localeCompare(b.firstAt));
      return {
        show,
        minutes: Math.round(ordered.reduce((sum, e) => sum + Object.values(e.seconds).reduce((a, b) => a + b, 0), 0) / 60),
        episodes: ordered.filter((e) => e.words > 0).map((e) => ({ title: e.title, percent: Math.round((e.known / e.words) * 100) })),
      };
    })
    .filter((s) => s.minutes > 0 || s.episodes.length > 0)
    .sort((a, b) => b.minutes - a.minutes);
}
