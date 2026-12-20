/* Prototype A, the first look: pure logic, no DOM (docs/songs.md section 9.3).
 * Browser: window.FirstLook. Node: module.exports.
 * A word is offered when it can be barred (kind 'word', a wordId) and the learner has no mark for it yet. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FirstLook = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var FLAG_PREFIX = 'songsproto.v1.firstlook.';

  function flagKey(slug) {
    return FLAG_PREFIX + slug;
  }

  function isNew(piece, knowledge) {
    if (!piece || piece.kind !== 'word' || piece.wordId == null) return false;
    var k = typeof knowledge === 'function' ? knowledge(piece.wordId) : 'new';
    return k !== 'known' && k !== 'learning';
  }

  /** Distinct barred words, in order of first appearance: [{ wordId, surface, reading, furigana }]. */
  function firstLookWords(song, knowledge) {
    var out = [];
    var seen = {};
    var lines = (song && song.lines) || [];
    for (var n = 0; n < lines.length; n++) {
      var line = lines[n];
      if (!line || line.jp === false) continue;
      var pieces = line.pieces || [];
      for (var p = 0; p < pieces.length; p++) {
        var piece = pieces[p];
        if (!isNew(piece, knowledge) || seen[piece.wordId]) continue;
        seen[piece.wordId] = true;
        out.push({
          wordId: piece.wordId,
          surface: piece.surface,
          reading: piece.reading == null ? null : piece.reading,
          furigana: piece.furigana || [],
        });
      }
    }
    return out;
  }

  /** Toggle one word in a chosen map { wordId: true }; returns a new map. */
  function toggle(chosen, wordId) {
    var next = {};
    Object.keys(chosen || {}).forEach(function (k) {
      next[k] = true;
    });
    var key = String(wordId);
    if (next[key]) delete next[key];
    else next[key] = true;
    return next;
  }

  /** The word ids to mark known, in the order the words appear in the list. */
  function chosenIds(words, chosen) {
    var out = [];
    for (var n = 0; n < words.length; n++) {
      if (chosen && chosen[String(words[n].wordId)]) out.push(words[n].wordId);
    }
    return out;
  }

  /** A knowledge function that treats the chosen words as known (for the live preview); the rest as before. */
  function previewKnowledge(base, chosen) {
    return function (wordId) {
      if (chosen && chosen[String(wordId)]) return 'known';
      return typeof base === 'function' ? base(wordId) : 'new';
    };
  }

  return {
    FLAG_PREFIX: FLAG_PREFIX,
    flagKey: flagKey,
    firstLookWords: firstLookWords,
    toggle: toggle,
    chosenIds: chosenIds,
    previewKnowledge: previewKnowledge,
  };
});
