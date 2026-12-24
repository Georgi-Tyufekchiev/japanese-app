import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import FlashcardSessionScreen from '@/app/flashcards';
import { FlashcardFront } from '@/components/FlashcardContent';
import { scheduleReview } from '@/services/srs/fsrs';
import type { Flashcard } from '@/types/review';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils/speech', () => ({
  speakJapanese: jest.fn(),
  speakAutomatically: jest.fn(),
  speakableReading: (text: string) => text,
}));
jest.mock('@/services/sync', () => ({ holdSync: () => () => undefined }));
jest.mock('@/services/voice', () => ({
  deviceEngine: () => null,
  prepareRecognition: jest.fn(),
  voiceAvailability: () => ({ recognize: false }),
}));
// The back's parts load on their own; here only that the card turned matters.
jest.mock('@/components/FlashcardContent', () => {
  const actual = jest.requireActual('@/components/FlashcardContent') as typeof import('@/components/FlashcardContent');
  return { ...actual, FlashcardBack: () => null };
});
jest.mock('@/components/Celebrate', () => ({ FeedbackBurst: () => null, nextBurst: () => null, Stamp: () => null }));

const mockRecord = jest.fn(async () => ({ memory: null }));
const word = {
  kind: 'word',
  refId: 1,
  label: '寒い',
  reading: 'さむい',
  conjugation: 'adj-i',
  furigana: [{ text: '寒', reading: 'さむ' }, { text: 'い' }],
  memory: null,
  isNew: false,
} as unknown as Flashcard;

jest.mock('@/services/db', () => ({
  flashcardScheduling: async () => ({}),
  flashcardSeed: () => 1,
  storedKind: () => 'word',
  getFlashcardSettings: async () => ({ listeningCards: false }),
  getFlashcardQueue: async () => ({ due: [word], fresh: [] }),
  getSpeechSettings: async () => ({ answerAloud: false }),
  recordFlashcardReview: (...args: unknown[]) => mockRecord(...(args as [])),
  getCardExample: async () => null,
  getKanjiDetails: async () => null,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CLICK = { stopPropagation: () => undefined, nativeEvent: {} };

/** Everything on screen and everything VoiceOver is told. */
function said(node: TestInstance): string {
  const out: string[] = [];
  const walk = (n: TestInstance | string) => {
    if (typeof n === 'string') return void out.push(n);
    if (typeof n.props.accessibilityLabel === 'string') out.push(n.props.accessibilityLabel);
    n.children.forEach(walk);
  };
  walk(node);
  return out.join('|');
}
const buttons = (root: { container: TestInstance }) =>
  root.container
    .queryAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onClick === 'function')
    .map((n) => ({ node: n, name: (n.props.accessibilityLabel as string | undefined) ?? said(n) }));
async function press(root: { container: TestInstance }, name: string) {
  const found = buttons(root).find((b) => b.name === name);
  if (!found) throw new Error(`no button ${name}: ${buttons(root).map((b) => b.name).join(', ')}`);
  await act(async () => found.node.props.onClick(CLICK));
}

// Show answer is ignored just after a card arrives (a double tap on the rating before): the tests move the clock on.
let time = 0;
function later() {
  time += 400;
}

describe('flashcards', () => {
  beforeEach(() => {
    time = Date.now();
    jest.spyOn(Date, 'now').mockImplementation(() => time);
  });
  afterEach(() => jest.restoreAllMocks());

  it('keeps the reading off the front, and puts it on the word once answered', async () => {
    const root = createRoot();
    await act(async () => root.render(<FlashcardFront card={word} />));
    expect(said(root.container)).not.toContain('さむ');
    await act(async () => root.render(<FlashcardFront card={word} answered />));
    expect(said(root.container)).toContain('寒 (さむ)');
    // The hint has nothing left to reveal.
    expect(said(root.container)).not.toContain('Show the reading');
  });

  it('asks, reveals four ratings, and offers Forgot or Fine when the card comes back', async () => {
    const root = createRoot();
    await act(async () => root.render(<FlashcardSessionScreen />));
    expect(said(root.container)).toContain('1 of 1');
    later();
    await press(root, 'Show answer');
    const names = buttons(root).map((b) => b.name);
    for (const label of ['Forgot', 'Slow', 'Fine', 'Instant']) {
      expect(names.some((n) => n.startsWith(`${label}, next review`))).toBe(true);
    }
    mockRecord.mockResolvedValueOnce({ memory: scheduleReview(null, 'again', new Date()).memory as never });
    await press(root, names.find((n) => n.startsWith('Forgot'))!);
    expect(mockRecord).toHaveBeenCalledTimes(1);
    expect(said(root.container)).toContain('Again');
    // The second half of a double tap on the rating: nothing is shown.
    await press(root, 'Show answer');
    expect(buttons(root).map((b) => b.name)).toContain('Show answer');
    later();
    await press(root, 'Show answer');
    expect(buttons(root).map((b) => b.name)).toContain('Forgot, again soon');
    expect(said(root.container)).not.toContain('Instant');
  });
});
