import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';

import { apiClient } from '../db/apiClient';
import type { OverlayContext } from '../overlay/context';
import { popupKey } from '../overlay/keys';
import { closePopup } from '../overlay/popup';
import { setPlayer, type PlayerControls } from '../overlay/player';
import { useOverlay } from '../overlay/store';
import { blockAround, characterAt, isEditable, rangeFor } from './dom';
import { LOADED_FLAG, POINTER_KEY, readPageCommand, type PageCommand, type PointerState } from './messages';
import { placeFor, usePlace } from './place';
import { clearUnderlines, highlightWord, installHighlightStyle, pageStatus, removeHighlightStyle, underlinePage } from './underline';
import { pieceAt, sentenceAt, sourceRefOf } from './text';

/**
 * Shift + hover on a web page (docs/pc-reader.md 4.8, docs/pc-sources.md V6): the sentence around the pointer is broken
 * down whole and the piece under the pointer picked, so the whole sentence decides the split. The card is the video
 * overlay's own popup (known mark, Save to…, the line's grammar), in a closed shadow root. The page's text is data; the
 * script only reads it, and talks to the database through the `api` level (10.3).
 */
const api = apiClient();

/** Breakdowns by sentence, so moving over the words of one sentence asks the database once. */
const BROKEN = new Map<string, Promise<SentenceBreakdown>>();
const BROKEN_MAX = 300;

function breakDown(sentence: string): Promise<SentenceBreakdown> {
  let found = BROKEN.get(sentence);
  if (!found) {
    found = api({ call: 'breakdown', lines: [sentence] }).then((lines) => lines[0]);
    found.catch(() => BROKEN.delete(sentence));
    BROKEN.set(sentence, found);
    if (BROKEN.size > BROKEN_MAX) BROKEN.delete(BROKEN.keys().next().value as string);
  }
  return found;
}

type Source = ReturnType<PlayerControls['source']>;

/** The page as a saved line's source: its address (without the fragment), title and site. */
function pageSource(): Source {
  return {
    site: 'web',
    kind: 'web',
    videoId: sourceRefOf(location.href),
    title: document.title.trim().slice(0, 200),
    show: location.hostname || null,
  };
}

/** The overlay's player, for a page: nothing plays, so nothing is paused, and a saved line says which page it came from. */
function setPageAsPlayer(source: () => Source): void {
  setPlayer({ paused: () => true, pause: () => undefined, play: () => undefined, time: () => 0, seek: () => undefined, source });
}

/** What differs between a web page and the text reader (an extension page of ours). */
export interface PageOptions {
  /** Where a saved line says it came from; the page's address by default. */
  source?: () => Source;
  /** A click on a word opens its card, not only Shift + hover (the text reader). */
  click?: boolean;
  /** Answer the toolbar popup's commands (underline, clear, status): on a web page only. */
  commands?: boolean;
}

/** Shows the word's popup for the piece of this sentence the pointer is on. */
async function lookUp(x: number, y: number, host: Element): Promise<void> {
  const hit = characterAt(x, y, host);
  if (!hit) return;
  const { block, at } = blockAround(hit.node, hit.index, host);
  const span = sentenceAt(block.text, at);
  if (!span) return;
  const sentence = block.text.slice(span.start, span.end);
  const ticket = ++latest;
  const line = await breakDown(sentence);
  // The pointer moved on, or the breakdown changed the text (it drops [reading] brackets), so its offsets don't fit.
  if (ticket !== latest || line.text !== sentence) return;
  const index = pieceAt(line.pieces, at - span.start);
  if (index < 0) return;
  const piece = line.pieces[index];
  const current = useOverlay.getState();
  if (current.popup && current.lines[0]?.text === sentence && current.lines[0].pieces[current.popup.piece]?.start === piece.start) return;

  const range = rangeFor(block.segments, span.start + piece.start, span.start + piece.start + piece.text.length);
  if (!range) return;
  const rects = Array.from(range.getClientRects());
  const rect = rects.find((r) => x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 1 && y <= r.bottom + 1) ?? rects[0];
  if (!rect) return;

  const ids = [...new Set(line.pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : [])))];
  const known = ids.length ? Object.fromEntries(await api({ call: 'knowledge', wordIds: ids })) : {};
  if (ticket !== latest) return;
  highlightWord(range);
  usePlace.setState({ place: placeFor(rect, { width: window.innerWidth, height: window.innerHeight }) });
  useOverlay.setState((s) => ({
    enabled: true,
    status: { kind: 'idle' },
    cues: [{ text: sentence, startMs: 0, endMs: 0 }],
    lines: [line],
    knowledge: { ...s.knowledge, ...known },
    index: 0,
    popup: { cue: 0, piece: index },
    savePicker: false,
    explained: null,
  }));
}

