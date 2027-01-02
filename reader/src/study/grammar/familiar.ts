/**
 * The examples the learner knows, for a pattern (or another thing to find in a sentence): the line they came from,
 * two of their own sentences, one from the corpus. The services' lists break down every candidate; this one reads
 * candidates newest first, a page at a time, and stops when there is enough, so a large library stays quick.
 */
import { breakDownTexts, getBreakdownHistory, hasDefaultAnalysis, type SentenceBreakdown } from '@/services/db/breakdown';
import { getDatabase } from '@/services/db/connection';
import { getPatternExamples, type PatternExample } from '@/services/db/grammar';
import { getSavedLine, toSavedLine } from '@/services/db/savedLines';
import { findPattern, insideSetPhrase, searchTerms, type GrammarPattern } from '@/utils/grammarPatterns';
import { hasLineTime, isAiTranslation, lineTime, savedLineUrl, SOURCES, type SavedLine } from '@/utils/savedLines';
import type { Piece } from '@/utils/sentence';

import { sentenceText } from '../../db/sentenceIndex';
import type { Origin } from '../trail';

export const originId = (origin: Origin | undefined): string =>
  !origin ? '' : origin.kind === 'line' ? origin.lineKey : `${origin.lineKey ?? ''}\n${origin.text}`;

/** One moment a text was saved: the records of that moment (the same line kept for two words), best first. */
export interface Occurrence {
  keys: string[];
  /** "Title · 1:02". */
  source: string;
  /** What makes two moments the same video, song or page. */
  sourceId: string;
  /** Where the video says it, when a link can. */
  url: string | null;
  english: string | null;
  englishAi: boolean;
}

export interface Example extends PatternExample {
  /** The text without readings in brackets (`sentenceText`): stable through a refresh, and one row however often it was saved. */
  key: string;
  source: string;
  sourceId: string;
  /** The saved line whose clip the row plays; null for a sentence that is not saved. */
  clipKey: string | null;
  /** Every record of the moment shown, `clipKey` first. */
  keys: string[];
  url: string | null;
  /** The other moments the same text was saved at. */
  occurrences: Occurrence[];
  /** The breakdown itself is not sure of this stretch, so surer examples come first. */
  uncertain: boolean;
}

/** Where the next page of the learner's lines starts. */
export interface Cursor {
  offset: number;
  done: boolean;
}

export interface Familiar {
  origin: Example | null;
  mine: Example[];
  other: Example | null;
  /** Found on the way and not shown yet. */
  more: Example[];
  /** There may be more of the learner's lines than were read. */
  cursor: Cursor;
}

export type Matcher = (breakdown: SentenceBreakdown) => number[];

/** What to look for: the texts that make a line worth breaking down, and the check on the breakdown. */
export interface Wanted {
  search: readonly string[];
  match: Matcher;
}

/** The pattern as a line's grammar list has it (`patternsInLine`): not inside a set phrase. */
export function wantedPattern(pattern: GrammarPattern): Wanted {
  return {
    search: searchTerms(pattern, hasDefaultAnalysis()),
    match: (breakdown) => {
      const indexes = findPattern(pattern, breakdown.pieces);
      return indexes.length > 0 && !insideSetPhrase(pattern, breakdown.pieces, indexes) ? indexes : [];
    },
  };
}

/** What the breakdown itself says it is unsure of: a cut the analysers disagree on, or an unknown piece in or beside the match. */
export function isUncertain(pieces: readonly Piece[], indexes: readonly number[]): boolean {
  return indexes.some((i) =>
    [i - 1, i, i + 1].some((at) => {
      const piece = pieces[at];
      if (!piece || piece.kind === 'punctuation') return false;
      if (piece.kind === 'unknown') return !piece.sound && !piece.name;
      return at === i && (piece.cut === true || (piece.kind === 'word' && piece.contested === true));
    }),
  );
}

/** Rows read at a time, sentences broken down at a time, and when to give up looking before the first answer. */
const PAGE = 40;
const BATCH = 6;
const ENOUGH_LOOKED = 24;
const MOST_LOOKED = 96;
const KEPT = 600;

const MINE_SHOWN = 2;
const CORPUS_ASKED = 6;
/** How many of the learner's lines one press of "More examples" looks for. */
const MORE_STEP = 5;

// A page seen again breaks nothing down again; two lists that ask at once share the work.
const cache = new WeakMap<object, Map<string, Promise<SentenceBreakdown>>>();

