import { lineContext, readingsFor } from '@/services/explainText';
import { breakDownTexts } from '@/services/db/breakdown';
import { loadReelSong } from '@/services/db/songImport';

jest.mock('@/services/db/breakdown', () => ({ breakDownTexts: jest.fn() }));
jest.mock('@/services/db/songImport', () => ({ loadReelSong: jest.fn(async () => null) }));
jest.mock('@/services/db/songs', () => ({ listSongs: jest.fn(async () => [{ id: 1 }]), songListName: () => 'Invented - Sky' }));
jest.mock('@/services/db/songTranslations', () => ({ getSongTranslation: jest.fn(async () => null) }));

const broken = breakDownTexts as jest.Mock;
const word = (text: string, reading: string) => ({ kind: 'word', text, furigana: [{ text, reading }] });

describe('readings for an explanation', () => {
  beforeEach(() => broken.mockReset());

  it('takes them from the lines read, asks the dictionary once for the rest and remembers', async () => {
    broken.mockResolvedValue([{ pieces: [word('海', 'うみ')] }]);
    const known = [[{ text: '空', reading: 'そら' }]];
    const first = await readingsFor(['空 and 海', '海 again'], known);
    expect([...first.keys()].sort()).toEqual(['海', '空'].sort());
    expect(broken.mock.calls).toEqual([[['海']]]);
    await readingsFor(['海'], known);
    expect(broken).toHaveBeenCalledTimes(1);
  });

  it('leaves the text plain when the dictionary fails', async () => {
    broken.mockRejectedValue(new Error('db'));
    expect((await readingsFor(['山'], [])).size).toBe(0);
  });

  it('has no lines around for a song that is gone, or without one', async () => {
    await expect(lineContext('空が白い', 'Invented - Sky')).resolves.toEqual({ line: [], before: [], after: [] });
    await expect(lineContext('空が白い', null)).resolves.toEqual({ line: [], before: [], after: [] });
    expect(loadReelSong).toHaveBeenCalledTimes(1);
  });
});

it('keeps the original reading of each repeat and resolves long neighbours by position', async () => {
  const long = '空'.repeat(205);
  const lines = ['明日', '明日', '星を見る', long].map((text, i) => ({
    i, text, jp: true, tMs: i * 10000, pieces: [word(text, ['あした', 'あす', 'ほしをみる', 'そら'][i])],
  }));
  (loadReelSong as jest.Mock).mockResolvedValueOnce({ lines });
  const result = await lineContext('星を見る', 'Invented - Sky');
  expect(result.before.map((l) => l.segments[0].reading)).toEqual(['あした', 'あす']);
  expect(result.after[0].text).toBe(long);
});
