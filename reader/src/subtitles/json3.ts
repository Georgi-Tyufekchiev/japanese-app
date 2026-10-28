import { MAX_CUES, MAX_FILE_CHARS, MAX_LINE_CHARS, SubtitleError, normalizeLine, type Cue } from './types';

interface Json3Event {
  tStartMs?: unknown;
  dDurationMs?: unknown;
  aAppend?: unknown;
  segs?: unknown;
}

/**
 * YouTube's json3 caption format (docs/pc-reader.md 6.5): `events`, each with a start, a duration and text
 * segments. Auto-generated tracks roll: each line is one event whose words are segments, and `aAppend` events only
 * add a line break, so they are skipped. Lines are sorted by start; overlapping ones are kept (`cueIndexAt` shows
 * the latest).
 */
export function parseJson3(text: string): Cue[] {
  if (text.length > MAX_FILE_CHARS) throw new SubtitleError('This subtitle track is too large.');
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    throw new SubtitleError('This is not a YouTube subtitle track.');
  }
  const events = (data as { events?: unknown } | null)?.events;
  if (!Array.isArray(events)) throw new SubtitleError('This is not a YouTube subtitle track.');
  const cues: Cue[] = [];
  for (const event of events as Json3Event[]) {
    if (!event || typeof event !== 'object' || event.aAppend || !Array.isArray(event.segs)) continue;
    if (typeof event.tStartMs !== 'number') continue;
    const line = normalizeLine(
      event.segs.map((seg: { utf8?: unknown } | null) => (typeof seg?.utf8 === 'string' ? seg.utf8 : '')).join(''),
    ).trim();
    if (!line) continue;
    if (cues.length === MAX_CUES) throw new SubtitleError('This subtitle track has too many lines.');
    const duration = typeof event.dDurationMs === 'number' && event.dDurationMs > 0 ? event.dDurationMs : 0;
    cues.push({ startMs: event.tStartMs, endMs: event.tStartMs + duration, text: line.slice(0, MAX_LINE_CHARS) });
  }
  return cues.sort((a, b) => a.startMs - b.startMs);
}
