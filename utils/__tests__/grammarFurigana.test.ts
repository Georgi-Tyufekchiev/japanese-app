import { ADVERB_PARTNERS } from '../adverbs';
import { CLAUSE_CONNECTORS, STARTERS } from '../connectors';
import { DIRECTION_NOTE, DIRECTIONS, FAVOUR_VERBS, GIVER_VIEWS, GIVING_VERBS, POLITE_VERBS } from '../giving';
import { GRAMMAR } from '../grammar';
import { GRAMMAR_DIAGRAM_TEXTS } from '../grammarDiagrams';
import { GRAMMAR_PATTERNS, patternTitleParts, searchTerms } from '../grammarPatterns';
import { counterReading, nanReading, unreadKanji } from '../grammarReadings';
import { KOSOADO, KOSOADO_COLUMNS, PRONOUNS } from '../kosoado';
import { COUNTERS, DURATIONS } from '../numbers';
import { PARTICLE_COMPARISONS, PARTICLES } from '../particles';
import { ANSWERING, QUESTION_WORDS, QWORD_TABLE, QWORD_TABLE_NOTE, STATEMENT_TO_QUESTION, WAYS_TO_ASK } from '../questions';
import { parseRubyText, rubyFromReading, stripRuby } from '../ruby';
import { ENDING_COMPARISONS, SENTENCE_ENDINGS } from '../sentenceEndings';

/**
 * Every kanji of the grammar text has its reading (the learner's rule, 30 November 2026): a pattern's meaning, formation,
 * note, points and notes, the reference pages' meanings, notes and rules, the adverbs' notes and the breakdown's grammar
 * table (GrammarEntry), in ruby bracket syntax (utils/ruby.ts). `scripts/grammar-furigana.js` writes the readings
 * (`npm run grammar:furigana`): from the dictionary breakdown, or from the sourced rules in utils/grammarReadings.ts
 * (何, number + counter). Readings are never written by hand or by an AI.
 */

describe('unreadKanji', () => {
  it('finds a kanji with no reading', () => {
    expect(unreadKanji('私は学生[がくせい]です')).toEqual(['私']);
    expect(unreadKanji('何[なに]を食べる')).toEqual(['食']);
  });

  it('accepts text with every kanji covered, kana-only text and English', () => {
    expect(unreadKanji('私[わたし]は学生[がくせい]です')).toEqual([]);
    expect(unreadKanji('これはペンです。')).toEqual([]);
    expect(unreadKanji('As for … (a noun + は)')).toEqual([]);
  });

  it('lets a counter be that the note reads beside the number, or that utils/numbers.ts has no reading for', () => {
    expect(unreadKanji('4時 よじ, 3本 さんぼん')).toEqual([]);
    expect(unreadKanji('4時[とき]')).toEqual([]);
    expect(unreadKanji('1時間[いちじかん]ぐらい')).toEqual([]);
    // The reading of 3本 is in utils/numbers.ts, so it is to be written; a kanji word after it is a miss too.
    expect(unreadKanji('3本の木')).toEqual(['本', '木']);
    expect(unreadKanji('|3本[さんぼん]の木')).toEqual(['木']);
  });

  it('lets a note about a reading leave that kanji alone', () => {
    expect(unreadKanji('何も is read なにも')).toEqual([]);
    expect(unreadKanji('Irregular: the reading of 来 changes — こない')).toEqual([]);
    expect(unreadKanji('The old が "of", kept in place names (霞[かすみ]ヶ関[せき]). Read が.')).toEqual([]);
  });

  it('wants a reading on the kanji around ヶ and on a number of hours, whatever the note says about them', () => {
    expect(unreadKanji('place names (霞ヶ関). Read が.')).toEqual(['霞', '関']);
    expect(unreadKanji('after a number (三ヶ所: three places). Read か.')).toEqual(['三', '所']);
    expect(unreadKanji('三[さん]ヶ所[しょ]')).toEqual([]);
    expect(unreadKanji('Approximately (1時間ぐらい).')).toEqual(['時', '間']);
    expect(unreadKanji('1時間[いちじかん]ぐらい')).toEqual([]);
  });

  it('does not take literal parentheses for a reading', () => {
    expect(unreadKanji('日曜日(に)行きます')).toEqual(['日', '曜', '日', '行']);
  });
});

