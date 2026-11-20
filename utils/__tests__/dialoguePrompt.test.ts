import type { Word } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';

import {
  AVOID_LESSONS,
  DIALOGUE_FIELDS,
  DIALOGUE_MAX_WORDS,
  DIALOGUE_OPTIONS,
  dialogueFromFields,
  dialogueLines,
  dialoguePrompt,
  estimateTokens,
  fitsContext,
  grammarAfter,
  grammarUpTo,
  HELP_OPTIONS,
  helpFields,
  helpLine,
  MODEL_CONTEXT_TOKENS,
  partnerLine,
  pickDialogueWords,
  pickTalkTopic,
  TALK_MEMORY,
  TALK_OPTIONS,
  TALK_RESUME,
  TALK_TOPICS,
  talkFields,
  talkHelpPrompt,
  talkInstructions,
  talkOpening,
  talkResumePrompt,
  talkRetryPrompt,
  talkTurnPrompt,
  usedWords,
  type DialogueSourceWord,
  type TalkSetup,
} from '../dialoguePrompt';
import { getPattern } from '../grammarPatterns';
import { lessonPatterns } from '../grammarPatterns';
import type { ReplyProblem } from '../talkChecks';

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

describe('the next lessons’ grammar, named to avoid', () => {
  it('holds the patterns of the next lessons, in course order, and none without a lesson', () => {
    const after = grammarAfter(9);
    expect(after.every((p) => p.mnn! > 9 && p.mnn! <= 9 + AVOID_LESSONS)).toBe(true);
    // What the model reached for at lesson 9 (〜ている, lesson 14) is named.
    expect(after.map((p) => p.id)).toEqual(expect.arrayContaining(['te-form', 'te-iru']));
    expect(grammarAfter(null)).toEqual([]);
  });

  it('goes into the dialogue’s prompt as “Do not use”', () => {
    const { prompt } = dialoguePrompt(['猫'], grammarUpTo(9), grammarAfter(9));
    expect(prompt).toMatch(/Do not use: .*〜ている/);
    expect(dialoguePrompt(['猫'], grammarUpTo(9)).prompt).not.toContain('Do not use');
  });
});

describe('the context window', () => {
  it('estimates a Japanese character as a token, Latin text by about four characters', () => {
    expect(estimateTokens('日本語')).toBe(3);
    expect(estimateTokens('abcdefgh')).toBe(2);
    expect(estimateTokens('猫 cat')).toBe(2);
  });

  it('keeps the largest dialogue request (15 long words, every lesson) well inside the window', () => {
    const words = Array.from({ length: DIALOGUE_MAX_WORDS }, (_, i) => `ありがとうございます${i}`);
    const request = dialoguePrompt(words, grammarUpTo(50), grammarAfter(42));
    expect(fitsContext(request, DIALOGUE_FIELDS, DIALOGUE_OPTIONS)).toBe(true);
    // A cap on every answer, so a runaway answer can't fill the window (4,090 tokens on the iPad).
    for (const options of [DIALOGUE_OPTIONS, TALK_OPTIONS, HELP_OPTIONS]) expect(options.maximumResponseTokens).toBeLessThanOrEqual(500);
    expect(fitsContext({ instructions: '猫'.repeat(MODEL_CONTEXT_TOKENS), prompt: '' }, [], TALK_OPTIONS)).toBe(false);
  });

  it('keeps a whole conversation’s instructions small, in both languages', () => {
    for (const language of ['en', 'ja'] as const) {
      const instructions = talkInstructions({ ...setup, patterns: grammarUpTo(50), avoid: grammarAfter(42), language });
      expect(estimateTokens(instructions)).toBeLessThan(1200);
    }
  });
});

describe('the dialogue as fields', () => {
  it('asks for a list of 4-6 lines', () => {
    expect(DIALOGUE_FIELDS).toEqual([expect.objectContaining({ name: 'lines', list: { min: 4, max: 6 } })]);
  });

  it('turns the lines into A / B turns, keeping a speaker the model wrote and dropping lines without Japanese', () => {
    expect(dialogueFromFields(['こんにちは。', 'B: こんにちは、田中さん。', 'Hello!', '「元気ですか。」'])).toEqual([
      { speaker: 'A', text: 'こんにちは。' },
      { speaker: 'B', text: 'こんにちは、田中さん。' },
      { speaker: 'A', text: '元気ですか。' },
    ]);
  });
});