async function broken(texts: readonly string[]): Promise<SentenceBreakdown[]> {
  const db = getDatabase();
  let kept = cache.get(db);
  if (!kept) cache.set(db, (kept = new Map()));
  const missing = [...new Set(texts.filter((text) => !kept.has(text)))];
  if (missing.length > 0) {
    const made = breakDownTexts(missing);
    missing.forEach((text, i) => {
      const one = made.then((all) => all[i]);
      kept.set(text, one);
      one.catch(() => kept.delete(text));
    });
  }
  const found = texts.map((text) => kept.get(text)!);
  while (kept.size > KEPT) kept.delete(kept.keys().next().value as string);
  return Promise.all(found);
}

const COLUMNS =
  's.key, s.text, s.translation, s.translation_by, s.card, s.word_id, s.source_kind, s.source_ref, s.source_title, s.start_ms, s.end_ms, s.created_at, s.updated_at';

type Row = Parameters<typeof toSavedLine>[0];

const sourceId = (line: SavedLine) => `${line.sourceKind}:${line.sourceRef}`;

export const sourceLabel = (line: Pick<SavedLine, 'sourceKind' | 'sourceTitle' | 'startMs'>): string =>
  [line.sourceTitle || SOURCES[line.sourceKind].untitled, hasLineTime(line.sourceKind) ? lineTime(line.startMs) : ''].filter(Boolean).join(' · ');

/** The saved records of one text as its moments, newest first. Each moment keeps its own English: none is borrowed. */
export function occurrencesOf(records: readonly SavedLine[]): Occurrence[] {
  const moments = new Map<string, SavedLine[]>();
  for (const line of records) {
    const id = `${sourceId(line)}:${line.startMs ?? ''}`;
    moments.set(id, [...(moments.get(id) ?? []), line]);
  }
  return [...moments.values()].map((lines) => {
    const translated = lines.filter((l) => l.translation.trim() !== '');
    const english = translated.find((l) => !isAiTranslation(l.translationBy)) ?? translated[0];
    const first = english ?? lines[0];
    return {
      keys: [first, ...lines.filter((l) => l !== first)].map((l) => l.key),
      source: sourceLabel(first),
      sourceId: sourceId(first),
      url: savedLineUrl(first),
      english: english?.translation ?? null,
      englishAi: isAiTranslation(english?.translationBy),
    };
  });
}

/** Every saved record of these texts (`sentenceText`), by text, newest first. */
async function recordsOf(texts: readonly string[]): Promise<Map<string, SavedLine[]>> {
  const found = new Map<string, SavedLine[]>();
  if (texts.length === 0) return found;
  const rows = await getDatabase().getAllAsync<Row>(
    `SELECT ${COLUMNS} FROM reader_saved_text x JOIN mined_sentences s ON s.key = x.key
     WHERE x.normalized IN (SELECT value FROM json_each(?)) ORDER BY s.created_at DESC, s.key`,
    JSON.stringify(texts),
  );
  for (const line of rows.map(toSavedLine)) {
    const text = sentenceText(line.text);
    found.set(text, [...(found.get(text) ?? []), line]);
  }
  return found;
}

/** A row for a saved text: the moment from a source not in `used` leads, else the newest. */
function savedExample(breakdown: SentenceBreakdown, highlight: number[], text: string, moments: Occurrence[], used: Set<string>): Example {
  const lead = moments.find((m) => !used.has(m.sourceId)) ?? moments[0];
  return {
    key: text,
    breakdown,
    highlight,
    english: lead.english,
    englishAi: lead.englishAi,
    savedKey: lead.keys[0],
    source: lead.source,
    sourceId: lead.sourceId,
    sourceTitle: lead.source,
    clipKey: lead.keys[0],
    keys: lead.keys,
    url: lead.url,
    occurrences: moments.filter((m) => m !== lead),
    uncertain: isUncertain(breakdown.pieces, highlight),
  };
}

/** A sentence that is no saved line: from the corpus, typed, or the pattern's own. */
export function plainExample(found: PatternExample, source: string): Example {
  return {
    ...found,
    key: sentenceText(found.breakdown.text),
    source,
    sourceId: '',
    clipKey: null,
    keys: [],
    url: null,
    occurrences: [],
    uncertain: isUncertain(found.breakdown.pieces, found.highlight),
  };
}

interface Match {
  text: string;
  breakdown: SentenceBreakdown;
  highlight: number[];
}

/** Breaks texts down a few at a time and keeps those that match, until `enough` or the signal says stop. */
async function matchTexts(texts: readonly string[], wanted: Wanted, enough: (found: Match[], looked: number) => boolean, signal?: AbortSignal) {
  const found: Match[] = [];
  let looked = 0;
  while (looked < texts.length && !enough(found, looked)) {
    signal?.throwIfAborted();
    const batch = texts.slice(looked, looked + BATCH);
    (await broken(batch)).forEach((breakdown, i) => {
      const highlight = wanted.match(breakdown);
      if (highlight.length > 0) found.push({ text: batch[i], breakdown, highlight });
    });
    looked += batch.length;
  }
  return { found, looked };
}

