import { describe, expect, it } from 'vitest';

import { planSong, type SongRow } from '../plan';

const row = (text: string, english: string | null = null, alignment: SongRow['alignment'] = 'own'): SongRow => ({ text, english, alignment });
const rows = (...texts: string[]) => texts.map((t) => row(t));
const plan = (r: SongRow[]) => planSong('lrclib:1', r);

describe('planSong', () => {
  it('gives equal lines with different neighbours different contexts', async () => {
    const { occurrences } = await plan(rows('朝が来る', '手を振る', '風が吹く', '手を振る', '夜になる'));
    expect(occurrences[1].window).toEqual({ previous: '朝が来る', target: '手を振る', next: '風が吹く' });
    expect(occurrences[1].context).not.toBe(occurrences[3].context);
    expect(occurrences[0].window.previous).toBeNull();
    expect(occurrences[4].window.next).toBeNull();
  });

  it('gives two identical windows the same context and keeps both occurrences', async () => {
    const { occurrences } = await plan(rows('青い空', '歌おうよ', '青い空', '歌おうよ', '青い空'));
    expect(occurrences[1].context).toBe(occurrences[3].context);
    expect(occurrences.map((o) => o.index)).toEqual([0, 1, 2, 3, 4]);
    expect([occurrences[1].skip, occurrences[3].skip]).toEqual([null, null]);
  });

  it('skips only the occurrence that has English of its own, and says the coverage changed', async () => {
    const texts = rows('青い空', '歌おうよ', '青い空', '歌おうよ', '青い空');
    const before = await plan(texts);
    const after = await plan(texts.map((r, i) => (i === 1 ? { ...r, english: 'Let us sing' } : r)));
    expect(after.occurrences.map((o) => o.skip)).toEqual([null, 'covered', null, null, null]);
    expect(after.occurrences.map((o) => o.context)).toEqual(before.occurrences.map((o) => o.context));
    expect(after.songKey).toBe(before.songKey);
    expect(after.coverage).not.toBe(before.coverage);
    // Blank English is none, and an uncertain alignment is part of the coverage.
    expect((await plan(texts.map((r) => ({ ...r, english: '  ' })))).coverage).toBe(before.coverage);
    expect((await plan(texts.map((r, i) => (i === 0 ? { ...r, alignment: 'uncertain' as const } : r)))).coverage).not.toBe(before.coverage);
  });

  it('is not changed by timing: it is given none', async () => {
    const texts = rows('青い空', '歌おうよ');
    expect(await plan(texts.map((r) => ({ ...r, startMs: 9000 })))).toEqual(await plan(texts));
  });

  it('changes at most three contexts when one middle line is edited', async () => {
    const texts = ['一番目の歌', '二番目の歌', '三番目の歌', '四番目の歌', '五番目の歌', '六番目の歌', '七番目の歌'];
    const before = await plan(rows(...texts));
    const after = await plan(rows(...texts.map((t, i) => (i === 3 ? '新しい歌' : t))));
    const changed = after.occurrences.filter((o, i) => o.context !== before.occurrences[i].context).map((o) => o.index);
    expect(changed).toEqual([2, 3, 4]);
  });

  it('takes neighbours from skipped rows too', async () => {
    const { occurrences } = await plan([row('朝が来る'), row('La la la'), row('手を振る'), row('夜になる', 'Night falls'), row('')]);
    expect(occurrences[2].window).toEqual({ previous: 'La la la', target: '手を振る', next: '夜になる' });
    expect(occurrences.map((o) => o.skip)).toEqual([null, 'not-japanese', null, 'covered', 'empty']);
  });

  it('refuses a window with an overlong line, never cutting it', async () => {
    const long = 'あ'.repeat(201);
    const { occurrences } = await plan(rows('朝', long, '夜', '空'));
    expect(occurrences.map((o) => o.skip)).toEqual(['overlong', 'overlong', 'overlong', null]);
    expect(occurrences[1].window.target).toBe(long);
    expect((await plan(rows('あ'.repeat(200)))).occurrences[0].skip).toBeNull();
  });

  it('skips credits, lines without Japanese and uncertain ones; own English wins over every reason', async () => {
    const { occurrences } = await plan([
      row('作詞: 山田太郎'),
      row('Shine on me'),
      row('♪'),
      row('空を見る', null, 'uncertain'),
      row('空を見る', 'I look at the sky', 'uncertain'),
      row('Shine on me', 'Shine on me'),
    ]);
    expect(occurrences.map((o) => o.skip)).toEqual(['not-japanese', 'not-japanese', 'not-japanese', 'uncertain-alignment', 'covered', 'covered']);
  });
});
