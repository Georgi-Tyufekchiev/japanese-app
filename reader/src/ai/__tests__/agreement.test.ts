import { describe, expect, it } from 'vitest';

import { usableTranslation } from '../translate';

/** Right English, some of it without an obvious "not": none of these should be refused. */
const RIGHT: [string, string][] = [
  ['肉は食べない。', 'I don’t eat meat.'],
  ['朝ご飯を食べなかった。', 'I skipped breakfast.'],
  ['知らない。', 'Beats me.'],
  ['そんなこと知らないよ。', 'How would I know that?'],
  ['分からない。', 'I have no idea.'],
  ['信じられない。', 'Unbelievable!'],
  ['時間が足りない。', 'We’re running out of time.'],
  ['眠れない。', 'I’m still wide awake.'],
  ['雨が止まない。', 'The rain keeps coming down.'],
  ['俺は負けない。', 'I refuse to lose.'],
  ['絶対に許さない。', 'You’ll pay for this.'],
  ['覚えていない。', 'It’s all a blank to me.'],
  ['彼は来なかった。', 'He failed to show up.'],
  ['まだ終わっていない。', 'It’s still going.'],
  ['お酒は飲みません。', 'I stay away from alcohol.'],
  ['行きません。', 'I’m not going.'],
  ['すみません、分かりません。', 'Sorry, I don’t understand.'],
  ['何も見えない。', 'I can’t see a thing.'],
  ['誰もいない。', 'There’s nobody here.'],
  ['もう我慢できない。', 'I’ve had it.'],
  ['そんなはずはない。', 'That can’t be.'],
  ['仕方がない。', 'Oh well.'],
  ['つまらない。', 'This is boring.'],
  ['危ない！', 'Watch out!'],
  ['お金が少ない。', 'Money is tight.'],
  ['もったいない。', 'What a waste.'],
  ['行かないと。', 'I have to go.'],
  ['勉強しなければならない。', 'I must study.'],
  ['食べなきゃ。', 'I have to eat.'],
  ['明日までに出さなくてはいけない。', 'It’s due by tomorrow.'],
  ['行かないわけにはいかない。', 'I have to go.'],
  ['できないことはない。', 'I can manage it, sort of.'],
  ['これしかない。', 'This is all there is.'],
  ['あいつは嘘しか言わない。', 'All he ever tells is lies.'],
  ['一緒に行かない？', 'Want to come with me?'],
  ['食べないの？', 'Aren’t you eating?'],
  ['映画を見に行きませんか。', 'Shall we go and see a film?'],
  ['いいじゃない。', 'Sounds good to me.'],
  ['雨かもしれない。', 'It might rain.'],
  ['行くに違いない。', 'I’m sure he’ll go.'],
  ['たまらない。', 'This is the best!'],
  ['とんでもない。', 'Far from it.'],
  ['くだらない。', 'What rubbish.'],
  ['そうとは限らない。', 'That’s open to question.'],
  ['気にしないで。', 'Don’t worry about it.'],
  ['泣かないで。', 'Dry your eyes.'],
  ['行かないでくれ。', 'Stay with me.'],
  ['忘れないでね。', 'Remember, okay?'],
  ['情けない。', 'How pathetic.'],
  ['切ない。', 'It aches.'],
  ['君がいないと寂しい。', 'I’m lonely when you’re gone.'],
  ['仕事が終わらない。', 'The work goes on and on.'],
  ['声が出ない。', 'My voice is gone.'],
  ['意味が分からないよ。', 'You’ve lost me.'],
  ['私は学生ではありません。', 'I’m no student.'],
  ['全然面白くない。', 'That’s anything but funny.'],
  ['そんなに高くない。', 'It’s fairly cheap.'],
  ['好きじゃない。', 'I could do without it.'],
  ['元気？', 'How are you?'],
  ['え？', 'Huh?'],
  ['どこに行くの？', 'Where are you off to?'],
  ['本当にいいの？', 'Are you sure about this?'],
  ['行こう？', 'Shall we go?'],
  ['何で泣いてるの？', 'What are you crying for?'],
  ['明日来られる？', 'Can you come tomorrow?'],
  ['大丈夫？', 'You okay?'],
  ['俺がそんなことすると思う？', 'As if I would ever do that.'],
  ['誰が行くもんか！', 'Like I’d ever go!'],
  ['昨日は雨でした。', 'It rained yesterday.'],
  ['もう食べた。', 'I’ve already eaten.'],
];

/** English that drops the "not" or answers the question. Only the ません ones are meant to be caught. */
const WRONG: [string, string][] = [
  ['肉は食べない。', 'I eat meat.'],
  ['行かなかった。', 'I went.'],
  ['俺は負けない。', 'I will lose.'],
  ['彼は来ません。', 'He is coming.'],
  ['何も見えない。', 'I can see everything.'],
  ['分からない。', 'I understand.'],
  ['お酒は飲みません。', 'I drink alcohol.'],
  ['大丈夫？', 'I am fine.'],
  ['どこに行くの？', 'Let me tell you where I go.'],
  ['明日来られる？', 'I can come tomorrow.'],
];

/**
 * The list the checks were judged on (made up, many of them English that says "not" or asks in another way). A check of
 * plain ない endings refused 17 of the right ones, and "the English needs a ?" one: neither was kept.
 */
describe('negation and question agreement', () => {
  const usable = ([text, english]: [string, string]) => usableTranslation(english, { text });

  it('refuses almost no right English', () => {
    expect(RIGHT.length).toBeGreaterThanOrEqual(60);
    expect(RIGHT.filter((pair) => !usable(pair)).map(([ja]) => ja)).toEqual(['お酒は飲みません。']);
  });

  it('catches a ません line translated without its "not", and no other kind', () => {
    expect(WRONG.filter((pair) => !usable(pair)).map(([ja]) => ja)).toEqual(['彼は来ません。', 'お酒は飲みません。']);
  });
});
