import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import VideoTestScreen from '@/app/video-test';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-clipboard', () => ({ getStringAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('@/services/db/deviceState', () => ({ getVideoStrategy: jest.fn(), setVideoStrategy: jest.fn() }));

const injectJavaScript = (globalThis as unknown as { __webViewInject: jest.Mock }).__webViewInject;
const Clipboard = jest.requireMock('expo-clipboard') as { getStringAsync: jest.Mock };
const deviceState = jest.requireMock('@/services/db/deviceState') as Record<'getVideoStrategy' | 'setVideoStrategy', jest.Mock>;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = 'dQw4w9WgXcQ';
/** What a host View's onClick (the accessibility tap Pressable listens to) is given. */
const CLICK = { stopPropagation: () => undefined, nativeEvent: {} };

function all(root: { container: TestInstance }, pred: (n: TestInstance) => boolean) {
  return root.container.queryAll(pred, { includeSelf: true });
}
function texts(root: { container: TestInstance }): string[] {
  const out: string[] = [];
  const walk = (n: TestInstance | string) => {
    if (typeof n === 'string') out.push(n);
    else n.children.forEach(walk);
  };
  walk(root.container);
  return out;
}
function press(root: { container: TestInstance }, label: string) {
  const [button] = all(root, (n) => n.props.accessibilityRole === 'button' && texts({ container: n }).includes(label));
  if (!button) throw new Error(`no button ${label}`);
  return act(() => button.props.onClick(CLICK));
}

async function mount() {
  const root = createRoot();
  await act(async () => {
    root.render(<VideoTestScreen />);
  });
  return root;
}

beforeEach(() => {
  injectJavaScript.mockClear();
  Clipboard.getStringAsync.mockReset();
  deviceState.getVideoStrategy.mockReset().mockResolvedValue('html-local');
  deviceState.setVideoStrategy.mockReset().mockResolvedValue(undefined);
});

