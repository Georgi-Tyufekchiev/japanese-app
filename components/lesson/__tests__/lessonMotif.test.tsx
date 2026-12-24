import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { hasLessonMotif, LessonMotif } from '@/components/lesson/LessonMotif';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function render(lesson: number, size?: number) {
  const root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  act(() => root.render(<LessonMotif lesson={lesson} size={size} />));
  return root.container;
}

const find = (node: TestInstance, match: (n: TestInstance) => boolean): TestInstance | undefined =>
  match(node) ? node : node.children.flatMap((c) => (typeof c === 'string' ? [] : (find(c, match) ?? [])))[0];

describe('LessonMotif', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('draws lesson %i, hidden from VoiceOver', (lesson) => {
    expect(hasLessonMotif(lesson)).toBe(true);
    const container = render(lesson);
    const hidden = find(container, (n) => n.props.accessibilityElementsHidden === true);
    expect(hidden?.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(hidden?.children.length).toBeGreaterThan(0);
  });

  it.each([0, 13])('draws nothing for lesson %i', (lesson) => {
    expect(hasLessonMotif(lesson)).toBe(false);
    expect(render(lesson).children).toHaveLength(0);
  });
});
