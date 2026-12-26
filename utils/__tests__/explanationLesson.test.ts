import type { LineExplanation } from '../explain';
import { lessonHelp } from '../explanationLesson';

const old: LineExplanation = {
  key: 'test', text: '何してる？', body: ['What are you doing?'], unsure: false,
  compare: [], remember: '', model: 'test', createdAt: '2026-01-01T00:00:00Z',
};
const form = (patternId: string, text: string) => ({ tags: [{ patternId, text, says: '' }] });
const short = form('te-iru', 'てる');
const example = { japanese: '本を読んでいる。', says: 'I am reading a book.' };

it('recognises a contraction only from the actual form tag and uses offline course ruby', () => {
  const help = lessonHelp(old, [short], []);
  expect(help.usage).toContain('Casual contraction');
  expect(help.practice?.japanese).toBe('雨が降っています。');
  expect(help.lessonRuby).toContain('雨[あめ]');
  expect(lessonHelp(old, [form('other', 'てる')], [])).toEqual({});
  expect(lessonHelp(old, [short, form('tai', 'たい')], []).practice).toBeUndefined();
  expect(lessonHelp({ ...old, usage: 'poetic' }, [short], []).usage).toContain('Poetic');
});

it('prefers a new example and can reuse an existing example follow-up offline', () => {
  expect(lessonHelp({ ...old, example }, [short], []).practice).toBe(example);
  expect(lessonHelp(old, [], [{ ...old, kind: 'example', about: '', lines: [example] }]).practice).toBe(example);
  expect(lessonHelp({ ...old, example: { ...example, japanese: old.text } }, [], [])).toEqual({});
  expect(lessonHelp({ ...old, example: { ...example, says: 'Say 本を読んでいる' } }, [], [])).toEqual({});
});

it('does not present an uncertain or suspect reading as a practice model', () => {
  expect(lessonHelp({ ...old, unsure: true, usage: 'everyday', example }, [short], [])).toEqual({});
  const warning = lessonHelp({ ...old, usage: 'transcription', example }, [short], []);
  expect(warning.usage).toContain('Possible transcription error');
  expect(warning.practice).toBeUndefined();
});

it('skips answers already visible in a rewrite, comparison or explanation and tries a fresh cue', () => {
  const shown = { ...example, japanese: '本を 読んでいる' };
  const alternative = { japanese: '風が吹いている。', says: 'The wind is blowing.' };
  for (const fields of [{ natural: shown }, { compare: [shown, example] }, { body: ['For example, 本を読んでいる.'] }]) {
    const line = { ...old, ...fields, example };
    expect(lessonHelp(line, [], []).practice).toBeUndefined();
    expect(lessonHelp(line, [], [{ ...old, kind: 'example', about: '', lines: [alternative] }]).practice).toBe(alternative);
  }
});
