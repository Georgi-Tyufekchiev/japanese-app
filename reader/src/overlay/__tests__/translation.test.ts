import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import type { SentenceBreakdown } from '@/services/db/breakdown';

import { trimContext } from '../../ai/context';
import { jobsToPrepare } from '../../ai/prepare';
import { useLyrics } from '../../lyrics/store';
import { setPlayer, type PlayerControls } from '../player';
import { cardContext, translationAbout } from '../translation';

const line = (text: string) => ({ text, pieces: [{ kind: 'punctuation', text, start: 0 }], kanji: {} }) as SentenceBreakdown;
const lines = [line('雨です。'), line('行きましょう。'), null, line('はい。'), line('行きましょう。')];

describe('what the AI is told about a line', () => {
  it('is the same for a line’s card as for "Translate lines", so the card finds the batch’s answer', () => {
    setPlayer({ source: () => ({ site: 'youtube', videoId: 'v', title: 'A video', show: null }) } as PlayerControls);
    const jobs = jobsToPrepare(lines, [], translationAbout());
    expect(jobs).toHaveLength(4);
    for (const job of jobs) expect(trimContext(cardContext(lines, lines.indexOf(job.line)))).toEqual(job.context);
    // A song goes by its own title.
    useLyrics.setState({ song: { title: 'A song', artist: 'x', source: 'lrclib' } });
    expect(cardContext(lines, 0)?.title).toBe('A song');
    // A chorus has one English: read where it is first sung, by the card and the batch alike.
    const song = jobsToPrepare(lines, [], translationAbout());
    expect(song.map((job) => job.line.text)).toEqual(['雨です。', '行きましょう。', 'はい。']);
    expect(cardContext(lines, 4)).toEqual(cardContext(lines, 1));
    expect(trimContext(cardContext(lines, 4))).toEqual(song[1].context);
    useLyrics.setState({ song: null });
    setPlayer(null as unknown as PlayerControls);
  });
});
