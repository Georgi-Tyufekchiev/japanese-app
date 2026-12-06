import { getPattern } from '@/utils/grammarPatterns';
import { findProbe } from '@/utils/referenceProbe';
import { REFERENCE_PAGES, referencePageFor } from '@/utils/referencePages';
import { ANSWERING, QUESTION_PATTERN_IDS, QUESTION_WORDS, QWORD_PARTICLES, QWORD_TABLE, QWORD_TABLE_NOTE, STATEMENT_TO_QUESTION, WAYS_TO_ASK } from '@/utils/questions';
import { parseRubyText, stripRuby } from '@/utils/ruby';
import type { Piece } from '@/utils/sentence';

const unread = (ja: string) => parseRubyText(ja).filter((s) => !s.reading && /\p{Script=Han}/u.test(s.text)).map((s) => s.text);

describe('Making questions data', () => {
  it('points only to patterns that exist', () => {
    for (const item of [...WAYS_TO_ASK, ...STATEMENT_TO_QUESTION]) expect([item.patternId, getPattern(item.patternId) !== undefined]).toEqual([item.patternId, true]);
    for (const id of QUESTION_PATTERN_IDS) expect([id, getPattern(id) !== undefined]).toEqual([id, true]);
  });

  it('links every new way to ask, どうして and the か / も columns back to the page', () => {
    for (const id of ['mashouka', 'te-mo-ii', 'te-itadakemasenka', 'n-desu', 'ka-alternative', 'go-de-nan', 'dou-yatte', 'doushite', 'qword-ka', 'qword-mo']) {
      expect([id, referencePageFor(id)?.key]).toEqual([id, 'questions']);
    }
  });

  it('claims no pattern for two reference pages', () => {
    const ids = REFERENCE_PAGES.flatMap((page) => page.patternIds);
    expect(ids.length).toBe(new Set(ids).size);
  });

  it('fills every cell of the か / も / でも table', () => {
    for (const row of QWORD_TABLE) for (const column of QWORD_PARTICLES) expect(row.forms[column.key].en.length).toBeGreaterThan(0);
    expect(stripRuby(QWORD_TABLE[0].forms.ka.ja)).toBe('何か');
    expect(QWORD_TABLE[0].forms.ka.ja).toBe('何[なに]か');
    expect(QWORD_TABLE[0].forms.mo.ja).toBe('何[なに]も');
    expect(QWORD_TABLE[0].forms.demo.ja).toBe('何[なん]でも');
  });

  it('writes the kanji of every sentence with furigana', () => {
    const sentences = [
      ...QUESTION_WORDS.map((w) => w.example.ja),
      ...WAYS_TO_ASK.map((w) => w.example.ja),
      ...STATEMENT_TO_QUESTION.flatMap((p) => [p.statement, p.question]),
      ...QWORD_TABLE.flatMap((row) => Object.values(row.forms).map((f) => f.ja)),
      ...ANSWERING.flatMap((a) => [a.question, ...a.answers, a.how]),
      QWORD_TABLE_NOTE,
    ];
    for (const ja of sentences) expect([ja, unread(ja)]).toEqual([ja, []]);
  });

  it('keeps the notes short and the question words and ways unique', () => {
    for (const w of QUESTION_WORDS) expect([w.text, stripRuby(w.note).length <= 120]).toEqual([w.text, true]);
    expect(new Set(QUESTION_WORDS.map((w) => w.text)).size).toBe(QUESTION_WORDS.length);
    for (const w of WAYS_TO_ASK) expect([w.head, stripRuby(w.note).length <= 120]).toEqual([w.head, true]);
    expect(new Set(WAYS_TO_ASK.map((w) => w.head)).size).toBe(WAYS_TO_ASK.length);
  });

  it('lets a pattern find its reference page', () => {
    expect(referencePageFor('no-question')?.key).toBe('questions');
    expect(referencePageFor('wa-topic')).toBeUndefined();
    for (const page of REFERENCE_PAGES) for (const id of page.patternIds) expect(getPattern(id)).toBeDefined();
  });
});

describe('findProbe', () => {
  const piece = (text: string, start: number, kind: Piece['kind'] = 'word'): Piece => ({ kind, text, start }) as unknown as Piece;
  const sentence = (text: string, parts: [string, Piece['kind']?][]) => {
    let at = 0;
    return { text, pieces: parts.map(([t, kind]) => { const p = piece(t, at, kind); at += t.length; return p; }) };
  };

  it('finds a form on piece boundaries, and not inside a longer piece (何 is not in 何か)', () => {
    expect(findProbe(sentence('何を食べる', [['何'], ['を', 'grammar'], ['食べる']]), { search: ['何'], forms: ['何'] })).toEqual([0]);
    expect(findProbe(sentence('何か食べる', [['何か'], ['食べる']]), { search: ['何'], forms: ['何'] })).toEqual([]);
    expect(findProbe(sentence('いつも行く', [['いつも'], ['行く']]), { search: ['いつ'], forms: ['いつ'] })).toEqual([]);
  });

  it('covers every piece a split form spans (それ + で)', () => {
    const s = sentence('それで行く', [['それ'], ['で', 'grammar'], ['行く']]);
    expect(findProbe(s, { search: ['それで'], forms: ['それで'] })).toEqual([0, 1]);
  });

  it('at: "start" only counts the opening of the sentence, after punctuation is skipped', () => {
    const probe = { search: ['それで'], forms: ['それで'], at: 'start' as const };
    expect(findProbe(sentence('それで、行く', [['それで'], ['、', 'punctuation'], ['行く']]), probe)).toEqual([0]);
    expect(findProbe(sentence('「それで」行く', [['「', 'punctuation'], ['それで'], ['」', 'punctuation'], ['行く']]), probe)).toEqual([1]);
    expect(findProbe(sentence('行くそれで', [['行く'], ['それで']]), probe)).toEqual([]);
  });

  it('prefers the longer form (どうして, not どう)', () => {
    const s = sentence('どうして行く', [['どうして'], ['行く']]);
    expect(findProbe(s, { search: ['どう'], forms: ['どう', 'どうして'] })).toEqual([0]);
  });
});
