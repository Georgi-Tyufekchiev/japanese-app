import { createRandom } from '@/utils/daily/seed';
import {
  ANSWER_ONLY,
  buildFormChoices,
  buildParticleChoices,
  isFitSentence,
  CONFUSABLE_GROUPS,
  drillPoints,
  FORM_SHAPES,
  followedByNoun,
  FORM_TAUGHT_BY,
  formBlank,
  formPattern,
  formTaughtAt,
  isParticleBlank,
  NEVER_DISTRACTORS,
  NOTES_DISTRACTORS,
  PARTICLE_PATTERNS,
  particleBlanks,
  particleDistractorCandidates,
  particlesUpTo,
  predicateForms,
  type FormBlank,
  type FormId,
} from '@/utils/grammarDrill';
import { getPattern } from '@/utils/grammarPatterns';
import type { Piece } from '@/utils/sentence';

const word = (text: string, conjugation: string | null, steps: string[] = [], dictionary = text, reading = dictionary): Piece =>
  ({ kind: 'word', text, start: 0, match: { word: { word: dictionary, reading, conjugation }, steps } }) as unknown as Piece;
const grammar = (text: string, kind = 'particle'): Piece => ({ kind: 'grammar', text, start: 0, grammar: { text, kind } }) as unknown as Piece;
const mark = (text: string): Piece => ({ kind: 'punctuation', text, start: 0 }) as unknown as Piece;

/** Many seeds, so a rule that holds "most of the time" fails. */
const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7919 + 1);

describe('PARTICLE_PATTERNS', () => {
  it('names real patterns, each with its lesson set, that detect their particles', () => {
    const lessons: Record<string, number> = {
      'wa-topic': 1, 'mo-also': 1, 'no-possessive': 1, 'ka-question': 1, 'ni-target': 4, 'to-and': 4, 'kara-made': 4,
      'he-direction': 5, 'wo-object': 6, 'de-place': 6, 'ga-subject': 9, 'ya-nado': 10, dake: 11, 'yori-comparison': 12,
    };
    expect(PARTICLE_PATTERNS.map((p) => p.id).sort()).toEqual(Object.keys(lessons).sort());
    for (const { id, particles } of PARTICLE_PATTERNS) {
      const pattern = getPattern(id);
      expect([id, pattern?.mnn]).toEqual([id, lessons[id]]);
      const d = pattern!.detect;
      const detected = [...(d.grammar ?? []), ...[...(d.sequence ?? []), ...(d.orSequence ?? [])].flatMap((s) => s.split(/[|&]/))];
      for (const particle of particles) expect([id, particle, detected.includes(particle) || detected.includes(`=${particle}`)]).toEqual([id, particle, true]);
    }
  });

  it('never asks ね / よ or a joined piece', () => {
    expect(PARTICLE_PATTERNS.some((p) => p.id === 'ne-yo')).toBe(false);
    const all = PARTICLE_PATTERNS.flatMap((p) => p.particles);
    for (const joined of ['には', 'では', 'ですか', 'にも', 'など']) expect(all).not.toContain(joined);
    // ni-target detects には too, but only the に piece is a blank.
    expect(isParticleBlank([word('日本', null), grammar('には'), word('山', null)], 1, 'ni-target')).toBe(false);
    expect(isParticleBlank([word('学校', null), grammar('に'), word('行く', 'v5k-s')], 1, 'ni-target')).toBe(true);
  });
});

