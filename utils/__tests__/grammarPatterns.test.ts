import { STEP_LABELS_IN_USE } from '@/utils/deinflect';
import { GRAMMAR_BY_TEXT } from '@/utils/grammar';
import { courseOrder, findPattern, getPattern, GRAMMAR_PATTERNS, lessonPatterns, patternNeighbours, patternsInLine } from '@/utils/grammarPatterns';
import { REFRESHERS } from '@/utils/grammarRefreshers';
import type { Piece } from '@/utils/sentence';
import { parseRubyText } from '@/utils/ruby';

describe('grammar patterns', () => {
  it('have unique ids', () => {
    const ids = GRAMMAR_PATTERNS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('refer only to step labels the breakdown produces and to grammar-table entries', () => {
    for (const pattern of GRAMMAR_PATTERNS) {
      const steps = [
        ...(pattern.detect.steps ?? []),
        ...(pattern.detect.stepsAll ?? []),
        ...[
          ...(pattern.detect.sequence ?? []),
          ...(pattern.detect.orSequence ?? []),
          ...(pattern.detect.orSequences ?? []).flat(),
          ...(pattern.detect.notBefore ?? []),
          ...(pattern.detect.notAfter ?? []),
          ...(pattern.detect.onlyBefore ?? []),
          ...(pattern.detect.onlyAfter ?? []),
        ]
          .flatMap((s) => s.split(/[|&]/))
          .map((s) => s.replace(/^!/, ''))
          .filter((s) => s.startsWith('@'))
          .map((s) => s.slice(1)),
      ];
      for (const step of steps) expect([pattern.id, STEP_LABELS_IN_USE.has(step)]).toEqual([pattern.id, true]);
      for (const text of pattern.detect.grammar ?? []) expect([pattern.id, GRAMMAR_BY_TEXT.has(text)]).toEqual([pattern.id, true]);
    }
  });

  it('can be detected and searched for', () => {
    for (const pattern of GRAMMAR_PATTERNS) {
      const d = pattern.detect;
      const ways = (d.steps?.length ?? 0) + (d.grammar?.length ?? 0) + (d.words?.length ?? 0) + (d.classes?.length ?? 0) + (d.sequence?.length ?? 0) + (d.orSequence?.length ?? 0) + (d.stepsAll?.length ?? 0) + (d.choice ? 1 : 0);
      expect([pattern.id, ways > 0, pattern.search.length > 0]).toEqual([pattern.id, true, true]);
    }
  });

  it('have examples with furigana for their kanji', () => {
    for (const pattern of GRAMMAR_PATTERNS) {
      const unread = parseRubyText(pattern.example.ja).filter((s) => !s.reading && /\p{Script=Han}/u.test(s.text));
      expect([pattern.id, unread.map((s) => s.text)]).toEqual([pattern.id, []]);
    }
  });

  it('each have a refresher: 2-3 short points and a Minna no Nihongo lesson or none', () => {
    for (const pattern of GRAMMAR_PATTERNS) {
      expect([pattern.id, pattern.points.length >= 2 && pattern.points.length <= 3]).toEqual([pattern.id, true]);
      for (const point of pattern.points) expect([pattern.id, point.length > 0 && point.length <= 80]).toEqual([pattern.id, true]);
      const lesson = pattern.mnn;
      expect([pattern.id, lesson === null || (Number.isInteger(lesson) && lesson >= 1 && lesson <= 50)]).toEqual([pattern.id, true]);
    }
  });

  it('keeps notes short: at most 4, non-empty, none repeating a point', () => {
    for (const pattern of GRAMMAR_PATTERNS) {
      expect([pattern.id, pattern.notes.length <= 4]).toEqual([pattern.id, true]);
      for (const note of pattern.notes) {
        expect([pattern.id, note.trim().length > 0, pattern.points.includes(note)]).toEqual([pattern.id, true, false]);
      }
      expect([pattern.id, new Set(pattern.notes).size]).toEqual([pattern.id, pattern.notes.length]);
    }
  });

  it('has no refresher left over for a pattern that is gone', () => {
    const ids = new Set(GRAMMAR_PATTERNS.map((p) => p.id));
    expect(Object.keys(REFRESHERS).filter((id) => !ids.has(id))).toEqual([]);
  });
});

describe('findPattern', () => {
  const word = (text: string, conjugation: string | null, steps: string[] = [], dictionary = text): Piece =>
    ({ kind: 'word', text, start: 0, match: { word: { word: dictionary, reading: dictionary, conjugation }, steps } }) as unknown as Piece;
  const grammar = (text: string): Piece => ({ kind: 'grammar', text, start: 0, grammar: { text } }) as unknown as Piece;
  const pattern = (id: string) => getPattern(id)!;
  const mark = (text: string): Piece => ({ kind: 'punctuation', text, start: 0 }) as unknown as Piece;

  it('needs every step for stepsAll (来なくてもいい, not 来てもいい)', () => {
    expect(findPattern(pattern('nakute-mo-ii'), [word('来なくてもいい', 'vk', ['Negative', 'て-form', 'てもいい: may …'], '来る')])).toEqual([0]);
    expect(findPattern(pattern('nakute-mo-ii'), [word('来てもいい', 'vk', ['て-form', 'てもいい: may …'], '来る')])).toEqual([]);
  });

  it('matches a plain verb with %plain, not a polite or て-form', () => {
    const mae = pattern('mae-ni');
    expect(findPattern(mae, [word('寝る', 'v1'), word('前', null), grammar('に')])).toEqual([0, 1, 2]);
    expect(findPattern(mae, [word('寝ます', 'v1', ['Polite'], '寝る'), word('前', null), grammar('に')])).toEqual([]);
    // A noun before 前に is a place (駅の前に), never "before".
    expect(findPattern(mae, [word('駅', null), grammar('の'), word('前', null), grammar('に')])).toEqual([]);
  });

  it('leaves out what notBefore names (〜と思う is not the conditional 〜と)', () => {
    const to = pattern('to-conditional');
    expect(findPattern(to, [word('押す', 'v5s'), grammar('と'), word('開く', 'v5k')])).toEqual([0, 1]);
    expect(findPattern(to, [word('降る', 'v5r'), grammar('と'), word('思います', 'v5u', ['Polite'], '思う')])).toEqual([]);
  });

  it('reads 〜ところ after a verb only, and not where ところ is a place', () => {
    const tokoro = pattern('tokoro');
    expect(findPattern(tokoro, [word('帰った', 'v5r', ['Past'], '帰る'), word('ところ', null, [], '所'), grammar('だ')])).toEqual([0, 1]);
    // いいところだ: a nice place.
    expect(findPattern(tokoro, [word('いい', 'adj-ix'), word('ところ', null, [], '所'), grammar('だ')])).toEqual([]);
    // 行くところがない: nowhere to go.
    expect(findPattern(tokoro, [word('行く', 'v5k-s'), word('ところ', null, [], '所'), grammar('が'), word('ない', 'adj-i')])).toEqual([]);
  });

  it('matches =text by the text only (という, not と言った)', () => {
    const called = pattern('to-iu-called');
    const shop = word('店', null);
    const sakura = word('さくら', null);
    expect(findPattern(called, [sakura, word('という', 'v5u', [], 'と言う'), shop])).toEqual([0, 1, 2]);
    expect(findPattern(called, [sakura, word('と言った', 'v5u', ['Past'], 'と言う'), shop])).toEqual([]);
    // 何という驚き, and a quote that ends the sentence, are not "called".
    expect(findPattern(called, [word('何', null), word('という', 'v5u', [], 'と言う'), word('驚き', null)])).toEqual([]);
    expect(findPattern(called, [sakura, word('という', 'v5u', [], 'と言う')])).toEqual([]);
  });

  it('finds a casual の question only at the end of a sentence, before a question mark', () => {
    const no = pattern('no-question');
    expect(findPattern(no, [word('行く', 'v5k-s'), grammar('の'), mark('？')])).toEqual([0, 1]);
    expect(findPattern(no, [word('学生', null), word('な', null), grammar('の'), mark('?')])).toEqual([1, 2]);
    // No question mark, or more sentence after it: not this pattern (行くのを, 行くのが好き).
    expect(findPattern(no, [word('行く', 'v5k-s'), grammar('の'), mark('。')])).toEqual([]);
    expect(findPattern(no, [word('行く', 'v5k-s'), grammar('の'), grammar('を'), word('見る', 'v1')])).toEqual([]);
    expect(findPattern(no, [word('行く', 'v5k-s'), grammar('の'), word('です', null), mark('？')])).toEqual([]);
  });

  it('finds そうですか either way it is split, only where the sentence starts', () => {
    const sou = pattern('sou-desu-ka');
    expect(findPattern(sou, [word('そう', null), grammar('ですか'), mark('。')])).toEqual([0, 1]);
    // The PC reader's analysis reads the word そうです + か.
    expect(findPattern(sou, [word('そうです', null), grammar('か'), mark('。')])).toEqual([0, 1]);
    expect(findPattern(sou, [mark('「'), word('そうです', null), grammar('ね')])).toEqual([1, 2]);
    // Hearsay (合格したそうですね) and そうかもしれない are not this pattern.
    expect(findPattern(sou, [word('合格した', 'vs', ['Past'], '合格'), word('そうです', null), grammar('ね')])).toEqual([]);
    expect(findPattern(sou, [word('そう', null), grammar('か'), grammar('も'), word('しれない', 'v1', ['Negative'], '知れる')])).toEqual([]);
  });

  it('finds a choice question only for two か-questions without a question word, the second ending the sentence', () => {
    const choice = pattern('ka-alternative');
    expect(findPattern(choice, [word('お茶', null), grammar('ですか'), mark('、'), word('コーヒー', null), grammar('ですか'), mark('。')])).toEqual([1, 4]);
    expect(findPattern(choice, [word('行きます', 'v5k-s', ['Polite'], '行く'), grammar('か'), mark('、'), word('帰ります', 'v5r', ['Polite'], '帰る'), grammar('か'), mark('？')])).toEqual([1, 4]);
    // Two separate questions, not a choice (何ですか、誰ですか), and a か inside a longer sentence (行くか、行かないか、分からない).
    expect(findPattern(choice, [word('何', null), grammar('ですか'), mark('、'), word('誰', null), grammar('ですか'), mark('。')])).toEqual([]);
    expect(findPattern(choice, [word('行く', 'v5k-s'), grammar('か'), mark('、'), word('行かない', 'v5k-s', ['Negative'], '行く'), grammar('か'), mark('、'), word('分からない', 'v5r', ['Negative'], '分かる')])).toEqual([]);
    expect(findPattern(choice, [word('お茶', null), grammar('ですか'), mark('。')])).toEqual([]);
  });

  it('finds 〜たらいいですか only after a question word in the same clause', () => {
    const ii = pattern('tara-ba-ii');
    const ask = [word('どう', null), word('したら', 'vs-i', ['たら: if / when'], 'する'), word('いい', 'adj-ix'), grammar('ですか')];
    expect(findPattern(ii, ask)).toEqual([1, 2]);
    // A wish (治ったらいいのに) or "all you need" has no question word; one before a comma or full stop does not count.
    expect(findPattern(ii, [word('治ったら', 'v5r', ['たら: if / when'], '治る'), word('いい', 'adj-ix'), grammar('のに')])).toEqual([]);
    expect(findPattern(ii, [word('何', null), mark('。'), word('治ったら', 'v5r', ['たら: if / when'], '治る'), word('いい', 'adj-ix')])).toEqual([]);
  });

  it('finds 一番 before an adjective, not 一番の友達', () => {
    const most = pattern('superlative');
    expect(findPattern(most, [word('一番', null), word('好きです', 'adj-na', ['Polite'], '好き')])).toEqual([0, 1]);
    expect(findPattern(most, [word('一番', null), word('高い', 'adj-i')])).toEqual([0, 1]);
    expect(findPattern(most, [word('一番', null), grammar('の'), word('友達', null)])).toEqual([]);
  });

  it('finds は + noun + が + adjective, not what 好き or ない take が for', () => {
    const part = pattern('wa-ga-adj');
    const hair = [word('姉', null), grammar('は'), word('髪', null), grammar('が'), word('長いです', 'adj-i', ['Polite'], '長い'), mark('。')];
    expect(findPattern(part, hair)).toEqual([1, 2, 3, 4]);
    expect(findPattern(part, [word('私', null), grammar('は'), word('猫', null), grammar('が'), word('好きです', 'adj-na', ['Polite'], '好き'), mark('。')])).toEqual([]);
    expect(findPattern(part, [word('祖父', null), grammar('は'), word('杖', null), grammar('が'), word('ない', 'adj-i'), mark('。')])).toEqual([]);
    // A clause inside another sentence (彼は雨が高いと言った) is not it.
    expect(findPattern(part, [word('彼', null), grammar('は'), word('雨', null), grammar('が'), word('多い', 'adj-i'), grammar('と'), word('言った', 'v5u', ['Past'], '言う')])).toEqual([]);
  });

  it('finds how to ask for a word in a language, and not で after anything else', () => {
    const go = pattern('go-de-nan');
    expect(findPattern(go, [word('英語', null), grammar('で'), word('何', null)])).toEqual([0, 1, 2]);
    expect(findPattern(go, [word('日本語', null), grammar('で'), word('何と', null, [], '何と')])).toEqual([0, 1, 2]);
    expect(findPattern(go, [word('電車', null), grammar('で'), word('何', null)])).toEqual([]);
  });

  it('finds a number and counter between the particle and the verb, whole or split', () => {
    const counter = pattern('counter-placement');
    expect(findPattern(counter, [word('パン', null), grammar('を'), word('三つ', null), word('買った', 'v5u', ['Past'], '買う')])).toEqual([1, 2, 3]);
    expect(findPattern(counter, [word('本', null), grammar('を'), word('三', null), word('冊', null), word('読んだ', 'v5m', ['Past'], '読む')])).toEqual([1, 2, 3, 4]);
    // Before a noun (三つの), a particle after it, or a する-noun standing as a noun (二つ質問をした) is not this.
    expect(findPattern(counter, [word('パン', null), grammar('を'), word('三つ', null), grammar('に'), word('分けた', 'v1', ['Past'], '分ける')])).toEqual([]);
    expect(findPattern(counter, [grammar('に'), word('二つ', null), word('質問', 'vs', [], '質問'), grammar('を')])).toEqual([]);
  });

  it('finds a length of time without a particle, and how long with どのくらい + a verb of time', () => {
    const duration = pattern('duration');
    expect(findPattern(duration, [word('三', null), word('時間', null), word('勉強します', 'vs', ['Polite'], '勉強')])).toEqual([0, 1]);
    expect(findPattern(duration, [word('二週間', null), word('休んだ', 'v5m', ['Past'], '休む')])).toEqual([0]);
    expect(findPattern(duration, [word('三', null), grammar('か'), word('月', null), word('入院した', 'vs', ['Past'], '入院')])).toEqual([0, 1, 2]);
    expect(findPattern(duration, [word('どのくらい', null), word('かかります', 'v5r', ['Polite'], 'かかる'), grammar('か')])).toEqual([0, 1]);
    // With a particle, "ago" or "later", or どのくらい for size, it is not a length of time asked or told.
    expect(findPattern(duration, [word('三', null), word('時間', null), grammar('に')])).toEqual([]);
    expect(findPattern(duration, [word('二週間', null), word('前', null)])).toEqual([]);
    expect(findPattern(duration, [word('どのくらい', null), word('高い', 'adj-i')])).toEqual([]);
  });

  it('finds ぐらい after an amount and ごろ after a time, and not after anything else', () => {
    const about = pattern('gurai-goro');
    expect(findPattern(about, [word('二', null), word('時間', null), grammar('ぐらい')])).toEqual([0, 1, 2]);
    expect(findPattern(about, [word('十五分', null), grammar('くらい')])).toEqual([0, 1]);
    expect(findPattern(about, [word('三', null), word('時', null), word('ごろ', null, [], '頃')])).toEqual([0, 1, 2]);
    expect(findPattern(about, [word('あの', null), word('頃', null)])).toEqual([]);
    expect(findPattern(about, [word('彼', null), grammar('ぐらい')])).toEqual([]);
  });

  it('finds a period + に + how many times', () => {
    const often = pattern('period-ni-kai');
    expect(findPattern(often, [word('週', null), grammar('に'), word('二回', null)])).toEqual([0, 1, 2]);
    expect(findPattern(often, [word('一', null), grammar('か'), word('月', null), grammar('に'), word('二', null), word('回', null)])).toEqual([2, 3, 4, 5]);
    expect(findPattern(often, [word('三月', null), grammar('に'), word('行きました', 'v5k-s', ['Polite past'], '行く')])).toEqual([]);
  });

  it('finds N をする for things done, and not for looks or what is worn', () => {
    const suru = pattern('wo-suru');
    expect(findPattern(suru, [word('テニス', null), grammar('を'), word('します', 'vs-i', ['Polite'], 'する')])).toEqual([0, 1, 2]);
    expect(findPattern(suru, [word('何', null), grammar('を'), word('しています', 'vs-i', ['て-form'], 'する')])).toEqual([0, 1, 2]);
    expect(findPattern(suru, [word('髪', null), grammar('を'), word('している', 'vs-i', ['て-form'], 'する')])).toEqual([]);
    expect(findPattern(suru, [word('本', null), grammar('を'), word('読む', 'v5m')])).toEqual([]);
  });

  it('has one pattern for 何か, 誰か, どこか, and an id merged into it still opens it', () => {
    expect(GRAMMAR_PATTERNS.filter((p) => p.search.includes('どこか')).map((p) => p.id)).toEqual(['qword-ka']);
    expect(lessonPatterns(13).map((p) => p.id)).toEqual(expect.not.arrayContaining(['doko-ka']));
    expect(getPattern('doko-ka')).toBe(getPattern('qword-ka'));
    expect(patternNeighbours('doko-ka')).toEqual(patternNeighbours('qword-ka'));
    // The particles may go, not must.
    const text = JSON.stringify(getPattern('qword-ka'));
    expect(text).toContain('can be left out');
    expect(text).not.toMatch(/\bdrop\b/i);
  });

  it('finds a question word with か or も, whole or split', () => {
    const ka = pattern('qword-ka');
    const mo = pattern('qword-mo');
    expect(findPattern(ka, [word('何か', null), word('食べたい', 'v1', ['Want to'], '食べる')])).toEqual([0]);
    expect(findPattern(ka, [word('いつ', null), grammar('か'), word('行きたい', 'v5k-s', ['Want to'], '行く')])).toEqual([0, 1]);
    expect(findPattern(mo, [word('誰', null), grammar('も'), word('来ない', 'vk', ['Negative'], '来る')])).toEqual([0, 1]);
    expect(findPattern(mo, [word('何も', null), word('知らない', 'v5r', ['Negative'], '知る')])).toEqual([0]);
    // いつも is "always", and 何を…か is a plain question.
    expect(findPattern(mo, [word('いつも', null)])).toEqual([]);
    expect(findPattern(ka, [word('何', null), grammar('を'), word('食べました', 'v1', ['Polite past'], '食べる'), grammar('か')])).toEqual([]);
  });

  it('finds し only after a predicate or the copula (安いし), not わたし or 買い物をし', () => {
    const shi = pattern('shi');
    expect(findPattern(shi, [word('安い', 'adj-i'), grammar('し'), mark('、')])).toEqual([1]);
    expect(findPattern(shi, [word('上手だ', 'adj-na', ['だ: is'], '上手'), grammar('し')])).toEqual([1]);
    expect(findPattern(shi, [word('わた', null), grammar('し'), grammar('は')])).toEqual([]);
    expect(findPattern(shi, [word('買い物', null), grammar('を'), grammar('し'), grammar('に')])).toEqual([]);
    // 必ずしも is one word.
    expect(findPattern(shi, [word('ならず', 'v5r', ['ず: not (written style)'], 'なる'), grammar('し'), grammar('も')])).toEqual([]);
  });

  it('reads のに as "although", not after a verb in its dictionary form (作るのに使う)', () => {
    const noni = pattern('noni');
    expect(findPattern(noni, [word('行った', 'v5k-s', ['Past'], '行く'), grammar('のに')])).toEqual([1]);
    expect(findPattern(noni, [word('寒い', 'adj-i'), grammar('のに')])).toEqual([1]);
    expect(findPattern(noni, [word('作る', 'v5r'), grammar('のに'), word('使われる', 'v1', ['Passive'], '使う')])).toEqual([]);
    expect(findPattern(noni, [word('気づいている', 'v1', ['て-form', 'ている: is …ing / has …'], '気づく'), grammar('のに'), word('気づいた', 'v5k', ['Past'], '気づく')])).toEqual([]);
  });

  it('finds a command only where the clause ends (聞け。 聞けよ), not a stem (かけ忘れた, 立て札) or あれ', () => {
    const command = pattern('command');
    expect(findPattern(command, [word('聞け', 'v5k', ['Command'], '聞く'), mark('。')])).toEqual([0]);
    expect(findPattern(command, [word('聞け', 'v5k', ['Command'], '聞く')])).toEqual([0]);
    expect(findPattern(command, [word('聞け', 'v5k', ['Command'], '聞く'), grammar('よ')])).toEqual([0]);
    expect(findPattern(command, [word('聞け', 'v5k', ['Command'], '聞く'), mark('、'), word('そして', null)])).toEqual([0]);
    expect(findPattern(command, [word('かけ', 'v1', ['Command'], 'かける'), word('忘れた', 'v1', ['Past'], '忘れる')])).toEqual([]);
    expect(findPattern(command, [word('立て', 'v1', ['Command'], '立てる'), word('札', null)])).toEqual([]);
    expect(findPattern(command, [word('あれ', 'v5r-i', ['Command'], 'ある'), grammar('は')])).toEqual([]);
    // 〜なさい needs no ending.
    expect(findPattern(command, [word('しなさい', 'vs-i', ['なさい: do … (instruction)'], 'する'), word('と', null)])).toEqual([0]);
  });

  it('leaves out と that quotes: after a past form, or before a verb of saying (約束すると言った)', () => {
    const to = pattern('to-conditional');
    expect(findPattern(to, [word('発見した', 'vs-i', ['Past'], 'する'), grammar('と'), word('習った', 'v5r', ['Past'], '習う')])).toEqual([]);
    expect(findPattern(to, [word('吸わない', 'v5u', ['Negative'], '吸う'), grammar('と'), word('約束した', 'vs', ['Past'], '約束')])).toEqual([]);
    expect(findPattern(to, [word('押す', 'v5s'), grammar('と'), word('開く', 'v5k')])).toEqual([0, 1]);
    // A full stop between the two is not one clause: 行く。と …
    expect(findPattern(to, [word('行く', 'v5k-s'), mark('。'), grammar('と')])).toEqual([]);
    const and = pattern('to-and');
    expect(findPattern(and, [word('市長', null), grammar('と'), word('夫人', null)])).toEqual([1]);
    expect(findPattern(and, [word('正しい', 'adj-i'), grammar('と'), word('思う', 'v5u')])).toEqual([]);
    expect(findPattern(and, [word('見る', 'v1'), grammar('と'), word('驚いた', 'v5k', ['Past'], '驚く')])).toEqual([]);
    expect(findPattern(and, [word('太陽王', null), grammar('と'), word('呼ばれた', 'v5b', ['Passive'], '呼ぶ')])).toEqual([]);
  });

  it('keeps ながら, まで / から and ても to what they mean', () => {
    const nagara = pattern('nagara');
    expect(findPattern(nagara, [word('飲みながら', 'v5m', ['ながら: while …ing'], '飲む')])).toEqual([0]);
    expect(findPattern(nagara, [grammar('しか'), word('しながら', 'vs-i', ['ながら: while …ing'], 'する')])).toEqual([]);
    expect(findPattern(nagara, [word('生まれながら', 'v1', ['ながら: while …ing'], '生まれる'), grammar('の')])).toEqual([]);
    const kara = pattern('kara-made');
    expect(findPattern(kara, [word('駅', null), grammar('から')])).toEqual([0, 1]);
    expect(findPattern(kara, [word('夜', null), grammar('まで')])).toEqual([0, 1]);
    expect(findPattern(kara, [word('来る', 'vk'), grammar('まで')])).toEqual([]);
    expect(findPattern(kara, [word('大変だ', 'adj-na', ['だ: is'], '大変'), grammar('から')])).toEqual([]);
    const temo = pattern('temo');
    expect(findPattern(temo, [word('行っても', 'v5k-s', ['て-form', 'ても: even if …'], '行く')])).toEqual([0]);
    expect(findPattern(temo, [word('教師', null), word('としても', 'vs-i', ['ても: even if …'], 'する')])).toEqual([]);
    expect(findPattern(temo, [word('行く', 'v5k-s'), word('としても', 'vs-i', ['ても: even if …'], 'する')])).toEqual([0, 1]);
  });

  it('keeps そうだ looks / hearsay and だけは to what they mean', () => {
    const looks = pattern('sou-looks');
    expect(findPattern(looks, [word('降りそうだ', 'v5r', ['そう: looks like it will', 'だ: is'], '降る')])).toEqual([0]);
    expect(findPattern(looks, [word('優勝したそうだ', 'vs', ['Want to', 'そう: looks', 'だ: is'], '優勝')])).toEqual([]);
    expect(findPattern(looks, [word('出そう', 'v1', ['そう: looks like it will'], '出る'), grammar('と')])).toEqual([]);
    const hearsay = pattern('sou-hearsay');
    expect(findPattern(hearsay, [word('優勝したそうだ', 'vs', ['Want to', 'そう: looks', 'だ: is'], '優勝')])).toEqual([0]);
    const wa = pattern('dake-wa');
    expect(findPattern(wa, [word('名前', null), word('だけ', null), grammar('は')])).toEqual([1, 2]);
    expect(findPattern(wa, [word('丈', null, [], 'だけ'), grammar('は')])).toEqual([]);
  });

  it('finds the forms the breakdown splits: 下さい, 欲しい, ようです, しなければ + ならなかった, はずがない, んだから', () => {
    expect(findPattern(pattern('te-kudasai'), [word('消して', 'v5s', ['て-form']), word('下さい', 'v5aru', ['Potential / passive'], '下さる')])).toEqual([0, 1]);
    expect(findPattern(pattern('naide-kudasai'), [word('しない', 'vs-i', ['Negative'], 'する'), grammar('で'), word('下さい', 'v5aru', ['Potential / passive'], '下さる')])).toEqual([0, 1, 2]);
    expect(findPattern(pattern('te-hoshii'), [word('渡して', 'v5s', ['て-form']), word('欲しい', 'adj-i')])).toEqual([0, 1]);
    expect(findPattern(pattern('you-da'), [word('たまっている', 'v5r', ['て-form']), word('よう', null), grammar('です')])).toEqual([1, 2]);
    expect(findPattern(pattern('nakereba'), [word('歩かなければ', 'v5k', ['Negative', 'ば: if'], '歩く'), word('ならなかった', 'v5r', ['Negative', 'Past'], 'なる')])).toEqual([0, 1]);
    expect(findPattern(pattern('hazu'), [word('した', 'vs-i', ['Past'], 'する'), word('はずがない', 'adj-i')])).toEqual([1]);
    expect(findPattern(pattern('kara-node'), [word('フォローする', 'vs-s'), grammar('んだ'), grammar('から')])).toEqual([1, 2]);
    expect(findPattern(pattern('kara-node'), [word('性格', null), grammar('だから')])).toEqual([0, 1]);
    // だから opening a sentence is "so", not a reason; nor across a full stop.
    expect(findPattern(pattern('kara-node'), [word('行く', 'v5k-s'), mark('。'), grammar('だから')])).toEqual([]);
  });

  it('leaves out 誰もが and 何もかも from the question word + も pattern', () => {
    const mo = pattern('qword-mo');
    expect(findPattern(mo, [word('誰も', null), grammar('が'), word('知っている', 'v5r', ['て-form'], '知る')])).toEqual([]);
    expect(findPattern(mo, [word('何', null), grammar('も'), word('かも', null)])).toEqual([]);
    expect(findPattern(mo, [word('誰も', null), word('来ない', 'vk', ['Negative'], '来る')])).toEqual([0]);
  });

  it('lists a line\'s patterns once each, in course order (patternsInLine)', () => {
    const pieces = [word('寝る', 'v1'), word('前', null), grammar('に'), word('行く', 'v5k-s'), grammar('の'), mark('？')];
    const found = patternsInLine(pieces);
    const ids = found.map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining(['mae-ni', 'no-question']));
    expect(new Set(ids)).toEqual(new Set(GRAMMAR_PATTERNS.filter((p) => findPattern(p, pieces).length > 0).map((p) => p.id)));
    const order = courseOrder().map((p) => p.id);
    const places = ids.map((id) => order.indexOf(id));
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(patternsInLine([])).toEqual([]);
  });
});
