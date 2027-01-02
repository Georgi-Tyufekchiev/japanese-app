// The sentence pages (Breakdown, a mined line). The reader's tests run in Node with no DOM: the layout rules are pure,
// and the page's order and marks are read from its static markup. Clicks, keys and scrolling are looked at in Chrome.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: { storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } } }));
vi.mock('@/services/db/connection', () => ({ getDatabase: () => ({}) }));

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { Word } from '@/types/kanji';
import { GRAMMAR_BY_TEXT } from '@/utils/grammar';
import type { Piece } from '@/utils/sentence';
import { sentenceCards } from '@/utils/sentenceCard';

import type { ContentPiece } from '../../ui/gloss';
import { neighbourKey } from '../mined/neighbour';
import { PieceDetail } from '../PieceDetail';
import { pickEnglish } from '../sentenceEnglish';
import { groupUnits, hasJapanese, lineUnits, notesBeyond, ownBreakdown, phraseRanges, sentenceParts } from '../sentenceLayout';
import { SentenceStudy } from '../SentenceStudy';

const punct = (text: string): Piece => ({ kind: 'punctuation', text, start: 0 });
const word = (text: string, id: number): Piece => ({
  kind: 'word',
  text,
  start: 0,
  match: { word: { id, word: text, reading: text, meaning: 'm', conjugation: null, senses: [{ pos: ['n'], glosses: ['rain'] }] } as unknown as Word, steps: [] },
  furigana: [{ text, reading: '' }],
  alternatives: [],
});
const ga = (): Piece => ({ kind: 'grammar', text: 'が', start: 0, grammar: GRAMMAR_BY_TEXT.get('が')!, furigana: [{ text: 'が', reading: '' }] });

/** Each unit as written: "「雨」。". */
const written = (pieces: Piece[], from = 0, to = pieces.length) =>
  lineUnits(pieces, from, to).map((u) => u.before + (u.index === null ? '' : pieces[u.index].text) + u.after);

describe('punctuation never starts a line', () => {
  it('stays with the word before; an opening bracket goes with the word after', () => {
    const pieces = [punct('「'), word('雨', 1), punct('」'), ga(), punct('、'), punct('「'), word('雪', 2), punct('！？')];
    expect(written(pieces)).toEqual(['「雨」', 'が、', '「雪！？']);
  });

  it('splits a piece that closes one quote and opens the next', () => {
    expect(written([word('雨', 1), punct('」「'), word('雪', 2), punct('」')])).toEqual(['雨」', '「雪」']);
  });

  it('keeps punctuation with no word at all', () => {
    expect(written([punct('「'), punct('」')])).toEqual(['「」']);
  });
});

describe('a text of several sentences', () => {
  const pieces = [word('雨', 1), ga(), punct('。'), punct('」'), word('雪', 2), punct('？')];

  it('has a part per card, and a closing bracket stays with the sentence it closes', () => {
    const parts = sentenceParts(pieces);
    expect(parts).toHaveLength(sentenceCards(pieces).length);
    expect(written(pieces, parts[0].from, parts[0].to)).toEqual(['雨', 'が。」']);
    expect(written(pieces, parts[1].from, parts[1].to)).toEqual(['雪？']);
  });

  it('counts a later sentence’s phrases from its own start', () => {
    const parts = sentenceParts(pieces);
    const cards = sentenceCards(pieces);
    expect(phraseRanges(pieces, parts[0], cards[0].phrases)).toEqual([[0, 1]]);
    expect(phraseRanges(pieces, parts[1], cards[1].phrases)).toEqual([[4]]);
  });
});

describe('one sentence on its own', () => {
  const at = (piece: Piece, start: number): Piece => ({ ...piece, start });
  const breakdown: SentenceBreakdown = {
    text: '雨。雪が雲。',
    pieces: [at(word('雨', 1), 0), at(punct('。'), 1), at(word('雪', 2), 2), at(ga(), 3), at(word('雲', 3), 4), at(punct('。'), 5)],
    kanji: {},
    phrases: [
      { start: 0, end: 2, head: -1 },
      { start: 2, end: 4, head: 2 },
      { start: 4, end: 6, head: -1 },
    ],
  };

  it('counts its pieces and phrases from its own start', () => {
    const [first, second] = sentenceParts(breakdown.pieces).map((part) => ownBreakdown(breakdown, part));
    expect(first).toMatchObject({ text: '雨。', phrases: [{ start: 0, end: 2, head: -1 }] });
    expect(second.text).toBe('雪が雲。');
    expect(second.pieces.map((p) => p.start)).toEqual([0, 1, 2, 3]);
    expect(second.phrases).toEqual([
      { start: 0, end: 2, head: 1 },
      { start: 2, end: 4, head: -1 },
    ]);
  });
});

