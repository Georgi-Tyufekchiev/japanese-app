import { choicesFault, cutIsSure, isHumanTranslation, labelKey, lineSays, mayAsk, mayStandBeside, refusals, shortLabel, standsAlone } from '../learningEvidence';
import type { SongPiece } from '../reelsFeed';
import type { Piece } from '../sentence';

const piece = (surface: string, gloss: string | null, more: Partial<SongPiece> = {}): SongPiece => ({ surface, reading: null, kind: 'word', wordId: surface.codePointAt(0) as number, gloss, furigana: [], ...more });

describe('the label a choice shows', () => {
  it.each([
    ['no, thank you; not needed', 'no, thank you'],
    ['10,000; myriad', '10,000'],
    ['(public) park', '(public) park'],
    ['to make (a phone call); to telephone', 'to make (a phone call)'],
    ['to go (somewhere); to move', 'to go'],
    ['bridge (e.g. over a river)', 'bridge'],
    [null, ''],
  ])('%s is shown as "%s", never cut inside a meaning', (gloss, label) => {
    expect(shortLabel(gloss)).toBe(label);
  });

  it('is no answer when it says nothing by itself', () => {
    for (const gloss of [null, '', 'look!', '-like', 'things like ...']) expect(standsAlone(gloss)).toBe(false);
    expect(standsAlone('to eat')).toBe(true);
  });

  it('takes two that differ in a note or a "to" for one', () => {
    expect(labelKey('to go (somewhere)')).toBe(labelKey('go'));
  });
});

describe('what may be asked', () => {
  const eat = piece('食べる', 'to eat');

  it('gives every reason, and none for a sure word', () => {
    expect(refusals(eat, 'meaning')).toEqual([]);
    expect(refusals(piece('した', 'to do', { uncertain: true, contested: true }), 'meaning')).toEqual(['boundary_conflict']);
    expect(refusals(piece('め', 'eye', { uncertain: true, open: true }), 'meaning')).toEqual(['identity_unclear', 'too_short', 'sense_open']);
  });

  it('decides per exercise: a word in an open meaning can still be listened for', () => {
    const open = piece('かける', 'to hang', { open: true });
    expect(mayAsk(open, 'meaning')).toBe(false);
    expect(mayAsk(open, 'clue')).toBe(false);
    expect(mayAsk(open, 'hearing')).toBe(true);
    expect(mayAsk(piece('した', 'to do', { uncertain: true, contested: true }), 'hearing')).toBe(false);
  });

  it('does not ask the dictionary meaning of a form that says something else', () => {
    expect(refusals(piece('食べない', 'to eat', { form: 'Negative' }), 'meaning')).toEqual(['form_changes_meaning']);
    expect(refusals(piece('食べた', 'to eat', { form: 'Past' }), 'meaning')).toEqual([]);
  });
});

describe('the choices beside a word', () => {
  const draw = piece('描く', 'to draw');
  const isAnswer = (p: SongPiece): boolean => p === draw;

  it('refuses a choice that could be right as well, or is part of the word', () => {
    expect(mayStandBeside(draw, piece('絵がく', 'to draw (a picture)'), 'meaning')).toBe(false);
    expect(mayStandBeside(draw, piece('書く', 'to write', { near: [draw.wordId as number] }), 'meaning')).toBe(false);
    expect(mayStandBeside(piece('何も', 'nothing'), piece('何', 'what'), 'meaning')).toBe(false);
    expect(mayStandBeside(draw, piece('犬', 'dog'), 'meaning')).toBe(true);
  });

  it('refuses a word that sounds the same, and takes a doubtful one that does not', () => {
    expect(mayStandBeside(piece('橋', 'bridge', { reading: 'はし' }), piece('箸', 'chopsticks', { reading: 'はし' }), 'hearing')).toBe(false);
    expect(mayStandBeside(piece('橋', 'bridge', { reading: 'はし' }), piece('いれ', 'to put in', { uncertain: true }), 'hearing')).toBe(true);
  });

  it('says what is wrong with a set', () => {
    const [dog, run] = [piece('犬', 'dog'), piece('走る', 'to run')];
    expect(choicesFault(draw, [draw, dog, run], 'meaning', isAnswer)).toBeNull();
    expect(choicesFault(draw, [draw, dog], 'meaning', isAnswer)).toBe('choices_missing');
    expect(choicesFault(draw, [dog, run, piece('山', 'mountain')], 'meaning', isAnswer)).toBe('answer_not_single');
    expect(choicesFault(draw, [draw, dog, piece('谷', 'valley', { open: true })], 'meaning', isAnswer)).toBe('choice_unclear');
    expect(choicesFault(draw, [draw, dog, piece('狗', 'dog')], 'meaning', isAnswer)).toBe('label_collision');
  });
});

describe('a line saved for a word', () => {
  const word = (id: number, text: string, more: object = {}, others: number[] = []): Piece =>
    ({ kind: 'word', text, start: 0, match: { word: { id }, steps: [] }, furigana: [], alternatives: others.map((o) => ({ word: { id: o }, steps: [] })), ...more }) as unknown as Piece;

  it('says the word, may say it, or does not', () => {
    expect(lineSays([word(100, '猫')], 101).says).toBe('says'); // another spelling of the entry
    expect(lineSays([word(200, 'いれ', {}, [300])], 300).says).toBe('may');
    expect(lineSays([word(200, 'した', { contested: true })], 200).says).toBe('may');
    expect(lineSays([word(200, 'あした')], 300)).toEqual({ says: 'no', piece: null });
    expect(lineSays([word(200, '手')], 900, [901]).says).toBe('says'); // a set phrase of several words
  });

  it('knows where a cut is in doubt', () => {
    const pieces = [word(1, 'あ'), word(2, 'した', { contested: true }), word(3, '犬')];
    expect(cutIsSure(pieces, 0, 1)).toBe(false);
    expect(cutIsSure(pieces, 2, 3)).toBe(true);
    expect(cutIsSure(pieces, -1, 0)).toBe(true);
  });
});

it('takes only a named human source for a human translation', () => {
  expect(isHumanTranslation({ source: 'lyricstranslate' })).toBe(true);
  for (const source of ['apple', 'pc', 'ollama', '']) expect(isHumanTranslation({ source })).toBe(false);
  expect(isHumanTranslation(null)).toBe(false);
});
