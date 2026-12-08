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
    // vs-s verbs: the written する forms, the godan-leaning ones' own, and both variants of each.
    ['関しない', '関する', 'vs-s', ['Negative']],
    ['関せず', '関する', 'vs-s', ['ず: not (written style)']],
    ['関せよ', '関する', 'vs-s', ['Command']],
    ['罰せよ', '罰する', 'vs-s', ['Command']],
    ['罰しろ', '罰する', 'vs-s', ['Command']],
    ['関しえない', '関する', 'vs-s', ['Potential (can)', 'Negative']],
    ['達し得る', '達する', 'vs-s', ['Potential (can)']],
    ['愛さない', '愛する', 'vs-s', ['Negative']],
    ['愛しない', '愛する', 'vs-s', ['Negative']],
    ['愛そう', '愛する', 'vs-s', ["Let's / I'll"]],
    ['愛しよう', '愛する', 'vs-s', ["Let's / I'll"]],
    ['愛せ', '愛する', 'vs-s', ['Command']],
    ['愛せよ', '愛する', 'vs-s', ['Command']],
    ['愛せる', '愛する', 'vs-s', ['Potential (can)']],
    ['発さず', '発する', 'vs-s', ['ず: not (written style)']],
    ['感情を害そう', '感情を害する', 'vs-s', ["Let's / I'll"]],
    // ずる verbs: ぜ before ず and in the command, じ as じる verbs.
    ['信ぜず', '信ずる', 'vz', ['ず: not (written style)']],
    ['信ぜぬ', '信ずる', 'vz', ['ぬ: not (older style, songs)']],
    ['信ぜよ', '信ずる', 'vz', ['Command']],
    ['信じない', '信ずる', 'vz', ['Negative']],
    ['信じず', '信ずる', 'vz', ['ず: not (written style)']],
    ['信じろ', '信ずる', 'vz', ['Command']],
    ['飲んだり', '飲む', 'v5m', ['たり: things like …ing']],
    ['高くても', '高い', 'adj-i', ['て-form', 'ても: even if …']],
    // Spoken forms (docs/breakdown.md 7.4).
    ['言ったって', '言う', 'v5u', ['たって: even if … (casual ても)']],
    ['読んだって', '読む', 'v5m', ['たって: even if … (casual ても)']],
    ['うるせえ', 'うるさい', 'adj-i', ['せえ: an い-adjective (rough さい)']],
    ['すげー', 'すごい', 'adj-i', ['げー: an い-adjective (rough ごい)']],
    ['食いてえ', '食う', 'v5u', ['Want to', 'てえ: an い-adjective (rough たい)']],
    ['わかんなかった', 'わかる', 'v5r', ['Negative', 'んない: not (casual らない)', 'Past']],
    ['わかんねえ', 'わかる', 'v5r', ['Negative', 'んない: not (casual らない)', 'ねえ: not (rough ない)']],
    ['信じれない', '信じる', 'v1', ['Potential (can, ら dropped)', 'Negative']],
    ['見れた', '見る', 'v1', ['Potential (can, ら dropped)', 'Past']],
    ['食べれます', '食べる', 'v1', ['Potential (can, ら dropped)', 'Polite']],
    ['来れなくなる', '来る', 'vk', ['Potential (can, ら dropped)', 'Negative', 'Becomes']],
    ['思わん', '思う', 'v5u', ['Negative', 'ん: not (casual ない)']],
    ['分からん', '分かる', 'v5r', ['Negative', 'ん: not (casual ない)']],
    ['知らんかった', '知る', 'v5r', ['Negative', 'ん: not (casual ない)', 'Past']],
    ['見ん', '見る', 'v1', ['Negative', 'ん: not (casual ない)']],
    ['せん', 'する', 'vs-i', ['Negative', 'ん: not (casual ない)']],
    ['こん', 'くる', 'vk', ['Negative', 'ん: not (casual ない)']],
    ['してらっしゃる', 'する', 'vs-i', ['て-form', 'てらっしゃる: is …ing, honorific (casual ていらっしゃる)']],
    // Spoken and old forms from watched lines (docs/breakdown.md 7.6.3).
    ['潰れちまえ', '潰れる', 'v1', ['て-form', 'ちまう: completely (rough てしまう)', 'Command']],
    ['死んじまった', '死ぬ', 'v5n', ['て-form', 'ちまう: completely (rough てしまう)', 'Past']],
    ['消えちゃあ', '消える', 'v1', ['て-form', 'ちゃ: if … (casual ては)']],
    ['殺されてりゃ', '殺す', 'v5s', ['Passive', 'て-form', 'てる: is …ing (casual ている)', 'りゃ: if (casual れば)']],
    ['すりゃ', 'する', 'vs-i', ['りゃ: if (casual れば)']],
    ['見りゃあ', '見る', 'v1', ['りゃあ: if (casual れば)']],
    ['高けりゃ', '高い', 'adj-i', ['りゃ: if (casual れば)']],
    ['言やあ', '言う', 'v5u', ['やあ: if (casual えば)']],
    ['分かったろ', '分かる', 'v5r', ['たろう: probably …, right? (casual ただろう)']],
    ['読んだろう', '読む', 'v5m', ['たろう: probably …, right? (casual ただろう)']],
    ['高かったろう', '高い', 'adj-i', ['たろう: probably …, right? (casual ただろう)']],
    ['思しき', '思しい', 'adj-i', ['き: before a noun (old い)']],
    ['近う', '近い', 'adj-i', ['う: adverb (old く)']],
    ['美しゅう', '美しい', 'adj-i', ['う: adverb (old く)']],
    ['せざる', 'する', 'vs-i', ['ざる: not (written style, before a noun)']],
    ['行かざる', '行く', 'v5k-s', ['ざる: not (written style, before a noun)']],
    ['行かざるをえなかった', '行く', 'v5k-s', ["ざるを得ない: can't help but … (written style)", 'Past']],
    ['せざるを得ない', 'する', 'vs-i', ["ざるを得ない: can't help but … (written style)"]],
    // 7.6.4: ないといけない inflects as ない does; たり after any past, the negative's too.
    ['戻らないといけなくて', '戻る', 'v5r', ['Negative', 'なければならない: must', 'て-form']],
    ['しないといけません', 'する', 'vs-i', ['Negative', 'なければならない: must']],
    ['行かなければならなかった', '行く', 'v5k-s', ['Negative', 'なければならない: must', 'Past']],
    ['使わなかったり', '使う', 'v5u', ['Negative', 'たり: things like …ing']],
    ['高かったり', '高い', 'adj-i', ['たり: things like …ing']],
  ])('%s -> %s', (text, term, code, steps) => {
    expect(stepsTo(text, term, code)).toEqual(steps);
  });

  it('reads みてえ as みたい, keeps ねえ a negative and never offers あらない', () => {
    expect(deinflect('みてえ').find((d) => d.term === 'みたい' && d.type === 'any')?.steps).toEqual(['みてえ: like (rough みたい)']);
    expect(deinflect('しらねえ').find((d) => d.term === 'しる')?.steps).toEqual(['Negative', 'ねえ: not (rough ない)']);
    expect(deinflect('あんない').map((d) => d.term)).not.toContain('ある');
  });

  it("keeps the godan-leaning する verbs' そう and せ to those verbs", () => {
    // 熱そう is 熱い "looks hot", not 熱する.
    expect(deinflect('熱そう').map((d) => d.term)).not.toContain('熱する');
    expect(deinflect('伏せ').find((d) => d.term === '伏する')?.steps).not.toEqual(['Command']);
  });

  it('matches classes with their irregular members', () => {
    expect(matchesConjugation('v5k', 'v5k-s')).toBe(true);
    expect(matchesConjugation('v5r', 'v5r-i')).toBe(true);
    expect(matchesConjugation('adj-i', 'adj-ix')).toBe(true);
    expect(matchesConjugation('v1', 'v5r')).toBe(false);
    expect(matchesConjugation('te', 'v1')).toBe(false);
    expect(matchesConjugation(null, null)).toBe(true);
  });

  it('reads the spoken ら-less potential, ん negative and てらっしゃる without changing the others', () => {
    // Godan potentials and られる keep their steps.
    expect(stepsTo('書ける', '書く', 'v5k')).toEqual(['Potential (can)']);
    expect(stepsTo('食べられる', '食べる', 'v1')).toEqual(['Potential / passive']);
    // ら-less only for ichidan verbs and 来る in kanji: これ is "this", くれない is くれる.
    expect(stepsTo('これ', 'くる', 'vk')).toBeNull();
    expect(stepsTo('くれない', 'くる', 'vk')).toBeNull();
    expect(stepsTo('取れる', '取る', 'v5r')).toEqual(['Potential (can)']);
    // じゃん and 〜くん are no negatives; the explanatory ん is not one either.
    expect(stepsTo('静かじゃん', '静か', 'adj-na')).toBeNull();
    expect(stepsTo('行くん', '行く', 'v5k-s')).toBeNull();
    expect(stepsTo('食べるん', '食べる', 'v1')).toBeNull();
    expect(stepsTo('しません', 'する', 'vs-i')).toEqual(['Polite negative']);
    // ございます has no class: its polite forms come back to it as an expression.
    const gozaimasen = deinflect('申し訳ございません').find((d) => d.term === '申し訳ございます');
    expect(gozaimasen?.steps).toEqual(['Polite negative']);
    expect(matchesConjugation(gozaimasen?.type ?? null, null)).toBe(true);
    expect(matchesConjugation(gozaimasen?.type ?? null, 'v5r')).toBe(false);
  });
});
