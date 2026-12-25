import { act } from 'react';
import { Alert } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import { SongsLibrary } from '@/components/songs/SongsLibrary';
import { Colors } from '@/constants/theme';
import type { LinkSongs } from '@/services/link';
import { useSongRequests } from '@/services/songRequests';
import { writeHintFile } from '@/utils/songHints';
import { rawSongLines } from '@/utils/songLines';
import type { SongProgress } from '@/utils/songWire';

// "Translate on the PC" (docs/songs.md 18): the button, the tracker in the Translation sheet and the Library row, with the
// real services/songRequests.ts; the tables and the link are stood in for. Invented lines only.

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('@/components/BottomSheet', () => {
  const { Text, View } = jest.requireActual('react-native') as typeof import('react-native');
  return {
    BottomSheet: ({ visible, title, children }: { visible: boolean; title: string; children: React.ReactNode }) =>
      visible ? (
        <View>
          <Text>{title}</Text>
          {children}
        </View>
      ) : null,
  };
});
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
    useFocusEffect: (callback: () => void | (() => void)) => {
      useEffect(callback, [callback]);
    },
  };
});
jest.mock('expo-clipboard', () => ({ getStringAsync: jest.fn() }));
jest.mock('@/services/db/songs', () => ({ listSongs: jest.fn(), deleteSong: jest.fn(), setSongVideo: jest.fn() }));
jest.mock('@/services/db/songImport', () => ({ loadReelSong: jest.fn(async () => ({ lines: [] })), importSong: jest.fn(), SongImportError: class extends Error {} }));
jest.mock('@/services/db/wordStates', () => ({ getWordKnowledge: jest.fn(async () => new Map()) }));
jest.mock('@/services/db/songTranslations', () => ({
  songsWithTranslation: jest.fn(async () => new Set()),
  songsWithMachineTranslation: jest.fn(async () => new Set()),
  songsWithGaps: jest.fn(async () => new Set()),
  getSongTranslation: jest.fn(),
  deleteSongTranslation: jest.fn(),
}));
jest.mock('@/services/db/songHints', () => ({
  songsWithHints: jest.fn(),
  getSongHints: jest.fn(),
  checkSongHints: jest.fn(),
  importSongHints: jest.fn(),
  deleteSongHints: jest.fn(),
}));
jest.mock('@/services/songHintFile', () => ({ pickHintFile: jest.fn() }));
jest.mock('../../modules/kanji-translate/src', () => ({ machineTranslationAvailability: jest.fn(async () => 'unsupported') }));
jest.mock('@/services/songTranslation', () => ({ fetchTranslationForSong: jest.fn(), listTranslationOptions: jest.fn(), pasteTranslationForSong: jest.fn() }));
jest.mock('@/services/songStarter', () => ({ loadStarter: jest.fn(() => ({ version: 1, albums: [] })), correctStarterNames: jest.fn(() => Promise.resolve()) }));
jest.mock('@/services/sync', () => ({ getSyncSettings: jest.fn() }));
jest.mock('@/services/link', () => {
  const mock = {
    canLink: true,
    handler: null as unknown,
    linkSongs: jest.fn((h: unknown) => {
      mock.handler = h;
    }),
    sendWant: jest.fn(async () => undefined),
    setLinkEnabled: jest.fn(async () => undefined),
    useLinkStore: (select: (s: { addresses: string[] }) => unknown) => select({ addresses: ['192.168.1.20'] }),
  };
  return mock;
});
// The requests table, in memory.
jest.mock('@/services/db/songRequests', () => {
  const rows = new Map<number, { songId: number; source: string; song: string; askedAt: string; problem: string | null }>();
  return {
    rows,
    canAskSong: jest.fn(async () => true),
    askSong: jest.fn(async (songId: number) => {
      rows.set(songId, { songId, source: 'lrclib:10', song: 'a'.repeat(64), askedAt: '', problem: null });
      return 'ok';
    }),
    deleteSongRequest: jest.fn(async (songId: number) => void rows.delete(songId)),
    failSongRequest: jest.fn(async (_source: string, _song: string, reason: string) => {
      const open = [...rows.values()].filter((r) => !r.problem);
      for (const r of open) r.problem = reason;
      return open.length > 0;
    }),
    listSongRequests: jest.fn(async () => [...rows.values()].map((r) => ({ ...r }))),
    findSongRequest: jest.fn(async () => [...rows.values()].find((r) => !r.problem)?.songId ?? null),
  };
});

