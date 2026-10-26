import { useLocalSearchParams, useRouter } from 'expo-router';

import { WordPage } from '@/components/WordPage';
import { decodeSiblings, WordSwiper } from '@/components/WordSwiper';
import { fullForm } from '@/utils/grammarNotes';

/** A verb or adjective (or any word reached from one) in the Words tab. */
export default function WordsTabWordScreen() {
  const params = useLocalSearchParams<{ id: string; siblings?: string }>();
  const router = useRouter();
  const id = Number(params.id);
  return (
    <WordSwiper id={id} siblings={decodeSiblings(params.siblings)} onChange={(next) => router.setParams({ id: String(next) })}>
      <WordPage
        // Remounted per word, so a swipe starts the next word at the top.
        key={id}
        id={id}
        onOpenWord={(related) => router.push({ pathname: '/words/[id]', params: { id: String(related.id) } })}
        onOpenKanji={(literal) => router.push({ pathname: '/kanji/[literal]', params: { literal } }, { withAnchor: true })}
        onAddToList={(word) =>
          router.push({ pathname: '/words/add-to-list', params: { id: String(word.id), label: fullForm(word) } })
        }
      />
    </WordSwiper>
  );
}