export interface SavedSearch {
  /** Texts already shown or left out (`sentenceText`). */
  skip?: ReadonlySet<string>;
  /** Sources already on the page. */
  used?: ReadonlySet<string>;
  want: number;
  offset?: number;
  signal?: AbortSignal;
}

/**
 * The learner's saved lines that hold the thing, newest first, until `want` sure ones from sources not yet on the
 * page are found, or a fair number have been read.
 */
export async function savedMatches(wanted: Wanted, { skip = new Set(), used = new Set(), want, offset = 0, signal }: SavedSearch) {
  const where = wanted.search.map(() => 'instr(x.normalized, ?) > 0').join(' OR ');
  const matches: Match[] = [];
  const records = new Map<string, SavedLine[]>();
  const seen = new Set(skip);
  let at = offset;
  let looked = 0;
  let done = wanted.search.length === 0;
  const enough = () => {
    const sure = matches.filter((m) => !isUncertain(m.breakdown.pieces, m.highlight));
    const sources = new Set(sure.flatMap((m) => (records.get(m.text) ?? []).map(sourceId)).filter((id) => !used.has(id)));
    if (sure.length >= want && (sources.size >= want || looked >= ENOUGH_LOOKED)) return true;
    return looked >= MOST_LOOKED;
  };
  while (!done && !enough()) {
    signal?.throwIfAborted();
    const rows = (
      await getDatabase().getAllAsync<Row>(
        `SELECT ${COLUMNS} FROM mined_sentences s JOIN reader_saved_text x ON x.key = s.key WHERE ${where} ORDER BY s.created_at DESC, s.key LIMIT ? OFFSET ?`,
        ...wanted.search,
        PAGE,
        at,
      )
    ).map(toSavedLine);
    let taken = 0;
    while (taken < rows.length && !enough()) {
      // The rows of the next few new texts: every row up to there counts as read.
      const texts: string[] = [];
      for (; taken < rows.length && texts.length < BATCH; taken += 1) {
        const text = sentenceText(rows[taken].text);
        if (seen.has(text)) continue;
        seen.add(text);
        // Broken down as it was saved: its readings in brackets are the line's own.
        texts.push(rows[taken].text);
      }
      signal?.throwIfAborted();
      (await broken(texts)).forEach((breakdown, i) => {
        const highlight = wanted.match(breakdown);
        if (highlight.length > 0) matches.push({ text: sentenceText(texts[i]), breakdown, highlight });
      });
      looked += texts.length;
      for (const [text, lines] of await recordsOf(matches.flatMap((m) => (records.has(m.text) ? [] : [m.text])))) records.set(text, lines);
    }
    at += taken;
    done = taken >= rows.length && rows.length < PAGE;
  }
  const taken = new Set(used);
  const examples = matches.flatMap(({ text, breakdown, highlight }) => {
    const lines = records.get(text);
    return lines ? [savedExample(breakdown, highlight, text, occurrencesOf(lines), taken)] : [];
  });
  return { examples, cursor: { offset: at, done } };
}

/** The first `count` of `found` in the order to show them: sure before unsure, a source not seen yet first, else as they came. */
export function rankExamples(found: readonly Example[], count: number, used: ReadonlySet<string> = new Set()): Example[] {
  const left = [...found].sort((a, b) => Number(a.uncertain) - Number(b.uncertain));
  const seen = new Set(used);
  const chosen: Example[] = [];
  while (left.length > 0 && chosen.length < count) {
    const tier = left.filter((e) => e.uncertain === left[0].uncertain);
    const next = tier.find((e) => !seen.has(e.sourceId)) ?? tier[0];
    chosen.push(next);
    seen.add(next.sourceId);
    left.splice(left.indexOf(next), 1);
  }
  return [...chosen, ...left];
}

/** The line or text the learner came from, when it holds the pattern. A line is read by its key, with its own English. */
async function originExample(origin: Origin, wanted: Wanted): Promise<{ text: string; sourceId: string | null; example: Example | null }> {
  const line = origin.lineKey ? await getSavedLine(origin.lineKey) : null;
  const text = sentenceText(origin.kind === 'text' ? origin.text : (line?.text ?? ''));
  // Breakdown knows a line by its text without readings in brackets: still the same line.
  const own = line && sentenceText(line.text) === text ? line : null;
  const from = own ? sourceId(own) : null;
  if (!text) return { text, sourceId: from, example: null };
  const [breakdown] = await broken([own ? own.text : origin.kind === 'text' ? origin.text : text]);
  const highlight = wanted.match(breakdown);
  if (highlight.length === 0) return { text, sourceId: from, example: null };
  // A typed or pasted text is no moment of a video: it has a saved line's English only when it came from that line.
  if (!own) return { text, sourceId: null, example: plainExample({ breakdown, highlight, english: null }, '') };
  const records = (await recordsOf([text])).get(text) ?? [];
  const moments = occurrencesOf([own, ...records.filter((r) => r.key !== own.key)]);
  const lead = moments.find((m) => m.keys.includes(own.key))!;
  const first = { ...lead, keys: [own.key, ...lead.keys.filter((k) => k !== own.key)] };
  const example = savedExample(breakdown, highlight, text, [first, ...moments.filter((m) => m !== lead)], new Set());
  return { text, sourceId: from, example };
}

