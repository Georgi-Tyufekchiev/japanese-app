import type { TodayPlan } from '@/services/db/today';
import { reviewTotals } from '@/utils/today';

/**
 * What is still offered once the session is over, one button that runs today's whole study (`startStudy`): the reviews
 * left with today's new items, or the new items alone when no review is due or waiting.
 */
export function guideOffer(plan: TodayPlan): string | null {
  const { due, left } = reviewTotals(plan.writing, plan.flashcards, plan.myWords);
  if (due > 0) return `Study all · ${left}`;
  return left > 0 && plan.waiting === 0 ? `Learn new · ${left}` : null;
}
