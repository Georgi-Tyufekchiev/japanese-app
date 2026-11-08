import { assemble, isJapaneseChar, locate, startOf, type BlockText, type Chunk, type Segment } from './text';

/**
 * The page side of reading a web page's text (docs/pc-sources.md V6): which text counts, what is under the pointer, and
 * a Range for a stretch of a block's text. The text is the page's own, so it is data, never markup (pc-reader.md 10.2):
 * nothing here writes to the page.
 */

/** Text in these is not the page's prose: furigana (kept apart), code, form fields. */
const SKIP = new Set(['RT', 'RP', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'CANVAS', 'IFRAME', 'SVG', 'MATH']);

/** The most characters of a page read for "Underline this page", and of one block under the pointer. */
export const PAGE_BUDGET = 150_000;
export const BLOCK_BUDGET = 40_000;

const isInlineDisplay = (display: string) => display.startsWith('inline') || display === 'contents' || display.startsWith('ruby');

/** Whether the element is something the learner types in: Shift there is for capitals. */
export function isEditable(element: Element | null): boolean {
  return element instanceof HTMLElement && (element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName));
}

/** The nearest ancestor that is not inline: the text around a word is the text of its block. */
export function blockOf(node: Node): Element {
  let element = node instanceof Element ? node : node.parentElement;
  while (element && element !== document.body && element !== document.documentElement) {
    if (!isInlineDisplay(getComputedStyle(element).display)) return element;
    element = element.parentElement;
  }
  return element ?? document.documentElement;
}

/**
 * The text nodes under `root`, as chunks: a break at every block boundary and <br>; furigana, scripts, fields, hidden
 * elements and `ignore` (our own popup) left out. Stops after `budget` characters.
 */
export function chunksOf(root: Element, budget: number, ignore: Element | null = null): { chunks: Chunk<Text>[]; complete: boolean } {
  const chunks: Chunk<Text>[] = [];
  let used = 0;
  let complete = true;
  const walk = (parent: Node) => {
    for (const child of Array.from(parent.childNodes)) {
      if (used >= budget) {
        complete = false;
        return;
      }
      if (child instanceof Text) {
        chunks.push({ text: child.data, node: child });
        used += child.data.length;
      } else if (child instanceof Element) {
        if (child === ignore || SKIP.has(child.tagName.toUpperCase())) continue;
        if (child.tagName === 'BR') {
          chunks.push({ break: true });
          continue;
        }
        const style = getComputedStyle(child);
        if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') continue;
        if (child instanceof HTMLElement && child.isContentEditable) continue;
        const inline = isInlineDisplay(style.display);
        if (!inline) chunks.push({ break: true });
        walk(child);
        if (!inline) chunks.push({ break: true });
      }
    }
  };
  walk(root);
  return { chunks, complete };
}

/** The text of a block (or a whole page), with where each node's text begins. */
export function textOf(root: Element, budget: number, ignore: Element | null = null): BlockText<Text> & { complete: boolean } {
  const { chunks, complete } = chunksOf(root, budget, ignore);
  return { ...assemble(chunks), complete };
}

/** A Range over [start, end) of a block's text, or null when it does not fall inside the nodes read. */
export function rangeFor(segments: Segment<Text>[], start: number, end: number): Range | null {
  const from = locate(segments, start);
  const to = locate(segments, end, true);
  if (!from || !to) return null;
  const range = document.createRange();
  range.setStart(from.node, from.offset);
  range.setEnd(to.node, to.offset);
  return range;
}

/** The text node and character under a point, when there is a Japanese character right there (not merely near). */
export function characterAt(x: number, y: number, ignore: Element | null): { node: Text; index: number } | null {
  const hit = document.elementFromPoint(x, y);
  if (!hit || hit === ignore || isEditable(hit)) return null;
  let node: Node | null = null;
  let offset = 0;
  if (typeof document.caretPositionFromPoint === 'function') {
    const position = document.caretPositionFromPoint(x, y);
    node = position?.offsetNode ?? null;
    offset = position?.offset ?? 0;
  } else if (typeof document.caretRangeFromPoint === 'function') {
    const range = document.caretRangeFromPoint(x, y);
    node = range?.startContainer ?? null;
    offset = range?.startOffset ?? 0;
  }
  if (!(node instanceof Text) || !node.parentElement || SKIP.has(node.parentElement.tagName.toUpperCase())) return null;
  // A caret sits between characters, and Chrome picks the nearest text even when the pointer is far from any: the
  // character must be the one the pointer is over.
  for (const index of [offset, offset - 1]) {
    if (index < 0 || index >= node.data.length) continue;
    const high = /[\uD800-\uDBFF]/.test(node.data[index]);
    const char = node.data.slice(index, index + (high ? 2 : 1));
    if (!isJapaneseChar(char)) continue;
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + char.length);
    for (const rect of Array.from(range.getClientRects())) {
      if (x >= rect.left - 1 && x <= rect.right + 1 && y >= rect.top - 1 && y <= rect.bottom + 1) return { node, index };
    }
  }
  return null;
}

/** The block text around a character, and the character's place in it; the node's own text when the block is too big. */
export function blockAround(node: Text, index: number, ignore: Element | null): { block: BlockText<Text>; at: number } {
  const whole = textOf(blockOf(node), BLOCK_BUDGET, ignore);
  const start = startOf(whole.segments, node);
  if (start !== null) return { block: whole, at: start + index };
  return { block: assemble<Text>([{ text: node.data, node }]), at: index };
}
