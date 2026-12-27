import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import FlashcardSessionScreen from '@/app/flashcards';
import GrammarDrillScreen from '@/app/grammar-drill';
import GuideScreen from '@/app/guide';
import SessionScreen from '@/app/session';
import { guideHref, openGuide } from '@/components/guide/thread';
import { guideOffer } from '@/components/guide/offers';
import { TodayCard } from '@/components/TodayCard';
import type { TodayPlan } from '@/services/db';
import type { GuideDay, GuideStored } from '@/utils/guide';
import { getPattern } from '@/utils/grammarPatterns';
import { patternHeading } from '@/utils/patternHeadings';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useRouter: () => mockRouter,
  useSegments: () => [],
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@/hooks/useTheme', () => {
  const { Colors } = jest.requireActual('@/constants/theme') as typeof import('@/constants/theme');
  return { useTheme: () => ({ colors: Colors.dark, isDark: true }) };
});
jest.mock('@/hooks/useArrivalGuard', () => ({ useArrivalGuard: () => () => false }));
jest.mock('@/hooks/useLearningSession', () => {
  const tracker = { startQuestion: () => undefined, answer: () => undefined, finish: () => undefined };
  return { useLearningSession: () => tracker };
});
jest.mock('@/utils/speech', () => ({ speakAutomatically: jest.fn(), speakJapanese: jest.fn(), speakableReading: (t: string) => t }));
jest.mock('@/services/sync', () => ({ holdSync: () => () => undefined }));
jest.mock('@/services/voice', () => ({ deviceEngine: () => null, prepareRecognition: jest.fn(), voiceAvailability: () => ({ recognize: false }) }));
jest.mock('@/store/browserStore', () => ({ useBrowserStore: () => () => undefined }));
jest.mock('@/components/AudioButton', () => ({ AudioButton: () => null }));
jest.mock('@/components/RubyText', () => ({ RubyText: ({ text }: { text?: string }) => text ?? null }));
jest.mock('@/components/SentencePieces', () => ({ SentencePieces: () => null }));
jest.mock('@/components/songs/LineClip', () => ({ LineClip: () => null }));
jest.mock('@/components/Celebrate', () => ({ FeedbackBurst: () => null, nextBurst: () => null, Stamp: () => null }));
jest.mock('@/components/FlashcardContent', () => ({ FlashcardFront: () => null, FlashcardBack: () => null, frontQuestion: () => '' }));
jest.mock('@/components/canvas/WritingBoard', () => ({ WritingBoard: () => null, StrokeCount: () => null }));
jest.mock('@/components/PracticeCountSheet', () => ({ PracticeCountSheet: () => null }));
jest.mock('@/components/GrammarSheet', () => ({ GrammarSheet: () => null }));
jest.mock('@/components/BottomSheet', () => ({ BottomSheet: () => null }));

let mockStore: GuideStored;
const mockPrompts = jest.fn();
const mockLine = jest.fn();
const mockQuestions = jest.fn();
jest.mock('@/services/db/guide', () => {
  const { remember } = jest.requireActual('@/utils/guide') as typeof import('@/utils/guide');
  return {
    getGuide: async () => mockStore,
    updateGuide: async (change: (s: GuideStored) => GuideStored) => (mockStore = change(mockStore)),
    updateGuideDay: async (change: (d: GuideDay) => GuideDay, keys: string[] = []) =>
      (mockStore = mockStore.day ? { ...mockStore, day: change(mockStore.day), shown: remember(mockStore.shown, keys) } : mockStore),
    getGuidePrompts: (...a: unknown[]) => mockPrompts(...a),
    getGuideLine: (...a: unknown[]) => mockLine(...a),
    buildGuideQuestions: (...a: unknown[]) => mockQuestions(...a),
    startGuide: jest.fn(),
  };
});
jest.mock('@/services/db/grammarRetention', () => ({ getGrammarRetention: async () => new Map([['dake', { revisitDay: '2999-01-01' }]]) }));
jest.mock('@/services/db/grammarDrill', () => ({ buildGrammarDrill: async () => [], getGrammarDrillReady: async () => true }));
jest.mock('@/services/db/practiceLog', () => ({ getGrammarMisses: async () => [] }));

