import { act } from 'react';
import { Alert } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import ProblemLogScreen from '@/app/problem-log';
import { clearProblems, readProblems, shareProblems } from '@/services/problemLog';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return { useFocusEffect: (callback: () => void) => useEffect(callback, [callback]) };
});
jest.mock('@/components/InfoButton', () => ({ InfoButton: () => null }));
jest.mock('@/services/problemLog', () => ({
  readProblems: jest.fn(),
  clearProblems: jest.fn(),
  shareProblems: jest.fn(async () => undefined),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The list's own timers would otherwise fire after a test.
jest.useFakeTimers();

const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

async function render(entries: object[]) {
  (readProblems as jest.Mock).mockReturnValue(entries);
  const root = createRoot();
  await act(async () => root.render(<ProblemLogScreen />));
  return root;
}
type Root = ReturnType<typeof createRoot>;
/** What is written on the page. */
const texts = (root: Root) =>
  root.container
    .queryAll((n) => n.children.some((c) => typeof c === 'string'))
    .map((n) => n.children.filter((c) => typeof c === 'string').join(''))
    .join('\n');
const button = (root: Root, name: string): TestInstance =>
  root.container.queryAll(
    (n) =>
      n.props.accessibilityRole === 'button' &&
      (String(n.props.accessibilityLabel).startsWith(name) || n.queryAll((c) => c.children.includes(name)).length > 0),
  )[0];
const press = async (root: Root, name: string) =>
  act(async () => button(root, name).props.onClick?.({}) ?? button(root, name).props.onPress?.());

const froze = {
  at: '2026-12-25T18:42:00',
  kind: 'froze',
  title: 'Froze for 4 s',
  screen: '/reels',
  trail: ['18:41:50 sync started'],
  version: '3.0.0',
};

test('a row names the screen and opens to what came before', async () => {
  const root = await render([froze]);
  expect(texts(root)).toContain('Reels · 25 Dec, 18:42');
  expect(texts(root)).not.toContain('sync started');
  await press(root, 'Froze for 4 s');
  expect(texts(root)).toContain('sync started');
  await press(root, 'Share');
  expect(shareProblems).toHaveBeenCalled();
});

test('Clear asks first', async () => {
  const root = await render([froze]);
  await press(root, 'Clear');
  expect(clearProblems).not.toHaveBeenCalled();
  await act(async () => alert.mock.calls.at(-1)?.[2]?.find((b) => b.text === 'Clear')?.onPress?.());
  expect(clearProblems).toHaveBeenCalled();
  expect(texts(root)).toContain('No problems logged.');
});

test('empty says so', async () => {
  expect(texts(await render([]))).toContain('No problems logged.');
});
