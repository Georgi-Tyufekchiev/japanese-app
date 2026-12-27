import { act } from 'react';
import { Alert } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import SessionScreen from '@/app/session';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
let mockParams: Record<string, string> = {};
const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useRouter: () => mockRouter,
}));
jest.mock('@/utils/speech', () => ({ speakAutomatically: jest.fn() }));
jest.mock('@/services/sync', () => ({ holdSync: () => () => undefined }));
jest.mock('@/store/browserStore', () => ({ useBrowserStore: () => () => undefined }));
const mockAnswer = jest.fn();
jest.mock('@/hooks/useLearningSession', () => {
  const tracker = { startQuestion: () => undefined, answer: (...a: unknown[]) => mockAnswer(...a), finish: () => undefined };
  return { useLearningSession: () => tracker };
});
// The board has its own test; here only what it is asked to do.
jest.mock('@/components/canvas/WritingBoard', () => ({
  WritingBoard: ({ introduce, status }: { introduce: boolean; status: (f: null) => React.ReactNode }) => (
    <>
      {introduce ? 'tracing' : 'writing'}
      {status(null)}
    </>
  ),
  StrokeCount: ({ lead }: { lead?: string }) => lead ?? null,
}));
jest.mock('@/components/AudioButton', () => ({ AudioButton: () => null }));
jest.mock('@/components/RubyText', () => ({ RubyText: () => null }));
jest.mock('@/components/Celebrate', () => ({ FeedbackBurst: () => null, nextBurst: () => null, Stamp: () => null }));
jest.mock('@/components/PracticeCountSheet', () => ({ PracticeCountSheet: () => null }));
jest.mock('@/components/KeepGoing', () => ({ KeepGoing: () => null }));

const mockSummary = (literal: string, id: number) => ({ id, literal, jlpt: 5, strokeCount: 2, meanings: ['m'], leitnerBox: 1 });
let mockDue = [mockSummary('休', 1), mockSummary('林', 2)];
let mockForgets: number | null = null;
let mockWaiting = 0;
const mockRecord = jest.fn(async (..._args: unknown[]) => ({ from: 1, to: 1, interval: 1 }));

