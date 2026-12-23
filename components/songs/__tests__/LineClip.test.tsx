import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { LineClip } from '../LineClip';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));

const mockPlayer = { load: jest.fn(), pause: jest.fn() };
let mockProps: { onReady: () => void; onTime: (ms: number) => void; onError: (code: number) => void } | null = null;
jest.mock('../YouTubePlayer', () => {
  const { forwardRef, useImperativeHandle } = jest.requireActual('react') as typeof import('react');
  return {
    YouTubePlayer: forwardRef(function Player(props: never, ref) {
      mockProps = props;
      useImperativeHandle(ref, () => mockPlayer);
      return null;
    }),
  };
});
jest.mock('@/utils/speech', () => ({ ensureAudioMode: jest.fn(async () => undefined), stopSpeaking: jest.fn(async () => undefined) }));
const speech = jest.requireMock('@/utils/speech') as { stopSpeaking: jest.Mock };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const button = (root: { container: TestInstance }): TestInstance | undefined =>
  root.container.queryAll((n) => n.props.accessibilityRole === 'button', { includeSelf: true })[0];

async function mount() {
  const root = createRoot();
  await act(async () => root.render(<LineClip videoId="dQw4w9WgXcQ" startMs={60_000} endMs={64_000} />));
  const box = root.container.queryAll((n) => typeof n.props.onLayout === 'function', { includeSelf: true })[0];
  await act(async () => box.props.onLayout({ nativeEvent: { layout: { width: 320 } } }));
  return root;
}
const press = (root: { container: TestInstance }) => act(async () => button(root)?.props.onClick?.() ?? button(root)?.props.onPress?.());

beforeEach(() => {
  jest.useFakeTimers();
  mockPlayer.load.mockClear();
  mockPlayer.pause.mockClear();
  mockProps = null;
});
afterEach(() => jest.useRealTimers());

describe('LineClip', () => {
  it('loads nothing before the tap; then plays the line from its start and stops at its end', async () => {
    const root = await mount();
    expect(mockProps).toBeNull();
    expect(button(root)?.props.accessibilityLabel).toBe('Play the line');
    await press(root);
    expect(speech.stopSpeaking).toHaveBeenCalled();
    await act(async () => mockProps?.onReady());
    await act(async () => mockProps?.onReady()); // some players say so again after a load
    expect(mockPlayer.load).toHaveBeenCalledTimes(1);
    expect(mockPlayer.load).toHaveBeenCalledWith('dQw4w9WgXcQ', 60);
    await act(async () => mockProps?.onTime(0)); // before the seek landed: nothing
    await act(async () => mockProps?.onTime(63_800));
    expect(mockPlayer.pause).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(200));
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
    expect(button(root)?.props.accessibilityLabel).toBe('Play the line');
    await press(root);
    expect(mockPlayer.load).toHaveBeenCalledTimes(2);
  });

  it('a tap while it plays stops it; a video that may not play says so', async () => {
    const root = await mount();
    await press(root);
    await act(async () => mockProps?.onReady());
    expect(button(root)?.props.accessibilityLabel).toBe('Stop');
    await press(root);
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
    await press(root);
    await act(async () => mockProps?.onError(150));
    expect(button(root)).toBeUndefined();
  });
});
