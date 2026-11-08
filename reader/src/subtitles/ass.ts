import { finishCues, parseTimestamp } from './common';
import { MAX_FILE_CHARS, SubtitleError, normalizeLine, type Cue } from './types';

/** Advanced SubStation Alpha's default columns, for a file whose [Events] has no Format line. */
const DEFAULT_COLUMNS = ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];
const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
/** `{\p1}` starts a vector drawing (a shape, not text); `\p0` ends it. */
const DRAWING = /\\p[1-9]/;

/** A dialogue line's text: override blocks {…} dropped, \N and \n are line breaks, \h a space. */
function dialogueText(raw: string): string {
  return raw
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\[Nn]/g, '\n')
    .replace(/\\h/g, ' ');
}

/**
 * SubStation Alpha (`.ass`, `.ssa`) as fansubs and Jimaku make them (docs/pc-reader.md 6.5): the `Dialogue:` lines of
 * [Events], read by the columns its Format line names (the text is the last, and may hold commas). Styling and
 * override tags are dropped. Left out: comments, vector drawings, and lines with no Japanese in them (English signs,
 * karaoke romaji). Karaoke (`{\k20}`) is plain text once the tags go, and the copies typesetters stack for outlines
 * are merged by `finishCues`.
 */
export function parseAss(text: string): Cue[] {
  if (text.length > MAX_FILE_CHARS) throw new SubtitleError('This subtitle file is too large.');
  const cues: Cue[] = [];
  let inEvents = false;
  let columns = DEFAULT_COLUMNS;
  for (const line of normalizeLine(text.replace(/^﻿/, '')).split('\n')) {
    const section = /^\s*\[([^\]]+)\]\s*$/.exec(line);
    if (section) {
      inEvents = section[1].trim().toLowerCase() === 'events';
      continue;
    }
    if (!inEvents) continue;
    const format = /^\s*Format\s*:(.*)$/i.exec(line);
    if (format) {
      columns = format[1].split(',').map((name) => name.trim().toLowerCase());
      continue;
    }
    const dialogue = /^\s*Dialogue\s*:(.*)$/i.exec(line);
    if (!dialogue) continue;
    const textColumn = columns.indexOf('text');
    const startColumn = columns.indexOf('start');
    const endColumn = columns.indexOf('end');
    if (textColumn < 0 || startColumn < 0 || endColumn < 0) continue;
    // The text is the last column, so only the commas before it separate fields.
    const parts = dialogue[1].split(',');
    const fields = [...parts.slice(0, textColumn).map((p) => p.trim()), parts.slice(textColumn).join(',')];
    if (fields.length <= textColumn) continue;
    const start = parseTimestamp(fields[startColumn], 'cs');
    const end = parseTimestamp(fields[endColumn], 'cs');
    if (start === null || end === null) continue;
    const raw = fields[textColumn];
    if (DRAWING.test(raw)) continue;
    const body = dialogueText(raw).trim();
    if (body && JAPANESE.test(body)) cues.push({ startMs: start, endMs: end, text: body });
  }
  return finishCues(cues);
}