jest.mock('@/services/db', () => ({
  getWritingSettings: async () => ({ dailyNewLimit: 5, autoAdvance: false }),
  getUsableWritingSource: async (source: unknown) => source,
  getUiSettings: async () => ({ practiceCount: 20 }),
  getWritingQueue: async () => ({ due: mockDue, fresh: [], newToday: 0, waiting: mockWaiting, forgetsLeft: mockForgets }),
  getWritingPracticeQueue: async () => [],
  getKanjiDetails: async (literal: string) => ({
    ...mockSummary(literal, 0),
    strokePaths: ['M1,1L2,2', 'M3,3L4,4'],
    words: [],
    note: null,
    radicalName: 'person',
    components: [
      { element: '亻', radical: true, children: [] },
      { element: '木', children: [] },
    ],
    componentKanji: [{ literal: '木', meanings: ['tree'] }],
    readings: [],
    onReadings: [],
    kunReadings: [],
  }),
  getNewKanji: async () => [],
  countWritingPractice: async () => 0,
  recordWritingReview: (...args: unknown[]) => mockRecord(...args),
  recordWritingPractice: jest.fn(),
  getFlashcardQueue: jest.fn(),
  getFlashcardSettings: jest.fn(),
}));
jest.mock('@/utils/kanjiReadings', () => ({ listedReadings: () => [] }));
jest.mock('@/utils/reviewPrompt', () => ({
  MASK: '〇',
  PROMPT_READINGS: 3,
  maskKanji: () => [],
  pickExampleWord: () => null,
  spokenReadings: () => '',
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CLICK = { stopPropagation: () => undefined, nativeEvent: {} };

function said(node: TestInstance): string {
  const out: string[] = [];
  const walk = (n: TestInstance | string) => {
    if (typeof n === 'string') return void out.push(n);
    if (typeof n.props.accessibilityLabel === 'string') out.push(n.props.accessibilityLabel);
    n.children.forEach(walk);
  };
  walk(node);
  return out.join('');
}
type Root = { container: TestInstance };
const buttons = (root: Root) =>
  root.container
    .queryAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onClick === 'function')
    .map((n) => ({ node: n, name: (n.props.accessibilityLabel as string | undefined) ?? said(n) }));
const find = (root: Root, name: string) => buttons(root).find((b) => b.name.startsWith(name));

// Presses are ignored just after a card arrives: the tests move the clock on.
let time = 0;
async function press(root: Root, name: string) {
  time += 400;
  const found = find(root, name);
  if (!found) throw new Error(`no button ${name}: ${buttons(root).map((b) => b.name).join(', ')}`);
  await act(async () => found.node.props.onClick(CLICK));
}

async function open() {
  const root = createRoot();
  await act(async () => root.render(<SessionScreen />));
  return root;
}

beforeEach(() => {
  time = Date.now();
  jest.spyOn(Date, 'now').mockImplementation(() => time);
  mockDue = [mockSummary('休', 1), mockSummary('林', 2)];
  mockForgets = null;
  mockWaiting = 0;
  mockRecord.mockClear();
  mockAnswer.mockClear();
});
afterEach(() => jest.restoreAllMocks());

it('logs one miss on Forgot and relearns: trace, copy, from memory, once more', async () => {
  const root = await open();
  await press(root, 'Forgot this kanji');
  expect(mockRecord).toHaveBeenCalledTimes(1);
  expect(mockRecord.mock.calls[0].slice(0, 2)).toEqual([1, false]);
  expect(said(root.container)).toContain('Relearn · trace it');
  expect(said(root.container)).toContain('亻 person · 木 tree');
  expect(said(root.container)).toContain('tracing');
  expect(said(root.container)).toContain('Again');
  await press(root, 'Next');
  expect(said(root.container)).toContain('Relearn · without the outline');
  expect(find(root, 'Forgot')).toBeUndefined();
  await press(root, 'Reveal');
  await press(root, 'Got it');
  // The other kanji's test comes between, and passes as before.
  await press(root, 'Reveal');
  await press(root, 'Pass');
  await press(root, 'Next');
  expect(said(root.container)).toContain('Relearn · from memory');
  await press(root, 'Reveal');
  // A miss goes one step back, and logs nothing.
  await press(root, 'Missed');
  expect(said(root.container)).toContain('Relearn · without the outline');
  await press(root, 'Reveal');
  await press(root, 'Got it');
  expect(said(root.container)).toContain('Relearn · from memory');
  await press(root, 'Reveal');
  await press(root, 'Got it');
  expect(said(root.container)).toContain('1 again tomorrow');
  expect(mockRecord).toHaveBeenCalledTimes(2);
  expect(mockAnswer).toHaveBeenCalledTimes(6);
  await act(async () => root.unmount());
});

it('ends on "Once more" when other kanji lie between', async () => {
  mockDue = ['休', '林', '森', '本', '体'].map((k, i) => mockSummary(k, i + 1));
  const root = await open();
  await press(root, 'Reveal');
  await press(root, 'Fail');
  await press(root, 'Next');
  await press(root, 'Reveal');
  await press(root, 'Got it');
  for (let i = 0; i < 3; i++) {
    await press(root, 'Reveal');
    await press(root, 'Pass');
    await press(root, 'Next');
  }
  expect(said(root.container)).toContain('Relearn · from memory');
  await press(root, 'Reveal');
  await press(root, 'Got it');
  await press(root, 'Reveal');
  await press(root, 'Pass');
  await press(root, 'Next');
  expect(said(root.container)).toContain('Once more · from memory');
  await press(root, 'Reveal');
  await press(root, 'Got it');
  expect(said(root.container)).toContain('Session complete');
  expect(mockRecord).toHaveBeenCalledTimes(5);
  await act(async () => root.unmount());
});

it('stops bringing kanji at the day’s limit and says how many wait', async () => {
  mockDue = ['休', '林', '森'].map((k, i) => mockSummary(k, i + 1));
  mockForgets = 1;
  mockWaiting = 4;
  const root = await open();
  await press(root, 'Forgot this kanji');
  await press(root, 'Next');
  await press(root, 'Reveal');
  await press(root, 'Got it');
  await press(root, 'Reveal');
  await press(root, 'Got it');
  expect(said(root.container)).toContain('6 more waiting, for the next days');
  expect(mockRecord).toHaveBeenCalledTimes(1);
  await act(async () => root.unmount());
});

it('saves a double tap on Forgot once, and the second tap does nothing on the trace', async () => {
  const root = await open();
  time += 400;
  const forgot = find(root, 'Forgot this kanji')!.node.props.onClick;
  await act(async () => {
    forgot(CLICK);
    forgot(CLICK);
  });
  expect(mockRecord).toHaveBeenCalledTimes(1);
  await act(async () => find(root, 'Next')!.node.props.onClick(CLICK));
  expect(said(root.container)).toContain('Relearn · trace it');
  await act(async () => root.unmount());
});

it('stays on the card when the miss cannot be saved', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockRecord.mockRejectedValueOnce(new Error('disk full'));
  const root = await open();
  await press(root, 'Forgot this kanji');
  expect(alert).toHaveBeenCalledWith('Could not save this review', 'disk full');
  expect(find(root, 'Forgot this kanji')).toBeDefined();
  await act(async () => root.unmount());
});

it('ends with what waits when the day’s limit was used up before, never a practice round', async () => {
  mockDue = [];
  mockForgets = 0;
  mockWaiting = 32;
  const practice = jest.requireMock('@/services/db') as { getWritingPracticeQueue: jest.Mock };
  practice.getWritingPracticeQueue = jest.fn(async () => [mockSummary('森', 9)]);
  const root = await open();
  expect(practice.getWritingPracticeQueue).not.toHaveBeenCalled();
  expect(said(root.container)).toContain('32 more waiting, for the next days');
});

it('offers a plain Done beside Continue inside the study flow', async () => {
  mockParams = { then: 'flashcards' };
  mockDue = [];
  const { getFlashcardQueue } = jest.requireMock('@/services/db');
  getFlashcardQueue.mockResolvedValue({ due: [{}], fresh: [] });
  const root = await open();
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  expect(find(root, 'Continue to flashcards')).toBeDefined();
  await press(root, 'Done');
  expect(mockRouter.back).toHaveBeenCalled();
  expect(mockRouter.replace).not.toHaveBeenCalled();
  mockParams = {};
});
