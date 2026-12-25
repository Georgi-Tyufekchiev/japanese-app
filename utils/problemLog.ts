/**
 * The problem log's rules: what an entry is, what is cut out of it, when a late tick is a freeze and when a marker left
 * behind means the app died. The files, timers and hooks are in services/problemLog.ts.
 */

export type ProblemKind = 'froze' | 'closed' | 'error' | 'slow';

export interface ProblemEntry {
  /** ISO time. */
  at: string;
  kind: ProblemKind;
  title: string;
  /** A route pattern (`/words/[id]`), never a param. */
  screen: string;
  detail?: string;
  trail?: string[];
  version: string;
  /** How often it happened within a minute of `at`; absent for once. */
  count?: number;
}

/** What was going on, rewritten while the app runs; still 'open' at the next start = it died in front. */
export interface Marker {
  screen: string;
  since: string;
  alive: string;
  state: 'open' | 'away';
  trail: string[];
  version: string;
}

export const MAX_ENTRIES = 100;
export const TRAIL_LENGTH = 12;
export const MAX_TEXT = 1500;
export const BEAT_MS = 1000;
/** A tick later than this is a freeze. */
export const FREEZE_MS = 2000;
/** A gap longer than this is the phone having slept, not a freeze anybody sat through. */
export const MAX_FREEZE_MS = 10 * 60_000;
export const SLOW_MS = 3000;
export const WAITING_MS = 10_000;
const SAME_MS = 60_000;

/** Seconds the JS thread was blocked between two ticks, or null. */
export function freezeSeconds(lastTick: number, now: number): number | null {
  const late = now - lastTick - BEAT_MS;
  return late > FREEZE_MS && late < MAX_FREEZE_MS ? Math.round(late / 1000) : null;
}

