import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import ReviewScreen from '@/app/(tabs)/review';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';

const mockPush = jest.fn();
const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    useRouter: () => ({ push: mockPush }),
    useNavigation: () => mockNavigation,
    useFocusEffect: (callback: () => void | (() => void)) => useEffect(callback, [callback]),
  };
});
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock('@/hooks/useStackRoutes', () => ({
  useStackRoutes: () => ({ myWords: () => '/words/my', tricky: () => '/tricky', stats: () => '/stats' }),
}));
const mockStats = { totalKanji: 100, newCount: 90 };
jest.mock('@/hooks/useDashboardStats', () => ({ useDashboardStats: () => ({ stats: mockStats }) }));
jest.mock('@/components/review/PracticeSheet', () => ({ PracticeSheet: () => null }));
jest.mock('@/components/review/ReviewSettingsSheet', () => ({ ReviewSettingsSheet: () => null }));
jest.mock('@/components/OptionSheet', () => ({ OptionSheet: () => null }));
jest.mock('@/components/InfoButton', () => ({ InfoButton: () => null }));
jest.mock('@/components/BottomSheet', () => ({
  BottomSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
}));

const mockDb = {
  getCustomLists: jest.fn(async () => []),
  getDrillSettings: jest.fn(async () => ({ source: { kind: 'started' }, formats: [], count: 20 })),
  countMyWords: jest.fn(async () => 3),
  getTroubleKanji: jest.fn(async () => []),
  getReviewQueues: jest.fn(),
  getReviewPractice: jest.fn(),
  getReviewWritingQueues: jest.fn(),
  updateWritingSettings: jest.fn(),
  getUiSettings: jest.fn(async () => ({ practiceCount: 20 })),
  updateUiSettings: jest.fn(async () => ({})),
};
jest.mock('@/services/db', () => new Proxy({}, { get: (_t, name: string) => (...args: unknown[]) => (mockDb as never as Record<string, (...a: unknown[]) => unknown>)[name](...args) }));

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
  return out.join('|');
}
const named = (root: { container: TestInstance }, label: string) =>
  root.container.queryAll((n) => n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === label);

const queue = (due: number, fresh: number) => ({ due: Array(due).fill({ id: 1 }), fresh: Array(fresh).fill({ id: 1 }), waiting: 0 });
const none = { writing: 0, cards: 0, myWords: 0 };

async function render(
  queues: [number, number][],
  rounds: { done?: typeof none; available?: typeof none } = {},
) {
  const [writing, cards, myWords] = queues.map(([d, f]) => queue(d, f));
  mockDb.getReviewQueues.mockResolvedValue({ source: { kind: 'all' }, queue: writing, cards, myWords, slipping: 0, dueOutside: 0, allDue: 0 });
  mockDb.getReviewPractice.mockResolvedValue({ done: rounds.done ?? none, available: rounds.available ?? none });
  const root = createRoot();
  await act(async () => root.render(<ReviewScreen />));
  await act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  return root;
}

beforeEach(() => {
  mockPush.mockClear();
  mockDb.updateUiSettings.mockClear();
});

describe('Review', () => {
  it('splits new from due in the headline', async () => {
    const root = await render([
      [10, 2],
      [2, 3],
      [0, 0],
    ]);
    const out = said(root.container);
    expect(out).toContain('17 to study, 12 due, 5 new');
    expect(out).toContain('12 due · 5 new');
    await act(async () => root.unmount());
  });

  it('says "1 minute" and "to review" for a single due card', async () => {
    const root = await render([
      [0, 0],
      [1, 0],
      [0, 0],
    ]);
    const out = said(root.container);
    expect(out).toContain('1 to review');
    expect(out).toContain('About 1 minute');
    expect(out).not.toContain('About 1 minutes');
    await act(async () => root.unmount());
  });

  it('says nothing is due, not done, and offers no practice there is none of', async () => {
    const root = await render([
      [0, 0],
      [0, 0],
      [0, 0],
    ]);
    const out = said(root.container);
    expect(out).toContain('Nothing due');
    expect(out).not.toContain('Done');
    expect(out).not.toContain('All done');
    expect(out).not.toContain('Practise more');
    const [writing] = named(root, 'Writing: nothing due, Nothing to practise');
    expect(writing.props.accessibilityState).toMatchObject({ disabled: true });
    await act(async () => root.unmount());
  });

  it('says Done after reviews today and caps the round to what there is, keeping the remembered number', async () => {
    const root = await render(
      [
        [0, 0],
        [0, 0],
        [0, 0],
      ],
      { done: { writing: 4, cards: 0, myWords: 0 }, available: { writing: 7, cards: 0, myWords: 0 } },
    );
    const [writing] = named(root, 'Writing: done for today, Practise more');
    await act(async () => writing.props.onClick(CLICK));
    const out = said(root.container);
    expect(out).toContain('Practise 7 kanji');
    expect(out).not.toContain('Practise 20');
    expect(root.container.queryAll((n) => n.props.accessibilityState?.selected !== undefined)).toHaveLength(1);
    const start = root.container.queryAll((n) => n.props.accessibilityRole === 'button' && said(n).includes('Practise 7 kanji'));
    await act(async () => start[0].props.onClick(CLICK));
    expect(mockDb.updateUiSettings).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });
});

describe('PracticeCountSheet', () => {
  it('names one in the singular and remembers only a number picked', async () => {
    const root = createRoot();
    await act(async () => root.render(<PracticeCountSheet visible noun="cards" max={1} onStart={jest.fn()} onClose={jest.fn()} />));
    expect(said(root.container)).toContain('Practise 1 card');
    expect(said(root.container)).not.toContain('Practise 1 cards');
    await act(async () => root.render(<PracticeCountSheet visible noun="cards" max={30} onStart={jest.fn()} onClose={jest.fn()} />));
    const ten = root.container.queryAll((n) => n.props.accessibilityRole === 'button' && said(n) === '10');
    await act(async () => ten[0].props.onClick(CLICK));
    const start = root.container.queryAll((n) => n.props.accessibilityRole === 'button' && said(n).includes('Practise 10 cards'));
    await act(async () => start[0].props.onClick(CLICK));
    expect(mockDb.updateUiSettings).toHaveBeenCalledWith({ practiceCount: 10 });
    await act(async () => root.unmount());
  });
});