describe('Video test screen', () => {
  it('shows no player until there is a link', async () => {
    const root = await mount();
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(0);
    expect(texts(root)).toEqual(expect.arrayContaining(['No video', 'Ready', 'State', 'Time', 'Duration', 'Last error', 'Page']));
  });

  it('Paste fills the field, parses the id and starts the player', async () => {
    Clipboard.getStringAsync.mockResolvedValue(`  https://youtu.be/${ID}?si=x \n`);
    const root = await mount();
    await act(async () => {
      await press(root, 'Paste');
    });
    const [input] = all(root, (n) => n.type === 'TextInput');
    expect(input.props.value).toBe(`https://youtu.be/${ID}?si=x`);
    expect(texts(root)).toContain(ID);
    const [web] = all(root, (n) => n.type === 'WebView');
    expect(web.props.source.html).toContain(ID);
  });

  it('says so for a link that is not YouTube', async () => {
    const root = await mount();
    const [input] = all(root, (n) => n.type === 'TextInput');
    await act(() => input.props.onChangeText('https://example.com/x'));
    expect(texts(root)).toContain('Not a YouTube link');
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(0);
  });

  it('switches strategy, drives the player and shows the readout', async () => {
    const root = await mount();
    const [input] = all(root, (n) => n.type === 'TextInput');
    await act(() => input.props.onChangeText(ID));
    const web = () => all(root, (n) => n.type === 'WebView')[0];
    expect(web().props.source.baseUrl).toBe('https://localhost'); // the default: what plays on this phone
    const [youtube] = all(root, (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === 'html-youtube');
    await act(() => youtube.props.onClick(CLICK));
    expect(web().props.source.baseUrl).toBe('https://www.youtube.com');

    const [nocookie] = all(root, (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === 'nocookie');
    await act(() => nocookie.props.onClick(CLICK));
    expect(web().props.source.baseUrl).toBe('https://www.youtube-nocookie.com');

    await act(() => web().props.onLoadEnd());
    await press(root, 'Play');
    await press(root, 'Mute');
    expect(injectJavaScript.mock.calls.map((c) => c[0])).toEqual([
      'window.kp&&window.kp.play();true;',
      'window.kp&&window.kp.mute();true;',
    ]);
    expect(texts(root)).toContain('Unmute');

    const send = (o: object) => act(() => web().props.onMessage({ nativeEvent: { data: JSON.stringify(o) } }));
    await send({ t: 'ready' });
    await send({ t: 'time', ms: 20000 });
    await send({ t: 'state', s: 1 });
    await send({ t: 'duration', sec: 200 });
    await send({ t: 'error', code: 153 });
    expect(texts(root)).toEqual(expect.arrayContaining(['playing', '20,000 ms', '200 s', '153']));
    expect(texts(root).some((t) => t.startsWith('yes, '))).toBe(true);

    injectJavaScript.mockClear();
    await press(root, '+10 s');
    await press(root, '−10 s');
    expect(injectJavaScript.mock.calls.map((c) => c[0])).toEqual([
      'window.kp&&window.kp.seek(30);true;',
      'window.kp&&window.kp.seek(10);true;',
    ]);
  });

  it('lists the new strategies after html-local, and hosted only when it has an address', async () => {
    const root = await mount();
    const radios = all(root, (n) => n.props.accessibilityRole === 'radio').map((n) => n.props.accessibilityLabel);
    expect(radios[0]).toBe('html-local');
    expect(radios).toEqual(expect.arrayContaining(['app-referer', 'html-app', 'html-youtube', 'nocookie', 'embed-top', 'watch-mobile']));
    expect(radios).not.toContain('hosted');
  });

  it('shows the page of a top-level strategy and its error text', async () => {
    const root = await mount();
    const [input] = all(root, (n) => n.type === 'TextInput');
    await act(() => input.props.onChangeText(ID));
    const [top] = all(root, (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === 'embed-top');
    await act(() => top.props.onClick(CLICK));
    const web = () => all(root, (n) => n.type === 'WebView')[0];
    expect(web().props.source.uri).toContain(`https://www.youtube.com/embed/${ID}`);
    await act(() => web().props.onNavigationStateChange({ url: 'https://consent.youtube.com/m' }));
    await act(async () => web().props.onMessage({ nativeEvent: { data: JSON.stringify({ t: 'error', code: -1, text: 'consent page: Before you continue' }) } }));
    expect(texts(root)).toEqual(expect.arrayContaining(['https://consent.youtube.com/m', '-1 consent page: Before you continue']));
  });

  it('Use this one stores the chosen strategy and says which one Reels and the gap game use', async () => {
    const root = await mount();
    expect(texts(root)).toContain('Reels and the gap game use: html-local');
    const [embedTop] = all(root, (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === 'embed-top');
    await act(() => embedTop.props.onClick(CLICK));
    await act(async () => {
      await press(root, 'Use this one');
    });
    expect(deviceState.setVideoStrategy).toHaveBeenCalledWith('embed-top');
    expect(texts(root)).toContain('Reels and the gap game use: embed-top');
  });

  it('Try all runs each strategy for 8 s and lists what each did', async () => {
    jest.useFakeTimers();
    try {
      const root = await mount();
      const [input] = all(root, (n) => n.type === 'TextInput');
      await act(() => input.props.onChangeText(ID));
      await press(root, 'Try all');
      const web = () => all(root, (n) => n.type === 'WebView')[0];
      const radios = all(root, (n) => n.props.accessibilityRole === 'radio').length;
      expect(web().props.source.baseUrl).toBe('https://localhost'); // the first of the list
      await act(() => web().props.onLoadEnd());
      expect(injectJavaScript.mock.calls.map((c) => c[0])).toEqual(
        expect.arrayContaining(['window.kp&&window.kp.seek(30);true;', 'window.kp&&window.kp.play();true;']),
      );
      const send = (o: object) => act(async () => web().props.onMessage({ nativeEvent: { data: JSON.stringify(o) } }));
      await send({ t: 'ready' });
      await send({ t: 'time', ms: 30000 });
      await send({ t: 'time', ms: 36000 });
      await act(async () => {
        jest.advanceTimersByTime(8000);
      });
      // the second (app-referer) fails
      expect(web().props.source.headers).toEqual({ Referer: 'https://com.personal.kanjiapp/' });
      await send({ t: 'error', code: 153 });
      await act(async () => {
        jest.advanceTimersByTime(8000);
      });
      expect(texts(root)).toEqual(
        expect.arrayContaining(['html-local: plays ✓ (time moved 30→36 s)', 'app-referer: error 153']),
      );
      for (let i = 2; i < radios; i++) {
        await act(async () => {
          jest.advanceTimersByTime(8000);
        });
      }
      const lines = texts(root).filter((t) => /^[a-z-]+: /.test(t));
      expect(lines).toHaveLength(radios);
      expect(lines[radios - 1]).toBe('watch-mobile: no ready');
    } finally {
      jest.useRealTimers();
    }
  });
});