describe('particle blanks', () => {
  it('takes が as a subject only when no predicate comes before it', () => {
    const pieces = [word('雨', null), grammar('が'), word('降っています', 'v5r', ['て-form', 'ている: is …ing / has …', 'Polite'], '降る'), grammar('が'), mark('、'), word('行きます', 'v5k-s', ['Polite'], '行く'), mark('。')];
    expect(particleBlanks(pieces, 12).filter((b) => b.answer === 'が').map((b) => b.index)).toEqual([1]);
    expect(isParticleBlank([word('寒い', 'adj-i'), grammar('が')], 1, 'ga-subject')).toBe(false);
    expect(isParticleBlank([word('学生', null), grammar('です', 'copula'), grammar('が')], 2, 'ga-subject')).toBe(false);
    expect(isParticleBlank([word('勉強', 'vs'), grammar('が'), word('好き', 'adj-na')], 1, 'ga-subject')).toBe(true);
  });

  it('takes から / まで only after a noun (not "because" or "until you …")', () => {
    expect(isParticleBlank([word('駅', null), grammar('から'), word('歩く', 'v5k')], 1, 'kara-made')).toBe(true);
    expect(isParticleBlank([word('遅い', 'adj-i'), grammar('から')], 1, 'kara-made')).toBe(false);
  });

  it('takes か only at the end of the sentence', () => {
    expect(isParticleBlank([word('行きます', 'v5k-s', ['Polite'], '行く'), grammar('か'), mark('。')], 1, 'ka-question')).toBe(true);
    expect(isParticleBlank([word('お茶', null), grammar('か'), word('コーヒー', null)], 1, 'ka-question')).toBe(false);
  });

  it('needs a word before the particle and a pattern taught by the lesson', () => {
    expect(isParticleBlank([mark('「'), grammar('を'), word('読む', 'v5m')], 1, 'wo-object')).toBe(false);
    const pieces = [word('私', null), grammar('が'), word('行きます', 'v5k-s', ['Polite'], '行く')];
    expect(particleBlanks(pieces, 8)).toEqual([]);
    expect(particleBlanks(pieces, 9)).toEqual([{ kind: 'particle', patternId: 'ga-subject', index: 1, answer: 'が' }]);
  });
});

describe('particle choices', () => {
  it('offers only particles of lessons up to N', () => {
    expect(particlesUpTo(1)).toEqual(['は', 'も', 'の', 'か']);
    expect(particlesUpTo(4)).toEqual(['は', 'も', 'の', 'か', 'に', 'と', 'から', 'まで']);
    expect(particlesUpTo(12)).toHaveLength(15);
  });

  it('never offers a focus or sentence-final particle, or one confusable with the answer', () => {
    for (const answer of particlesUpTo(12)) {
      for (const seed of SEEDS.slice(0, 40)) {
        const result = buildParticleChoices({ answer, upTo: 12, rng: createRandom(seed) });
        if (!result) continue;
        const distractors = result.choices.filter((c) => c !== answer);
        for (const d of distractors) {
          expect(NEVER_DISTRACTORS).not.toContain(d);
          expect([answer, d, CONFUSABLE_GROUPS.some((g) => g.includes(answer) && g.includes(d))]).toEqual([answer, d, false]);
        }
      }
    }
    expect(particleDistractorCandidates('に', 12)).not.toEqual(expect.arrayContaining(['へ']));
    expect(particleDistractorCandidates('に', 12)).not.toContain('まで');
    expect(particleDistractorCandidates('に', 12)).not.toContain('と');
    expect(particleDistractorCandidates('を', 12)).not.toContain('から');
    expect(particleDistractorCandidates('の', 12)).not.toContain('が');
    expect(particleDistractorCandidates('と', 12)).not.toContain('や');
  });

  it('gives 3 or 4 choices with the answer, or null', () => {
    for (const answer of particlesUpTo(12)) {
      for (const upTo of [1, 4, 5, 6, 9, 12]) {
        const result = buildParticleChoices({ answer, upTo, rng: createRandom(upTo) });
        if (result === null) continue;
        expect(result.choices.length === 3 || result.choices.length === 4).toBe(true);
        expect(result.choices).toContain(answer);
        expect(new Set(result.choices).size).toBe(result.choices.length);
      }
    }
    // Lesson 1: は has only の left (も is focus, か final): dropped.
    expect(buildParticleChoices({ answer: 'は', upTo: 1, rng: createRandom(1) })).toBeNull();
  });

  it('leaves out what the corpus attests in the slot, and drops the item when too few are left', () => {
    for (const seed of SEEDS) {
      const result = buildParticleChoices({ answer: 'で', upTo: 12, rng: createRandom(seed), attested: (p) => p === 'に' || p === 'を' });
      expect(result?.choices).not.toContain('に');
      expect(result?.choices).not.toContain('を');
    }
    expect(buildParticleChoices({ answer: 'で', upTo: 12, rng: createRandom(1), attested: () => true })).toBeNull();
  });

  it('takes the distractors of a notes line only from the case particles', () => {
    for (const seed of SEEDS) {
      const result = buildParticleChoices({ answer: 'は', upTo: 12, rng: createRandom(seed), fromNotes: true });
      expect(result).not.toBeNull();
      for (const c of result!.choices.filter((x) => x !== 'は')) expect(NOTES_DISTRACTORS).toContain(c);
      expect(result!.choices).not.toContain('より');
      expect(result!.choices).not.toContain('や');
    }
  });

  it('gives the same choices for the same seed', () => {
    const a = buildParticleChoices({ answer: 'で', upTo: 12, rng: createRandom(42) });
    const b = buildParticleChoices({ answer: 'で', upTo: 12, rng: createRandom(42) });
    expect(a).toEqual(b);
    const many = new Set(SEEDS.map((seed) => JSON.stringify(buildParticleChoices({ answer: 'で', upTo: 12, rng: createRandom(seed) }))));
    expect(many.size).toBeGreaterThan(1);
  });
});

