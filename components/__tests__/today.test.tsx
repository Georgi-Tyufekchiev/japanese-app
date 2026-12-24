import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { TodayCard } from '@/components/TodayCard';
import { bandCrop, PrintBand } from '@/components/today/PrintBand';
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
    expect(out.replaceAll('|', '')).toContain('101 to study');
    expect(out).toContain('97 due · 4 new');
    expect(out.replaceAll('|', '')).toContain('About 37 min');
    expect(out).toContain('Start studying');
    expect(out).toContain('12 done · 5 practised · 8 more tomorrow');
    expect(out).not.toContain('Writing');
    expect(out).not.toContain('My words');
  });

  it('says "to review" with no split when all of it is due, and only "new" when none is', async () => {
    const due = await shown(plan({ writing: { due: 3, fresh: 0 }, minutes: 2 }));
    expect(due.replaceAll('|', '')).toContain('3 to review');
    expect(due).not.toContain('due ·');
    expect(due).not.toContain('3 due');
    const fresh = await shown(plan({ writing: { due: 0, fresh: 5 }, minutes: 3 }));
    expect(fresh.replaceAll('|', '')).toContain('5 to study');
    expect(fresh).toContain('5 new');
    expect(fresh).not.toContain('0 due');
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

describe('bandCrop', () => {
  const ratio = 540 / 800;
  it('never leaves a blank strip, on a phone or an iPad', () => {
    for (const width of [200, 320, 390, 820, 1180]) {
      for (const focus of [0, 0.1, 0.32, 0.5, 0.9, 1]) {
        const crop = bandCrop(width, ratio, focus);
        expect(crop.top).toBeLessThanOrEqual(0);
        expect(crop.top + crop.height).toBeGreaterThanOrEqual(132 - 0.001);
        expect(crop.left).toBeLessThanOrEqual(0);
        expect(crop.left + crop.width).toBeGreaterThanOrEqual(width);
        expect(crop.height / crop.width).toBeCloseTo(ratio);
      }
    }
  });

  it('looks above the middle for most prints and at the very top for a print whose peak reaches it', () => {
    const usual = bandCrop(390, ratio, 0.5);
    expect(-usual.top).toBeGreaterThan(0);
    expect(-usual.top).toBeLessThan((usual.height - 132) / 1.5);
    expect(-bandCrop(390, ratio, 0.1).top).toBe(0);
    expect(-bandCrop(820, ratio, 0.1).top).toBe(0);
  });
});