const link = jest.requireMock('@/services/link') as { canLink: boolean; handler: LinkSongs; sendWant: jest.Mock; setLinkEnabled: jest.Mock };
const sync = jest.requireMock('@/services/sync') as { getSyncSettings: jest.Mock };
const table = jest.requireMock('@/services/db/songRequests') as { rows: Map<number, unknown>; canAskSong: jest.Mock; askSong: jest.Mock };
const songs = jest.requireMock('@/services/db/songs') as { listSongs: jest.Mock };
const stored = jest.requireMock('@/services/db/songTranslations') as { getSongTranslation: jest.Mock };
const pc = jest.requireMock('@/services/db/songHints') as Record<'songsWithHints' | 'getSongHints' | 'importSongHints', jest.Mock>;
const haptics = jest.requireMock('expo-haptics') as { notificationAsync: jest.Mock };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CLICK = { stopPropagation: () => undefined, nativeEvent: {} };
type Root = ReturnType<typeof createRoot>;
const all = (root: Root, pred: (n: TestInstance) => boolean) => root.container.queryAll(pred, { includeSelf: true });
function texts(root: Root | TestInstance): string[] {
  const out: string[] = [];
  const walk = (n: TestInstance | string) => {
    if (typeof n === 'string') out.push(n);
    else n.children.forEach(walk);
  };
  walk('container' in root ? root.container : root);
  return out;
}
const joined = (root: Root) => texts(root).join('');
const buttons = (root: Root, label: string) => all(root, (n) => n.props.accessibilityRole === 'button' && (n.props.accessibilityLabel === label || texts(n).includes(label)));
const flush = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
const press = async (root: Root, label: string) => {
  const [found] = buttons(root, label);
  if (!found) throw new Error(`no button ${label}`);
  await act(async () => void found.props.onClick(CLICK));
  await flush();
};

const LRC = '[00:01.00]月が出た';
const SONG = { id: 1, lrclibId: 10, artist: 'TWICE', title: 'Candy Pop', durationSec: 200, synced: true, lrc: LRC, linesJson: null, dictVersion: null, videoId: 'dQw4w9WgXcQ', offsetMs: null, offsetMarks: [], listId: null, addedAt: '' };
const PROFILE = { digest: 'a'.repeat(64), model: 'invented-model:26b', template: 'b'.repeat(64), ollama: '0.12.0', prompt: 'c'.repeat(64), schema: 'd'.repeat(64), options: { temperature: 0 }, think: false as const, language: 'en' as const, normalization: 'nfc-v1' as const };

let roots: Root[] = [];
async function mount() {
  const root = createRoot();
  roots.push(root);
  await act(async () => root.render(<SongsLibrary />));
  await flush();
  return root;
}
async function openSheet() {
  const root = await mount();
  await press(root, 'Candy Pop menu');
  await press(root, 'Translation');
  return root;
}
const fromPc = async (...message: Parameters<LinkSongs['take']>) => {
  await act(async () => void (await link.handler.take(...message)));
  await flush();
};
const said = (over: Partial<SongProgress>) => fromPc({ op: 'state', songs: [{ source: 'lrclib:10', song: 'a'.repeat(64), state: 'running', done: 12, total: 56, reason: null, ...over }] });

beforeEach(async () => {
  link.canLink = true;
  table.rows.clear();
  table.canAskSong.mockClear().mockResolvedValue(true);
  table.askSong.mockClear();
  link.sendWant.mockClear();
  link.setLinkEnabled.mockClear();
  link.handler.lost();
  sync.getSyncSettings.mockReset().mockResolvedValue({ linkEnabled: true });
  songs.listSongs.mockReset().mockResolvedValue([SONG]);
  stored.getSongTranslation.mockReset().mockResolvedValue(null);
  pc.songsWithHints.mockReset().mockResolvedValue(new Set());
  pc.getSongHints.mockReset().mockResolvedValue(null);
  pc.importSongHints.mockReset();
  haptics.notificationAsync.mockClear();
  useSongRequests.setState({ songs: new Map(), version: 0, arrived: null });
});
afterEach(async () => {
  for (const root of roots) await act(async () => root.unmount());
  roots = [];
});