/** Sentences the learner broke down and did not save: no clip and no English of their own. */
async function historyMatches(wanted: Wanted, skip: ReadonlySet<string>, want: number, signal?: AbortSignal): Promise<Example[]> {
  const history = await getBreakdownHistory();
  const texts = history.map((h) => h.text).filter((text) => !skip.has(sentenceText(text)) && wanted.search.some((s) => sentenceText(text).includes(s)));
  const { found } = await matchTexts(texts, wanted, (matches) => matches.length >= want, signal);
  return found.map(({ breakdown, highlight }) => plainExample({ breakdown, highlight, english: null }, 'Broken down before'));
}

export interface FamiliarOptions {
  origin?: Origin | null;
  /** Texts already on the page, in order: a refresh keeps them where they are. */
  keep?: readonly string[];
  signal?: AbortSignal;
}

export async function familiarExamples(pattern: GrammarPattern, { origin, keep = [], signal }: FamiliarOptions = {}): Promise<Familiar> {
  const wanted = wantedPattern(pattern);
  const from = origin ? await originExample(origin, wanted) : { text: '', sourceId: null, example: null };
  signal?.throwIfAborted();
  const usedIds = new Set(from.sourceId ? [from.sourceId] : []);
  const skip = new Set(from.text ? [from.text] : []);

  // What was shown before is read again by its own text, so newer lines don't push it off.
  const keepRecords = await recordsOf(keep.filter((text) => !skip.has(text)));
  const keptTexts = keep.filter((text) => keepRecords.has(text));
  const kept = (await broken(keptTexts.map((text) => keepRecords.get(text)![0].text))).flatMap((breakdown, i) => {
    const highlight = wanted.match(breakdown);
    return highlight.length > 0 ? [savedExample(breakdown, highlight, keptTexts[i], occurrencesOf(keepRecords.get(keptTexts[i])!), usedIds)] : [];
  });

  const saved = await savedMatches(wanted, { skip: new Set([...skip, ...keptTexts]), used: usedIds, want: MINE_SHOWN, signal });
  let found = saved.examples;
  if (kept.length + found.length < MINE_SHOWN) {
    const seen = new Set([...skip, ...keep, ...found.map((e) => e.key)]);
    found = [...found, ...(await historyMatches(wanted, seen, MINE_SHOWN, signal))];
  }
  const ranked = rankExamples(found, MINE_SHOWN - kept.length, new Set([...usedIds, ...kept.map((e) => e.sourceId)]));
  const all = [...kept, ...ranked];
  const mine = all.slice(0, MINE_SHOWN);

  signal?.throwIfAborted();
  const onPage = new Set([...skip, ...all.map((e) => e.key)]);
  const corpus = (await getPatternExamples(pattern, CORPUS_ASKED))
    .filter((e) => !onPage.has(e.breakdown.text) && wanted.match(e.breakdown).length > 0)
    .map((e) => plainExample(e, ''));
  const other = corpus.find((e) => keep.includes(e.key)) ?? rankExamples(corpus, 1)[0] ?? null;
  return {
    origin: from.example,
    mine,
    other,
    more: [...all.slice(MINE_SHOWN), ...corpus.filter((e) => e !== other)],
    cursor: saved.cursor,
  };
}

/** "More examples": reads further down the learner's lines and adds what it finds to `more`. */
export async function moreExamples(pattern: GrammarPattern, found: Familiar, signal?: AbortSignal): Promise<Familiar> {
  const wanted = wantedPattern(pattern);
  const shown = new Set([found.origin, ...found.mine, found.other, ...found.more].flatMap((e) => (e ? [e.key] : [])));
  const next = found.cursor.done
    ? { examples: [], cursor: found.cursor }
    : await savedMatches(wanted, { skip: shown, want: MORE_STEP, offset: found.cursor.offset, signal });
  next.examples.forEach((e) => shown.add(e.key));
  const history = next.cursor.done ? await historyMatches(wanted, shown, MORE_STEP, signal) : [];
  return { ...found, more: [...found.more, ...next.examples, ...history], cursor: next.cursor };
}
