import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import GrammarDrillScreen from '@/app/grammar-drill';
import { WorkbookQuestion } from '@/components/drills/WorkbookQuestion';
import { recordPracticeAnswer } from '@/services/db';
import { createRandom } from '@/utils/daily/seed';
import { prepareExercise, skills } from '@/utils/grammarWorkbook';
import { stripRuby } from '@/utils/ruby';
import { workbook } from '@/utils/workbook';

// The walk through a lesson 5 round below answers its questions one by one, so it runs on the source pages' set; the
// added practice items are checked in grammarWorkbook.test.ts.
jest.mock('@/utils/workbook/practice', () => ({ practice: [] }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => name === '__esModule' ? true : String(name) }));
let mockParams: Record<string, string> = { lesson: '5' };
const mockRouter = { back: jest.fn(), push: jest.fn() };
let mockReady = true;
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null }, useRouter: () => mockRouter, useSegments: () => ['grammar-drill'], useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@/services/db', () => ({ recordPracticeAnswer: jest.fn(async () => undefined) }));
jest.mock('@/services/db/grammarDrill', () => ({
  getGrammarDrillReady: async () => mockReady,
  // One particle item, as `buildGrammarDrill` hands it over.
  buildGrammarDrill: async () => [{
    key: 's:1', kind: 'particle', patternId: 'de-place', text: '家で食べる', english: 'I eat at home.', ai: false,
    pieces: [], blank: { start: 1, end: 2, index: 0, count: 1 }, answer: 'で', choices: ['に', 'で', 'を'], hint: null,
  }],
}));
jest.mock('@/services/db/practiceLog', () => ({ getGrammarMisses: async () => ['he-direction'] }));
jest.mock('@/services/sync', () => ({ holdSync: () => () => undefined }));
// The sheet as its two props show it: open or not, and a way to close it.
jest.mock('@/components/GrammarSheet', () => ({
  GrammarSheet: ({ patternId, onClose }: { patternId: string | null; onClose: () => void }) => {
    const { Pressable, Text } = jest.requireActual('react-native');
    return patternId ? <Pressable accessibilityRole="button" onPress={onClose}><Text>Close sheet</Text></Pressable> : null;
  },
}));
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

const screen = async (params: Record<string, string>) => {
  mockParams = params;
  const root = createRoot();
  await act(async () => root.render(<GrammarDrillScreen />));
  const shown = () => texts(root.container).join(' ');
  return { root, shown, ...controls(root.container), done: () => act(async () => root.unmount()) };
};

/** Press the first choice tile not already placed (by node: a tile's label can be part of another's text). */
const pressFirstChoice = (container: TestInstance) => act(async () => container.queryAll((n) =>
  n.props.accessibilityRole === 'button' && n.props.accessibilityHint === 'Fill active gap')[0].props.onClick({
  stopPropagation: () => {}, nativeEvent: {},
}));

/** Put a choice in every gap. */
async function fill(container: TestInstance) {
  for (let gap = 0; gap < 8 && controls(container).button('Check answer').props.accessibilityState.disabled; gap++) {
    await pressFirstChoice(container);
  }
}

/** Answer every gap of the round's questions with the first choice, then finish. */
async function playThrough(container: TestInstance, press: (label: string) => Promise<void>) {
  for (let question = 0; question < 10; question++) {
    await fill(container);
    await press('Check answer');
    if (texts(container).includes('Finish')) return press('Finish');
    await press('Next');
  }
}

beforeEach(() => {
  mockReady = true;
  jest.clearAllMocks();
});

it('opens a lesson, edits an answer, logs once, retries only the missed exercise and returns to the menu', async () => {
  mockParams = { lesson: '5' };
  const root = createRoot();
  const { button, press } = controls(root.container);
  await act(async () => root.render(<GrammarDrillScreen />));

  expect(button('Sentence drill')).toBeDefined();
  await press('Lesson 5');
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
  for (let i = 0; i < 6; i++) {
    await press('Next');
    const line = texts(root.container).join('');
    const correct = line.includes('カリナ') ? 'いつ' : line.includes('神戸') ? 'だれ' : line.includes('地下鉄') ? '何' : line.includes('大阪') ? 'へも' : line.includes('次') ? 'よ' : 'に';
    await press(correct);
    await press('Check answer');
  }
  await press('Finish');
  await press('Retry missed questions');
  await press('で');
  await press('に');
  await press('Check answer');
  expect(recordPracticeAnswer).toHaveBeenCalledTimes(8);
  expect(recordPracticeAnswer).toHaveBeenLastCalledWith({ format: 'grammar', patternId: 'he-direction', correct: true, wordId: null });
  await press('Finish');
  expect(texts(root.container)).not.toContain('Retry missed questions');
  await press('Other ways to practise');
  expect(button('Lesson 5')).toBeDefined();
  await press('Close');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  await act(async () => root.unmount());
});

