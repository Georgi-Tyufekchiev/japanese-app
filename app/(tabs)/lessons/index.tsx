import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { BookMarked } from 'lucide-react-native';

import { LessonBody } from '@/components/lesson/LessonBody';
import { useLessonChoice } from '@/components/lesson/useLessonChoice';
import { HeaderAction } from '@/components/navigation/HeaderAction';
import { LoadingView } from '@/components/StateView';
import { useLessonPreview } from '@/store/lessonPreview';
import { lessonPagePart } from '@/utils/lessonPage';
import { previewAfter, shownLesson } from '@/utils/lessonView';

/**
 * The Lessons tab: the learner's lesson, open at once (lesson 1 with "Set as my lesson" when none is chosen), with the
 * Reference page at the top right. Browsing to another lesson is a preview, kept across tab switches until Today's
 * "Your lesson" asks for the learner's own; only "Set as my lesson" writes.
 */
export default function LessonsHomeScreen() {
  const { part } = useLocalSearchParams<{ part?: string }>();
  const router = useRouter();
  const [mine, setMine] = useLessonChoice();
  const { preview, setPreview } = useLessonPreview();

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <HeaderAction icon={BookMarked} label="Reference" accessibilityLabel="Reference" onPress={() => router.push('/lessons/reference')} />
          ),
        }}
      />
      {mine === undefined ? (
        <LoadingView />
      ) : (
        <LessonBody
          lesson={shownLesson(preview, mine)}
          part={lessonPagePart(part)}
          onPart={(next) => router.setParams({ part: next })}
          onChoose={(lesson) => setPreview(previewAfter(lesson, mine))}
          mine={mine}
          onSetLesson={(lesson) => {
            setPreview(null);
            setMine(lesson);
          }}
        />
      )}
    </>
  );
}
