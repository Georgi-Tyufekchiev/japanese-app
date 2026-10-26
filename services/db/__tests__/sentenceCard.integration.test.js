/**
 * The sentence card's code-made parts (utils/sentenceCard.ts) over real breakdowns: phrases with their roles,
 * what describes what, the sentence type and the notes. Keep these passing when tuning the card or the
 * breakdown. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

/** "phrase[role]" for each phrase, then the type. */
const summary = (card) => `${card.phrases.map((p) => `${p.text}[${p.role}]`).join(' ')} | ${card.type.label}`;

describeIfBuilt('sentence card', () => {
  const breakdown = require('../breakdown');
  const { sentenceCards } = require('../../../utils/sentenceCard');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  const cardsOf = async (text) => sentenceCards((await breakdown.breakDownText(text)).pieces);

  it.each([
    ['私は毎朝コーヒーを飲みます。', '私は[topic] 毎朝[adverb] コーヒーを[object] 飲みます[predicate] | A statement · polite'],
    [
      '先生に言われたことを、まだ全然やっていません。',
      '先生に[case] 言われた[describes] ことを[object] まだ[adverb] 全然[adverb] やっていません[predicate] | A statement · polite',
    ],
    ['駅に着いたら、電話してください。', '駅に[case] 着いたら[condition] 電話してください[predicate] | A request · polite'],
    [
      'あの時嘘をついてごめんなさい。',
      'あの[describes] 時[adverb] 嘘を[object] ついて[connector] ごめんなさい[predicate] | An apology · polite',
    ],
    ['昨日、友達と映画を見に行きました。', '昨日[adverb] 友達と[case] 映画を[object] 見に[connector] 行きました[predicate] | A statement · polite'],
    ['日本に来てから、もう三年になります。', '日本に[case] 来てから[connector] もう[adverb] 三年に[case] なります[predicate] | A statement · polite'],
    ['そんなこと知らねえよ。', 'そんな[describes] こと[loose] 知らねえ[predicate] よ[ending] | A statement · rough'],
    ['逃げちゃダメだ。', '逃げちゃダメだ[predicate] | Telling someone not to · plain'],
    [
      '夜空に光る星を数えて、君を待っていた。',
      '夜空に[case] 光る[describes] 星を[object] 数えて[connector] 君を[object] 待っていた[predicate] | A statement · plain',
    ],
    ['窓を開けてもいいですか。', '窓を[object] 開けてもいいですか[predicate] | A question · polite'],
  ])('%s', async (text, expected) => {
    const [card] = await cardsOf(text);
    expect(summary(card)).toBe(expected);
  });

  it('gives each sentence its own card', async () => {
    const cards = await cardsOf('何してんの？早く行こうよ。');
    expect(cards.map((c) => c.type.label)).toEqual(['A question · casual', 'An invitation · plain']);
  });

  it('marks the clause before a noun, the passive with に and plain English forms', async () => {
    const [card] = await cardsOf('先生に言われたことを、まだ全然やっていません。');
    const said = card.phrases[1];
    expect(said).toMatchObject({ label: 'describes こと', clauseStart: 0, describes: 2, english: 'was said' });
    expect(card.phrases[0].label).toBe('by (who did it, passive)');
    expect(card.phrases[5].english).toBe("isn't doing");
    expect(card.notes).toEqual(
      expect.arrayContaining([
        expect.stringContaining('全然 + negative ✓'),
        '「先生に言われた」 describes こと: in Japanese the description comes before the noun.',
        expect.stringContaining('Passive: に marks who did the action'),
      ]),
    );
  });

  it('explains spoken forms', async () => {
    const [card] = await cardsOf('宿題やっとかなきゃ、明日怒られちゃう。');
    expect(card.type.label).toBe('Something that must be done · casual');
    expect(card.phrases[1].english).toBe('must do in advance');
    expect(card.notes).toContain('Spoken form: やっとかなきゃ → とく = ておく (in advance); なきゃ = must, casual.');
  });
});
