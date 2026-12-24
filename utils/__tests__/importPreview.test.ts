import { planImport } from '../importPreview';
import type { ImportKind } from '../wordImport';

const kindName = (name: string, kind: ImportKind) => `${name.trim()} · ${kind}`;
const item = (wordId: number, kind: ImportKind = 'nouns') => ({ wordId, kind });

it('adds each word once, and not the ones the list holds', () => {
  const items = [item(1), item(2), item(1), item(3)];
  const plan = planImport(items, { split: false, listName: ' Food ', kindName }, new Map([['food', new Set([2])]]));
  expect(plan.destinations).toEqual([{ name: 'Food', added: 2 }]);
  expect(plan.fresh.map((i) => i.wordId)).toEqual([1, 3]);
  expect(plan.already.map((i) => i.wordId)).toEqual([2]);
  expect(plan.repeated).toEqual([items[2]]);
});

it('splits by kind into the lists importWords writes, checking each against its own', () => {
  const held = new Map([['agora · verbs', new Set([1])]]);
  const plan = planImport([item(1, 'verbs'), item(2), item(3, 'verbs')], { split: true, listName: 'Agora', kindName }, held);
  expect(plan.destinations).toEqual([
    { name: 'Agora · verbs', added: 1 },
    { name: 'Agora · nouns', added: 1 },
  ]);
  expect(plan.already.map((i) => i.wordId)).toEqual([1]);
});
