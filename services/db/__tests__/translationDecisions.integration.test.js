/** Portable learner decisions are independent from source translations and have local optimistic undo. */
const { createNodeDatabase } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

describe('translation decisions', () => {
  let decisions;
  beforeEach(() => {
    mockDb = createNodeDatabase();
    decisions = require('../translationDecisions');
  });

  afterEach(() => mockDb._sqlite.close());

  it('saves atomically with optimistic revisions, supports first edit undo and local history', async () => {
    await decisions.saveTranslationDecisions([{ key: 'phrase:a', expected: null, kind: 'manual', text: 'My wording', basis: 'fp1', dismissed: null, original: 'Source' }]);
    let rows = await decisions.getTranslationDecisions(['phrase:a']);
    const saved = rows.get('phrase:a');
    expect(saved).toMatchObject({ kind: 'manual', text: 'My wording', original: 'Source' });
    await expect(decisions.saveTranslationDecisions([
      { key: 'phrase:a', expected: null, kind: 'accepted', text: 'Late answer', basis: 'fp1', dismissed: null },
    ])).rejects.toThrow(/changed/);
    await decisions.undoTranslationDecision('phrase:a', saved.revision);
    expect((await decisions.getTranslationDecisions(['phrase:a'])).get('phrase:a')).toMatchObject({ kind: 'reset', text: null });
  });

  it('rolls back a multi-key write when any expected revision is stale', async () => {
    await expect(decisions.saveTranslationDecisions([
      { key: 'one', expected: null, kind: 'manual', text: 'one', basis: 'a', dismissed: null },
      { key: 'two', expected: 'wrong', kind: 'manual', text: 'two', basis: 'b', dismissed: null },
    ])).rejects.toThrow(/changed/);
    expect((await decisions.getTranslationDecisions(['one', 'two'])).size).toBe(0);
  });
});
