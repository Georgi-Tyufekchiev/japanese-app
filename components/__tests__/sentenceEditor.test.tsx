import { act } from 'react';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createRoot, type TestInstance } from 'test-renderer';

import SentenceEditorScreen from '@/app/(tabs)/kanji/sentence';

const mockBack = jest.fn();
const mockAllow = jest.fn();
let mockPrevent: { on: boolean; ask: (o: { repeat: () => void }) => void } = { on: false, ask: () => undefined };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ kanjiId: '1', literal: '学' }),
  useRouter: () => ({ back: mockBack }),
  usePreventRemove: (on: boolean, ask: (o: { repeat: () => void }) => void) => {
    mockPrevent = { on, ask };
    return mockAllow;
  },
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('@/services/db', () => ({ getCustomSentence: jest.fn(), saveCustomSentence: jest.fn(() => Promise.resolve()) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const texts = (n: TestInstance): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));

describe('the sentence editor', () => {
  it('asks before typed text is thrown away, and leaves without asking once saved', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const root = createRoot();
    await act(async () =>
      root.render(
        <SafeAreaProvider initialMetrics={METRICS}>
          <SentenceEditorScreen />
        </SafeAreaProvider>,
      ),
    );
    expect(mockPrevent.on).toBe(false);
    const [field] = root.container.queryAll((n) => n.type === 'TextInput');
    await act(async () => field.props.onChangeText('学生です'));
    expect(mockPrevent.on).toBe(true);

    const repeat = jest.fn();
    await act(async () => mockPrevent.ask({ repeat }));
    expect(alert.mock.calls[0][0]).toBe('Discard this sentence?');
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((b) => [b.text, b.style])).toEqual([['Keep editing', 'cancel'], ['Discard', 'destructive']]);
    expect(repeat).not.toHaveBeenCalled();
    await act(async () => buttons[1].onPress!());
    expect(repeat).toHaveBeenCalled();

    const [save] = root.container.queryAll((n) => n.props.accessibilityRole === 'button' && texts(n).includes('Save'));
    await act(async () => save.props.onClick({ stopPropagation: () => undefined, nativeEvent: {} }));
    expect(mockAllow).toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalled();
    await act(async () => root.unmount());
  });
});
