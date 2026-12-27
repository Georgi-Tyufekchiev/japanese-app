import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';
import { ChangeSentence } from '@/components/ChangeSentence';
import type { Transformation } from '@/utils/transformations';

jest.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ colors: { text: 'ink', textSecondary: 'muted', indigo: 'blue' } }) }));
jest.mock('@/components/FilledButton', () => {
  const { Pressable, Text } = jest.requireActual('react-native') as typeof import('react-native');
  return { FilledButton: ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}><Text>{label}</Text></Pressable> };
});
jest.mock('@/components/drills/drillPieces', () => {
  const { Pressable, Text } = jest.requireActual('react-native') as typeof import('react-native');
  return { TextLink: ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}><Text>{label}</Text></Pressable> };
});
jest.mock('@/components/AudioButton', () => {
  const { Text } = jest.requireActual('react-native') as typeof import('react-native');
  return { AudioButton: ({ text, label }: { text: string; label: string }) => <Text accessibilityRole="button" accessibilityLabel={label}>{text}</Text> };
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const items: Transformation[] = [
  { source: '水を飲みます。', task: 'Change it to past tense.', answer: '水を飲みました。', why: 'ました makes the action polite past.' },
  { source: '本を読みます。', task: 'Change it to past tense.', answer: '本を読みました。', why: 'ました makes the action polite past.' },
];
let root: ReturnType<typeof createRoot>;
const textOf = (node: TestInstance | string): string => typeof node === 'string' ? node : node.children.map(textOf).join('');
const screen = () => textOf(root.container);
const buttons = () => root.container.queryAll((n: TestInstance) => n.props.accessibilityRole === 'button');
const press = async (label: string) => {
  const button = buttons().find((n) => n.props.accessibilityLabel === label)!;
  await act(async () => (button.props.onClick ?? button.props.onPress)({}));
};
let onBreakdown: jest.Mock;
beforeEach(async () => { root = createRoot(); onBreakdown = jest.fn(); await act(async () => root.render(<ChangeSentence items={items} onBreakdown={onBreakdown} />)); });
afterEach(async () => act(async () => root.unmount()));

it('starts collapsed, reveals, explains, breaks down and retries without grading', async () => {
  expect(screen()).not.toContain('水を飲みます');
  await press('Change the sentence');
  expect(screen()).toContain('水を飲みます。');
  expect(screen()).not.toContain('水を飲みました');
  await press('Reveal one possible answer');
  expect(screen()).toContain('水を飲みました。');
  expect(screen()).toContain('One possible answer');
  await press('Try again');
  expect(screen()).not.toContain('One possible answer');
  await press('Reveal one possible answer');
  await press('Break it down');
  expect(onBreakdown).toHaveBeenCalledWith('水を飲みました。');
});

it('advances to the next item and renders nothing for missing examples', async () => {
  await press('Change the sentence');
  await press('Reveal one possible answer');
  await press('Next change');
  expect(screen()).toContain('本を読みます。');
  expect(screen()).not.toContain('本を読みました。');
  await act(async () => root.render(<ChangeSentence items={[]} onBreakdown={jest.fn()} />));
  expect(screen()).toBe('');
});

it('draws readings, and speaks and breaks down the sentence without the brackets', async () => {
  const ruby: Transformation[] = [{ source: '水[みず]を飲[の]みます。', task: 'Say it in the past.', answer: '水[みず]を飲[の]みました。', why: 'ました makes the action polite past.' }];
  await act(async () => root.render(<ChangeSentence items={ruby} onBreakdown={onBreakdown} />));
  await press('Change the sentence');
  await press('Reveal one possible answer');
  expect(screen()).not.toContain('[');
  expect(screen()).toContain('みず');
  expect(screen()).toContain('水を飲みました。');
  await press('Break it down');
  expect(onBreakdown).toHaveBeenCalledWith('水を飲みました。');
});
