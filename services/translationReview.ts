import { preparedSuggestion, type ReviewTarget } from '@/utils/translationReview';
import { estimateReviewRequests, requestReviewRequests } from './explain';
import { getNoVerdicts, getReviewConsent, getTranslationReviews, getUncertainReviews } from './reviewCache';
export { getReviewConsent, setReviewConsent } from './reviewCache';

async function outstanding(targets: readonly ReviewTarget[]) {
  const unique = new Map(targets.map((t) => [t.fingerprint, t]));
  const known = await getTranslationReviews([...unique.keys()]);
  const none = await getNoVerdicts([...unique.keys()]);
  return [...unique.values()].filter((t) => !known.has(t.fingerprint) && !none.has(t.fingerprint) && !preparedSuggestion(t));
}

export async function estimateReviews(targets: readonly ReviewTarget[]): Promise<{usd:number;requests:number;retryUnknown?:boolean;modelId?:string;effort?:string}> {
  const missing = await outstanding(targets);
  if (!missing.length) return { usd: 0, requests: 0 };
  const [cost, uncertain] = await Promise.all([
    estimateReviewRequests(missing),
    getUncertainReviews(missing.map((target) => target.fingerprint)),
  ]);
  return uncertain.size ? { ...cost, retryUnknown: true } : cost;
}

export async function requestReviews(targets: readonly ReviewTarget[], maxUsd: number, options?: {cancelled?:()=>boolean;onProgress?:()=>void;retryUnknown?:boolean;validateBatch?:(targets:readonly ReviewTarget[])=>Promise<void>;modelId?:string;effort?:'low'|'medium'|'high'}): Promise<{noAnswer:number}> {
  if (!Number.isFinite(maxUsd) || maxUsd < 0) throw new Error('Review the cost before continuing.');
  const missing = await outstanding(targets);
  if (!missing.length) return { noAnswer: 0 };
  const uncertain = await getUncertainReviews(missing.map((t) => t.fingerprint));
  if (uncertain.size && !options?.retryUnknown) throw new Error('A previous review request may have incurred a charge. Recheck the estimate and explicitly approve a retry.');
  if (missing.some((t) => t.source !== 'human') && !(await getReviewConsent())) throw new Error('Enable private wording in AI help to review these translations.');
  return requestReviewRequests(missing, maxUsd, options);
}
