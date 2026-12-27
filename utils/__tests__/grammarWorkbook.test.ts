import { createRandom } from '@/utils/daily/seed';
import { getPattern, GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';
import { chooseSlot, gradeExercise, prepareExercise, skills, targetedWorkbookRound, workbookRound, type Skill } from '@/utils/grammarWorkbook';
import { parseRubyText, stripRuby } from '@/utils/ruby';
import { workbook } from '@/utils/workbook';
import { practice } from '@/utils/workbook/practice';

const get = (id: string) => prepareExercise(workbook.find((q) => q.key === 'w:' + id)!, createRandom(123));

describe('lesson workbook', () => {
  it('covers each lesson, without duplicate prompts or keys', () => {
    expect(new Set(workbook.map((e) => e.lesson))).toEqual(new Set(Array.from({ length: 12 }, (_, i) => i + 1)));
    for (const field of ['key', 'prompt'] as const) {
      expect(new Set(workbook.map((q) => q[field])).size).toBe(workbook.length);
    }
  });

  it.each(workbook)('$key has an eligible pattern, complete furigana and playable answer key', (exercise) => {
    const item = prepareExercise(exercise, createRandom(12));
    expect(getPattern(item.patternId)?.mnn ?? Infinity).toBeLessThanOrEqual(item.lesson);
    expect(item.slots.length).toBeGreaterThan(0);
    expect(item.lines.flat().filter((p) => typeof p === 'number')).toEqual(item.slots.map((_, i) => i));
    const key = item.slots.map((s) => s.accepted[0]);
    const grade = gradeExercise(item, key);
    expect(grade.correct).toBe(true);
    if (item.skill === 'build') {
      expect(item.slots[0].choices).not.toEqual(key);
      expect([...item.slots[0].choices].sort()).toEqual([...key].sort());
    }
    for (const [i, slot] of item.slots.entries()) {
      expect(slot.choices.length).toBeGreaterThan(1);
      expect(new Set(slot.choices.map(stripRuby)).size).toBe(slot.choices.length);
      expect(slot.choices.length).toBeGreaterThan(slot.accepted.length);
      for (const choice of slot.choices) {
        const picks = chooseSlot(item, key, i, choice);
        expect(gradeExercise(item, picks).correct).toBe(slot.accepted.includes(choice));
      }
    }
    for (const text of [
      ...grade.lines, ...item.slots.flatMap((s) => s.choices), item.why, item.example, item.instruction, item.cue, item.passage,
    ]) {
      if (!text) continue;
      expect(stripRuby(text)).not.toMatch(/[{}|\[\]+/]/u);
      for (const seg of parseRubyText(text)) {
        if (seg.reading) expect(seg.reading).toMatch(/^[ぁ-んー]+$/u);
        else expect(seg.text).not.toMatch(/[一-鿿々]/u);
      }
    }
  });

  it('has exercises for every pattern of the lessons it covers', () => {
    const taught = GRAMMAR_PATTERNS.filter((p) => p.mnn !== null && p.mnn <= 12).map((p) => p.id);
    const asked = new Set(workbook.map((e) => e.patternId));
    expect(taught.filter((id) => !asked.has(id))).toEqual([]);
    // The ones added last each have a few, not one question to learn by heart, and of more than one kind (そうですか
    // and ね / よ are asked in conversation only: they answer what someone says).
    for (const id of ['mo-also', 'sou-desu-ka', 'ka-alternative', 'ne-yo', 'dake', 'gurai-goro', 'adj-no']) {
      const own = workbook.filter((e) => e.patternId === id);
      expect([id, own.length >= 3, ['sou-desu-ka', 'ne-yo'].includes(id) || new Set(own.map((e) => e.skill)).size >= 2]).toEqual([id, true, true]);
    }
  });

  it('has at least six exercises for every pattern, and no practice sentence twice', () => {
    const short = GRAMMAR_PATTERNS.filter((p) => p.mnn !== null && p.mnn <= 12)
      .map((p) => [p.id, workbook.filter((e) => e.patternId === p.id).length] as const)
      .filter(([, count]) => count < 6);
    expect(short).toEqual([]);
    // Compared as the learner reads them, filled in: two markups of one sentence count as one.
    const filled = workbook.map((exercise) => {
      const item = prepareExercise(exercise, createRandom(1));
      return stripRuby(gradeExercise(item, item.slots.map((s) => s.accepted[0])).lines.join('\n'));
    });
    // A few of the source pages' sentences are asked two ways (hours / noon); a practice item never repeats any sentence.
    const added = new Set(practice.map((e) => e.key));
    expect(workbook.filter((e, i) => added.has(e.key) && filled.filter((text) => text === filled[i]).length > 1)
      .map((e) => e.key)).toEqual([]);
  });

  it('keeps accepted variants intact, even when correcting a different gap', () => {
    const train = get('train');
    for (const destination of ['に', 'へ']) {
      const result = gradeExercise(train, ['を', destination]);
      expect(result.results).toEqual([false, true]);
      expect(stripRuby(result.lines[0])).toBe('電車で会社' + destination + '行きました。');
    }
    expect(gradeExercise(get('souvenir'), ['から', 'を']).correct).toBe(true);
    expect(gradeExercise(get('years'), ['に', '×']).lines.map(stripRuby)).toEqual(['日本に2年います。']);
    expect(gradeExercise(get('skill'), ['×']).lines[1]).toBe('×');
  });

  it('allows rearranging placed tiles without duplicates', () => {
    const item = get('break');
    const [a, b, c] = item.slots.map((s) => s.accepted[0]);
    expect(chooseSlot(item, [a, b, null], 2, b)).toEqual([a, null, b]);
    const fixed = chooseSlot(item, [a, c, b], 2, c);
    expect(gradeExercise(item, fixed).lines.map(stripRuby)).toEqual(['ちょっと休みましょう。']);
  });

  it('scopes sessions by lesson and skill, varies the mix and favours misses', () => {
    for (let lesson = 1; lesson <= 12; lesson++) {
      const current = workbookRound(workbook, lesson, 'lesson', 3);
      expect(current.every((i) => i.lesson === lesson)).toBe(true);
      expect(current.length).toBe(Math.min(10, workbook.filter((e) => e.lesson === lesson).length));
      const mixed = workbookRound(workbook, lesson, 'mixed', 4);
      expect(mixed.every((i) => i.lesson <= lesson)).toBe(true);
    }
    for (const skill of Object.keys(skills) as Skill[]) {
      const set = workbookRound(workbook, 12, skill, 1);
      expect(set.length).toBeGreaterThan(0);
      expect(set.every((i) => i.skill === skill)).toBe(true);
    }
    const a = workbookRound(workbook, 12, 'mixed', 4, ['superlative']);
    expect(a[0].patternId).toBe('superlative');
    expect(new Set(a.map((q) => q.skill)).size).toBeGreaterThanOrEqual(5);
    expect(a).toEqual(workbookRound(workbook, 12, 'mixed', 4, ['superlative']));
    const keys = a.map((q) => q.key);
    const b = workbookRound(workbook, 12, 'mixed', 4, [], keys);
    expect(b.some((q) => keys.includes(q.key))).toBe(false);
  });

  it('narrows a round to one pattern’s exercises up to the lesson', () => {
    const round = workbookRound(workbook, 11, 'pattern:duration', 1);
    expect(round.map((i) => i.key).sort()).toEqual(
      workbook.filter((e) => e.patternId === 'duration' && e.lesson <= 11).map((e) => e.key).sort().slice(0, 10),
    );
    expect(round.length).toBeGreaterThan(1);
    expect(workbookRound(workbook, 4, 'pattern:duration', 1)).toEqual([]);
  });
});

it('builds a fresh round only from missed patterns and keeps the questions eligible for the lesson', () => {
  const first = targetedWorkbookRound(workbook, 12, ['dake', 'counter-placement'], 19);
  expect(first.length).toBeGreaterThan(0);
  expect(first.every((item) => ['dake', 'counter-placement'].includes(item.patternId))).toBe(true);
  expect(first.every((item) => item.lesson <= 12)).toBe(true);
  const next = targetedWorkbookRound(workbook, 12, ['dake', 'counter-placement'], 21, first.map((item) => item.key));
  expect(next.every((item) => item.lesson <= 12)).toBe(true);
  expect(next.some((item) => ['dake', 'counter-placement'].includes(item.patternId))).toBe(true);
  expect(next.some((item) => first.some((prior) => prior.key === item.key))).toBe(false);
  expect(targetedWorkbookRound(workbook, 2, ['gurai-goro'], 12)).toEqual([]);
});
