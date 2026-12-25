/** The liked lines' page: newest first, a heart that takes back in place, and Play. Invented lines. */
import { act } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createRoot, type TestInstance } from 'test-renderer';

import LikedScreen from '@/app/(tabs)/songs/liked';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return { useRouter: () => ({ push: mockPush }), useFocusEffect: (callback: () => void) => useEffect(callback, [callback]) };
});
jest.mock('@/services/db/likedLines', () => ({ getLikedLines: jest.fn(), addLikedLines: jest.fn(async () => undefined), removeLikedLine: jest.fn(async () => undefined) }));
jest.mock('@/services/db/songs', () => ({ listSongs: jest.fn(async () => [{ id: 1, lrclibId: 9, videoId: null, artist: 'Invented', title: 'Night' }]) }));

const db = jest.requireMock('@/services/db/likedLines') as Record<'getLikedLines' | 'addLikedLines' | 'removeLikedLine', jest.Mock>;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const line = (key: string, text: string, sourceRef: string) => ({ key, text, sourceKind: 'song', sourceRef, sourceTitle: 'Invented · Night', startMs: 0, endMs: 1, likedAt: '2026-12-25T00:00:00.000Z' });
const CLICK = { stopPropagation: () => undefined, nativeEvent: {} };

function texts(n: TestInstance | string, out: string[] = []): string[] {
  if (typeof n === 'string') out.push(n);
  else n.children.forEach((c) => texts(c, out));
  return out;
}
const buttons = (root: { container: TestInstance }, label: string) =>
  root.container.queryAll((n) => n.props.accessibilityRole === 'button' && (n.props.accessibilityLabel === label || texts(n).includes(label)), { includeSelf: true });
const press = (root: { container: TestInstance }, label: string) => act(async () => buttons(root, label)[0].props.onClick(CLICK));

const roots: { unmount: () => void }[] = [];
async function mount() {
  const root = createRoot();
  roots.push(root);
  await act(async () => root.render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
        <LikedScreen />
      </SafeAreaProvider>,
    ));
  await act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  return root;
}
afterEach(async () => {
  await act(async () => roots.splice(0).forEach((r) => r.unmount()));
});

describe('Liked', () => {
  it('plays from the first or a tapped line, and takes a line back in place', async () => {
    const mine = line('a', '星が鳴る', 'lrclib:9');
    db.getLikedLines.mockResolvedValue([mine, line('b', '風が鳴る', 'lrclib:404')]);
    const root = await mount();
    expect(texts(root.container)).toEqual(expect.arrayContaining(['星が鳴る', 'Night · Invented', '風が鳴る', 'Song not here']));
    await press(root, 'Play');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/reels', params: { liked: '1' } });
    await press(root, '星が鳴る');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/reels', params: { liked: '1', from: 'a' } });
    await press(root, 'Liked, tap to take back');
    expect(db.removeLikedLine).toHaveBeenCalledWith('a');
    expect(texts(root.container)).toContain('星が鳴る');
    await press(root, 'Like line');
    expect(db.addLikedLines).toHaveBeenCalledWith([mine]);
  });

  it('says when there is none', async () => {
    db.getLikedLines.mockResolvedValue([]);
    expect(texts((await mount()).container)).toContain('No liked lines yet');
  });
});
