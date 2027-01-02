// The round as data, which sentences it asks, and that the question's markup has no answer in it. Static markup, no DOM.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: { storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } } }));
vi.mock('@/services/db/connection', () => ({ getDatabase: () => ({}) }));

import type { Word } from '@/types/kanji';
import { getPattern } from '@/utils/grammarPatterns';
import type { Piece } from '@/utils/sentence';

import { ExampleList } from '../ExampleList';
import type { Example, Familiar } from '../familiar';
import { ExampleSections } from '../PatternExamples';
import { Answer, Question, roundKey } from '../PatternPractice';
import { canAsk, DEFAULT_PROMPT, PERMISSION_PROMPT, promptFor } from '../prompts';
import { SavedSentences } from '../ReferencePane';
import { chooseItems, currentItem, practiceLabel, roundReducer, roundSummary, startRound, type Round, type RoundAction } from '../round';

const permission = getPattern('te-mo-ii')!;

const word = (text: string, dictionary = text, steps: string[] = [], conjugation: string | null = null): Piece => ({
  kind: 'word',
  text,
  start: 0,
  match: { word: { id: 1, word: dictionary, reading: dictionary, meaning: 'SECRETGLOSS', conjugation, furigana: [{ text: dictionary }], senses: [] } as unknown as Word, steps },
  furigana: [{ text }],
  alternatives: [],
});
const mark = (text: string): Piece => ({ kind: 'punctuation', text, start: 0 });
const ka = (text: string): Piece => ({ kind: 'grammar', text, start: 0, grammar: { text, meaning: 'SECRETGRAMMAR' } as never, furigana: [{ text }] });
const numbered = (pieces: Piece[]) => pieces.map((p, i) => ({ ...p, start: i }));

const taken = word('撮ってもいい', '撮る', ['て-form', 'てもいい: may …'], 'v5r');
const asked = (noun = '写真') => numbered([word(noun), ka('を'), taken, ka('ですか'), mark('。')]);

const example = (key: string, over: Partial<Example> = {}): Example => {
  const pieces = asked(key);
  return {
    key,
    breakdown: { text: key, pieces, kanji: {} },
    highlight: [2],
    english: `English ${key}`,
    englishAi: false,
    source: 'A video · 0:01',
    sourceId: 'youtube:a',
    clipKey: null,
    keys: [],
    url: null,
    occurrences: [],
    uncertain: false,
    ...over,
  };
};

const familiar = (over: Partial<Familiar> = {}): Familiar => ({ origin: null, mine: [], other: null, more: [], cursor: { offset: 0, done: true }, ...over });

describe('the round', () => {
  const items = [{ example: example('一') }, { example: example('二') }, { example: example('三') }, { example: example('四') }];
  const play = (round: Round, ...types: ('reveal' | 'got' | 'again' | 'skip')[]) => types.reduce((r, type) => roundReducer(r, { type })!, round);

  it('asks at most three, a missed one once more at the end, and never grades a skip', () => {
    let round = startRound('te-mo-ii', items);
    expect(round.items).toHaveLength(3);
    round = play(round, 'reveal', 'again', 'skip', 'reveal', 'got');
    expect(currentItem(round)?.example.key).toBe('一');
    round = play(round, 'reveal', 'again');
    expect(currentItem(round)).toBeNull();
    expect(roundSummary(round)).toBe('1 got it · 1 again · 1 skipped');
  });

  it('is not graded before the answer shows', () => {
    const round = startRound('te-mo-ii', items);
    expect(roundReducer(round, { type: 'got' })).toBe(round);
  });

  it('can be kept as data, left, and started again', () => {
    const round = play(startRound('te-mo-ii', items), 'reveal');
    expect(JSON.parse(JSON.stringify(round))).toEqual(round);
    expect(roundReducer(round, { type: 'leave' })).toBeNull();
    const again: RoundAction = { type: 'retry', items: items.slice(3) };
    expect(roundReducer(round, again)).toMatchObject({ at: 0, revealed: false, queue: [0] });
  });
});

