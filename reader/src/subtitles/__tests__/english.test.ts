import { describe, expect, it } from 'vitest';

import { alignEnglish, cleanEnglish } from '../english';
import type { Cue } from '../types';

const cue = (startMs: number, endMs: number, text: string): Cue => ({ startMs, endMs, text });

describe('the English line', () => {
  it('drops sounds and music, joins line breaks', () => {
    const cleaned = cleanEnglish([cue(0, 1000, '[Music]'), cue(1000, 2000, 'I went\nto the  movies.'), cue(2000, 3000, '♪ (laughs) ♪'), cue(3000, 4000, ' ')]);
    expect(cleaned.map((c) => c.text)).toEqual(['I went to the movies.']);
  });

  it('pairs lines that match, and an English line over two short Japanese ones', () => {
    const japanese = [cue(0, 2000, '昨日は'), cue(2000, 3000, '映画を'), cue(3000, 4000, '見ました'), cue(9000, 10000, 'はい')];
    const english = cleanEnglish([cue(100, 1900, 'Yesterday'), cue(2000, 4000, 'I saw a movie.')]);
    expect(alignEnglish(japanese, english)).toEqual(['Yesterday', 'I saw a movie.', 'I saw a movie.', null]);
  });

  it('keeps two clauses without punctuation apart', () => {
    const japanese = [cue(0, 4000, '長い一行')];
    const english = cleanEnglish([cue(0, 2000, "Just like I'm about to sink"), cue(2000, 4000, "Just like I'm about to melt")]);
    expect(alignEnglish(japanese, english)).toEqual(["Just like I'm about to sink / Just like I'm about to melt"]);
  });

  it('gives a Japanese line every English line it overlaps most, in order', () => {
    const japanese = [cue(0, 4000, '長い一行')];
    const english = cleanEnglish([cue(2000, 4000, 'second half'), cue(0, 2000, 'First half,')]);
    expect(alignEnglish(japanese, english)).toEqual(['First half, second half']);
  });

  it('a slightly early English line still lands on its Japanese line', () => {
    const japanese = [cue(1000, 3000, 'おはよう'), cue(3000, 5000, 'ございます')];
    const english = cleanEnglish([cue(800, 4900, 'Good morning.')]);
    expect(alignEnglish(japanese, english)).toEqual(['Good morning.', 'Good morning.']);
    expect(alignEnglish(japanese, [])).toEqual([null, null]);
  });
});
