import { adjectiveLinker, conjugate, formsCode, isVerbGroup, NOUN_CODE, splitForm, WORD_GROUP_LABELS, wordGroup } from '@/utils/conjugation';

/** key -> written form (reading in brackets when it differs). */
function table(written: string, reading: string, code: string): Record<string, string> {
  return Object.fromEntries(
    conjugate(written, reading, code).map((f) => [f.key, f.written === f.reading ? f.written : `${f.written}[${f.reading}]`]),
  );
}

describe('wordGroup', () => {
  it.each([
    ['v5k', 'u-verb'],
    ['v5k-s', 'u-verb'],
    ['v5r-i', 'u-verb'],
    ['v1', 'ru-verb'],
    ['v1-s', 'ru-verb'],
    ['vz', 'ru-verb'],
    ['vk', 'irregular'],
    ['vs-i', 'suru-verb'],
    ['vs', 'suru-noun'],
    ['adj-ix', 'i-adjective'],
    ['adj-na', 'na-adjective'],
    ['adj-no', 'no-adjective'],
  ])('%s -> %s', (code, group) => {
    expect(wordGroup(code)).toBe(group);
  });

  it('returns null for words that do not conjugate', () => {
    expect(wordGroup(null)).toBeNull();
    expect(wordGroup('n')).toBeNull();
  });
});

describe('の-adjectives', () => {
  it('are labelled, are not verbs and have no forms', () => {
    expect(WORD_GROUP_LABELS['no-adjective']).toBe('の-adjective');
    expect(isVerbGroup('no-adjective')).toBe(false);
    expect(conjugate('普通', 'ふつう', 'adj-no')).toEqual([]);
    // Their forms are a noun's: 普通です.
    expect(formsCode({ conjugation: 'adj-no', senses: [{ pos: ['adj-no', 'n'] }] })).toBe(NOUN_CODE);
  });
});

describe('nouns', () => {
  it('take the copula: plain and polite, present and past, positive and negative', () => {
    expect(table('学生', 'がくせい', NOUN_CODE)).toEqual({
      da: '学生だ[がくせいだ]',
      desu: '学生です[がくせいです]',
      janai: '学生じゃない[がくせいじゃない]',
      datta: '学生だった[がくせいだった]',
      janakatta: '学生じゃなかった[がくせいじゃなかった]',
      dewaarimasen: '学生ではありません[がくせいではありません]',
      deshita: '学生でした[がくせいでした]',
      dewaarimasendeshita: '学生ではありませんでした[がくせいではありませんでした]',
    });
    expect(conjugate('学生', 'がくせい', NOUN_CODE).filter((f) => f.basic).map((f) => f.key)).toEqual(['da', 'desu', 'janai', 'datta', 'janakatta']);
  });

  it('formsCode: the word’s class, else the noun code for a noun or pronoun, else nothing', () => {
    const w = (conjugation: string | null, pos: string[]) => formsCode({ conjugation, senses: [{ pos }] });
    expect(w('v1', ['v1', 'vt'])).toBe('v1');
    expect(w('vs', ['n', 'vs'])).toBe('vs');
    expect(w(null, ['n'])).toBe(NOUN_CODE);
    expect(w(null, ['pn'])).toBe(NOUN_CODE);
    expect(w(null, ['adv'])).toBeNull();
    expect(formsCode({ conjugation: null, senses: [] })).toBeNull();
  });

  it('adjectiveLinker is な for adj-na, の for adj-no and nothing otherwise', () => {
    expect(adjectiveLinker('adj-na')).toBe('な');
    expect(adjectiveLinker('adj-no')).toBe('の');
    for (const code of ['adj-i', 'adj-ix', 'vs', 'v1', null]) expect(adjectiveLinker(code)).toBe('');
  });
});

