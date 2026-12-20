/* Prototype A: the song meter, milestones, chorus and sound maths. Pure, no DOM (docs/songs.md section 9.3).
 * Browser: window.Meter (needs window.Unlock first). Node: module.exports. */
(function (root, factory) {
  var U = typeof module === 'object' && module.exports ? require('./unlock.js') : root && root.Unlock;
  var api = factory(U);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Meter = api;
})(typeof window !== 'undefined' ? window : null, function (U) {
  'use strict';

  var MILESTONES = [25, 50, 75, 100];
  var LABELS = { 25: 'A quarter of the song', 50: 'Half the song', 75: 'Three quarters', 100: 'The whole song' };
  var PENTATONIC = [0, 2, 4, 7, 9];
  var BASE_HZ = 392; // G4

  /** Share of Japanese lines that are open. percent is 100 only when every line is open. */
  function progress(song, knowledge) {
    var lines = (song && song.lines) || [];
    var total = 0;
    var open = 0;
    for (var n = 0; n < lines.length; n++) {
      var st = U.lineState(lines[n], knowledge).state;
      if (st === 'plain') continue;
      total++;
      if (st === 'open') open++;
    }
    var percent = total === 0 ? 0 : open === total ? 100 : Math.floor((open * 100) / total);
    return { total: total, open: open, toGo: total - open, percent: percent };
  }

  /** Milestones passed when the percent goes from prev to next (upwards only). */
  function milestonesCrossed(prev, next) {
    return MILESTONES.filter(function (m) {
      return m > prev && m <= next;
    });
  }

  function milestonesAtOrBelow(percent) {
    return MILESTONES.filter(function (m) {
      return m <= percent;
    });
  }

  function milestoneLabel(m) {
    return LABELS[m] || '';
  }

  function indexOfLine(line, n) {
    return typeof line.i === 'number' ? line.i : n;
  }

  /** Positions (array indexes) of Japanese lines whose group repeats at least twice. */
  function chorusPositions(song) {
    var lines = (song && song.lines) || [];
    var groups = U.groupLines(song);
    var byIndex = {};
    groups.forEach(function (g) {
      g.indexes.forEach(function (i) {
        byIndex[i] = g;
      });
    });
    var out = [];
    for (var n = 0; n < lines.length; n++) {
      if (lines[n].jp === false) continue;
      var g = byIndex[indexOfLine(lines[n], n)];
      if (g && g.repeat >= 2) out.push(n);
    }
    return out;
  }

  /** True when the song has a chorus and every chorus line is open. */
  function chorusOpen(song, knowledge) {
    var pos = chorusPositions(song);
    if (pos.length === 0) return false;
    var lines = song.lines;
    return pos.every(function (n) {
      return U.lineState(lines[n], knowledge).state === 'open';
    });
  }

  function hasTime(line) {
    return !!line && typeof line.t === 'number' && isFinite(line.t);
  }

  /** The first run of consecutive chorus lines as a clip in lyric seconds: { from, to, start, end } or null. Max 30 s. */
  function chorusClip(song, opts) {
    var maxSec = opts && typeof opts.max === 'number' ? opts.max : 30;
    var lead = opts && typeof opts.lead === 'number' ? opts.lead : 0.3;
    var pos = chorusPositions(song);
    if (pos.length === 0) return null;
    var lines = song.lines;
    var a = pos[0];
    var b = a;
    for (var k = 1; k < pos.length && pos[k] === b + 1; k++) b = pos[k];
    if (!hasTime(lines[a])) return null;
    var start = Math.max(0, lines[a].t - lead);
    var end = null;
    for (var j = b + 1; j < lines.length; j++) {
      if (hasTime(lines[j]) && lines[j].t > start) {
        end = lines[j].t;
        break;
      }
    }
    if (end == null) end = (hasTime(lines[b]) ? lines[b].t : start) + 6;
    end = Math.min(end, start + maxSec);
    if (end <= start) return null;
    return { from: a, to: b, start: start, end: end };
  }

  /** How many lines (copies of a repeated line included) open at once when this word is answered. */
  function linesOpenedBy(song, entry) {
    if (!entry || !entry.opensNow) return 0;
    var sizes = {};
    U.groupLines(song).forEach(function (g) {
      sizes[g.firstIndex] = g.indexes.length;
    });
    var total = 0;
    entry.opensNow.forEach(function (first) {
      total += sizes[first] || 0;
    });
    return total;
  }

  /** The word to learn next: the top of Unlock.wordScores, or null when nothing is barred. */
  function nextBest(song, knowledge) {
    var list = U.wordScores(song, knowledge);
    return list.length ? list[0] : null;
  }

  /** Chime pitch for the nth line opened this visit: climbs a pentatonic scale, stops after two octaves. */
  function pitchFor(n) {
    var k = Math.max(0, Math.min(Math.floor(n) || 0, 14));
    var steps = PENTATONIC[k % 5] + 12 * Math.floor(k / 5);
    return BASE_HZ * Math.pow(2, steps / 12);
  }

  /** Start delays in ms for a cascade of count lines, step apart, never later than cap. */
  function cascadeDelays(count, step, cap) {
    var s = typeof step === 'number' ? step : 80;
    var c = typeof cap === 'number' ? cap : 1200;
    var out = [];
    for (var i = 0; i < count; i++) out.push(Math.min(i * s, c));
    return out;
  }

  return {
    MILESTONES: MILESTONES,
    progress: progress,
    milestonesCrossed: milestonesCrossed,
    milestonesAtOrBelow: milestonesAtOrBelow,
    milestoneLabel: milestoneLabel,
    chorusPositions: chorusPositions,
    chorusOpen: chorusOpen,
    chorusClip: chorusClip,
    linesOpenedBy: linesOpenedBy,
    nextBest: nextBest,
    pitchFor: pitchFor,
    cascadeDelays: cascadeDelays,
  };
});
