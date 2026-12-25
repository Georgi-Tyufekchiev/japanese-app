/**
 * The questions the app would put on the screen for hand-labelled lines, and whether each is right (docs/japanese-quality.md 5).
 * Everything is read as the learner sees it: the label is the one the card renders, the lines go through the import, the
 * phrases and the session. Uses only what version 3.0 has too, so one measure serves both (`compare`). Writes only to the
 * database the test made. A question is
 *   wrong    the word is another one there ('cut', 'reading'), its label is not what it means there ('meaning'), nothing
 *            says what it means and it is asked all the same ('open'), it stands in a form that says something else than
 *            the label, "to eat" for 食べません ('form'), or another choice is right too ('second')
 *   right    checked against a label, and none of these
 *   unknown  no label was written for the word: never counted as right
 */
const { judge } = require('./beginnerLines');

const SEEDS = [6, 12, 21, 32, 111];
const CARDS = 100;
const SONG_LINES = 40;
const LINE_SEC = 5;

const optional = (load) => {
  try {
    return load();
  } catch {
    return null;
  }
};

/** Labelled lines as songs of the app: imported, broken down and joined into phrases as Reels does it. */
async function songsOf(lines, firstId = 9100000) {
  const { getSongLyrics } = require('../../lrclib');
  const { importSong, loadReelSong } = require('../songImport');
  const { songPhrases } = require('../../../utils/reelsPhrases');
  const songs = [];
  for (let at = 0; at < lines.length; at += SONG_LINES) {
    const part = lines.slice(at, at + SONG_LINES);
    const time = (n) => `[${String(Math.floor((n * LINE_SEC) / 60)).padStart(2, '0')}:${String((n * LINE_SEC) % 60).padStart(2, '0')}.00]`;
    getSongLyrics.mockResolvedValueOnce({ artist: 'Test', title: `Lines ${at}`, durationSec: part.length * LINE_SEC, plain: null, synced: part.map((l, n) => time(n) + l.text).join('\n') });
    const song = await loadReelSong(await importSong(firstId + songs.length));
    songs.push({ song, feed: { slug: song.slug, lines: songPhrases(song.lines) } });
  }
  return songs;
}

/** Where each piece of a line begins. */
function starts(pieces) {
  let at = 0;
  return pieces.map((p) => (at += p.surface.length) - p.surface.length);
}

/** The labelled words a piece of `line` stands on: [{ label: the labelled line, word, from }]. */
function labelsAt(lines, line, pieceAt) {
  const from = starts(line.pieces)[pieceAt];
  const to = from + line.pieces[pieceAt].surface.length;
  const out = [];
  for (const label of lines) {
    for (let base = line.text.indexOf(label.text); base >= 0; base = line.text.indexOf(label.text, base + 1)) {
      for (const word of label.words) {
        for (let w = label.text.indexOf(word.text); w >= 0; w = label.text.indexOf(word.text, w + 1)) {
          if (base + w < to && base + w + word.text.length > from) out.push({ label, word, at: base + w });
        }
      }
    }
  }
  return out;
}

/** Is `piece` (the one at `pieceAt`) shown as what the line says? `clue`: what the screen says it means, null when it says nothing. */
function verdictOf(lines, line, pieceAt, clue) {
  const on = labelsAt(lines, line, pieceAt);
  if (on.length === 0) return { verdict: 'unknown' };
  const whole = { ...line.pieces[pieceAt], gloss: clue ?? '', phrase: undefined };
  const results = on.map(({ label, word }) => {
    if (word.never && clue !== null) return 'open';
    const said = clue === null ? { ...word, meaning: /(?:)/ } : word;
    // the piece alone, in its place: what the line's other pieces are does not matter to this question
    const pieces = line.pieces.map((p, n) => (n === pieceAt ? whole : { ...p, kind: 'punct', gloss: '', phrase: undefined }));
    const cut = { ...label, words: label.words.map((w) => (w === word ? said : w)) };
    return judge({ ...cut, text: line.text }, said, pieces).wrong;
  });
  // 結婚します over 結婚 and します: right for one of the words it stands on is right
  const wrong = results.includes(null) ? null : results[0];
  return wrong ? { verdict: 'wrong', why: wrong } : { verdict: 'right', word: on[results.indexOf(null)].word };
}

/**
 * Does the label leave out what the form adds? Judged from the letters on the screen and the form's English name, not from the
 * app's own list of forms, which is what is being checked: a "not", a wish, a "must", what is done to or for someone.
 */
