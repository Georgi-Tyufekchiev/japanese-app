/**
 * "Try one of these" on an empty Breakdown page (docs/pc-redesign.md 6, F21): real sentences of the Tanaka corpus in
 * the dictionary (`sentences`, id, Japanese and English as stored), a short spread of everyday patterns. A test keeps
 * each one equal to the corpus and breaking down without an unknown piece.
 */
export interface TrySentence {
  id: number;
  japanese: string;
  english: string;
}

export const TRY_SENTENCES: readonly TrySentence[] = [
  { id: 156927, japanese: '私は今晩、ピザを食べたい。', english: 'I feel like having some pizza tonight.' },
  { id: 179455, japanese: '空には太陽が輝いています。', english: 'The sun is shining in the sky.' },
  { id: 178230, japanese: '車に乗せてください。', english: 'Give me a lift in your car.' },
  { id: 214052, japanese: 'せきがひどかったので、苦い薬を飲んだ。', english: 'I had a bad cough, so I took the bitter medicine.' },
  { id: 190061, japanese: '一歩一歩学ばなければなりません。', english: 'You must learn step by step.' },
  { id: 179432, japanese: '空はすぐに晴れ上がるでしょう。', english: 'The sky will soon clear up.' },
];

/** "Try one of these" on the text reader's empty start page: the same sentences as two short texts, a line each. */
export const TRY_TEXTS: readonly { title: string; text: string }[] = [
  { title: 'Everyday sentences 1', text: TRY_SENTENCES.slice(0, 3).map((s) => s.japanese).join('\n') },
  { title: 'Everyday sentences 2', text: TRY_SENTENCES.slice(3).map((s) => s.japanese).join('\n') },
];