describe('a set phrase', () => {
  const pieces = [word('雨', 1), punct('。'), word('気', 2), ga(), word('なる', 3), word('人', 4)];
  const set = {
    start: 2,
    end: 4,
    id: 9,
    text: '気になる',
    reading: 'きになる',
    furigana: [{ text: '気', reading: 'き' }, { text: 'になる' }],
    meaning: 'to weigh on your mind',
  };
  const breakdown: SentenceBreakdown = { text: '雨。気がなる人', pieces: pieces.map((p, i) => ({ ...p, start: i })), kanji: {}, setPhrases: [set] };

  it('joins its words and no others', () => {
    const groups = groupUnits(lineUnits(breakdown.pieces, 2, 6), breakdown.setPhrases);
    expect(groups.map((g) => [g.phrase?.id ?? null, g.units.map((u) => u.index)])).toEqual([
      [9, [2, 3, 4]],
      [null, [5]],
    ]);
  });

  it('goes with its sentence, counted from its start', () => {
    const [first, second] = sentenceParts(breakdown.pieces).map((part) => ownBreakdown(breakdown, part));
    expect(first.setPhrases).toBeUndefined();
    expect(second.setPhrases).toEqual([{ ...set, start: 0, end: 2 }]);
  });

  it('has one English under the words, in place of their own', () => {
    const html = renderToStaticMarkup(createElement(SentenceStudy, { breakdown, knowledge: new Map(), onOpenWord: () => {} }));
    const line = html.slice(html.indexOf('class="set-phrase"'), html.indexOf('</p>', html.indexOf('class="set-phrase"')));
    expect(line.match(/to weigh on your mind/g)).toHaveLength(1);
    // Only 人, after the phrase, has a gloss of its own.
    expect(line.match(/class="token-gloss"/g)).toHaveLength(1);
    expect(line.match(/<button/g)).toHaveLength(4);
  });

  it('comes first in the pane of any of its words', () => {
    const html = renderToStaticMarkup(createElement(PieceDetail, { piece: breakdown.pieces[3] as ContentPiece, breakdown, knowledge: null, onToggleKnown: () => {} }));
    expect(html.indexOf('to weigh on your mind')).toBeGreaterThan(-1);
    expect(html.indexOf('to weigh on your mind')).toBeLessThan(html.indexOf(GRAMMAR_BY_TEXT.get('が')!.note.slice(0, 8)));
    expect(html).toContain('Open 気になる in Words');
  });
});

describe('the small rules', () => {
  it('leaves out a note that only repeats a grammar link', () => {
    expect(notesBeyond(['しか: only', 'Passive: に marks who did it.'], ['only'])).toEqual(['Passive: に marks who did it.']);
  });

  it('knows text with nothing Japanese in it', () => {
    expect(hasJapanese('hello 123 !?')).toBe(false);
    expect(hasJapanese('OKだよ')).toBe(true);
  });

  it('chooses the line beside the one deleted', () => {
    const lines = [{ key: 'a' }, { key: 'b' }, { key: 'c' }];
    expect(neighbourKey(lines, 'b')).toBe('c');
    expect(neighbourKey(lines, 'c')).toBe('b');
    expect(neighbourKey([{ key: 'a' }], 'a')).toBeNull();
  });

  it('shows a person’s English before the AI’s', () => {
    const ai = { translation: 'AI', translationBy: 'ai:x' };
    expect(pickEnglish([ai], 'Corpus')).toEqual({ translation: 'Corpus', translationBy: null });
    expect(pickEnglish([ai, { translation: 'Video', translationBy: null }], 'Corpus')?.translation).toBe('Video');
    expect(pickEnglish([ai], null)).toEqual(ai);
    expect(pickEnglish([{ translation: ' ', translationBy: null }], null)).toBeNull();
  });
});

describe('the sentence on the page', () => {
  const breakdown: SentenceBreakdown = { text: '雨が。雪。', pieces: [word('雨', 1), ga(), punct('。'), word('雪', 2), punct('。')], kanji: {} };
  const html = (props: object) =>
    renderToStaticMarkup(createElement(SentenceStudy, { breakdown, knowledge: new Map(), onOpenWord: () => {}, ...props }));

  it('reads in order, one sentence at a time: Japanese, English, grammar, how it is built', () => {
    const page = html({ known: new Map([['雨が。', { translation: 'Rain.', translationBy: 'ai:x' }]]) });
    const first = page.slice(page.indexOf('aria-label="Sentence 1"'), page.indexOf('aria-label="Sentence 2"'));
    const at = ['interlinear', 'Rain.', '>Grammar<', 'How it&#x27;s built'].map((part) => first.indexOf(part));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(first).toContain('✦');
    expect(first).toContain('line-pattern-open');
  });

  it('marks the chosen word’s phrase, both in the line and under How it is built', () => {
    const page = html({ chosenPiece: 0, onChoose: () => {} });
    expect(page).toContain('in-phrase chosen');
    expect(page.match(/in-phrase/g)).toHaveLength(2);
    expect(page.match(/class="phrase [^"]* on"/g)).toHaveLength(1);
  });

  it('shows English given for the whole text once', () => {
    const page = html({ english: createElement('p', null, 'Rain. Snow.') });
    expect(page.match(/Rain\. Snow\./g)).toHaveLength(1);
  });
});
