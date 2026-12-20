/* Songs prototypes: the pure unlock rules (docs/songs.md sections 6 and 9).
 * Plain JS, no DOM, no Math.random. Browser: window.Unlock. Node: module.exports.
 * A piece is BARRABLE iff kind === 'word' and wordId != null; only those can block a line. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Unlock = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var EPS = 1e-9;

  function isBarrable(piece) {
    return !!piece && piece.kind === 'word' && piece.wordId != null;
  }

  function knowledgeOf(knowledge, wordId) {
    var k = typeof knowledge === 'function' ? knowledge(wordId) : undefined;
    return k === 'known' || k === 'learning' ? k : 'new';
  }

  /** 'clear' (not barrable, or known) | 'learning' | 'barred' (barrable and new). */
  function pieceState(piece, knowledge) {
    if (!isBarrable(piece)) return 'clear';
    var k = knowledgeOf(knowledge, piece.wordId);
    if (k === 'known') return 'clear';
    return k === 'learning' ? 'learning' : 'barred';
  }

  /**
   * { state: 'plain' | 'open' | 'near' | 'locked', barred: [piece idx], learning: [piece idx] }.
   * near = one barred DISTINCT word (learning it opens the line), locked = two or more distinct barred words.
   * (The same word barred twice in a line is one word to learn, so the line is still near; both pieces are in `barred`.)
   */
  function lineState(line, knowledge) {
    var barred = [];
    var learning = [];
    if (!line || line.jp === false) return { state: 'plain', barred: barred, learning: learning };
    var distinct = {};
    var count = 0;
    var pieces = line.pieces || [];
    for (var p = 0; p < pieces.length; p++) {
      var s = pieceState(pieces[p], knowledge);
      if (s === 'barred') {
        barred.push(p);
        if (!distinct[pieces[p].wordId]) {
          distinct[pieces[p].wordId] = true;
          count++;
        }
      } else if (s === 'learning') {
        learning.push(p);
      }
    }
    var state = count === 0 ? 'open' : count === 1 ? 'near' : 'locked';
    return { state: state, barred: barred, learning: learning };
  }

  function lineIndex(line, position) {
    return typeof line.i === 'number' ? line.i : position;
  }

  /** Groups of identical lines: [{ firstIndex, indexes: [line i], repeat }], ordered by firstIndex. */
  function groupLines(song) {
    var lines = (song && song.lines) || [];
    var byFirst = {};
    var order = [];
    for (var n = 0; n < lines.length; n++) {
      var line = lines[n];
      var idx = lineIndex(line, n);
      var first = typeof line.firstIndex === 'number' ? line.firstIndex : idx;
      var g = byFirst[first];
      if (!g) {
        g = { firstIndex: first, indexes: [], repeat: 1 };
        byFirst[first] = g;
        order.push(g);
      }
      g.indexes.push(idx);
      if (idx === first && typeof line.repeat === 'number' && line.repeat > 0) g.repeat = line.repeat;
    }
    order.sort(function (a, b) {
      return a.firstIndex - b.firstIndex;
    });
    return order;
  }

  function distinctBarred(line, state) {
    var seen = {};
    var out = [];
    for (var k = 0; k < state.barred.length; k++) {
      var piece = line.pieces[state.barred[k]];
      if (!seen[piece.wordId]) {
        seen[piece.wordId] = piece;
        out.push(piece);
      }
    }
    return out;
  }

  function byFirstIndexMap(song) {
    var map = {};
    var lines = (song && song.lines) || [];
    for (var n = 0; n < lines.length; n++) map[lineIndex(lines[n], n)] = lines[n];
    return map;
  }

  function compareScores(a, b) {
    if (Math.abs(a.score - b.score) > EPS) return b.score - a.score;
    var ao = a.opensNow.length;
    var bo = b.opensNow.length;
    if (ao !== bo) return bo - ao;
    return Number(a.wordId) - Number(b.wordId);
  }

  /** Every wordId barred in the song with its score, sorted by score, opensNow count, wordId. */
  function wordScores(song, knowledge) {
    var map = byFirstIndexMap(song);
    var groups = groupLines(song);
    var table = {};
    var ids = [];
    for (var g = 0; g < groups.length; g++) {
      var group = groups[g];
      var line = map[group.firstIndex];
      if (!line) continue;
      var st = lineState(line, knowledge);
      if (st.barred.length === 0) continue;
      var words = distinctBarred(line, st);
      for (var w = 0; w < words.length; w++) {
        var piece = words[w];
        var entry = table[piece.wordId];
        if (!entry) {
          entry = {
            wordId: piece.wordId,
            surface: piece.surface,
            reading: piece.reading == null ? null : piece.reading,
            gloss: piece.gloss == null ? null : piece.gloss,
            score: 0,
            barredIn: [],
            opensNow: [],
          };
          table[piece.wordId] = entry;
          ids.push(piece.wordId);
        }
        entry.score += group.repeat / words.length;
        entry.barredIn.push(group.firstIndex);
        if (words.length === 1) entry.opensNow.push(group.firstIndex);
      }
    }
    var out = ids.map(function (id) {
      return table[id];
    });
    out.sort(compareScores);
    return out;
  }

  /**
   * Key words across songs (an array of songs, or an object slug -> song). Same wordId summed.
   * barredIn and opensNow are arrays of { slug, i }; songs is the slugs it is barred in.
   */
  function keyWords(songs, knowledge, options) {
    var list = Array.isArray(songs)
      ? songs
      : Object.keys(songs || {})
          .sort()
          .map(function (k) {
            return songs[k];
          });
    var table = {};
    var ids = [];
    for (var s = 0; s < list.length; s++) {
      var song = list[s];
      if (!song) continue;
      var scores = wordScores(song, knowledge);
      for (var n = 0; n < scores.length; n++) {
        var sc = scores[n];
        var entry = table[sc.wordId];
        if (!entry) {
          entry = {
            wordId: sc.wordId,
            surface: sc.surface,
            reading: sc.reading,
            gloss: sc.gloss,
            score: 0,
            songs: [],
            barredIn: [],
            opensNow: [],
          };
          table[sc.wordId] = entry;
          ids.push(sc.wordId);
        }
        entry.score += sc.score;
        entry.songs.push(song.slug);
        for (var b = 0; b < sc.barredIn.length; b++) entry.barredIn.push({ slug: song.slug, i: sc.barredIn[b] });
        for (var o = 0; o < sc.opensNow.length; o++) entry.opensNow.push({ slug: song.slug, i: sc.opensNow[o] });
      }
    }
    var out = ids.map(function (id) {
      return table[id];
    });
    out.sort(compareScores);
    var limit = options && typeof options.limit === 'number' ? options.limit : null;
    return limit == null ? out : out.slice(0, Math.max(0, limit));
  }

  /** Line indexes whose state became 'open' between two arrays of lineState results (same length, same order). */
  function opened(before, after) {
    var out = [];
    var a = after || [];
    var b = before || [];
    for (var i = 0; i < a.length; i++) {
      if (a[i] && a[i].state === 'open' && !(b[i] && b[i].state === 'open')) out.push(i);
    }
    return out;
  }

  return {
    isBarrable: isBarrable,
    pieceState: pieceState,
    lineState: lineState,
    groupLines: groupLines,
    wordScores: wordScores,
    keyWords: keyWords,
    opened: opened,
  };
});
