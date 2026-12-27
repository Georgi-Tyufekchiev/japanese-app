/**
 * A forgotten kanji is relearned in the writing session: trace it, write it without the outline, from memory a few
 * kanji later, and once more at the end. None of these tries is logged or scheduled: the miss is already saved.
 */
import type { ComponentNode } from '@/types/kanji';
import type { Step } from '@/utils/introductions';

/** Steps between writing a kanji without the outline and writing it from memory. */
export const RELEARN_GAP = 3;
/** This many misses while relearning and the kanji is left alone: it comes tomorrow anyway. */
export const RELEARN_MAX_MISSES = 3;

export type RelearnStage = 'trace' | 'copy' | 'recall' | 'final';

/** A session step: an introduction or test (`relearn` absent), or a relearning one. */
export interface SessionStep<T> extends Step<T> {
  relearn?: RelearnStage;
  /** Misses so far while relearning this kanji. */
  misses?: number;
}

const step = <T>(item: T, relearn: RelearnStage, misses = 0): SessionStep<T> => ({ item, intro: false, relearn, misses });

/** Steps after `index` without a final that would come right after its own recall: once from memory is enough. */
function tidy<T>(queue: SessionStep<T>[], index: number): SessionStep<T>[] {
  const out: SessionStep<T>[] = [];
  queue.forEach((s, i) => {
    const before = out[out.length - 1];
    if (i > index && s.relearn === 'final' && before?.relearn === 'recall' && before.item === s.item) return;
    out.push(s);
  });
  return out;
}

/** The test at `index` was missed: trace and copy next, recall after the gap, once more at the very end. */
export function afterMiss<T>(queue: readonly SessionStep<T>[], index: number): SessionStep<T>[] {
  const { item } = queue[index];
  const rest = [step(item, 'trace'), step(item, 'copy'), ...queue.slice(index + 1)];
  rest.splice(2 + RELEARN_GAP, 0, step(item, 'recall'));
  rest.push(step(item, 'final'));
  return tidy([...queue.slice(0, index + 1), ...rest], index);
}

/** The relearning step at `index` is done. A pass goes on; a miss goes one step back first. */
export function afterRelearn<T>(queue: SessionStep<T>[], index: number, passed: boolean): SessionStep<T>[] {
  if (passed) return queue;
  const { item, relearn, misses = 0 } = queue[index];
  const count = misses + 1;
  const head = queue.slice(0, index + 1);
  let rest = queue.slice(index + 1);
  if (count >= RELEARN_MAX_MISSES) return tidy([...head, ...rest.filter((s) => s.item !== item)], index);

  if (relearn === 'copy') {
    // Its recall and final stay where they are.
    rest = [step(item, 'trace'), step(item, 'copy'), ...rest];
  } else {
    rest = rest.filter((s) => s.item !== item);
    if (relearn === 'recall') {
      rest.unshift(step(item, 'copy'));
      rest.splice(1 + RELEARN_GAP, 0, step(item, 'recall'));
    } else {
      rest.splice(RELEARN_GAP, 0, step(item, 'recall'));
    }
    rest.push(step(item, 'final'));
  }
  return tidy([...head, ...rest.map((s) => (s.item === item ? { ...s, misses: count } : s))], index);
}

/**
 * The day's forgetting is used up: every kanji not shown by `index` leaves the session (it waits, unmarked). One
 * already introduced keeps its test.
 */
export function dropUnseen<T>(queue: readonly SessionStep<T>[], index: number): SessionStep<T>[] {
  const shown = new Set(queue.slice(0, index + 1).map((s) => s.item));
  return tidy(
    queue.filter((s) => shown.has(s.item)),
    index,
  );
}

/** "亻 person · 木 tree": a kanji's top-level parts, or null when there is nothing to take apart. */
export function partsLine(kanji: {
  components: ComponentNode[];
  componentKanji: { literal: string; meanings: string[] }[];
  radicalName: string;
}): string | null {
  if (kanji.components.length < 2) return null;
  return kanji.components
    .map((node) => {
      const meaning = node.radical
        ? kanji.radicalName
        : kanji.componentKanji.find((k) => k.literal === node.element)?.meanings[0];
      return meaning ? `${node.element} ${meaning}` : node.element;
    })
    .join(' · ');
}
