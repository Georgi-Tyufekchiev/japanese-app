import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { Word } from '@/types/kanji';

import { useLyricsActions } from '../../../lyrics/actions';
import { LyricsPanel } from '../../../lyrics/LyricsPanel';
import { useLyrics, type LyricsSource } from '../../../lyrics/store';
import type { LyricLine } from '../../../lyrics/types';
import { LineCard } from '../../../overlay/LineCard';
import { useOverlay } from '../../../overlay/store';
import { DEFAULT_AI_SETTINGS } from '../../translate';
import { usePrepared } from '../client';
import type { SongPrepStatus } from '../messages';
import { songRows } from '../usePrepared';

/** What the lyrics panel shows of a song's preparation, state by state. Lines are made up. */

const lyrics: LyricLine[] = [
  { startMs: 1000, endMs: 2000, text: '青い鳥が空を飛ぶ' },
  { startMs: 3000, endMs: 4000, text: '赤い靴で歩こう', translation: 'Let us walk in red shoes.' },
  { startMs: 5000, endMs: 6000, text: '青い鳥が空を飛ぶ' },
  { startMs: 7000, endMs: 8000, text: '夜の海はしずかだ' },
];

interface Show {
  status?: Partial<SongPrepStatus> | null;
  source?: LyricsSource;
  id?: number | null;
  running?: boolean;
  model?: string;
  englishShown?: boolean;
  }

function render({ status = {}, source = 'lrclib', id = 7, running = false, model = DEFAULT_AI_SETTINGS.model, englishShown = true }: Show = {}) {
  useLyrics.setState({ song: { title: 't', artist: 'a', source, ...(id ? { lrclibId: id } : {}) }, lines: lyrics, timing: 'Line', offsetMs: 0, romajiShown: false });
  useOverlay.setState({
    status: { kind: 'loaded', lines: 4, asr: false, words: 0, known: 0 },
    lines: lyrics.map((l) => ({ text: l.text, pieces: [{ kind: 'punctuation', text: l.text, start: 0 }], kanji: {} }) as unknown as SentenceBreakdown),
    knowledge: {},
    index: -1,
    english: lyrics.map((l) => l.translation ?? null),
    englishShown,
    popup: null,
    explained: null,
  });
  usePrepared.setState({
    lyrics,
    input: id ? { source: `lrclib:${id}`, lyrics, rows: [], key: '' } : null,
    status: status && { state: 'none', reason: null, missing: 3, covered: 1, done: 0, failed: 0, unresolved: 0, model: null, rows: [], ...status },
    running,
    model,
  });
  for (const store of [useLyrics, useOverlay, usePrepared]) Object.assign(store.getInitialState(), store.getState());
  return renderToStaticMarkup(createElement(LyricsPanel));
}

