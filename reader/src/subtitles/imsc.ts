import { parseXml, type XmlElement } from '../lyrics/xml';
import { MAX_CUES, MAX_FILE_CHARS, MAX_LINE_CHARS, SubtitleError, normalizeLine, type Cue } from './types';

interface Rates {
  tickRate: number;
  frameRate: number;
}

const OFFSET_TIME = /^(\d+(?:\.\d+)?)(h|m|s|ms|f|t)$/;
const CLOCK_TIME = /^(\d{2,}):(\d{2}):(\d{2}(?:\.\d+)?)(?::(\d+(?:\.\d+)?))?$/;
const UNIT_MS: Record<string, number> = { h: 3_600_000, m: 60_000, s: 1000, ms: 1 };

/**
 * A TTML time in ms: ticks (`227310416t`, over `ttp:tickRate`), an offset (`12.5s`, `500ms`, `2m`, `1h`, `10f`) or a
 * clock time (`00:01:02.500`, or `00:01:02:12` with frames). Null when the text is not a time.
 */
export function parseImscTime(text: string | undefined, rates: Rates): number | null {
  if (!text) return null;
  const value = text.trim();
  const offset = OFFSET_TIME.exec(value);
  if (offset) {
    const [, amount, unit] = offset;
    const ms = unit === 't' ? (Number(amount) / rates.tickRate) * 1000 : unit === 'f' ? (Number(amount) / rates.frameRate) * 1000 : Number(amount) * UNIT_MS[unit];
    return Math.round(ms);
  }
  const clock = CLOCK_TIME.exec(value);
  if (!clock) return null;
  const [, hours, minutes, seconds, frames] = clock;
  const ms = (Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)) * 1000 + (frames ? (Number(frames) / rates.frameRate) * 1000 : 0);
  return Math.round(ms);
}

type RubyRole = 'container' | 'base' | 'text' | 'delimiter';
const ROLES: readonly string[] = ['container', 'base', 'text', 'delimiter', 'baseContainer', 'textContainer'];

/**
 * The ruby role of each style (`tts:ruby`), following styles that refer to other styles. Netflix numbers its styles
 * per file (style1 / style6 / style12 can all be containers), so roles are read from the definitions, never the ids.
 */
function rubyRoles(root: XmlElement): Map<string, RubyRole> {
  const styles = new Map<string, XmlElement>();
  const collect = (element: XmlElement) => {
    for (const child of element.children) {
      if (typeof child === 'string') continue;
      if (child.name === 'style' && child.attrs.id) styles.set(child.attrs.id, child);
      else collect(child);
    }
  };
  const head = root.children.find((c): c is XmlElement => typeof c !== 'string' && c.name === 'head');
  if (head) collect(head);
  const roles = new Map<string, RubyRole>();
  const roleOf = (id: string, depth: number): RubyRole | null => {
    const style = styles.get(id);
    if (!style || depth > 8) return null;
    const own = style.attrs.ruby;
    if (own && ROLES.includes(own)) return normaliseRole(own);
    for (const ref of (style.attrs.style ?? '').split(/\s+/).filter(Boolean)) {
      const inherited = roleOf(ref, depth + 1);
      if (inherited) return inherited;
    }
    return null;
  };
  for (const id of styles.keys()) {
    const role = roleOf(id, 0);
    if (role) roles.set(id, role);
  }
  return roles;
}

/** TTML's `baseContainer` and `textContainer` hold what their single base or text holds. */
const normaliseRole = (role: string): RubyRole => (role === 'baseContainer' ? 'base' : role === 'textContainer' ? 'text' : (role as RubyRole));

function roleOfSpan(span: XmlElement, roles: Map<string, RubyRole>): RubyRole | null {
  if (span.attrs.ruby && ROLES.includes(span.attrs.ruby)) return normaliseRole(span.attrs.ruby);
  for (const id of (span.attrs.style ?? '').split(/\s+/)) {
    const role = roles.get(id);
    if (role) return role;
  }
  return null;
}

/**
 * A `<p>`'s text and the readings its ruby gives, as offsets into the text. Layout whitespace becomes one space,
 * never at the start of a row; `<br>` is a line break (cleaning joins the rows later).
 */
