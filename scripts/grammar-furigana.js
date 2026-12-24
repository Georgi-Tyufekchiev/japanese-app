/**
 * `npm run grammar:furigana`: furigana for the grammar text (docs/rules.md 12; the learner's rule: every kanji of a
 * pattern's meaning / formation / note, a refresher's points and notes, and the reference pages' notes and meanings has
 * its reading, written in ruby bracket syntax, utils/ruby.ts).
 *
 * How: each target file (`TARGETS`) is parsed with the TypeScript compiler, the string fields are found by property
 * name (`props`), by call (`calls`: `starter('そして', meaning, note…)` takes arguments 1 and 2) and by constant name
 * (`consts`). Text that is already in brackets is left alone. Every other run of Japanese with a kanji in it is broken
 * down with the app's own `breakDownTexts` (the dictionary pieces carry JMdict / JmdictFurigana readings) and each word
 * piece is written as `学生[がくせい]`. READINGS ARE NEVER WRITTEN BY HAND OR BY AN AI: a kanji with no dictionary reading
 * (an unknown piece, a grammar-table piece, a guess) stays plain and is listed in the report.
 *
 * Dry run by default: nothing in the repo changes. It writes, to OUT_DIR (default: <temp>/claude/furigana-work),
 *   converted/<file>   each target file as it would be after the conversion
 *   changes.tsv        file, line, before, after
 *   report.md          what to check by eye: unknown pieces, kanji left without a reading, words with several
 *                      dictionary readings where the context decides (何, 一日, 日本, 今日, 上手, 人…), notes that state
 *                      a reading themselves (must agree with the one written), strings written as templates
 * `APPLY=1` rewrites the target files in place (once the data files are stable and nobody else is editing them) and
 * copies the check list to .private/grammar-furigana-check.md. `FILES=utils/questions.ts,utils/numbers.ts` limits the
 * run to some targets.
 *
 * What the dictionary can't settle is decided by sourced rules (utils/grammarReadings.ts), never by a guess:
 *   何                 なん before です / だ / の, the た, だ and な rows and a counter, なに otherwise (utils/questions.ts,
 *                      Minna no Nihongo lesson 6 section 3)
 *   digit + counter    the whole "4時" is one ruby base, read from utils/numbers.ts (hourReading, dayReading, MONTHS,
 *                      minuteReading, yenReading, COUNTERS); where that file has no reading it stays plain and is listed;
 *                      when the note itself says the reading beside it ("4時 よじ") it stays plain too
 *   a note about a reading   "the reading of 来 changes", "何も is read なにも": no furigana on the kanji the note is about
 *   WEEKDAY_NOTE       the seven weekday kanji read as in the weekday names of utils/numbers.ts (げつ, か, すい…)
 * Everything else is the dictionary breakdown's choice; the spellings with more than one reading are listed instance by
 * instance in the check file for the learner.
 *
 * Not part of `npm test`; needs the built assets/dict.db. The test of the result is
 * utils/__tests__/grammarFurigana.test.ts.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
const { createNodeDatabase, hasDictionary } = require('../services/db/__testSupport__/nodeDatabase');
const { parseRubyText, toRubyText, rubyPlainText, stripRuby } = require('../utils/ruby');
const { nanReading, counterReading, readingStatedReason } = require('../utils/grammarReadings');
const { WEEKDAYS } = require('../utils/numbers');

let mockDb;
jest.mock('../services/db/connection', () => ({ getDatabase: () => mockDb }));

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = process.env.OUT_DIR ? path.resolve(process.env.OUT_DIR) : path.join(os.tmpdir(), 'claude', 'furigana-work');
const APPLY = process.env.APPLY === '1';
jest.setTimeout(30 * 60 * 1000);

/**
 * The string fields of the grammar text. `props`: a property whose value is a string or an array of strings;
 * `calls`: a function (or method) whose arguments at these indexes are text; `consts`: a constant holding a string.
 */
