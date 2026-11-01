import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { Word } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';

import { useOverlay } from '../../overlay/store';
import { LyricsPanel } from '../LyricsPanel';
import { useLyrics } from '../store';
import type { LyricLine } from '../types';

const word = (id: number, text: string) => ({ id, word: text, reading: text, meaning: 'm', senses: [], furigana: [{ text }] }) as unknown as Word;
const piece = (id: number, text: string, start: number): Piece => ({
  kind: 'word',
  text,
  start,
  match: { word: word(id, text), steps: [] },
  furigana: [{ text, reading: 'よ' }],
  alternatives: [],
});
const breakdown = (...pieces: Piece[]) => ({ text: '', pieces, kanji: {} }) as SentenceBreakdown;

const lyrics: LyricLine[] = [
  { startMs: 1000, endMs: 3000, text: '夜に駆ける', words: [{ startMs: 1000, endMs: 3000, text: '夜に駆ける' }] },
  { startMs: 4000, endMs: 6000, text: 'もう一度', translation: 'One more time' },
  { startMs: 7000, endMs: 8000, text: '最後', romaji: 'saigo' },
];

// Server rendering reads a store's initial state, so the tests write their state into it.
function render() {
  for (const store of [useLyrics, useOverlay]) Object.assign(store.getInitialState(), store.getState());
  return renderToStaticMarkup(createElement(LyricsPanel));
}

function show(index: number, timing: 'Word' | 'Line' | 'None' = 'Line') {
  useLyrics.setState({ song: { title: '夜に駆ける', artist: 'YOASOBI', source: 'apple' }, lines: lyrics, timing, offsetMs: 0, romajiShown: true });
  useOverlay.setState({
    status: { kind: 'loaded', lines: 3, asr: false, words: 3, known: 1 },
    cues: lyrics.map((l) => ({ startMs: l.startMs, endMs: l.endMs, text: l.text })),
    lines: [breakdown(piece(1, '夜', 0), piece(2, '駆ける', 2)), breakdown(piece(3, 'もう一度', 0)), null],
    knowledge: { 1: 'known' },
    index,
    english: [null, 'One more time', null],
    englishShown: true,
    furigana: 'unknown',
    popup: null,
    explained: null,
  });
  return render();
}

describe('LyricsPanel (pc-reader.md 4.6)', () => {
  it('shows nothing without a song', () => {
    useLyrics.setState({ song: null });
    expect(render()).toBe('');
  });

  it('marks sung, current and next lines, and says the title, line count and % known', () => {
    const html = show(1);
    expect(html).toContain('夜に駆ける');
    expect(html).toContain('YOASOBI');
    expect(html).toContain('3 lines · 33% of words known');
    expect(html.match(/lyrics-row (past|current|next)/g)).toEqual(['lyrics-row past', 'lyrics-row current', 'lyrics-row next']);
  });

  it('underlines words by what the learner knows, and shows furigana only over words not known', () => {
    const html = show(0);
    expect(html).toContain('known-known');
    expect(html).toContain('known-new');
    expect(html.match(/<ruby/g)?.length).toBe(2);
  });

  it('shows romaji and the English line when they exist, and a click-to-play time on synced lines', () => {
    const html = show(0);
    expect(html).toContain('saigo');
    expect(html).toContain('One more time');
    expect(html).toContain('Play from 0:04');
  });

  it('lists the new words of the song, with a way to save them', () => {
    const html = show(0);
    expect(html).toContain('New words in this song');
    expect(html).toContain('Save all 2 to…');
  });

  it('does not follow the music or offer times when the lyrics have none', () => {
    const html = show(-1, 'None');
    expect(html).not.toContain('Play from');
    expect(html).not.toContain('lyrics-row current');
    expect(html).toContain("don&#x27;t follow the music");
  });
});
