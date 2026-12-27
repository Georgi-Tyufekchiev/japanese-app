import type { GrammarRetention } from '@/services/db/grammarRetention';
import {
  choosePattern,
  dueAgain,
  GUIDE_BUDGETS,
  nextStep,
  parseGuide,
  patternCandidates,
  patternKind,
  pickPrompts,
  pickQuestions,
  questionAnswered,
  remember,
  reviewOrder,
  SHOWN_MAX,
  stepPosition,
  stepsFor,
  type GuideDay,
  type GuideStored,
} from '@/utils/guide';
import { createRandom } from '@/utils/daily/seed';
import { workbook } from '@/utils/workbook';

const date = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
const entry = (over: Partial<GrammarRetention>): GrammarRetention => ({
  misses: 0, lastMissDay: null, days: 1, lastCorrect: true, lastDay: date(0), revisitDay: date(1), label: '', ...over,
});
const candidates = patternCandidates(11);
const choose = (retention: [string, GrammarRetention][], extra: Partial<Parameters<typeof choosePattern>[0]> = {}) =>
  choosePattern({ candidates, lesson: 11, retention: new Map(retention), notYet: {}, today: date(10), last: null, ...extra });

describe('the plan', () => {
  it('leaves out Remember with nothing due, and writing and Say it in the short session', () => {
    expect(stepsFor({ length: 15, due: { writing: 1, cards: 0 } })).toEqual(['remember', 'practise', 'say', 'real']);
    expect(stepsFor({ length: 15, due: { writing: 0, cards: 0 } })).toEqual(['practise', 'say', 'real']);
    expect(stepsFor({ length: 5, due: { writing: 4, cards: 0 } })).toEqual(['practise', 'real']);
    expect(stepsFor({ length: 5, due: { writing: 0, cards: 2 } })).toEqual(['remember', 'practise', 'real']);
    expect(GUIDE_BUDGETS[15]).toMatchObject({ writing: 3, cards: 10, questions: 5, say: 3 });
    expect(GUIDE_BUDGETS[30]).toMatchObject({ writing: 6, cards: 20, questions: 10, say: 5 });
    expect(GUIDE_BUDGETS[5]).toMatchObject({ writing: 0, cards: 6, questions: 3, say: 0 });
  });

  it('says where it is and what is next', () => {
    const day = { steps: ['practise', 'say', 'real'], done: ['practise'] } as unknown as GuideDay;
    expect(nextStep(day)).toBe('say');
    expect(stepPosition(day, 'say')).toEqual({ position: 2, total: 3 });
    expect(nextStep({ ...day, done: ['practise', 'say', 'real'] })).toBeNull();
  });

  it('reads a damaged or older stored value without failing, and keeps what was shown bounded', () => {
    expect(parseGuide(undefined)).toEqual({ day: null, length: 15, shown: [], notYet: {}, last: null });
    expect(parseGuide({ day: { date: 'x' }, length: 7, shown: 'no', notYet: [], last: 3 }).day).toBeNull();
    const many = Array.from({ length: SHOWN_MAX + 5 }, (_, i) => `k${i}`);
    expect(remember(many, ['k6'])).toHaveLength(SHOWN_MAX);
    expect(remember(['a', 'b'], ['a'])).toEqual(['b', 'a']);
  });
});

