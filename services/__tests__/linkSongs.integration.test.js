/**
 * Songs' English over the home link (services/link.ts + services/songRequests.ts): a stood-in native module and reader, the
 * real tables. Invented lines only. Against the built dict.db; skipped until `npm run db:build`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../db/__testSupport__/nodeDatabase');

let mockDb;
let mockSettings;
let mockNative;
const mockFiles = new Map();
jest.mock('../db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo', () => ({
  requireOptionalNativeModule: () => ({
    linkStart: async () => undefined,
    linkStop: async () => undefined,
    linkSend: async (path, id) => mockNative.send(path, id),
    linkClose: (id) => mockNative.closed.push(id),
    linkAddresses: () => ['192.168.1.20'],
    addListener: (event, listener) => {
      mockNative.listeners[event] = listener;
      return { remove: () => undefined };
    },
  }),
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: class {
    constructor(first, name) {
      this.uri = name ? `${first}/${name}` : first;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    create() {}
    writeSync(data) {
      mockFiles.set(this.uri, data);
    }
    async bytes() {
      return mockFiles.get(this.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
  },
}));
jest.mock('react-native', () => ({
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  Platform: { OS: 'ios', isPad: false },
}));
jest.mock('../db', () => ({
  createUserDataSnapshot: jest.fn(async () => ({})),
  mergeAndApply: jest.fn(async () => ({})),
  readSettingObject: jest.fn(async () => mockSettings),
  writeSettingObject: jest.fn(async (_key, value) => {
    mockSettings = value;
  }),
}));
jest.mock('../db/syncCompat', () => ({ ...jest.requireActual('../db/syncCompat'), parseLinkSnapshot: () => ({}) }));
jest.mock('../safetyCopies', () => ({ saveSafetyCopy: jest.fn() }));
jest.mock('../widget', () => ({ refreshWidgets: jest.fn() }));
jest.mock('../../store/dataRevision', () => ({ notifyDataChanged: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

const LRC = '[00:01.00]月が出た\n[00:06.00]海へ行こう';
const PROFILE = { digest: 'a'.repeat(64), model: 'invented-model:26b', template: 'b'.repeat(64), ollama: '0.12.0', prompt: 'c'.repeat(64), schema: 'd'.repeat(64), options: { temperature: 0 } };
const settle = async () => {
  for (let i = 0; i < 40; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

describeIfBuilt('songs over the link', () => {
  let link;
  let service;
  let requests;
  let songs;
  let hints;
  let translations;
  let wire;
  let songId;
  let key;
  let dictionary;
  /** Frames the phone sent, read. */
  let sent;
  let frames = 0;

  const wants = () => sent.filter((m) => m.type === 'songs').map((m) => m.songs.songs);
  const status = () => link.useLinkStore.getState().status;
  const asked = () => service.useSongRequests.getState().songs.get(songId);
  const problem = async () => (await requests.listSongRequests()).find((r) => r.songId === songId)?.problem;

  const open = async (id) => {
    mockNative.listeners.onLinkConnection({ id, state: 'open', address: '192.168.1.9' });
    await settle();
  };
  const drop = async (id) => {
    mockNative.listeners.onLinkConnection({ id, state: 'closed', address: '192.168.1.9' });
    await settle();
  };
  const reader = async (id, message, takes = true) => {
    const { encodeLinkMessage, localCompat } = require('../db/syncCompat');
    const { encodeFrame } = require('../../utils/link');
    const compat = { ...localCompat(dictionary), songs: takes ? 1 : undefined };
    const path = `/in-${(frames += 1)}`;
    mockFiles.set(`file://${path}`, encodeFrame(encodeLinkMessage({ device: 'Onigi Reader', compat, ...message })));
    mockNative.listeners.onLinkFrame({ id, path });
    await settle();
  };
  const sync = (id, takes) => reader(id, { type: 'snapshot', snapshot: {} }, takes);
  const fromPc = (songsMessage, id = 'pc') => reader(id, { type: 'songs', songs: songsMessage });
  const progress = (over) => fromPc({ op: 'state', songs: [{ source: 'lrclib:4242', song: key, state: 'running', done: 1, total: 2, reason: null, ...over }] });
  const file = (lrc = LRC, source = 'lrclib:4242') => {
    const { writeHintFile } = require('../../utils/songHints');
    const { rawSongLines } = require('../../utils/songLines');
    return writeHintFile(source, rawSongLines(lrc).texts, PROFILE, [{ index: 0, english: 'PC moon' }]);
  };
  const sendFile = (text) => fromPc({ op: 'file', source: 'lrclib:4242', song: key, text });

  beforeEach(async () => {
    jest.resetModules();
    mockDb = createNodeDatabase();
    mockSettings = { linkEnabled: true };
    mockFiles.clear();
    sent = [];
    const { decodeFrame } = require('../../utils/link');
    mockNative = {
      listeners: {},
      closed: [],
      send: (path) => sent.push(JSON.parse(decodeFrame(mockFiles.get(`file://${path}`)))),
    };
    dictionary = require('../../assets/dict-version.json').version;
    link = require('../link');
    service = require('../songRequests');
    requests = require('../db/songRequests');
    songs = require('../db/songs');
    hints = require('../db/songHints');
    translations = require('../db/songTranslations');
    wire = require('../../utils/songWire');
    songId = await songs.addSong({ lrclibId: 4242, artist: 'Test Band', title: 'Blue Moon Road', durationSec: 20, synced: true, lrc: LRC });
    const { songKey } = require('../../utils/songHints');
    const { rawSongLines } = require('../../utils/songLines');
    key = songKey('lrclib:4242', rawSongLines(LRC).texts);
    await link.startLink();
  });

  const connect = async () => {
    await open('pc');
    await sync('pc');
  };

  it('never sends a songs message to a reader that did not say it takes them', async () => {
    await service.askPc(songId);
    await open('old');
    await sync('old', false);
    await service.cancelAsk(songId);
    await service.askPc(songId);
    await settle();
    expect(sent.map((m) => m.type)).toEqual(['merged']);
    expect(asked().state).toBe('waiting');
  });

  it('says what it wants only after a sync has finished, not after a failed one', async () => {
    await service.askPc(songId);
    const db = require('../db');
    db.mergeAndApply.mockRejectedValueOnce(new Error('no room'));
    await open('pc');
    expect(sent).toEqual([]);
    await sync('pc');
    expect(sent).toEqual([]);
    expect(status()).toBe('error');
    await sync('pc');
    expect(sent.map((m) => m.type)).toEqual(['merged', 'songs']);
    expect(wants()).toEqual([[{ source: 'lrclib:4242', song: key }]]);
    // a later sync on the same connection says nothing again
    await sync('pc');
    expect(wants()).toHaveLength(1);
  });

  it('with nothing asked says so once synced; then every change, and an empty list after the last one went', async () => {
    await connect();
    expect(wants()).toEqual([[]]);
    await service.askPc(songId);
    await settle();
    await service.cancelAsk(songId);
    await settle();
    expect(wants()).toEqual([[], [{ source: 'lrclib:4242', song: key }], []]);
    expect(asked()).toBeUndefined();
  });

  it('a cancel while away is said on the next connection; a removed song too', async () => {
    await service.askPc(songId);
    await connect();
    await drop('pc');
    await service.cancelAsk(songId);
    const before = wants().length;
    await open('pc2');
    await sync('pc2');
    expect(wants().slice(before)).toEqual([[]]);
    await service.askPc(songId);
    await settle();
    await songs.deleteSong(songId);
    await service.loadSongRequests();
    await settle();
    expect(wants().at(-1)).toEqual([]);
  });

  it('turns the link on when asked with it off', async () => {
    await link.setLinkEnabled(false);
    expect(status()).toBe('off');
    expect(await service.askPc(songId)).toBe('ok');
    expect(mockSettings.linkEnabled).toBe(true);
    expect(status()).toBe('listening');
  });

  it('follows where the PC is, ignores songs not asked, and waits again once it is gone', async () => {
    await service.askPc(songId);
    await connect();
    await fromPc({ op: 'state', songs: [{ source: 'lrclib:7', song: 'e'.repeat(64), state: 'failed', done: 0, total: 0, reason: 'failed' }] });
    expect(asked().state).toBe('waiting');
    await progress({});
    expect(asked()).toEqual({ state: 'running', done: 1, total: 2, reason: null });
    await progress({ state: 'blocked', reason: 'ollama' });
    expect(asked()).toMatchObject({ state: 'blocked', reason: 'ollama' });
    await drop('pc');
    expect(asked()).toEqual({ state: 'waiting', done: 0, total: 0, reason: null });
  });

  it('keeps a failure and stops wanting the song until asked again', async () => {
    await service.askPc(songId);
    await connect();
    await progress({ state: 'failed', reason: 'no-english' });
    expect(await problem()).toBe('no-english');
    expect(asked()).toMatchObject({ state: 'failed', reason: 'no-english' });
    await service.askPc(songId);
    await settle();
    expect(asked().state).toBe('waiting');
    // Try again follows a list without the song, so the PC has forgotten the failure.
    const one = [{ source: 'lrclib:4242', song: key }];
    expect(wants()).toEqual([one, [], one]);
  });

  it('ignores a broken songs message, keeping the connection and the status', async () => {
    await service.askPc(songId);
    await connect();
    for (const broken of [undefined, 'x', { op: 'file', source: 'lrclib:4242', song: key }, { op: 'want', songs: [] }, { op: 'state', songs: 'x' }]) await fromPc(broken);
    expect(mockNative.closed).toEqual([]);
    expect(status()).toBe('connected');
    expect(asked().state).toBe('waiting');
  });

  it('stores a finished file, and the song leaves what is wanted', async () => {
    await service.askPc(songId);
    await connect();
    await sendFile(file());
    expect((await hints.getSongHints(songId)).lines).toEqual({ 0: 'PC moon' });
    expect(await requests.listSongRequests()).toEqual([]);
    expect(service.useSongRequests.getState()).toMatchObject({ version: 1, arrived: songId });
    expect(asked()).toBeUndefined();
    expect(wants().at(-1)).toEqual([]);
  });

  it('a human translation found meanwhile ends the request, and the PC hears it', async () => {
    await service.askPc(songId);
    await connect();
    expect(wants().at(-1)).toHaveLength(1);
    await translations.setSongTranslation({ songId, source: 'machine', lines: { 0: 'Moon' }, matched: 1, total: 2 });
    await service.loadSongRequests();
    expect(service.useSongRequests.getState().songs.size).toBe(1);
    await translations.setSongTranslation({ songId, source: 'paste', lines: { 0: 'Human moon' }, matched: 1, total: 2 });
    await service.loadSongRequests();
    expect(wants().at(-1)).toEqual([]);
    await sendFile(file());
    expect(await hints.getSongHints(songId)).toBeNull();
    expect(service.useSongRequests.getState().songs.size).toBe(0);
  });

  it('ignores a file for a song not asked', async () => {
    await connect();
    await sendFile(file());
    expect(await hints.getSongHints(songId)).toBeNull();
    expect(service.useSongRequests.getState().version).toBe(0);
  });

  it.each([
    ['cut short', () => file().slice(0, -20), 'failed'],
    ['of another record', () => file(LRC, 'lrclib:5'), 'failed'],
    ['for other lyrics', () => file('[00:01.00]風の歌'), 'lyrics'],
  ])('a file %s stores nothing and ends the request', async (_name, text, reason) => {
    await service.askPc(songId);
    await connect();
    await sendFile(text());
    expect(await hints.getSongHints(songId)).toBeNull();
    expect(await problem()).toBe(reason);
    expect(wants().at(-1)).toEqual([]);
  });

  it('a save that fails keeps the request, so the PC can send it again', async () => {
    await service.askPc(songId);
    await connect();
    const run = mockDb.runAsync;
    mockDb.runAsync = async (sql, ...params) => {
      if (sql.includes('INTO song_hints')) throw new Error('disk full');
      return run(sql, ...params);
    };
    await sendFile(file());
    expect(await problem()).toBeNull();
    expect(mockNative.closed).toEqual([]);
    expect(status()).toBe('connected');
    mockDb.runAsync = run;
    await sendFile(file());
    expect((await hints.getSongHints(songId)).count).toBe(1);
  });

  it('a want that cannot be sent costs neither the connection nor the status', async () => {
    await connect();
    mockNative.send = () => {
      throw new Error('gone');
    };
    await service.askPc(songId);
    await settle();
    expect(mockNative.closed).toEqual([]);
    expect(status()).toBe('connected');
  });
});
