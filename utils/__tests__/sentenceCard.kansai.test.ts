import { breakDownSentence } from '@/utils/sentence';
import { sentenceCard } from '@/utils/sentenceCard';
import type { Word } from '@/types/kanji';

/**
 * The card of a line with the Kansai だった (やった: docs/breakdown.md 4, 7.6.7): the phrase says "was", the ending んや is
 * labelled, and the note names the form. Where やった is やる "do" (宿題をやった, よくやった, そうやって) the card has
 * no Kansai label or note.
 */

function word(spelling: string, reading: string, conjugation: string | null, usage: number, pos: string[], uk = false): Word {
  return {
    id: usage * 7 + spelling.length,
    word: spelling,
    reading,
    furigana: [],
    senses: [{ pos, glosses: [spelling], misc: uk ? ['uk'] : [] }],
    meaning: spelling,
    jlpt: null,
    vocabJlpt: null,
    rank: 0,
    conjugation,
    usage,
    pitch: [],
    common: true,
  } as Word;
}

const LEXICON: Word[] = [
  word('そう', 'そう', null, 389, ['adv'], true),
  word('嫌', 'いや', 'adj-na', 118, ['adj-na']),
  word('やる', 'やる', 'v5r', 1242, ['v5r']),
  word('宿題', 'しゅくだい', null, 307, ['n']),
  word('よく', 'よく', null, 100, ['adv']),
];
const lookup = (term: string): Word[] => LEXICON.filter((w) => w.word === term || w.reading === term);

const cardOf = (line: string) => sentenceCard(line, breakDownSentence(line, lookup));
const kansaiNotes = (line: string) => cardOf(line).notes.filter((n) => n.startsWith('Kansai'));

describe('a Kansai だった in the card', () => {
  // [line, label of the phrase with やった, label of the ending]
  const positives: [string, string, string][] = [
    ['そうやったんや', 'main predicate (… was)', 'explanation (Kansai んだ)'],
    ['嫌やったんや', 'main predicate (… was)', 'explanation (Kansai んだ)'],
  ];

  it.each(positives)('%s', (line, predicate, ending) => {
    const { phrases, notes } = cardOf(line);
    expect(phrases.map((p) => [p.role, p.label])).toEqual([
      ['predicate', predicate],
      ['ending', ending],
    ]);
    expect(notes).toContain('Kansai: やった = だった (was).');
  });
});

describe('やった as やる stays a plain verb', () => {
  const negatives = ['宿題をやった', 'よくやった', 'そうやって'];

  it.each(negatives)('%s', (line) => {
    const { phrases } = cardOf(line);
    expect(kansaiNotes(line)).toEqual([]);
    expect(phrases.map((p) => p.label).join(' ')).not.toMatch(/Kansai|\(… (is|was)\)/);
    const last = phrases[phrases.length - 1];
    expect(last.role).toBe('predicate');
    expect(last.head?.kind === 'word' ? last.head.match.word.word : null).toBe('やる');
  });
});