describe('which sentences are asked', () => {
  const keys = (found: Familiar, own: Example | null = null) => chooseItems(permission, found, own).map((i) => i.example.key);
  const from = example('元', { english: 'Origin' });

  it('starts with one not on the page, and the line the learner came from last', () => {
    const found = familiar({ origin: from, mine: [example('私')], other: example('他'), more: [example('後')] });
    expect(keys(found)).toEqual(['後', '私', '他']);
    expect(keys(familiar({ origin: from, mine: [example('私')] }))).toEqual(['私', '元']);
  });

  it('does not ask two wordings with the same English', () => {
    expect(keys(familiar({ more: [example('一', { english: 'Must I?' }), example('二', { english: 'must I? ' }), example('三')] }))).toEqual(['一', '三']);
  });

  it('never answers with the AI’s English, and takes a person’s from another moment with its own key', () => {
    const ai = { english: 'AI', englishAi: true };
    expect(keys(familiar({ mine: [example('甲', ai), example('乙', { english: null })] }))).toEqual([]);
    const other = { keys: ['k2'], source: 'B', sourceId: 'b', url: null, english: 'Human', englishAi: false };
    const [item] = chooseItems(permission, familiar({ mine: [example('甲', { ...ai, keys: ['k1'], occurrences: [other] })] }), null);
    expect(item.example).toMatchObject({ english: 'Human', englishAi: false, savedKey: 'k2', clipKey: 'k2' });
  });

  it('lets the pattern’s own example fill one place, marked', () => {
    const own = example('例');
    expect(chooseItems(permission, familiar(), own)).toEqual([{ example: own, own: true }]);
    expect(keys(familiar({ mine: [example('a'), example('b')], other: example('c') }), own)).toEqual(['a', 'b', 'c']);
  });

  it('does not ask the same English again in the pattern’s own example or the line the learner came from', () => {
    const own = (english: string) => example('例', { english });
    const mine = [example('一', { english: 'May I take a photo?' })];
    expect(keys(familiar({ mine }), own(' may I take a photo '))).toEqual(['一']);
    expect(keys(familiar({ mine, origin: example('元', { english: 'May I take a photo?!' }) }))).toEqual(['一']);
    // A person's sentence rather than the AI's.
    expect(keys(familiar({ origin: example('元', { english: 'It’s OK.' }) }), own("It's OK"))).toEqual(['元']);
    // English that says something else is asked.
    expect(keys(familiar({ mine }), own('May I take a walk?'))).toEqual(['一', '例']);
  });

  it('does not ask it in another round either', () => {
    const found = familiar({ mine: [example('一', { english: 'Must I?' }), example('二')], other: example('三', { english: 'must I' }) });
    expect(chooseItems(permission, found, null, [example('一', { english: 'Must I?' })]).map((i) => i.example.key)).toEqual(['二']);
  });

  it('names the action by what there is', () => {
    expect(practiceLabel(chooseItems(permission, familiar({ origin: from }), null))).toBe('Try this line');
    expect(practiceLabel(chooseItems(permission, familiar({ origin: from, mine: [example('私')] }), null))).toBe('Try another example');
    expect(practiceLabel(chooseItems(permission, familiar(), null))).toBeNull();
  });
});

describe('only plain uses are asked', () => {
  const ask = (id: string, pieces: Piece[], highlight: number[]) => canAsk(id, numbered(pieces), highlight);

  it('てもいい: not "don’t have to", not before a noun, not とってもいい', () => {
    expect(ask('te-mo-ii', asked(), [2])).toBe(true);
    expect(ask('te-mo-ii', [word('急がなくてもいい', '急ぐ', ['Negative', 'て-form', 'てもいい: may …'], 'v5g'), ka('よ')], [0])).toBe(false);
    expect(ask('te-mo-ii', [taken, word('理由')], [0])).toBe(false);
    expect(ask('te-mo-ii', [word('とってもいい', '摂る', ['て-form', 'てもいい: may …'], 'v5r')], [0])).toBe(false);
  });

  it('たことがある: a past verb, not "there is something"', () => {
    const koto = (text: string) => word(text, '事がある', [], 'v5r');
    expect(ask('koto-ga-aru', [word('行った', '行く', ['Past'], 'v5k-s'), koto('ことがあります')], [1])).toBe(true);
    expect(ask('koto-ga-aru', [word('お願いしたい', 'お願い', ['Want to'], 'vs'), koto('ことがあります')], [1])).toBe(false);
    expect(ask('koto-ga-aru', [word('変わった', '変わる', ['Past'], 'v5r'), koto('ことがある')], [1])).toBe(false);
  });

  it('前に: after a verb, not "in front of"', () => {
    const mae = [word('前'), ka('に')];
    expect(ask('mae-ni', [word('寝る', '寝る', [], 'v1'), ...mae], [0, 1, 2])).toBe(true);
    expect(ask('mae-ni', [word('駅'), ka('の'), ...mae], [1, 2, 3])).toBe(false);
  });

  it('asks the permission question only of a question with no one else in it', () => {
    expect(promptFor('te-mo-ii', asked(), [2])).toBe(PERMISSION_PROMPT);
    expect(promptFor('te-mo-ii', numbered([taken, ka('よ')]), [0])).toBe(DEFAULT_PROMPT);
    expect(promptFor('te-mo-ii', numbered([word('彼'), ka('が'), taken, mark('？')]), [2])).toBe(DEFAULT_PROMPT);
    expect(promptFor('tai', asked(), [2])).toBe(DEFAULT_PROMPT);
  });
});

