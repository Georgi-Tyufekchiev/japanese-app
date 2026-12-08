import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { Piece } from '@/utils/sentence';

import { addMarked, addTrack, isUnread, UNREAD_MAX_LINES, unreadCount, unreadFile, unreadList, unreadReason, type UnreadLines } from '../unreadLines';

const unknown = (text: string, name?: boolean): Piece => ({ kind: 'unknown', text, start: 0, furigana: [], ...(name ? { name: { readings: [], kinds: [] } } : {}) }) as Piece;
const sound = (text: string): Piece => ({ kind: 'unknown', text, start: 0, furigana: [], sound: true }) as Piece;
const word = (cut?: true): Piece => ({ kind: 'word', text: '夜', start: 0, furigana: [], match: { word: { id: 1 }, steps: [] }, alternatives: [], ...(cut ? { cut } : {}) }) as unknown as Piece;
const at = (piece: Piece, start: number): Piece => ({ ...piece, start }) as Piece;
const line = (text: string, ...pieces: Piece[]) => ({ text, kanji: {}, pieces }) as SentenceBreakdown;

describe('the lines the breakdown could not read (Study → Data)', () => {
  it('counts a line with unknown Japanese or a cut word, not Latin text, a name, a sound, or a whole line', () => {
    expect(isUnread(line('a', unknown('あいう')))).toBe(true);
    expect(isUnread(line('a', word(true)))).toBe(true);
    expect(isUnread(line('a', unknown('OK')))).toBe(false);
    expect(isUnread(line('a', unknown('田中', true)))).toBe(false);
    expect(isUnread(line('a', sound('うっ')))).toBe(false);
    expect(isUnread(line('a', word()))).toBe(false);
    expect(isUnread(null)).toBe(false);
  });

  it('does not list the words of the show (terms), and still lists the same text where it is not one', () => {
    const terms = new Set(['ヒョンニム', '羂索']);
    expect(isUnread(line('a', unknown('ヒョンニム')), terms)).toBe(false);
    expect(isUnread(line('a', unknown('ヒョンニム')))).toBe(true);
    expect(isUnread(line('a', unknown('ユンギョル')), terms)).toBe(true);
    // A name the breakdown split into two unknown pieces is one term.
    expect(isUnread(line('a', at(unknown('羂'), 0), at(unknown('索'), 1)), terms)).toBe(false);
    expect(isUnread(line('a', at(unknown('羂'), 0), at(unknown('索'), 3)), terms)).toBe(true);
    // A cut word still counts, and the reason leaves the term out.
    expect(isUnread(line('a', unknown('ヒョンニム'), word(true)), terms)).toBe(true);
    expect(unreadReason(line('a', at(unknown('ヒョンニム'), 0), at(unknown('あいう'), 6)), terms)).toBe('unknown あいう');
  });

  it('keeps a track lines without its terms when given them', () => {
    const terms = new Set(['ヒョンニム']);
    const lines = [line('一', unknown('ヒョンニム')), line('二', unknown('ヒョンニム')), line('三', unknown('あいう'))];
    expect(addTrack({}, 'a', lines, terms)['a'].found).toEqual(['三']);
    expect(addTrack({}, 'a', lines)['a'].found).toEqual(['一', '二', '三']);
  });

  it('keeps one entry per line per source, and a track read again replaces its own but not the marked lines', () => {
    let store = addTrack({}, 'youtube:a', [line('一', unknown('あ')), line('一', unknown('あ')), line('二', word()), null]);
    expect(store['youtube:a'].found).toEqual(['一']);
    store = addMarked(store, 'youtube:a', '三');
    store = addTrack(store, 'youtube:a', [line('四', word(true))]);
    expect(store['youtube:a']).toEqual({ found: ['四'], marked: ['三'], why: { 四: 'cut 夜' } });
    store = addTrack(store, 'youtube:a', []);
    expect(store['youtube:a']).toEqual({ found: [], marked: ['三'], why: {} });
    expect(addTrack(addTrack({}, 'x', [line('一', word(true))]), 'x', [])).toEqual({});
  });

  it('lists marked lines first, then lines met in more than one source, once each', () => {
    let store = addTrack({}, 'a', [line('いち', word(true)), line('に', word(true))]);
    store = addTrack(store, 'b', [line('に', word(true))]);
    store = addMarked(store, 'b', 'さん');
    expect(unreadList(store)).toEqual(['さん', 'に', 'いち']);
    expect(unreadCount(store)).toBe(3);
    expect(unreadFile(store)).toBe('さん\tmarked\nに\tcut 夜\nいち\tcut 夜\n');
    expect(addMarked(store, 'b', ' さん ')).toBe(store);
  });

  it('says why each line is listed, and reads lists kept before the reasons', () => {
    expect(unreadReason(line('結界術', unknown('結'), unknown('界'), sound('うっ'), word(true)))).toBe('unknown 結 界; cut 夜');
    const store = addMarked(addTrack({}, 'a', [line('一', unknown('あ'))]), 'a', '一');
    expect(unreadFile(store)).toBe('一\tmarked; unknown あ\n');
    const old: UnreadLines = { a: { found: ['二'], marked: ['三'] } };
    expect(unreadFile(old)).toBe('三\tmarked\n二\n');
    expect(addMarked(old, 'a', '四').a).toEqual({ found: ['二'], marked: ['三', '四'] });
  });

  it('keeps the file one line per line', () => {
    expect(unreadList(addMarked({}, 'a', '一\n二'))).toEqual(['一 二']);
  });

  it('is capped, dropping the oldest sources first', () => {
    let store = {};
    for (let n = 0; n < 8; n += 1) {
      store = addTrack(store, `s${n}`, Array.from({ length: 100 }, (_, i) => line(`行${n}-${i}`, word(true))));
    }
    expect(unreadCount(store)).toBeLessThanOrEqual(UNREAD_MAX_LINES);
    expect(Object.keys(store)).not.toContain('s0');
    expect(Object.keys(store)).toContain('s7');
  });
});
