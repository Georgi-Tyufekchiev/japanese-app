import * as db from '@/services/db/explanations';
import type { TranslationReview } from '@/utils/translationReview';

const CONSENT_KEY = 'translation-review-consent-v1';
const cacheKey = (fp: string) => 'review-v1:' + fp;
export async function getReviewConsent(): Promise<boolean> {
  return (await db.getAiState(CONSENT_KEY)) === 'true';
}
export async function setReviewConsent(value: boolean): Promise<void> {
  await db.setAiState(CONSENT_KEY, value ? 'true' : 'false');
}

export async function getTranslationReviews(fingerprints: readonly string[]): Promise<Map<string, TranslationReview>> {
  const found = new Map<string, TranslationReview>();
  const wanted = new Set(fingerprints);
  for (const raw of await db.getReviewRows([...wanted].map(cacheKey))) {
    try {
      const row = JSON.parse(raw) as TranslationReview;
      if (wanted.has(row.fingerprint) && typeof row.reason === 'string' &&
          (row.suggestion === null || typeof row.suggestion === 'string') &&
          ['accurate', 'awkward', 'incorrect', 'ambiguous'].includes(row.verdict)) found.set(row.fingerprint, row);
    } catch { /* An unreadable cached suggestion must not hide another line. */ }
  }
  return found;
}

export async function storeTranslationReviews(rows: readonly TranslationReview[]): Promise<void> {
  await db.saveReviewRows(rows.map((r) => [cacheKey(r.fingerprint), JSON.stringify(r)]));
}
