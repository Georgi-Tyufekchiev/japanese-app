import { contentStems, matchSense, stem } from '@/utils/senseMatch';

const senses = (...glosses: string[][]) => glosses.map((g) => ({ pos: ['n'], glosses: g }));

const HANASHI = senses(['talk', 'speech', 'chat'], ['tale', 'story', 'fable']);
const TORU = senses(
  ['to take', 'to pick up', 'to grab', 'to catch', 'to hold'],
  ['to get', 'to obtain', 'to acquire', 'to win', 'to receive', 'to earn', 'to take (e.g. a vacation)'],
  ['to remove', 'to get rid of', 'to take off'],
  ['to take away', 'to steal', 'to rob'],
);

describe('stem', () => {
  it('meets the forms of a word on both sides', () => {
    expect(stem('making')).toBe(stem('make'));
    expect(stem('made')).toBe(stem('make'));
    expect(stem('stories')).toBe(stem('story'));
    expect(stem('stopped')).toBe(stem('stop'));
    expect(stem('saw')).toBe(stem('see'));
    expect(stem('satisfied')).toBe(stem('satisfaction'));
    expect(stem('appointment')).toBe(stem('appoint'));
  });
});

describe('contentStems', () => {
  it('drops stop words, possessives and contractions', () => {
    expect(contentStems("He doesn't see his family's house.")).toEqual([stem('see'), stem('family'), stem('house')]);
    expect(contentStems('to give (esp. to someone)')).toEqual([]);
  });
});

describe('matchSense', () => {
  it('names the sense whose own gloss words are in the English', () => {
    expect(matchSense(HANASHI, 'His story made us laugh.')).toBe(1);
    expect(matchSense(HANASHI, 'We had a long chat.')).toBe(0);
    expect(matchSense(TORU, 'Somebody stole my bag.')).toBe(3);
    expect(matchSense(TORU, 'She removed her coat.')).toBe(2);
  });

  it('answers nothing when no sense clearly wins', () => {
    expect(matchSense(HANASHI, 'It was boring.')).toBeNull();
    // "take" is in several senses (and a light verb): it never decides.
    expect(matchSense(TORU, 'Take it.')).toBeNull();
    // One word each for two senses: a tie.
    expect(matchSense(HANASHI, 'A story told in a chat.')).toBeNull();
  });

  it('needs English and a choice', () => {
    expect(matchSense(HANASHI, '')).toBeNull();
    expect(matchSense(HANASHI, null)).toBeNull();
    expect(matchSense(senses(['tale', 'story']), 'A story.')).toBeNull();
  });

  it('leaves particles and explaining glosses alone', () => {
    const wo = [
      { pos: ['prt'], glosses: ['indicates direct object of action'] },
      { pos: ['prt'], glosses: ['indicates time (period) over which action takes place'] },
    ];
    expect(matchSense(wo, 'He took time over the action.')).toBeNull();
    const mono = senses(['thing', 'object'], ['used to indicate a common occurrence in the past']);
    expect(matchSense(mono, 'He used to come here.')).toBeNull();
  });

  it('gives words in brackets half weight', () => {
    // A bracketed hint alone is not enough to win.
    expect(matchSense(TORU, 'I want a vacation.')).toBeNull();
    expect(matchSense(TORU, 'I earned a vacation.')).toBe(1);
  });

  it('takes out the English words that belong to the line\'s other words', () => {
    const bakari = senses(['only', 'merely', 'nothing but'], ['always', 'constantly']);
    const itsumo = senses(['always', 'all the time', 'at all times']);
    expect(matchSense(bakari, 'He is always watching TV.')).toBe(1);
    expect(matchSense(bakari, 'He is always watching TV.', [itsumo])).toBeNull();
  });
});
