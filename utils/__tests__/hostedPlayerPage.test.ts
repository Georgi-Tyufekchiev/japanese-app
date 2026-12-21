// The app's tsconfig has no Node types, so the Node modules come in through require and are typed here.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readFileSync } = require('node:fs') as { readFileSync(path: string, encoding: 'utf8'): string };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { join } = require('node:path') as { join(...parts: string[]): string };
declare const __dirname: string;

const page = readFileSync(join(__dirname, '..', '..', 'player', 'index.html'), 'utf8').replace(/\r\n/g, '\n');

describe('player/index.html (the hosted strategy\'s page)', () => {
  it('reads the id, start and volume from the address and uses its own origin', () => {
    expect(page).toContain("q.get('v')");
    expect(page).toContain("q.get('start')");
    expect(page).toContain("q.get('vol')");
    expect(page).toContain('origin: location.origin');
  });

  it('speaks the same bridge as the other pages', () => {
    for (const part of ['window.kp', 'cue:', 'load:', 'seek:', 'play:', 'pause:', 'mute:', 'unmute:', 'setVolume:', 'volume:']) {
      expect(page).toContain(part);
    }
    for (const t of ["t: 'ready'", "t: 'time'", "t: 'state'", "t: 'error'", "t: 'duration'"]) expect(page).toContain(t);
    expect(page).toContain('ReactNativeWebView.postMessage');
    expect(page).toContain("code: -2, text: 'no ready'");
  });
});
