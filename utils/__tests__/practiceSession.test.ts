import { PRACTICE_FORMATS, type PracticeFormat } from '../../types/review';
import {
  buildSession,
  kanjiSubject,
  planQuotas,
  wordSubject,
  type SessionCandidate,
  type SessionCandidates,
  type SessionSlot,
} from '../practiceSession';

type Item = string;

/** `n` candidates of a format, each about its own word (w:<base + i>), named "<format>:<i>". */
function words(format: PracticeFormat, n: number, base: number): SessionCandidate<Item>[] {
  return Array.from({ length: n }, (_, i) => ({ item: `${format}:${i}`, subjects: [wordSubject(base + i)] }));
}

const countOf = (slots: SessionSlot<Item>[], format: PracticeFormat) => slots.filter((s) => s.format === format).length;
const subjectsOf = (candidates: SessionCandidates<Item>, slot: SessionSlot<Item>) =>
  (candidates[slot.format] ?? []).find((c) => c.item === slot.item)?.subjects ?? [];

describe('planQuotas', () => {
  it("splits evenly, the remainder in format order", () => {
    const all = Object.fromEntries(PRACTICE_FORMATS.map((f) => [f, 50]));
    expect(planQuotas(20, all)).toEqual({ flashcards: 4, produce: 4, reading: 3, listening: 3, cloze: 3, compounds: 3 });
    expect(planQuotas(5, { reading: 50, cloze: 50, compounds: 50 })).toEqual({ reading: 2, cloze: 2, compounds: 1 });
  });

  it("passes a short format's share on, to the formats that have more", () => {
    expect(planQuotas(20, { flashcards: 2, reading: 50, listening: 50 })).toEqual({ flashcards: 2, reading: 10, listening: 8 });
    expect(planQuotas(10, { flashcards: 1, cloze: 2, compounds: 50 })).toEqual({ flashcards: 1, cloze: 2, compounds: 7 });
  });

  it('is short when everything together is short, and empty with nothing', () => {
    expect(planQuotas(20, { reading: 3, listening: 4 })).toEqual({ reading: 3, listening: 4 });
    expect(planQuotas(20, {})).toEqual({});
    expect(planQuotas(0, { reading: 3 })).toEqual({});
  });
});

