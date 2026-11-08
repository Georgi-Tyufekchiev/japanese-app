import type { WordKnowledge } from '@/types/kanji';

import { apiClient } from '../db/apiClient';
import { useOverlay } from '../overlay/store';
import { PAGE_BUDGET, rangeFor, textOf } from './dom';
import { NO_STATUS, type PageStatus } from './messages';
import { splitSentences } from './text';

/**
 * "Underline this page" (docs/pc-sources.md V6): the page's Japanese text is broken down and its words underlined by
 * what the learner knows, with the CSS Custom Highlight API, so the page's own markup is never touched. Solid indigo
 * for new words, dotted amber for words being learned, nothing for known ones (docs/pc-reader.md 4.3).
 */
const api = apiClient();

const NEW = 'onigi-new';
const LEARNING = 'onigi-learning';
const BATCH = 100;
/** Past this many sentences only the start of the page is read. */
const MAX_SENTENCES = 4000;

/** The highlights' look, in a stylesheet adopted by the page's document (a rule in our shadow root would not reach it). */
const HIGHLIGHT_CSS = `
::highlight(${NEW}) { text-decoration: underline solid #4f6fe8; text-decoration-thickness: 2px; }
::highlight(${LEARNING}) { text-decoration: underline dotted #c27c0e; text-decoration-thickness: 2px; }
::highlight(onigi-hover) { background-color: rgba(91, 124, 240, 0.28); }
`;

let sheet: CSSStyleSheet | null = null;

export function installHighlightStyle(): void {
  if (sheet) return;
  sheet = new CSSStyleSheet();
  sheet.replaceSync(HIGHLIGHT_CSS);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}

export function removeHighlightStyle(): void {
  if (!sheet) return;
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
  sheet = null;
}

/** Marks the word under the pointer (what the popup is about). */
export function highlightWord(range: Range | null): void {
  if (range) CSS.highlights.set('onigi-hover', new Highlight(range));
  else CSS.highlights.delete('onigi-hover');
}

interface Occurrence {
  wordId: number;
  range: Range;
}

let occurrences: Occurrence[] = [];
let status: PageStatus = NO_STATUS;
let stopWatching: (() => void) | null = null;
/** Counts runs, so a slow read never lands on a page cleared or underlined again meanwhile. */
let run = 0;

export const pageStatus = (): PageStatus => status;

const stateOf = (knowledge: Record<number, WordKnowledge>, id: number): WordKnowledge => knowledge[id] ?? 'new';

/** Draws the underlines from the learner's knowledge as it is now, and the counts with them. */
function draw(): void {
  const { knowledge } = useOverlay.getState();
  const fresh = occurrences.filter((o) => stateOf(knowledge, o.wordId) === 'new').map((o) => o.range);
  const learning = occurrences.filter((o) => stateOf(knowledge, o.wordId) === 'learning').map((o) => o.range);
  CSS.highlights.set(NEW, new Highlight(...fresh));
  CSS.highlights.set(LEARNING, new Highlight(...learning));
  const ids = [...new Set(occurrences.map((o) => o.wordId))];
  status = {
    ...status,
    words: ids.length,
    known: ids.filter((id) => stateOf(knowledge, id) === 'known').length,
    learning: ids.filter((id) => stateOf(knowledge, id) === 'learning').length,
  };
}

/** Removes the underlines and forgets the page's words. */
export function clearUnderlines(): void {
  run += 1;
  occurrences = [];
  stopWatching?.();
  stopWatching = null;
  CSS.highlights.delete(NEW);
  CSS.highlights.delete(LEARNING);
  status = NO_STATUS;
}

/** Reads the page's text, breaks it down and underlines it; `status` says where it is. */
export async function underlinePage(host: Element, root: Element = document.body): Promise<void> {
  clearUnderlines();
  const mine = ++run;
  status = { ...NO_STATUS, state: 'reading' };
  try {
    const page = textOf(root, PAGE_BUDGET, host);
    const spans = splitSentences(page.text).slice(0, MAX_SENTENCES);
    const texts = [...new Set(spans.map((s) => page.text.slice(s.start, s.end)))];
    const lines = new Map<string, Awaited<ReturnType<typeof breakdownBatch>>[number]>();
    for (let from = 0; from < texts.length; from += BATCH) {
      const batch = texts.slice(from, from + BATCH);
      const broken = await breakdownBatch(batch);
      if (mine !== run) return;
      batch.forEach((text, i) => lines.set(text, broken[i]));
    }
    const found: Occurrence[] = [];
    for (const span of spans) {
      const text = page.text.slice(span.start, span.end);
      const line = lines.get(text);
      // Offsets only hold when the breakdown kept the text as it was (it drops [reading] brackets and normalizes).
      if (!line || line.text !== text) continue;
      for (const piece of line.pieces) {
        if (piece.kind !== 'word') continue;
        const range = rangeFor(page.segments, span.start + piece.start, span.start + piece.start + piece.text.length);
        if (range) found.push({ wordId: piece.match.word.id, range });
      }
    }
    const ids = [...new Set(found.map((o) => o.wordId))];
    const known = ids.length ? Object.fromEntries(await api({ call: 'knowledge', wordIds: ids })) : {};
    if (mine !== run) return;
    useOverlay.setState((s) => ({ knowledge: { ...s.knowledge, ...known } }));
    occurrences = found;
    status = { ...NO_STATUS, state: 'done', truncated: !page.complete || spans.length === MAX_SENTENCES };
    draw();
    // A word marked known (or saved) in the popup changes its underlines at once.
    stopWatching = useOverlay.subscribe((s, previous) => {
      if (s.knowledge !== previous.knowledge) draw();
    });
  } catch (error) {
    if (mine !== run) return;
    status = { ...NO_STATUS, state: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}

const breakdownBatch = (lines: string[]) => api({ call: 'breakdown', lines });