describe('Translate on the PC', () => {
  it.each([
    ['none', null],
    ['a machine one', { source: 'machine', lines: {}, matched: 1, total: 1, stale: false }],
    ['an outdated one', { source: 'paste', lines: {}, matched: 1, total: 1, stale: true }],
  ])('is offered with %s translation', async (_name, translation) => {
    stored.getSongTranslation.mockResolvedValue(translation);
    const root = await openSheet();
    expect(buttons(root, 'Translate on the PC')).not.toHaveLength(0);
    // directly above the file
    const order = texts(root);
    expect(order.indexOf('Open a PC file') - order.indexOf('Translate on the PC')).toBe(1);
  });

  it('turns the sync on only after saying what it is', async () => {
    sync.getSyncSettings.mockResolvedValue({ linkEnabled: false });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const root = await openSheet();
    await press(root, 'Translate on the PC');
    expect(alert.mock.calls[0][0]).toBe('Turn on sync with your PC?');
    expect(alert.mock.calls[0][2]!.map((b) => b.text)).toEqual(['Cancel', 'Open a PC file', 'Turn on']);
    expect(table.askSong).not.toHaveBeenCalled();
    expect(link.setLinkEnabled).not.toHaveBeenCalled();
    await act(async () => alert.mock.calls[0][2]![2].onPress!());
    await flush();
    expect(table.askSong).toHaveBeenCalled();
    expect(link.setLinkEnabled).toHaveBeenCalledWith(true);
    alert.mockRestore();
  });

  it('is not offered with a human translation, PC English, no lyrics or a build that cannot link', async () => {
    stored.getSongTranslation.mockResolvedValue({ source: 'paste', lines: {}, matched: 1, total: 1, stale: false });
    expect(buttons(await openSheet(), 'Translate on the PC')).toHaveLength(0);
    stored.getSongTranslation.mockResolvedValue(null);
    pc.getSongHints.mockResolvedValue({ count: 3 });
    expect(buttons(await openSheet(), 'Translate on the PC')).toHaveLength(0);
    pc.getSongHints.mockResolvedValue(null);
    table.canAskSong.mockResolvedValue(false);
    expect(buttons(await openSheet(), 'Translate on the PC')).toHaveLength(0);
    table.canAskSong.mockResolvedValue(true);
    link.canLink = false;
    expect(buttons(await openSheet(), 'Translate on the PC')).toHaveLength(0);
  });

  it('one tap asks when the link is on; Cancel takes it back', async () => {
    sync.getSyncSettings.mockResolvedValue({ linkEnabled: true });
    const root = await openSheet();
    await press(root, 'Translate on the PC');
    expect(table.askSong).toHaveBeenCalledWith(1);
    expect(link.setLinkEnabled).not.toHaveBeenCalled();
    expect(link.sendWant).toHaveBeenCalled();
    expect(texts(root)).toContain('Waiting for the PC');
    expect(buttons(root, 'Translate on the PC')).toHaveLength(0);
    // what is needed, with the phone's address
    await press(root, 'About Translate on the PC');
    expect(joined(root)).toContain('192.168.1.20:');
    await press(root, 'Cancel');
    expect(table.rows.size).toBe(0);
    expect(texts(root)).not.toContain('Waiting for the PC');
    expect(buttons(root, 'Translate on the PC')).not.toHaveLength(0);
  });

  it('leaves a link that is on alone', async () => {
    const root = await openSheet();
    await press(root, 'Translate on the PC');
    expect(link.setLinkEnabled).not.toHaveBeenCalled();
  });

  it('asks first when a translation is already here, and not for a first request', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    alert.mockClear();
    stored.getSongTranslation.mockResolvedValue({ source: 'machine', lines: {}, matched: 1, total: 1, stale: false });
    const root = await openSheet();
    await press(root, 'Translate on the PC');
    expect(alert.mock.calls[0][0]).toBe('Ask the PC again?');
    expect(alert.mock.calls[0][2]!.map((b) => b.text)).toEqual(['Cancel', 'Ask']);
    expect(table.askSong).not.toHaveBeenCalled();
    await act(async () => void alert.mock.calls[0][2]![1].onPress!());
    await flush();
    expect(table.askSong).toHaveBeenCalledWith(1);
    alert.mockRestore();
  });

  it('follows the PC: next, running with a count outside the live region, and what blocks it', async () => {
    const root = await openSheet();
    await press(root, 'Translate on the PC');
    expect(texts(root)).toContain('Candy Pop');
    await said({ state: 'queued' });
    expect(texts(root)).toContain('Next on the PC');
    await said({});
    expect(joined(root)).toContain('Translating on the PC· 12 / 56');
    const live = all(root, (n) => n.props.accessibilityLiveRegion === 'polite').map((n) => texts(n).join(''));
    expect(live).toEqual(['Translating on the PC']);
    expect(joined(root)).toContain('PC: 12 / 56');
    for (const [reason, line] of [
      ['off', 'Turn on the AI in Onigi Reader'],
      ['ollama', 'Open Ollama on the PC'],
      ['setup', 'Set up the AI in Onigi Reader'],
      ['model', 'The PC has no AI model yet'],
      ['offline', 'The PC is offline'],
    ] as const) {
      await said({ state: 'blocked', reason });
      expect(texts(root)).toContain(line);
      expect(joined(root)).toContain('PC: waiting');
    }
    expect(buttons(root, 'Try again')).toHaveLength(0);
    await act(async () => link.handler.lost());
    expect(texts(root)).toContain('Waiting for the PC');
  });

  it.each([
    ['lyrics', 'The PC has other lyrics for this song'],
    ['no-english', 'The AI gave no usable English'],
    ['stopped', 'Stopped on the PC'],
    ['storage', 'The PC’s storage is full'],
    ['failed', 'The PC couldn’t translate it'],
  ] as const)('says a failure (%s) in amber, with Try again', async (reason, line) => {
    const root = await openSheet();
    await press(root, 'Translate on the PC');
    await said({ state: 'failed', reason });
    const [status] = all(root, (n) => n.type === 'Text' && texts(n).join('') === line);
    expect(JSON.stringify(status.props.style)).toContain(Colors.light.amberText);
    expect(joined(root)).toContain('PC: not done');
    await press(root, 'Try again');
    expect(texts(root)).toContain('Waiting for the PC');
    await press(root, 'Cancel');
    expect(table.rows.size).toBe(0);
  });

  it('shows the English by itself when it arrives, in the sheet and on the row', async () => {
    const root = await openSheet();
    await press(root, 'Translate on the PC');
    pc.importSongHints.mockImplementation(async () => {
      pc.getSongHints.mockResolvedValue({ count: 1 });
      pc.songsWithHints.mockResolvedValue(new Set([1]));
      return { status: 'ok', lines: 1 };
    });
    const text = writeHintFile('lrclib:10', rawSongLines(LRC).texts, PROFILE, [{ index: 0, english: 'PC moon' }])!;
    await fromPc({ op: 'file', source: 'lrclib:10', song: 'a'.repeat(64), text });
    expect(joined(root)).toContain('Onigi Reader ✦ · 1 line');
    expect(texts(root)).toContain('Remove PC English');
    expect(joined(root)).toContain('EN');
    expect(joined(root)).not.toContain('PC: waiting');
    expect(haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it('the row says it is waiting; English arriving with the sheet shut makes no haptic', async () => {
    table.rows.set(1, { songId: 1, source: 'lrclib:10', song: 'a'.repeat(64), askedAt: '', problem: null });
    const root = await mount();
    expect(joined(root)).toContain('PC: waiting');
    pc.importSongHints.mockImplementation(async () => {
      pc.songsWithHints.mockResolvedValue(new Set([1]));
      return { status: 'ok', lines: 1 };
    });
    await fromPc({ op: 'file', source: 'lrclib:10', song: 'a'.repeat(64), text: writeHintFile('lrclib:10', rawSongLines(LRC).texts, PROFILE, [{ index: 0, english: 'PC moon' }])! });
    expect(joined(root)).toContain('EN');
    expect(haptics.notificationAsync).not.toHaveBeenCalled();
  });
});
