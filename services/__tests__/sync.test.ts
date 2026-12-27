import type { BackupSnapshot } from '../db';
import { applyIncoming, configureSync, holdSync, syncAfterSessions, syncNow, useSyncStore, type IncomingSync } from '../sync';

// The protocol around the merge (services/sync.ts), with the native module, the merge and the database stood in for.

jest.mock('expo', () => {
  const native = {
    start: jest.fn(),
    stop: jest.fn(),
    connected: jest.fn(),
    send: jest.fn(),
    addListener: jest.fn(() => ({ remove: () => undefined })),
  };
  return { native, requireOptionalNativeModule: () => native };
});
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache', document: 'document' },
  File: class {
    uri = 'file:///sync.json';
    exists = false;
    create() {}
    writeSync() {}
  },
}));
jest.mock('react-native', () => ({
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  Platform: { OS: 'ios', isPad: false },
}));
jest.mock('../db', () => ({
  createUserDataSnapshot: jest.fn(),
  mergeAndApply: jest.fn(),
  readSettingObject: jest.fn(),
  writeSettingObject: jest.fn(),
}));
jest.mock('../safetyCopies', () => ({ saveSafetyCopy: jest.fn() }));
jest.mock('../widget', () => ({ refreshWidgets: jest.fn() }));
jest.mock('../../store/storedSettings', () => ({ announceStoredSettingsChanged: jest.fn(async () => undefined) }));
jest.mock('../../store/dataRevision', () => ({ notifyDataChanged: jest.fn() }));

const { native } = jest.requireMock('expo') as { native: Record<'connected' | 'send', jest.Mock> };
const db = jest.requireMock('../db') as Record<'createUserDataSnapshot' | 'mergeAndApply' | 'readSettingObject' | 'writeSettingObject', jest.Mock>;
const { notifyDataChanged } = jest.requireMock('../../store/dataRevision') as { notifyDataChanged: jest.Mock };

const { announceStoredSettingsChanged: announced } = jest.requireMock('../../store/storedSettings') as { announceStoredSettingsChanged: jest.Mock };

const mine = { exportedAt: 'mine' } as BackupSnapshot;
const theirs = { exportedAt: 'theirs' } as BackupSnapshot;
const merged = { exportedAt: 'merged' } as BackupSnapshot;

const incoming = (changes: Partial<IncomingSync> = {}): IncomingSync => ({
  source: 'ipad',
  type: 'snapshot',
  device: 'iPad',
  snapshot: theirs,
  reply: jest.fn(async () => undefined),
  ...changes,
});
const card = () => {
  const { status, message, settings } = useSyncStore.getState();
  return { status, message, lastSyncAt: settings?.lastSyncAt ?? null };
};
const settle = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

const sendAfterSession = jest.fn(async () => undefined);
syncAfterSessions(sendAfterSession);

let clock = Date.parse('2026-12-22T09:00:00Z');
beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'], now: (clock += 60_000) });
  let stored: Record<string, unknown> = {};
  db.readSettingObject.mockImplementation(async () => stored);
  db.writeSettingObject.mockImplementation(async (_key: string, value: Record<string, unknown>) => {
    stored = value;
  });
  db.createUserDataSnapshot.mockResolvedValue(mine);
  db.mergeAndApply.mockResolvedValue(merged);
  native.connected.mockReturnValue(['ipad']);
  native.send.mockResolvedValue(undefined);
  await configureSync({ enabled: true });
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