function readCue(p: XmlElement, roles: Map<string, RubyRole>): { text: string; ruby: NonNullable<Cue['ruby']> } {
  let text = '';
  const ruby: NonNullable<Cue['ruby']> = [];
  const add = (raw: string) => {
    const chunk = normalizeLine(raw).replace(/[ \t\n]+/g, ' ');
    text += text === '' || text.endsWith('\n') || text.endsWith(' ') ? chunk.replace(/^ /, '') : chunk;
  };
  const lineBreak = () => {
    text = text.replace(/ +$/, '') + '\n';
  };
  const plain = (element: XmlElement, skipRuby: boolean) => {
    for (const child of element.children) {
      if (typeof child === 'string') add(child);
      else if (child.name === 'br') lineBreak();
      else if (child.name === 'span') {
        const role = roleOfSpan(child, roles);
        if (skipRuby && (role === 'text' || role === 'delimiter')) continue;
        plain(child, skipRuby);
      }
    }
  };
  const walk = (element: XmlElement) => {
    for (const child of element.children) {
      if (typeof child === 'string') add(child);
      else if (child.name === 'br') lineBreak();
      else if (child.name === 'span') {
        const role = roleOfSpan(child, roles);
        if (role === 'text' || role === 'delimiter') continue;
        if (role !== 'container') {
          walk(child);
          continue;
        }
        // The base's text goes into the line; the reading becomes a hint over it.
        const start = text.length;
        let reading = '';
        for (const part of child.children) {
          if (typeof part === 'string') add(part);
          else if (part.name === 'span') {
            const partRole = roleOfSpan(part, roles);
            if (partRole === 'text') reading += textOfRuby(part);
            else if (partRole !== 'delimiter') plain(part, true);
          }
        }
        const end = text.trimEnd().length;
        const kana = normalizeLine(reading).replace(/\s+/g, '');
        if (kana && end > start) ruby.push({ start, end, reading: kana });
      }
    }
  };
  walk(p);
  return { text: text.trimEnd(), ruby };
}

const textOfRuby = (element: XmlElement): string =>
  element.children.map((c) => (typeof c === 'string' ? c : c.name === 'br' ? '' : textOfRuby(c))).join('');

/**
 * IMSC 1.1 / TTML text subtitles, as Netflix serves them (docs/pc-reader.md 4.1.1): `<p begin end>` cues with times in
 * ticks over `ttp:tickRate` (or offsets, or clock times), ruby (`tts:ruby` container / base / text) turned into
 * reading hints, `<br>` kept as a line break. Styling and regions are dropped. Refused: files past the size limit, too
 * many cues, or anything that is not TTML.
 */
export function parseImsc(source: string): Cue[] {
  if (source.length > MAX_FILE_CHARS) throw new SubtitleError('This subtitle track is too large.');
  let root: XmlElement;
  try {
    root = parseXml(source.replace(/^﻿/, ''));
  } catch {
    throw new SubtitleError('This subtitle track could not be read.');
  }
  if (root.name !== 'tt') throw new SubtitleError('This is not a TTML subtitle track.');
  const frameRate = Number(root.attrs.frameRate) > 0 ? Number(root.attrs.frameRate) : 30;
  const tickRate = Number(root.attrs.tickRate) > 0 ? Number(root.attrs.tickRate) : 1;
  const rates = { tickRate, frameRate };
  const roles = rubyRoles(root);

  const cues: Cue[] = [];
  // Times on a <body> or <div> start their children's (TTML's parallel time containers).
  const collect = (element: XmlElement, offsetMs: number) => {
    for (const child of element.children) {
      if (typeof child === 'string') continue;
      const begin = parseImscTime(child.attrs.begin, rates);
      if (child.name === 'div') {
        collect(child, offsetMs + (begin ?? 0));
        continue;
      }
      if (child.name !== 'p' || begin === null) continue;
      const end = parseImscTime(child.attrs.end, rates);
      const dur = parseImscTime(child.attrs.dur, rates);
      const { text, ruby } = readCue(child, roles);
      if (!text.trim()) continue;
      if (cues.length === MAX_CUES) throw new SubtitleError('This subtitle track has too many lines.');
      const startMs = offsetMs + begin;
      const endMs = end !== null ? offsetMs + end : dur !== null ? startMs + dur : startMs;
      const cue: Cue = { startMs, endMs: Math.max(startMs, endMs), text: text.slice(0, MAX_LINE_CHARS) };
      const kept = ruby.filter((r) => r.end <= cue.text.length);
      if (kept.length > 0) cue.ruby = kept;
      cues.push(cue);
    }
  };
  const body = root.children.find((c): c is XmlElement => typeof c !== 'string' && c.name === 'body');
  if (body) collect(body, parseImscTime(body.attrs.begin, rates) ?? 0);
  return cues.sort((a, b) => a.startMs - b.startMs);
}
