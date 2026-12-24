import { act } from 'react';
import { AccessibilityInfo } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createRoot, type TestInstance } from 'test-renderer';

import { PhoneToast } from '@/components/PhoneToast';
import { showToast, TOAST_MS } from '@/store/toastStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const texts = (n: TestInstance): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));
const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

describe('the phone’s short message', () => {
  afterEach(() => jest.useRealTimers());

  it('shows the words, says them once to VoiceOver and goes by itself after 4 s', async () => {
    jest.useFakeTimers();
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    const root = createRoot();
    await act(async () =>
      root.render(
        <SafeAreaProvider initialMetrics={METRICS}>
          <PhoneToast />
        </SafeAreaProvider>,
      ),
    );
    await act(async () => showToast('3 kanji moved to Mastered'));
    expect(texts(root.container)).toContain('3 kanji moved to Mastered');
    expect(say).toHaveBeenCalledTimes(1);
    expect(say).toHaveBeenCalledWith('3 kanji moved to Mastered');
    expect(TOAST_MS).toBeGreaterThanOrEqual(4000);
    await act(async () => jest.advanceTimersByTime(TOAST_MS));
    expect(texts(root.container)).toEqual([]);
    await act(async () => root.unmount());
  });
});
