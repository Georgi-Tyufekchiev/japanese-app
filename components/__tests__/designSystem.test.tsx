import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { FilledButton } from '@/components/FilledButton';
import { RootHeader } from '@/components/navigation/RootHeader';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Colors } from '@/constants/theme';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/services/db', () => ({ setSidebarOpen: jest.fn(async () => undefined) }));
jest.mock('@/hooks/useTheme', () => {
  const { Colors: all } = jest.requireActual('@/constants/theme') as typeof import('@/constants/theme');
  return { useTheme: () => ({ colors: all.dark, isDark: true }) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const all = (root: { container: TestInstance }, pred: (n: TestInstance) => boolean) => root.container.queryAll(pred, { includeSelf: true });
const texts = (n: TestInstance): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));
const flat = (style: unknown): Record<string, unknown> => Object.assign({}, ...[style].flat(9).filter(Boolean));

async function render(element: React.ReactElement) {
  const root = createRoot();
  await act(async () => root.render(element));
  return root;
}

it('the root header draws the menu button, the page name and the page’s action', async () => {
  const root = await render(
    <RootHeader
      route={{ name: 'index' }}
      options={{ title: 'Today', headerRight: () => <FilledButton label="Act" onPress={() => {}} /> }}
    />,
  );
  expect(all(root, (n) => n.props.accessibilityLabel === 'Show menu').length).toBeGreaterThan(0);
  expect(all(root, (n) => n.props.accessibilityRole === 'header' && texts(n).includes('Today')).length).toBeGreaterThan(0);
  expect(texts(root.container)).toContain('Act');
  await act(async () => root.unmount());
});

it('a button is indigo unless it grades', async () => {
  const fill = async (tone?: 'pass' | 'miss') => {
    const root = await render(<FilledButton label="Go" tone={tone} onPress={() => {}} />);
    const [button] = all(root, (n) => n.props.accessibilityRole === 'button');
    const { backgroundColor } = flat(button.props.style);
    await act(async () => root.unmount());
    return backgroundColor;
  };
  expect(await fill()).toBe(Colors.dark.indigoFill);
  expect(await fill('pass')).toBe(Colors.dark.sageFill);
  expect(await fill('miss')).toBe(Colors.dark.vermilionFill);
});

it('the tabs mark the one showing and pick another on a press', async () => {
  const onSelect = jest.fn();
  const root = await render(
    <SegmentedControl
      segments={[{ key: 'a', label: 'One' }, { key: 'b', label: 'Two' }]}
      selected="a"
      onSelect={onSelect}
      accessibilityLabel="Parts"
    />,
  );
  const tab = (label: string) => all(root, (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === label)[0];
  expect(tab('One').props.accessibilityState).toEqual({ checked: true });
  expect(tab('Two').props.accessibilityState).toEqual({ checked: false });
  await act(async () => tab('Two').props.onClick({ stopPropagation: () => {}, nativeEvent: {} }));
  expect(onSelect).toHaveBeenCalledWith('b');
  await act(async () => root.unmount());
});
