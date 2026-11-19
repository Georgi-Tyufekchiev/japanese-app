import { STEP_LABELS_IN_USE } from '@/utils/deinflect';
import { GRAMMAR_BY_TEXT } from '@/utils/grammar';
import { findPattern, getPattern, GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';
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
      const ways = (d.steps?.length ?? 0) + (d.grammar?.length ?? 0) + (d.words?.length ?? 0) + (d.classes?.length ?? 0) + (d.sequence?.length ?? 0) + (d.stepsAll?.length ?? 0);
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
    expect(findPattern(called, [word('という', 'v5u', [], 'と言う')])).toEqual([0]);
    expect(findPattern(called, [word('と言った', 'v5u', ['Past'], 'と言う')])).toEqual([]);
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
});
