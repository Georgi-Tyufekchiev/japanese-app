import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import VideoTestScreen from '@/app/video-test';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-clipboard', () => ({ getStringAsync: jest.fn() }));

const injectJavaScript = (globalThis as unknown as { __webViewInject: jest.Mock }).__webViewInject;
const Clipboard = jest.requireMock('expo-clipboard') as { getStringAsync: jest.Mock };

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
});

describe('Video test screen', () => {
  it('shows no player until there is a link', async () => {
    const root = await mount();
    expect(all(root, (n) => n.type === 'WebView')).toHaveLength(0);
    expect(texts(root)).toEqual(expect.arrayContaining(['No video', 'State', 'Time', 'Duration', 'Last error']));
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
    expect(web().props.source.baseUrl).toBe('https://www.youtube.com');

    const [nocookie] = all(root, (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === 'Nocookie');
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
    await send({ t: 'time', ms: 20000 });
    await send({ t: 'state', s: 1 });
    await send({ t: 'duration', sec: 200 });
    await send({ t: 'error', code: 153 });
    expect(texts(root)).toEqual(expect.arrayContaining(['playing', '20,000 ms', '200 s', '153']));

    injectJavaScript.mockClear();
    await press(root, '+10 s');
    await press(root, '−10 s');
    expect(injectJavaScript.mock.calls.map((c) => c[0])).toEqual([
      'window.kp&&window.kp.seek(30);true;',
      'window.kp&&window.kp.seek(10);true;',
    ]);
  });
});
