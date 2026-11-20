import type { Word } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';

import {
  DIALOGUE_MAX_WORDS,
  dialogueLines,
  dialoguePrompt,
  grammarUpTo,
  pickDialogueWords,
  TALK_MEMORY,
  talkHelpPrompt,
  talkPrompt,
  talkReply,
  usedWords,
  type DialogueSourceWord,
} from '../dialoguePrompt';
import { getPattern } from '../grammarPatterns';
import { lessonPatterns } from '../grammarPatterns';

const w = (id: number, form: string, knowledge: DialogueSourceWord['knowledge']): DialogueSourceWord => ({ id, form, knowledge });

describe('pickDialogueWords', () => {
  it('takes known words first, then studied, then new, in source order, one per form', () => {
    const words = [w(1, '猫', 'new'), w(2, '犬', 'known'), w(3, '公園', 'learning'), w(4, '本', 'known'), w(5, '犬', 'learning')];
    expect(pickDialogueWords(words).map((x) => x.form)).toEqual(['犬', '本', '公園', '猫']);
  });

  it('keeps at most about 15', () => {
    const many = Array.from({ length: 40 }, (_, i) => w(i, `語${i}`, 'new'));
    expect(pickDialogueWords(many)).toHaveLength(DIALOGUE_MAX_WORDS);
    expect(DIALOGUE_MAX_WORDS).toBe(15);
  });
});

describe('grammarUpTo', () => {
  it('holds the patterns of lessons 1 to N, in course order', () => {
    const up = grammarUpTo(5);
    for (let lesson = 1; lesson <= 5; lesson += 1) expect(up).toEqual(expect.arrayContaining(lessonPatterns(lesson)));
    expect(up.every((p) => p.mnn !== null && p.mnn <= 5)).toBe(true);
    expect(up.map((p) => p.mnn)).toEqual([...up.map((p) => p.mnn)].sort((a, b) => a! - b!));
    expect(grammarUpTo(null)).toEqual([]);
  });
});

describe('dialoguePrompt', () => {
  it('asks for a short exchange around the words, with grammar no later than the lesson', () => {
    const { instructions, prompt } = dialoguePrompt(['猫', '公園', '静かな'], grammarUpTo(3));
    expect(instructions).toMatch(/Japanese/);
    expect(instructions).toMatch(/"A:" or "B:"/);
    expect(prompt).toContain('short, simple spoken exchange (4-6 lines) that uses as many of these words as is natural');
    expect(prompt).toContain('猫、公園、静かな');
    expect(prompt).toMatch(/Use only grammar a beginner knows: .*は/);
    // Named briefly: the title before its gloss.
    expect(prompt).not.toContain(' — ');
  });

  it('falls back to simple N5 grammar without a lesson', () => {
    expect(dialoguePrompt(['猫'], []).prompt).toContain('Use only the simplest N5 grammar.');
  });
});

describe('dialogueLines', () => {
  it('splits the answer into lines with their speakers', () => {
    const answer = ['**A:** こんにちは。', 'Ｂ：「こんにちは、田中さん。」', '', '- 田中：今日は暑いですね。', '1. A: はい、10:30に会いましょう。', 'Here is a dialogue.'].join(
      '\r\n',
    );
    expect(dialogueLines(answer)).toEqual([
      { speaker: 'A', text: 'こんにちは。' },
      { speaker: 'Ｂ', text: 'こんにちは、田中さん。' },
      { speaker: '田中', text: '今日は暑いですね。' },
      { speaker: 'A', text: 'はい、10:30に会いましょう。' },
    ]);
  });

  it('keeps a line without a speaker, and a time is not a speaker', () => {
    expect(dialogueLines('10:30に行きます。')).toEqual([{ speaker: null, text: '10:30に行きます。' }]);
  });
});

describe('usedWords', () => {
  it('names the prompt words a line uses, conjugated forms included, in prompt order', () => {
    const piece = (id: number, text: string): Piece => ({
      kind: 'word',
      text,
      start: 0,
      match: { word: { id, word: text } as Word, steps: [] },
      furigana: [],
      alternatives: [],
    });
    const words = [w(1, '行く', 'known'), w(2, '公園', 'new'), w(3, '猫', 'new')];
    expect(usedWords([piece(2, '公園'), piece(9, 'に'), piece(1, '行きます')], words)).toEqual(['行く', '公園']);
  });
});

describe('talkPrompt', () => {
  it('starts the conversation with the words and the grammar ceiling', () => {
    const { instructions, prompt } = talkPrompt(['猫', '公園'], grammarUpTo(3), []);
    expect(instructions).toContain('one short turn');
    expect(prompt).toContain('猫、公園');
    expect(prompt).toContain('Use only grammar a beginner knows');
    expect(prompt).toContain('Start the conversation');
  });

  it('carries the latest turns and asks for an answer to the learner', () => {
    const turns = Array.from({ length: TALK_MEMORY + 3 }, (_, i) => ({
      by: i % 2 === 0 ? ('partner' as const) : ('learner' as const),
      text: `行${i}`,
    }));
    const { prompt } = talkPrompt([], [], turns);
    expect(prompt).not.toContain('Bring in');
    expect(prompt).toContain('simplest N5 grammar');
    expect(prompt).not.toContain('行2\n');
    expect(prompt).toContain(`Learner: 行${TALK_MEMORY + 1}`);
    expect(prompt.endsWith('answering the learner.')).toBe(true);
  });
});

describe('talkReply', () => {
  it('takes the partner’s line without its speaker name', () => {
    expect(talkReply('A: こんにちは。猫が好きですか。')).toBe('こんにちは。猫が好きですか。');
    expect(talkReply('「はい、好きです。」')).toBe('はい、好きです。');
  });

  it('stops where the model starts writing the learner’s part', () => {
    expect(talkReply('A: 公園に行きますか。\nB: はい、行きます。\nA: いいですね。')).toBe('公園に行きますか。');
    expect(talkReply('こんにちは。\n今日は暑いですね。')).toBe('こんにちは。 今日は暑いですね。');
  });

  it('gives null without Japanese', () => {
    expect(talkReply('Sorry, I cannot help with that.')).toBeNull();
  });
});

describe('aiming at a pattern and helping the learner answer', () => {
  const target = getPattern('masenka')!;
  const turns = [
    { by: 'partner' as const, text: 'こんにちは。週末は何をしますか。' },
    { by: 'learner' as const, text: '公園に行きます。' },
  ];

  it('names the target with its meaning and the book’s example', () => {
    const { prompt } = talkPrompt(['公園'], grammarUpTo(14), turns, target);
    expect(prompt).toContain('Practise this grammar: use 〜ませんか / 〜ましょう (won’t you …? / let’s …)');
    expect(prompt).toContain(target.example.ja);
    expect(talkPrompt(['公園'], grammarUpTo(14), turns).prompt).not.toContain('Practise this grammar');
  });

  it('asks for the learner’s next answer, with the partner as Partner', () => {
    const { instructions, prompt } = talkHelpPrompt(['公園'], [], turns, target);
    expect(instructions).toContain('the learner could say');
    expect(prompt).toContain('Partner: こんにちは。週末は何をしますか。');
    expect(prompt).toContain('Learner: 公園に行きます。');
    expect(prompt).toContain('If it fits, use 〜ませんか / 〜ましょう');
    expect(prompt.endsWith('Write the learner’s next answer.')).toBe(true);
  });
});
