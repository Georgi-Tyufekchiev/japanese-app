/**
 * The album list as the phone runs it: through the React Compiler (app.json `reactCompiler`), which Jest leaves out. A
 * tapped album once stayed shut there while every test passed: its open state was kept where the compiler does not look.
 */
import { act } from 'react';
import { Text } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import { forgetToggledAlbums, SongSections } from '@/components/songs/SongSections';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_t, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@/services/songStarter', () => ({ loadStarter: () => ({ version: 1, albums: [] }) }));
jest.mock('@/components/songs/SongSections', () => {
  const { transformFileSync } = jest.requireActual('@babel/core');
  const { code } = transformFileSync(`${process.cwd()}/components/songs/SongSections.tsx`, {
    babelrc: false,
    configFile: false,
    presets: ['babel-preset-expo'],
    caller: { name: 'metro', bundler: 'jest', platform: 'ios', supportsReactCompiler: true },
  });
  if (!code.includes('react/compiler-runtime')) throw new Error('SongSections was not compiled');
  const made = { exports: {} };
  new Function('require', 'module', 'exports', code)(require, made, made.exports);
  return made.exports;
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const songs = Array.from({ length: 14 }, (_, i) => ({ id: i + 1, lrclibId: 900 + i, title: `Song ${i + 1}`, artist: i < 7 ? 'Yuki' : 'Hana', videoId: null }));
const idOf = (song: (typeof songs)[number]) => song.id;
const renderSong = (song: (typeof songs)[number]) => <Text>{song.title}</Text>;

it('opens and closes a tapped album, with the one of the chosen song open from the start', async () => {
  forgetToggledAlbums();
  const root = createRoot();
  await act(async () => root.render(<SongSections songs={songs} idOf={idOf} renderSong={renderSong} openAt={1} />));
  const shown = (title: string) => root.container.queryAll((n: TestInstance) => String(n.type) === 'Text' && n.children.join('') === title).length > 0;
  const tap = async (name: string) => {
    const row = root.container.queryAll((n: TestInstance) => String(n.props.accessibilityLabel ?? '').startsWith(`${name}, `) && typeof n.props.onClick === 'function')[0];
    await act(async () => row.props.onClick({ stopPropagation() {}, nativeEvent: {} }));
  };
  expect([shown('Song 1'), shown('Song 8')]).toEqual([true, false]);
  await tap('Hana');
  expect([shown('Song 1'), shown('Song 8')]).toEqual([true, true]);
  await tap('Hana');
  expect(shown('Song 8')).toBe(false);
});