/** Takes out what must not be kept: keys, addresses, queries, and Japanese (an error can quote a lyric). */
export function redact(text: string, max = MAX_TEXT): string {
  return (
    text
      // Bounded first, so a huge message can't make the patterns below slow.
      .slice(0, max * 3)
      .replace(/\bBearer\s+[\w.~+/=-]+/gi, 'Bearer [key]')
      .replace(/\bsk-[\w-]{4,}/g, '[key]')
      .replace(/[\w.+-]{1,64}@[\w-]{1,64}(?:\.[\w-]{1,64})+/g, '[email]')
      .replace(/([a-z][\w+.-]{0,20}:\/\/[^\s?#"'<>]*)[?#][^\s"'<>)]*/gi, '$1?…')
      .replace(/\?[\w%.-]{1,64}=[^\s"'<>)]*/g, '?…')
      .replace(/[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef\u{20000}-\u{3ffff}]+/gu, '…')
      .slice(0, max)
  );
}

/** A statement as it may be logged: its first 120 characters, with no quoted value in it. */
export function sqlLabel(source: string): string {
  const text = source
    .slice(0, 600)
    // `|$`: the cut above may have left a quote open.
    .replace(/'(?:[^']|'')*(?:'|$)/g, "'?'")
    .replace(/\s+/g, ' ')
    .trim();
  return redact(text, 120);
}

/** The message and where the stack starts. */
export function errorDetail(error: unknown): string {
  const e = error as { name?: unknown; message?: unknown; stack?: unknown } | null | undefined;
  const message = typeof e?.message === 'string' ? `${typeof e.name === 'string' ? e.name : 'Error'}: ${e.message}` : String(error);
  const stack = typeof e?.stack === 'string' ? e.stack : '';
  const frames = stack
    .slice(0, MAX_TEXT * 3)
    .split('\n')
    .filter((line) => /^\s*at /.test(line))
    .slice(0, 8);
  return redact([message.slice(0, 600), ...frames].join('\n'));
}

/**
 * Newest first, at most `MAX_ENTRIES`. The same thing again within a minute is counted on the entry there is; a freeze
 * is always its own.
 */
export function addEntry(entries: readonly ProblemEntry[], entry: ProblemEntry): { entries: ProblemEntry[]; repeat: boolean } {
  const at = Date.parse(entry.at);
  const same =
    entry.kind === 'error' || entry.kind === 'slow'
      ? entries.findIndex(
          (e) => e.kind === entry.kind && e.title === entry.title && e.detail === entry.detail && at - Date.parse(e.at) < SAME_MS,
        )
      : -1;
  if (same < 0) return { entries: [entry, ...entries].slice(0, MAX_ENTRIES), repeat: false };
  const next = [...entries];
  next[same] = { ...next[same], count: (next[same].count ?? 1) + 1 };
  return { entries: next, repeat: true };
}

/** The entry for a marker still 'open' at a start. */
export function closedEntry(marker: Marker): ProblemEntry | null {
  if (marker.state !== 'open') return null;
  return {
    at: marker.alive,
    kind: 'closed',
    title: 'Closed while in use',
    screen: marker.screen,
    detail: `In use since ${whenText(marker.since)}. Last sign of life ${whenText(marker.alive)}.`,
    trail: marker.trail,
    version: marker.version,
  };
}

const isText = (value: unknown): value is string => typeof value === 'string';
const isTime = (value: unknown): value is string => isText(value) && !Number.isNaN(Date.parse(value));

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** A broken file reads as empty. */
export function parseLog(text: string): ProblemEntry[] {
  const raw = parseJson(text);
  if (!Array.isArray(raw)) return [];
  return (raw as Partial<ProblemEntry>[])
    .filter((e) => !!e && isTime(e.at) && isText(e.kind) && isText(e.title) && isText(e.screen) && isText(e.version))
    .slice(0, MAX_ENTRIES) as ProblemEntry[];
}

export function parseMarker(text: string): Marker | null {
  const m = parseJson(text) as Partial<Marker> | null;
  if (!m || !isText(m.screen) || !isTime(m.since) || !isTime(m.alive) || !isText(m.version) || !Array.isArray(m.trail)) return null;
  if (m.state !== 'open' && m.state !== 'away') return null;
  return m as Marker;
}

/** `useSegments()` as a route pattern: groups and `index` dropped. */
export function routeOf(segments: readonly string[]): string {
  return `/${segments.filter((s) => !/^\(.*\)$/.test(s) && s !== 'index').join('/')}`;
}

const SCREEN_NAMES: Record<string, string> = {
  '/': 'Today',
  '/lessons': 'Lessons',
  '/lessons/[n]': 'Lesson',
  '/lesson/[n]': 'Lesson',
  '/kanji': 'Kanji',
  '/kanji/[literal]': 'Kanji page',
  '/words': 'Words',
  '/words/[id]': 'Word',
  '/word/[id]': 'Word',
  '/my-words': 'My words',
  '/words/my-words': 'My words',
  '/lists': 'Lists',
  '/lists/[id]': 'List',
  '/songs': 'Songs',
  '/songs/add': 'Add song',
  '/reels': 'Reels',
  '/gaps': 'Gap game',
  '/saved-lines': 'Saved lines',
  '/words/saved-lines': 'Saved lines',
  '/saved-line/[key]': 'Saved line',
  '/words/saved-line/[key]': 'Saved line',
  '/review': 'Review',
  '/stats': 'Stats',
  '/most-met': 'Most met',
  '/settings': 'Settings',
  '/ai-help': 'AI help',
  '/ai-style': 'How it explains',
  '/ai-songs': 'Prepare songs',
  '/problem-log': 'Problem log',
  '/session': 'Review session',
  '/flashcards': 'Flashcards',
  '/practice-session': 'Practice',
  '/practice/[literal]': 'Writing',
  '/sheet/[literal]': 'Writing sheet',
  '/grammar-drill': 'Grammar drill',
  '/number-listening': 'Number listening',
  '/drills/words': 'Word drill',
  '/journey': 'Tama’s journey',
};

/** The screen's plain name; the route itself when it has none. */
export function screenName(route: string): string {
  return SCREEN_NAMES[route.replace(/^\/over(?=\/)/, '')] ?? route;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n: number) => String(n).padStart(2, '0');

/** "25 Dec, 18:42", in the phone's time. */
export function whenText(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}

export const clockText = (at: Date): string => `${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}`;

/** The .txt that Share sends. */
export function shareText(entries: readonly ProblemEntry[], header: readonly string[]): string {
  const blocks = entries.map((e) =>
    [
      `${e.title}${e.count ? ` (${e.count} times)` : ''}`,
      `${screenName(e.screen)} (${e.screen}) · ${whenText(e.at)} · ${e.at} · app ${e.version}`,
      ...(e.detail ? [e.detail] : []),
      ...(e.trail?.length ? ['Before it:', ...e.trail.map((t) => `  ${t}`)] : []),
    ].join('\n'),
  );
  return [header.join('\n'), ...blocks].join('\n\n') + '\n';
}
