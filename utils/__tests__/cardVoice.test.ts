import type { Flashcard } from '@/types/review';
import { cardVoiceTarget, heardAnything, heardLine } from '@/utils/cardVoice';
import { matchHeard } from '@/utils/voiceMatch';

const word = (over: Partial<Flashcard> = {}): Flashcard => ({
  kind: 'word',
  refId: 135828000,
  label: '食べる',
  reading: 'たべる',
  conjugation: 'v1',
  furigana: [],
  meaning: 'to eat',
  memory: null,
  isNew: false,
  ...over,
});

describe('which cards get a microphone', () => {
  it('gives one to an English → Japanese card and a word reading card with kanji', () => {
    expect(cardVoiceTarget(word({ produce: true }), 'produce')).toMatchObject({ text: '食べる', reading: 'たべる' });
    expect(cardVoiceTarget(word(), 'read')).toMatchObject({ text: '食べる', reading: 'たべる' });
  });

  it('gives none to kanji, introductions, listening or context cards', () => {
    expect(cardVoiceTarget(word({ kind: 'kanji', label: '食', reading: null }), 'read')).toBeNull();
    expect(cardVoiceTarget(word({ intro: true }), 'read')).toBeNull();
    expect(cardVoiceTarget(word(), 'listen')).toBeNull();
    expect(cardVoiceTarget(word(), 'context')).toBeNull();
  });

  it('gives none to a reading card whose reading is already on it', () => {
    expect(cardVoiceTarget(word({ label: 'ありがとう', reading: 'ありがとう', conjugation: null }), 'read')).toBeNull();
    expect(cardVoiceTarget(word(), 'read', { readingOnFront: true })).toBeNull();
    // An English → Japanese card of a kana word still asks for it.
    expect(cardVoiceTarget(word({ label: 'ありがとう', reading: 'ありがとう', conjugation: null, produce: true }), 'produce')).not.toBeNull();
  });
});

describe('matching a card answered aloud', () => {
  const heard = (transcript: string) => ({ transcript, alternatives: [] });

  it('takes a conjugated form as the word, written or in kana', () => {
    const eat = cardVoiceTarget(word({ produce: true }), 'produce')!;
    expect(matchHeard(eat, heard('食べます。'))).toEqual({ matched: true, byReading: false });
    expect(matchHeard(eat, heard('たべました'))).toEqual({ matched: true, byReading: false });
    expect(matchHeard(eat, heard('食べ物'))).toEqual({ matched: false });
  });

  it('takes a する noun said with します', () => {
    const study = cardVoiceTarget(word({ label: '勉強', reading: 'べんきょう', conjugation: 'vs', produce: true }), 'produce')!;
    expect(matchHeard(study, heard('勉強します'))).toEqual({ matched: true, byReading: false });
    expect(matchHeard(study, heard('勉強'))).toEqual({ matched: true, byReading: false });
  });

  it('matches a reading card by what was said', () => {
    const eat = cardVoiceTarget(word(), 'read')!;
    expect(matchHeard(eat, heard('食べる'))).toEqual({ matched: true, byReading: false });
    expect(matchHeard(eat, heard('食べ物'))).toEqual({ matched: false });
  });
});

describe('the heard line', () => {
  it('says what was heard, and "same word" only when it is', () => {
    expect(heardLine('食べます。', { matched: true, byReading: false })).toBe('Heard: 食べます · same word');
    expect(heardLine('箸', { matched: true, byReading: true })).toBe('Heard: 箸 · same word');
    expect(heardLine(' 食べ物 ', { matched: false })).toBe('Heard: 食べ物');
  });

  it('knows when nothing was heard', () => {
    expect(heardAnything('。')).toBe(false);
    expect(heardAnything('')).toBe(false);
    expect(heardAnything('はい')).toBe(true);
  });
});