describe('the pattern of the day', () => {
  it('has only patterns up to the lesson that can be practised', () => {
    expect(candidates.length).toBeGreaterThan(20);
    expect(candidates.every((c) => c.lesson <= 11)).toBe(true);
  });

  const lastNew = { date: date(8), pattern: 'none', kind: 'new' as const };
  const lastOld = { date: date(8), pattern: 'none', kind: 'old' as const };
  const miss = ['wa-topic', entry({ lastCorrect: false, lastDay: date(9) })] as [string, GrammarRetention];
  const overdue: [string, GrammarRetention][] = [['mo-also', entry({ revisitDay: date(5) })], ['ka-question', entry({ revisitDay: date(3) })]];
  const lessonOf = (id: string) => candidates.find((c) => c.id === id)?.lesson;

  it('takes a new one after an old one (or none), the current lesson’s first, then earlier lessons’', () => {
    for (const last of [null, lastOld, { date: date(8), pattern: 'none' }]) {
      const id = choose([miss, ...overdue], { last }) as string;
      expect(patternKind(id, new Map([miss, ...overdue]), {})).toBe('new');
      expect(lessonOf(id)).toBe(11);
    }
    const lesson11: [string, GrammarRetention][] = candidates.filter((c) => c.lesson === 11).map((c) => [c.id, entry({ revisitDay: date(20) })]);
    expect(lessonOf(choose(lesson11) as string)).toBe(10);
  });

  it('takes an old one after a new one: a miss or "Not yet", then the longest overdue', () => {
    expect(choose([...overdue, miss], { last: lastNew })).toBe('wa-topic');
    expect(choose(overdue, { last: lastNew, notYet: { desu: date(9) } })).toBe('desu');
    // "Not yet" today waits for tomorrow.
    expect(choose(overdue, { last: lastNew, notYet: { desu: date(10) } })).toBe('ka-question');
    // Nothing due or missed: a new one again.
    const waiting: [string, GrammarRetention][] = [['desu', entry({ revisitDay: date(20) })]];
    expect(patternKind(choose(waiting, { last: lastNew }) as string, new Map(waiting), {})).toBe('new');
    // Nothing new left: the longest untouched.
    const all = candidates.map((c) => [c.id, entry({ lastDay: date(c.id === 'desu' ? 1 : 8), revisitDay: date(20) })] as [string, GrammarRetention]);
    expect(choose(all)).toBe('desu');
  });

  it('is not yesterday’s again, unless there is nothing else', () => {
    const last = (day: number) => ({ date: date(day), pattern: 'wa-topic', kind: 'new' as const });
    expect(choose([miss], { last: last(9) })).not.toBe('wa-topic');
    expect(choose([miss], { last: last(7) })).toBe('wa-topic');
    expect(choose([miss], { candidates: [{ id: 'wa-topic', lesson: 1, sayable: true }], last: last(9) })).toBe('wa-topic');
  });
});

/** The retention rule of services/db/grammarRetention.ts, one answer at a time. */
function answered(retention: Map<string, GrammarRetention>, id: string, correct: boolean, n: number) {
  const before = retention.get(id);
  const days = !correct ? 0 : before?.lastCorrect && before.lastDay === date(n) ? before.days : (before?.days ?? 0) + 1;
  const wait = [1, 3, 7, 14, 30][Math.max(0, Math.min(4, days - 1))];
  retention.set(id, entry({ lastCorrect: correct, lastDay: date(n), days, revisitDay: date(n + wait) }));
}

/** Sessions on the given days: the pattern of the day, then Practise's questions, one answer in eight wrong. */
function simulate(lesson: number, length: 5 | 15 | 30, days: number[], seed = 3) {
  const all = patternCandidates(lesson);
  const pool: { key: string; patternId: string }[] = all.flatMap((c) => Array.from({ length: 8 }, (_, i) => ({ key: `${c.id}:${i}`, patternId: c.id })));
  const random = createRandom(seed);
  const retention = new Map<string, GrammarRetention>();
  let notYet: Record<string, string> = {};
  let last: GuideStored['last'] = null;
  let shown: string[] = [];
  const sessions = days.map((n) => {
    const today = date(n);
    const pattern = choosePattern({ candidates: all, lesson, retention, notYet, today, last }) as string;
    const kind = patternKind(pattern, retention, notYet);
    last = { date: today, pattern, kind };
    delete notYet[pattern];
    const order = reviewOrder({ candidates: all, lesson, retention, notYet, today, pattern });
    const due = order.filter((id) => {
      const r = retention.get(id);
      return (r && (!r.lastCorrect || r.revisitDay <= today)) || (notYet[id] ?? today) < today;
    });
    const budget = GUIDE_BUDGETS[length];
    const round = pickQuestions({ pool, pattern, others: order, count: budget.questions, onPattern: budget.onPattern, shown, seed: n });
    for (const q of round) {
      answered(retention, q.patternId, random.next() > 0.125, n);
      shown = remember(shown, [q.key]);
    }
    notYet = Object.fromEntries(Object.entries(notYet).filter(([id]) => !round.some((q) => q.patternId === id)));
    // Now and then a sentence isn't said.
    if (random.next() < 0.15) notYet[pattern] = today;
    const revisit = notYet[pattern] ? date(n + 1) : (retention.get(pattern) as GrammarRetention).revisitDay;
    return { n, today, pattern, kind, round, order, due, promised: revisit };
  });
  return { sessions, candidates: all };
}

