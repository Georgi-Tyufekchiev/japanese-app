import { useLocalSearchParams, useRouter } from 'expo-router';

import { WordPage } from '@/components/WordPage';
import { displayForm } from '@/utils/grammarNotes';

/** Word sheet over the kanji page; the same page the Words tab shows full-screen. */
export default function WordScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  return (
    <WordPage
      id={Number(params.id)}
      onOpenWord={(related) => router.push({ pathname: '/kanji/word/[id]', params: { id: String(related.id) } })}
      onOpenKanji={(literal) => {
        router.dismiss();
        router.push({ pathname: '/kanji/[literal]', params: { literal } });
      }}
      onAddToList={(word) =>
        router.push({ pathname: '/kanji/add-to-list', params: { kind: 'word', id: String(word.id), label: displayForm(word) } })
      }
    />
  );
}
