import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { WritingBoard } from '@/components/canvas/WritingBoard';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Circle: 'Circle', G: 'G', Line: 'Line', Path: 'Path' }));
jest.mock('@/components/canvas/KanjiCanvas', () => ({ KanjiCanvas: 'KanjiCanvas' }));
jest.mock('@/components/BottomSheet', () => ({
  BottomSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
}));
jest.mock('@/services/nativeInput', () => ({ hasNativeInput: false }));
jest.mock('@/hooks/useTheme', () => {
  const { Colors } = jest.requireActual('@/constants/theme') as typeof import('@/constants/theme');
  return { useTheme: () => ({ colors: Colors.dark, isDark: true }) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PATHS = ['M20,20L80,20', 'M20,60L80,60'];

const all = (root: { container: TestInstance }, pred: (n: TestInstance) => boolean) => root.container.queryAll(pred, { includeSelf: true });
const labelled = (root: { container: TestInstance }, label: string) =>
  all(root, (n) => n.props.accessibilityLabel === label)[0];
const press = (root: { container: TestInstance }, label: string) => act(async () => labelled(root, label).props.onClick({ stopPropagation: () => {}, nativeEvent: {} }));

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 1, fontScale: 1 }),
}));
beforeEach(() => {
  mockWidth = 390;
});

async function render(element: React.ReactElement) {
  const root = createRoot();
  await act(async () => root.render(element));
  return root;
}

it('keeps every tool on the board, with grid, Pencil Mode and replay speed in its sheet', async () => {
  const root = await render(<WritingBoard strokePaths={PATHS} size={300} revealed={false} />);
  for (const label of ['Outline', 'Undo', 'Clear', 'Play stroke order', 'Replay from the first stroke', 'Canvas options']) {
    expect(labelled(root, label)).toBeDefined();
  }
  expect(labelled(root, 'Grid')).toBeUndefined();
  expect(labelled(root, 'Drawn 0 of 2 strokes')).toBeDefined();
  await press(root, 'Canvas options');
  expect(labelled(root, 'Grid')).toBeDefined();
  expect(labelled(root, 'Pencil Mode')).toBeDefined();
  expect(labelled(root, 'Playback speed 1x. Change speed')).toBeDefined();
  await act(async () => root.unmount());
});

it('counts the outline and the replay as hints, not the speed', async () => {
  const onHint = jest.fn();
  const root = await render(<WritingBoard strokePaths={PATHS} size={300} revealed={false} onHint={onHint} status={() => null} />);
  await press(root, 'Canvas options');
  await press(root, 'Playback speed 1x. Change speed');
  expect(onHint).not.toHaveBeenCalled();
  await press(root, 'Outline');
  await press(root, 'Replay from the first stroke');
  expect(onHint.mock.calls).toEqual([['outline'], ['replay']]);
  expect(labelled(root, 'Drawn 0 of 2 strokes')).toBeUndefined();
  await act(async () => root.unmount());
});

it('puts grid, Pencil Mode and speed in the row on a wide window, one tap each', async () => {
  mockWidth = 834;
  const root = await render(<WritingBoard strokePaths={PATHS} size={560} revealed={false} />);
  expect(labelled(root, 'Canvas options')).toBeUndefined();
  for (const label of ['Grid', 'Pencil']) expect(labelled(root, label).props.accessibilityRole).toBe('switch');
  expect(labelled(root, 'Grid').props.accessibilityState.checked).toBe(true);
  await press(root, 'Pencil');
  expect(labelled(root, 'Pencil').props.accessibilityState.checked).toBe(true);
  await press(root, 'Playback speed 1x. Change speed');
  expect(labelled(root, 'Playback speed 2x. Change speed')).toBeDefined();
  await press(root, 'Pencil');
  await act(async () => root.unmount());
});
