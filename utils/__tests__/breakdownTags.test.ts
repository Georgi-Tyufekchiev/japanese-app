import { formTags, knowsStep, tag } from '../breakdownTags';
import { STEP_LABELS_IN_USE } from '../deinflect';
import { getPattern } from '../grammarPatterns';

const said = (form: string) => formTags(form).map((t) => `${t.text} ${t.says}`);

describe('the labels of a word’s endings (docs/songs.md 11.10)', () => {
  it('know every step a word can be taken apart by, so a "not" is never left out', () => {
    expect([...STEP_LABELS_IN_USE].filter((step) => !knowsStep(step))).toEqual([]);
    expect(knowsStep('No such step')).toBe(false);
    for (const step of STEP_LABELS_IN_USE) if (/negative|: not\b/i.test(step)) expect([step, formTags(step).map((t) => t.says).join()]).toEqual([step, expect.stringMatching(/not|without|can't/)]);
  });

  it('stand in the order they are said, each two or three words long', () => {
    expect(said('Potential / passive · Negative · Past')).toEqual(['〜られる can', 'ない not', 'た past']);
    for (const step of STEP_LABELS_IN_USE) for (const t of formTags(step)) expect([t.says, t.says.split(' ').length <= 3]).toEqual([t.says, true]);
  });

  it('count て only where the word ends with it', () => {
    expect(said('て-form')).toEqual(['て and']);
    expect(said('て-form · Negative')).toEqual(['ない not']);
  });

  it('lead only to patterns there are', () => {
    for (const step of STEP_LABELS_IN_USE) for (const t of formTags(step)) if (t.patternId) expect(getPattern(t.patternId)).toBeTruthy();
    expect(tag('ほど', 'so much that', 'no-such-pattern').patternId).toBeNull();
  });
});
