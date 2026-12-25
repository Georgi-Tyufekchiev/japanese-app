// Prepare songs: nothing is sent before the estimate is answered; a run can be stopped and continued.
import { act } from 'react';
import { Alert } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import AiSongsScreen from '@/app/ai-songs';

const mockPush = jest.fn();
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return { useRouter: () => ({ push: mockPush }), useFocusEffect: (callback: () => void) => useEffect(callback, [callback]) };
});
jest.mock('@/services/db/songs', () => ({ listSongs: jest.fn(async () => [1, 2].map((id) => ({ id, title: `Invented ${id}`, artist: 'Test Band' }))) }));
jest.mock('@/services/explain', () => {
  const { create } = jest.requireActual('zustand') as typeof import('zustand');
  return {
    useExplain: create(() => ({})),
    loadExplain: jest.fn(async () => undefined),
    prepareEstimate: jest.fn(async () => ({ songs: 2, lines: 14, worstUsd: 0.415 })),
    prepareSongs: jest.fn(async () => undefined),
    pausePreparing: jest.fn(async () => undefined),
    continuePreparing: jest.fn(async () => undefined),
    problemText: () => 'Today’s limit is reached.',
  };
});

const service = jest.requireMock('@/services/explain') as {
  useExplain: { setState: (s: object) => void };
  prepareEstimate: jest.Mock;
  prepareSongs: jest.Mock;
  pausePreparing: jest.Mock;
  continuePreparing: jest.Mock;
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: ReturnType<typeof createRoot>;
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
const state = (queue: [number, object][] = [], over: object = {}) => ({
  settings: { models: { songs: 'gpt-6-luna' }, monthlyLimitUsd: 1 },
  usage: { monthUsd: 0.2 },
  keys: { claude: true },
  queue: new Map(queue),
  ...over,
});

beforeEach(async () => {
  jest.clearAllMocks();
  service.useExplain.setState(state());
  root = createRoot();
  await act(async () => root.render(<AiSongsScreen />));
});
afterEach(async () => act(async () => root.unmount()));

function textOf(n: TestInstance | string): string {
  return typeof n === 'string' ? n : n.children.map(textOf).join('');
}
const button = (label: string) => root.container.queryAll((n) => n.props.accessibilityRole !== undefined && String(n.props.accessibilityLabel ?? textOf(n)).startsWith(label))[0];
const press = async (label: string) => act(async () => button(label).props.onClick?.({}) ?? button(label).props.onPress?.());
const answer = async (text: string) => act(async () => alert.mock.calls.at(-1)?.[2]?.find((b) => b.text === text)?.onPress?.());

it('estimates before preparing, and sends nothing on Cancel', async () => {
  expect(button('Prepare songs').props.accessibilityState.disabled).toBe(true);
  expect(textOf(root.container)).toContain('Claude Haiku, online with your API key');
  await press('Invented 1');
  await press('Invented 2');
  expect(button('Invented 1').props.accessibilityState.checked).toBe(true);
  expect(service.prepareEstimate).not.toHaveBeenCalled();
  await press('Prepare 2 songs');
  expect(alert).toHaveBeenCalledWith('Prepare 2 songs?', '14 lines, at most $0.42 with Claude Haiku. $0.80 is left this month.', expect.anything());
  await answer('Cancel');
  expect(service.prepareSongs).not.toHaveBeenCalled();
  await answer('Prepare');
  expect(service.prepareSongs).toHaveBeenCalledWith([1, 2], 0.415);
});

it('says when it would stop at the limit', async () => {
  service.prepareEstimate.mockResolvedValueOnce({ songs: 1, lines: 1, worstUsd: 2 });
  await press('Invented 1');
  await press('Prepare 1 song');
  expect(alert.mock.calls[0][1]).toContain('It stops at your limit.');
  expect(alert.mock.calls[0][1]).toContain('1 line, at most');
});

it('shows Stop while it runs, and Continue with the problem once paused', async () => {
  await act(async () => service.useExplain.setState(state([[1, { state: 'running', done: 12, total: 40, problem: null }]])));
  expect(button('Invented 1').props.accessibilityLabel).toBe('Invented 1, Test Band, 12 / 40');
  await press('Stop · 12 / 40');
  expect(service.pausePreparing).toHaveBeenCalled();
  await act(async () => service.useExplain.setState(state([[1, { state: 'paused', done: 12, total: 40, problem: 'today' }]])));
  expect(textOf(root.container)).toContain('Today’s limit is reached.');
  await press('Continue');
  expect(service.prepareEstimate).toHaveBeenCalledWith([1]);
  expect(service.continuePreparing).not.toHaveBeenCalled();
  expect(alert.mock.calls[0][0]).toBe('Continue with 2 songs?');
  await answer('Continue');
  expect(service.continuePreparing).toHaveBeenCalledWith(0.415);
});

it('opens AI help without a key', async () => {
  await act(async () => service.useExplain.setState(state([], { keys: { claude: false } })));
  await press('Invented 1');
  await press('Prepare 1 song');
  expect(mockPush).toHaveBeenCalledWith('/ai-help');
  expect(service.prepareEstimate).not.toHaveBeenCalled();
});