describe('choices the learner flagged (grammar-drill-eval, 30 Nov 2026)', () => {
  it('never offers より: it may only be the answer (昨日＿曇りだった)', () => {
    expect(ANSWER_ONLY).toEqual(['より']);
    for (const answer of particlesUpTo(12)) expect(particleDistractorCandidates(answer, 12)).not.toContain('より');
    for (const seed of SEEDS.slice(0, 40)) {
      expect(buildParticleChoices({ answer: 'は', upTo: 12, rng: createRandom(seed) })?.choices).not.toContain('より');
    }
    expect(buildParticleChoices({ answer: 'より', upTo: 12, rng: createRandom(1) })?.choices).toContain('より');
  });

  it('never offers の when a noun follows the blank (私＿学生じゃありません)', () => {
    const pieces = [word('私', null), grammar('は'), word('学生', null), grammar('じゃありません', 'copula'), mark('。')];
    expect(followedByNoun(pieces, 1)).toBe(true);
    expect(followedByNoun([word('学校', null), grammar('に'), word('行きます', 'v5k-s', ['Polite'], '行く')], 1)).toBe(false);
    for (const seed of SEEDS.slice(0, 60)) {
      const result = buildParticleChoices({ answer: 'は', upTo: 4, rng: createRandom(seed), nounAfter: true });
      expect(result?.choices).not.toContain('の');
    }
    const offered = new Set(SEEDS.slice(0, 60).flatMap((seed) => buildParticleChoices({ answer: 'は', upTo: 4, rng: createRandom(seed) })?.choices ?? []));
    expect(offered.has('の')).toBe(true);
  });

  it('blanks の only after a noun (見るのも, 大変なのは make a noun of what comes before: a later lesson)', () => {
    expect(isParticleBlank([word('私', null), grammar('の'), word('本', null)], 1, 'no-possessive')).toBe(true);
    expect(isParticleBlank([word('見る', 'v1'), grammar('の'), grammar('も')], 1, 'no-possessive')).toBe(false);
    expect(isParticleBlank([word('大変な', 'adj-na', ['な: before a noun'], '大変'), grammar('の'), grammar('は')], 1, 'no-possessive')).toBe(false);
  });

  it('drops a noun item whose noun ends a run of nouns (三 + 十 + 路: no fragment as the hint)', () => {
    const misoji = [word('三', null), word('十', null), word('路', null, [], '路', 'ろ'), grammar('じゃありません', 'copula'), mark('。')];
    expect(formBlank(misoji, "I'm not thirty years old.")).toBeNull();
    expect(formBlank([word('私', null), grammar('は'), word('学生', null, [], '学生', 'がくせい'), grammar('です', 'copula'), mark('。')], 'I am a student.')).not.toBeNull();
  });
});

