import Svg from 'react-native-svg';

import { motifs } from '@/components/lesson/motifs';

export function hasLessonMotif(lesson: number): boolean {
  return lesson in motifs;
}

/**
 * The drawing in a lesson's chapter margin, or nothing when the lesson has none. Ornament only, so VoiceOver
 * passes it by. `size` is the width; the field is 100 x 90.
 */
export function LessonMotif({ lesson, size = 88 }: { lesson: number; size?: number }) {
  const Drawing = motifs[lesson];
  if (!Drawing) return null;
  return (
    <Svg
      width={size}
      height={size * 0.9}
      viewBox="0 0 100 90"
      // The prototype's slight tilt, on the view so the field never clips it.
      style={{ transform: [{ rotate: '5deg' }] }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Drawing />
    </Svg>
  );
}
