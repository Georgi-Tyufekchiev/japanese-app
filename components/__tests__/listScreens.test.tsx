import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import ImportWordsSheet from '@/app/(tabs)/words/lists/import';
import ListDetailScreen from '@/app/(tabs)/words/lists/[id]';
import { deleteCustomList, importWords, matchImportRows } from '@/services/db';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: 'success' },
}));
const mockRouter = { push: jest.fn(), back: jest.fn() };
let mockHeader: (() => React.ReactNode) | undefined;
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    Stack: {
      Screen: ({ options }: { options: { headerRight?: () => React.ReactNode } }) => {
        mockHeader = options.headerRight;
        return null;
      },
    },
    useRouter: () => mockRouter,
    useSegments: () => ['(tabs)', 'words', 'lists'],
    useLocalSearchParams: () => ({ id: '7' }),
    useFocusEffect: (callback: () => void | (() => void)) => useEffect(callback, [callback]),
  };
});
jest.mock('expo-file-system', () => ({
  File: { pickFileAsync: jest.fn(async () => ({ canceled: false, result: { name: 'food.tsv', text: async () => 'x' } })) },
}));
jest.mock('@/utils/wordImport', () => ({
  ...jest.requireActual('@/utils/wordImport'),
  parseWordExport: () => [{}],
}));
const word = (id: number, spelling: string) => ({ id, word: spelling, reading: spelling, meaning: 'm', senses: [], knowledge: 'new' });
jest.mock('@/services/db', () => ({
  getCustomList: jest.fn(async () => ({ id: 7, name: 'Food', kanjiCount: 0, wordCount: 1 })),
  getCustomLists: jest.fn(async () => [{ id: 7, name: 'Food' }]),
  getKanjiInList: jest.fn(async () => []),
  getWordsInList: jest.fn(async () => [word(100, 'めし')]),
  getWritingQueue: jest.fn(async () => ({ due: [], fresh: [] })),
  getWritingSettings: jest.fn(async () => ({ dailyNewLimit: 5 })),
  deleteCustomList: jest.fn(async () => undefined),
  renameCustomList: jest.fn(),
  setKanjiInList: jest.fn(),
  addListToMyWords: jest.fn(),
  matchImportRows: jest.fn(),
  importWords: jest.fn(),
  splitListName: (name: string, kind: string) => `${name} · ${kind}`,
}));
jest.mock('@/services/nativeInput', () => ({ hasNativeInput: false }));
jest.mock('@/components/WordListRow', () => ({ WordListRow: () => null }));
jest.mock('@/components/WordSwiper', () => ({ encodeSiblings: () => '' }));
jest.mock('@/components/WordSelectionBar', () => ({
  WordSelectionBar: () => null,
  useWordSelection: () => ({ selection: null, toggle: jest.fn(), start: jest.fn(), clear: jest.fn(), begin: jest.fn() }),
}));
jest.mock('@/components/PracticeCountSheet', () => ({ PracticeCountSheet: () => null }));
jest.mock('@/components/BottomSheet', () => {
  const { View } = jest.requireActual('react-native') as typeof import('react-native');
  // Closing runs `onDismiss`, as the native modal does once it has gone.
  return {
    BottomSheet: ({ visible, children, onDismiss }: { visible: boolean; children: React.ReactNode; onDismiss?: () => void }) => {
      const { useEffect, useRef } = jest.requireActual('react') as typeof import('react');
      const was = useRef(visible);
      useEffect(() => {
        if (was.current && !visible) onDismiss?.();
        was.current = visible;
      });
      return visible ? <View>{children}</View> : null;
    },
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function texts(n: TestInstance): string[] {
  return n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));
}

// Unmounted after each test, so a list's late cell updates don't land once the test is over.
const mounted: ReturnType<typeof createRoot>[] = [];
afterEach(() => act(() => mounted.splice(0).forEach((root) => root.unmount())));

async function open(screen: React.ReactElement) {
  const root = createRoot();
  mounted.push(root);
  await act(async () => root.render(screen));
  const shown = () => texts(root.container).join(' ');
  const find = (from: ReturnType<typeof createRoot>, label: string) =>
    from.container.queryAll(
      (n) => n.props.accessibilityRole === 'button' && (n.props.accessibilityLabel === label || texts(n).join('') === label),
    )[0];
  const press = async (label: string, from = root) => {
    const button = find(from, label);
    if (!button) throw new Error(`No button ${label} in ${texts(from.container).join(' ')}`);
    await act(async () => button.props.onClick({ stopPropagation: () => {}, nativeEvent: {} }));
  };
  return { root, shown, find: (label: string) => find(root, label), press };
}

beforeEach(() => jest.clearAllMocks());

describe('import', () => {
  const match = (id: number, spelling: string, found = true) => ({
    row: { spelling, readings: [spelling], line: id },
    word: found ? word(id, spelling) : null,
    check: false,
    kind: 'nouns',
  });

  it('previews what is new, held already and missing, writes on the button, and says so only then', async () => {
    jest.mocked(matchImportRows).mockResolvedValue([match(100, 'めし'), match(200, 'みず'), match(3, 'ぬる', false)] as never);
    jest.mocked(importWords).mockRejectedValueOnce(new Error('disk full'));
    jest.mocked(importWords).mockResolvedValue({ lists: [{ listId: 7, name: 'Food', added: 1 }], addedToMyWords: 1 });
    const { root, shown, press } = await open(<ImportWordsSheet />);
    await press('Choose file');
    // Split by kind by default; turned off, the words go to the list of the file's name, which holds one already.
    const toggle = root.container.queryAll((n) => n.props.accessibilityLabel === 'Separate lists by kind')[0];
    await act(async () => toggle.props.onChange({ nativeEvent: { value: false } }));
    expect(shown()).toContain('Not in the dictionary · 1');
    expect(shown()).toContain('Already in the list · 1');
    expect(shown()).toContain('New · 1');
    expect(importWords).not.toHaveBeenCalled();
    await press('Add 1 word');
    expect(shown()).toContain('Couldn’t import: disk full');
    expect(shown()).not.toContain('Added');
    await press('Add 1 word');
    expect(importWords).toHaveBeenLastCalledWith('food', expect.arrayContaining([{ wordId: 200, kind: 'nouns' }]), { split: false });
    expect(shown()).toContain('Added 1 word');
    await press('Open the list');
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/words/lists/[id]', params: { id: '7' } });
  });
});

describe('a list’s page', () => {
  it('offers the words’ practice for a list of words, and deletes only after asking', async () => {
    const alert = jest.spyOn(jest.requireActual('react-native').Alert, 'alert').mockImplementation(() => undefined);
    const { find, press } = await open(<ListDetailScreen />);
    expect(find('Practise meanings')).toBeDefined();
    const header = await open(<>{mockHeader?.()}</>);
    await header.press('List options');
    await press('Delete list');
    expect(deleteCustomList).not.toHaveBeenCalled();
    const [title, , buttons] = alert.mock.calls[0] as [string, string, { text: string; style?: string; onPress?: () => void }[]];
    expect(title).toBe('Delete “Food”?');
    const confirm = buttons.find((b) => b.style === 'destructive')!;
    expect(confirm.text).toBe('Delete list');
    await act(async () => confirm.onPress?.());
    expect(deleteCustomList).toHaveBeenCalledWith(7);
    expect(mockRouter.back).toHaveBeenCalled();
  });
});