describe('nanReading (何: A L6 section 3, utils/questions.ts)', () => {
  it('reads なん before です, だ, の, the た, だ and な rows and a counter', () => {
    expect(nanReading('これは', 'ですか')).toBe('なん');
    expect(nanReading('', 'の本')).toBe('なん');
    expect(nanReading('', 'だっけ')).toBe('なん');
    expect(nanReading('', 'でも')).toBe('なん');
    expect(nanReading('', 'と')).toBe('なん');
    expect(nanReading('', '時間待ちました')).toBe('なん');
    expect(nanReading('', '曜日')).toBe('なん');
  });

  it('reads なに otherwise', () => {
    expect(nanReading('', 'を食べる')).toBe('なに');
    expect(nanReading('', 'か食べたい')).toBe('なに');
    expect(nanReading('', 'も食べない')).toBe('なに');
    expect(nanReading('', 'が一番')).toBe('なに');
    expect(nanReading('', '')).toBe('なに');
  });

  it('reads なん where a note names 何 for the counter', () => {
    expect(nanReading('ぼん after 3 and ', ' (さんぼん)')).toBe('なん');
    expect(nanReading('Ask with どのくらい, or ', ' + unit: 何時間')).toBe('なん');
    expect(nanReading('Ask with ', ' in front of the unit')).toBe('なん');
  });
});

describe('counterReading (utils/numbers.ts)', () => {
  it('reads the hour, month, day, minute, yen and counted things from the tables', () => {
    expect(counterReading('4', '時')).toBe('よじ');
    expect(counterReading('10', '時')).toBe('じゅうじ');
    expect(counterReading('７', '月')).toBe('しちがつ');
    expect(counterReading('3', '日')).toBe('みっか');
    expect(counterReading('10', '分')).toBe('じゅっぷん');
    expect(counterReading('3', '本')).toBe('さんぼん');
    expect(counterReading('4', '人')).toBe('よにん');
    expect(counterReading('500', '円')).toBe('ごひゃくえん');
  });

  it('has no reading where the tables have none', () => {
    expect(counterReading('11', '本')).toBeNull();
    expect(counterReading('1', '時', '間')).toBeNull();
    expect(counterReading('13', '月')).toBeNull();
    expect(counterReading('2', '年')).toBeNull();
  });
});

describe('rubyFromReading', () => {
  it('keeps the shared kana outside and puts the rest under one base', () => {
    expect(rubyFromReading('食べない', 'たべない')).toBe('食[た]べない');
    expect(rubyFromReading('来ない', 'こない')).toBe('来[こ]ない');
    expect(rubyFromReading('お待ちください', 'おまちください')).toBe('お待[ま]ちください');
    expect(rubyFromReading('静かな', 'しずかな')).toBe('静[しず]かな');
    expect(rubyFromReading('勉強', 'べんきょう')).toBe('勉強[べんきょう]');
  });

  it('leaves kana, and a pair that does not line up, plain', () => {
    expect(rubyFromReading('わかる', 'わかる')).toBe('わかる');
    expect(rubyFromReading('行く', '')).toBe('行く');
  });

  it('spells back both the written form and the reading', () => {
    for (const [written, reading] of [['引き受ける', 'ひきうける'], ['見えない', 'みえない'], ['大きくない', 'おおきくない']]) {
      const parsed = parseRubyText(rubyFromReading(written, reading));
      expect(parsed.map((p) => p.text).join('')).toBe(written);
      expect(parsed.map((p) => p.reading ?? p.text).join('')).toBe(reading);
    }
  });
});