const entry = (html: string) => html.match(/<details class="panel-new lyrics-prepare".*?<\/details>/)?.[0] ?? '';
const buttons = (html: string) => [...entry(html).matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1]);
const state = (html: string) => entry(html).match(/lyrics-prepare-state" aria-live="polite">(.*?)<\/span>/)![1];
const rows = [
  { index: 0, english: 'A blue bird flies.' },
  { index: 3, english: 'The night sea is calm.' },
];
const ready = { state: 'ready' as const, done: 3, model: DEFAULT_AI_SETTINGS.model, rows: [...rows, { index: 2, english: 'A blue bird is flying.' }] };

describe('Prepare song in the lyrics panel', () => {
  it('none: the counts, the model, Start', () => {
    const html = render();
    expect(state(html)).toBe('');
    expect(entry(html)).toContain('3 lines without English · 1 with');
    expect(entry(html)).toContain('Gemma 4 26B · runs on this PC only');
    expect(buttons(html)).toEqual(['Start']);
    // Right after the timing row.
    expect(html.indexOf('lyrics-timing')).toBeLessThan(html.indexOf('lyrics-prepare'));
  });

  it.each([
    ['running here', { status: { state: 'running', done: 1, unresolved: 1 }, running: true }, '2 / 3', null, ['Stop', 'Remove prepared English']],
    ['running elsewhere', { status: { state: 'running' } }, '0 / 3', 'Being prepared in another tab', []],
    ['interrupted', { status: { state: 'interrupted', done: 1 } }, 'Stopped', null, ['Resume', 'Remove prepared English']],
    ['cancelled', { status: { state: 'cancelled' } }, 'Stopped', null, ['Resume', 'Remove prepared English']],
    ['Ollama closed', { status: { state: 'failed', reason: 'unreachable' } }, 'Not finished', 'Ollama isn’t running on this PC.', ['Resume']],
    ['refused', { status: { state: 'failed', reason: 'refused' } }, 'Not finished', 'The AI isn’t set up yet (Settings).', ['Resume']],
    ['no model', { status: { state: 'failed', reason: 'no-model' } }, 'Not finished', 'The AI’s model isn’t installed yet (Settings).', ['Resume']],
    ['no profile', { status: { state: 'failed', reason: 'no-profile' } }, 'Not finished', 'Ollama can’t say which model this is', ['Resume']],
    ['storage full', { status: { state: 'failed', reason: 'storage-full', done: 1 } }, 'Not finished', 'This PC’s storage is full', ['Resume', 'Free space', 'Remove prepared English']],
    ['storage', { status: { state: 'failed', reason: 'storage' } }, 'Not finished', 'Couldn’t keep the result', ['Resume']],
    ['no English', { status: { state: 'failed', reason: 'no-english', failed: 3 } }, 'Not finished', 'The AI gave no usable English', ['Retry failed', 'Remove prepared English']],
    ['lyrics changed', { status: { state: 'stale', reason: 'source' } }, 'Changed', 'The lyrics changed', ['Start', 'Remove prepared English']],
    ['model changed', { status: { state: 'stale', reason: 'profile' } }, 'Changed', 'The model changed', ['Start', 'Remove prepared English']],
    ['busy', { status: { state: 'busy' } }, '', 'Another song is being prepared', ['Start']],
    ['one withheld', { status: { state: 'partial', done: 2, unresolved: 1 } }, '2 of 3', '1 line withheld: the English looked wrong', ['Remove prepared English']],
    ['partial', { status: { state: 'partial', done: 1, unresolved: 2 } }, '1 of 3', '2 lines withheld: the English looked wrong', ['Remove prepared English']],
    ['partial, one failed', { status: { state: 'partial', done: 2, failed: 1 } }, '2 of 3', '1 line failed', ['Retry failed', 'Remove prepared English']],
    ['partial, lines never tried', { status: { state: 'partial', done: 1 } }, '1 of 3', null, ['Start', 'Remove prepared English']],
    ['AI off', { status: { state: 'off' } }, 'AI off', null, []],
    ['AI off, something kept', { status: { state: 'off', done: 2 } }, 'AI off', null, ['Remove prepared English']],
  ] as [string, Show, string, string | null, string[]][])('%s', (_, show, summary, says, offered) => {
    const html = render(show);
    expect(state(html)).toBe(summary);
    if (says) expect(entry(html)).toContain(says.replaceAll("'", '&#x27;'));
    expect(buttons(html)).toEqual(offered);
    expect((entry(html).match(/class="button small"/g) ?? []).length).toBeLessThanOrEqual(1);
  });

  it('ready: Show English only while English is off, Prepare again only for another model', () => {
    expect(state(render({ status: ready }))).toBe('Ready');
    expect(buttons(render({ status: ready }))).toEqual(['Save for phone', 'Remove prepared English']);
    expect(buttons(render({ status: ready, englishShown: false }))).toEqual(['Show English', 'Save for phone', 'Remove prepared English']);
    const other = render({ status: { ...ready, model: 'gemma4:e4b' } });
    expect(entry(other)).toContain('Prepared with Gemma 4 E4B<');
    expect(buttons(other)).toEqual(['Prepare again', 'Save for phone', 'Remove prepared English']);
  });

  it('Translate lines counts only the lines without prepared English, and leaves once the song is ready', () => {
    // The AI's setting is read after the first render, so the count stands in the "off" note. A repeated line counts once.
    expect(render()).toContain('No English for 2 lines');
    expect(render({ status: { ...ready, state: 'partial', done: 1, rows: [rows[1]] } })).toContain('No English for 1 line ');
    expect(render({ status: ready })).not.toContain('No English for');
  });

  it('offers the phone file whenever there is English to send and no run', () => {
    const offered = (status: Partial<SongPrepStatus>, running = false) => buttons(render({ status: { rows, done: 2, ...status }, running })).includes('Save for phone');
    for (const state of ['ready', 'partial', 'interrupted', 'cancelled', 'failed', 'stale', 'busy'] as const) expect(offered({ state }), state).toBe(true);
    expect(offered({ state: 'running' }, true)).toBe(false);
    expect(offered({ state: 'running' })).toBe(false);
    expect(offered({ state: 'off' })).toBe(false);
    for (const state of ['ready', 'partial', 'interrupted'] as const) expect(offered({ state, rows: [] }), state).toBe(false);
  });

  it('says when every line has English', () => {
    const html = render({ status: { state: 'covered', missing: 0, covered: 4 } });
    expect(entry(html)).toContain('Every line has English');
    expect(buttons(html)).toEqual([]);
  });

  it('says why other lyrics can’t be prepared', () => {
    for (const source of ['apple', 'file'] as const) {
      const html = render({ source, id: null, status: null });
      expect(entry(html)).toContain('Only LRCLIB lyrics can be prepared');
      expect(buttons(html)).toEqual([]);
    }
    Object.assign(useLyricsActions.getInitialState(), { identify: async () => null });
    const old = render({ id: null, status: null });
    expect(entry(old)).toContain('Found before song numbers were kept');
    expect(buttons(old)).toEqual(['Look it up again']);
  });

  it('marks each prepared line as AI, on its exact line only', () => {
    const html = render({ status: { ...ready, state: 'partial', done: 2, rows } });
    expect(html.match(/title="✦ AI translation; may be wrong"/g)).toHaveLength(2);
    expect(html.match(/AI translation: /g)).toHaveLength(2);
    // The repeated chorus has no English of its own: none is borrowed from its twin or a neighbour.
    const line = (i: number) => html.match(new RegExp(`data-line="${i}".*?</li>`))![0];
    expect(line(0)).toContain('A blue bird flies.');
    expect(line(2)).not.toContain('lyrics-english');
    expect(line(1).match(/lyrics-english/g)).toHaveLength(1);
    expect(line(3)).toContain('The night sea is calm.');
  });

  it('lets the source’s English win', () => {
    const html = render({ status: { ...ready, rows: [{ index: 1, english: 'Not this one.' }] } });
    expect(html).not.toContain('Not this one');
    expect(html).toContain('Let us walk in red shoes.');
  });

  it('hides with English off and with the AI off', () => {
    expect(render({ status: ready, englishShown: false })).not.toContain('A blue bird');
    expect(render({ status: { state: 'off', done: 3 } })).not.toContain('A blue bird');
  });

  it('removing brings the panel back to what it was', () => {
    const before = render();
    expect(render({ status: ready })).not.toBe(before);
    expect(render()).toBe(before);
  });

  it('gives the line’s own card the prepared English, never a joined sentence’s', () => {
    const word = { id: 1, word: '鳥', reading: 'とり', meaning: 'bird', conjugation: null, senses: [], furigana: [{ text: '鳥' }] } as unknown as Word;
    const line = { text: '鳥', pieces: [{ kind: 'word', text: '鳥', start: 0, match: { word, steps: [] }, furigana: [{ text: '鳥' }], alternatives: [] }], kanji: {} } as SentenceBreakdown;
    const card = (props: Partial<Parameters<typeof LineCard>[0]>) => renderToStaticMarkup(createElement(LineCard, { line, english: null, prepared: 'A bird.', ...props }));
    expect(card({})).toContain('<span class="line-card-ai-mark">✦</span> “A bird.”');
    expect(card({ english: 'The source’s bird.' })).not.toContain('A bird.');
    const join = { shown: true, joined: line, english: null, texts: ['鳥', '鳥'], failed: false, offered: false, show: () => undefined, hide: () => undefined, addBefore: null, addAfter: null };
    expect(card({ join })).not.toContain('A bird.');
  });
});

describe('the rows a page sends', () => {
  const piece = (text: string, grammar?: string) =>
    ({ pieces: [grammar ? { kind: 'grammar', text: grammar, start: 0, grammar: { kind: 'particle', text: grammar } } : { kind: 'punctuation', text, start: 0 }] }) as never;
  const two: LyricLine[] = [
    { startMs: 0, endMs: 1000, text: '君と' },
    { startMs: 1100, endMs: 2000, text: '歩いた' },
  ];
  const broken = [piece('君と', 'と'), piece('歩いた')];

  it('marks a line that reads on into one with English, and only then', () => {
    expect(songRows(two, [null, 'I walked with you.'], broken).map((r) => r.alignment)).toEqual(['uncertain', 'own']);
    expect(songRows(two, [null, null], broken).map((r) => r.alignment)).toEqual(['own', 'own']);
  });
});
