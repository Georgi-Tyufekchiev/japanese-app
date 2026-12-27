import { patternCandidates } from '@/utils/guide';
import { stripRuby } from '@/utils/ruby';
import { filledAnswer, SAY_SENTENCES, SAY_WORKBOOK } from '@/utils/sayCues';
import { workbook } from '@/utils/workbook';

const byKey = new Map(workbook.map((e) => [e.key, e]));

describe('hand-picked cues', () => {
  it('names workbook items that exist, are one line, say what to say and match their pattern', () => {
    const wrong = Object.entries(SAY_WORKBOOK).flatMap(([pattern, keys]) =>
      keys.filter((key) => {
        const item = byKey.get(key);
        return !item || item.patternId !== pattern || item.prompt.includes('\n') || !item.instruction.startsWith('Say ');
      }),
    );
    expect(wrong).toEqual([]);
    expect(Object.values(SAY_WORKBOOK).flat()).toHaveLength(40);
  });

  it('gives the filled sentence with its furigana', () => {
    expect(filledAnswer(byKey.get('w:x-wo-cd')!)).toBe('うちでCDを聞[き]きます。');
    expect(filledAnswer(byKey.get('w:water')!)).toBe('水[みず]だけ飲[の]みました。');
    for (const key of Object.values(SAY_WORKBOOK).flat()) expect(stripRuby(filledAnswer(byKey.get(key)!))).not.toMatch(/[[\]{}|+=/×]/);
  });

  it('lists only practised patterns, without repeats', () => {
    const ids = new Set(patternCandidates(12).map((c) => c.id));
    expect([...Object.keys(SAY_SENTENCES), ...Object.keys(SAY_WORKBOOK)].filter((p) => !ids.has(p))).toEqual([]);
    for (const list of Object.values(SAY_SENTENCES)) expect(new Set(list).size).toBe(list.length);
  });
});