describe('buildSession', () => {
  it("takes even quotas over the formats, and passes a short format's share on", () => {
    const candidates = { reading: words('reading', 30, 100), listening: words('listening', 30, 200), cloze: words('cloze', 30, 300) };
    const even = buildSession(candidates, 10, 1);
    expect([countOf(even, 'reading'), countOf(even, 'listening'), countOf(even, 'cloze')]).toEqual([4, 3, 3]);

    const short = buildSession({ ...candidates, listening: words('listening', 1, 200) }, 10, 1);
    expect(short).toHaveLength(10);
    expect(countOf(short, 'listening')).toBe(1);
    expect(countOf(short, 'reading') + countOf(short, 'cloze')).toBe(9);
  });

  it('takes each format from the head of its list: misses first, then the weakest', () => {
    const candidates = { reading: words('reading', 20, 100), listening: words('listening', 20, 200) };
    const session = buildSession(candidates, 8, 3);
    for (const format of ['reading', 'listening'] as const) {
      const asked = session.filter((s) => s.format === format).map((s) => s.item);
      expect(asked).toEqual([0, 1, 2, 3].map((i) => `${format}:${i}`));
    }
  });

  it('mixes the formats round by round, the shuffle following the seed', () => {
    const candidates = { reading: words('reading', 6, 100), listening: words('listening', 6, 200), cloze: words('cloze', 6, 300) };
    const session = buildSession(candidates, 12, 7);
    // Every round holds one item of each format, so each run of three has all of them.
    for (let round = 0; round < 4; round += 1) {
      expect(new Set(session.slice(round * 3, round * 3 + 3).map((s) => s.format)).size).toBe(3);
    }
    expect(buildSession(candidates, 12, 7)).toEqual(session);
    const orders = new Set(Array.from({ length: 12 }, (_, seed) => buildSession(candidates, 12, seed).map((s) => s.format).join()));
    expect(orders.size).toBeGreaterThan(1);
  });

  it('never takes a subject twice while other items remain, whatever the format', () => {
    // The same ten words in three formats: a word is asked in one format only.
    const candidates = { reading: words('reading', 10, 1), listening: words('listening', 10, 1), compounds: words('compounds', 10, 1) };
    const session = buildSession(candidates, 10, 5);
    expect(session).toHaveLength(10);
    const subjects = session.flatMap((s) => subjectsOf(candidates, s));
    expect(new Set(subjects).size).toBe(10);
  });

  it('takes a subject twice, in another format, only when the session would be short, and never a third time', () => {
    const candidates = { reading: words('reading', 6, 1), listening: words('listening', 6, 1) };
    const session = buildSession(candidates, 12, 2);
    expect(session).toHaveLength(12);
    const times = new Map<string, number>();
    for (const slot of session) for (const s of subjectsOf(candidates, slot)) times.set(s, (times.get(s) ?? 0) + 1);
    expect([...times.values()].every((n) => n === 2)).toBe(true);

    const trio = { ...candidates, cloze: words('cloze', 6, 1) };
    const three = buildSession(trio, 30, 2);
    expect(three).toHaveLength(12);
    const per = new Map<string, Set<string>>();
    for (const slot of three) for (const s of subjectsOf(trio, slot)) per.set(s, (per.get(s) ?? new Set()).add(slot.format));
    expect([...per.values()].every((formats) => formats.size === 2)).toBe(true);
  });

  it('never has the same subject twice in a row, and a repeated one is at least 3 apart', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      const candidates = {
        reading: words('reading', 8, 1),
        listening: words('listening', 8, 1),
        compounds: words('compounds', 4, 3),
      };
      const session = buildSession(candidates, 20, seed);
      const subjects = session.map((s) => subjectsOf(candidates, s)[0]);
      for (let i = 0; i < subjects.length; i += 1) {
        for (let j = i + 1; j < Math.min(i + 3, subjects.length); j += 1) expect(subjects[j]).not.toBe(subjects[i]);
      }
    }
  });

  it('counts a Fill the gap item as both its word and its kanji', () => {
    const cloze: SessionCandidate<Item>[] = [
      { item: 'cloze:0', subjects: [wordSubject(1), kanjiSubject(10)] },
      { item: 'cloze:1', subjects: [wordSubject(2), kanjiSubject(10)] },
    ];
    // Kanji 10 is the hidden kanji of both and the subject of a card: in the first pass only one of the three comes.
    const candidates = {
      cloze,
      flashcards: [
        { item: 'flashcards:0', subjects: [kanjiSubject(10)] },
        { item: 'flashcards:1', subjects: [kanjiSubject(11)] },
      ],
    };
    const session = buildSession(candidates, 2, 1);
    expect(session).toHaveLength(2);
    const items = session.map((s) => s.item);
    expect(items.filter((item) => item === 'cloze:0' || item === 'cloze:1' || item === 'flashcards:0')).toHaveLength(1);
    expect(items).toContain('flashcards:1');
  });

  it("never takes a word's reading card together with its English -> Japanese card", () => {
    const candidates = {
      flashcards: [
        { item: 'f:5', subjects: [wordSubject(5)] },
        { item: 'f:6', subjects: [wordSubject(6)] },
        { item: 'f:k', subjects: [kanjiSubject(5)] },
      ],
      produce: [
        { item: 'p:5', subjects: [wordSubject(5)] },
        { item: 'p:7', subjects: [wordSubject(7)] },
      ],
    };
    for (let seed = 0; seed < 20; seed += 1) {
      // Long enough that the second pass runs: still never both.
      const items = buildSession(candidates, 10, seed).map((s) => s.item);
      expect(items.includes('f:5') && items.includes('p:5')).toBe(false);
      expect(items).toEqual(expect.arrayContaining(['f:6', 'f:k', 'p:7']));
      expect(items).toHaveLength(4);
    }
    // A kanji card is another subject: it sits beside the word's English -> Japanese card.
    const kanjiCard = { flashcards: candidates.flashcards.slice(2), produce: [{ item: 'p:k', subjects: [wordSubject(5)] }] };
    expect(buildSession(kanjiCard, 5, 1)).toHaveLength(2);
  });

  it('gives a short session from a short pool, never padding', () => {
    const candidates = { reading: words('reading', 3, 1), cloze: words('cloze', 2, 100) };
    expect(buildSession(candidates, 20, 1)).toHaveLength(5);
    expect(buildSession({}, 20, 1)).toEqual([]);
    expect(buildSession({ reading: [] }, 20, 1)).toEqual([]);
    expect(buildSession(candidates, 0, 1)).toEqual([]);
  });

  it('never returns more than asked, and only the formats given', () => {
    const candidates = { reading: words('reading', 30, 1), compounds: words('compounds', 30, 100) };
    const session = buildSession(candidates, 7, 9);
    expect(session).toHaveLength(7);
    expect(session.every((s) => s.format === 'reading' || s.format === 'compounds')).toBe(true);
  });
});
