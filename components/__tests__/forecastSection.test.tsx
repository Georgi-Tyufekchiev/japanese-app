import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { ForecastSection } from '@/components/stats/ForecastSection';
import type { StatsPageData } from '@/services/db/statsPage';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock('@/components/stats/StatsSection', () => ({ StatsSection: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/components/stats/useGrow', () => ({ useGrow: () => 1 }));
jest.mock('@/hooks/useTheme', () => {
  const { Colors } = jest.requireActual('@/constants/theme') as typeof import('@/constants/theme');
  return { useTheme: () => ({ colors: Colors.dark, isDark: true }) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const texts = (n: TestInstance): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));

const shown = async (waiting: number) => {
  const data = { forecast: [], waiting, keeping: { ahead: null } } as unknown as StatsPageData;
  const root = createRoot();
  await act(async () => root.render(<ForecastSection data={data} />));
  const out = texts(root.container).join(' ');
  await act(async () => root.unmount());
  return out;
};

it('says what is waiting now, which no bar holds', async () => {
  expect(await shown(12)).toContain('12 waiting');
  const none = await shown(0);
  expect(none).not.toContain('waiting');
  expect(none).toContain('Nothing scheduled yet');
});
