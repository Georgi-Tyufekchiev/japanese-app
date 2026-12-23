import type { LineBlock } from '../lineBreakdown';
import { CUE_SHOWS, cueDone, cueShown, NO_CUES_YET, parseCues, pickCue, plainEnding, type CueState } from '../reelsCues';

const ENDING = { name: '〜たい', meaning: 'I want to …' };
const line = (over: Partial<{ hasWord: boolean; hasNew: boolean; ending: typeof ENDING | null }> = {}) => {
  const { hasWord = true, hasNew = true, ending = ENDING } = over;
  return { hasWord, hasNew, ending: () => ending };
};
const kind = (state: CueState, over?: Parameters<typeof line>[0]) => pickCue(state, line(over))?.kind ?? null;

describe('the first-time cues', () => {
  it('come one after another, each once the one before is done', () => {
    let state = NO_CUES_YET;
    const seen: (string | null)[] = [];
    for (let n = 0; n < 5; n += 1) {
      const cue = pickCue(state, line());
      seen.push(cue?.kind ?? null);
      if (cue) state = cueDone(state, cue.kind);
    }
    expect(seen).toEqual(['tap', 'save', 'breakdown', 'replay', null]);
  });

  it('are given up after a few cards', () => {
    let state = NO_CUES_YET;
    for (let n = 0; n < CUE_SHOWS; n += 1) {
      expect(kind(state)).toBe('tap');
      state = cueShown(state, 'tap');
    }
    expect(kind(state)).toBe('save');
    expect(cueShown(state, 'tap')).toBe(state);
  });

  it('only say what this line can do', () => {
    expect(kind(NO_CUES_YET, { hasWord: false })).toBeNull();
    const tapped = cueDone(NO_CUES_YET, 'tap');
    expect(kind(tapped, { hasNew: false })).toBe('breakdown');
    expect(kind(tapped, { hasNew: false, ending: null })).toBe('replay');
    expect(pickCue(cueDone(tapped, 'save'), line())).toEqual({ kind: 'breakdown', ending: ENDING });
  });

  it('start at the ending for someone who has used Reels before, and survive a broken value', () => {
    expect(kind(parseCues(null, true))).toBe('breakdown');
    expect(kind(parseCues(null, true), { ending: null })).toBeNull();
    expect(parseCues(null, false)).toEqual(NO_CUES_YET);
    for (const broken of ['', 'x', 'null', '[]', '{"tap":"3"}']) expect(parseCues(broken, false)).toEqual(NO_CUES_YET);
    expect(parseCues('{"tap":9,"save":-1,"breakdown":1,"replay":2}', false)).toEqual({ tap: 3, save: 0, breakdown: 1, replay: 2 });
  });
});

describe('the ending a cue shows', () => {
  const block = (text: string, rows: [text: string, meaning: string, patternId: string | null, isNew?: boolean][], english = 'want to see'): LineBlock => ({
    parts: [{ text, reading: null }],
    text,
    english: english ? [{ text: english }] : [],
    link: null,
    rows: rows.map(([name, meaning, patternId, isNew = false]) => ({ text: name, meaning, patternId, isNew })),
    to: null,
  });
  const TAI: [string, string, string] = ['〜たい', 'I want to …', 'tai'];
  const NAI: [string, string, string] = ['ない', 'doesn’t', 'nai-ta'];

  it('is the first plain one', () => {
    expect(plainEnding([block('空に', []), block('会いたい', [TAI]), block('見ない', [NAI], "don't see")])).toEqual(ENDING);
    expect(plainEnding([block('見ない', [NAI], "don't see")])?.name).toBe('ない');
    expect(plainEnding([block('降ってる', [['〜ている', 'is …ing / has …', 'te-iru']], 'is falling')])?.name).toBe('〜ている');
  });

  it('is left alone when it is not the whole story, not seen, new, or the phrase has no English', () => {
    expect(plainEnding([block('譲れない', [['Potential form', 'can …', 'potential'], NAI], "can't yield")])).toBeNull();
    expect(plainEnding([block('会いたくて', [TAI])])).toBeNull();
    expect(plainEnding([block('会いたい', [['〜たい', 'I want to …', 'tai', true]])])).toBeNull();
    expect(plainEnding([block('会いたい', [TAI], '')])).toBeNull();
    // the ending's meaning is not what this word says with it
    expect(plainEnding([block('似てる', [['〜ている', 'is …ing / has …', 'te-iru']], 'resemble')])).toBeNull();
    expect(plainEnding([block('寒くない', [NAI], "isn't cold")])).toBeNull();
    expect(plainEnding([block('繋いで', [['〜て', 'links actions in order', 'te-form']])])).toBeNull();
  });
});
