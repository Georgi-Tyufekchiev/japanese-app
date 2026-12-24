import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { LessonBody } from '@/components/lesson/LessonBody';
import { useLessonChoice } from '@/components/lesson/useLessonChoice';
import { lessonPagePart } from '@/utils/lessonPage';

/**
 * One lesson opened from elsewhere (a list, Today, an old link), with the native Back. Choosing another lesson changes
 * the route's `n` in place; `?part=` keeps the part and lets a link open one.
 */
export default function LessonPageScreen() {
  const { n, part } = useLocalSearchParams<{ n: string; part?: string }>();
  const router = useRouter();
  const [mine, setMine] = useLessonChoice();

  return (
    <>
      {/* The lesson is named once, on the page. */}
      <Stack.Screen options={{ title: 'Lessons' }} />
      <LessonBody
        lesson={Number(n)}
        part={lessonPagePart(part)}
        onPart={(next) => router.setParams({ part: next })}
        onChoose={(lesson) => router.setParams({ n: String(lesson) })}
        mine={mine}
        onSetLesson={setMine}
      />
    </>
  );
}
