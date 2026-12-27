import { preparedSuggestion, type ReviewTarget } from '@/utils/translationReview';
import { estimateReviewRequests, requestReviewRequests } from './explain';
import { getReviewConsent, getTranslationReviews } from './reviewCache';
export { getReviewConsent, setReviewConsent } from './reviewCache';

async function outstanding(targets: readonly ReviewTarget[]) {
  const unique = new Map(targets.map((t) => [t.fingerprint, t]));
  const known = await getTranslationReviews([...unique.keys()]);
  return [...unique.values()].filter((t) => !known.has(t.fingerprint) && !preparedSuggestion(t));
}

export async function estimateReviews(targets: readonly ReviewTarget[]): Promise<{usd:number;requests:number}> {
  const missing = await outstanding(targets);
  if (!missing.length) return { usd: 0, requests: 0 };
  return estimateReviewRequests(missing);
}

export async function requestReviews(targets: readonly ReviewTarget[], maxUsd: number, options?: {cancelled?:()=>boolean;onProgress?:()=>void}): Promise<void> {
  if (!Number.isFinite(maxUsd) || maxUsd < 0) throw new Error('Review the cost before continuing.');
  const missing = await outstanding(targets);
  if (!missing.length) return;
  if (missing.some((t) => t.source !== 'human') && !(await getReviewConsent())) throw new Error('Enable private wording in AI help to review these translations.');
  await requestReviewRequests(missing, maxUsd, options);
}
