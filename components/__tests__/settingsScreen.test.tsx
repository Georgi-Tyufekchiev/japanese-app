// Settings guards the learner's data: each backup row must keep its own call and confirmation.
import { act } from 'react';
import { Alert } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import SettingsScreen from '@/app/settings';
import { exportUserDataToJson, pickAndImportBackup } from '@/services/db';
import { listSafetyCopies, restoreSafetyCopy, saveSafetyCopy } from '@/services/safetyCopies';
import { shareLearningReport } from '@/services/shareLearningReport';
import { pickAndMergeBackup } from '@/services/sync';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockPush = jest.fn();
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(), impactAsync: jest.fn(async () => undefined), ImpactFeedbackStyle: { Medium: 'medium' } }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    useRouter: () => ({ navigate: jest.fn(), push: mockPush }),
    useSegments: () => ['settings'],
    useFocusEffect: (callback: () => void | (() => void)) => useEffect(callback, [callback]),
  };
});
jest.mock('@/services/db', () => ({
  exportUserDataToJson: jest.fn(async () => undefined),
  getDatabaseInfo: jest.fn(async () => ({})),
  getDataCounts: jest.fn(async () => ({
    flashcards: 1, myWords: 2, knownWords: 0, reviews: 3, customLists: 0, customSentences: 0, kanji: 4, words: 5, sentences: 6,
  })),
  getLastBackupAt: jest.fn(async () => null),
  getSpeechSettings: jest.fn(async () => ({ autoPlay: true, answerAloud: true, rate: 1, pitch: 1, voice: null })),
  getUiSettings: jest.fn(),
  pickAndImportBackup: jest.fn(async () => null),
  updateSpeechSettings: jest.fn(),
  RestoreRefusedError: class extends Error {},
}));
jest.mock('@/services/safetyCopies', () => ({
  listSafetyCopies: jest.fn(() => [{ name: 'a.json', at: '2026-01-02T03:04:05Z', reason: 'daily', size: 1 }]),
  restoreSafetyCopy: jest.fn(() => new Promise(() => undefined)),
  saveSafetyCopy: jest.fn(),
}));
jest.mock('@/services/sync', () => ({ pickAndMergeBackup: jest.fn(async () => null) }));
jest.mock('@/services/shareLearningReport', () => ({ shareLearningReport: jest.fn(async () => undefined) }));
jest.mock('@/services/explain', () => ({ loadExplain: jest.fn(async () => undefined), useExplain: (pick: (s: object) => unknown) => pick({ keys: {} }) }));
jest.mock('@/services/voice', () => ({ voiceAvailability: () => ({ recognize: false }) }));
jest.mock('@/services/widget', () => ({ getWidgetStatus: () => 'unavailable' }));
jest.mock('@/utils/speech', () => ({
  getInstalledVoices: jest.fn(async () => []),
  setSpeechOptions: jest.fn(),
  speakJapanese: jest.fn(),
  speakableReading: (text: string) => text,
}));
jest.mock('@/components/SyncCard', () => ({ SyncCard: () => null }));
jest.mock('@/components/settings/OnigiReaderRows', () => ({ OnigiReaderRows: () => null }));
jest.mock('@/components/review/ReviewSettingsSheet', () => ({ ReviewSettingsSheet: () => null }));
jest.mock('@/components/BottomSheet', () => {
  const { View } = jest.requireActual('react-native') as typeof import('react-native');
  return { BottomSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? <View>{children}</View> : null) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: ReturnType<typeof createRoot>;
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

beforeEach(async () => {
  jest.clearAllMocks();
  root = createRoot();
  await act(async () => root.render(<SettingsScreen />));
});

const row = (title: string): TestInstance =>
  root.container.queryAll(
    (n) => n.props.accessibilityRole === 'button' && String(n.props.accessibilityLabel).startsWith(title),
  )[0];
const press = async (title: string) => act(async () => row(title).props.onClick?.({}) ?? row(title).props.onPress?.());
/** Presses a button of the last alert. */
const answer = async (text: string) =>
  act(async () => alert.mock.calls.at(-1)?.[2]?.find((b) => b.text === text)?.onPress?.());

test('export runs at once', async () => {
  await press('Export progress');
  expect(exportUserDataToJson).toHaveBeenCalledTimes(1);
  expect(alert).not.toHaveBeenCalled();
});

test('learning report exports from Settings and explains its privacy scope', async () => {
  await press('Export learning report');
  expect(shareLearningReport).toHaveBeenCalledTimes(1);
  expect(alert).not.toHaveBeenCalled();
  expect(root.container.queryAll((n) => n.props.accessibilityLabel === 'About Learning report privacy')).toHaveLength(1);
});

test('learning report failures are shown to the learner', async () => {
  (shareLearningReport as jest.Mock).mockRejectedValueOnce(new Error('Sharing is not available on this device.'));
  await press('Export learning report');
  expect(alert).toHaveBeenCalledWith('Could not share learning report', 'Sharing is not available on this device.');
});

test('merge asks first, and cancel does nothing', async () => {
  await press('Merge a backup file');
  await answer('Cancel');
  expect(pickAndMergeBackup).not.toHaveBeenCalled();
  await answer('Choose file');
  expect(pickAndMergeBackup).toHaveBeenCalledTimes(1);
  expect(pickAndImportBackup).not.toHaveBeenCalled();
});

test('restore asks first and keeps a safety copy before applying', async () => {
  await press('Restore from backup');
  expect(alert.mock.calls[0][2]?.[1].style).toBe('destructive');
  expect(pickAndImportBackup).not.toHaveBeenCalled();
  await answer('Choose file');
  const [options] = (pickAndImportBackup as jest.Mock).mock.calls[0] as [{ beforeApply: () => unknown }];
  options.beforeApply();
  expect(saveSafetyCopy).toHaveBeenCalledWith('restore');
});

test('a safety copy is chosen, then confirmed; while it restores every backup row waits', async () => {
  await press('Restore a safety copy');
  expect(listSafetyCopies).toHaveBeenCalled();
  const copy = root.container.queryAll((n) => n.props.accessibilityState?.selected === false && n.props.accessibilityRole === 'button')[0];
  await act(async () => copy.props.onClick?.({}) ?? copy.props.onPress?.());
  expect(restoreSafetyCopy).not.toHaveBeenCalled();
  await answer('Restore');
  expect(restoreSafetyCopy).toHaveBeenCalledWith('a.json');
  for (const title of ['Export progress', 'Merge a backup file', 'Restoring…', 'Restore a safety copy']) {
    expect(row(title).props.accessibilityState.disabled).toBe(true);
  }
});

test('Problem log opens on a tap; held down it opens the hidden videos of Reels', async () => {
  await press('Problem log');
  expect(mockPush).toHaveBeenLastCalledWith('/problem-log');
  jest.useFakeTimers();
  await act(async () => {
    row('Problem log').props.onResponderGrant({ persist: () => undefined, currentTarget: 1, nativeEvent: { pageX: 0, pageY: 0, touches: [], timestamp: 0 } });
    jest.advanceTimersByTime(1000);
  });
  jest.useRealTimers();
  expect(mockPush).toHaveBeenLastCalledWith('/reel-videos');
});
