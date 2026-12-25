// AI help: the typed key stays in the field and goes at save, close and background.
import { act } from 'react';
import { Alert, AppState, type AppStateStatus } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import AiHelpScreen from '@/app/ai-help';
import AiStyleScreen from '@/app/ai-style';
import { DEFAULT_STYLE } from '@/utils/explain';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(), notificationAsync: jest.fn(), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return { useRouter: () => ({ push: jest.fn(), back: jest.fn() }), usePreventRemove: () => () => undefined, useFocusEffect: (callback: () => void) => useEffect(callback, [callback]) };
});
jest.mock('@/services/db/explainStyle', () => ({ getExplainStyle: jest.fn(), setExplainStyle: jest.fn(async () => undefined) }));
jest.mock('@/components/BottomSheet', () => {
  const { View } = jest.requireActual('react-native') as typeof import('react-native');
  return { BottomSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? <View>{children}</View> : null) };
});
jest.mock('@/services/explain', () => {
  const { create } = jest.requireActual('zustand') as typeof import('zustand');
  return {
    LIMIT_CHOICES: [1, 2, 5, 10, 20],
    useExplain: create(() => ({})),
    loadExplain: jest.fn(async () => undefined),
    saveAiKey: jest.fn(async () => 'ok'),
    removeAiKey: jest.fn(async () => undefined),
    setAiSettings: jest.fn(async () => undefined),
  };
});

const service = jest.requireMock('@/services/explain') as {
  useExplain: { getState: () => object; setState: (s: object) => void };
  saveAiKey: jest.Mock;
  setAiSettings: jest.Mock;
};
const styles = jest.requireMock('@/services/db/explainStyle') as { getExplainStyle: jest.Mock; setExplainStyle: jest.Mock };
const clipboard = jest.requireMock('expo-clipboard') as { setStringAsync: jest.Mock };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = 'sk-' + 'ant-' + 'x'.repeat(20);
let root: ReturnType<typeof createRoot>;
let background: (state: AppStateStatus) => void;
const listeners: ((state: AppStateStatus) => void)[] = [];
jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
  listeners.push(listener);
  return { remove: () => void listeners.splice(listeners.indexOf(listener), 1) } as never;
});
background = (state) => listeners.forEach((l) => l(state));

const state = (over: object = {}) => ({
  settings: { models: { line: 'gpt-6.2-sol', again: 'claude-opus-5-6', songs: 'gpt-6-luna' }, efforts: { line: 'low', again: 'medium', songs: 'medium' }, monthlyLimitUsd: 1 },
  usage: { monthUsd: 0.12, limitUsd: 1, today: { 'claude-opus-5-6': 3 } },
  keys: { claude: false, openai: false },
  storeOk: true,
  queue: new Map([[1, { state: 'done', done: 3, total: 3, problem: null }]]),
  ...over,
});

beforeEach(async () => {
  jest.clearAllMocks();
  styles.getExplainStyle.mockResolvedValue(DEFAULT_STYLE);
  service.useExplain.setState(state());
  root = createRoot();
  await act(async () => root.render(<AiHelpScreen />));
});
afterEach(async () => act(async () => root.unmount()));

const all = (pred: (n: TestInstance) => boolean) => root.container.queryAll(pred);
const button = (label: string) => all((n) => n.props.accessibilityRole !== undefined && String(n.props.accessibilityLabel ?? textOf(n)).startsWith(label))[0];
function textOf(n: TestInstance | string): string {
  return typeof n === 'string' ? n : n.children.map(textOf).join('');
}
const screen = () => textOf(root.container);
const press = async (label: string) => act(async () => button(label).props.onClick?.({}) ?? button(label).props.onPress?.());
const field = () => all((n) => typeof n.props.onChangeText === 'function')[0];
const type = async (text: string) => act(async () => field().props.onChangeText(text));

it('shows the limit, the month and the requests', () => {
  expect(screen()).toContain('$0.12 of $1.00');
  expect(screen()).toContain('Requests today3');
  expect(screen()).toContain('1 song');
});

