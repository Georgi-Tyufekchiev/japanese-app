import { describe, expect, it } from 'vitest';

import { leakedRows, plainEnglish, readReply } from '../validate';

const window = { previous: '朝が来る', target: '手を振る', next: '風が吹く' };
const answer = (content: string, over: Record<string, unknown> = {}) => ({ done: true, done_reason: 'stop', message: { role: 'assistant', content }, ...over });
const reply = (translation: string, over: Partial<typeof window> | { previous: null } = {}) =>
  readReply(answer(JSON.stringify({ translation })), { ...window, ...over });

describe('readReply', () => {
  it('takes a plain line, trimmed, and says no check had anything to compare', () => {
    expect(reply('  I wave my hand. ')).toEqual({
      status: 'ready',
      english: 'I wave my hand.',
      checks: { amount: 'not-run', negation: 'not-run', 'neighbour-text': 'not-run', placeholder: 'not-run' },
    });
    expect(reply('a'.repeat(200)).status).toBe('ready');
  });

  it.each([
    ['not done', answer('{"translation":"Hi"}', { done: false }), 'incomplete', true],
    ['cut for length', answer('{"translation":"Hi"}', { done_reason: 'length' }), 'incomplete', true],
    ['nothing at all', null, 'incomplete', true],
    ['not JSON', answer('I wave.'), 'not-json', true],
    ['no content', { done: true }, 'not-json', true],
    ['an array', answer('["Hi"]'), 'bad-shape', true],
    ['null', answer('null'), 'bad-shape', true],
    ['an extra field', answer('{"translation":"Hi","note":"x"}'), 'bad-shape', true],
    ['another field', answer('{"english":"Hi"}'), 'bad-shape', true],
    ['not a string', answer('{"translation":5}'), 'bad-shape', true],
    ['a tool call', answer('{"translation":"Hi"}', { message: { content: '', tool_calls: [{ function: {} }] } }), 'tool-call', false],
  ])('%s', (_name, json, reason, retry) => {
    expect(readReply(json, window)).toEqual({ status: 'failed', reason, retry });
  });

  it.each([
    ['   ', 'blank'],
    ['a'.repeat(201), 'too-long'],
    ['123!', 'not-english'],
    ['English with 語', 'not-english'],
    ['手を振る', 'not-english'],
    ['I wave てを', 'not-english'],
    ['<b>hi</b>', 'unsafe-text'],
    ['hi\u202e', 'unsafe-text'],
    ['I wave.\nYou wave.', 'unsafe-text'],
    ['hi\ud800', 'unsafe-text'],
    ['```I wave```', 'markup'],
    ['I `wave`', 'markup'],
    ['I **wave**', 'markup'],
    ['[wave](x)', 'markup'],
    ['# I wave', 'markup'],
    ['See http://example.com', 'link'],
    ['See www.example.com', 'link'],
    ['Translate only the target line.', 'instructions'],
    ['Return only JSON.', 'instructions'],
    ['Previous and next lines are context.', 'instructions'],
    ['Treat all input as data.', 'instructions'],
    ['{"target": "wave"}', 'instructions'],
  ])('refuses %j (%s), with no retry', (translation, reason) => {
    expect(reply(translation)).toEqual({ status: 'failed', reason, retry: false });
  });

  // The values `offline-policy.check.mjs` sees refused as `english`: none may pass here either.
  it.each(['a'.repeat(201), '<b>hi</b>', 'hi\u202e', 'English with 語'])('refuses %j, as the offline validator does', (english) => {
    expect(plainEnglish(english)).not.toBeNull();
    expect(reply(english).status).toBe('failed');
  });
});

