import { chooseEngine, levelFromDb } from '../voice';

describe('chooseEngine', () => {
  it('takes SFSpeechRecognizer where it has on-device Japanese, else SpeechTranscriber', () => {
    expect(chooseEngine(true)).toBe('legacy');
    expect(chooseEngine(false)).toBe('transcriber');
    expect(chooseEngine(null)).toBe('transcriber');
  });
});

describe('levelFromDb', () => {
  it('maps the microphone from a quiet room to a clear voice', () => {
    expect(levelFromDb(-80)).toBe(0);
    expect(levelFromDb(-35)).toBeCloseTo(0.5);
    expect(levelFromDb(-5)).toBe(1);
    expect(levelFromDb(Number.NaN)).toBe(0);
  });
});
