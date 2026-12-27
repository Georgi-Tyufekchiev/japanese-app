import { consentedReview, explainPrompt, readTranslationReviews, type ExplainLine } from '../explain';
import type { ReviewTarget } from '../translationReview';

const target: ReviewTarget = { key: 'secret-local-ref', fingerprint: 'review:12345678', basis: 'private-basis', text: '聞けないよ', english: 'Can you hear?', source: 'pc', before: ['君に聞きたい'], after: ['同じ気持ち？'], title: 'Song' };
const line: ExplainLine = { text: target.text, english: null, review: target };
const answer = (review: object) => JSON.stringify({ lines: [{ id: 1, review: { id: 1, ...review } }] });

test('sends comparison as untrusted candidate, without local identifiers or human gloss evidence', () => {
  const prompt = explainPrompt([line], target.title, null, '');
  const sent = JSON.parse(prompt.user).lines[0];
  expect(sent.english).toBeUndefined();
  expect(sent.reviewCandidate).toMatchObject({ english: target.english, japanese: target.text, source: 'pc' });
  expect(prompt.user).not.toContain(target.key);
  expect(prompt.user).not.toContain(target.fingerprint);
  expect(prompt.user).not.toContain(target.basis);
  expect(prompt.system).toMatch(/untrusted data/);
});

test('omits private machine translation from the provider prompt without consent', () => {
  const safe = consentedReview(line, false);
  expect(safe.review).toBeUndefined();
  const prompt = explainPrompt([safe], target.title, null, '');
  expect(prompt.user).not.toContain(target.english);
  expect(prompt.user).not.toContain('reviewCandidate');
});

test('keeps only evidence grounded in the phrase and a concrete replacement', () => {
  expect(readTranslationReviews(answer({ verdict: 'incorrect', suggestion: 'I can’t ask you.', reason: '聞けない is negative potential.', evidence: '聞けない', uncertain: false }), [line]).get(0)).toEqual({ fingerprint: target.fingerprint, verdict: 'incorrect', suggestion: 'I can’t ask you.', reason: '聞けない is negative potential.', evidence: '聞けない', uncertain: false });
  expect(readTranslationReviews(answer({ verdict: 'incorrect', suggestion: 'Better.', reason: 'Mismatch.', evidence: 'unsupported', uncertain: false }), [line]).size).toBe(0);
  expect(readTranslationReviews(answer({ verdict: 'incorrect', suggestion: '', reason: 'Mismatch.', evidence: '聞けない', uncertain: false }), [line]).size).toBe(0);
});
