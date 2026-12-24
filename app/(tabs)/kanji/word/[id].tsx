import { useLocalSearchParams, useRouter } from 'expo-router';
import { Platform } from 'react-native';

import { SheetTitle } from '@/components/SheetTitle';
import { WordPage } from '@/components/WordPage';
import { decodeSiblings, WordSwiper } from '@/components/WordSwiper';
import { fullForm } from '@/utils/grammarNotes';

/** Word sheet over the kanji page; the same page the Words tab shows full-screen. */
export default function WordScreen() {
  const params = useLocalSearchParams<{ id: string; siblings?: string }>();
  const router = useRouter();
  const id = Number(params.id);
  return (
    <WordSwiper id={id} siblings={decodeSiblings(params.siblings)} onChange={(next) => router.setParams({ id: String(next) })}>
      <WordPage
        // Remounted per word, so a swipe starts the next word at the top.
        key={id}
        id={id}
        // On iPad the word is a full page with a header (the stack's layout), so only the sheet needs a Done.
        header={Platform.OS === 'ios' && Platform.isPad ? null : <SheetTitle close="Done" />}
        onOpenWord={(related) => router.push({ pathname: '/kanji/word/[id]', params: { id: String(related.id) } })}
        onOpenKanji={(literal) => {
          router.dismiss();
          router.push({ pathname: '/kanji/[literal]', params: { literal } });
        }}
        onAddToList={(word) =>
          router.push({ pathname: '/kanji/add-to-list', params: { kind: 'word', id: String(word.id), label: fullForm(word) } })
        }
      />
    </WordSwiper>
  );
}
