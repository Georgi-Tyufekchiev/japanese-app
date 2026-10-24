import { useLocalSearchParams, useRouter } from 'expo-router';

import { WordPage } from '@/components/WordPage';
import { displayForm } from '@/utils/grammarNotes';

/** A verb or adjective (or any word reached from one) in the Words tab. */
export default function WordsTabWordScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  return (
    <WordPage
      id={Number(params.id)}
      onOpenWord={(related) => router.push({ pathname: '/words/[id]', params: { id: String(related.id) } })}
      onOpenKanji={(literal) => router.push({ pathname: '/kanji/[literal]', params: { literal } }, { withAnchor: true })}
      onAddToList={(word) =>
        router.push({ pathname: '/words/add-to-list', params: { id: String(word.id), label: displayForm(word) } })
      }
    />
  );
}