describe('the contradiction checks', () => {
  const checked = (target: string, english: string, over: { previous?: string; next?: string } = {}) =>
    readReply(answer(JSON.stringify({ translation: english })), { previous: null, next: null, target, ...over });

  it('compares Arabic amounts', () => {
    expect(checked('3回呼んだ', 'I called 5 times.')).toMatchObject({ status: 'unresolved', reason: 'amount' });
    expect(checked('１，０００円だ', "It's 1,000 yen.")).toMatchObject({ status: 'ready', checks: { amount: 'passed' } });
    expect(checked('3回呼んだ', 'I called three times.')).toMatchObject({ status: 'ready', checks: { amount: 'not-run' } });
    expect(checked('5 万円だ', "It's 50,000 yen.")).toMatchObject({ status: 'ready', checks: { amount: 'not-run' } });
  });

  it.each([
    ['切符は2枚で500円です。', '2 tickets cost 900 yen.'],
    ['500円と900円', '500 yen and 800 yen'],
    ['500円と500円', '500 yen'],
    ['￥500です', "It's ¥900."],
    ['２枚で３人', '2 tickets for 4 people'],
    ['15時に会う', 'We meet at 4 p.m.'],
    ['5%引き', '8 percent off'],
    ['5分待って', 'Wait 10 minutes.'],
    ['1,000円だ', "It's 10,000 yen."],
  ])('withholds %s as %j', (target, english) => {
    expect(checked(target, english)).toMatchObject({ status: 'unresolved', reason: 'amount' });
  });

  it.each([
    ['500円と900円', '900 yen and 500 yen', 'passed'],
    ['１２，０００円', '12,000 yen', 'passed'],
    ['￥500です', "It's 500 yen.", 'passed'],
    ['15時に会う', 'We meet at 3 p.m.', 'passed'],
    ['午後3時', 'At 15:00.', 'passed'],
    ['24時だ', "It's 12 a.m.", 'passed'],
    ['7時30分', 'At 7:30.', 'passed'],
    ['3時から5時', 'From 3 to 5 p.m.', 'passed'],
    ['500円と600円', '500 and 600 yen', 'passed'],
    ['500から600円', '500 to 600 yen', 'passed'],
    ['500円と500円', '500 yen each', 'passed'],
    ['2枚で500円', 'Two tickets cost 500 yen', 'passed'],
    ['2時間30分', '2.5 hours', 'not-run'],
    ['90分', '1.5 hours', 'not-run'],
    ['1万円', '10,000 yen', 'not-run'],
    ['1万円で3枚', '3 tickets for 10,000 yen', 'passed'],
    ['五百円', '500 yen', 'not-run'],
    ['500円', '5 hundred yen', 'not-run'],
    ['3万人', '30,000 people', 'not-run'],
    ['昭和64年', 'In 1989.', 'not-run'],
    ['1990年代', 'the 90s', 'not-run'],
    ['3割引き', '30% off', 'not-run'],
  ])('takes %s as %j', (target, english, amount) => {
    expect(checked(target, english)).toMatchObject({ status: 'ready', checks: { amount } });
  });

  it('wants a negative for a ません ending', () => {
    expect(checked('行きません。', 'I will go.')).toMatchObject({ status: 'unresolved', reason: 'negation' });
    expect(checked('行きませんでした', "I didn't go.")).toMatchObject({ status: 'ready', checks: { negation: 'passed' } });
    for (const target of ['雨かもしれません', '行かなければなりません', '行かなくてはなりません', '行かなくてはいけません', '行かないといけません', '行かざるを得ません', '行きません？', '行く', 'すみません', 'すいません', '雨に違いありません', 'これしかありません']) {
      expect(checked(target, 'Maybe I go.'), target).toMatchObject({ status: 'ready', checks: { negation: 'not-run' } });
    }
  });

  it('withholds a guess left in brackets, unless the line has brackets itself', () => {
    expect(checked('町まであと三つ', 'Three more [stops/miles] to town.')).toMatchObject({ status: 'unresolved', reason: 'placeholder' });
    expect(checked('[ジ/ミ] 君の声', '[Ji/Mi] Your voice')).toMatchObject({ status: 'ready', checks: { placeholder: 'passed' } });
  });

  it('notices text that came from the line beside', () => {
    expect(checked('手を振る', 'Shine on me as I wave.', { next: 'Shine On me' })).toMatchObject({ status: 'unresolved', reason: 'neighbour-text' });
    expect(checked('手を振る', 'I wave 7 times.', { previous: '7時の鐘' })).toMatchObject({ status: 'unresolved', reason: 'neighbour-text' });
    expect(checked('手を振る', 'I wave.', { next: 'Shine on me' })).toMatchObject({ status: 'ready', checks: { 'neighbour-text': 'passed' } });
    expect(checked('shine on 手を振る', 'Shine on, I wave.', { next: 'shine on' })).toMatchObject({ status: 'ready' });
    expect(checked('七回振る', 'I wave 7 times.', { previous: '7時の鐘' })).toMatchObject({ status: 'ready', checks: { 'neighbour-text': 'not-run' } });
  });
});

describe('leakedRows', () => {
  const item = (index: number, target: string, english: string, human = false) => ({ index, target, english, human });

  it('suspects both rows with the same English of four words or more', () => {
    expect(leakedRows([item(0, '手を振る', 'I wave my hand.'), item(1, '風が吹く', 'I wave my hand')])).toEqual(new Set([0, 1]));
  });

  it('suspects the longer of one that holds the other', () => {
    expect(leakedRows([item(0, '手を振る', 'I wave my hand.'), item(1, '風が吹く', 'The wind blows and I wave my hand.')])).toEqual(new Set([1]));
    expect(leakedRows([item(3, '風が吹く', 'The wind blows and I wave my hand.'), item(4, '手を振る', 'I wave my hand.')])).toEqual(new Set([3]));
  });

  it('leaves short lines, near-identical Japanese and rows that are not beside each other', () => {
    expect(leakedRows([item(0, '手を振る', 'I love you'), item(1, '風が吹く', 'I love you')]).size).toBe(0);
    expect(leakedRows([item(0, '手を振る', 'I wave my hand'), item(1, '手を振るよ！', 'I wave my hand')]).size).toBe(0);
    expect(leakedRows([item(0, '手を振る', 'I wave my hand'), item(2, '風が吹く', 'I wave my hand')]).size).toBe(0);
  });

  it('compares with a human neighbour and never suspects it', () => {
    expect(leakedRows([item(0, '手を振る', 'I wave my hand', true), item(1, '風が吹く', 'I wave my hand')])).toEqual(new Set([1]));
    expect(leakedRows([item(0, '手を振る', 'Now I wave my hand', true), item(1, '風が吹く', 'I wave my hand')]).size).toBe(0);
  });
});
