import { createRandom, type Random } from '@/utils/daily/seed';
import { GRAMMAR_DRILL_LENGTH } from '@/utils/grammarDrillSession';

export const skills = {
  particles: 'Particles',
  questions: 'Question words',
  conversation: 'Conversations',
  forms: 'Change the form',
  build: 'Build a sentence',
  connect: 'Connect ideas',
  scene: 'Picture clues',
  reading: 'Read and answer',
};

export type Skill = keyof typeof skills;
/** A round's material: one skill, the lesson's own set, everything so far, or one pattern's exercises so far. */
export type Focus = Skill | 'mixed' | 'lesson' | `pattern:${string}`;
export interface Exercise {
  key: string;
  lesson: number;
  skill: Skill;
  patternId: string;
  instruction: string;
  example: string;
  prompt: string;
  why: string;
  cue?: string;
  scene?: 'family' | 'shelf' | 'classroom';
  passage?: string;
}

export type Slot = { accepted: string[]; choices: string[] };
export interface WorkbookItem extends Exercise {
  kind: 'workbook';
  lines: (string | number)[][];
  slots: Slot[];
}

export const OMIT = '×';

/**
 * Braces mark a slot, / separates options, = joins equally good answers.
 * A + sequence is a single shared tile bank, used only for fixed-order phrases.
 * A number in lines is the zero-based slot index, never Japanese text.
 */
export function prepareExercise(exercise: Exercise, random: Random): WorkbookItem {
  const slots: Slot[] = [];
  const lines = exercise.prompt.split('\n').map((line) => {
    const parts: (string | number)[] = [];
    for (const part of line.split(/(\{[^{}]+\})/)) {
      if (!part) continue;
      if (!part.startsWith('{')) {
        parts.push(part);
        continue;
      }
      const body = part.slice(1, -1);
      if (exercise.skill === 'build') {
        const tiles = body.split('+');
        const choices = random.shuffle(tiles);
        if (choices.every((tile, i) => tiles[i] === tile)) choices.push(choices.shift()!);
        for (const tile of tiles) {
          parts.push(slots.length);
          slots.push({ accepted: [tile], choices });
        }
      } else {
        const [answer, ...others] = body.split('/');
        const accepted = answer.split('=');
        parts.push(slots.length);
        slots.push({ accepted, choices: random.shuffle([...accepted, ...others]) });
      }
    }
    return parts;
  });
  return { ...exercise, kind: 'workbook', slots, lines };
}

export type Picks = (string | null)[];

export function chooseSlot(item: WorkbookItem, picks: Picks, index: number, choice: string): Picks {
  // Moving an already placed tile swaps the two positions, even when both were full.
  return picks.map((value, i) => {
    if (i === index) return choice;
    if (item.skill === 'build' && value === choice) return picks[index];
    return value;
  });
}

export function gradeExercise(item: WorkbookItem, picks: Picks) {
  const results = item.slots.map((slot, i) => picks[i] !== null && slot.accepted.includes(picks[i]!));
  const solution = item.slots.map((slot, i) => results[i] ? picks[i]! : slot.accepted[0]);
  const lines = item.lines.map((parts) => parts.map((p) => {
    if (typeof p === 'string') return p;
    return item.skill === 'particles' && solution[p] === OMIT ? '' : solution[p];
  }).join(''));
  return { results, solution, lines, correct: results.every(Boolean) };
}

/** Pick fresh material before repeats, favour this lesson, then rotate skills and revisit missed points. */
export function workbookRound(
  bank: readonly Exercise[], lesson: number, focus: Focus, seed: number,
  misses: readonly string[] = [], exclude: readonly string[] = [],
): WorkbookItem[] {
  const random = createRandom(seed);
  const pool = random.shuffle(bank.filter((e) => e.lesson <= lesson && (focus === 'lesson' ? e.lesson === lesson : focus === 'mixed' || focus === e.skill || focus === `pattern:${e.patternId}`)));
  const picked: Exercise[] = [];
  const target = Math.min(lesson, 12);
  const score = (e: Exercise) => {
    const last = picked[picked.length - 1];
    const sameSkill = picked.filter((q) => q.skill === e.skill).length;
    const samePattern = picked.filter((q) => q.patternId === e.patternId).length;
    const sameSource = picked.some((q) => (e.passage && q.passage === e.passage) || (e.scene && q.scene === e.scene));
    return (exclude.includes(e.key) ? -1000 : 0)
      + (e.lesson === target ? 12 : 0)
      + (misses.includes(e.patternId) ? 8 : 0)
      - (last?.skill === e.skill ? 8 : 0)
      - (last?.patternId === e.patternId ? 12 : 0)
      - sameSkill * 5 - samePattern * 6 - (sameSource ? 30 : 0);
  };
  while (pool.length && picked.length < GRAMMAR_DRILL_LENGTH) {
    const best = pool.reduce((a, b) => score(a) >= score(b) ? a : b);
    picked.push(best);
    pool.splice(pool.indexOf(best), 1);
  }
  return picked.map((e) => prepareExercise(e, random));
}

/** A short, fresh round made only from missed patterns that have exercises at or before this lesson. */
export function targetedWorkbookRound(
  bank: readonly Exercise[], lesson: number, patternIds: readonly string[], seed: number, exclude: readonly string[] = [],
): WorkbookItem[] {
  const patterns = [...new Set(patternIds)];
  const rounds = patterns.map((id) => workbookRound(
    bank.filter((exercise) => exercise.patternId === id && exercise.lesson <= lesson && !exclude.includes(exercise.key)),
    lesson, `pattern:${id}`, seed ^ id.length,
  ));
  const fresh: WorkbookItem[] = [];
  let cursor = 0;
  while (fresh.length < GRAMMAR_DRILL_LENGTH) {
    let added = false;
    for (const round of rounds) {
      if (round[cursor]) {
        fresh.push(round[cursor]);
        added = true;
        if (fresh.length === GRAMMAR_DRILL_LENGTH) break;
      }
    }
    if (!added) break;
    cursor += 1;
  }
  return fresh;
}
