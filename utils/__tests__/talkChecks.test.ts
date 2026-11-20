import { attemptsNote, echoes, MODEL_ERRORS, modelErrorMessage, problemLabel, replyProblems, TALK_RETRIES, type ReplyContext } from '../talkChecks';

const start: ReplyContext = { partner: [], learner: null, patterns: [], lesson: 9 };
const reply = (text: string, question = '') => ({ text, question });

describe('replyProblems', () => {
  it('passes a clean turn', () => {
    expect(replyProblems(reply('こんにちは。週末は何をしますか？', '週末は何をしますか？'), start)).toEqual([]);
  });

  it('finds English and romaji, full-width letters too', () => {
    // The iPad's first line (2.16.2).
    const mixed = 'Hello! こんにちは。 How are you today? あなたは今日、お元気ですか?';
    expect(replyProblems(reply(mixed), start)).toEqual([{ kind: 'latin' }]);
    expect(replyProblems(reply('ｇｅｎｋｉですか'), start)).toEqual([{ kind: 'latin' }]);
  });

  it('finds a question asked before, whole or inside a longer one', () => {
    const partner = [reply('こんにちは。あなたは元気ですか？', 'あなたは元気ですか？')];
    const context = { ...start, partner, learner: 'はい、元気です。' };
    expect(replyProblems(reply('そうですか。あなたは元気ですか？', 'あなたは元気ですか？'), context)).toEqual([
      { kind: 'repeat', line: 'あなたは元気ですか？' },
    ]);
    expect(replyProblems(reply('よかったです。元気ですか？', '元気ですか？'), context)).toEqual([
      { kind: 'repeat', line: 'あなたは元気ですか？' },
    ]);
    // Punctuation, spaces and katakana / hiragana don't hide a repeat.
    expect(replyProblems(reply('あなたは 元気 ですか', ''), context)).toEqual([{ kind: 'repeat', line: 'あなたは元気ですか？' }]);
    expect(replyProblems(reply('いいですね。何が好きですか？', '何が好きですか？'), context)).toEqual([]);
  });

  it('finds the learner’s line said back, even without a particle', () => {
    // The learner said 日本語勉強しています。and the partner answered with it.
    const context = { ...start, learner: '日本語勉強しています。' };
    expect(replyProblems(reply('こんにちは！日本語を勉強しています。'), context)).toEqual([{ kind: 'echo' }]);
    expect(replyProblems(reply('すごいですね。毎日勉強しますか？', '毎日勉強しますか？'), context)).toEqual([]);
    // A short answer (はい) is never an echo.
    expect(echoes('はい、そうですか。', 'はい')).toBe(false);
  });

  it('finds grammar past the learner’s lesson, not grammar outside the book, and none without a lesson', () => {
    const patterns = [
      { name: '〜ます', lesson: 4 },
      { name: '〜て', lesson: 14 },
      { name: '〜ている', lesson: 14 },
      { name: 'outside', lesson: null },
    ];
    expect(replyProblems(reply('何をしていますか？'), { ...start, patterns })).toEqual([{ kind: 'grammar', patterns: ['〜て', '〜ている'] }]);
    expect(replyProblems(reply('何をしていますか？'), { ...start, patterns, lesson: null })).toEqual([]);
    expect(replyProblems(reply('何をしていますか？'), { ...start, patterns, lesson: 14 })).toEqual([]);
  });

  it('calls a turn without Japanese empty', () => {
    expect(replyProblems(reply('。'), start)).toEqual([{ kind: 'empty' }]);
  });
});

describe('the line’s test info', () => {
  it('names the retries and their reasons, and what the kept attempt still has', () => {
    expect(TALK_RETRIES).toBe(2);
    expect(attemptsNote([], [])).toBeNull();
    expect(attemptsNote([[{ kind: 'repeat', line: 'x' }]], [])).toBe('1 retry: repeat');
    expect(attemptsNote([[{ kind: 'latin' }], [{ kind: 'latin' }, { kind: 'echo' }]], [{ kind: 'grammar', patterns: ['〜ている'] }])).toBe(
      '2 retries: English, echo · still grammar 〜ている',
    );
    expect(problemLabel({ kind: 'grammar', patterns: ['〜て', '〜ている'] })).toBe('grammar 〜て · 〜ている');
  });
});

describe('modelErrorMessage', () => {
  it('says what a known failure means, else gives the native text', () => {
    expect(modelErrorMessage({ error: 'contextWindow', message: 'exceededContextWindowSize(…)' })).toBe(MODEL_ERRORS.contextWindow);
    expect(modelErrorMessage({ error: 'generation', message: 'Something odd' })).toBe('Something odd');
  });
});
