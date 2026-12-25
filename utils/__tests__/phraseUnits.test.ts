import { phraseUnits, type BlockPart } from '../lineBreakdown';

const glue = (text: string): BlockPart => ({ text, reading: null, glue: true });
const kana = (text: string): BlockPart => ({ text, reading: null });
const kanji = (text: string, reading: string): BlockPart => ({ text, reading });
const words = (parts: BlockPart[]) => phraseUnits(parts).map((u) => u.map((p) => p.text).join(''));

describe('phraseUnits', () => {
  it('breaks a phrase between words only, each with its ending and particle', () => {
    expect(words([kana('ありきたりな'), kanji('喜', 'よろこ'), kana('び')])).toEqual(['ありきたりな', '喜び']);
    expect(words([kanji('僕', 'ぼく'), glue('の'), kanji('心', 'こころ'), glue('の'), kanji('全', 'すべ'), kana('て'), glue('を')])).toEqual(['僕の', '心の', '全てを']);
    expect(words([kanji('見', 'み'), kana('つけ'), glue('られる')])).toEqual(['見つけられる']);
    expect(words([kanji('君', 'きみ'), glue('に'), glue('しか')])).toEqual(['君にしか']);
    expect(words([kanji('君', 'きみ'), glue('の'), kana('そば'), glue('に')])).toEqual(['君の', 'そばに']);
    expect(words([])).toEqual([]);
  });
});
