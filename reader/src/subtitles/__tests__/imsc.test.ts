import { describe, expect, it } from 'vitest';

import { cleanCues } from '../clean';
import { parseImsc, parseImscTime } from '../imsc';
import { MAX_CUES, SubtitleError } from '../types';

// Hand-written in the shape of Netflix's IMSC 1.1 text tracks (spike S4, docs/spikes/s4 in commit 308d95f; no real subtitles in the repo:
// pc-reader.md 15). Ruby styles are numbered per file, so two sets of ids hold the same roles.
const NETFLIX = `﻿<?xml version="1.0" encoding="utf-8"?>\r
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:tts="http://www.w3.org/ns/ttml#styling" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" ttp:tickRate="10000000" ttp:timeBase="media" xml:lang="ja">\r
  <head>\r
    <styling>\r
      <style xml:id="style0" tts:textAlign="center"/>\r
      <style xml:id="style1" tts:ruby="container"/>\r
      <style xml:id="style2" tts:ruby="base"/>\r
      <style xml:id="style3" tts:ruby="text" tts:rubyPosition="before"/>\r
      <style xml:id="style4" tts:ruby="text" tts:rubyPosition="after"/>\r
      <style xml:id="style6" tts:ruby="container"/>\r
      <style xml:id="style7" tts:ruby="base"/>\r
      <style xml:id="style8" tts:ruby="text" tts:rubyPosition="after"/>\r
      <style xml:id="style10" tts:fontStyle="oblique"/>\r
    </styling>\r
    <layout><region xml:id="region0" tts:origin="10% 63%"/></layout>\r
  </head>\r
  <body>\r
    <div>\r
      <p begin="15000000t" end="30000000t" region="region0" style="style0" xml:space="preserve"><span style="style1"><span style="style2">今日</span><span style="style3">きょう</span></span>は晴れ</p>\r
      <p begin="40000000t" end="60000000t" region="region0" style="style0" xml:space="preserve">（<span style="style1"><span style="style2">太郎</span><span style="style3">たろう</span></span>）<span style="style1"><span style="style2">学校</span><span style="style3">がっこう</span></span>へ<br/>（ドアの音）<span style="style6"><span style="style7">行</span><span style="style8">い</span></span>くよ</p>\r
      <p begin="70000000t" end="80000000t" region="region0" style="style0"><span style="style10">もしもし</span></p>\r
      <p begin="90000000t" end="95000000t" region="region0" style="style0">  </p>\r
    </div>\r
  </body>\r
</tt>`;

describe('parseImscTime', () => {
  const rates = { tickRate: 10_000_000, frameRate: 30 };

  it('reads ticks, offsets and clock times', () => {
    expect(parseImscTime('227310416t', rates)).toBe(22731);
    expect(parseImscTime('12.5s', rates)).toBe(12500);
    expect(parseImscTime('500ms', rates)).toBe(500);
    expect(parseImscTime('2m', rates)).toBe(120000);
    expect(parseImscTime('15f', rates)).toBe(500);
    expect(parseImscTime('00:01:02.500', rates)).toBe(62500);
    expect(parseImscTime('00:00:01:15', rates)).toBe(1500);
  });

  it('is null for what is not a time', () => {
    expect(parseImscTime(undefined, rates)).toBeNull();
    expect(parseImscTime('soon', rates)).toBeNull();
    expect(parseImscTime('1:02', rates)).toBeNull();
  });
});

describe('parseImsc (pc-reader.md 4.1.1)', () => {
  it('reads the cues with their times in ticks, ruby as readings and <br> as a line break', () => {
    expect(parseImsc(NETFLIX)).toEqual([
      { startMs: 1500, endMs: 3000, text: '今日は晴れ', ruby: [{ start: 0, end: 2, reading: 'きょう' }] },
      {
        startMs: 4000,
        endMs: 6000,
        text: '（太郎）学校へ\n（ドアの音）行くよ',
        ruby: [
          { start: 1, end: 3, reading: 'たろう' },
          { start: 4, end: 6, reading: 'がっこう' },
          { start: 14, end: 15, reading: 'い' },
        ],
      },
      { startMs: 7000, endMs: 8000, text: 'もしもし' },
    ]);
  });

  it('gives cleaning readings that follow the text past the label, the sound and the joined rows', () => {
    const [, second] = cleanCues(parseImsc(NETFLIX));
    expect(second).toMatchObject({ text: '学校へ行くよ', clean: { label: '太郎', sounds: ['（ドアの音）'] } });
    expect(second.ruby).toEqual([
      { start: 0, end: 2, reading: 'がっこう' },
      { start: 3, end: 4, reading: 'い' },
    ]);
  });

  it('takes a ruby role from a referenced style, a dur, and times on the div', () => {
    const file = `<tt xmlns:tts="s" ttp:tickRate="10" xmlns:ttp="p"><head><styling>
      <style xml:id="r" tts:ruby="container"/><style xml:id="c" style="r"/><style xml:id="b" tts:ruby="base"/><style xml:id="t" tts:ruby="text"/>
      </styling></head><body><div begin="100t"><p begin="10t" dur="5t"><span style="c"><span style="b">字</span><span style="t">じ</span></span></p></div></body></tt>`;
    expect(parseImsc(file)).toEqual([{ startMs: 11000, endMs: 11500, text: '字', ruby: [{ start: 0, end: 1, reading: 'じ' }] }]);
  });

  it('refuses what is not TTML, broken XML and too many cues', () => {
    expect(() => parseImsc('{"events":[]}')).toThrow(SubtitleError);
    expect(() => parseImsc('<tt><body><p begin="1s">a</body></tt>')).toThrow(SubtitleError);
    expect(() => parseImsc('<html><body/></html>')).toThrow('This is not a TTML subtitle track.');
    const many = `<tt><body><div>${'<p begin="1s" end="2s">あ</p>'.repeat(MAX_CUES + 1)}</div></body></tt>`;
    expect(() => parseImsc(many)).toThrow('too many lines');
  });
});
