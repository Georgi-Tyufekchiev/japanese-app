import { getGrammarRetention } from '../grammarRetention';

const rows: { pattern_id: string; correct: number; answered_at: string }[] = [];
const mockGetAllAsync = jest.fn(async (..._args: unknown[]) => rows);
jest.mock('../connection', () => ({ getDatabase: () => ({ getAllAsync: (...args: unknown[]) => mockGetAllAsync(...args) }) }));

describe('grammar retention cues', () => {
  beforeEach(() => {
    rows.length = 0;
    mockGetAllAsync.mockClear();
  });

  it('counts distinct local practice days and schedules correct answers at spaced intervals', async () => {
    rows.push(
      { pattern_id: 'ga-subject', correct: 1, answered_at: '2026-12-01T10:00:00.000Z' },
      { pattern_id: 'ga-subject', correct: 1, answered_at: '2026-12-01T11:00:00.000Z' },
      { pattern_id: 'ga-subject', correct: 1, answered_at: '2026-12-03T10:00:00.000Z' },
      { pattern_id: 'wo-object', correct: 1, answered_at: '2026-12-04T10:00:00.000Z' },
    );

    const result = await getGrammarRetention(new Date('2026-12-05T12:00:00.000Z'));
    expect(result.get('ga-subject')).toEqual({
      misses: 0, lastMissDay: null,
      days: 2,
      lastCorrect: true,
      lastDay: '2026-12-03',
      revisitDay: '2026-12-06',
      label: 'Correct on 2 days',
    });
    expect(result.get('wo-object')).toEqual({
      misses: 0, lastMissDay: null,
      days: 1,
      lastCorrect: true,
      lastDay: '2026-12-04',
      revisitDay: '2026-12-05',
      label: 'Correct on 1 day',
    });
  });

  it('prioritises a latest miss with a one day revisit regardless of earlier successes', async () => {
    rows.push(
      { pattern_id: 'wo-object', correct: 1, answered_at: '2026-12-01T10:00:00.000Z' },
      { pattern_id: 'wo-object', correct: 1, answered_at: '2026-12-03T10:00:00.000Z' },
      { pattern_id: 'wo-object', correct: 0, answered_at: '2026-12-05T10:00:00.000Z' },
    );
    const result = await getGrammarRetention(new Date('2026-12-05T12:00:00.000Z'));
    expect(result.get('wo-object')).toEqual({
      misses: 1, lastMissDay: '2026-12-05',
      days: 0,
      lastCorrect: false,
      lastDay: '2026-12-05',
      revisitDay: '2026-12-06',
      label: 'Worth another look',
    });
  });

  it('resets the interval after a miss and caps same day correction at one day', async () => {
    rows.push(
      { pattern_id: 'wo-object', correct: 1, answered_at: '2026-12-01T10:00:00.000Z' },
      { pattern_id: 'wo-object', correct: 1, answered_at: '2026-12-03T10:00:00.000Z' },
      { pattern_id: 'wo-object', correct: 0, answered_at: '2026-12-05T10:00:00.000Z' },
      { pattern_id: 'wo-object', correct: 1, answered_at: '2026-12-05T11:00:00.000Z' },
      { pattern_id: 'wo-object', correct: 1, answered_at: '2026-12-08T10:00:00.000Z' },
      { pattern_id: 'wo-object', correct: 1, answered_at: '2026-12-09T10:00:00.000Z' },
    );
    const result = await getGrammarRetention(new Date('2026-12-05T12:00:00.000Z'));
    expect(result.get('wo-object')).toEqual({
      misses: 1, lastMissDay: '2026-12-05',
      days: 1,
      lastCorrect: true,
      lastDay: '2026-12-05',
      revisitDay: '2026-12-06',
      label: 'Correct on 1 day',
    });
    expect(mockGetAllAsync.mock.calls[0][1]).toBe('2026-12-05T12:00:00.000Z');
  });

  it('canonicalises merged ids and uses answer order for equal timestamps', async () => {
    const date = new Date(2026, 11, 1, 12);
    const answered_at = date.toISOString();
    rows.push(
      { pattern_id: 'doko-ka', correct: 0, answered_at },
      { pattern_id: 'qword-ka', correct: 1, answered_at },
    );
    const history = await getGrammarRetention(date);
    expect(history.size).toBe(1);
    expect(history.get('qword-ka')).toMatchObject({ days: 1, lastCorrect: true, revisitDay: '2026-12-02' });
    expect(mockGetAllAsync.mock.calls[0][0]).toContain("format = 'grammar'");
  });
});
