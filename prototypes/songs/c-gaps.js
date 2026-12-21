/* Prototype C (gap game): which words become gaps, the choices for a gap, and the scoring maths.
 * Pure and deterministic: a seeded PRNG (never Math.random). Browser: window.CGaps. Node: module.exports.
 * docs/songs.md section 9.3 C. */
(function (root, factory) {
  var api = factory(root || globalThis);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CGaps = api;
})(typeof window !== 'undefined' ? window : null, function (g) {
  'use strict';

  // ---- the unlock rules (unlock.js when it is there, the same rule in small otherwise) ----

  function unlock() {
    if (g.Unlock) return g.Unlock;
    if (typeof require === 'function') {
      try {
        return require('./unlock.js');
      } catch (e) {
        /* fall through to the small copy */
      }
    }
    return null;
  }

  function fallbackPieceState(piece, knowledge) {
    if (!piece || piece.kind !== 'word' || piece.wordId == null) return 'clear';
    var k = typeof knowledge === 'function' ? knowledge(piece.wordId) : 'new';
    if (k === 'known') return 'clear';
    return k === 'learning' ? 'learning' : 'barred';
  }

  function pieceState(piece, knowledge) {
    var U = unlock();
    return U && U.pieceState ? U.pieceState(piece, knowledge) : fallbackPieceState(piece, knowledge);
  }

  function lineState(line, knowledge) {
    var U = unlock();
    if (U && U.lineState) return U.lineState(line, knowledge);
    var barred = [];
    var learning = [];
    var distinct = {};
    var count = 0;
    var pieces = line.pieces || [];
    for (var p = 0; p < pieces.length; p++) {
      var s = fallbackPieceState(pieces[p], knowledge);
      if (s === 'barred') {
        barred.push(p);
        if (!distinct[pieces[p].wordId]) {
          distinct[pieces[p].wordId] = true;
          count++;
        }
      } else if (s === 'learning') learning.push(p);
    }
    return { state: count === 0 ? 'open' : count === 1 ? 'near' : 'locked', barred: barred, learning: learning };
  }

  // ---- seeded PRNG ----

  function hashSeed(value) {
    var s = String(value);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  /** mulberry32: returns a function () -> [0, 1). */
  function rng(seed) {
    var a = hashSeed(seed);
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rand) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function len(text) {
    return Array.from(String(text == null ? '' : text)).length;
  }

  // ---- gaps ----

  function lineKey(line, position) {
    return typeof line.i === 'number' ? line.i : position;
  }

  function isGapLine(line) {
    return !!line && line.jp !== false && typeof line.t === 'number' && isFinite(line.t) && !!line.pieces && line.pieces.length > 0;
  }

  function groupKey(line, position) {
    return typeof line.firstIndex === 'number' ? line.firstIndex : lineKey(line, position);
  }

  /** Prefer a longer word (two letters or more) when the tier has one, then pick one with the PRNG. */
  function pickFrom(tier, line, rand) {
    var long = tier.filter(function (p) {
      return len(line.pieces[p].surface) >= 2;
    });
    var from = long.length ? long : tier;
    return from[Math.floor(rand() * from.length)];
  }

  function clearCandidates(line, knowledge) {
    var out = [];
    for (var p = 0; p < line.pieces.length; p++) {
      var piece = line.pieces[p];
      if (piece.kind === 'word' && piece.wordId != null && piece.gloss && pieceState(piece, knowledge) === 'clear') out.push(p);
    }
    return out;
  }

  /** Never a gap on a kana-only word of 1-2 characters (な, こと, まま): near impossible by ear and it teaches nothing. */
  function gappable(line) {
    return function (p) {
      return !isTiny(line.pieces[p].surface);
    };
  }

  function chooseForLine(line, knowledge, level, rand) {
    var st = lineState(line, knowledge);
    var ok = gappable(line);
    if (level === 'all') {
      return st.learning
        .concat(st.barred)
        .filter(ok)
        .sort(function (a, b) {
          return a - b;
        });
    }
    var tiers = [st.learning.filter(ok), st.state === 'near' ? st.barred.filter(ok) : [], st.barred.filter(ok), clearCandidates(line, knowledge).filter(ok)];
    for (var t = 0; t < tiers.length; t++) {
      if (tiers[t].length) return [pickFrom(tiers[t], line, rand)];
    }
    return [];
  }

  function sameWord(a, b) {
    return !!a && !!b && a.surface === b.surface && a.wordId === b.wordId;
  }

  /**
   * lineIndex -> [piece indexes, ascending] for the lines that have a gap (an object keyed by the line's `i`).
   * Only Japanese lines with a time; only kind 'word' pieces with a wordId; never grammar, punctuation or unknown.
   * level 'one': at most one gap per line (learning, then barred in a near line, then any barred, then a clear word with a
   * gloss). level 'all': every learning and barred word. A repeat group gets the same gaps in every line.
   */
  function chooseGaps(song, knowledge, options) {
    var level = options && options.level === 'all' ? 'all' : 'one';
    var seed = options && options.seed != null ? options.seed : 0;
    var lines = (song && song.lines) || [];
    var out = {};
    var groups = {};
    for (var n = 0; n < lines.length; n++) {
      var line = lines[n];
      if (!isGapLine(line)) continue;
      var key = groupKey(line, n);
      var rep = groups[key];
      var picked;
      if (
        rep &&
        rep.picked.every(function (p) {
          return sameWord(line.pieces[p], rep.line.pieces[p]);
        })
      ) {
        picked = rep.picked.slice();
      } else {
        picked = chooseForLine(line, knowledge, level, rng(seed + ':g' + key + ':' + (rep ? lineKey(line, n) : '')));
        if (!rep) groups[key] = { line: line, picked: picked };
      }
      if (picked.length) out[lineKey(line, n)] = picked;
    }
    return out;
  }

  // ---- choices ----

  // ---- script classes (for choices that look alike) ----

  var KANJI_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3005]/;
  var HIRA_RE = /^[\u3041-\u309f]+$/;
  var KATA_RE = /^[\u30a0-\u30ff\uff66-\uff9f]+$/;

  /** 'kanji' (has a kanji), 'kata' (katakana only), 'hira' (hiragana only), or 'other'. A long mark ー or a dot is ignored. */
  function scriptOf(surface) {
    var s = String(surface == null ? '' : surface);
    if (KANJI_RE.test(s)) return 'kanji';
    var bare = s.replace(/[\u30fc\u30fb]/g, '');
    if (HIRA_RE.test(bare)) return 'hira';
    if (KATA_RE.test(bare) || (bare === '' && s !== '')) return 'kata';
    return 'other';
  }

  /** A kana-only piece of 1 or 2 characters (a lone な, はい, ね): too easy or silly as a choice. */
  function isTiny(surface) {
    var script = scriptOf(surface);
    return (script === 'hira' || script === 'kata') && len(surface) <= 2;
  }

  /**
   * Unique (by wordId and by surface) word pieces of the Japanese lines, in song order, without the answer.
   * Never a single kana; never a kana-only piece of 1-2 characters unless the answer is one too.
   */
  function pool(song, answer) {
    var seenSurface = {};
    var seenId = {};
    seenSurface[answer.surface] = true;
    if (answer.wordId != null) seenId[answer.wordId] = true;
    var tinyOk = isTiny(answer.surface);
    var out = [];
    var lines = (song && song.lines) || [];
    for (var n = 0; n < lines.length; n++) {
      if (lines[n].jp === false) continue;
      var pieces = lines[n].pieces || [];
      for (var p = 0; p < pieces.length; p++) {
        var piece = pieces[p];
        if (piece.kind !== 'word' || piece.wordId == null || !String(piece.surface || '').trim()) continue;
        if (seenSurface[piece.surface] || seenId[piece.wordId]) continue;
        if (isTiny(piece.surface) && (!tinyOk || len(piece.surface) < 2)) continue;
        seenSurface[piece.surface] = true;
        seenId[piece.wordId] = true;
        out.push(piece);
      }
    }
    return out;
  }

  /**
   * Up to 3 other word pieces of the song, the likest first: the same script mix (kanji / katakana / hiragana),
   * then the nearest length; a seeded shuffle breaks ties.
   */
  function distractorPieces(song, piece, seed, count, line) {
    var rand = rng('d:' + seed + ':' + piece.wordId + ':' + piece.surface);
    var script = scriptOf(piece.surface);
    var size = len(piece.surface);
    // never offer a word that is printed elsewhere in the same line: it gives itself away
    var shown = {};
    ((line && line.pieces) || []).forEach(function (p) {
      if (p !== piece) shown[p.surface] = true;
    });
    var ranked = shuffle(pool(song, piece).filter(function (p) {
      return !shown[p.surface];
    }), rand).map(function (p, order) {
      return { p: p, miss: scriptOf(p.surface) === script ? 0 : 1, gap: Math.abs(len(p.surface) - size), order: order };
    });
    ranked.sort(function (a, b) {
      return a.miss - b.miss || a.gap - b.gap || a.order - b.order;
    });
    return ranked.slice(0, count == null ? 3 : Math.max(0, count)).map(function (r) {
      return r.p;
    });
  }

  function distractors(song, piece, seed) {
    return distractorPieces(song, piece, seed).map(function (p) {
      return p.surface;
    });
  }

  // ---- a missed word comes back ----

  function findLine(song, li) {
    var lines = (song && song.lines) || [];
    for (var n = 0; n < lines.length; n++) {
      if (lineKey(lines[n], n) === li) return lines[n];
    }
    return null;
  }

  /**
   * The gaps of line `li` once the learner has missed some words: a later line that holds a missed wordId (a chorus
   * repeat) gets that word as its gap. level 'one': the missed word replaces the planned gap (the first, longer
   * word wins); level 'all': it is added to the planned gaps. Without a missed word the gaps stay as planned.
   * `missed` is an array of wordIds or an object keyed by wordId. Returns a new ascending array.
   */
  function retryGaps(song, li, planned, missed, level) {
    var base = (planned || []).slice();
    var line = findLine(song, li);
    if (!line || !line.pieces || !missed) return base;
    var set = {};
    (Array.isArray(missed) ? missed : Object.keys(missed)).forEach(function (id) {
      set[String(id)] = true;
    });
    var cands = [];
    for (var p = 0; p < line.pieces.length; p++) {
      var piece = line.pieces[p];
      if (piece.kind === 'word' && piece.wordId != null && piece.gloss && set[String(piece.wordId)] && !isTiny(piece.surface)) cands.push(p);
    }
    if (!cands.length) return base;
    if (level === 'all') {
      cands.forEach(function (p) {
        if (base.indexOf(p) < 0) base.push(p);
      });
      return base.sort(function (a, b) {
        return a - b;
      });
    }
    for (var b = 0; b < base.length; b++) {
      if (cands.indexOf(base[b]) >= 0) return [base[b]];
    }
    var long = cands.filter(function (p) {
      return len(line.pieces[p].surface) >= 2;
    });
    return [(long.length ? long : cands)[0]];
  }

  // ---- learning helpers ----

  /** A short gloss for under a word: the first sense, at most `max` characters (an ellipsis when cut). */
  function shortGloss(gloss, max) {
    var limit = max || 16;
    var first = String(gloss == null ? '' : gloss).split(/[;,\/(]/)[0].trim();
    if (!first) return '';
    var chars = Array.from(first);
    return chars.length <= limit ? first : chars.slice(0, limit - 1).join('').trim() + '\u2026';
  }

  /** Whole percent of the song's Japanese lines that are open (nothing barred) for this knowledge. */
  function readableShare(song, knowledge) {
    var lines = (song && song.lines) || [];
    var total = 0;
    var open = 0;
    for (var n = 0; n < lines.length; n++) {
      var line = lines[n];
      if (!line || line.jp === false || !line.pieces || !line.pieces.length) continue;
      total++;
      if (lineState(line, knowledge).state === 'open') open++;
    }
    return total ? Math.round((open / total) * 100) : 0;
  }

  /** The answer and its distractors, shuffled (`size` choices at most, 4 by default): [{ surface, reading, furigana, gloss, wordId, correct }]. */
  function choicesFor(song, piece, seed, size, line) {
    var rand = rng('c:' + seed + ':' + piece.wordId + ':' + piece.surface);
    var all = [piece].concat(distractorPieces(song, piece, seed, (size == null ? 4 : size) - 1, line));
    return shuffle(all, rand).map(function (p) {
      return {
        surface: p.surface,
        reading: p.reading == null ? null : p.reading,
        furigana: p.furigana || null,
        gloss: p.gloss == null ? null : p.gloss,
        wordId: p.wordId,
        correct: p === piece,
      };
    });
  }

  // ---- line end (lyric seconds) ----

  /** The end of line i: SongPlayer.lineSpan when the player is loaded, else the next timed line (or 6 s). */
  function lineEnd(song, i) {
    var SP = g.SongPlayer;
    if (SP && typeof SP.lineSpan === 'function') {
      try {
        var span = SP.lineSpan(song, i);
        if (span && typeof span.end === 'number' && isFinite(span.end)) return span.end;
      } catch (e) {
        /* use the fallback */
      }
    }
    var lines = (song && song.lines) || [];
    var at = -1;
    for (var n = 0; n < lines.length; n++) {
      if (lineKey(lines[n], n) === i) {
        at = n;
        break;
      }
    }
    if (at < 0 || typeof lines[at].t !== 'number') return null;
    var start = lines[at].t;
    for (var m = at + 1; m < lines.length; m++) {
      if (typeof lines[m].t === 'number' && lines[m].t > start) return lines[m].t;
    }
    return start + 6;
  }

  // ---- where the video waits, and the replay window (lyric seconds) ----

  var GRACE = 0.5; // the line may be sung a little past the next line's timestamp
  var MIN_AFTER_START = 1.2; // never wait this soon after a line begins
  var REPLAY_LEAD = 0.4; // a replay starts a little before the line

  /**
   * The lyric time at which "Wait for me" pauses after line `li`: the line's end (the next line's start) plus a 0.5 s
   * grace, so the whole line has been sung. If the line after the next one starts before that, pause just before it
   * (0.05 s). Never sooner than 1.2 s after the line began. null for a line without a time.
   */
  function pausePoint(song, li) {
    var line = findLine(song, li);
    if (!line || typeof line.t !== 'number' || !isFinite(line.t)) return null;
    var end = lineEnd(song, li);
    if (end == null) return null;
    var point = end + GRACE;
    var lines = (song && song.lines) || [];
    var after = null;
    for (var n = 0; n < lines.length; n++) {
      var t = lines[n].t;
      if (typeof t === 'number' && isFinite(t) && t > end && (after == null || t < after)) after = t;
    }
    if (after != null && after < point) point = after - 0.05;
    return Math.max(point, line.t + MIN_AFTER_START);
  }

  /** { from, to } in lyric seconds for "Replay line": from 0.4 s before the line to where the video would wait. */
  function replayRange(song, li) {
    var line = findLine(song, li);
    var to = pausePoint(song, li);
    if (!line || to == null) return null;
    return { from: Math.max(0, line.t - REPLAY_LEAD), to: to };
  }

  // ---- scoring (rhythm-game style) ----

  var BASE_POINTS = { perfect: 300, great: 200, good: 100 };
  var JUDGE_NAMES = { perfect: 'Perfect', great: 'Great', good: 'Good' };
  var FEVER_AT = 10;

  /**
   * Judgement from how much of the line had passed when the answer came (0 = at its start, 1 = at its end):
   * up to 40% Perfect, up to 75% Great, the rest Good. After waiting at the line end it is just Good.
   */
  function judge(fraction, waited) {
    if (waited) return 'good';
    var f = typeof fraction === 'number' && isFinite(fraction) ? fraction : 1;
    if (f <= 0.4) return 'perfect';
    if (f <= 0.75) return 'great';
    return 'good';
  }

  /** x1, x2 from a combo of 10, x3 from 25, x4 from 50. */
  function multiplier(combo) {
    return combo >= 50 ? 4 : combo >= 25 ? 3 : combo >= FEVER_AT ? 2 : 1;
  }

  /** Points for a hit; `comboAfter` is the combo including this hit. */
  function points(judgement, comboAfter) {
    return (BASE_POINTS[judgement] || 0) * multiplier(comboAfter);
  }

  function newRun() {
    return { score: 0, combo: 0, maxCombo: 0, perfect: 0, great: 0, good: 0, miss: 0, echo: 0 };
  }

  var ECHO_POINTS = 20;

  /** An echo (a word answered earlier in this round, met again in a later line): +20, the combo is not touched. */
  function recordEcho(run) {
    run.echo = (run.echo || 0) + 1;
    run.score += ECHO_POINTS;
    return ECHO_POINTS;
  }

  /** Records a hit on `run` and returns the points it earned. */
  function recordHit(run, judgement) {
    if (!BASE_POINTS[judgement]) throw new Error('Bad judgement: ' + judgement);
    run.combo += 1;
    if (run.combo > run.maxCombo) run.maxCombo = run.combo;
    run[judgement] += 1;
    var pts = points(judgement, run.combo);
    run.score += pts;
    return pts;
  }

  /** A miss (wrong or let go) breaks the combo. */
  function recordMiss(run) {
    run.combo = 0;
    run.miss += 1;
  }

  function hits(run) {
    return run.perfect + run.great + run.good;
  }

  /** Whole percent of the answered gaps that were right (0 with none). */
  function accuracy(run) {
    var total = hits(run) + run.miss;
    return total ? Math.round((hits(run) / total) * 100) : 0;
  }

  /** S: every gap Perfect or Great. A: 90% or more. B: 75% or more. C: below. */
  function rank(run) {
    var total = hits(run) + run.miss;
    if (!total) return 'C';
    if (run.miss === 0 && run.good === 0) return 'S';
    var h = hits(run);
    if (h * 100 >= 90 * total) return 'A';
    if (h * 100 >= 75 * total) return 'B';
    return 'C';
  }

  var PENTATONIC = [0, 2, 4, 7, 9];

  /** Frequency (Hz) of the hit sound: steps up a major pentatonic scale with the combo, two octaves at most. */
  function hitFrequency(combo) {
    var n = Math.min(Math.max((combo || 1) - 1, 0), 9);
    var semis = PENTATONIC[n % 5] + 12 * Math.floor(n / 5);
    return 261.63 * Math.pow(2, semis / 12);
  }

  /** A saved best for one song and level, and whether this run beats it. */
  function isNewBest(score, previousBest) {
    return score > 0 && score > (previousBest || 0);
  }


  // ---- Mix mode: which type each gap line asks ----

  var MIX_TYPES = ['read', 'meaning', 'listen'];

  /**
   * `count` types for Mix mode, in order, from `allowed` (default Read / Meaning / Listen; without a video pass
   * ['read', 'meaning']). Seeded; it rotates (the same type again is less likely than a change) and never gives the
   * same type 3 times in a row.
   */
  function mixTypes(count, seed, allowed) {
    var pool = (allowed && allowed.length ? allowed : MIX_TYPES).filter(function (t) {
      return MIX_TYPES.indexOf(t) >= 0;
    });
    if (!pool.length) pool = MIX_TYPES.slice();
    var rand = rng('mix:' + seed);
    var out = [];
    for (var n = 0; n < count; n++) {
      var prev = out[n - 1];
      var banned = n >= 2 && out[n - 2] === prev ? prev : null;
      var weights = [];
      var total = 0;
      for (var k = 0; k < pool.length; k++) {
        var wgt = pool[k] === banned ? 0 : pool[k] === prev ? 1 : 3;
        if (pool.length === 1) wgt = 1;
        weights.push(wgt);
        total += wgt;
      }
      var roll = rand() * total;
      var pick = -1;
      for (var m = 0; m < pool.length; m++) {
        if (weights[m] <= 0) continue;
        pick = m; // the last allowed one, if rounding leaves the roll at the end
        roll -= weights[m];
        if (roll < 0) break;
      }
      out.push(pool[pick]);
    }
    return out;
  }

  // ---- Retry my misses ----

  /**
   * `lineGaps`: { lineIndex: [{ pi, status }] } after a round. Returns { lineIndex: [pi, ...] } for the gaps that were
   * missed (wrong, or let go), only for lines that had one, pi ascending. Empty when nothing was missed.
   */
  function missedPlan(lineGaps) {
    var out = {};
    Object.keys(lineGaps || {}).forEach(function (li) {
      var picks = (lineGaps[li] || [])
        .filter(function (gp) {
          return gp && (gp.status === 'miss' || gp.status === 'late');
        })
        .map(function (gp) {
          return gp.pi;
        })
        .sort(function (a, b) {
          return a - b;
        });
      if (picks.length) out[li] = picks;
    });
    return out;
  }

  // ---- Echo: a word answered earlier in the round, met again ----

  /**
   * Piece indexes of `line` (number `li`) that are an echo: a word piece whose wordId was answered in an EARLIER line
   * (`answeredAt`: wordId -> line index), not a gap of this line (`gapPis`), not a tiny kana word. Every occurrence counts.
   */
  function echoPieces(line, li, answeredAt, gapPis) {
    var out = [];
    if (!line || !line.pieces || !answeredAt) return out;
    for (var p = 0; p < line.pieces.length; p++) {
      var piece = line.pieces[p];
      if (piece.kind !== 'word' || piece.wordId == null || isTiny(piece.surface)) continue;
      if (gapPis && gapPis.indexOf(p) >= 0) continue;
      var at = answeredAt[piece.wordId];
      if (typeof at === 'number' && at < li) out.push(p);
    }
    return out;
  }

  // ---- where a line may wrap ----

  /**
   * Groups the piece indexes of a line into wrap units: grammar and punctuation stay with the piece before them,
   * so a line only wraps between words (never leaving a particle or a comma alone at the start of a row).
   */
  function wrapUnits(pieces) {
    var units = [];
    (pieces || []).forEach(function (piece, i) {
      var glue = piece && (piece.kind === 'grammar' || piece.kind === 'punct');
      if (glue && units.length) units[units.length - 1].push(i);
      else units.push([i]);
    });
    return units;
  }

  return {
    rng: rng,
    scriptOf: scriptOf,
    isTiny: isTiny,
    retryGaps: retryGaps,
    shortGloss: shortGloss,
    readableShare: readableShare,
    chooseGaps: chooseGaps,
    distractors: distractors,
    choicesFor: choicesFor,
    lineEnd: lineEnd,
    pausePoint: pausePoint,
    replayRange: replayRange,
    BASE_POINTS: BASE_POINTS,
    JUDGE_NAMES: JUDGE_NAMES,
    FEVER_AT: FEVER_AT,
    judge: judge,
    multiplier: multiplier,
    points: points,
    newRun: newRun,
    ECHO_POINTS: ECHO_POINTS,
    recordEcho: recordEcho,
    MIX_TYPES: MIX_TYPES,
    mixTypes: mixTypes,
    missedPlan: missedPlan,
    echoPieces: echoPieces,
    wrapUnits: wrapUnits,
    recordHit: recordHit,
    recordMiss: recordMiss,
    accuracy: accuracy,
    rank: rank,
    hitFrequency: hitFrequency,
    isNewBest: isNewBest,
  };
});
