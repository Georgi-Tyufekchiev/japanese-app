import { withIntroductions } from '@/utils/introductions';
import {
  afterMiss,
  afterRelearn,
  dropUnseen,
  partsLine,
  RELEARN_MAX_MISSES,
  type SessionStep,
} from '@/utils/relearn';

const tests = (...items: string[]): SessionStep<string>[] => items.map((item) => ({ item, intro: false }));
const shape = (queue: SessionStep<string>[]) => queue.map((s) => `${s.item}:${s.relearn ?? (s.intro ? 'intro' : 'test')}`);

describe('relearning', () => {
  it('traces and copies at once, recalls three steps later, and ends with it', () => {
    expect(shape(afterMiss(tests('a', 'b', 'c', 'd', 'e'), 0))).toEqual([
      'a:test', 'a:trace', 'a:copy', 'b:test', 'c:test', 'd:test', 'a:recall', 'e:test', 'a:final',
    ]);
  });

  it('asks from memory only once when there is one kanji, or it was the last', () => {
    expect(shape(afterMiss(tests('a'), 0))).toEqual(['a:test', 'a:trace', 'a:copy', 'a:recall']);
    expect(shape(afterMiss(tests('a', 'b'), 1))).toEqual(['a:test', 'b:test', 'b:trace', 'b:copy', 'b:recall']);
  });

  it('keeps every step when all eight are forgotten, finals in the order forgotten', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    let queue = tests(...items);
    for (let i = 0; i < queue.length; i++) if (!queue[i].relearn) queue = afterMiss(queue, i);
    for (const item of items.slice(0, -1)) {
      expect(queue.filter((s) => s.item === item && s.relearn).map((s) => s.relearn)).toEqual(
        expect.arrayContaining(['trace', 'copy', 'recall']),
      );
    }
    const finals = queue.filter((s) => s.relearn === 'final').map((s) => s.item);
    expect(finals).toEqual([...finals].sort());
  });

  it('goes one step back after a miss, without doubling the later steps', () => {
    const start = afterMiss(tests('a', 'b', 'c', 'd', 'e'), 0);
    expect(shape(afterRelearn(start, 2, false))).toEqual([
      'a:test', 'a:trace', 'a:copy', 'a:trace', 'a:copy', 'b:test', 'c:test', 'd:test', 'a:recall', 'e:test', 'a:final',
    ]);
    expect(shape(afterRelearn(start, 6, false))).toEqual([
      'a:test', 'a:trace', 'a:copy', 'b:test', 'c:test', 'd:test', 'a:recall', 'a:copy', 'e:test', 'a:recall',
    ]);
    // The final missed with nothing left: straight back from memory.
    expect(shape(afterRelearn(start, 8, false)).slice(8)).toEqual(['a:final', 'a:recall']);
    expect(afterRelearn(start, 2, true)).toBe(start);
  });

  it(`leaves a kanji alone after ${RELEARN_MAX_MISSES} misses`, () => {
    let queue = afterMiss(tests('a', 'b'), 0);
    let misses = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].relearn && queue[i].relearn !== 'trace') {
        queue = afterRelearn(queue, i, false);
        misses += 1;
        if (misses === RELEARN_MAX_MISSES) {
          expect(queue.slice(i + 1).map((s) => s.item)).not.toContain('a');
          break;
        }
      }
    }
    expect(misses).toBe(RELEARN_MAX_MISSES);
  });

  it('drops the kanji not shown yet, keeping the test of an introduced one', () => {
    const queue = withIntroductions(['a', 'new', 'b', 'c', 'other'], (k) => k === 'new' || k === 'other');
    // a, new (intro), b, c, new (test)...: at "b", "new" has been met and "c" not.
    expect(shape(dropUnseen(queue, 2))).toEqual(['a:test', 'new:intro', 'b:test', 'new:test']);
    expect(shape(dropUnseen(afterMiss(queue, 0), 0))).toEqual(['a:test', 'a:trace', 'a:copy', 'a:recall']);
  });

  it('always ends, losing and doubling nothing (seeded runs)', () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let run = 0; run < 400; run++) {
      const items = Array.from({ length: 1 + Math.floor(random() * 9) }, (_, i) => `k${i}`);
      const fresh = new Set(items.filter(() => random() < 0.25));
      let queue: SessionStep<string>[] = withIntroductions(items, (k) => fresh.has(k));
      let forgets = random() < 0.5 ? 1 + Math.floor(random() * 4) : Infinity;
      const missRate = random();
      const tested = new Map<string, number>();
      const gone = new Set<string>();
      const relearning = new Map<string, { misses: number; last: string }>();
      let index = 0;
      for (; index < queue.length; index++) {
        expect(index).toBeLessThan(500);
        const s = queue[index];
        const passed = random() >= missRate;
        if (s.intro) continue;
        if (!s.relearn) {
          tested.set(s.item, (tested.get(s.item) ?? 0) + 1);
          if (passed) continue;
          relearning.set(s.item, { misses: 0, last: 'test' });
          if (--forgets === 0) {
            const next = dropUnseen(queue, index);
            for (const x of queue) if (!next.some((y) => y.item === x.item)) gone.add(x.item);
            queue = next;
          }
          queue = afterMiss(queue, index);
        } else {
          const state = relearning.get(s.item)!;
          state.last = s.relearn;
          if (s.relearn !== 'trace') {
            if (!passed) state.misses += 1;
            queue = afterRelearn(queue, index, passed);
          }
        }
        const ahead = shape(queue.slice(index + 1));
        expect(new Set(ahead).size).toBe(ahead.length);
      }
      for (const item of items) expect(tested.get(item) ?? 0).toBe(gone.has(item) ? 0 : 1);
      // Every forgotten kanji ends from memory, unless it was left for tomorrow.
      for (const { misses, last } of relearning.values()) {
        expect(misses).toBeLessThanOrEqual(RELEARN_MAX_MISSES);
        if (misses < RELEARN_MAX_MISSES) expect(['recall', 'final']).toContain(last);
      }
    }
  });

  it('names the parts, or nothing when there is one', () => {
    const node = (element: string, radical = false) => ({ element, radical, children: [] });
    const componentKanji = [{ literal: '木', meanings: ['tree', 'wood'] }];
    expect(partsLine({ components: [node('亻', true), node('木'), node('丶')], componentKanji, radicalName: 'person' })).toBe(
      '亻 person · 木 tree · 丶',
    );
    expect(partsLine({ components: [node('木')], componentKanji, radicalName: 'tree' })).toBeNull();
  });
});
