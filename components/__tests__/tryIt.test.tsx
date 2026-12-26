import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { TryIt } from '@/components/explain/TryIt';

jest.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ colors: { text: 'ink', textSecondary: 'muted', amberText: 'amber', border: 'line' } }) }));
jest.mock('@/components/FilledButton', () => {
  const { Pressable, Text } = jest.requireActual('react-native') as typeof import('react-native');
  return { FilledButton: ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}><Text>{label}</Text></Pressable> };
});
jest.mock('@/components/AudioButton', () => {
  const { Text } = jest.requireActual('react-native') as typeof import('react-native');
  return { AudioButton: ({ text, label }: { text: string; label: string }) => <Text accessibilityRole="button" accessibilityLabel={label}>{text}</Text> };
});
jest.mock('@/components/RubyNote', () => {
  const { Text } = jest.requireActual('react-native') as typeof import('react-native');
  return { RubyNote: ({ text }: { text: string }) => <Text>{text}</Text> };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const first = { japanese: '明日行く', says: 'I’ll go tomorrow' };
let root: ReturnType<typeof createRoot>;

beforeEach(async () => {
  root = createRoot();
  await act(async () => root.render(<TryIt example={first} />));
});
afterEach(async () => act(async () => root.unmount()));

const all = (predicate: (node: TestInstance) => boolean) => root.container.queryAll(predicate);
const textOf = (node: TestInstance | string): string => typeof node === 'string' ? node : node.children.map(textOf).join('');
const screen = () => textOf(root.container);
const button = (label: string) => all((node) => node.props.accessibilityRole === 'button' && node.props.accessibilityLabel === label)[0];
const press = async (label: string) => act(async () => (button(label).props.onClick ?? button(label).props.onPress)({}));

it('opens a recall cue, keeps the answer out of the tree until reveal, then offers audio', async () => {
  expect(screen()).not.toContain(first.japanese);
  expect(all((node) => node.props.accessibilityLabel === first.japanese)).toHaveLength(0);
  await press('Try it yourself');
  expect(screen()).toContain(first.says);
  expect(screen()).not.toContain(first.japanese);

  await press('Reveal answer');
  expect(screen()).toContain('One possible answer');
  expect(screen()).toContain(first.japanese);
  expect(all((node) => node.props.accessibilityLabel === first.japanese)).toHaveLength(1);
  expect(button('Pronounce answer')).toBeDefined();
  expect(button('Hide answer')).toBeDefined();
});

it('hides the answer for another attempt and resets when the example changes', async () => {
  await press('Try it yourself');
  await press('Reveal answer');
  await press('Hide answer');
  expect(screen()).not.toContain(first.japanese);

  await press('Reveal answer');
  const next = { japanese: '水を飲む', says: 'I drink water' };
  await act(async () => root.render(<TryIt example={next} />));
  expect(screen()).not.toContain(next.says);
  expect(screen()).not.toContain(first.japanese);
  expect(screen()).not.toContain(next.japanese);
  expect(button('Try it yourself')).toBeDefined();
});