const TARGETS = [
  { file: 'utils/grammarPatterns.ts', props: ['meaning', 'formation', 'note'] },
  { file: 'utils/grammarRefreshers.ts', props: ['points', 'notes'] },
  { file: 'utils/patternHeadings.ts', props: ['ja'] },
  { file: 'utils/questions.ts', props: ['meaning', 'note', 'how', 'ja', 'question', 'answers'], consts: ['QWORD_TABLE_NOTE'] },
  { file: 'utils/giving.ts', props: ['meaning', 'note', 'ja', 'how', 'flow', 'mine', 'other'], consts: ['DIRECTION_NOTE'] },
  { file: 'utils/particles.ts', props: ['meaning', 'note', 'ja', 'label', 'cells'] },
  { file: 'utils/sentenceEndings.ts', props: ['meaning', 'note', 'ja', 'label', 'cells'] },
  { file: 'utils/connectors.ts', props: ['meaning', 'note'], calls: { starter: [1, 2] } },
  { file: 'utils/kosoado.ts', props: ['meaning', 'note'], calls: { f: [1] } },
  { file: 'utils/numbers.ts', props: ['rule', 'counts'] },
  // The breakdown's grammar table (GrammarEntry): entry(kind, text, meaning, note, reading?).
  { file: 'utils/grammar.ts', props: ['meaning', 'note'], calls: { entry: [2, 3] } },
  { file: 'utils/adverbs.ts', props: ['note'] },
  // Notes made in code, with the word's own forms in them: only the fixed text can be converted (see `dynamic`).
  { file: 'utils/grammarNotes.ts', calls: { 'notes.push': [0] } },
  { file: 'app/(tabs)/lessons/numbers.tsx', props: ['note'], consts: ['WEEKDAY_NOTE'] },
  { file: 'reader/src/study/grammar/NumbersTables.tsx', props: ['note'] },
];

/** Words whose reading the context decides, whatever the dictionary says (the learner checks each one). */
const CONTEXT_WORDS = new Set(['何', '一日', '日本', '今日', '上手', '下手', '人', '明日', '昨日', '大人', '今朝', '行方', '方', '後', '中', '月', '日', '年', '時', '分']);

const KANJI = /[㐀-䶿一-鿿豈-﫿々〆ヶ]/u;
/** Characters of a run that is broken down: kana, kanji, the long mark and the iteration mark. */
const RUN = /[ぁ-ゖァ-ヺー々〆ヶ㐀-䶿一-鿿豈-﫿]+/gu;
const hasKanji = (text) => KANJI.test(text);
const rel = (file) => file.replace(/\\/g, '/');
const slug = (file) => rel(file).replace(/[/()[\]]/g, '__');

/** The text fields of a file: where they are and what they hold. */
function collect(target) {
  const full = path.join(ROOT, target.file);
  const text = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
  const kind = target.file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(target.file, text, ts.ScriptTarget.Latest, true, kind);
  const props = new Set(target.props ?? []);
  const consts = new Set(target.consts ?? []);
  const calls = target.calls ?? {};
  const fields = [];
  const dynamic = [];
  const lineOf = (node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;

  const take = (node, where) => {
    if (!node) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      fields.push({ node, value: node.text, where, line: lineOf(node), template: ts.isNoSubstitutionTemplateLiteral(node) });
    } else if (ts.isArrayLiteralExpression(node)) {
      node.elements.forEach((element) => take(element, where));
    } else if (ts.isTemplateExpression(node)) {
      const fixed = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)];
      if (fixed.some(hasKanji)) {
        const shown = node.head.text + node.templateSpans.map((span) => '${' + span.expression.getText(source) + '}' + span.literal.text).join('');
        dynamic.push({ file: target.file, line: lineOf(node), where, text: shown });
      }
    } else if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) {
      take(node.expression, where);
    }
  };

  const visit = (node) => {
    if (ts.isPropertyAssignment(node)) {
      const name = ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : null;
      if (name && props.has(name)) take(node.initializer, `.${name}`);
    } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && consts.has(node.name.text)) {
      take(node.initializer, node.name.text);
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(source);
      if (calls[callee]) calls[callee].forEach((i) => take(node.arguments[i], `${callee}(…)`));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { text, source, fields, dynamic };
}

/** The runs of Japanese with a kanji in a plain stretch of text, with where they sit in it. */
function runsOf(plain) {
  const out = [];
  // A run right after a digit starts with a counter (4時, 3本): the breakdown reads it as the plain noun (とき, ほん), so the
  // reading comes from utils/numbers.ts instead (counterReading), or the counter stays plain.
  for (const m of plain.matchAll(RUN)) if (hasKanji(m[0])) out.push({ text: m[0], at: m.index, afterDigit: m.index > 0 && /[0-9０-９]/.test(plain[m.index - 1]) });
  return out;
}

/** Adjacent annotated segments of one word are one ruby (学[がく] 生[せい] -> 学生[がくせい]). */
function mergeReadings(segments) {
  const out = [];
  for (const segment of segments) {
    const last = out[out.length - 1];
    if (segment.reading !== undefined && last && last.reading !== undefined) last.reading += segment.reading, (last.text += segment.text);
    else out.push({ ...segment });
  }
  return out;
}

/** A second reading of the same spelling is worth the learner's look when the corpus uses it this often. */
const OTHER_READING_USAGE = 10;

/** The readings other dictionary entries give the same spelling (so a word with one spelling and several sounds is found). */
async function otherReadings(db, spelling, reading) {
  return db.getAllAsync('SELECT reading, usage FROM words WHERE word = ? AND reading <> ? AND usage >= ? ORDER BY usage DESC', spelling, reading, OTHER_READING_USAGE);
}

