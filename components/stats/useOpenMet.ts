import { useRouter } from 'expo-router';

import { useStackRoutes } from '@/hooks/useStackRoutes';
import type { MetDetail } from '@/services/db/songCounts';

/** Opens a row's own page. */
export function useOpenMet(): (detail: MetDetail) => void {
  const router = useRouter();
  const routes = useStackRoutes();
  return (detail) => {
    if (detail.kind === 'kanji') router.push(routes.kanji.page(detail.literal));
    else if (detail.kind === 'words') router.push(routes.word(Number(detail.key)));
    else router.push(routes.pattern(detail.key));
  };
}
