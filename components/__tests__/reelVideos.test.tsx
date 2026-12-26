// The hidden page where the learner puts videos on a song: one tap to Photos, a link, and what each video's sheet does.
import { act } from 'react';
import { Alert } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import ReelSongScreen from '@/app/reel-song';
import ReelVideosScreen from '@/app/reel-videos';
import * as mockFilesModule from '@/services/clipFiles';
import * as mockClipsModule from '@/services/db/songClips';
import { readYouTubeClip, VideoError } from '@/services/youtubeVideo';
import type { SongClip } from '@/utils/songClips';

const mockPush = jest.fn();
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(async () => undefined), notificationAsync: jest.fn(async () => undefined), impactAsync: jest.fn(async () => undefined), NotificationFeedbackType: { Success: 'success' }, ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('expo-clipboard', () => ({ getStringAsync: jest.fn(async () => '') }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    Stack: { Screen: () => null },
    useRouter: () => ({ push: mockPush }),
    useLocalSearchParams: () => ({ lrclibId: '42' }),
    useFocusEffect: (callback: () => void | (() => void)) => useEffect(callback, [callback]),
  };
});
jest.mock('@/services/clipFiles', () => ({
  addOwnClip: jest.fn(),
  clipBytes: jest.fn(),
  deleteClip: jest.fn(async () => undefined),
  dropClipFile: jest.fn(),
  pickVideo: jest.fn(),
  playableClip: () => null,
  putBackClip: jest.fn(async () => undefined),
}));
jest.mock('@/services/db/songClips', () => ({ addSongClips: jest.fn(), getSongClips: jest.fn(), getHiddenClips: jest.fn(async () => new Set()), setClipFill: jest.fn(async () => undefined), setClipHidden: jest.fn(async () => undefined) }));
jest.mock('@/services/db/songs', () => ({
  listSongs: jest.fn(async () => [{ id: 1, lrclibId: 42, artist: 'Test Band', title: 'Paper Lantern', videoId: null }]),
  songListName: () => 'Test Band · Paper Lantern',
}));
jest.mock('@/services/youtubeVideo', () => ({ ...jest.requireActual('@/services/youtubeVideo'), readYouTubeClip: jest.fn() }));
jest.mock('@/components/songs/SongSections', () => ({
  SongSections: ({ songs, header, renderSong }: { songs: unknown[]; header: React.ReactNode; renderSong: (s: unknown, place: object) => React.ReactNode }) => [header, renderSong(songs[0], { n: 1, underHeader: false })],
}));
jest.mock('@/components/BottomSheet', () => {
  const { View } = jest.requireActual('react-native') as typeof import('react-native');
  return { BottomSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? <View>{children}</View> : null) };
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const files = jest.mocked(mockFilesModule);
const db = jest.mocked(mockClipsModule);
const lookUp = jest.mocked(readYouTubeClip);
const VIDEO = { uri: 'file:///picked.mp4', name: 'Concert', width: 1920, height: 1080 };
const clip = (over: Partial<SongClip> = {}): SongClip => ({ id: 'own-1', lrclibId: 42, songTitle: 'Test Band · Paper Lantern', name: 'Concert', videoId: null, file: 'own-1.mp4', width: 1920, height: 1080, fill: false, addedAt: '2026-12-26T10:00:00.000Z', ...over });

let root: ReturnType<typeof createRoot>;
const find = (test: (n: TestInstance) => boolean) => root.container.queryAll(test);
const text = () => JSON.stringify(root.container.toJSON());
const button = (label: string) => find((n) => typeof n.props.onClick === 'function' && String(n.props.accessibilityLabel ?? JSON.stringify(n.toJSON())).includes(label))[0];
const press = async (label: string) => act(async () => button(label).props.onClick({ stopPropagation: () => undefined }));
const show = async (screen: React.ReactElement) => {
  root = createRoot();
  await act(async () => root.render(screen));
};
let alert: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  db.getSongClips.mockResolvedValue([]);
  files.clipBytes.mockReturnValue(84_000_000);
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(async () => {
  await act(async () => root.unmount());
  alert.mockRestore();
});

it('one tap, one video: it is on the song and its sheet is open', async () => {
  await show(<ReelSongScreen />);
  files.pickVideo.mockResolvedValue(VIDEO);
  files.addOwnClip.mockImplementation(async () => {
    db.getSongClips.mockResolvedValue([clip()]);
    return 'own-1';
  });
  await press('Add video');
  expect(files.addOwnClip).toHaveBeenCalledWith({ lrclibId: 42, songTitle: 'Test Band · Paper Lantern' }, VIDEO);
  expect(text()).toContain('On this phone · 84 MB');
  await press('Fill screen');
  expect(db.setClipFill).toHaveBeenCalledWith('own-1', true);
});

it('nothing chosen changes nothing; a failed copy says so', async () => {
  await show(<ReelSongScreen />);
  files.pickVideo.mockResolvedValue(null);
  await press('Add video');
  expect(files.addOwnClip).not.toHaveBeenCalled();
  files.pickVideo.mockResolvedValue(VIDEO);
  files.addOwnClip.mockRejectedValue(new Error('No space'));
  await press('Add video');
  expect(alert).toHaveBeenCalledWith('The video could not be added', expect.any(String));
  expect(button('Add video').props.accessibilityState?.disabled ?? false).toBe(false);
});

it('frees space and deletes only after a yes', async () => {
  db.getSongClips.mockResolvedValue([clip()]);
  await show(<ReelSongScreen />);
  await press('Concert');
  await press('Free up space');
  expect(files.dropClipFile).not.toHaveBeenCalled();
  await act(async () => alert.mock.calls[0][2][1].onPress());
  expect(files.dropClipFile).toHaveBeenCalledWith(clip());
  await press('Delete');
  expect(files.deleteClip).not.toHaveBeenCalled();
  await act(async () => alert.mock.calls[1][2][1].onPress());
  expect(files.deleteClip).toHaveBeenCalledWith(clip());
});

it('a link YouTube keeps out of apps is refused in words, a good one is stored with its shape', async () => {
  await show(<ReelSongScreen />);
  await press('YouTube link');
  const input = () => find((n) => n.type === 'TextInput')[0];
  const save = async () => {
    await act(async () => input().props.onChangeText?.('https://youtu.be/dQw4w9WgXcQ'));
    await press('Save');
  };
  lookUp.mockRejectedValueOnce(new VideoError('not-allowed'));
  await save();
  expect(text()).toContain('play in apps');
  expect(db.addSongClips).not.toHaveBeenCalled();
  lookUp.mockResolvedValueOnce({ title: 'Dance', width: 113, height: 200 });
  await save();
  expect(db.addSongClips).toHaveBeenCalledWith({ songClips: [expect.objectContaining({ id: 'yt:42:dQw4w9WgXcQ', name: 'Dance', videoId: 'dQw4w9WgXcQ', file: null, width: 113, height: 200 })] });
});

it('the list says what each song has, and what is not on this phone', async () => {
  db.getSongClips.mockResolvedValue([clip(), clip({ id: 'own-2', file: 'own-2.mp4' }), clip({ id: 'own-3', lrclibId: 7, songTitle: 'Old Song' })]);
  files.clipBytes.mockImplementation((c) => (c.id === 'own-2' ? null : 84_000_000));
  await show(<ReelVideosScreen />);
  expect(text()).toContain('2 videos · 84 MB · 1 not on this phone');
  expect(text()).toContain('168 MB');
  expect(text()).toContain('Old Song');
  await press('Paper Lantern');
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/reel-song', params: { lrclibId: '42' } });
});