describe('an incoming sync', () => {
  it('stores the merge, replies with it and shows it', async () => {
    const sync = incoming({ done: jest.fn() });
    await applyIncoming(sync);
    expect(sync.reply).toHaveBeenCalledWith(merged);
    // Settings held in memory are to be read again, after the merge was stored.
    expect(announced).toHaveBeenCalledTimes(1);
    expect(announced.mock.invocationCallOrder[0]).toBeGreaterThan(db.mergeAndApply.mock.invocationCallOrder[0]);
    expect(notifyDataChanged).toHaveBeenCalledTimes(1);
    expect(sync.done).toHaveBeenCalledWith(null);
    expect(card()).toEqual({ status: 'connected', message: null, lastSyncAt: new Date(clock).toISOString() });
  });

  it('shows the merged data and looks for the device again when it left before the reply', async () => {
    const gone = new Error('That device is not connected.');
    const sync = incoming({
      reply: async () => {
        native.connected.mockReturnValue([]);
        throw gone;
      },
      done: jest.fn(),
    });
    await applyIncoming(sync);
    expect(notifyDataChanged).toHaveBeenCalledTimes(1);
    // `looking`, not `error`: the 30-second search runs only while looking.
    expect(card()).toEqual({ status: 'looking', message: null, lastSyncAt: null });
    expect(sync.done).toHaveBeenCalledWith(gone);
  });

  it('says why a reply failed while the device is still there', async () => {
    await applyIncoming(incoming({ reply: () => Promise.reject(new Error('Storage full')) }));
    expect(notifyDataChanged).toHaveBeenCalledTimes(1);
    expect(card()).toEqual({ status: 'connected', message: 'Storage full', lastSyncAt: null });
  });

  it('is an error, with nothing to show, when the merge itself fails', async () => {
    db.mergeAndApply.mockRejectedValue(new Error('Not merged'));
    const sync = incoming();
    await applyIncoming(sync);
    expect(sync.reply).not.toHaveBeenCalled();
    expect(notifyDataChanged).not.toHaveBeenCalled();
    expect(card()).toEqual({ status: 'error', message: 'Not merged', lastSyncAt: null });
  });
});

describe('a review session', () => {
  it('sends its reviews when it ends', () => {
    const release = holdSync();
    expect(sendAfterSession).not.toHaveBeenCalled();
    release();
    expect(sendAfterSession).toHaveBeenCalledTimes(1);
  });

  it.each(['merged', 'snapshot'] as const)('sends them after a waiting `%s` too, once that is applied', async (type) => {
    const release = holdSync();
    await applyIncoming(incoming({ type }));
    expect(card().status).toBe('waiting');
    expect(db.mergeAndApply).not.toHaveBeenCalled();
    release();
    expect(sendAfterSession).not.toHaveBeenCalled();
    await settle();
    expect(db.mergeAndApply).toHaveBeenCalledTimes(1);
    expect(sendAfterSession).toHaveBeenCalledTimes(1);
  });

  it('keeps waiting while another session is open', async () => {
    const first = holdSync();
    const second = holdSync();
    await applyIncoming(incoming({ type: 'merged' }));
    first();
    await settle();
    expect(db.mergeAndApply).not.toHaveBeenCalled();
    expect(sendAfterSession).not.toHaveBeenCalled();
    second();
    await settle();
    expect(sendAfterSession).toHaveBeenCalledTimes(1);
  });
});

describe('Sync now', () => {
  it('goes back to connected, with the reason, when the send fails, and can be tried again at once', async () => {
    native.send.mockRejectedValueOnce(new Error('Transfer refused'));
    await expect(syncNow()).rejects.toThrow('Transfer refused');
    expect(card()).toMatchObject({ status: 'connected', message: 'Transfer refused' });
    await syncNow();
    expect(native.send).toHaveBeenCalledTimes(2);
    expect(card()).toMatchObject({ status: 'connected', message: null });
  });

  it('looks for the device again when it left before the send', async () => {
    native.send.mockImplementationOnce(async () => {
      native.connected.mockReturnValue([]);
      throw new Error('That device is not connected.');
    });
    await expect(syncNow()).rejects.toThrow('not connected');
    expect(card()).toMatchObject({ status: 'looking', message: null });
  });

  it('does not stay on Syncing when this device’s data cannot be read', async () => {
    db.createUserDataSnapshot.mockRejectedValueOnce(new Error('disk I/O error'));
    await expect(syncNow()).rejects.toThrow('disk I/O error');
    expect(card()).toMatchObject({ status: 'connected', message: 'disk I/O error' });
  });

  it('sends one snapshot when two triggers fire together', async () => {
    await Promise.all([syncNow(), syncNow()]);
    expect(native.send).toHaveBeenCalledTimes(1);
  });
});
