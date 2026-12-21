import { act, createRef } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { YouTubePlayer, type YouTubePlayerHandle } from '../YouTubePlayer';

// The manual mock in __mocks__/react-native-webview.js.
const injectJavaScript = (globalThis as unknown as { __webViewInject: jest.Mock }).__webViewInject;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = 'dQw4w9WgXcQ';

function find(root: { container: TestInstance }, type: string): TestInstance {
  const found = root.container.queryAll((n) => n.type === type, { includeSelf: true });
  if (found.length === 0) throw new Error(`no ${type} rendered`);
  return found[0];
}

async function mount(element: React.ReactElement) {
  const root = createRoot();
  await act(async () => {
    root.render(element);
  });
  return root;
}

beforeEach(() => injectJavaScript.mockClear());

describe('YouTubePlayer', () => {
  it('holds the web view with the playback settings and takes no touches', async () => {
    const root = await mount(<YouTubePlayer videoId={ID} />);
    const wrapper = find(root, 'View');
    expect(wrapper.props.pointerEvents).toBe('none');
    const web = find(root, 'WebView');
    expect(web.props).toMatchObject({
      javaScriptEnabled: true,
      allowsInlineMediaPlayback: true,
      mediaPlaybackRequiresUserAction: false,
      scrollEnabled: false,
      bounces: false,
      originWhitelist: ['*'],
      allowsFullscreenVideo: false,
    });
    expect(web.props.source.baseUrl).toBe('https://www.youtube.com');
    expect(web.props.source.html).toContain(ID);
  });

  it('gives each strategy its own base url', async () => {
    const local = await mount(<YouTubePlayer videoId={ID} strategy="html-local" />);
    expect(find(local, 'WebView').props.source.baseUrl).toBe('https://localhost');
    const nocookie = await mount(<YouTubePlayer videoId={ID} strategy="nocookie" />);
    const source = find(nocookie, 'WebView').props.source;
    expect(source.baseUrl).toBe('https://www.youtube-nocookie.com');
    expect(source.html).toContain('https://www.youtube-nocookie.com/iframe_api');
  });

  it('passes the page messages to the callbacks', async () => {
    const cb = { onReady: jest.fn(), onTime: jest.fn(), onState: jest.fn(), onError: jest.fn(), onDuration: jest.fn() };
    const root = await mount(<YouTubePlayer videoId={ID} {...cb} />);
    const web = find(root, 'WebView');
    const send = (o: object) => act(() => web.props.onMessage({ nativeEvent: { data: JSON.stringify(o) } }));
    await send({ t: 'ready' });
    await send({ t: 'time', ms: 4200 });
    await send({ t: 'state', s: 1 });
    await send({ t: 'error', code: 153 });
    await send({ t: 'duration', sec: 180 });
    await act(() => web.props.onMessage({ nativeEvent: { data: 'junk' } }));
    expect(cb.onReady).toHaveBeenCalledTimes(1);
    expect(cb.onTime).toHaveBeenCalledWith(4200);
    expect(cb.onState).toHaveBeenCalledWith('playing');
    expect(cb.onError).toHaveBeenCalledWith(153);
    expect(cb.onDuration).toHaveBeenCalledWith(180);
    await act(() => web.props.onError());
    expect(cb.onError).toHaveBeenLastCalledWith(-2);
  });

  it('holds commands until the page has loaded, then injects them', async () => {
    const ref = createRef<YouTubePlayerHandle>();
    const root = await mount(<YouTubePlayer ref={ref} videoId={ID} />);
    ref.current!.play();
    expect(injectJavaScript).not.toHaveBeenCalled();
    await act(() => find(root, 'WebView').props.onLoadEnd());
    expect(injectJavaScript).toHaveBeenCalledWith('window.kp&&window.kp.play();true;');
    ref.current!.seek(12);
    ref.current!.setVolume(30);
    ref.current!.cue(ID, 5);
    expect(injectJavaScript.mock.calls.map((c) => c[0])).toEqual([
      'window.kp&&window.kp.play();true;',
      'window.kp&&window.kp.seek(12);true;',
      'window.kp&&window.kp.setVolume(30);true;',
      `window.kp&&window.kp.cue("${ID}",5);true;`,
    ]);
  });
});