describe('sixty days of sessions', () => {
  const daily = Array.from({ length: 60 }, (_, i) => i);

  it.each([5, 9, 12])('at lesson %i covers the lesson in about two weeks and keeps moving', (lesson) => {
    const { sessions, candidates: all } = simulate(lesson, 15, daily);
    const current = all.filter((c) => c.lesson === lesson).map((c) => c.id);
    const byDay = 1 + Math.max(...current.map((id) => sessions.findIndex((s) => s.pattern === id)));
    const distinct = new Set(sessions.map((s) => s.pattern)).size;
    const most = Math.max(...[...new Set(sessions.map((s) => s.pattern))].map((id) => sessions.filter((s) => s.pattern === id).length));
    process.stdout.write(`lesson ${lesson}: ${current.length} current patterns by day ${byDay}; ${distinct} of ${all.length} patterns in 60 days; most repeats ${most}\n`);
    expect(current.every((id) => sessions.some((s) => s.pattern === id))).toBe(true);
    expect(byDay).toBeLessThanOrEqual(16);
    expect(distinct).toBeGreaterThan(Math.min(20, all.length - 3));
    sessions.slice(1).forEach((s, i) => expect(s.pattern).not.toBe(sessions[i].pattern));
  });

  it.each([15, 30] as const)('asks what was due, oldest first, when there is room (%i min)', (length) => {
    // Some days are skipped.
    const { sessions } = simulate(9, length, daily.filter((n) => n % 5 !== 3 && n % 11 !== 6));
    const slots = GUIDE_BUDGETS[length].questions - GUIDE_BUDGETS[length].onPattern;
    for (const s of sessions) {
      const others = [...new Set(s.round.filter((q) => q.patternId !== s.pattern).map((q) => q.patternId))];
      expect(others).toHaveLength(slots);
      expect([...others].sort()).toEqual(s.order.filter((id) => id !== s.pattern).slice(0, slots).sort());
    }
    sessions.forEach((s, i) => {
      const next = sessions.slice(i + 1).find((t) => t.today >= s.promised);
      if (!next) return;
      // "On or by": an earlier session may already have asked it.
      const came = sessions.slice(i + 1, sessions.indexOf(next) + 1).some((t) => t.pattern === s.pattern || t.round.some((q) => q.patternId === s.pattern));
      // Crowded out: only by patterns that had waited at least as long.
      if (!came) expect(next.due.indexOf(s.pattern)).toBeGreaterThanOrEqual(slots);
    });
  });

  it('orders what comes back: misses, "Not yet", the longest overdue, then the rest', () => {
    const retention = new Map<string, GrammarRetention>([
      ['desu', entry({ lastCorrect: false, lastDay: date(9) })],
      ['mo-also', entry({ revisitDay: date(5) })],
      ['ka-question', entry({ revisitDay: date(3) })],
      ['wa-topic', entry({ revisitDay: date(20), lastDay: date(2) })],
    ]);
    const order = reviewOrder({ candidates, lesson: 11, retention, notYet: { dake: date(9), 'o-object': date(10) }, today: date(10), pattern: 'none' });
    expect(order.slice(0, 5)).toEqual(['desu', 'dake', 'ka-question', 'mo-also', 'wa-topic']);
    expect(order).toHaveLength(candidates.length);
    // The current lesson's unpractised wait for their own day.
    expect(candidates.find((c) => c.id === order[order.length - 1])?.lesson).toBe(11);
  });

  it('uses a "Not yet" up once its question is answered, not on the day it was said', () => {
    const stored = { ...parseGuide({}), notYet: { dake: date(9), desu: date(10) }, day: { pattern: 'mo-also', asked: [], onPattern: 0 } as unknown as GuideDay };
    const one = questionAnswered(stored, { key: 'q1', patternId: 'dake' }, date(10));
    expect(one.notYet).toEqual({ desu: date(10) });
    expect(one.day).toMatchObject({ asked: ['q1'], onPattern: 0 });
    expect(one.shown).toEqual(['q1']);
    const two = questionAnswered(one, { key: 'q2', patternId: 'desu' }, date(10));
    expect(two.notYet).toEqual({ desu: date(10) });
  });
});