it('renders all skill types and can submit each answer from the supplied bank', async () => {
  const root = createRoot();
  const next = jest.fn();
  const open = jest.fn();
  const { press } = controls(root.container);
  const answered = ['self', 'movie', 'cat', 'students', 'between', 'week', 'weather', 'party', 'skill', 'lunch', 'cash'].map((id) => 'w:' + id);
  for (const key of answered) {
    const item = prepareExercise(workbook.find((e) => e.key === key)!, createRandom(1));
    const onAnswer = jest.fn();
    await act(async () => root.render(
      <WorkbookQuestion key={key} item={item} header={null} last onAnswer={onAnswer} onNext={next} onOpenPattern={open} />,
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
  expect(new Set(workbook.filter((e) => answered.includes(e.key)).map((e) => e.skill)).size).toBe(Object.keys(skills).length);
  await act(async () => root.unmount());
});

it('starts the lesson’s round at once from a mode=start link, and closes back to the caller', async () => {
  const { shown, press, done } = await screen({ lesson: '11', mode: 'start' });
  expect(shown()).toContain('Check answer');
  expect(shown()).not.toContain('Practice options');
  await press('Close');
  expect(mockRouter.back).toHaveBeenCalled();
  await done();
});

it('asks only the pattern’s exercises from a pattern link', async () => {
  const { root, press, shown, done } = await screen({ lesson: '11', mode: 'pattern', pattern: 'period-ni-kai' });
  const total = workbook.filter((e) => e.patternId === 'period-ni-kai' && e.lesson <= 11).length;
  await playThrough(root.container, press);
  expect(recordPracticeAnswer).toHaveBeenCalledTimes(total);
  for (const [logged] of jest.mocked(recordPracticeAnswer).mock.calls) expect(logged.patternId).toBe('period-ni-kai');
  expect(shown()).toContain('Done');
  await done();
});

it.each([
  { lesson: '11', mode: 'nonsense' },
  { lesson: '13', mode: 'lesson' },
  { lesson: '11', mode: 'pattern' },
])('opens the options for %p', async (params) => {
  const { shown, done } = await screen(params);
  expect(shown()).toContain('Practice options');
  await done();
});

it('labels a review past the workbook with the lessons it covers', async () => {
  const { press, shown, done } = await screen({ lesson: '20' });
  expect(shown()).toContain('Lessons 1–12');
  await press('Mixed review');
  expect(shown()).toContain('Review of lessons 1–12');
  await done();
});

it('keeps the checked answer while the refresher is open, and a retry starts it unanswered', async () => {
  const { root, press, button, shown, done } = await screen({ lesson: '11', mode: 'pattern', pattern: 'period-ni-kai' });
  // Always the first choice: at least one of the round's questions is missed.
  await fill(root.container);
  await press('Check answer');
  const checked = shown();
  await press('Review the pattern');
  await press('Close sheet');
  expect(shown()).toBe(checked);
  await press('Next');
  await playThrough(root.container, press);
  await press('Retry missed questions');
  expect(button('Check answer').props.accessibilityState.disabled).toBe(true);
  expect(shown()).not.toContain('Review the pattern');
  await done();
});

it('answers a sentence-drill item with one tap', async () => {
  const { press, shown, done } = await screen({ lesson: '6', mode: 'classic' });
  expect(shown()).toContain('Fill the particle');
  await press('に');
  expect(recordPracticeAnswer).toHaveBeenCalledWith({ format: 'grammar', patternId: 'de-place', correct: false, wordId: null });
  expect(shown()).toContain('Check the answer');
  expect(shown()).toContain('Finish');
  await done();
});