describe('conjugate: verbs', () => {
  it('conjugates a u-verb with the kanji kept and the reading alongside', () => {
    const t = table('書く', 'かく', 'v5k');
    expect(t).toMatchObject({
      dictionary: '書く[かく]',
      masu: '書きます[かきます]',
      nai: '書かない[かかない]',
      ta: '書いた[かいた]',
      te: '書いて[かいて]',
      nakatta: '書かなかった[かかなかった]',
      potential: '書ける[かける]',
      volitional: '書こう[かこう]',
      imperative: '書け[かけ]',
      ba: '書けば[かけば]',
      tara: '書いたら[かいたら]',
      passive: '書かれる[かかれる]',
      causative: '書かせる[かかせる]',
    });
  });

  it.each([
    ['買う', 'かう', 'v5u', '買わない', '買って'],
    ['泳ぐ', 'およぐ', 'v5g', '泳がない', '泳いで'],
    ['話す', 'はなす', 'v5s', '話さない', '話して'],
    ['待つ', 'まつ', 'v5t', '待たない', '待って'],
    ['死ぬ', 'しぬ', 'v5n', '死なない', '死んで'],
    ['遊ぶ', 'あそぶ', 'v5b', '遊ばない', '遊んで'],
    ['読む', 'よむ', 'v5m', '読まない', '読んで'],
    ['帰る', 'かえる', 'v5r', '帰らない', '帰って'],
  ])('u-verb %s', (written, reading, code, nai, te) => {
    const t = conjugate(written, reading, code);
    expect(t.find((f) => f.key === 'nai')?.written).toBe(nai);
    expect(t.find((f) => f.key === 'te')?.written).toBe(te);
    expect(t.find((f) => f.key === 'ta')?.written).toBe(te.replace(/て$/, 'た').replace(/で$/, 'だ'));
  });

  it('conjugates a ru-verb', () => {
    expect(table('食べる', 'たべる', 'v1')).toMatchObject({
      masu: '食べます[たべます]',
      nai: '食べない[たべない]',
      te: '食べて[たべて]',
      potential: '食べられる[たべられる]',
      volitional: '食べよう[たべよう]',
      imperative: '食べろ[たべろ]',
      ba: '食べれば[たべれば]',
      causative: '食べさせる[たべさせる]',
    });
  });

  it('handles the irregular u-verbs 行く, ある, 下さる and 問う', () => {
    expect(table('行く', 'いく', 'v5k-s')).toMatchObject({ te: '行って[いって]', ta: '行った[いった]', nai: '行かない[いかない]' });
    expect(table('有る', 'ある', 'v5r-i')).toMatchObject({ nai: 'ない', nakatta: 'なかった', masu: '有ります[あります]' });
    expect(table('下さる', 'くださる', 'v5aru')).toMatchObject({
      masu: '下さいます[くださいます]',
      imperative: '下さい[ください]',
      nai: '下さらない[くださらない]',
    });
    expect(table('問う', 'とう', 'v5u-s')).toMatchObject({ te: '問うて[とうて]', ta: '問うた[とうた]' });
  });

  it('gives くれる the imperative くれ', () => {
    expect(table('くれる', 'くれる', 'v1-s').imperative).toBe('くれ');
  });

  it('conjugates 来る, keeping the kanji and changing its reading', () => {
    expect(table('来る', 'くる', 'vk')).toMatchObject({
      nai: '来ない[こない]',
      masu: '来ます[きます]',
      te: '来て[きて]',
      potential: '来られる[こられる]',
      volitional: '来よう[こよう]',
      imperative: '来い[こい]',
      ba: '来れば[くれば]',
    });
    expect(table('持ってくる', 'もってくる', 'vk')).toMatchObject({ nai: '持ってこない[もってこない]', te: '持ってきて[もってきて]' });
  });

  it('conjugates する, する verbs and nouns that take する', () => {
    expect(table('する', 'する', 'vs-i')).toMatchObject({ nai: 'しない', masu: 'します', te: 'して', potential: 'できる' });
    expect(table('愛する', 'あいする', 'vs-s')).toMatchObject({ nai: '愛さない[あいさない]', potential: '愛せる[あいせる]' });
    const study = conjugate('勉強', 'べんきょう', 'vs');
    expect(study[0]).toMatchObject({ key: 'dictionary', label: 'With する', written: '勉強する' });
    expect(study.find((f) => f.key === 'potential')?.written).toBe('勉強できる');
  });

  it('gives vs-s verbs the written する forms, and さ only to the godan-leaning ones', () => {
    expect(table('関する', 'かんする', 'vs-s')).toMatchObject({
      nai: '関しない[かんしない]',
      nakatta: '関しなかった[かんしなかった]',
      volitional: '関しよう[かんしよう]',
      imperative: '関せよ[かんせよ]',
      potential: '関しうる[かんしうる]',
      ba: '関すれば[かんすれば]',
    });
    expect(table('罰する', 'ばっする', 'vs-s')).toMatchObject({ nai: '罰しない[ばっしない]', imperative: '罰せよ[ばっせよ]' });
    expect(table('愛する', 'あいする', 'vs-s')).toMatchObject({
      nai: '愛さない[あいさない]',
      volitional: '愛そう[あいそう]',
      imperative: '愛せよ[あいせよ]',
      ba: '愛すれば[あいすれば]',
    });
    expect(table('感情を害する', 'かんじょうをがいする', 'vs-s')).toMatchObject({ nai: '感情を害さない[かんじょうをがいさない]' });
    // A phrase + する (JMdict vs-s) conjugates like する.
    expect(table('こうする', 'こうする', 'vs-s')).toMatchObject({ nai: 'こうしない', imperative: 'こうしろ', volitional: 'こうしよう' });
    expect(table('ポイする', 'ポイする', 'vs-s')).toMatchObject({ nai: 'ポイしない', imperative: 'ポイしろ' });
  });

  it('conjugates ずる verbs like じる verbs', () => {
    expect(table('信ずる', 'しんずる', 'vz')).toMatchObject({ nai: '信じない[しんじない]', te: '信じて[しんじて]' });
  });
});

