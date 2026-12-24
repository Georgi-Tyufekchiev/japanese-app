import { englishForm, ingOf, pastOf } from '@/utils/formEnglish';

describe('englishForm', () => {
  it.each<[string, string[], boolean, string | null]>([
    ['to eat', ['Potential / passive', 'Negative', 'Past'], true, "couldn't eat"],
    ['to read', ['Potential (can)', 'Polite past negative'], true, "couldn't read"],
    ['to say', ['Passive', 'Past'], true, 'was said'],
    ['to do', ['て-form', 'ている: is …ing / has …', 'Polite negative'], true, "isn't doing"],
    ['to wait', ['て-form', 'ている: is …ing / has …', 'Past'], true, 'was waiting'],
    ['to eat', ['て-form', 'ちゃう: completely (casual てしまう)', 'Past'], true, 'ended up eating'],
    ['to throw', ['て-form', 'ちゃう: completely (casual てしまう)', 'Command'], true, 'just throw!'],
    ['to throw', ['て-form', 'てしまう: completely', "Let's / I'll"], true, "let's just throw"],
    ['to forgive', ['Potential (can)', 'て-form', 'ちゃう: completely (casual てしまう)'], true, 'can forgive'],
    ['to go', ['Want to', 'Negative'], true, "don't want to go"],
    ['to know', ['Negative', 'ねえ: not (rough ない)'], true, "don't know"],
    ['to think', ['Negative', 'ん: not (casual ない)'], true, "don't think"],
    ['to know', ['Negative', 'ん: not (casual ない)', 'Past'], true, "didn't know"],
    ['to believe', ['Potential (can, ら dropped)', 'Negative'], true, "can't believe"],
    ['to do', ['て-form', 'てらっしゃる: is …ing, honorific (casual ていらっしゃる)'], true, 'is doing'],
    ['to do', ['て-form', 'とく: in advance (casual ておく)', 'なきゃ: must (casual)'], true, 'must do in advance'],
    ['to run away', ['て-form', 'てはいけない: must not …'], true, 'must not run away'],
    ['to open', ['て-form', 'てもいい: may …'], true, 'may open'],
    ['to arrive', ['たら: if / when'], true, 'if … arrive'],
    ['to go', ["Let's / I'll"], true, "let's go"],
    ['to laugh', ['て-form', 'ている: is …ing / has …', 'Want to'], true, 'want to be laughing'],
    ['to count', ['て-form'], true, 'count and …'],
    ['strong', ['Becomes', 'Potential (can)'], false, 'can become strong'],
    ['difficult', ['すぎる: too', 'て-form'], false, 'is too difficult and …'],
    ['difficult', ['Negative', 'Past'], false, "wasn't difficult"],
    ['to get angry', ['Passive'], true, null],
    ['quick', ['Adverb (く)'], false, null],
  ])('%s + %j', (gloss, steps, verb, expected) => {
    expect(englishForm(gloss, steps, verb)).toBe(expected);
  });
});

describe('English inflection', () => {
  it.each([
    ['stop', 'stopped', 'stopping'],
    ['try', 'tried', 'trying'],
    ['make', 'made', 'making'],
    ['look at', 'looked at', 'looking at'],
    ['visit', 'visited', 'visiting'],
    ['die', 'died', 'dying'],
  ])('%s', (verb, past, ing) => {
    expect(pastOf(verb)).toBe(past);
    expect(ingOf(verb)).toBe(ing);
  });
});
