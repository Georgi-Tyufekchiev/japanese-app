import { chooseWritingDue, type DueWriting, type WritingLimits } from '../writingPile';

type Row = DueWriting & { id: string };
const row = (id: string, recall: number, late = true, inList = false): Row => ({ id, recall, late, inList });
const limits = (changes: Partial<WritingLimits> = {}): WritingLimits => ({
  relearnPerDay: 2,
  forgottenToday: 0,
  room: Infinity,
  newWhenBacklog: true,
  ...changes,
});
const ids = (rows: Row[]) => rows.map((r) => r.id);

describe('chooseWritingDue', () => {
  const pile = [row('weak', 0.1), row('mid', 0.5), row('strong', 0.8), row('listed', 0.3, true, true)];

  it('without a limit serves everything, the lists first and then the weakest', () => {
    const chosen = chooseWritingDue(pile, limits({ relearnPerDay: 0, forgottenToday: 9 }));
    expect(ids(chosen.due)).toEqual(['listed', 'weak', 'mid', 'strong']);
    expect(chosen).toMatchObject({ forgetsLeft: null, newAllowed: true });
  });

  it('keeps that order while no more are late than may be forgotten', () => {
    const chosen = chooseWritingDue([row('b', 0.6), row('a', 0.2), row('today', 0.4, false)], limits());
    expect(ids(chosen.due)).toEqual(['a', 'today', 'b']);
    expect(chosen).toMatchObject({ forgetsLeft: 2, newAllowed: true });
  });

  it('serves a pile from the strongest, after what is due today', () => {
    const rows = [...pile, row('today weak', 0.2, false), row('today strong', 0.9, false)];
    const chosen = chooseWritingDue(rows, limits());
    expect(ids(chosen.due)).toEqual(['today strong', 'today weak', 'strong', 'mid']);
    expect(chosen).toMatchObject({ forgetsLeft: 2, newAllowed: false });
  });

  it('chooses the late ones by recall alone, the lists only leading among them', () => {
    expect(ids(chooseWritingDue(pile, limits({ relearnPerDay: 3 })).due)).toEqual(['listed', 'strong', 'mid']);
    expect(ids(chooseWritingDue(pile, limits()).due)).toEqual(['strong', 'mid']);
  });

  it('lets new kanji come under a pile when fewer new under a backlog is off', () => {
    expect(chooseWritingDue(pile, limits({ newWhenBacklog: false })).newAllowed).toBe(true);
  });

  it('counts the kanji forgotten today, and serves nothing once they are used up', () => {
    expect(ids(chooseWritingDue(pile, limits({ forgottenToday: 1 })).due)).toEqual(['strong']);
    expect(chooseWritingDue([...pile, row('today', 0.9, false)], limits({ forgottenToday: 3, newWhenBacklog: false }))).toEqual({
      due: [],
      forgetsLeft: 0,
      newAllowed: false,
    });
  });

  it('keeps a pile within the daily review limit', () => {
    const rows = [...pile, row('today weak', 0.2, false), row('today strong', 0.9, false)];
    expect(ids(chooseWritingDue(rows, limits({ room: 3 })).due)).toEqual(['today strong', 'today weak', 'strong']);
    expect(ids(chooseWritingDue(rows, limits({ room: 1 })).due)).toEqual(['today strong']);
    expect(chooseWritingDue(rows, limits({ room: 0 })).due).toEqual([]);
  });
});
