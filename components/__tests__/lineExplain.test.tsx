/** Which lyric a line's page explains: its own, the phrase it is in, or what was kept under another grouping. */
import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { LineExplain } from '@/components/explain/LineExplain';
import { findKept } from '@/services/keptAnswers';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('@/components/InfoButton', () => ({ InfoButton: () => null }));
jest.mock('@/utils/speech', () => ({ speakAutomatically: jest.fn(), speakJapanese: jest.fn(), stopSpeaking: jest.fn() }));
jest.mock('@/services/keptAnswers', () => ({ findKept: jest.fn() }));
jest.mock('@/services/db/explanations', () => ({ getFollowUps: jest.fn(async () => []) }));
jest.mock('@/services/explainText', () => ({ lineContext: async () => ({ line: [], before: [], after: [] }), readingsFor: async () => new Map() }));
jest.mock('@/services/explain', () => ({
  loadExplain: async () => undefined,
  useExplain: (pick: (state: object) => unknown) => pick({ version: 0, settings: { models: { line: '', again: '', songs: '' } }, keys: {}, busy: new Set() }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const answer = (text: string, said: string) => ({ key: text, text, body: [said], compare: [], remember: '', unsure: false, model: 'm', createdAt: '2025-12-24' });
const shown = (node: TestInstance): string => node.children.map((c) => (typeof c === 'string' ? c : `${c.props.accessibilityLabel ?? ''} ${shown(c)}`)).join(' ');
const render = async (element: React.ReactElement) => {
  const root = createRoot();
  await act(async () => root.render(element));
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 200))));
  return shown(root.container);
};
const props = { title: 'A · B', blocks: [], onGrammar: () => {}, onCopy: () => {} };

it('explains the phrase, named by its text, when a line of it has no answer of its own', async () => {
  jest.mocked(findKept).mockImplementation(async (text) =>
    text === '雨が 降る' ? { exact: answer(text, 'About the phrase.'), others: [], covered: true } : { exact: null, others: [], covered: false });
  const screen = await render(<LineExplain {...props} line={{ text: '降る', english: null }} within={{ text: '雨が 降る', english: null, shown: 'It rains' }} />);
  expect(screen).toContain('雨が 降る');
  expect(screen).toContain('It rains');
  expect(screen).toContain('About the phrase.');
  expect(screen).not.toContain('✦ Explain ');
});

it('shows the answers for its lines under their own lyrics and offers no paid request', async () => {
  jest.mocked(findKept).mockImplementation(async (text) =>
    text === '雨が 降る'
      ? { exact: null, others: [answer('雨が', 'First.'), answer('降る', 'Second.')], covered: true }
      : { exact: answer(text, text === '雨が' ? 'First.' : 'Second.'), others: [], covered: true });
  const screen = await render(<LineExplain {...props} line={{ text: '雨が 降る', english: null }} />);
  expect(screen.indexOf('First.')).toBeGreaterThan(-1);
  expect(screen.indexOf('Second.')).toBeGreaterThan(screen.indexOf('First.'));
  expect(screen).not.toContain('Explain ');
});
