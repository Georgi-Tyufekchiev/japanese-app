import { deinflect, matchesConjugation } from '@/utils/deinflect';

/** The steps that lead from `term` (of a class matching `code`) to `text`, or null if not found. */
function stepsTo(text: string, term: string, code: string): string[] | null {
  const found = deinflect(text).find((d) => d.term === term && matchesConjugation(d.type, code));
  return found ? found.steps : null;
}

describe('deinflect', () => {
  it('always offers the text itself first', () => {
    expect(deinflect('学校')[0]).toEqual({ term: '学校', type: null, steps: [] });
  });

  it('finds a ru-verb from its bare stem', () => {
    expect(stepsTo('見', '見る', 'v1')).toEqual(['ます-stem']);
    expect(stepsTo('書き', '書く', 'v5k')).toEqual(['ます-stem']);
  });

  it.each([
    ['食べます', '食べる', 'v1', ['Polite']],
    ['食べなかった', '食べる', 'v1', ['Negative', 'Past']],
    ['食べられなかった', '食べる', 'v1', ['Potential / passive', 'Negative', 'Past']],
    ['食べさせられた', '食べる', 'v1', ['Causative (make / let)', 'Potential / passive', 'Past']],
    ['書いた', '書く', 'v5k', ['Past']],
    ['書けない', '書く', 'v5k', ['Potential (can)', 'Negative']],
    ['書かされた', '書く', 'v5k', ['Made to (causative passive)', 'Past']],
    ['書いてしまった', '書く', 'v5k', ['て-form', 'てしまう: completely / regrettably', 'Past']],
    ['読んでいます', '読む', 'v5m', ['て-form', 'ている: is …ing / has …', 'Polite']],
    ['書きながら', '書く', 'v5k', ['ながら: while …ing']],
    ['飲みたくない', '飲む', 'v5m', ['Want to', 'Negative']],
    ['行って', '行く', 'v5k-s', ['て-form']],
    ['来なかった', '来る', 'vk', ['Negative', 'Past']],
    ['こなかった', 'くる', 'vk', ['Negative', 'Past']],
    ['しません', 'する', 'vs-i', ['Polite negative']],
    ['勉強した', '勉強する', 'vs-i', ['Past']],
    ['高くなかった', '高い', 'adj-i', ['Negative', 'Past']],
    ['よかった', 'いい', 'adj-ix', ['Past']],
    ['静かじゃなかった', '静か', 'adj-na', ['Negative', 'Past']],
    ['ありませんでした', 'ある', 'v5r-i', ['Polite past negative']],
    ['言わずに', '言う', 'v5u', ['ずに: without …ing']],
    ['知らぬ', '知る', 'v5r', ['ぬ: not (older style, songs)']],
    ['死なぬ', '死ぬ', 'v5n', ['ぬ: not (older style, songs)']],
    ['食べぬ', '食べる', 'v1', ['ぬ: not (older style, songs)']],
    ['せぬ', 'する', 'vs-i', ['ぬ: not (older style, songs)']],
    ['せずに', 'する', 'vs-i', ['ずに: without …ing']],
    ['こぬ', 'くる', 'vk', ['ぬ: not (older style, songs)']],
    ['飲んだり', '飲む', 'v5m', ['たり: things like …ing']],
    ['高くても', '高い', 'adj-i', ['て-form', 'ても: even if …']],
  ])('%s -> %s', (text, term, code, steps) => {
    expect(stepsTo(text, term, code)).toEqual(steps);
  });

  it('matches classes with their irregular members', () => {
    expect(matchesConjugation('v5k', 'v5k-s')).toBe(true);
    expect(matchesConjugation('v5r', 'v5r-i')).toBe(true);
    expect(matchesConjugation('adj-i', 'adj-ix')).toBe(true);
    expect(matchesConjugation('v1', 'v5r')).toBe(false);
    expect(matchesConjugation('te', 'v1')).toBe(false);
    expect(matchesConjugation(null, null)).toBe(true);
  });
});
