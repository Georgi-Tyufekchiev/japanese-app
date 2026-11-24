import { STEP_LABELS_IN_USE } from '@/utils/deinflect';
import { GRAMMAR_BY_TEXT } from '@/utils/grammar';
import { courseOrder, findPattern, getPattern, GRAMMAR_PATTERNS, patternsInLine } from '@/utils/grammarPatterns';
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
        ...[...(pattern.detect.sequence ?? []), ...(pattern.detect.notBefore ?? [])]
          .flatMap((s) => s.split('|'))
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
      const ways = (d.steps?.length ?? 0) + (d.grammar?.length ?? 0) + (d.words?.length ?? 0) + (d.classes?.length ?? 0) + (d.sequence?.length ?? 0) + (d.stepsAll?.length ?? 0) + (d.choice ? 1 : 0);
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
