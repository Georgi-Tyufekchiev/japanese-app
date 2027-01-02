// What the video's next line draws again in the two transcripts (docs/pc-next P3). No DOM here, so no second render can
// be counted: each row's props are read at two moments and compared as React.memo compares them. The row callbacks are
// left out, each server render being a new mount; in the panels they are made once.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const drawn = vi.hoisted(() => [] as Record<string, unknown>[]);

vi.mock('wxt/browser', () => ({ browser: {} }));
vi.mock('react', async (load) => {
  const react = await load<typeof import('react')>();
  const memo = (component: (props: Record<string, unknown>) => unknown) =>
    react.memo((props: Record<string, unknown>) => {
      if ('i' in props) drawn.push(props);
      return component(props) as never;
    });
  return { ...react, default: { ...react, memo }, memo };
});

import { LyricsPanel } from '../../lyrics/LyricsPanel';
import { useLyrics } from '../../lyrics/store';
import { Panel } from '../Panel';
import { useOverlay } from '../store';

const CUES = 100;
const cues = Array.from({ length: CUES }, (_, i) => ({ startMs: i * 1000, endMs: i * 1000 + 900, text: `文${i}` }));
const lines = cues.map((cue) => ({ text: cue.text, pieces: [], kanji: {} }));

function rowsAt(index: number, draw: () => string) {
  useOverlay.setState({ index });
  // Server rendering reads a store's initial state, so the tests write their state into it.
  for (const store of [useLyrics, useOverlay]) Object.assign(store.getInitialState(), store.getState());
  drawn.length = 0;
  draw();
  return [...drawn];
}

/** The rows React.memo would draw again going from `before` to `after`. */
function changed(before: Record<string, unknown>[], after: Record<string, unknown>[]): number[] {
  return after.flatMap((props, n) =>
    Object.entries(props).some(([key, value]) => typeof value !== 'function' && !Object.is(value, before[n][key])) ? [props.i as number] : [],
  );
}

describe('the next line of a video', () => {
  useOverlay.setState({ panelOpen: true, enabled: true, status: { kind: 'loaded', words: 0, known: 0 } as never, cues, lines, english: [], knowledge: {} });

  it('draws two rows of the transcript again', () => {
    const draw = () => renderToStaticMarkup(createElement(Panel, { fitTo: () => null }));
    const before = rowsAt(5, draw);
    expect(before).toHaveLength(CUES);
    expect(changed(before, rowsAt(6, draw))).toEqual([5, 6]);
  });

  it('draws two rows of the lyrics again', () => {
    useLyrics.setState({ song: { title: 't', artist: '', source: 'apple' }, lines: cues, timing: 'Line' });
    const draw = () => renderToStaticMarkup(createElement(LyricsPanel));
    const before = rowsAt(5, draw);
    expect(before).toHaveLength(CUES);
    expect(changed(before, rowsAt(6, draw))).toEqual([5, 6]);
  });
});