const SAYS_NOT = /(?:ません(?:でした)?|ないで?す?|なかった(?:です)?|なくて?|なきゃ|なくちゃ|ずに?|[らわかがさたなばま]ぬ|ねえ|ひん|へん)$/;
const NOT = /\b(?:not?|never|un\w+|without|\w+n't|cannot)\b/i;
const ADDS = /negative|\bnot\b|without|want|must|let's|command|potential|passive|causative|too|easy|hard|looks like|please|may\b|even if/i;
function formLost(piece, label) {
  const form = piece.form ?? '';
  if (!form) return false;
  if (/\bmust\b/.test(form)) return !/\b(?:must|have to)\b/i.test(label);
  if (SAYS_NOT.test(piece.surface) && /negative|not|without/i.test(form)) return !NOT.test(label);
  return ADDS.test(form) && /^(?:to |[a-z]+$)/i.test(label) && label === shortened(piece.gloss);
}
const shortened = (gloss) => require('../../../utils/reelsView').glossLabel(gloss);

const plain = (text) => text.toLowerCase().replace(/^to |[^\p{L}\p{N} ]/gu, '').trim();

/** Every meaning the dictionary gives a word, to find a wrong choice that is right too. */
async function meaningsOf(ids) {
  const { getDatabase } = require('../connection');
  const { toWord } = require('../queries');
  const rows = await getDatabase().getAllAsync('SELECT * FROM words WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify([...ids]));
  return new Map(rows.map((row) => [row.id, new Set(toWord(row).senses.flatMap((s) => s.glosses.map(plain)))]));
}

/** One meaning question, judged. */
function judgeMeaning(lines, card, meanings) {
  const { glossLabel } = require('../../../utils/reelsView');
  const at = card.line.pieces.indexOf(card.answerPiece);
  const label = glossLabel(card.answerPiece.gloss);
  const others = card.choices.filter((c) => c !== card.answerPiece).map((c) => glossLabel(c.gloss));
  const said = verdictOf(lines, card.line, at, label);
  const found = said.verdict !== 'wrong' && formLost(card.answerPiece, label) ? { verdict: 'wrong', why: 'form', word: said.word } : said;
  // the whole choice is the labelled meaning: "he" is not in "teacher"
  const names = found.word && !found.word.never ? new RegExp(`^(?:to )?(?:${found.word.meaning.source})$`, 'i') : null;
  const also = others.filter((o) => names?.test(o) || meanings.get(card.answerPiece.wordId)?.has(plain(o)) || plain(o) === plain(label));
  const result = also.length > 0 ? { verdict: 'wrong', why: 'second' } : found;
  return { ...result, where: `${card.line.text}#${at}`, text: `${result.why ? `${result.why} ` : ''}${card.answerPiece.surface} → ${label} (${others.join(' | ')}) in ${card.line.text}` };
}

function tally(questions) {
  // one word of one line is one piece of evidence, however often it comes: wrong once is wrong
  const items = new Map();
  for (const q of questions) {
    const had = items.get(q.where);
    if (!had || (q.verdict === 'wrong' && had.verdict !== 'wrong')) items.set(q.where, q);
  }
  const of = (v) => [...items.values()].filter((q) => q.verdict === v);
  return { unique: items.size, right: of('right').length, wrong: of('wrong').length, unknown: of('unknown').length, wrongs: of('wrong').map((q) => q.text).sort(), rights: of('right').map((q) => q.where).sort(), all: [...items.values()] };
}

/** Which questions could be asked of the lines at all: each word of each phrase once, with choices from its song. */
async function meaningOpportunities(lines, songs) {
  const { glossPieces, glossChoices, isBarrable, mulberry32 } = require('../../../utils/reelsFeed');
  const { quizUsable } = require('../../../utils/reelsQuiz');
  const cards = [];
  let words = 0;
  for (const { feed } of songs) {
    const glosses = glossPieces(feed);
    for (const line of feed.lines) {
      line.pieces.forEach((piece, n) => {
        if (!isBarrable(piece)) return;
        words += 1;
        for (const seed of SEEDS) {
          const choices = glossChoices(piece, glosses, mulberry32(seed * 1000 + n));
          const card = choices && { type: 'quiz', kind: 'meaning', slug: feed.slug, line, answerPiece: piece, choices, key: `${feed.slug}:${line.i}` };
          if (card && quizUsable(card)) cards.push(card);
        }
      });
    }
  }
  const meanings = await meaningsOf(new Set(cards.map((c) => c.answerPiece.wordId)));
  return { words, ...tally(cards.map((c) => judgeMeaning(lines, c, meanings))) };
}

/** What a learner is really shown: whole sessions, for one who is new, has saved words, has missed some or comes back to them. */
async function sessions(lines, songs) {
  const { startSession, moreCards, scheduleReturn } = require('../../../utils/reelsSession');
  const { answerQuiz, FRESH_UI, quizUsable } = require('../../../utils/reelsQuiz');
  const { mulberry32 } = require('../../../utils/reelsFeed');
  const feeds = songs.map((s) => s.feed);
  const ids = [...new Set(feeds.flatMap((f) => f.lines.flatMap((l) => l.pieces.flatMap((p) => (p.kind === 'word' && p.wordId != null ? [p.wordId] : [])))))].sort((a, b) => a - b);
  const every = (n, value) => new Map(ids.filter((_, k) => k % n === 0).map((id) => [id, value]));
  const STATES = {
    fresh: {},
    saved: { knowledge: every(3, 'learning') },
    missed: { wordQuiz: every(4, { result: 'wrong', at: 1 }) },
    review: { knowledge: every(1, 'learning'), wordQuiz: every(2, { result: 'right', at: 1 }) },
  };
  const out = {};
  for (const [name, state] of Object.entries(STATES)) {
    const questions = [];
    let cards = 0;
    for (const seed of SEEDS) {
      const inputs = { knowledge: new Map(), video: [], hearing: [], savedFrom: {}, ...state };
      let session = startSession(feeds, inputs, seed);
      while (session.cards.length < CARDS) {
        const more = moreCards(session, inputs);
        if (more.cards.length === session.cards.length) break;
        session = more;
      }
      const shown = session.cards.slice(0, CARDS);
      cards += shown.length;
      for (const card of shown) {
        if (card.type === 'line' || !quizUsable(card)) continue;
        questions.push(card);
        // picked wrong, it comes back: the same question is graded a second time
        const miss = card.choices.findIndex((_, k) => answerQuiz(card, FRESH_UI, k)?.right === false);
        const back = scheduleReturn({ ...session, cards: [] }, 0, card, mulberry32(seed)).cards[0];
        if (miss >= 0 && back) questions.push(back);
      }
    }
    const meanings = await meaningsOf(new Set(questions.map((c) => c.answerPiece.wordId)));
    const { unique, right, wrong, unknown, wrongs } = tally(questions.filter((c) => c.kind === 'meaning').map((c) => judgeMeaning(lines, c, meanings)));
    out[name] = { cards, questions: questions.length / 2, unique, right, wrong, unknown, wrongs };
  }
  return out;
}

/** The gap game: the word blanked out, the choices for it, and the review that asks the word by its meaning. */
async function gaps(lines, songs) {
  const { chooseGaps, choicesFor, shortGlossMax } = require('../../../utils/gapGame');
  const { asSung, clueFor = asSung } = require('../../../utils/lineBreakdown');
  const { reviewable } = optional(() => require('../../../utils/gapRound')) ?? {};
  const heard = [];
  const review = [];
  for (const { song } of songs) {
    const map = chooseGaps(song, new Map(), { level: 'all', seed: 1 });
    for (const [li, at] of Object.entries(map)) {
      const line = song.lines[Number(li)];
      for (const pi of at) {
        const piece = line.pieces[pi];
        const kana = (p) => (p.reading ?? p.surface).replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
        const choices = choicesFor(song, piece, `${li}:${pi}`, 4, line);
        const found = verdictOf(lines, line, pi, null);
        const twin = choices.find((c) => !c.correct && kana(c.piece) === kana(piece));
        const where = `${line.text}#${pi}`;
        const result = twin ? { verdict: 'wrong', why: 'second' } : found;
        heard.push({ ...result, where, text: `${result.why ?? ''} ${piece.surface} (${choices.map((c) => c.surface).join(' | ')}) in ${line.text}` });
        if (reviewable && !reviewable(piece)) continue;
        const clue = shortGlossMax(clueFor(piece), 40);
        // "ate" for 食べました: the labels are of the dictionary form, so a clue in another form is judged by it
        const plainly = verdictOf(lines, line, pi, clue);
        const said = plainly.verdict === 'wrong' && clue !== shortGlossMax(piece.gloss, 40) ? verdictOf(lines, line, pi, shortGlossMax(piece.gloss, 40)) : plainly;
        const judged = said.verdict !== 'wrong' && formLost(piece, clue) ? { verdict: 'wrong', why: 'form' } : said;
        review.push({ ...judged, where, text: `${judged.why ?? ''} "${clue}" asks for ${piece.surface} in ${line.text}` });
      }
    }
  }
  return { heard: tally(heard), review: tally(review) };
}

/** Why the words that are not asked are not (new code only: `utils/learningEvidence.ts`). */
function refusals(songs) {
  const evidence = optional(() => require('../../../utils/learningEvidence'));
  if (!evidence) return null;
  const { isBarrable } = require('../../../utils/reelsFeed');
  const counts = {};
  const only = {};
  const at = {};
  for (const { feed } of songs) {
    for (const [where, piece] of feed.lines.flatMap((l) => l.pieces.flatMap((p, n) => (isBarrable(p) ? [[`${l.text}#${n}`, p]] : [])))) {
      const why = evidence.refusals(piece, 'meaning');
      if (why.length > 0) at[where] = why;
      for (const reason of why) counts[reason] = (counts[reason] ?? 0) + 1;
      if (why.length === 1) only[why[0]] = (only[why[0]] ?? 0) + 1;
    }
  }
  return { counts, only, at };
}

async function measureGraded(lines, firstId) {
  const songs = await songsOf(lines, firstId);
  return { meaning: await meaningOpportunities(lines, songs), sessions: await sessions(lines, songs), gaps: await gaps(lines, songs), refused: refusals(songs) };
}

module.exports = { songsOf, measureGraded, meaningOpportunities, sessions, gaps, refusals, verdictOf, SEEDS };