/**
 * One run of Japanese as furigana segments, and what to check about it. `firstCount` is how many segments its first piece
 * made (a counter after a digit is left plain).
 * `issues`: { kind: 'unknown' | 'grammar' | 'noReading' | 'mismatch' | 'wholeWord' | 'context', text, … }.
 */
async function convertRun(db, breakdown) {
  const issues = [];
  const segments = [];
  let firstCount = 0;
  const pieces = [...breakdown.pieces].sort((a, b) => a.start - b.start);
  for (const [pieceIndex, piece] of pieces.entries()) {
    const made = await convertPiece(db, piece, issues);
    segments.push(...made);
    if (pieceIndex === 0) firstCount = made.length;
  }
  return { segments, issues, firstCount };
}

/** One piece of a breakdown as segments: the dictionary's readings for a word, the plain text for anything else. */
async function convertPiece(db, piece, issues) {
  if (!hasKanji(piece.text)) return [{ text: piece.text }];
  if (piece.kind !== 'word') {
    // A grammar-table piece or an unknown part with a kanji: no dictionary reading to use.
    const guess = piece.kind === 'unknown' ? piece.furigana.filter((s) => s.reading).map((s) => `${s.text}=${s.reading}`).join(' ') : '';
    issues.push({ kind: piece.kind === 'unknown' ? 'unknown' : 'grammar', text: piece.text, guess });
    return [{ text: piece.text }];
  }
  const word = piece.match.word;
  let parts = piece.furigana.map((s) => ({ ...s }));
  if (parts.map((s) => s.text).join('') !== piece.text) {
    issues.push({ kind: 'mismatch', text: piece.text });
    return [{ text: piece.text }];
  }
  if (!parts.some((s) => s.reading !== undefined)) {
    // No per-kanji data: a spelling of kanji only still has the dictionary's reading for the whole word.
    if (piece.text === word.word && !/[ぁ-ゖァ-ヺ]/.test(word.word) && word.reading) {
      parts = [{ text: piece.text, reading: word.reading }];
      issues.push({ kind: 'wholeWord', text: piece.text, reading: word.reading });
    } else {
      issues.push({ kind: 'noReading', text: piece.text });
      return [{ text: piece.text }];
    }
  }
  const readingOf = parts.filter((s) => s.reading !== undefined).map((s) => s.reading).join('');
  // A conjugated piece (開けてある) is not the spelling of another entry (開く, 開ける): only the word as it stands.
  const others = piece.text === word.word ? await otherReadings(db, word.word, word.reading) : [];
  if (CONTEXT_WORDS.has(piece.text) || CONTEXT_WORDS.has(word.word) || others.length > 0) {
    issues.push({ kind: 'context', text: piece.text, word: word.word, reading: readingOf, dictionary: word.reading, others });
  }
  return mergeReadings(parts);
}

/** Whether two lists of segments say the same thing (plain neighbours joined). */
function sameSegments(a, b) {
  const join = (list) => {
    const out = [];
    for (const s of list) {
      const last = out[out.length - 1];
      if (s.reading === undefined && last && last.reading === undefined) last.text += s.text;
      else out.push({ ...s });
    }
    return JSON.stringify(out);
  };
  return join(a) === join(b);
}

/** Whether a kanji is left outside the readings. */
const plainKanji = (segments) => segments.some((s) => s.reading === undefined && hasKanji(s.text));

/** The strings of a note that say how something is read ("Read なん before…"): the kana they name. */
function statedReadings(value) {
  const stated = [];
  for (const m of value.matchAll(/\b(?:reads?|reading|pronounced)\s+(?:as\s+)?([ぁ-ゖァ-ヺー]+)/gi)) stated.push(m[1]);
  // A reading in brackets after a kanji word: 三日 (みっか).
  for (const m of value.matchAll(/[㐀-䶿一-鿿々]\s?[(（]([ぁ-ゖー]{2,})[)）]/gu)) stated.push(m[1]);
  return stated;
}

/** Readings the conversion wrote in a string, with the kana that follow them (何 + も: なにも). */
function writtenReadings(segments) {
  const out = new Set();
  segments.forEach((segment, i) => {
    if (segment.reading === undefined) return;
    out.add(segment.reading);
    const after = segments[i + 1];
    let tail = '';
    for (const ch of Array.from(after && after.reading === undefined ? after.text : '')) {
      if (!/[ぁ-ゖー]/u.test(ch)) break;
      tail += ch;
      out.add(segment.reading + tail);
    }
  });
  return out;
}

/** A string as source text, in the quote it was written with (the cooked value goes back through the escapes). */
const quoted = (value, original) => {
  const escaped = value.split('\\').join('\\\\').split('\n').join('\\n');
  if (original.template) return '`' + escaped.split('`').join('\\`').split('${').join('\\${') + '`';
  const quote = original.node.getText()[0];
  return quote + escaped.split(quote).join('\\' + quote) + quote;
};

