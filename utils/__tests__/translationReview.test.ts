import { songLinesFromLrc } from '../songLines';
import { reviewBasis, reviewReferences } from '../translationReview';

const refs = (lrc: string, id = 12) => reviewReferences(id, lrc, songLinesFromLrc(lrc).map((l) => ({ ...l, pieces: [] })));

test('a time adjustment preserves choices, even with dropped non-lyric lines', () => {
  const song = '[00:01.00]雨だ\n[00:02.00]♪\n[00:03.00]雨だ';
  const [a, b] = refs(song);
  expect(a.key).not.toBe(b.key);
  expect(a.group).toBe(b.group);
  expect(refs(song.replace('00:03', '00:04'))[1].key).toBe(b.key);
  expect(refs(song, 13)[1].key).not.toBe(b.key);
  expect(refs(song + '？')[0].key).not.toBe(a.key);
});

test('same words in another context or source never reuse a review', () => {
  const [a, , b] = refs('帰る？\nもう少し\n帰る？');
  expect(a.group).not.toBe(b.group);
  expect(reviewBasis(a.group, 'pc', 'Go home?')).not.toBe(reviewBasis(a.group, 'human', 'Go home?'));
  expect(reviewBasis(a.group, 'pc', 'Go home?')).not.toBe(reviewBasis(a.group, 'pc', 'Go?'));
});