describe('FORM_TAUGHT_BY', () => {
  it('names real patterns with their lesson set, and covers every form asked', () => {
    expect(Object.keys(FORM_TAUGHT_BY).sort()).toEqual(Object.keys(FORM_SHAPES).sort());
    for (const { patterns } of Object.values(FORM_TAUGHT_BY)) {
      for (const id of patterns) expect([id, typeof getPattern(id)?.mnn]).toEqual([id, 'number']);
    }
  });

  it('counts the forms from the sourced lessons', () => {
    const at = (form: FormId) => formTaughtAt(form);
    expect(['verb:masu', 'verb:masen', 'verb:mashita', 'verb:masendeshita'].map((f) => at(f as FormId))).toEqual([4, 4, 4, 4]);
    expect(at('verb:mashou')).toBe(6);
    expect(['adj-i:desu', 'adj-i:kunaidesu', 'adj-na:desu', 'adj-na:dewaarimasen'].map((f) => at(f as FormId))).toEqual([8, 8, 8, 8]);
    expect([at('adj-i:kattadesu'), at('adj-na:deshita'), at('adj-i:kunakattadesu'), at('adj-na:dewaarimasendeshita')]).toEqual([12, 12, 12, 12]);
    expect([at('noun:desu'), at('noun:dewaarimasen'), at('noun:deshita'), at('noun:dewaarimasendeshita')]).toEqual([1, 1, 12, 12]);
    for (const form of Object.keys(FORM_SHAPES) as FormId[]) if (FORM_SHAPES[form].register === 'plain') expect([form, at(form)! >= 20]).toEqual([form, true]);
    expect(at('verb:volitional')).toBe(31);
    expect(formPattern('verb:tai')).toBe('tai');
    expect(formPattern('adj-i:katta')).toBe('nai-ta');
    expect([formPattern('noun:datta'), formPattern('noun:janakatta')]).toEqual(['desu', 'janai']);
  });

  it('gives each form of a register and class its own tense, polarity and mood', () => {
    const seen = new Set<string>();
    for (const [form, s] of Object.entries(FORM_SHAPES)) {
      const key = `${form.split(':')[0]}|${s.register}|${s.tense}|${s.polarity}|${s.mood}`;
      expect([form, seen.has(key)]).toEqual([form, false]);
      seen.add(key);
    }
  });
});

