import type { Word } from '@/types/kanji';
import { TATTE } from '@/utils/deinflect';
import { GRAMMAR_BY_TEXT } from '@/utils/grammar';
import { continuesAfter, joinLines, MAX_GAP_MS, sentenceRange } from '@/utils/lineJoin';
import type { Piece } from '@/utils/sentence';

const word = (text: string, steps: string[] = [], conjugation: string | null = null): Piece => ({
  kind: 'word',
  text,
  start: 0,
  match: { word: { id: 1, word: text, reading: text, conjugation } as unknown as Word, steps },
  furigana: [],
  alternatives: [],
});
const grammar = (text: string): Piece => ({ kind: 'grammar', text, start: 0, grammar: GRAMMAR_BY_TEXT.get(text)!, furigana: [] });
const mark = (text: string): Piece => ({ kind: 'punctuation', text, start: 0 });
const unknown = (text: string): Piece => ({ kind: 'unknown', text, start: 0, furigana: [] });

describe('continuesAfter', () => {
  it('reads open forms as unfinished', () => {
    expect(continuesAfter([word('夜'), grammar('を'), word('越えて', ['て-form'], 'v1')])).toBe(true);
    expect(continuesAfter([word('食べ', ['ます-stem'], 'v1')])).toBe(true);
    expect(continuesAfter([word('食べたり', ['たり: things like …ing'], 'v1')])).toBe(true);
    expect(continuesAfter([word('帰ったら', ['たら: if / when'], 'v5r')])).toBe(true);
    expect(continuesAfter([word('行けば', ['ば: if'], 'v5k-s')])).toBe(true);
    expect(continuesAfter([word('泣いたって', [TATTE], 'v5k')])).toBe(true);
    expect(continuesAfter([word('静かで', ['で: … and'], 'adj-na')])).toBe(true);
    expect(continuesAfter([word('雨'), grammar('なら')])).toBe(true);
  });

  it('reads case and linking particles, a comma and some conjunctions as unfinished', () => {
    expect(continuesAfter([word('君'), grammar('が')])).toBe(true);
    expect(continuesAfter([word('僕'), grammar('は')])).toBe(true);
    expect(continuesAfter([word('学校'), grammar('に')])).toBe(true);
    expect(continuesAfter([word('雨'), grammar('だ'), grammar('ので')])).toBe(true);
    expect(continuesAfter([word('昨日'), mark('、')])).toBe(true);
    expect(continuesAfter([grammar('そして')])).toBe(true);
  });

  it('never reads a mark, a final particle or a plain form as unfinished', () => {
    expect(continuesAfter([word('越えて', ['て-form'], 'v1'), mark('。')])).toBe(false);
    expect(continuesAfter([word('行く', [], 'v5k-s'), mark('？')])).toBe(false);
    expect(continuesAfter([word('行く', [], 'v5k-s'), mark('！')])).toBe(false);
    expect(continuesAfter([word('行く', [], 'v5k-s'), grammar('よ')])).toBe(false);
    expect(continuesAfter([word('いい'), grammar('ね')])).toBe(false);
    expect(continuesAfter([word('してん', ['てる: is …ing (casual ている)']), grammar('の')])).toBe(false);
    expect(continuesAfter([word('行った', ['Past'], 'v5k-s')])).toBe(false);
    expect(continuesAfter([word('君'), grammar('が'), word('いない', ['Negative'], 'v1')])).toBe(false);
    expect(continuesAfter([unknown('ララ')])).toBe(false);
    expect(continuesAfter([])).toBe(false);
  });

  it('leaves out the links a speaker ends on', () => {
    expect(continuesAfter([word('ない', [], 'adj-i'), grammar('けど')])).toBe(false);
    expect(continuesAfter([grammar('だ'), grammar('から')])).toBe(false);
    expect(continuesAfter([word('行く', [], 'v5k-s'), grammar('のに')])).toBe(false);
  });

  it('reads が after a predicate, ないで and だろうに as possibly whole', () => {
    expect(continuesAfter([word('行きたい', ['Want to'], 'v5k-s'), grammar('のです'), grammar('が')])).toBe(false);
    expect(continuesAfter([word('いい', [], 'adj-ix'), grammar('が')])).toBe(false);
    expect(continuesAfter([word('行かない', ['Negative'], 'v5k-s'), grammar('で')])).toBe(false);
    expect(continuesAfter([word('くれる', [], 'v1-s'), grammar('だろう'), grammar('に')])).toBe(false);
    // A noun before が is its subject.
    expect(continuesAfter([word('勉強', [], 'vs'), grammar('が')])).toBe(true);
  });

  it('reads a lengthened ending as said whole', () => {
    expect(continuesAfter([word('助けてー', ['て-form'], 'v1')])).toBe(false);
  });

  it('looks past trailing spaces', () => {
    expect(continuesAfter([word('越えて', ['て-form'], 'v1'), mark('　')])).toBe(true);
  });
});

describe('sentenceRange', () => {
  const open = { pieces: [word('越えて', ['て-form'], 'v1')] };
  const shut = { pieces: [word('行った', ['Past'], 'v5k-s')] };
  const at = (...starts: number[]) => starts.map((s) => ({ startMs: s, endMs: s + 1000 }));

  it('joins the lines that continue, around the asked one', () => {
    const lines = [shut, open, shut, shut];
    const cues = at(0, 1500, 3000, 4500);
    expect(sentenceRange(lines, cues, 1)).toEqual({ start: 1, end: 3 });
    expect(sentenceRange(lines, cues, 2)).toEqual({ start: 1, end: 3 });
    expect(sentenceRange(lines, cues, 0)).toEqual({ start: 0, end: 1 });
    expect(sentenceRange(lines, cues, 3)).toEqual({ start: 3, end: 4 });
  });

  it('takes at most three lines', () => {
    const lines = [open, open, open, open, shut];
    const cues = at(0, 1500, 3000, 4500, 6000);
    expect(sentenceRange(lines, cues, 3)).toEqual({ start: 1, end: 4 });
    expect(sentenceRange(lines, cues, 0)).toEqual({ start: 0, end: 3 });
  });

  it('stops at a long gap and at a line not broken down yet', () => {
    expect(sentenceRange([open, shut], at(0, 1000 + MAX_GAP_MS + 1), 1)).toEqual({ start: 1, end: 2 });
    expect(sentenceRange([open, shut], at(0, 1000 + MAX_GAP_MS), 1)).toEqual({ start: 0, end: 2 });
    expect(sentenceRange([open, null, shut], at(0, 1500, 3000), 0)).toEqual({ start: 0, end: 1 });
  });

  it('gives the line alone for an index outside the lines', () => {
    expect(sentenceRange([open], at(0), 5)).toEqual({ start: 5, end: 6 });
  });
});

describe('joinLines', () => {
  it('runs on after a comma, else puts a full-width space between', () => {
    expect(joinLines(['昨日、', '雨が降った'])).toBe('昨日、雨が降った');
    expect(joinLines(['君がいない', '夜を越えて ', ''])).toBe('君がいない　夜を越えて');
  });
});