const setup: TalkSetup = {
  words: ['猫', '公園'],
  patterns: grammarUpTo(9),
  avoid: grammarAfter(9),
  topic: TALK_TOPICS[0],
  target: null,
  language: 'en',
};

describe('talk instructions', () => {
  it('gives the topic, how a turn goes, the grammar ceiling, what to avoid and the words', () => {
    const text = talkInstructions(setup);
    expect(text).toContain('The topic is the weekend (週末)');
    expect(text).toContain('react to the learner’s answer in a few words, then ask one new, different question');
    expect(text).toContain('No English, no romaji');
    expect(text).toContain('Never ask the same question twice');
    expect(text).toMatch(/Use only grammar a beginner knows: .*〜ます/);
    expect(text).toMatch(/Do not use: .*〜ている/);
    expect(text).toContain('猫、公園');
    expect(text).not.toContain('Practise this grammar');
  });

  it('can be written in simple Japanese instead', () => {
    const text = talkInstructions({ ...setup, language: 'ja' });
    expect(text).toContain('話題は「週末」です');
    expect(text).toContain('英語とローマ字は使いません');
    expect(text).toMatch(/使わない文法：.*〜ている/);
    expect(text).toContain('猫、公園');
    // Only the grammar's names (い- and な-adjectives) may hold Latin letters.
    expect(talkInstructions({ ...setup, patterns: [], avoid: [], language: 'ja' })).not.toMatch(/[A-Za-z]/);
  });

  it('names a target with its meaning and the book’s example', () => {
    const target = getPattern('masenka')!;
    const text = talkInstructions({ ...setup, patterns: grammarUpTo(14), target });
    expect(text).toContain('Practise this grammar: use 〜ませんか / 〜ましょう (won’t you …? / let’s …)');
    expect(text).toContain(target.example.ja);
    expect(talkInstructions({ ...setup, target, language: 'ja' })).toContain(target.example.ja);
  });

  it('falls back to the simplest grammar without a lesson', () => {
    expect(talkInstructions({ ...setup, patterns: [], avoid: [] })).toContain('Use only the simplest N5 grammar.');
    expect(talkInstructions({ ...setup, words: [] })).not.toContain('Bring in');
  });
});

describe('talk turns', () => {
  it('asks for a reaction and one question, as fields, in either language', () => {
    expect(talkFields('en').map((f) => f.name)).toEqual(['reaction', 'question']);
    expect(talkFields('ja').map((f) => f.name)).toEqual(['reaction', 'question']);
    expect(talkFields('ja').every((f) => !/[A-Za-z]/.test(f.description))).toBe(true);
  });

  it('opens on the topic, then answers each learner line', () => {
    expect(talkOpening(TALK_TOPICS[1], 'en')).toBe('Greet the learner and ask a first simple question about food.');
    expect(talkOpening(TALK_TOPICS[1], 'ja')).toContain('「食べ物」');
    expect(talkTurnPrompt('公園に行きます。', 'en')).toBe('The learner said: 「公園に行きます。」\nReact in a few words, then ask one new question.');
    expect(talkTurnPrompt('公園に行きます。', 'ja')).toContain('相手：「公園に行きます。」');
  });

  it('picks a topic from any number', () => {
    expect(pickTalkTopic(0)).toBe(TALK_TOPICS[0]);
    expect(pickTalkTopic(TALK_TOPICS.length + 2.7)).toBe(TALK_TOPICS[2]);
    expect(pickTalkTopic(-1)).toBe(TALK_TOPICS[TALK_TOPICS.length - 1]);
  });

  it('asks again naming what was wrong', () => {
    const problems: ReplyProblem[] = [
      { kind: 'latin' },
      { kind: 'repeat', line: '元気ですか？' },
      { kind: 'echo' },
      { kind: 'grammar', patterns: ['〜て', '〜ている'] },
    ];
    const en = talkRetryPrompt(problems, 'en');
    expect(en.split('\n')).toEqual([
      'Write your turn again.',
      'Use only Japanese: no English, no romaji.',
      'You already asked 「元気ですか？」: ask something new.',
      'Don’t say the learner’s words back: react to them.',
      'Don’t use this grammar yet: 〜て、〜ている. Use simpler grammar.',
    ]);
    const ja = talkRetryPrompt(problems, 'ja');
    expect(ja).toContain('「元気ですか？」はもう聞きました');
    expect(ja).toContain('〜て、〜ている');
    expect(talkRetryPrompt([{ kind: 'empty' }], 'en')).toContain('Answer in Japanese.');
  });

  it('starts a new session from the latest turns and the prompt that didn’t fit', () => {
    const turns = Array.from({ length: TALK_RESUME + 2 }, (_, i) => ({
      by: i % 2 === 0 ? ('partner' as const) : ('learner' as const),
      text: `行${i}`,
    }));
    const prompt = talkResumePrompt(turns, 'NEXT', 'en').split('\n');
    expect(prompt[0]).toBe('The conversation so far:');
    expect(prompt).toHaveLength(TALK_RESUME + 2);
    expect(prompt[1]).toBe('You: 行2');
    expect(prompt[prompt.length - 2]).toBe(`Learner: 行${TALK_RESUME + 1}`);
    expect(prompt[prompt.length - 1]).toBe('NEXT');
    expect(talkResumePrompt(turns, 'NEXT', 'ja')).toContain('相手: 行');
  });
});