/** The grammar text by place, as the screens show it. */
function grammarTexts(): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  const add = (where: string, text: string | undefined) => {
    if (text) out.push({ where, text });
  };
  for (const p of GRAMMAR_PATTERNS) {
    add(`${p.id}.meaning`, p.meaning);
    add(`${p.id}.formation`, p.formation);
    add(`${p.id}.note`, p.note);
    p.points.forEach((t, i) => add(`${p.id}.points[${i}]`, t));
    p.notes.forEach((t, i) => add(`${p.id}.notes[${i}]`, t));
  }
  for (const w of QUESTION_WORDS) {
    add(`question ${w.text}.meaning`, w.meaning);
    add(`question ${w.text}.note`, w.note);
  }
  for (const w of WAYS_TO_ASK) {
    add(`ask ${w.head}.meaning`, w.meaning);
    add(`ask ${w.head}.note`, w.note);
  }
  STATEMENT_TO_QUESTION.forEach((s, i) => add(`statement[${i}].how`, s.how));
  for (const row of QWORD_TABLE) for (const [key, form] of Object.entries(row.forms)) add(`question table ${row.word}${key}`, form.ja);
  add('question table note', QWORD_TABLE_NOTE);
  ANSWERING.forEach((a, i) => {
    add(`answering[${i}].question`, a.question);
    a.answers.forEach((t, j) => add(`answering[${i}].answers[${j}]`, t));
    add(`answering[${i}].how`, a.how);
  });
  for (const s of STARTERS) {
    add(`starter ${s.text}.meaning`, s.meaning);
    add(`starter ${s.text}.note`, s.note);
  }
  for (const c of CLAUSE_CONNECTORS) {
    add(`connector ${c.head}.meaning`, c.meaning);
    add(`connector ${c.head}.note`, c.note);
  }
  for (const c of KOSOADO_COLUMNS) add(`kosoado column ${c.head}.meaning`, c.meaning);
  for (const row of KOSOADO) {
    add(`kosoado ${row.label}.note`, row.note);
    for (const f of row.forms) add(`kosoado ${f.text}.meaning`, f.meaning);
  }
  // Giving & receiving (utils/giving.ts): the diagram's labels, the verbs and the giver views.
  for (const d of DIRECTIONS) {
    add(`giving ${d.verb}.mine`, d.mine);
    add(`giving ${d.verb}.other`, d.other);
  }
  add('giving direction note', DIRECTION_NOTE);
  for (const v of [...GIVING_VERBS, ...POLITE_VERBS, ...FAVOUR_VERBS]) {
    add(`giving ${v.head}.meaning`, v.meaning);
    add(`giving ${v.head}.note`, v.note);
    add(`giving ${v.head}.example`, v.example.ja);
  }
  GIVER_VIEWS.forEach((g, i) => {
    add(`giver view[${i}].flow`, g.flow);
    add(`giver view[${i}].ja`, g.ja);
    add(`giver view[${i}].how`, g.how);
  });
  // Particles (utils/particles.ts): the particles and the "Which one?" tables, cells included.
  for (const p of PARTICLES) {
    add(`particle ${p.head}.meaning`, p.meaning);
    add(`particle ${p.head}.note`, p.note);
    add(`particle ${p.head}.example`, p.example.ja);
  }
  for (const c of PARTICLE_COMPARISONS) {
    for (const row of c.rows) {
      add(`particle table ${c.title} ${row.label}`, row.label);
      row.cells.forEach((cell, i) => add(`particle table ${c.title} ${row.label}[${i}]`, cell));
    }
    c.examples.forEach((e, i) => add(`particle table ${c.title} example[${i}]`, e.ja));
  }
  // Sentence endings (utils/sentenceEndings.ts): the endings and the "Which one?" tables, cells included.
  for (const e of SENTENCE_ENDINGS) {
    add(`ending ${e.head}.meaning`, e.meaning);
    add(`ending ${e.head}.note`, e.note);
    add(`ending ${e.head}.example`, e.example.ja);
  }
  for (const c of ENDING_COMPARISONS) {
    for (const row of c.rows) {
      add(`ending table ${c.title} ${row.label}`, row.label);
      row.cells.forEach((cell, i) => add(`ending table ${c.title} ${row.label}[${i}]`, cell));
    }
    c.examples.forEach((e, i) => add(`ending table ${c.title} example[${i}]`, e.ja));
  }
  // The grammar diagrams (utils/grammarDiagrams.ts): every label that can hold Japanese.
  for (const t of GRAMMAR_DIAGRAM_TEXTS) add(`diagram ${t.where}`, t.text);
  for (const p of PRONOUNS) {
    add(`pronoun ${p.text}${p.reading}.meaning`, p.meaning);
    add(`pronoun ${p.text}${p.reading}.note`, p.note);
  }
  for (const c of [...COUNTERS, ...DURATIONS]) {
    add(`counter ${c.symbol}.counts`, c.counts);
    add(`counter ${c.symbol}.rule`, c.rule);
    for (const t of c.examples ?? []) add(`counter ${c.symbol} example ${t.en}`, t.ja);
  }
  for (const [word, partner] of Object.entries(ADVERB_PARTNERS)) add(`adverb ${word}.note`, partner.note);
  // The breakdown's grammar table (GrammarEntry): the note under a particle or an ending.
  for (const g of GRAMMAR) {
    add(`grammar ${g.text}.meaning`, g.meaning);
    add(`grammar ${g.text}.note`, g.note);
  }
  return out;
}

