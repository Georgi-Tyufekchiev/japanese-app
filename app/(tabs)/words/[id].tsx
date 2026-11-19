import { useLocalSearchParams, useRouter } from 'expo-router';

import { useStackRoutes } from '@/hooks/useStackRoutes';
import { WordPage } from '@/components/WordPage';
import { decodeSiblings, WordSwiper } from '@/components/WordSwiper';
import { fullForm } from '@/utils/grammarNotes';

/** A verb or adjective (or any word reached from one) in the Words tab; also pushed in the Lessons stack. */
export default function WordsTabWordScreen() {
  const params = useLocalSearchParams<{ id: string; siblings?: string }>();
  const router = useRouter();
  const routes = useStackRoutes();
  const id = Number(params.id);
  return (
    <WordSwiper id={id} siblings={decodeSiblings(params.siblings)} onChange={(next) => router.setParams({ id: String(next) })}>
      <WordPage
        // Remounted per word, so a swipe starts the next word at the top.
        key={id}
        id={id}
        onOpenWord={(related) => router.push(routes.word(related.id))}
        onOpenKanji={(literal) => router.push({ pathname: '/kanji/[literal]', params: { literal } }, { withAnchor: true })}
        onAddToList={(word) =>
          router.push(routes.addToList(word.id, fullForm(word)))
        }
      />
    </WordSwiper>
  );
}
