import { create } from 'zustand';

import { preparedSuggestion, type TranslationReview } from '@/utils/translationReview';
import { saveTranslationDecisions, undoTranslationDecision } from './db/translationDecisions';
import { getSongReviewData, type SongReviewData } from './songReviewData';
import { getTranslationReviews } from './reviewCache';

export interface TranslationEntry extends SongReviewData {
  review: TranslationReview | null;
}
/** Even when there is no review to send, preserve this occurrence's surrounding lyrics. */
export function teacherContext(entry?: TranslationEntry) {
  if (!entry) return {};
  const { target, before, after, review, decision } = entry;
  return { before, after, review: target && !review && !decision?.conflict && decision?.dismissed !== target.basis ? target : undefined };
}

export const useReviewVersion = create<number>(() => 0);
export const refreshReviews = () => useReviewVersion.setState((version) => version + 1);

export async function getSongReviewEntries(songId: number): Promise<TranslationEntry[]> {
  const data = await getSongReviewData(songId);
  const reviews = await getTranslationReviews(data.flatMap((e) => e.target ? [e.target.fingerprint] : []));
  return data.map((e) => ({
    ...e, review: e.target ? reviews.get(e.target.fingerprint) ?? preparedSuggestion(e.target) : null,
  }));
}

export async function changeTranslation(entries: readonly TranslationEntry[], action: 'manual' | 'accepted' | 'reset' | 'dismiss' | 'undo', text?: string): Promise<void> {
  const first = entries[0];
  if (!first) return;
  const current = new Map((await getSongReviewEntries(first.songId)).map((row) => [row.key, row]));
  for (const entry of entries) {
    const row = current.get(entry.key);
    if (!row || row.songId !== entry.songId || row.basis !== entry.basis ||
        row.decision?.revision !== entry.decision?.revision || row.target?.fingerprint !== first.target?.fingerprint ||
        (action === 'accepted' && row.review?.suggestion !== entry.review?.suggestion)) {
      throw new Error('This translation changed. Reopen the line to review it.');
    }
  }
  if (action === 'undo') {
    if (!first.decision || entries.length !== 1) throw new Error('Choose one edit to undo.');
    await undoTranslationDecision(first.key, first.decision.revision);
  } else {
    await saveTranslationDecisions(entries.map((entry) => {
      const old = entry.decision;
      const keep = action === 'dismiss';
      const kind = keep ? old?.kind ?? 'reset' : action === 'reset' ? 'reset' : action;
      const wording = keep ? old?.text ?? null : kind === 'reset' ? null :
        (action === 'accepted' ? entry.review?.suggestion : text)?.trim() ?? null;
      if (kind !== 'reset' && (!wording || Array.from(wording).length > 500)) throw new Error('Enter 1 to 500 characters.');
      return {
        key: entry.key, expected: old?.revision ?? null, kind, text: wording,
        basis: keep && old ? old.basis : entry.basis,
        dismissed: keep ? entry.target?.basis ?? null : action === 'reset' ? entry.basis : null,
        original: keep && old ? old.original : entry.original,
      };
    }));
  }
  refreshReviews();
}

/** One request item per distinct context. Counts refer to occurrences unless marked unique. */
export function reviewPreview(rows: readonly TranslationEntry[], allowPrivate: boolean) {
  const unique = new Map<string, NonNullable<TranslationEntry['target']>>();
  const repeats = new Map<string, number>();
  let protectedCount = 0, missing = 0, cached = 0, skipped = 0;
  for (const { target, decision, review } of rows) {
    if (!target) { missing++; continue; }
    repeats.set(target.fingerprint, (repeats.get(target.fingerprint) ?? 0) + 1);
    if (decision?.dismissed === target.basis || decision?.kind === 'manual' || decision?.kind === 'accepted' || decision?.conflict) {
      protectedCount++;
    } else if (review) cached++;
    else if (!allowPrivate && target.source !== 'human') skipped++;
    else unique.set(target.fingerprint, target);
  }
  return { targets: [...unique.values()], repeats, protectedCount, missing, cached, skipped };
}
