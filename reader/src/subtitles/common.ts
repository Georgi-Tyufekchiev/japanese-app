import { MAX_CUES, MAX_LINE_CHARS, SubtitleError, type Cue } from './types';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' };

/** The markup subtitle files carry inside a line: HTML-like tags (<i>, <font>, <c.x>, <00:01.000>) and their entities. */
export function stripTags(text: string): string {
  return text
    .replace(/<[^>\n]*>/g, '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, name: string) => {
      if (name[0] === '#') {
        const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
      }
      return ENTITIES[name.toLowerCase()] ?? whole;
    });
}

/** hours:minutes:seconds with , or . and 1-3 digits of fraction (hours optional, for WebVTT), or centiseconds in ASS. */
export function parseTimestamp(value: string, fractionUnit: 'ms' | 'cs' = 'ms'): number | null {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(value.trim());
  if (!m) return null;
  const fraction = m[4] ? Number(m[4].padEnd(fractionUnit === 'cs' ? 2 : 3, '0').slice(0, fractionUnit === 'cs' ? 2 : 3)) * (fractionUnit === 'cs' ? 10 : 1) : 0;
  return ((Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + fraction;
}

/** How far back a line is looked for when merging the same text shown twice at once. */
const DUPLICATE_LOOKBACK = 6;

/**
 * Every parser's end: sorted by start, an end that comes before its start fixed, lines past the limits refused or
 * cut, and the same text shown twice at once (typesetters stack copies of a line for outlines and shadows, and the
 * same line comes again for each speaker's track) merged into one.
 */
export function finishCues(cues: Cue[]): Cue[] {
  const sorted = cues
    .filter((cue) => cue.text.trim() !== '')
    .map((cue) => ({ ...cue, text: cue.text.trim().slice(0, MAX_LINE_CHARS), endMs: Math.max(cue.endMs, cue.startMs) }))
    .sort((a, b) => a.startMs - b.startMs);
  const out: Cue[] = [];
  for (const cue of sorted) {
    let merged = false;
    for (let i = out.length - 1; i >= 0 && i >= out.length - DUPLICATE_LOOKBACK; i--) {
      if (out[i].text === cue.text && cue.startMs <= out[i].endMs) {
        out[i] = { ...out[i], endMs: Math.max(out[i].endMs, cue.endMs) };
        merged = true;
        break;
      }
    }
    if (merged) continue;
    if (out.length === MAX_CUES) throw new SubtitleError('This subtitle file has too many lines.');
    out.push(cue);
  }
  return out;
}

const TIMING = /^\s*(\S+)\s*-->\s*(\S+)/;

/**
 * The cues of SubRip and WebVTT, which share their shape: a timing line `start --> end` (cue settings after the end are
 * ignored) starts a cue, its text is the lines after it up to a blank one. Read by lines, not by blank-line blocks, so
 * a separator with spaces in it, or no separator at all, doesn't merge two cues: the number line that comes right
 * before the next timing line is not text. Everything outside a cue (the WEBVTT header, notes, styles, ids, numbers)
 * is skipped.
 */
export function parseTimedBlocks(text: string, options: { stripBraces?: boolean } = {}): Cue[] {
  const cues: Cue[] = [];
  let current: { start: number; end: number; lines: string[] } | null = null;
  const flush = (beforeTiming: boolean) => {
    if (!current) return;
    // Without a blank line between cues, the next cue's number is the last line of this one.
    if (beforeTiming && current.lines.length > 1 && /^\s*\d+\s*$/.test(current.lines[current.lines.length - 1])) current.lines.pop();
    let body = current.lines.join('\n');
    if (options.stripBraces) body = body.replace(/\{\\[^}]*\}/g, '');
    body = stripTags(body).trim();
    if (body) cues.push({ startMs: current.start, endMs: current.end, text: body });
    current = null;
  };
  for (const line of text.replace(/^\ufeff/, '').split('\n')) {
    const m = TIMING.exec(line);
    const start = m ? parseTimestamp(m[1]) : null;
    const end = m ? parseTimestamp(m[2]) : null;
    if (m && start !== null && end !== null) {
      flush(true);
      current = { start, end, lines: [] };
    } else if (line.trim() === '') flush(false);
    else current?.lines.push(line);
  }
  flush(false);
  return finishCues(cues);
}
