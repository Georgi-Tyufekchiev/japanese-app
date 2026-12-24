import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import GrammarDrillScreen from '@/app/grammar-drill';
import { WorkbookQuestion } from '@/components/drills/WorkbookQuestion';
import { recordPracticeAnswer } from '@/services/db';
import { createRandom } from '@/utils/daily/seed';
import { prepareExercise } from '@/utils/grammarWorkbook';
import { stripRuby } from '@/utils/ruby';
import { workbook } from '@/utils/workbook';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => name === '__esModule' ? true : String(name) }));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null }, useRouter: () => ({}), useLocalSearchParams: () => ({ lesson: '5' }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@/services/db', () => ({ recordPracticeAnswer: jest.fn(async () => undefined) }));
jest.mock('@/services/db/grammarDrill', () => ({ getGrammarDrillReady: async () => true }));
jest.mock('@/services/db/practiceLog', () => ({ getGrammarMisses: async () => ['he-direction'] }));
jest.mock('@/services/sync', () => ({ holdSync: () => () => undefined }));
jest.mock('@/components/GrammarSheet', () => ({ GrammarSheet: () => null }));
jest.mock('@/components/AudioButton', () => ({ AudioButton: () => null }));
jest.mock('@/components/Celebrate', () => ({ FeedbackBurst: () => null, Stamp: () => null, nextBurst: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function texts(n: TestInstance): string[] {
  return n.children.flatMap((c) => typeof c === 'string' ? [c] : texts(c));
}

function controls(container: TestInstance) {
  const button = (label: string) => {
    const [found] = container.queryAll((n) => n.props.accessibilityRole === 'button'
      && (n.props.accessibilityLabel === label || texts(n).includes(label)));
    if (!found) throw new Error('No button ' + label + ' in ' + texts(container).join(' '));
    return found;
  };
  const press = (label: string) => act(async () => button(label).props.onClick({ stopPropagation: () => {}, nativeEvent: {} }));
  return { button, press };
}

it('opens a lesson, edits an answer, logs once, retries only the missed exercise and returns to the menu', async () => {
  const root = createRoot();
  const { button, press } = controls(root.container);
  await act(async () => root.render(<GrammarDrillScreen />));

  expect(button('Sentence drill')).toBeDefined();
  await press('Practise this lesson');
  await press('Show example');
  await press('Hide example');
  await press('で');
  expect(button('Check answer').props.accessibilityState.disabled).toBe(true);
  await press('へ');
  await press('Blank 1, で');
  await press('を');
  expect(recordPracticeAnswer).not.toHaveBeenCalled();
  await press('Check answer');
  expect(recordPracticeAnswer).toHaveBeenCalledTimes(1);
  expect(recordPracticeAnswer).toHaveBeenCalledWith({ format: 'grammar', patternId: 'he-direction', correct: false, wordId: null });
  // Answer the rest of the lesson in its shuffled order.
  for (let i = 0; i < 4; i++) {
    await press('Next');
    const line = texts(root.container).join('');
    const correct = line.includes('カリナ') ? 'いつ' : line.includes('神戸') ? 'だれ' : line.includes('地下鉄') ? '何' : 'に';
    await press(correct);
    await press('Check answer');
  }
  await press('Finish');
  await press('Retry missed questions');
  await press('で');
  await press('に');
  await press('Check answer');
  expect(recordPracticeAnswer).toHaveBeenCalledTimes(6);
  expect(recordPracticeAnswer).toHaveBeenLastCalledWith({ format: 'grammar', patternId: 'he-direction', correct: true, wordId: null });
  await press('Finish');
  expect(texts(root.container)).not.toContain('Retry missed questions');
  await press('Choose another drill');
  expect(button('Practise this lesson')).toBeDefined();
  await act(async () => root.unmount());
});

it('renders all skill types and can submit each answer from the supplied bank', async () => {
  const root = createRoot();
  const next = jest.fn();
  const open = jest.fn();
  const { press } = controls(root.container);
  for (const id of ['self', 'movie', 'cat', 'students', 'between', 'week', 'weather', 'party', 'skill', 'lunch', 'cash']) {
    const item = prepareExercise(workbook.find((e) => e.key === 'w:' + id)!, createRandom(1));
    const onAnswer = jest.fn();
    await act(async () => root.render(
      <WorkbookQuestion key={id} item={item} header={null} last onAnswer={onAnswer} onNext={next} onOpenPattern={open} />,
    ));
    for (const slot of item.slots) {
      const value = slot.accepted[0];
      await press(item.skill === 'reading' && value === '×' ? '×  False' : stripRuby(value));
    }
    await press('Check answer');
    expect(onAnswer).toHaveBeenCalledWith({ correct: true });
    await press('Finish');
  }
  expect(next).toHaveBeenCalledTimes(11);
  await act(async () => root.unmount());
});