it('keeps the key in a secure field, and empties it at save, close and background', async () => {
  await press('Claude');
  expect(field().props.secureTextEntry).toBe(true);
  await type(KEY);
  expect(screen()).not.toContain(KEY);
  await act(async () => background('background'));
  expect(field().props.value).toBe('');

  await type(KEY);
  await press('Done');
  await press('Claude');
  expect(field().props.value).toBe('');
  expect(service.saveAiKey).not.toHaveBeenCalled();

  await type(KEY);
  await press('Save key');
  expect(service.saveAiKey).toHaveBeenCalledWith('claude', KEY);
  expect(field().props.value).toBe('');
  expect(clipboard.setStringAsync).toHaveBeenCalledWith('');
  expect(screen()).not.toContain(KEY);
  expect(JSON.stringify(service.useExplain.getState())).not.toContain(KEY);
});

it('says when a key could not be checked, and keeps the clipboard when it was refused', async () => {
  service.saveAiKey.mockResolvedValueOnce('wrong').mockResolvedValueOnce('unknown');
  await press('Claude');
  await type(KEY);
  await press('Save key');
  expect(screen()).toContain('Claude didn’t accept the key.');
  expect(clipboard.setStringAsync).not.toHaveBeenCalled();
  await type(KEY);
  await press('Save key');
  expect(screen()).toContain('Saved. It couldn’t be checked now.');
});

it('offers the limits', async () => {
  await press('Monthly limit');
  await press('$20.00');
  expect(service.setAiSettings).toHaveBeenCalledWith({ monthlyLimitUsd: 20 });
});

it('has a model for each use, of the services with a key', async () => {
  expect(screen()).not.toContain('Ask again');
  await act(async () => service.useExplain.setState({ keys: { claude: true, openai: false } }));
  expect(screen()).toContain('ExplainClaude Opus · Low');
  await act(async () => service.useExplain.setState({ keys: { claude: true, openai: true } }));
  expect(screen()).toContain('ExplainGPT Sol');
  expect(screen()).toContain('Ask againClaude Opus · Medium');
  expect(screen()).toContain('Prepare songsGPT Luna');
  await press('Ask again');
  expect(screen()).toContain('about 2.8¢ a line');
  await press('GPT Sol');
  expect(service.setAiSettings).toHaveBeenCalledWith({ models: { again: 'gpt-6.2-sol' } });
  await press('High');
  expect(service.setAiSettings).toHaveBeenCalledWith({ efforts: { again: 'high' } });
});

it('has no key field in a build that cannot keep one', async () => {
  await act(async () => service.useExplain.setState({ storeOk: false }));
  expect(screen()).toContain('Needs a newer build of the app');
  expect(button('Claude')).toBeUndefined();
  expect(field()).toBeUndefined();
});

it('saves the learner’s wording of how to explain, and goes back to the default only when asked', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await act(async () => root.render(<AiStyleScreen />));
  expect(field().props.value).toBe(DEFAULT_STYLE);
  expect(button('Save').props.accessibilityState.disabled).toBe(true);
  expect(button('Use the default')).toBeUndefined();

  await type(' ');
  expect(button('Save').props.accessibilityState.disabled).toBe(true);
  await type('Very short.');
  await press('Save');
  expect(styles.setExplainStyle).toHaveBeenCalledWith('Very short.');

  await press('Use the default');
  expect(styles.setExplainStyle).toHaveBeenCalledTimes(1);
  await act(async () => alert.mock.calls.at(-1)?.[2]?.find((b) => b.text === 'Use the default')?.onPress?.());
  expect(styles.setExplainStyle).toHaveBeenLastCalledWith(null);
  expect(field().props.value).toBe(DEFAULT_STYLE);
  alert.mockRestore();
});

it('says whose wording is used', async () => {
  await act(async () => service.useExplain.setState(state({ keys: { claude: true, openai: false } })));
  expect(screen()).toContain('How it explainsDefault');
});