describe('form blanks', () => {
  const end = (piece: Piece) => [word('私', null), grammar('は'), piece, mark('。')];
  const taberu = (text: string, steps: string[]) => word(text, 'v1', steps, '食べる', 'たべる');

  it('blanks only the sentence-final predicate, only with English, only an exact conjugate() form', () => {
    expect(formBlank(end(taberu('食べました', ['Polite past'])), 'I ate.')).toMatchObject({ form: 'verb:mashita', answer: '食べました', index: 2, hint: { written: '食べる' } });
    expect(formBlank(end(taberu('食べました', ['Polite past'])), null)).toBeNull();
    expect(formBlank(end(taberu('食べました', ['Polite past'])), ' ')).toBeNull();
    expect(formBlank(end(taberu('食べています', ['て-form', 'ている: is …ing / has …', 'Polite'])), 'I am eating.')).toBeNull();
    expect(formBlank([taberu('食べます', ['Polite']), grammar('か'), mark('。')], 'Do you eat?')).toBeNull();
    expect(formBlank(end(word('学生', null)), 'I am a student.')).toBeNull();
  });

  it('follows the kana when the sentence writes the word in kana', () => {
    const blank = formBlank(end(word('あります', 'v5r-i', ['Polite'], '有る', 'ある')), 'There is.');
    expect(blank).toMatchObject({ spelling: 'reading', answer: 'あります', hint: { written: 'ある' } });
    for (const seed of SEEDS.slice(0, 20)) {
      const result = buildFormChoices(blank!, 12, createRandom(seed))!;
      for (const c of result.choices) expect(c).toMatch(/^あり/);
    }
  });

  const choicesFor = (blank: FormBlank, upTo: number) =>
    SEEDS.map((seed) => buildFormChoices(blank, upTo, createRandom(seed))).filter((r): r is NonNullable<typeof r> => r !== null);
  const shapeOf = (blank: FormBlank, text: string) => {
    const group = blank.form.split(':')[0] as Parameters<typeof predicateForms>[0];
    const f = predicateForms(group, blank.lemma, blank.style).find((x) => (blank.spelling === 'written' ? x.written : x.reading) === text);
    return FORM_SHAPES[f!.id];
  };

  it('keeps every choice in the answer’s register, with distinct signatures, 3 or 4 of them', () => {
    const cases: [Piece, string, number][] = [
      [taberu('食べました', ['Polite past']), 'polite', 12],
      [taberu('食べた', ['Past']), 'plain', 31],
      [word('高かったです', 'adj-i', ['Polite past'], '高い', 'たかい'), 'polite', 12],
      [word('静かでした', 'adj-na', ['Polite past'], '静か', 'しずか'), 'polite', 12],
      [word('静かじゃない', 'adj-na', ['Negative'], '静か', 'しずか'), 'plain', 20],
      [word('高くなかったです', 'adj-i', ['Negative', 'Polite past'], '高い', 'たかい'), 'polite', 12],
      [word('高くありませんでした', 'adj-i', ['Polite past negative'], '高い', 'たかい'), 'polite', 12],
      [word('よくなかったです', 'adj-ix', ['Negative', 'Polite past'], 'いい', 'いい'), 'polite', 12],
    ];
    for (const [piece, register, upTo] of cases) {
      const blank = formBlank(end(piece), 'English.')!;
      expect([piece.text, blank !== null]).toEqual([piece.text, true]);
      const all = choicesFor(blank, upTo);
      expect(all.length).toBe(SEEDS.length);
      for (const { choices } of all) {
        expect(choices.length === 3 || choices.length === 4).toBe(true);
        expect(choices).toContain(piece.text);
        const shapes = choices.map((c) => shapeOf(blank, c));
        expect(shapes.every((s) => s.register === register)).toBe(true);
        expect(new Set(shapes.map((s) => `${s.tense}|${s.polarity}|${s.mood}`)).size).toBe(choices.length);
      }
    }
    // 食べた and 食べました never meet.
    for (const { choices } of choicesFor(formBlank(end(taberu('食べた', ['Past'])), 'I ate.')!, 50)) expect(choices).not.toContain('食べました');
  });

  it('offers only forms taught by the lesson, and drops an answer not taught yet', () => {
    const blank = formBlank(end(taberu('食べました', ['Polite past'])), 'I ate.')!;
    for (const { choices } of choicesFor(blank, 4)) expect(choices).not.toContain('食べましょう');
    expect(choicesFor(blank, 6).some(({ choices }) => choices.includes('食べましょう'))).toBe(true);
    expect(buildFormChoices(blank, 3, createRandom(1))).toBeNull();
    // Adjective past from lesson 12.
    const past = formBlank(end(word('高かったです', 'adj-i', ['Polite past'], '高い', 'たかい')), 'It was expensive.')!;
    expect(buildFormChoices(past, 11, createRandom(1))).toBeNull();
    const present = formBlank(end(word('高いです', 'adj-i', ['Polite'], '高い', 'たかい')), 'It is expensive.')!;
    for (const { choices } of choicesFor(present, 8)) expect(choices).not.toContain('高かったです');
    // Plain answers wait for lesson 20; volitional for 31.
    const plain = formBlank(end(taberu('食べた', ['Past'])), 'I ate.')!;
    expect(buildFormChoices(plain, 19, createRandom(1))).toBeNull();
    for (const { choices } of choicesFor(plain, 30)) expect(choices).not.toContain('食べよう');
  });

  it('blanks the copula after a noun, with the noun as the hint, from lesson 1 to its past at 12', () => {
    const gakusei = word('学生', null, [], '学生', 'がくせい');
    const blank = formBlank([word('私', null), grammar('は'), gakusei, grammar('でした', 'copula'), mark('。')], 'I was a student.')!;
    expect(blank).toMatchObject({ form: 'noun:deshita', index: 3, count: 1, answer: 'でした', hint: { written: '学生', reading: 'がくせい' } });
    expect(buildFormChoices(blank, 11, createRandom(1))).toBeNull();
    for (const { choices } of choicesFor(blank, 12)) expect([...choices].sort()).toEqual(['じゃありません', 'じゃありませんでした', 'でした', 'です'].sort());
    // Lesson 1 has two noun forms only: too few choices.
    const present = formBlank([gakusei, grammar('です', 'copula'), mark('。')], 'I am a student.')!;
    expect(present.form).toBe('noun:desu');
    expect(buildFormChoices(present, 1, createRandom(1))).toBeNull();
    // Plain forms from lesson 20, never mixed with the polite ones.
    const plain = formBlank([gakusei, grammar('だった', 'copula'), mark('。')], 'He was a student.')!;
    expect(buildFormChoices(plain, 19, createRandom(1))).toBeNull();
    for (const { choices } of choicesFor(plain, 20)) expect([...choices].sort()).toEqual(['じゃない', 'じゃなかった', 'だ', 'だった'].sort());
    // A blank across the pieces the breakdown splits it into (学生 + じゃ + ありませんでした).
    const split = formBlank([gakusei, word('じゃ', null), word('ありませんでした', 'v5r-i', ['Polite past negative'], '有る', 'ある'), mark('。')], 'He was not a student.')!;
    expect(split).toMatchObject({ form: 'noun:dewaarimasendeshita', index: 1, count: 2, answer: 'じゃありませんでした' });
    // Not after a word that makes a pattern with the copula, nor before か.
    expect(formBlank([word('行く', 'v5k-s', [], '行く', 'いく'), word('つもり', null), grammar('です', 'copula'), mark('。')], 'I intend to go.')).toBeNull();
    expect(formBlank([gakusei, grammar('です', 'copula'), grammar('か'), mark('。')], 'Are you a student?')).toBeNull();
  });

  it('recognises both spellings of a negative, and keeps the answer’s spelling in the other choices', () => {
    const takai = (text: string) => formBlank(end(word(text, 'adj-i', [], '高い', 'たかい')), 'It was not expensive.')!;
    for (const [text, others] of [
      ['高くなかったです', ['高くないです']],
      ['高くありませんでした', ['高くありません']],
    ] as const) {
      const blank = takai(text);
      expect([text, blank.form]).toEqual([text, 'adj-i:kunakattadesu']);
      for (const { choices } of choicesFor(blank, 12)) {
        for (const other of others) expect(choices).toContain(other);
        expect(choices.filter((c) => /くなかったです|くありませんでした/.test(c))).toEqual([text]);
      }
    }
    const shizuka = (texts: Piece[]) => formBlank([word('部屋', null), grammar('は'), ...texts, mark('。')], 'It was not quiet.')!;
    const deWa = shizuka([word('静かではありません', 'adj-na', ['Polite negative'], '静か', 'しずか'), grammar('でした', 'copula')]);
    expect(deWa).toMatchObject({ form: 'adj-na:dewaarimasendeshita', index: 2, count: 2, answer: '静かではありませんでした' });
    for (const { choices } of choicesFor(deWa, 12)) for (const c of choices) expect(c).not.toMatch(/じゃ/);
    const ja = shizuka([word('静か', 'adj-na', [], '静か', 'しずか'), grammar('じゃありません', 'copula')]);
    expect(ja).toMatchObject({ form: 'adj-na:dewaarimasen', count: 2 });
    for (const { choices } of choicesFor(ja, 12)) for (const c of choices) expect(c).not.toMatch(/では|ないです/);
  });

  it('knows every form conjugate() gives of a class the drill asks, in one of its spellings', () => {
    const { conjugate, NOUN_CODE } = jest.requireActual('@/utils/conjugation') as typeof import('@/utils/conjugation');
    const styles = [false, true].flatMap((dewa) => [false, true].map((naidesu) => ({ dewa, naidesu })));
    const cases: [Parameters<typeof predicateForms>[0], string, string, string][] = [
      ['verb', '食べる', 'たべる', 'v1'],
      ['adj-i', '高い', 'たかい', 'adj-i'],
      ['adj-i', 'いい', 'いい', 'adj-ix'],
      ['adj-na', '静か', 'しずか', 'adj-na'],
      ['noun', '', '', NOUN_CODE],
    ];
    for (const [group, written, reading, code] of cases) {
      const known = new Set(styles.flatMap((style) => predicateForms(group, { written, reading, code }, style).map((f) => `${f.id}=${f.written}`)));
      const asked = conjugate(written, reading, code).filter((f) => `${group}:${f.key}` in FORM_SHAPES);
      expect(asked.length).toBeGreaterThanOrEqual(5);
      for (const f of asked) expect(known.has(`${group}:${f.key}=${f.written}`)).toBe(true);
    }
  });

  it('gives verbs of state no たい, ましょう or volitional', () => {
    for (const [text, dictionary, reading, code] of [
      ['あります', '有る', 'ある', 'v5r-i'],
      ['います', '居る', 'いる', 'v1'],
      ['分かります', '分かる', 'わかる', 'v5r'],
      ['できます', '出来る', 'できる', 'v1'],
    ]) {
      const blank = formBlank(end(word(text, code, ['Polite'], dictionary, reading)), 'English.')!;
      expect([text, blank !== null]).toEqual([text, true]);
      for (const { choices } of choicesFor(blank, 50)) for (const c of choices) expect([text, c, /(ましょう|たい|よう|ろう)$/.test(c)]).toEqual([text, c, false]);
    }
    const plain = formBlank(end(word('ある', 'v5r-i', [], '有る', 'ある')), 'There is.')!;
    for (const { choices } of choicesFor(plain, 50)) expect(choices).not.toContain('ありたい');
  });

  it('gives the same choices for the same seed', () => {
    const blank = formBlank(end(taberu('食べました', ['Polite past'])), 'I ate.')!;
    expect(buildFormChoices(blank, 12, createRandom(9))).toEqual(buildFormChoices(blank, 12, createRandom(9)));
  });

  it('lists a sentence’s points: particles, then the form once taught', () => {
    const pieces = [word('学校', null), grammar('に'), word('行きます', 'v5k-s', ['Polite'], '行く', 'いく'), mark('。')];
    expect(drillPoints(pieces, 4, 'I go to school.').map((p) => p.kind)).toEqual(['particle', 'form']);
    expect(drillPoints(pieces, 4, null).map((p) => p.kind)).toEqual(['particle']);
    expect(drillPoints(pieces, 3, 'I go to school.')).toEqual([]);
  });
});

describe('sentences the drill leaves out', () => {
  it('drops a whole sentence, or only the blank named', () => {
    expect(isFitSentence(79951)).toBe(false);
    expect(isFitSentence(202152, 'で')).toBe(false);
    expect(isFitSentence(202152)).toBe(true);
    expect(isFitSentence(202152, 'ね')).toBe(true);
    expect(isFitSentence(1)).toBe(true);
  });
});
