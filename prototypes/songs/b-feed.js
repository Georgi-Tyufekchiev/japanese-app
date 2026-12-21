/* Songs prototype B (lyric reels): the feed of cards. Pure and deterministic (seeded PRNG, never Math.random).
 * Browser: window.Feed. Node: module.exports. Needs Unlock (window.Unlock, ./unlock.js in Node, or Feed.setUnlock).
 *
 * Cards: { type: 'line', slug, line, key }
 *      | { type: 'quiz', kind: 'hear', slug, line, answerPiece, choices: [piece x3], key }      ("Which word did you hear?", needs a video)
 *      | { type: 'quiz', kind: 'meaning', slug, line, answerPiece, choices: [piece x3], key }   ("What does this mean?", needs none: the
 *        choices are pieces whose short gloss is the choice; one is the answer)
 *      | { type: 'remember', slug, line, answerPiece, key }                   (a saved word to recall, meaning hidden)
 * A 'line' card picked for a saved word also carries why: 'saved'.
 * key = `${slug}:${firstIndex}`, the line's repeat-group key.
 * Order: lines with 1-2 new words first (repeat / chorus first), then lines with 3+ new words, with an all-known line
 * every 6th card (good for re-hearing). Every 3rd card is a line with a word the learner saved (when there is one), every
 * 5th a quiz (hear and meaning alternate; hear only from songs with a video, meaning from any), every 7th a Remember card once 3 or more words are saved. Lines with no
 * Japanese word piece never come. Songs with a video are favoured 3:1 when some of the songs have none. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Feed = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';

  var GAP = 20; // a group does not come back within this many cards
  var SMALL_GAP = 8; // a known / quiz card may come back after this many, when its pool is small
  var QUIZ_EVERY = 5;
  var KNOWN_EVERY = 6; // the known line comes at n % 6 === 4: 4, 10, 16 ...
  var SAVED_EVERY = 3;
  var REMEMBER_EVERY = 7;
  var REMEMBER_MIN = 3; // saved words needed before Remember cards come
  var PREFER_RATIO = 3; // cards of songs with a video per card of a song without
  var FEW_NEW = 2; // a line with at most this many new words is a "few new" line

  var unlock = null;
  function setUnlock(u) {
    unlock = u;
  }
  function U() {
    if (unlock) return unlock;
    if (root && root.Unlock) {
      unlock = root.Unlock;
      return unlock;
    }
    try {
      unlock = require('./unlock.js');
    } catch (e) {
      unlock = null;
    }
    if (!unlock) throw new Error('Feed needs Unlock (load unlock.js first)');
    return unlock;
  }

  /** mulberry32: a small seeded PRNG, returns a function giving floats in [0, 1). */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rand) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  function songArray(songs) {
    if (Array.isArray(songs)) return songs.filter(Boolean);
    return Object.keys(songs || {})
      .sort()
      .map(function (k) {
        return songs[k];
      })
      .filter(Boolean);
  }

  function keyOf(slug, firstIndex) {
    return slug + ':' + firstIndex;
  }

  /** Does the line have a Japanese word piece (kind 'word')? Lines without one are never cards. */
  function hasWord(line) {
    return (line.pieces || []).some(function (p) {
      return p.kind === 'word';
    });
  }

  /** The number of distinct new (barred) words of a line. */
  function newCount(line, knowledge) {
    var unl = U();
    var seen = {};
    var n = 0;
    (line.pieces || []).forEach(function (p) {
      if (unl.pieceState(p, knowledge) !== 'barred' || seen[p.wordId]) return;
      seen[p.wordId] = true;
      n++;
    });
    return n;
  }

  /** The piece to blank in a quiz: the first new word, else the first word being learned; null when there is none. */
  function blankPiece(line, knowledge) {
    var unl = U();
    var pieces = line.pieces || [];
    var learning = null;
    for (var n = 0; n < pieces.length; n++) {
      var s = unl.pieceState(pieces[n], knowledge);
      if (s === 'barred') return pieces[n];
      if (s === 'learning' && !learning) learning = pieces[n];
    }
    return learning;
  }

  /** Every distinct word piece of the song's Japanese lines (one per wordId). */
  function songWords(song) {
    var byId = {};
    var out = [];
    (song.lines || []).forEach(function (line) {
      if (!line.jp) return;
      (line.pieces || []).forEach(function (p) {
        if (p.kind !== 'word' || p.wordId == null || !p.surface) return;
        if (byId[p.wordId]) return;
        byId[p.wordId] = true;
        out.push(p);
      });
    });
    return out;
  }

  /** The first part of a gloss: up to the first ; , or ( . */
  function shortGloss(g) {
    return String(g || '')
      .split(/[;,(]/)[0]
      .trim();
  }
  function glossKey(p) {
    return shortGloss(p && p.gloss).toLowerCase();
  }

  /** The song's pieces that carry a gloss (kind word or grammar), one per distinct short gloss, in line order. */
  function glossPieces(song) {
    var seen = {};
    var out = [];
    (song.lines || []).forEach(function (line) {
      if (!line.jp) return;
      (line.pieces || []).forEach(function (p) {
        if (p.kind !== 'word' && p.kind !== 'grammar') return;
        var key = glossKey(p);
        if (!key || seen[key]) return;
        seen[key] = true;
        out.push(p);
      });
    });
    return out;
  }

  /**
   * Two wrong glosses for a meaning quiz: other pieces of the same song with another short gloss (and another wordId),
   * each gloss different from the others, same `kind` as the answer first. null when fewer than two exist.
   */
  function glossDistractors(answer, pieces, rand) {
    var taken = {};
    taken[glossKey(answer)] = true;
    var pool = shuffle(
      (pieces || []).filter(function (p) {
        if (!glossKey(p)) return false;
        return answer.wordId == null || p.wordId == null || String(p.wordId) !== String(answer.wordId);
      }),
      rand
    );
    var same = pool.filter(function (p) {
      return p.kind === answer.kind;
    });
    var other = pool.filter(function (p) {
      return p.kind !== answer.kind;
    });
    var out = [];
    same.concat(other).forEach(function (p) {
      var key = glossKey(p);
      if (out.length >= 2 || taken[key]) return;
      taken[key] = true;
      out.push(p);
    });
    return out.length === 2 ? out : null;
  }

  /** The answer piece and its two wrong glosses, shuffled; null when the song cannot give two distinct wrong glosses. */
  function glossChoices(answer, pieces, rand) {
    if (!answer || !glossKey(answer)) return null;
    var wrong = glossDistractors(answer, pieces, rand);
    return wrong ? shuffle([answer].concat(wrong), rand) : null;
  }

  /** Distractor candidates for an answer piece: other wordId, other surface, distinct surfaces. */
  function distractorPool(words, answer) {
    var seen = {};
    seen[answer.surface] = true;
    var out = [];
    words.forEach(function (p) {
      if (String(p.wordId) === String(answer.wordId)) return;
      if (seen[p.surface]) return;
      seen[p.surface] = true;
      out.push(p);
    });
    return out;
  }

  function byRepeat(a, b) {
    if (a.repeat !== b.repeat) return b.repeat - a.repeat;
    return a.jitter - b.jitter;
  }
  function byTierRepeat(a, b) {
    if (a.tier !== b.tier) return a.tier - b.tier;
    return byRepeat(a, b);
  }

  /** The distinct word ids of a line that are being learned (saved). */
  function learningPieces(line, knowledge) {
    var unl = U();
    var seen = {};
    var out = [];
    (line.pieces || []).forEach(function (p) {
      if (unl.pieceState(p, knowledge) === 'learning' && !seen[p.wordId]) {
        seen[p.wordId] = true;
        out.push(p);
      }
    });
    return out;
  }

  /** Ranked candidate lists of one song: few (1-2 new words), many (3+), known (0), quiz-able lines, lines with a saved word. */
  function analyseSong(song, knowledge, rand) {
    var unl = U();
    var byIndex = {};
    (song.lines || []).forEach(function (line, n) {
      byIndex[typeof line.i === 'number' ? line.i : n] = line;
    });
    var words = songWords(song);
    var glosses = glossPieces(song);
    var few = [];
    var many = [];
    var known = [];
    var quiz = [];
    var meaning = [];
    var saved = [];
    var learn = []; // { wordId, piece, slug, line, key }
    unl.groupLines(song).forEach(function (group) {
      var line = byIndex[group.firstIndex];
      if (!line || !line.jp || !hasWord(line)) return;
      var nNew = newCount(line, knowledge);
      var tier = nNew === 0 ? 2 : nNew <= FEW_NEW ? 0 : 1;
      var cand = {
        slug: song.slug,
        song: song,
        line: line,
        repeat: group.repeat || 1,
        key: keyOf(song.slug, group.firstIndex),
        nNew: nNew,
        tier: tier,
        jitter: rand(),
      };
      (tier === 0 ? few : tier === 1 ? many : known).push(cand);
      var lp = learningPieces(line, knowledge);
      if (lp.length) {
        saved.push(cand);
        lp.forEach(function (p) {
          learn.push({ wordId: p.wordId, piece: p, slug: cand.slug, line: line, key: cand.key });
        });
      }
      var blank = blankPiece(line, knowledge);
      if (blank && blank.wordId != null && distractorPool(words, blank).length >= 2) {
        quiz.push({ slug: cand.slug, line: line, repeat: cand.repeat, key: cand.key, tier: tier, jitter: cand.jitter, blank: blank });
      }
      // a meaning quiz needs no video: the blank word and two other glosses of the song
      if (blank && blank.wordId != null && glossKey(blank) && glossDistractors(blank, glosses, rand)) {
        meaning.push({ slug: cand.slug, line: line, repeat: cand.repeat, key: cand.key, tier: tier, jitter: cand.jitter, blank: blank });
      }
    });
    few.sort(byRepeat);
    many.sort(function (a, b) {
      if (a.repeat !== b.repeat) return b.repeat - a.repeat;
      if (a.nNew !== b.nNew) return a.nNew - b.nNew;
      return a.jitter - b.jitter;
    });
    known.sort(byRepeat);
    quiz.sort(byTierRepeat);
    meaning.sort(byTierRepeat);
    saved.sort(function (a, b) {
      if (a.nNew !== b.nNew) return a.nNew - b.nNew;
      return byRepeat(a, b);
    });
    return { few: few, many: many, known: known, quiz: quiz, meaning: meaning, saved: saved, learn: learn, words: words, glosses: glosses };
  }

  /** Round-robin over several ranked lists: a1 b1 c1 a2 b2 ... */
  function interleave(lists) {
    var out = [];
    var longest = 0;
    lists.forEach(function (l) {
      if (l.length > longest) longest = l.length;
    });
    for (var n = 0; n < longest; n++) {
      for (var s = 0; s < lists.length; s++) if (n < lists[s].length) out.push(lists[s][n]);
    }
    return out;
  }

  /** Reorder a ranked list so cards of the preferred songs come 3 for every 1 of the others (ranks kept inside each group). */
  function weave(list, prefer) {
    if (!prefer || !prefer.length) return list;
    var yes = [];
    var no = [];
    list.forEach(function (c) {
      (prefer.indexOf(c.slug) >= 0 ? yes : no).push(c);
    });
    var out = [];
    var a = 0;
    var b = 0;
    while (a < yes.length || b < no.length) {
      for (var n = 0; n < PREFER_RATIO && a < yes.length; n++) out.push(yes[a++]);
      if (b < no.length) out.push(no[b++]);
    }
    return out;
  }

  /** The answer, and three choices (the answer and two other words of the song, similar length first), shuffled. */
  function makeChoices(blank, words, rand) {
    var pool = shuffle(distractorPool(words, blank), rand);
    var len = blank.surface.length;
    pool.sort(function (a, b) {
      return Math.abs(a.surface.length - len) - Math.abs(b.surface.length - len); // stable: ties keep the shuffled order
    });
    return shuffle([blank].concat(pool.slice(0, 2)), rand);
  }

  /** The three choices of a quiz card, or null when the song cannot give them (the card then falls back to a plain line). */
  function quizChoicesFor(kind, cand, wordsOf, glossesOf, rand) {
    var out = kind === 'hear' ? makeChoices(cand.blank, wordsOf[cand.slug] || [], rand) : glossChoices(cand.blank, glossesOf[cand.slug] || [], rand);
    return out && out.length === 3 ? out : null;
  }

  /** Where the saved words are: { wordId: [{ wordId, piece, slug, line, key }] } over the songs, in song and line order. */
  function learnEntries(songs, knowledge) {
    var rand = mulberry32(1);
    var byId = {};
    songArray(songs).forEach(function (song) {
      analyseSong(song, knowledge, rand).learn.forEach(function (e) {
        (byId[e.wordId] = byId[e.wordId] || []).push(e);
      });
    });
    return byId;
  }

  /** The best entry for a word: another line than where it was saved, and not the avoided line; else any other. */
  function bestEntry(entries, savedKey, avoidKey) {
    var ok = (entries || []).filter(function (e) {
      return e.key !== avoidKey;
    });
    var other = ok.filter(function (e) {
      return e.key !== savedKey;
    });
    return other[0] || ok[0] || null;
  }

  /**
   * A Remember card for one saved word (used to bring a "Not yet" word back soon).
   * options: { savedFrom: {wordId: lineKey}, avoidKey }. null when the word is not saved or has no line.
   */
  function makeRemember(songs, knowledge, wordId, options) {
    var o = options || {};
    var e = bestEntry(learnEntries(songs, knowledge)[wordId], (o.savedFrom || {})[wordId], o.avoidKey);
    return e ? { type: 'remember', slug: e.slug, line: e.line, answerPiece: e.piece, key: e.key } : null;
  }

  /**
   * buildFeed(songs, knowledge, { seed = 1, count = 30, recent = [], startAt = 0, video = [] }) -> cards.
   * recent: group keys already shown (oldest first, the last one is the card just before this batch).
   * startAt: how many cards came before (keeps the card rhythm across batches).
   * savedFrom: { wordId: lineKey } where a word was saved; review: { wordId: time } when it was last reviewed (Remember).
   * video: slugs of the songs that have a video: only they get quiz cards, and they are favoured 3:1 when some songs have none.
   */
  function buildFeed(songs, knowledge, options) {
    var o = options || {};
    var seed = o.seed == null ? 1 : o.seed;
    var count = o.count == null ? 30 : o.count;
    var recent = o.recent || [];
    var startAt = o.startAt || 0;
    var video = o.video || [];
    var savedFrom = o.savedFrom || {};
    var review = o.review || {};
    var rand = mulberry32(seed);

    var list = songArray(songs);
    var per = list.map(function (song) {
      return analyseSong(song, knowledge, rand);
    });
    var wordsOf = {};
    var glossesOf = {};
    list.forEach(function (song, n) {
      wordsOf[song.slug] = per[n].words;
      glossesOf[song.slug] = per[n].glosses;
    });
    var videoHere = video.filter(function (slug) {
      return list.some(function (s) {
        return s.slug === slug;
      });
    });
    var prefer = videoHere.length && videoHere.length < list.length ? videoHere : [];
    function pool(field) {
      return weave(
        interleave(
          per.map(function (p) {
            return p[field];
          })
        ),
        prefer
      );
    }
    var mainList = pool('few').concat(pool('many'));
    var knownList = pool('known');
    var allList = mainList.concat(knownList);
    var savedList = pool('saved');
    // saved words: where each can be seen, songs with a video first
    var learnMap = {};
    var learnIds = [];
    per.forEach(function (p) {
      p.learn.forEach(function (e) {
        if (!learnMap[e.wordId]) {
          learnMap[e.wordId] = [];
          learnIds.push(e.wordId);
        }
        learnMap[e.wordId].push(e);
      });
    });
    learnIds.forEach(function (id) {
      learnMap[id].sort(function (a, b) {
        return (videoHere.indexOf(b.slug) >= 0 ? 1 : 0) - (videoHere.indexOf(a.slug) >= 0 ? 1 : 0);
      });
    });
    var reviewed = {};
    var quizList = pool('quiz').filter(function (c) {
      return videoHere.indexOf(c.slug) >= 0;
    });
    var meaningList = pool('meaning');

    var lastUsed = {};
    recent.forEach(function (key, at) {
      lastUsed[key] = 1 - (recent.length - 1 - at); // the latest counts as slot 1, so it stays out of all of the next 20 cards
    });
    var prevKey = recent.length ? recent[recent.length - 1] : null;

    function ago(c, slot) {
      return lastUsed[c.key] === undefined ? Infinity : slot - lastUsed[c.key];
    }
    /** The first (by rank) candidate not shown lately; one never shown comes before one shown more than `gap` cards ago. */
    function pickByRank(l, slot, gap) {
      var again = null;
      for (var n = 0; n < l.length; n++) {
        var c = l[n];
        if (c.key === prevKey) continue;
        var a = ago(c, slot);
        if (a === Infinity) return c;
        if (!again && a >= gap) again = c;
      }
      return again;
    }
    /** The candidate (not the previous group) unused for the longest; ties by rank. */
    function pickOldest(l, slot) {
      var best = null;
      var bestAgo = -1;
      for (var n = 0; n < l.length; n++) {
        var c = l[n];
        if (c.key === prevKey) continue;
        var a = ago(c, slot);
        if (a > bestAgo) {
          best = c;
          bestAgo = a;
        }
      }
      return best;
    }

    /** The saved word reviewed longest ago, in a line that is not the one it was saved from when possible. */
    function pickRemember(slot) {
      var ids = learnIds.slice().sort(function (a, b) {
        return (reviewed[a] || review[a] || 0) - (reviewed[b] || review[b] || 0);
      });
      for (var i = 0; i < ids.length; i++) {
        var entries = learnMap[ids[i]].filter(function (e) {
          return e.key !== prevKey && ago(e, slot) >= SMALL_GAP;
        });
        var e = bestEntry(entries, savedFrom[ids[i]], null);
        if (e) return e;
      }
      return null;
    }

    var cards = [];
    var quizChoices = null;
    for (var slot = 1; slot <= count; slot++) {
      var n = startAt + slot;
      var cand = null;
      var quizKind = null;
      var remember = null;
      var why = null;
      if (n % REMEMBER_EVERY === 0 && learnIds.length >= REMEMBER_MIN) {
        remember = pickRemember(slot);
        cand = remember;
      }
      if (!cand && n % QUIZ_EVERY === 0) {
        // hearing (needs a video) and meaning (needs none) alternate; a kind with nothing to offer gives way to the other
        var kinds = Math.floor(n / QUIZ_EVERY) % 2 === 1 ? ['hear', 'meaning'] : ['meaning', 'hear'];
        for (var q = 0; q < kinds.length && !cand; q++) {
          var ql = kinds[q] === 'hear' ? quizList : meaningList;
          cand = pickByRank(ql, slot, GAP) || pickByRank(ql, slot, SMALL_GAP);
          if (cand) quizKind = kinds[q];
        }
      }
      if (!cand && n % SAVED_EVERY === 0 && savedList.length) {
        cand = pickByRank(savedList, slot, SMALL_GAP);
        if (cand) why = 'saved';
      }
      if (!cand && n % KNOWN_EVERY === 4) {
        cand = pickByRank(knownList, slot, GAP) || pickByRank(knownList, slot, SMALL_GAP);
      }
      if (!cand) cand = pickByRank(mainList, slot, GAP) || pickByRank(knownList, slot, GAP) || pickOldest(allList, slot);
      if (!cand) break;

      if (remember) {
        cards.push({ type: 'remember', slug: remember.slug, line: remember.line, answerPiece: remember.piece, key: remember.key });
        reviewed[remember.wordId] = 1e15 + slot;
      } else if (quizKind && (quizChoices = quizChoicesFor(quizKind, cand, wordsOf, glossesOf, rand))) {
        cards.push({
          type: 'quiz',
          kind: quizKind,
          slug: cand.slug,
          line: cand.line,
          answerPiece: cand.blank,
          choices: quizChoices,
          key: cand.key,
        });
      } else {
        var card = { type: 'line', slug: cand.slug, line: cand.line, key: cand.key };
        if (why) card.why = why;
        cards.push(card);
      }
      lastUsed[cand.key] = slot;
      prevKey = cand.key;
    }
    return cards;
  }

  // ---- meets: a saved word met again after it was saved (3 pips) ----

  var MEETS_MAX = 3;

  /**
   * The saved (learning) word ids that earn a pip from this card.
   *   kind 'play': the card's clip played to its end: every distinct saved word of the line;
   *   kind 'quiz': a correct quiz answer (opts.right): the answer word only.
   * opts.skip: ids saved on this very card (not "met again"); opts.done: ids that already got a pip from this card
   * (at most one pip per word per card). Words already at MEETS_MAX still come back: bumpMeets keeps them at the top.
   */
  function meetIds(card, knowledge, opts) {
    var o = opts || {};
    var skip = o.skip || {};
    var done = o.done || {};
    var unl = U();
    var out = [];
    var seen = {};
    function take(p) {
      if (!p || p.wordId == null || seen[p.wordId] || skip[p.wordId] || done[p.wordId]) return;
      if (unl.pieceState(p, knowledge) !== 'learning') return;
      seen[p.wordId] = true;
      out.push(p.wordId);
    }
    if (!card) return out;
    if (o.kind === 'quiz') {
      if (o.right && card.type === 'quiz') take(card.answerPiece);
    } else if (card.type === 'line' || card.type === 'remember') {
      (card.line.pieces || []).forEach(take);
    }
    return out;
  }

  /** Add one pip to each id (at most MEETS_MAX). Returns { meets (a new map), bumped: [ids that gained], full: [ids that reached MEETS_MAX now] }. */
  function bumpMeets(meets, ids) {
    var next = {};
    Object.keys(meets || {}).forEach(function (k) {
      next[k] = meets[k];
    });
    var bumped = [];
    var full = [];
    (ids || []).forEach(function (id) {
      var n = Math.max(0, Math.min(MEETS_MAX, Number(next[id]) || 0));
      if (n >= MEETS_MAX) return;
      next[id] = n + 1;
      bumped.push(id);
      if (n + 1 === MEETS_MAX) full.push(id);
    });
    return { meets: next, bumped: bumped, full: full };
  }

  /** Pips of a word, 0..MEETS_MAX. */
  function pipCount(meets, wordId) {
    return Math.max(0, Math.min(MEETS_MAX, Number((meets || {})[wordId]) || 0));
  }

  /**
   * The one pool of saved words: every word whose knowledge is 'learning' (the shared taps, so C's Keep counts too) found in
   * the loaded songs, one entry each: { wordId, piece, slug, line, key }. The line is where it was saved (savedFrom[wordId] =
   * line key) when that line is loaded, else the first line containing it (songs and lines in order).
   */
  function poolWords(songs, knowledge, savedFrom) {
    var from = savedFrom || {};
    var byId = {};
    var out = [];
    songArray(songs).forEach(function (song) {
      (song.lines || []).forEach(function (line, n) {
        if (!line.jp) return;
        var key = keyOf(song.slug, typeof line.firstIndex === 'number' ? line.firstIndex : typeof line.i === 'number' ? line.i : n);
        (line.pieces || []).forEach(function (p) {
          if (p.kind !== 'word' || p.wordId == null || knowledge(p.wordId) !== 'learning') return;
          var at = byId[p.wordId];
          if (!at) {
            at = byId[p.wordId] = { wordId: p.wordId, piece: p, slug: song.slug, line: line, key: key, exact: from[p.wordId] === key };
            out.push(at);
          } else if (!at.exact && from[p.wordId] === key) {
            at.piece = p;
            at.slug = song.slug;
            at.line = line;
            at.key = key;
            at.exact = true;
          }
        });
      });
    });
    return out.map(function (e) {
      return { wordId: e.wordId, piece: e.piece, slug: e.slug, line: e.line, key: e.key };
    });
  }

  /** A feed state for nextCards: { songs, knowledge, seed, count, video, recent, shown }. */
  function createState(songs, knowledge, options) {
    var o = options || {};
    return {
      songs: songs,
      knowledge: knowledge,
      seed: o.seed == null ? 1 : o.seed,
      count: o.count == null ? 30 : o.count,
      video: o.video || [],
      savedFrom: o.savedFrom || {},
      review: o.review || {},
      recent: [],
      shown: 0,
    };
  }

  /** The next batch for endless scrolling. Returns { cards, state } (state is a new object; set state.knowledge fresh first). */
  function nextCards(state) {
    var cards = buildFeed(state.songs, state.knowledge, {
      seed: state.seed,
      count: state.count,
      recent: state.recent,
      startAt: state.shown,
      video: state.video,
      savedFrom: state.savedFrom,
      review: state.review,
    });
    var keys = cards.map(function (c) {
      return c.key;
    });
    return {
      cards: cards,
      state: {
        songs: state.songs,
        knowledge: state.knowledge,
        seed: (state.seed + 0x9e3779b9) >>> 0,
        count: state.count,
        video: state.video,
        savedFrom: state.savedFrom,
        review: state.review,
        recent: state.recent.concat(keys).slice(-60),
        shown: state.shown + cards.length,
      },
    };
  }

  return {
    GAP: GAP,
    QUIZ_EVERY: QUIZ_EVERY,
    KNOWN_EVERY: KNOWN_EVERY,
    setUnlock: setUnlock,
    mulberry32: mulberry32,
    REMEMBER_EVERY: REMEMBER_EVERY,
    SAVED_EVERY: SAVED_EVERY,
    newCount: newCount,
    MEETS_MAX: MEETS_MAX,
    shortGloss: shortGloss,
    glossPieces: glossPieces,
    glossDistractors: glossDistractors,
    glossChoices: glossChoices,
    meetIds: meetIds,
    bumpMeets: bumpMeets,
    pipCount: pipCount,
    poolWords: poolWords,
    makeRemember: makeRemember,
    buildFeed: buildFeed,
    createState: createState,
    nextCards: nextCards,
  };
});
