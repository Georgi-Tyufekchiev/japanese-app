import { heardMatches, heardTexts, matchHeard, normalizeHeard, readingMatches, type VoiceTarget } from '../voiceMatch';

const WORDS: Record<string, VoiceTarget> = {
  水: { text: '水', reading: 'みず' },
  本: { text: '本', reading: 'ほん' },
  先生: { text: '先生', reading: 'せんせい' },
  駅: { text: '駅', reading: 'えき' },
  友達: { text: '友達', reading: 'ともだち', accept: ['友だち'] },
  テレビ: { text: 'テレビ', reading: 'てれび' },
  分かりません: { text: '分かりません', reading: 'わかりません', accept: ['わかりません', '解りません'] },
  水をください: { text: '水をください', reading: 'みずをください', accept: ['水を下さい'] },
  これは何ですか: { text: 'これは何ですか', reading: 'これはなんですか' },
  毎朝コーヒーを飲みます: { text: '毎朝コーヒーを飲みます', reading: 'まいあさこーひーをのみます' },
};
const word = (text: string) => WORDS[text];

describe('heardMatches', () => {
  it('matches a word by its own text and its reading', () => {
    for (const target of Object.values(WORDS)) {
      expect(heardMatches(target, target.text)).toBe(true);
      expect(heardMatches(target, target.reading)).toBe(true);
    }
  });

  it('ignores punctuation, spaces, width and katakana', () => {
    expect(normalizeHeard('ミズ。')).toBe('みず');
    expect(heardMatches(word('水'), 'ミズ')).toBe(true);
    expect(heardMatches(word('これは何ですか'), 'これは何ですか？')).toBe(true);
    expect(heardMatches(word('水をください'), '水を ください。')).toBe(true);
    expect(heardMatches(word('テレビ'), 'ﾃﾚﾋﾞ')).toBe(true);
  });

  it('takes the accepted spellings and the alternatives', () => {
    expect(heardMatches(word('水をください'), '水を下さい')).toBe(true);
    expect(heardMatches(word('友達'), '友だち')).toBe(true);
    expect(heardMatches(word('駅'), '液', ['駅'])).toBe(true);
  });

  it('misses another word, a longer line and nothing at all', () => {
    expect(heardMatches(word('水'), '見ず知らず')).toBe(false);
    expect(heardMatches(word('本'), '日本')).toBe(false);
    expect(heardMatches(word('先生'), '')).toBe(false);
    expect(heardMatches(word('先生'), '。')).toBe(false);
  });
});

describe('readingMatches', () => {
  it('matches by sound, whatever the spelling', () => {
    expect(readingMatches(word('分かりません'), ['わかりません'])).toBe(true);
    expect(readingMatches(word('毎朝コーヒーを飲みます'), ['まいあさコーヒーをのみます。'])).toBe(true);
    expect(readingMatches(word('水'), ['みせ'])).toBe(false);
    expect(readingMatches(word('水'), [])).toBe(false);
  });
});

describe('matchHeard', () => {
  it('takes the spelling first, then the sound, and says which', () => {
    expect(matchHeard(word('駅'), { transcript: '駅。', alternatives: [] })).toEqual({ matched: true, byReading: false });
    expect(matchHeard(word('毎朝コーヒーを飲みます'), { transcript: '毎朝コーヒーをのみます', alternatives: [] }, ['まいあさコーヒーをのみます'])).toEqual({
      matched: true,
      byReading: true,
    });
    expect(matchHeard(word('水'), { transcript: '店', alternatives: [] }, ['みせ'])).toEqual({ matched: false });
    expect(matchHeard(word('水'), { transcript: '店', alternatives: [] })).toEqual({ matched: false });
  });

  it('reads the transcript, then the alternatives', () => {
    expect(heardTexts({ transcript: '液', alternatives: ['駅', 'えき'] })).toEqual(['液', '駅', 'えき']);
  });
});