/** A number in kanji with a counter after it (五時, 二人, 二十日), read from utils/numbers.ts like the digits are. */
const NUMERAL = /([一二三四五六七八九十]+)([時月日分人本枚冊匹個回階杯台歳円])/gu;
/** 1 - 99 written with kanji numerals (五, 十五, 二十, 二十五), or null. */
function kanjiNumber(text) {
  const digit = '一二三四五六七八九';
  const m = /^(?:(?:([二三四五六七八九])?十)([一二三四五六七八九])?|([一二三四五六七八九]))$/u.exec(text);
  if (!m) return null;
  if (m[3]) return digit.indexOf(m[3]) + 1;
  return (m[1] ? digit.indexOf(m[1]) + 1 : 1) * 10 + (m[2] ? digit.indexOf(m[2]) + 1 : 0);
}
/**
 * A run cut around its numeral + counter pairs: [{ text }, { text: '五時', reading: 'ごじ' }, …], or null when it has none.
 * Left to the dictionary: a counter inside a longer word (二時間, 二回目, 三人称), 十分 (enough or 10 minutes), and 一 before
 * 時 / 月 / 日 / 分 (一日 is a day or the first, 一月 January or a month): the readings of utils/numbers.ts are for a
 * number as a date, a time or a count.
 */
function splitNumerals(text) {
  const parts = [];
  let at = 0;
  for (const m of text.matchAll(NUMERAL)) {
    const next = text[m.index + m[0].length];
    if (next && hasKanji(next) && next !== '半') continue;
    const n = kanjiNumber(m[1]);
    if (n === null || (m[1] === '十' && m[2] === '分') || (m[1] === '一' && '時月日分'.includes(m[2]))) continue;
    const reading = counterReading(String(n), m[2], next);
    if (reading === null) continue;
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    parts.push({ text: m[0], reading });
    at = m.index + m[0].length;
  }
  if (parts.length === 0) return null;
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

/** The seven weekday kanji as the weekday names read them (月曜日 げつようび: 月 げつ), from utils/numbers.ts. */
const WEEKDAY_KANJI = new Map(WEEKDAYS.map((d) => [d.symbol[0], d.reading.replace(/ようび$/, '')]));

/** Kanji and readings of a note, for the check file. */
const excerpt = (value) => {
  const plain = stripRuby(value);
  return plain.length > 90 ? `${plain.slice(0, 90)}…` : plain;
};

(hasDictionary ? it : it.skip)('writes the grammar text with furigana (dry run unless APPLY=1)', async () => {
  mockDb = createNodeDatabase();
  const { breakDownTexts } = require('../services/db/breakdown');

  const only = process.env.FILES ? new Set(process.env.FILES.split(',').map((f) => rel(f.trim()))) : null;
  const targets = TARGETS.filter((t) => !only || only.has(t.file));
  const files = targets.map((target) => ({ target, ...collect(target) }));

  // Every run of Japanese with a kanji, outside the text that already has brackets.
  const plans = [];
  const runs = new Set();
  let scanned = 0;
  for (const file of files) {
    for (const field of file.fields) {
      scanned += 1;
      const segments = parseRubyText(field.value);
      const plan = { file, field, segments, runs: [] };
      segments.forEach((segment, index) => {
        if (segment.reading !== undefined) return;
        for (const run of runsOf(segment.text)) {
          const before = segment.text.slice(0, run.at);
          const after = segment.text.slice(run.at + run.text.length);
          const entry = { index, ...run, before, after };
          if (field.where === 'WEEKDAY_NOTE' && run.text.length === 1 && WEEKDAY_KANJI.has(run.text)) {
            // A single weekday kanji in the note about the weekday names: read as in those names.
            entry.mode = 'weekday';
          } else if ((entry.skip = readingStatedReason(before, after))) {
            entry.mode = 'skip';
          } else if (run.afterDigit) {
            const digits = /([0-9０-９]+)$/.exec(before)?.[1] ?? '';
            const rest = run.text.slice(1);
            const reading = counterReading(digits, run.text[0], rest[0]);
            if (reading === null) {
              entry.mode = 'counterPlain';
            } else if (new RegExp(`^\\s?${reading}`).test(rest + after)) {
              // The note says the reading beside the number ("4時 よじ"): nothing to add.
              entry.mode = 'counterStated';
              Object.assign(entry, { digits, reading, rest });
            } else {
              entry.mode = 'counter';
              Object.assign(entry, { digits, reading, rest });
            }
          } else {
            entry.mode = 'dictionary';
            entry.parts = splitNumerals(run.text);
          }
          plan.runs.push(entry);
          if (entry.mode === 'dictionary' && entry.parts) {
            for (const part of entry.parts) {
              if (part.reading !== undefined) runs.add(part.text);
              else if (hasKanji(part.text)) runs.add(part.text);
            }
          } else if (entry.mode === 'dictionary' || entry.mode === 'counterPlain') runs.add(run.text);
          else if ((entry.mode === 'counter' || entry.mode === 'counterStated') && hasKanji(entry.rest)) runs.add(entry.rest);
        }
      });
      plans.push(plan);
    }
  }

  const list = [...runs];
  const converted = new Map();
  for (let i = 0; i < list.length; i += 400) {
    const chunk = list.slice(i, i + 400);
    const result = await breakDownTexts(chunk);
    for (let k = 0; k < chunk.length; k += 1) converted.set(chunk[k], await convertRun(mockDb, result[k]));
  }
  // The spellings with more than one dictionary reading (the check file lists every place they stand).
  const ambiguous = new Set();
  for (const result of converted.values()) for (const issue of result.issues) if (issue.kind === 'context' || issue.kind === 'wholeWord') ambiguous.add(issue.text), ambiguous.add(issue.word);
  for (const word of CONTEXT_WORDS) ambiguous.add(word);

  // Each string again with its runs replaced.
  const rows = [];
  const report = {
    unknown: [], noReading: [], afterDigit: [], context: new Map(), reading: [], skipped: [], leftKanji: [],
    instances: new Map(), counters: [], counterStated: [], plainByRule: [], parenthetical: [], nanMismatch: [], nanChanged: { なん: 0, なに: 0 },
  };
  const edits = new Map();
  let changed = 0;
  /** Copies of converted segments, marked as made here (the 何 rule may set their reading; pre-written text is never touched). */
  const made = (segments) => segments.map((s) => ({ ...s, made: true }));
  for (const plan of plans) {
    const { field, file } = plan;
    const where = `${file.target.file}:${field.line} ${field.where}`;
    if (plan.runs.length === 0) {
      if (plainKanji(plan.segments)) report.leftKanji.push({ where, text: field.value });
      const kept = plan.segments;
      const finalText = field.value;
      noteParentheticals(report, where, finalText);
      checkNan(report, where, kept.map((s) => ({ ...s })), false);
      continue;
    }
    if (/[|｜]/.test(field.value)) {
      report.skipped.push({ where, why: 'has a literal bar (the ruby syntax would swallow it)', text: field.value });
      continue;
    }
    const out = [];
    plan.segments.forEach((segment, index) => {
      const mine = plan.runs.filter((r) => r.index === index);
      if (segment.reading !== undefined || mine.length === 0) {
        out.push(segment);
        return;
      }
      let at = 0;
      for (const run of mine) {
        let plainBefore = run.at > at ? segment.text.slice(at, run.at) : '';
        const pieces = [];
        if (run.mode === 'skip') {
          pieces.push({ text: run.text });
          report.plainByRule.push({ where, text: run.text, why: run.skip, string: field.value });
        } else if (run.mode === 'weekday') {
          pieces.push({ text: run.text, reading: WEEKDAY_KANJI.get(run.text), made: true });
        } else if (run.mode === 'counter' || run.mode === 'counterStated') {
          const counter = run.text[0];
          if (run.mode === 'counter') {
            plainBefore = plainBefore.replace(/[0-9０-９]+$/, '');
            pieces.push({ text: `${run.digits}${counter}`, reading: run.reading, made: true });
            report.counters.push({ where, text: `${run.digits}${counter}`, reading: run.reading, string: field.value });
          } else {
            pieces.push({ text: counter });
            report.counterStated.push({ where, text: `${run.digits}${counter}`, reading: run.reading, string: field.value });
          }
          if (run.rest) pieces.push(...(hasKanji(run.rest) ? made(converted.get(run.rest).segments) : [{ text: run.rest }]));
        } else if (run.mode === 'counterPlain') {
          // numbers.ts has no reading (a count over ten, a length of time, a year): the counter stays plain.
          const result = converted.get(run.text);
          const counter = result.segments.slice(0, result.firstCount).map((c) => c.text).join('');
          pieces.push({ text: counter }, ...made(result.segments.slice(result.firstCount)));
          report.afterDigit.push({ where, text: `${/([0-9０-９]+)$/.exec(run.before)?.[1] ?? ''}${counter}`, string: field.value });
        } else if (run.parts) {
          for (const part of run.parts) {
            if (part.reading !== undefined) {
              pieces.push({ text: part.text, reading: part.reading, made: true });
              const dictionary = converted.get(part.text).segments.map((c) => c.reading ?? c.text).join('');
              report.counters.push({ where, text: part.text, reading: part.reading, string: field.value, ...(dictionary !== part.reading ? { dictionary } : {}) });
            } else pieces.push(...(hasKanji(part.text) ? made(converted.get(part.text).segments) : [{ text: part.text }]));
          }
        } else pieces.push(...made(converted.get(run.text).segments));
        if (plainBefore) out.push({ text: plainBefore });
        out.push(...pieces);
        at = run.at + run.text.length;
      }
      if (at < segment.text.length) out.push({ text: segment.text.slice(at) });
    });
    // 何: the rule, on every 何 this run wrote.
    checkNan(report, where, out, true);
    const clean = out.map(({ made: _made, ...rest }) => rest);
    const next = toRubyText(clean);
    if (!sameSegments(parseRubyText(next), clean) || rubyPlainText(parseRubyText(next)) !== rubyPlainText(plan.segments)) {
      report.skipped.push({ where, why: 'the result does not read back the same', text: field.value });
      continue;
    }
    for (const run of plan.runs) {
      if (run.parts) {
        for (const part of run.parts) {
          const partResult = part.reading === undefined && hasKanji(part.text) ? converted.get(part.text) : null;
          for (const issue of partResult?.issues ?? []) {
            if (issue.kind === 'context' || issue.kind === 'wholeWord') {
              const key = `${issue.text}→${issue.reading}`;
              const entry = report.context.get(key) ?? { ...issue, where: [] };
              entry.where.push(where);
              report.context.set(key, entry);
            } else if (issue.kind === 'unknown' || issue.kind === 'grammar') report.unknown.push({ where, ...issue, text: issue.text, string: field.value });
            else report.noReading.push({ where, ...issue, string: field.value });
          }
        }
        continue;
      }
      const result = run.mode === 'dictionary' ? converted.get(run.text) : run.mode === 'counterPlain' ? converted.get(run.text) : run.rest && hasKanji(run.rest) ? converted.get(run.rest) : null;
      if (!result) continue;
      const counter = run.mode === 'counterPlain' ? result.segments.slice(0, result.firstCount).map((c) => c.text).join('') : null;
      for (const issue of result.issues) {
        if (counter !== null && issue.text === counter) continue;
        if (issue.kind === 'context' || issue.kind === 'wholeWord') {
          const key = `${issue.text}→${issue.reading}`;
          const entry = report.context.get(key) ?? { ...issue, where: [] };
          entry.where.push(where);
          report.context.set(key, entry);
        } else if (issue.kind === 'unknown' || issue.kind === 'grammar') report.unknown.push({ where, ...issue, text: issue.text, string: field.value });
        else report.noReading.push({ where, ...issue, string: field.value });
      }
    }
    // Every place a spelling with more than one reading stands, with the reading written.
    for (const segment of clean) {
      if (segment.reading === undefined || !ambiguous.has(segment.text)) continue;
      const key = `${segment.text}→${segment.reading}`;
      const list = report.instances.get(key) ?? [];
      list.push({ where, string: next });
      report.instances.set(key, list);
    }
    noteParentheticals(report, where, next);
    if (next !== field.value) {
      changed += 1;
      rows.push({ file: file.target.file, line: field.line, before: field.value, after: next });
      edits.set(field, next);
      const stated = statedReadings(field.value);
      if (stated.length > 0) {
        const written = writtenReadings(parseRubyText(next));
        report.reading.push({ where, stated, agrees: stated.every((s) => written.has(s) || !hasKanji(field.value)), next });
      }
    }
    if (plainKanji(parseRubyText(next))) report.leftKanji.push({ where, text: next });
  }

  // The files as they would be.
  fs.mkdirSync(path.join(OUT_DIR, 'converted'), { recursive: true });
  for (const file of files) {
    const mine = [...edits.entries()].filter(([field]) => file.fields.includes(field)).sort((a, b) => b[0].node.getStart() - a[0].node.getStart());
    let text = file.text;
    for (const [field, next] of mine) text = text.slice(0, field.node.getStart()) + quoted(next, field) + text.slice(field.node.getEnd());
    fs.writeFileSync(path.join(OUT_DIR, 'converted', slug(file.target.file)), text);
    if (APPLY && mine.length > 0) fs.writeFileSync(path.join(ROOT, file.target.file), text);
  }
  fs.writeFileSync(path.join(OUT_DIR, 'changes.tsv'), rows.map((r) => `${r.file}\t${r.line}\t${r.before}\t${r.after}`).join('\n') + '\n');

  const perFile = files.map((file) => `| ${file.target.file} | ${file.fields.length} | ${rows.filter((r) => r.file === file.target.file).length} | ${file.dynamic.length} |`);
  const contextRows = [...report.context.values()].sort((a, b) => b.where.length - a.where.length);
  const lines = [
    '# Grammar furigana',
    '',
    `${APPLY ? 'APPLIED' : 'Dry run: nothing in the repo was changed.'} ${scanned} strings, ${changed} ${APPLY ? 'changed' : 'would change'}, ${list.length} runs of Japanese broken down.`,
    'Readings come from the app dictionary (JMdict + JmdictFurigana) through the sentence breakdown, or from the sourced rules in the header; none is written by hand or by an AI.',
    '',
    '| file | strings | changed | templates with kanji (not converted) |',
    '|---|---|---|---|',
    ...perFile,
    '',
    `## 1. Kanji left without a reading: unknown or grammar-table pieces (${report.unknown.length})`,
    'Left plain. Decide by hand (add the reading from the dictionary page, or leave it plain).',
    '',
    ...report.unknown.map((u) => `- ${u.where}: ${u.text} (${u.kind}${u.guess ? `, the kanji data would guess ${u.guess}` : ''}): ${u.string}`),
    '',
    `## 2. Word pieces with no per-kanji reading (${report.noReading.length})`,
    '',
    ...report.noReading.map((u) => `- ${u.where}: ${u.text}: ${u.string}`),
    '',
    `## 3. Context decides: words with more than one dictionary reading (${contextRows.length} spellings)`,
    'Written with the reading the breakdown chose. Check each against the sentence it stands in (every place is in the check file).',
    '',
    ...contextRows.map((c) => {
      const alt = c.kind === 'wholeWord' ? ' (whole-word reading: no per-kanji data)' : c.others.length ? ` · also ${c.others.map((o) => `${o.reading}${o.usage ? ` (${o.usage})` : ''}`).join(', ')}` : ' · on the context list';
      return `- ${c.text} → ${c.reading}${alt} · ${c.where.length}×: ${[...new Set(c.where)].slice(0, 4).join('; ')}${c.where.length > 4 ? '; …' : ''}`;
    }),
    '',
    `## 3b. Counters after a digit, left plain: numbers.ts has no reading (${report.afterDigit.length})`,
    '',
    ...report.afterDigit.map((u) => `- ${u.where}: ${u.text}: ${u.string}`),
    '',
    `## 3c. Number + counter written from utils/numbers.ts (${report.counters.length})`,
    '',
    ...report.counters.map((u) => `- ${u.where}: ${u.text} → ${u.reading}${u.dictionary ? ` (the dictionary says ${u.dictionary})` : ''}: ${u.string}`),
    '',
    `## 3d. Counters the note reads itself, left plain (${report.counterStated.length})`,
    '',
    ...report.counterStated.map((u) => `- ${u.where}: ${u.text} (the note says ${u.reading}): ${u.string}`),
    '',
    `## 3e. Left plain because the note is about the reading (${report.plainByRule.length})`,
    '',
    ...report.plainByRule.map((u) => `- ${u.where}: ${u.text} (${u.why}): ${u.string}`),
    '',
    `## 3f. 何 in text that was already written: not what the rule says (${report.nanMismatch.length})`,
    '',
    ...report.nanMismatch.map((u) => `- ${u.where}: 何[${u.has}] but the rule says ${u.wanted}: ${u.string}`),
    '',
    `## 4. Notes that state a reading (${report.reading.length}): must agree with the furigana`,
    '',
    ...report.reading.map((r) => `- ${r.agrees ? 'agrees' : 'CHECK'} · ${r.where} · says ${r.stated.join(' / ')} · ${r.next}`),
    '',
    `## 5. Strings written as templates, with the word's own forms in them (${files.reduce((n, f) => n + f.dynamic.length, 0)})`,
    'The fixed text has a kanji; the readings of the word parts come from the word, so these are done by hand.',
    '',
    ...files.flatMap((f) => f.dynamic.map((d) => `- ${d.file}:${d.line} ${d.where}: ${d.text}`)),
    '',
    `## 6. Skipped strings (${report.skipped.length})`,
    '',
    ...report.skipped.map((s) => `- ${s.where}: ${s.why}: ${s.text}`),
    '',
    `## 7. Kanji still plain after the conversion (${report.leftKanji.length} strings)`,
    '',
    ...report.leftKanji.map((s) => `- ${s.where}: ${s.text}`),
    '',
  ];
  fs.writeFileSync(path.join(OUT_DIR, 'report.md'), lines.join('\n'));

  // The learner's check list: every spelling with more than one reading, instance by instance.
  const sorted = [...report.instances.entries()].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
  const instanceLines = sorted.flatMap(([key, list]) => {
    const [text, reading] = key.split('→');
    // The other readings the dictionary has for the spelling (with how often the corpus uses them), and those written elsewhere in this text.
    const others = (report.context.get(key) ?? [...report.context.values()].find((c) => c.text === text || c.word === text))?.others ?? [];
    const alternatives = new Map();
    for (const o of others) if (o.reading !== reading) alternatives.set(o.reading, o.usage ? ` (${o.usage})` : '');
    for (const [t, r] of [...report.instances.keys()].map((k) => k.split('→'))) if (t === text && r !== reading && !alternatives.has(r)) alternatives.set(r, '');
    const alt = [...alternatives.entries()].map(([r, usage]) => `${r}${usage}`);
    // A string with the spelling twice is one line.
    const lines = new Map();
    for (const i of list) {
      const line = `- ${i.where.replace(/ \./, ' ')} · ${i.string}`;
      lines.set(line, (lines.get(line) ?? 0) + 1);
    }
    return [
      `### ${text} → ${reading} (${list.length}×${alt.length ? `; also ${alt.join(', ')}` : ''})`,
      ...[...lines.entries()].map(([line, n]) => (n > 1 ? `${line} (×${n})` : line)),
      '',
    ];
  });
  const check = [
    '<!-- Written by `npm run grammar:furigana` (APPLY=1). Readings are never AI-written: each one is the dictionary breakdown\'s choice or one of the sourced rules named below. -->',
    '# Grammar furigana: what to check (30 November 2026)',
    '',
    'The learner checks these. Where a reading is wrong for its sentence, change that one string by hand (`|学校[がっこう]` style bracket syntax, utils/ruby.ts).',
    '',
    '## A. Spellings with more than one reading',
    `The dictionary breakdown's choice for the sentence is kept; every place is listed (file:line field · the string). ${[...report.instances.values()].reduce((n, l) => n + l.length, 0)} places, ${sorted.length} spelling/reading pairs.`,
    '',
    ...instanceLines,
    '## B. Written by a sourced rule',
    '',
    `- 何: なん before です / だ / の, the た / だ / な rows and counters; なに otherwise (utils/questions.ts note, MNN lesson 6 §3). Written: ${report.nanChanged['なん']} × なん, ${report.nanChanged['なに']} × なに (listed in A).`,
    `- Number + counter (${report.counters.length}), readings from utils/numbers.ts:`,
    ...report.counters.map((u) => `  - ${u.where} · ${u.text} → ${u.reading}${u.dictionary ? ` (the dictionary breakdown said ${u.dictionary}; utils/numbers.ts is used)` : ''} · ${excerpt(u.string)}`),
    '',
    '## C. Left plain on purpose',
    '',
    `- The note says the reading beside the number (${report.counterStated.length}):`,
    ...report.counterStated.map((u) => `  - ${u.where} · ${u.text} (${u.reading}) · ${excerpt(u.string)}`),
    `- The note is about that kanji's reading (${report.plainByRule.length}):`,
    ...report.plainByRule.map((u) => `  - ${u.where} · ${u.text} · ${excerpt(u.string)}`),
    `- Number + counter that utils/numbers.ts has no reading for (${report.afterDigit.length}):`,
    ...(report.afterDigit.length ? report.afterDigit.map((u) => `  - ${u.where} · ${u.text} · ${excerpt(u.string)}`) : ['  - none']),
    '',
    '## D. Readings in parentheses that furigana now duplicates (kept as they were)',
    '',
    ...(report.parenthetical.length ? report.parenthetical.map((u) => `- ${u.where} · ${u.string}`) : ['- none']),
    '',
    ...(report.nanMismatch.length
      ? ['## E. 何 already written in the text that does not follow the rule', '', ...report.nanMismatch.map((u) => `- ${u.where} · 何[${u.has}], the rule says ${u.wanted} · ${u.string}`), '']
      : []),
  ];
  fs.writeFileSync(path.join(OUT_DIR, 'check.md'), check.join('\n'));
  if (APPLY && !only && changed > 0) fs.writeFileSync(path.join(ROOT, '.private', 'grammar-furigana-check.md'), check.join('\n'));
  console.log(`grammar:furigana: ${scanned} strings, ${changed} changed, ${report.unknown.length} unknown pieces, ${contextRows.length} context words; report in ${OUT_DIR}`);
});

/** The 何 rule on a string's segments. `fix`: set the reading of those this run wrote; text written before is only reported. */
function checkNan(report, where, segments, fix) {
  const text = (list) => list.map((s) => s.text).join('');
  segments.forEach((segment, i) => {
    if (segment.text !== '何' || (segment.reading !== 'なに' && segment.reading !== 'なん')) return;
    const wanted = nanReading(text(segments.slice(0, i)), text(segments.slice(i + 1)));
    if (segment.made && fix) {
      segment.reading = wanted;
      report.nanChanged[wanted] += 1;
    } else if (segment.reading !== wanted) report.nanMismatch.push({ where, has: segment.reading, wanted, string: stripRuby(text(segments)) });
  });
}

/** A reading in parentheses after a kanji word (三日[みっか] (みっか)): kept, and listed as a possible duplicate. */
function noteParentheticals(report, where, value) {
  if (/(?:[㐀-䶿一-鿿々]|\])\s?[(（][ぁ-ゖー]{2,}[)）]/u.test(value)) report.parenthetical.push({ where, string: value });
}
