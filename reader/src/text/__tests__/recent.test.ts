import { describe, expect, it } from 'vitest';

import { cleanText, countsLabel, dateLabel, RECENT_MAX, TEXT_MAX_CHARS, textId, titleOf, withCounts, withEntry, type RecentText } from '../recent';

const item = (id: string, at = 0): RecentText => ({ id, title: id, text: id, at, counts: null });

describe('textId', () => {
  it('is the same for the same text and differs for another; letters and digits only', () => {
    expect(textId('今日は雨です。')).toBe(textId('今日は雨です。'));
    expect(textId('今日は雨です。')).not.toBe(textId('今日は晴れです。'));
    expect(textId('x')).toMatch(/^t[0-9a-f]{8}[0-9a-z]+$/);
  });
});

describe('titleOf', () => {
  it('is the first line with something on it, cut at 40 characters', () => {
    expect(titleOf('\n  \n見出し\n本文')).toBe('見出し');
    expect(titleOf('あ'.repeat(50))).toBe('あ'.repeat(40) + '…');
    expect(titleOf('   ')).toBe('Text');
  });
});

describe('cleanText', () => {
  it('normalizes line endings and trims', () => {
    expect(cleanText('  一\r\n二\r三  ')).toEqual({ text: '一\n二\n三', cut: false });
  });
  it('cuts a very long text and says so', () => {
    const { text, cut } = cleanText('あ'.repeat(TEXT_MAX_CHARS + 5));
    expect(cut).toBe(true);
    expect(text.length).toBe(TEXT_MAX_CHARS);
  });
});

describe('the recent list', () => {
  it('puts the newest first and replaces the same text', () => {
    const list = withEntry(withEntry([], item('a')), item('b'));
    expect(withEntry(list, item('a')).map((i) => i.id)).toEqual(['a', 'b']);
  });
  it('keeps at most RECENT_MAX', () => {
    let list: RecentText[] = [];
    for (let i = 0; i < RECENT_MAX + 5; i += 1) list = withEntry(list, item(`t${i}`));
    expect(list).toHaveLength(RECENT_MAX);
    expect(list[0].id).toBe(`t${RECENT_MAX + 4}`);
  });
  it('sets the counts of one item', () => {
    const list = withCounts([item('a'), item('b')], 'b', { words: 10, known: 5, learning: 2 });
    expect(list[0].counts).toBeNull();
    expect(countsLabel(list[1].counts)).toBe('50% known · 70% with learning');
    expect(countsLabel(null)).toBeNull();
    expect(countsLabel({ words: 0, known: 0, learning: 0 })).toBe('no words');
  });
});

describe('dateLabel', () => {
  it('adds the year only for another year', () => {
    const now = Date.UTC(2026, 10, 30);
    expect(dateLabel(Date.UTC(2026, 10, 17, 12), now)).toBe('17 Nov');
    expect(dateLabel(Date.UTC(2025, 0, 2, 12), now)).toBe('2 Jan 2025');
  });
});