describe('questions and prompts', () => {
  const pool = workbook.filter((e) => e.lesson <= 11);
  const pick = (over: Partial<Parameters<typeof pickQuestions>[0]> = {}) =>
    pickQuestions({ pool, pattern: 'dake', others: ['wa-topic', 'desu'], count: 5, onPattern: 3, shown: [], seed: 7, ...over });

  it('asks at least three of the pattern, then one of each of the others in order, never twice', () => {
    const round = pick();
    expect(round).toHaveLength(5);
    expect(round.filter((q) => q.patternId === 'dake').length).toBeGreaterThanOrEqual(3);
    expect(round.map((q) => q.patternId).filter((id) => id !== 'dake').sort()).toEqual(['desu', 'wa-topic']);
    expect(GUIDE_BUDGETS[30].onPattern).toBe(4);
    expect(new Set(round.map((q) => q.key)).size).toBe(5);
    expect(pick({ count: 3 }).every((q) => q.patternId === 'dake')).toBe(true);
  });

  it('takes unseen ones first and nothing already answered', () => {
    const first = pick();
    const second = pick({ shown: first.map((q) => q.key), seed: 8 });
    expect(second.filter((q) => q.patternId === 'dake').some((q) => !first.some((f) => f.key === q.key))).toBe(true);
    const answered = first.slice(0, 2).map((q) => q.key);
    expect(pick({ count: 3, exclude: answered }).map((q) => q.key)).not.toEqual(expect.arrayContaining([answered[0]]));
  });

  it('brings other questions day after day', () => {
    let shown: string[] = [];
    const seen = new Set<string>();
    for (let n = 0; n < 60; n += 1) {
      const round = pick({ shown, seed: n, pattern: candidates[n % candidates.length].id, others: [] });
      round.forEach((q) => seen.add(q.key));
      shown = remember(shown, round.map((q) => q.key));
    }
    expect(seen.size).toBeGreaterThan(150);
  });

  it('mixes the two kinds of prompt, unseen first, and fills from the fallback only when short', () => {
    const own = [
      { key: 't1', kind: 'change' }, { key: 't2', kind: 'change' }, { key: 't3', kind: 'change' },
      { key: 'x1', kind: 'cue' }, { key: 'x2', kind: 'cue' },
    ];
    const other = [{ key: 'o1', kind: 'cue' }];
    const first = pickPrompts({ own, other, count: 3, shown: [], seed: 1 });
    expect(new Set(first.map((p) => p.kind)).size).toBe(2);
    expect(first.map((p) => p.key)).not.toContain('o1');
    const next = pickPrompts({ own, other, count: 2, shown: first.map((p) => p.key), seed: 2 });
    expect(next.some((p) => first.some((f) => f.key === p.key))).toBe(false);
    expect(pickPrompts({ own: own.slice(0, 1), other, count: 3, shown: [], seed: 1 }).map((p) => p.key)).toEqual(['t1', 'o1']);
  });

  it('leaves a prompt asked in Practise for when nothing else is left', () => {
    const own = [{ key: 'w:a', kind: 'say' }, { key: 't1', kind: 'change' }];
    const other = [{ key: 'o1', kind: 'cue' }];
    expect(pickPrompts({ own, other, count: 2, shown: [], held: ['w:a'], seed: 1 }).map((p) => p.key)).toEqual(['t1', 'o1']);
    expect(pickPrompts({ own, other, count: 3, shown: [], held: ['w:a'], seed: 1 }).map((p) => p.key)).toEqual(['t1', 'o1', 'w:a']);
  });

  it('words when a pattern is due again, without saying a session will have room for it', () => {
    expect(dueAgain('2026-01-02', '2026-01-01')).toBe('is due again tomorrow');
    expect(dueAgain('2026-01-04', '2026-01-01')).toBe('is due again in 3 days');
  });
});