const card = (refId: number, kind: 'kanji' | 'word' = 'word') => ({
  kind, refId, label: '寒い', reading: 'さむい', furigana: [], memory: null, isNew: false,
});
let mockMain: ReturnType<typeof card>[] = [];
let mockMine: ReturnType<typeof card>[] = [];
let mockWriting: { id: number; literal: string; leitnerBox: number }[] = [];
const mockPlan: TodayPlan = {
  writingSource: 'all',
  writing: { due: 0, fresh: 4 },
  flashcards: { due: 0, fresh: 0 },
  myWords: { due: 0, fresh: 2 },
  done: { writing: 0, flashcards: 0, practice: 0 },
  waiting: 0,
  minutes: 0,
  streak: { days: 0, activeToday: false },
};
jest.mock('@/services/db', () => ({
  flashcardScheduling: async () => ({}),
  flashcardSeed: () => 1,
  storedKind: () => 'word',
  getFlashcardSettings: async () => ({ listeningCards: false }),
  getFlashcardQueue: async (_s: unknown, _now: unknown, deck: string) => ({ due: deck === 'mine' ? mockMine : mockMain, fresh: [card(99)] }),
  getSpeechSettings: async () => ({ answerAloud: false }),
  recordFlashcardReview: async () => ({ memory: null }),
  getWritingSettings: async () => ({ dailyNewLimit: 5, autoAdvance: false }),
  getUsableWritingSource: async (s: unknown) => s,
  getUiSettings: async () => ({ practiceCount: 20 }),
  getWritingQueue: async () => ({ due: mockWriting, fresh: [], waiting: 0, forgetsLeft: null }),
  getWritingPracticeQueue: jest.fn(async () => []),
  getKanjiDetails: async () => null,
  getTodayPlan: async () => mockPlan,
  recordPracticeAnswer: async () => undefined,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const day = (over: Partial<GuideDay> = {}): GuideDay => ({
  date: '2026-01-01', length: 15, lesson: 11, pattern: 'dake', writingSource: 'all',
  steps: ['remember', 'practise', 'say', 'real'], done: [], remembered: [], asked: [], onPattern: 0, sayKeys: [], said: [], ms: 0,
  ...over,
});
const store = (d: GuideDay | null): GuideStored => ({ day: d, length: 15, shown: [], notYet: {}, last: null });

const said = (node: TestInstance): string => {
  const out: string[] = [];
  const walk = (n: TestInstance | string) => {
    if (typeof n === 'string') return void out.push(n);
    if (typeof n.props.accessibilityLabel === 'string') out.push(n.props.accessibilityLabel);
    n.children.forEach(walk);
  };
  walk(node);
  return out.join('|');
};
async function render(element: React.ReactElement) {
  const root = createRoot();
  await act(async () => root.render(element));
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  return root;
}
type Root = Awaited<ReturnType<typeof render>>;
async function press(root: Root, name: string) {
  const buttons = root.container.queryAll((n) => (n.props.accessibilityRole === 'button' || n.props.accessibilityRole === 'radio') && typeof n.props.onClick === 'function');
  const found = buttons.find((b) => (b.props.accessibilityLabel ?? said(b)) === name);
  if (!found) throw new Error(`no button ${name}: ${buttons.map((b) => b.props.accessibilityLabel ?? said(b)).join(', ')}`);
  await act(async () => found.props.onClick({ stopPropagation: () => undefined, nativeEvent: {} }));
  await act(async () => new Promise((r) => setTimeout(r, 0)));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockMain = [];
  mockMine = [];
  mockWriting = [];
  mockStore = store(day());
});

const FLASH = { pathname: '/flashcards', params: { guide: '1' } };
const at = (step: string) => ({ pathname: '/guide', params: { step } });

describe('the thread', () => {
  it('starts the day’s session at its first step, and says when there is none', async () => {
    const { startGuide } = jest.requireMock('@/services/db/guide');
    startGuide.mockResolvedValueOnce(day());
    expect(await openGuide(mockRouter, mockPlan)).toBe(true);
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/session', params: { guide: '1', source: 'all' } });
    startGuide.mockResolvedValueOnce(null);
    expect(await openGuide(mockRouter, mockPlan)).toBe(false);
    // Already done today: the caller studies as before.
    startGuide.mockResolvedValueOnce(day({ done: ['remember', 'practise', 'say', 'real'] }));
    expect(await openGuide(mockRouter, mockPlan)).toBe(false);
  });

  it('plays the first step not done', () => {
    expect(guideHref(day())).toEqual({ pathname: '/session', params: { guide: '1', source: 'all' } });
    // The writing share used up, or none in the short session: the cards.
    expect(guideHref(day({ remembered: ['w:1', 'w:2', 'w:3'] }))).toEqual(FLASH);
    expect(guideHref(day({ length: 5 }))).toEqual(FLASH);
    expect(guideHref(day({ done: ['remember'] }))).toEqual({ pathname: '/grammar-drill', params: { guide: '1', lesson: '11' } });
    expect(guideHref(day({ done: ['remember', 'practise'] }))).toEqual(at('say'));
    expect(guideHref(day({ done: ['remember', 'practise', 'say'] }))).toEqual(at('real'));
    expect(guideHref(day({ done: ['remember', 'practise', 'say', 'real'] }))).toEqual(at('done'));
  });

  it('writes only due kanji, and hands on to the cards when there is none left', async () => {
    mockParams = { guide: '1', source: 'all' };
    const root = await render(<SessionScreen />);
    expect(mockRouter.replace).toHaveBeenCalledWith(FLASH);
    expect(jest.requireMock('@/services/db').getWritingPracticeQueue).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it('shows the writing its place and its share, and skips the whole step', async () => {
    mockParams = { guide: '1', source: 'all' };
    mockWriting = [1, 2, 3, 4, 5].map((id) => ({ id, literal: String(id), leitnerBox: 1 }));
    mockStore = store(day({ remembered: ['w:1'] }));
    const root = await render(<SessionScreen />);
    // Two of the three left, the one written not again.
    expect(said(root.container)).toContain('1 of 2');
    expect(said(root.container)).toContain('Step 1 of 4 · Remember');
    await press(root, 'Skip Remember');
    expect(mockStore.day?.done).toEqual(['remember']);
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/grammar-drill', params: { guide: '1', lesson: '11' } });
    await act(async () => root.unmount());
  });

  it('asks its share of due cards, Kanji then My words, and offers the next step', async () => {
    mockParams = { guide: '1' };
    mockStore = store(day({ length: 5, steps: ['remember', 'practise', 'real'], remembered: ['c:word:1', 'c:word:2', 'c:word:3', 'c:word:4'] }));
    mockMain = [card(1), card(5, 'kanji')];
    mockMine = [card(6), card(7)];
    const root = await render(<FlashcardSessionScreen />);
    // 6 cards in all, 4 answered already: two more, no new ones.
    expect(said(root.container)).toContain('1 of 2');
    expect(said(root.container)).toContain('Kanji');
    for (let i = 0; i < 2; i += 1) {
      await press(root, 'Show answer');
      await press(root, 'Fine, next review in 3 days');
    }
    expect(mockStore.day?.remembered).toHaveLength(6);
    expect(mockStore.day?.done).toEqual(['remember']);
    expect(said(root.container)).toContain('6 reviewed');
    await press(root, 'Next: Practise');
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/grammar-drill', params: { guide: '1', lesson: '11' } });
    await act(async () => root.unmount());
  });

  it('takes a kanji and a word in turn, a kanji still to be written after the other kanji', async () => {
    mockParams = { guide: '1' };
    mockStore = store(day({ length: 5, steps: ['remember', 'practise', 'real'] }));
    mockMain = [card(1, 'kanji'), card(2, 'kanji'), card(3, 'kanji')];
    mockMine = [card(6), card(7)];
    mockWriting = [{ id: 1, literal: '1', leitnerBox: 1 }];
    const root = await render(<FlashcardSessionScreen />);
    for (let i = 0; i < 5; i += 1) {
      await press(root, 'Show answer');
      await press(root, 'Fine, next review in 3 days');
    }
    expect(mockStore.day?.remembered).toEqual(['c:kanji:2', 'c:word:6', 'c:kanji:3', 'c:word:7', 'c:kanji:1']);
    await act(async () => root.unmount());
  });

  it('passes over an empty step without a screen', async () => {
    mockParams = { guide: '1' };
    const root = await render(<FlashcardSessionScreen />);
    expect(mockStore.day?.done).toEqual(['remember']);
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/grammar-drill', params: { guide: '1', lesson: '11' } });
    await act(async () => root.unmount());

    mockParams = { guide: '1', lesson: '11' };
    mockQuestions.mockRejectedValueOnce(new Error('no pool'));
    const drill = await render(<GrammarDrillScreen />);
    expect(mockStore.day?.done).toEqual(['remember', 'practise']);
    expect(mockRouter.replace).toHaveBeenLastCalledWith(at('say'));
    await act(async () => drill.unmount());
  });

  it('says it: reveal, "Not yet" brings the pattern back, and nothing said is repeated on return', async () => {
    mockParams = { step: 'say' };
    mockStore = store(day({ done: ['remember', 'practise'] }));
    const cue = (n: number) => ({ key: `x:${n}`, patternId: 'dake', kind: 'cue', english: `English ${n}`, japanese: `日本語${n}`, pieces: [{ kind: 'text', text: `日本語${n}`, start: 0 }], highlight: [] });
    mockPrompts.mockResolvedValueOnce([cue(1), cue(2)]);
    const root = await render(<GuideScreen />);
    expect(said(root.container)).toContain('Step 3 of 4');
    expect(said(root.container)).toContain('English 1');
    // Which pattern to use stands above the prompt.
    expect(said(root.container)).toContain(patternHeading(getPattern('dake')!).english);
    expect(said(root.container)).not.toContain('Said it');
    await press(root, 'Reveal');
    await press(root, 'Not yet');
    expect(mockStore.notYet.dake).toBeDefined();
    expect(mockStore.day?.sayKeys).toEqual(['x:1']);
    // Closed half way: the step is not done.
    await press(root, 'Close');
    expect(mockRouter.back).toHaveBeenCalled();
    expect(mockStore.day?.done).not.toContain('say');
    await act(async () => root.unmount());

    // A fallback prompt names its own pattern.
    mockPrompts.mockResolvedValueOnce([{ ...cue(2), patternId: 'mo-also' }]);
    const again = await render(<GuideScreen />);
    expect(said(again.container)).toContain(patternHeading(getPattern('mo-also')!).english);
    expect(mockPrompts).toHaveBeenLastCalledWith(expect.objectContaining({ sayKeys: ['x:1'] }));
    await press(again, 'Reveal');
    await press(again, 'Said it');
    expect(mockStore.day?.done).toContain('say');
    expect(mockStore.day?.said).toEqual(['日本語2']);
    expect(mockRouter.replace).toHaveBeenLastCalledWith(at('real'));
    await act(async () => again.unmount());
  });

  it('asks a workbook instruction and reveals the filled sentence', async () => {
    mockParams = { step: 'say' };
    mockStore = store(day({ done: ['remember', 'practise'] }));
    mockPrompts.mockResolvedValueOnce([{ key: 'w:water', patternId: 'dake', kind: 'say', task: 'Say you drank water and nothing else.', answer: '水[みず]だけ飲[の]みました。', why: 'why' }]);
    const root = await render(<GuideScreen />);
    expect(said(root.container)).toContain('Say you drank water and nothing else.');
    expect(said(root.container)).not.toContain('飲');
    await press(root, 'Reveal');
    await press(root, 'Said it');
    expect(mockStore.day?.said).toEqual(['水[みず]だけ飲[の]みました。']);
    await act(async () => root.unmount());
  });

  it('for real hides the English until asked, then finishes; with no line it goes straight on', async () => {
    mockParams = { step: 'real' };
    mockStore = store(day({ done: ['remember', 'practise', 'say'] }));
    mockLine.mockResolvedValueOnce({ key: 'r:a', japanese: '水だけ', english: 'Only water', from: 'Song', pieces: [], clip: null, reels: { songId: '3', line: '4' } });
    const root = await render(<GuideScreen />);
    expect(said(root.container)).not.toContain('Only water');
    await press(root, 'Show English');
    expect(said(root.container)).toContain('Only water');
    expect(mockStore.shown).toContain('r:a');
    await press(root, 'Open in Reels');
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/reels', params: { songId: '3', line: '4' } });
    await press(root, 'Finish');
    expect(mockRouter.replace).toHaveBeenLastCalledWith(at('done'));
    await act(async () => root.unmount());

    mockStore = store(day({ done: ['remember', 'practise', 'say'] }));
    mockLine.mockResolvedValueOnce(null);
    const empty = await render(<GuideScreen />);
    expect(mockStore.day?.done).toContain('real');
    await act(async () => empty.unmount());
  });

  it('ends with what was said, when it comes back and what is still offered', async () => {
    mockParams = { step: 'done' };
    mockStore = { ...store(day({ said: ['水だけ飲みます。'], ms: 12 * 60_000 })), notYet: { dake: '2026-01-01' } };
    const root = await render(<GuideScreen />);
    const out = said(root.container);
    expect(out).toContain('水だけ飲みます。');
    expect(out).toContain('is due again tomorrow');
    expect(out).toContain('12 min');
    await press(root, `Learn new · ${mockPlan.writing.fresh + mockPlan.myWords.fresh}`);
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/session', params: { source: 'all', then: 'flashcards' } });
    await act(async () => root.unmount());
  });

  it('offers new items only when no pile waits', () => {
    const fresh = mockPlan.writing.fresh + mockPlan.myWords.fresh;
    expect(guideOffer(mockPlan)).toBe(`Learn new · ${fresh}`);
    expect(guideOffer({ ...mockPlan, waiting: 3 })).toBeNull();
    // One button for today's whole study, its new items counted.
    expect(guideOffer({ ...mockPlan, flashcards: { due: 43, fresh: 0 } })).toBe('Study all · 49');
    expect(guideOffer({ ...mockPlan, flashcards: { due: 0, fresh: 3 } })).toBe(`Learn new · ${fresh + 3}`);
  });
});

describe('the Today card', () => {
  const plan: TodayPlan = { ...mockPlan, flashcards: { due: 43, fresh: 0 } };
  const guide = { lesson: 11, day: null as GuideDay | null, pattern: 'dake', length: 15 as const };
  const shown = (g: typeof guide) => render(<TodayCard plan={plan} guide={g} onOpenLesson={jest.fn()} />);

  it('has one Start with the length, the lesson, and all reviews as a quiet line', async () => {
    const onLength = jest.fn();
    const onStart = jest.fn();
    const root = await render(<TodayCard plan={plan} guide={guide} onOpenLesson={jest.fn()} onLength={onLength} onStart={onStart} />);
    const out = said(root.container).replaceAll('|', '');
    expect(out).toContain('15 min');
    expect(out).toContain('Lesson 11');
    expect(out).toContain('Study all · 49');
    expect(out).not.toContain('Start studying');
    await press(root, '30 minutes');
    expect(onLength).toHaveBeenCalledWith(30);
    await press(root, 'Start');
    expect(onStart).toHaveBeenCalled();
    await press(root, 'Study all · 49');
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/session', params: { source: 'all', then: 'flashcards' } });
    await act(async () => root.unmount());
  });

  it('continues where the day stopped, and says when it is done', async () => {
    const half = await shown({ ...guide, day: day({ done: ['remember'] }) });
    expect(said(half.container)).toContain('Continue · step 2 of 4');
    expect(said(half.container)).not.toContain('30 minutes');
    await act(async () => half.unmount());
    const over = await shown({ ...guide, day: day({ done: ['remember', 'practise', 'say', 'real'] }) });
    expect(said(over.container)).toContain('Session done');
    expect(said(over.container)).toContain('Study all · 49');
    expect(said(over.container)).not.toContain('All reviews');
    expect(said(over.container)).not.toContain('More reviews');
    await act(async () => over.unmount());
  });

  it('never says all done while a session is waiting or under way', async () => {
    const finished: TodayPlan = { ...mockPlan, writing: { due: 0, fresh: 0 }, myWords: { due: 0, fresh: 0 }, done: { writing: 3, flashcards: 9, practice: 0 } };
    const card = async (d: GuideDay | null) => {
      const root = await render(<TodayCard plan={finished} guide={{ ...guide, day: d }} onOpenLesson={jest.fn()} />);
      const out = said(root.container).replaceAll('|', '');
      await act(async () => root.unmount());
      return out;
    };
    const half = await card(day({ done: ['remember'] }));
    expect(half).not.toContain('全部できた');
    expect(half).toContain('12 done');
    expect(await card(day({ done: ['remember', 'practise', 'say', 'real'] }))).toContain('全部できた！ 12 reviews');
    const waiting = await card(null);
    expect(waiting).not.toContain('全部できた');
    expect(waiting).toContain('12 done');
  });

  it('without a lesson offers to choose one, with today’s study as before', async () => {
    const root = await shown({ ...guide, lesson: null as unknown as number, pattern: null as unknown as string });
    const out = said(root.container).replaceAll('|', '');
    expect(out).toContain('Choose your lesson');
    expect(out).toContain('Start studying');
    await act(async () => root.unmount());
  });
});
