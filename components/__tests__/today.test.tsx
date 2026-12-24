import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { TodayCard } from '@/components/TodayCard';
import { PrintBand } from '@/components/today/PrintBand';
import type { JourneyData, TodayPlan } from '@/services/db';
import { TOKAIDO } from '@/utils/tokaido';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: jest.fn() }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock('@/assets/prints', () => ({ PRINTS: { tokaido: Array.from({ length: 55 }, (_, i) => i + 1) } }));
jest.mock('@/hooks/useTheme', () => {
  const { Colors } = jest.requireActual('@/constants/theme') as typeof import('@/constants/theme');
  return { useTheme: () => ({ colors: Colors.dark, isDark: true }) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CLICK = { stopPropagation: () => undefined, nativeEvent: {} };
const texts = (n: TestInstance): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));
const find = (root: { container: TestInstance }, pred: (n: TestInstance) => boolean) => root.container.queryAll(pred, { includeSelf: true });

const zero = { due: 0, fresh: 0 };
const plan = (over: Partial<TodayPlan>): TodayPlan => ({
  writingSource: 'all',
  writing: zero,
  flashcards: zero,
  myWords: zero,
  done: { writing: 0, flashcards: 0, practice: 0 },
  waiting: 0,
  minutes: 0,
  streak: { days: 0, activeToday: false },
  ...over,
});

async function render(element: React.ReactElement) {
  const root = createRoot();
  await act(async () => root.render(element));
  return root;
}
const shown = async (p: TodayPlan) => {
  const root = await render(<TodayCard plan={p} />);
  const out = texts(root.container).join('|');
  await act(async () => root.unmount());
  return out;
};

describe('TodayCard', () => {
  it('leads with the total of the three queues, not their split', async () => {
    const out = await shown(
      plan({
        writing: { due: 40, fresh: 1 },
        flashcards: { due: 6, fresh: 1 },
        myWords: { due: 51, fresh: 2 },
        done: { writing: 12, flashcards: 0, practice: 5 },
        waiting: 8,
        minutes: 37,
      }),
    );
    expect(out.replaceAll('|', '')).toContain('101 to review');
    expect(out.replaceAll('|', '')).toContain('About 37 min');
    expect(out).toContain('Start studying');
    expect(out).toContain('12 done · 5 practised · 8 more tomorrow');
    expect(out).not.toContain('Writing');
    expect(out).not.toContain('My words');
  });

  it('says a finished day is done, with no Start', async () => {
    const out = await shown(plan({ done: { writing: 4, flashcards: 6, practice: 0 } }));
    expect(out).toContain('全部できた！ 10 reviews');
    expect(out).not.toContain('Start studying');
    expect(out).not.toContain('Open Review');
    expect(out).not.toContain('done ·');
  });

  it('offers Review when nothing is due yet', async () => {
    const out = await shown(plan({}));
    expect(out).toContain('Nothing due yet');
    expect(out).toContain('Open Review');
  });
});

describe('PrintBand', () => {
  const journey = (studyDaysBefore: number) => ({ journey: { studyDaysBefore } }) as unknown as JourneyData;
  const band = async (days: number) => {
    mockPush.mockClear();
    const root = await render(<PrintBand journey={journey(days)} />);
    const [button] = find(root, (n) => n.props.accessibilityRole === 'imagebutton');
    const label = button.props.accessibilityLabel as string;
    const sources = find(root, (n) => n.props.source !== undefined).map((n) => n.props.source as number);
    await act(async () => button.props.onClick(CLICK));
    await act(async () => root.unmount());
    return { label, source: sources[0], opened: mockPush.mock.calls[0]?.[0] };
  };

  it('shows home before the first leg and opens the journey', async () => {
    const { label, source, opened } = await band(0);
    expect(label).toBe(`${TOKAIDO[0].printTitleEnglish}, by Hiroshige`);
    expect(source).toBe(1);
    expect(opened).toBe('/journey');
  });

  it('shows the last station reached, never the next, and opens its postcard', async () => {
    const { label, source, opened } = await band(3);
    expect(label).toBe(`${TOKAIDO[3].printTitleEnglish}, by Hiroshige`);
    expect(source).toBe(4);
    expect(opened).toEqual({ pathname: '/journey/postcard/[station]', params: { station: '3', road: 'tokaido', from: 'today' } });
  });
});
