import { beforeEach, describe, expect, it } from 'vitest';

import { STUDY_SHORTCUTS, VIDEO_SHORTCUTS } from '../../ui/shortcuts';
import { findActions, PALETTE_ACTIONS, type RoundId } from '../actions';
import { REQUEST_TTL_MS, useRoundRequest } from '../review/roundRequest';
import { RAIL } from '../sections';

// P8 (docs/pc-redesign.md): the letter keys that started rounds and Alt + number went; Ctrl+K reaches all of it.
describe('the palette’s actions', () => {
  const ids = (query: string, options?: { inRound?: boolean }) => findActions(query, options).map((a) => a.id);

  it('has an action for every round the letter keys of Today and Practice started', () => {
    // W Writing, F Flashcards, M My words, X mixed review, E English → Japanese, T tricky kanji, V a list's words, K Compounds, R Readings, L Listening, G Fill the gap.
    const rounds: RoundId[] = ['writing', 'main', 'mine', 'mix', 'production', 'tricky', 'list', 'compounds', 'reading', 'listening', 'cloze'];
    const offered = PALETTE_ACTIONS.flatMap((a) => (a.target.kind === 'round' ? [a.target.round] : []));
    expect([...offered].sort()).toEqual([...rounds].sort());
  });

  it('opens Local video and the Text reader from the rail’s own links, and sets each theme', () => {
    const pages = RAIL.flatMap((g) => g.items).flatMap((i) => (i.kind === 'page' ? [i.href] : []));
    expect(pages.length).toBe(2);
    for (const href of pages) expect(PALETTE_ACTIONS.some((a) => a.target.kind === 'page' && a.target.href === href)).toBe(true);
    expect(findActions('dark')[0].target).toEqual({ kind: 'theme', choice: 'dark' });
    expect(findActions('light')[0].target).toEqual({ kind: 'theme', choice: 'light' });
    expect(findActions('windows')[0].target).toEqual({ kind: 'theme', choice: 'system' });
    expect(ids('theme')).toHaveLength(3);
    expect(findActions('keys')[0].target).toEqual({ kind: 'keys' });
  });

  it('finds an action by the start of any word it is called or known by', () => {
    expect(ids('fla')).toEqual(['round:main']);
    expect(ids('flashcards')).toEqual(['round:main']);
    expect(ids('video')).toEqual(['page:player']);
    expect(ids('text reader')).toEqual(['page:text']);
    expect(ids('english')).toEqual(['round:production']);
    expect(ids('Fill the')).toEqual(['round:cloze']);
    expect(ids('tricky')).toEqual(['round:tricky']);
    // Every word typed has to start a word of the action.
    expect(ids('start dark')).toEqual([]);
    expect(ids('start mixed')).toEqual(['round:mix']);
    expect(ids('zzz')).toEqual([]);
    expect(ids('食べる')).toEqual([]);
  });

  it('lists every action for nothing typed, and every round for "start"', () => {
    expect(ids('')).toHaveLength(PALETTE_ACTIONS.length);
    expect(ids('   ')).toHaveLength(PALETTE_ACTIONS.length);
    expect(ids('start').length).toBe(11);
    expect(ids('start').every((id) => id.startsWith('round:'))).toBe(true);
  });

  it('offers no round while one is running', () => {
    expect(ids('start', { inRound: true })).toEqual([]);
    expect(ids('', { inRound: true }).some((id) => id.startsWith('round:'))).toBe(false);
    expect(ids('dark', { inRound: true })).toEqual(['theme:dark']);
  });

  it('has unique ids and a plain name for each round that has nothing to start', () => {
    expect(new Set(PALETTE_ACTIONS.map((a) => a.id)).size).toBe(PALETTE_ACTIONS.length);
    for (const action of PALETTE_ACTIONS) expect(action.what.length).toBeGreaterThan(2);
  });
});

describe('a round asked of Today or Practice', () => {
  beforeEach(() => useRoundRequest.setState({ pending: null, notice: null }));

  it('is taken once, and only while it is fresh', () => {
    const { ask, take } = useRoundRequest.getState();
    ask('main', 'Flashcards');
    const request = take();
    expect(request).toMatchObject({ round: 'main', what: 'Flashcards' });
    expect(take()).toBeNull();
    ask('writing', 'Writing');
    expect(take(Date.now() + REQUEST_TTL_MS + 1000)).toBeNull();
    expect(useRoundRequest.getState().pending).toBeNull();
  });

  it('clears an old notice when a new request is made', () => {
    useRoundRequest.getState().say('Nothing to start in Writing right now.');
    useRoundRequest.getState().ask('mix', 'Mixed review');
    expect(useRoundRequest.getState().notice).toBeNull();
  });
});

describe('the keys that went', () => {
  const all = [...STUDY_SHORTCUTS, VIDEO_SHORTCUTS];
  it('are no longer listed: no Alt + number, no group of round-starting letters', () => {
    expect(all.some((g) => g.title.includes('Today and Practice'))).toBe(false);
    const combos = all.flatMap((g) => g.items.flatMap((i) => i.keys.map((c) => c.join('+'))));
    expect(combos.filter((c) => /^Alt\+\d$/.test(c))).toEqual([]);
    // Alt+O (the overlay on and off) is not one of them.
    expect(combos).toContain('Alt+O');
  });

  it('keep Ctrl+K first, and the keys of a session', () => {
    expect(STUDY_SHORTCUTS[0].items[0].keys).toEqual([['Ctrl', 'K']]);
    expect(STUDY_SHORTCUTS.map((g) => g.title)).toEqual(expect.arrayContaining(['Flashcards', 'Writing', 'Drills']));
  });
});