describe('partnerLine', () => {
  it('joins the reaction and the question into one line, the question kept apart', () => {
    expect(partnerLine({ reaction: 'そうですか', question: '週末は何をしますか？' })).toEqual({
      text: 'そうですか。週末は何をしますか？',
      question: '週末は何をしますか？',
    });
    expect(partnerLine({ reaction: 'いいですね！', question: '誰と行きますか。' }).text).toBe('いいですね！誰と行きますか。');
  });

  it('takes off speaker names and quotes, and drops a field without Japanese', () => {
    expect(partnerLine({ reaction: 'A: 「こんにちは。」', question: 'Hello!' })).toEqual({ text: 'こんにちは。', question: '' });
    expect(partnerLine({ question: '何が好きですか。' })).toEqual({ text: '何が好きですか。', question: '何が好きですか。' });
    expect(partnerLine({ reaction: 3 })).toEqual({ text: '', question: '' });
  });
});

describe('Help', () => {
  const target = getPattern('masenka')!;
  const turns = [
    { by: 'partner' as const, text: 'こんにちは。週末は何をしますか。' },
    { by: 'learner' as const, text: '公園に行きます。' },
  ];

  it('asks for the learner’s next answer, with the partner as Partner', () => {
    const { instructions, prompt } = talkHelpPrompt(['公園'], [], turns, target);
    expect(instructions).toContain('the learner could say');
    expect(prompt).toContain('Partner: こんにちは。週末は何をしますか。');
    expect(prompt).toContain('Learner: 公園に行きます。');
    expect(prompt).toContain('If it fits, use 〜ませんか / 〜ましょう');
    expect(prompt.endsWith('Write the learner’s next answer.')).toBe(true);
  });

  it('carries at most the latest turns, and can be written in Japanese', () => {
    const many = Array.from({ length: TALK_MEMORY + 3 }, (_, i) => ({ by: 'learner' as const, text: `行${i}` }));
    expect(talkHelpPrompt([], [], many).prompt).not.toContain('行2\n');
    const ja = talkHelpPrompt(['公園'], grammarUpTo(3), turns, null, 'ja');
    expect(ja.prompt).toContain('相手: こんにちは。週末は何をしますか。');
    expect(ja.prompt).toContain('学生: 公園に行きます。');
    expect(helpFields('ja')[0].name).toBe('answer');
  });

  it('reads the answer from its field', () => {
    expect(helpLine({ answer: 'B: はい、行きます。' })).toBe('はい、行きます。');
    expect(helpLine({ answer: 'Yes.' })).toBeNull();
    expect(helpLine({})).toBeNull();
  });
});