let latest = 0;

/**
 * Starts Shift + hover and the popup's keys on this page. `host` is our own shadow host, which the text walks skip.
 * `pointer` is where the bootstrap last saw the pointer and whether Shift is down, for a first look-up with no new move.
 */
export function startAnyPage(ctx: OverlayContext, host: Element, pointer: PointerState | undefined, options: PageOptions = {}): void {
  setPageAsPlayer(options.source ?? pageSource);
  installHighlightStyle();
  let last = pointer ?? { x: -1, y: -1, shift: false };
  let frame = 0;
  const schedule = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (last.shift && last.x >= 0) void lookUp(last.x, last.y, host).catch(() => undefined);
    });
  };

  ctx.addEventListener(window, 'mousemove', (event) => {
    const e = event as MouseEvent;
    // Only the learner's own input: a page can dispatch events too, and 1 / 3 / V in a card write to their data.
    if (!e.isTrusted) return;
    last = { x: e.clientX, y: e.clientY, shift: e.shiftKey };
    if (e.shiftKey) schedule();
  }, { capture: true, passive: true });
  ctx.addEventListener(window, 'keydown', (event) => {
    const e = event as KeyboardEvent;
    if (!e.isTrusted) return;
    if (e.key === 'Shift' && !e.repeat) {
      // Shift in a field is for capitals.
      if (isEditable(e.target instanceof Element ? e.target : null)) return;
      last = { ...last, shift: true };
      schedule();
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey || isEditable(e.target instanceof Element ? e.target : null)) return;
    // The popup's keys: Esc, 1 / 3, V. Nothing else is taken from the page.
    popupKey(e, () => {
      e.preventDefault();
      e.stopImmediatePropagation();
    });
  }, { capture: true });
  ctx.addEventListener(window, 'keyup', (event) => {
    if ((event as KeyboardEvent).key === 'Shift') last = { ...last, shift: false };
  }, { capture: true, passive: true });
  // The page moved under the card: it would point at nothing.
  ctx.addEventListener(window, 'scroll', () => useOverlay.getState().popup && closePopup(), { capture: true, passive: true });
  ctx.addEventListener(window, 'resize', () => useOverlay.getState().popup && closePopup(), { passive: true });

  // A closed popup takes its mark off the word.
  const unsubscribe = useOverlay.subscribe((state, previous) => {
    if (previous.popup && !state.popup) {
      latest += 1;
      highlightWord(null);
    }
  });
  ctx.onInvalidated(() => {
    unsubscribe();
    highlightWord(null);
    clearUnderlines();
    removeHighlightStyle();
    closePopup();
  });

  if (options.click) {
    ctx.addEventListener(window, 'click', (event) => {
      const e = event as MouseEvent;
      if (!e.isTrusted || e.button !== 0 || !window.getSelection()?.isCollapsed) return;
      void lookUp(e.clientX, e.clientY, host).catch(() => undefined);
    }, { capture: true });
  }

  // The toolbar popup's commands. Answered only to our own extension.
  const onMessage = (message: unknown, sender: { id?: string }) => {
    const command = readPageCommand(message);
    if (!command || sender.id !== browser.runtime.id) return undefined;
    return Promise.resolve(run(command, host));
  };
  if (options.commands !== false) {
    browser.runtime.onMessage.addListener(onMessage);
    ctx.onInvalidated(() => browser.runtime.onMessage.removeListener(onMessage));
  }

  if (pointer?.shift) schedule();
  (globalThis as Record<string, unknown>)[LOADED_FLAG] = true;
}

function run(command: PageCommand, host: Element) {
  if (command === 'underline') void underlinePage(host);
  else if (command === 'clear') clearUnderlines();
  return pageStatus();
}

export const pointerFromBootstrap = (): PointerState | undefined => (globalThis as Record<string, unknown>)[POINTER_KEY] as PointerState | undefined;
export const isLoaded = (): boolean => (globalThis as Record<string, unknown>)[LOADED_FLAG] === true;