describe('the question', () => {
  const item = { example: example('写真', { english: 'SECRETENGLISH', source: 'SECRETSOURCE' }) };
  const html = renderToStaticMarkup(createElement(Question, { item, patternId: 'te-mo-ii', onReveal: () => {} }));

  it('has the sentence, its sound, the prompt and Reveal', () => {
    for (const part of ['pattern-mark', 'aria-label="Listen"', PERMISSION_PROMPT, '>Reveal<']) expect(html).toContain(part);
  });

  it('has no answer anywhere in it, seen, read out or hovered', () => {
    for (const secret of ['SECRET', permission.meaning, 'may …', 'て-form', '撮る', 'may I']) expect(html).not.toContain(secret);
  });

  it('marks the pattern’s own sentence as written by AI, and its answer too', () => {
    const own = { example: example('写真'), own: true };
    expect(renderToStaticMarkup(createElement(Question, { item: own, patternId: 'te-mo-ii', onReveal: () => {} }))).toContain('✦');
    const answer = renderToStaticMarkup(createElement(Answer, { item: own, pattern: permission, onAct: () => {}, onOpenWord: () => {} }));
    expect(answer.match(/✦/g)).toHaveLength(2);
  });

  it('is answered by the English, the verb as built and the lesson’s own words', () => {
    const answer = renderToStaticMarkup(
      createElement(Answer, { item, pattern: permission, onAct: () => {}, onOpenWord: () => {} }),
    );
    for (const part of ['SECRETENGLISH', '撮る', '→', 'てもいい: may …', 'Got it', 'Again', 'Skip']) expect(answer).toContain(part);
  });
});

describe('the keys of a round', () => {
  it('Space shows, 1 and 3 answer once shown, Esc leaves; a focused button keeps its Space', () => {
    expect(roundKey(' ', false, false)).toBe('reveal');
    expect(roundKey(' ', false, true)).toBeNull();
    expect(roundKey('1', false, false)).toBeNull();
    expect([roundKey('1', true, false), roundKey('3', true, true), roundKey('Escape', false, false)]).toEqual(['again', 'got', 'leave']);
    expect(roundKey('2', true, false)).toBeNull();
  });
});

describe('the lists', () => {
  const html = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element);
  const rows = (markup: string) => markup.match(/<li/g)?.length ?? 0;

  it('show two saved lines on a reference page, the rest behind More examples', () => {
    const page = html(createElement(SavedSentences, { examples: [example('a'), example('b'), example('c')] }));
    expect(rows(page)).toBe(2);
    expect(page).toContain('More examples');
    expect(html(createElement(SavedSentences, { examples: [example('a')] }))).not.toContain('More examples');
  });

  it('put the learner’s line first and keep the rest back', () => {
    const found = familiar({ origin: example('元'), mine: [example('私')], other: example('他'), more: [example('後')] });
    const page = html(createElement(ExampleSections, { found, open: false, onMore: () => {} }));
    const at = ['Your line', 'In your own sentences', 'Another example', 'More examples'].map((t) => page.indexOf(t));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(rows(page)).toBe(3);
    expect(rows(html(createElement(ExampleSections, { found, open: true, onMore: () => {} })))).toBe(4);
  });

  it('say nothing of a library with no match', () => {
    const page = html(createElement(ExampleSections, { found: familiar({ other: example('他') }), open: false, onMore: () => {} }));
    expect(page).not.toContain('own sentences');
    expect(page).not.toContain('More examples');
  });

  it('name the clip’s place and the way to the line', () => {
    const page = html(createElement(ExampleList, { title: 't', examples: [example('a', { savedKey: 'k', keys: ['k'] })], empty: '' }));
    expect(page).toContain('Open line');
    expect(page).toContain('aria-label="Read it in a computer voice"');
    const corpus = html(createElement(ExampleList, { title: 't', examples: [example('b')], empty: '' }));
    expect(corpus).toContain('Break it down');
  });
});
