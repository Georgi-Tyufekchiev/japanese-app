import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getGuide, startGuide, updateGuideDay } from '@/services/db/guide';
import type { TodayPlan } from '@/services/db/today';
import { GUIDE_BUDGETS, nextStep, stepPosition, type GuideDay, type GuideStep } from '@/utils/guide';

/** The thread between the guided session's steps (docs/guided-session.md): each replaces the last, so Back leaves to Today. */

/** A step left open longer than this wasn't studied all that time. */
const STEP_CAP_MS = 15 * 60_000;

/** Where the first step not done is played. */
export function guideHref(day: GuideDay): Href {
  const step = nextStep(day);
  if (step === 'remember') {
    const writing = GUIDE_BUDGETS[day.length].writing - day.remembered.filter((k) => k.startsWith('w:')).length;
    return writing > 0
      ? { pathname: '/session', params: { guide: '1', source: day.writingSource } }
      : { pathname: '/flashcards', params: { guide: '1' } };
  }
  if (step === 'practise') return { pathname: '/grammar-drill', params: { guide: '1', lesson: String(day.lesson) } };
  return { pathname: '/guide', params: { step: step ?? 'done' } } as Href;
}

/** Start or Continue. False when there is no session to run (no lesson chosen), for the caller to study as before. */
export async function openGuide(router: Pick<ReturnType<typeof useRouter>, 'push'>, plan: TodayPlan): Promise<boolean> {
  const day = await startGuide(plan).catch(() => null);
  if (!day || nextStep(day) === null) return false;
  router.push(guideHref(day));
  return true;
}

/**
 * The step a screen is playing (`active` false outside a session: nothing is read or written). `day` is undefined
 * while loading, null when there is none.
 */
export function useGuideStep(step: GuideStep, active = true) {
  const router = useRouter();
  const [day, setDay] = useState<GuideDay | null | undefined>(undefined);
  const from = useRef(0);
  const marked = useRef(false);

  useEffect(() => {
    if (!active) return;
    let on = true;
    getGuide().then(
      (s) => on && setDay(s.day),
      () => on && setDay(null),
    );
    return () => {
      on = false;
    };
  }, [active]);

  const elapsed = () => Math.min(Math.max(0, Date.now() - from.current), STEP_CAP_MS);
  useEffect(() => {
    if (!active) return;
    from.current = Date.now();
    // Closed in the middle: the time still counts.
    return () => {
      if (marked.current) return;
      const ms = elapsed();
      void updateGuideDay((d) => ({ ...d, ms: d.ms + ms })).catch(() => undefined);
    };
  }, [active]);

  /** The step is over (answered through, skipped or empty). */
  const mark = useCallback(async (): Promise<GuideDay | null> => {
    const ms = marked.current ? 0 : elapsed();
    marked.current = true;
    try {
      const { day: after } = await updateGuideDay((d) => ({ ...d, done: d.done.includes(step) ? d.done : [...d.done, step], ms: d.ms + ms }));
      setDay(after);
      return after;
    } catch {
      return null;
    }
  }, [step]);

  const go = useCallback((after: GuideDay | null) => (after ? router.replace(guideHref(after)) : router.back()), [router]);
  const next = useCallback(async () => go(await mark()), [mark, go]);

  const where = day ? stepPosition(day, step) : null;
  /** The step after this one, for the button's words. */
  const after = day ? (day.steps[day.steps.indexOf(step) + 1] ?? null) : null;
  return { day, position: where?.position ?? 0, total: where?.total ?? 0, after, mark, go, next, close: () => router.back() };
}