describe('the grammar text has furigana on every kanji', () => {
  it('has text to check', () => {
    expect(grammarTexts().length).toBeGreaterThan(1000);
  });

  it('leaves no kanji without a reading', () => {
    const misses = grammarTexts()
      .map(({ where, text }) => ({ where, kanji: unreadKanji(text) }))
      .filter((m) => m.kanji.length > 0)
      .map((m) => `${m.where}: ${m.kanji.join('')}`);
    expect(misses).toEqual([]);
  });

  it('has text from the seven patterns added on 30 November 2026 and from the breakdown table', () => {
    const wheres = grammarTexts().map((t) => t.where);
    for (const id of ['superlative', 'naide', 'tara-ba-ii', 'wa-ga-adj', 'te-itadakemasenka', 'keigo-respectful', 'keigo-humble']) {
      expect(wheres.filter((w) => w.startsWith(`${id}.`)).length).toBeGreaterThan(2);
    }
    expect(wheres).toContain('grammar を.note');
  });

  it('has a reading for every kanji of the examples too', () => {
    const misses = GRAMMAR_PATTERNS.map((p) => ({ id: p.id, kanji: unreadKanji(p.example.ja) }))
      .filter((m) => m.kanji.length > 0)
      .map((m) => `${m.id}: ${m.kanji.join('')}`);
    expect(misses).toEqual([]);
  });

  it('reads 何 by the rule: なん before です / だ / の, the た, だ and な rows and a counter, なに otherwise', () => {
    const wrong: string[] = [];
    const texts = [...grammarTexts(), ...GRAMMAR_PATTERNS.map((p) => ({ where: `${p.id}.example`, text: p.example.ja }))];
    for (const { where, text } of texts) {
      const segments = parseRubyText(text);
      segments.forEach((segment, i) => {
        if (segment.text !== '何' || segment.reading === undefined) return;
        const wanted = nanReading(
          segments.slice(0, i).map((s) => s.text).join(''),
          segments.slice(i + 1).map((s) => s.text).join(''),
        );
        if (segment.reading !== wanted) wrong.push(`${where}: 何[${segment.reading}] should be ${wanted}`);
      });
    }
    expect(wrong).toEqual([]);
  });

  it('writes a number with its counter as one base, read from utils/numbers.ts', () => {
    const wrong: string[] = [];
    for (const { where, text } of grammarTexts()) {
      for (const segment of parseRubyText(text)) {
        const m = /^([0-9０-９]+)(.)$/u.exec(segment.text);
        if (!m || segment.reading === undefined) continue;
        const wanted = counterReading(m[1], m[2]);
        if (wanted !== segment.reading) wrong.push(`${where}: ${segment.text}[${segment.reading}] should be ${wanted}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('shows no bracket where the text is plain: titles, search terms, and the text stripped of its readings', () => {
    for (const p of GRAMMAR_PATTERNS) {
      const parts = patternTitleParts(p.title);
      expect([p.id, `${parts.pattern ?? ''}${parts.gloss ?? ''}`.includes('[')]).toEqual([p.id, false]);
      for (const term of [...searchTerms(p, false), ...searchTerms(p, true)]) expect([p.id, term.includes('[')]).toEqual([p.id, false]);
    }
    const left = grammarTexts().filter(({ text }) => /[\[\]［］]/.test(stripRuby(text)));
    expect(left.map((t) => t.where)).toEqual([]);
  });
});
