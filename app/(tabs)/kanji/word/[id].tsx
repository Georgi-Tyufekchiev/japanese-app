import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { Platform } from 'react-native';

import { SheetTitle } from '@/components/SheetTitle';
import { WordPage } from '@/components/WordPage';
import { decodeSiblings, WordSwiper } from '@/components/WordSwiper';
import { fullForm } from '@/utils/grammarNotes';

/** On iPad the word is a full page (the stack's layout). */
const FULL_PAGE = Platform.OS === 'ios' && Platform.isPad;

/** How many word sheets lie one over the other at the top of the stack. */
function sheetsOnTop(routes: readonly { name: string }[] | undefined): number {
  let count = 0;
  while (routes && routes[routes.length - 1 - count]?.name === 'word/[id]') count += 1;
  return Math.max(1, count);
}

/** Word sheet over the kanji page; the same page the Words tab shows full-screen. */
export default function WordScreen() {
  const params = useLocalSearchParams<{ id: string; siblings?: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const id = Number(params.id);
  return (
    <WordSwiper id={id} siblings={decodeSiblings(params.siblings)} onChange={(next) => router.setParams({ id: String(next) })}>
      <WordPage
        // Remounted per word, so a swipe starts the next word at the top.
        key={id}
        id={id}
        // On iPad the word is a full page with a header (the stack's layout), so only the sheet needs a Done.
        header={FULL_PAGE ? null : <SheetTitle close="Done" />}
        onOpenWord={(related) => router.push({ pathname: '/kanji/word/[id]', params: { id: String(related.id) } })}
        onOpenKanji={(literal) => {
          // A page can't open over a sheet: the word sheets close first (a related word is a sheet over the first one).
          if (!FULL_PAGE) router.dismiss(sheetsOnTop(navigation.getState()?.routes));
          router.push({ pathname: '/kanji/[literal]', params: { literal } });
        }}
        onAddToList={(word) =>
          router.push({ pathname: '/kanji/add-to-list', params: { kind: 'word', id: String(word.id), label: fullForm(word) } })
        }
      />
    </WordSwiper>
  );
}