describe('conjugate: adjectives', () => {
  it('conjugates an い-adjective', () => {
    expect(table('高い', 'たかい', 'adj-i')).toMatchObject({
      plain: '高い[たかい]',
      kunai: '高くない[たかくない]',
      katta: '高かった[たかかった]',
      kunakatta: '高くなかった[たかくなかった]',
      kattadesu: '高かったです[たかかったです]',
      kunakattadesu: '高くなかったです[たかくなかったです]',
      kute: '高くて[たかくて]',
      ku: '高く[たかく]',
      kereba: '高ければ[たかければ]',
      sou: '高そう[たかそう]',
      sa: '高さ[たかさ]',
    });
  });

  it('conjugates いい from よい', () => {
    expect(table('いい', 'いい', 'adj-ix')).toMatchObject({
      plain: 'いい',
      kunai: 'よくない',
      katta: 'よかった',
      kunakattadesu: 'よくなかったです',
      sou: 'よさそう',
      sugiru: 'よすぎる',
    });
    expect(table('格好いい', 'かっこいい', 'adj-ix').kunai).toBe('格好よくない[かっこよくない]');
  });

  it('conjugates a な-adjective', () => {
    expect(table('静か', 'しずか', 'adj-na')).toMatchObject({
      da: '静かだ[しずかだ]',
      na: '静かな[しずかな]',
      janai: '静かじゃない[しずかじゃない]',
      datta: '静かだった[しずかだった]',
      deshita: '静かでした[しずかでした]',
      dewaarimasendeshita: '静かではありませんでした[しずかではありませんでした]',
      ni: '静かに[しずかに]',
    });
  });

  it('puts the basic forms first', () => {
    const forms = conjugate('食べる', 'たべる', 'v1');
    const firstAdvanced = forms.findIndex((f) => !f.basic);
    expect(firstAdvanced).toBeGreaterThan(0);
    expect(forms.slice(firstAdvanced).every((f) => !f.basic)).toBe(true);
  });

  it('shows nothing rather than a wrong form', () => {
    expect(conjugate('勉強', 'べんきょう', null)).toEqual([]);
    expect(conjugate('食べる', 'たべる', 'v5k')).toEqual([]); // a v5k verb must end in く
  });
});

describe('conjugate: compounds and spellings', () => {
  it('negates ある inside an expression', () => {
    expect(table('事がある', 'ことがある', 'v5r-i')).toMatchObject({ nai: '事がない[ことがない]', nakatta: '事がなかった[ことがなかった]' });
  });

  it('keeps the ずる dictionary form', () => {
    expect(table('演ずる', 'えんずる', 'vz')).toMatchObject({ dictionary: '演ずる[えんずる]', nai: '演じない[えんじない]' });
  });

  it('keeps the kanji of いい written as 良い', () => {
    expect(table('気持ち良い', 'きもちいい', 'adj-ix')).toMatchObject({
      kunai: '気持ち良くない[きもちよくない]',
      sou: '気持ち良さそう[きもちよさそう]',
    });
  });
});

describe('irregular forms and stems', () => {
  const irregular = (written: string, reading: string, code: string) =>
    conjugate(written, reading, code)
      .filter((f) => f.irregular)
      .map((f) => f.key);

  it('marks only the forms that break their group’s rule', () => {
    expect(irregular('行く', 'いく', 'v5k-s')).toEqual(['ta', 'te', 'teiru', 'tara']);
    expect(irregular('有る', 'ある', 'v5r-i')).toEqual(['nai', 'nakatta']);
    expect(irregular('いい', 'いい', 'adj-ix')).toEqual(expect.arrayContaining(['kunai', 'katta', 'sou']));
    expect(irregular('いい', 'いい', 'adj-ix')).not.toContain('plain');
    expect(irregular('書く', 'かく', 'v5k')).toEqual([]);
    expect(irregular('来る', 'くる', 'vk')).toContain('nai');
    expect(irregular('する', 'する', 'vs-i')).toContain('masu');
    expect(irregular('勉強', 'べんきょう', 'vs')).toEqual([]);
  });

  it('splits a form into the unchanged stem and the ending', () => {
    expect(splitForm('書く', '書かない')).toEqual({ stem: '書', ending: 'かない' });
    expect(splitForm('静か', '静かな')).toEqual({ stem: '静か', ending: 'な' });
    expect(splitForm('大人', '大人な')).toEqual({ stem: '大人', ending: 'な' });
  });
});
