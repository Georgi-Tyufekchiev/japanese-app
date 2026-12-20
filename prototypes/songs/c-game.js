/* Prototype C: the gap game. A word of the line is missing; pick it from four before the line ends.
 * Rhythm-game scoring (Perfect / Great / Good, combo, Fever), synthesised sound, karaoke sweep, a word card after
 * every answer, three modes (Read / Meaning / Listen), missed words come back, a seal and a word list at the end.
 * Plain JS, no framework. The pure parts (gaps, choices, scoring, retry) are in c-gaps.js. docs/songs.md 9.3 C. */
(function () {
  'use strict';

  var Shared = window.Shared;
  var G = window.CGaps;
  var SP = window.SongPlayer || null;
  var E = Shared.escapeHtml;

  var KEY = {
    song: 'songsproto.v1.c.song',
    wait: 'songsproto.v1.c.wait',
    furigana: 'songsproto.v1.c.furigana',
    level: 'songsproto.v1.c.level',
    sound: 'songsproto.v1.c.sound',
    pmode: 'songsproto.v1.c.pmode',
    best: 'songsproto.v1.c.best.',
    volume: 'songsproto.v1.volume',
  };
  var MODES = ['read', 'meaning', 'listen'];
  var MODE_NOTE = {
    read: 'Pick the missing word',
    meaning: 'Pick the Japanese for the meaning',
    listen: 'Catch the line by ear',
  };

  // ---- small storage helpers (file:// can block localStorage) ----

  var mem = {};
  function lsGet(key) {
    try {
      var v = window.localStorage.getItem(key);
      return v == null ? (Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null) : v;
    } catch (e) {
      return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null;
    }
  }
  function lsSet(key, value) {
    mem[key] = String(value);
    try {
      window.localStorage.setItem(key, String(value));
    } catch (e) {
      /* kept in memory */
    }
  }
  function lsBool(key, fallback) {
    var v = lsGet(key);
    return v == null ? fallback : v === '1';
  }

  // ---- state ----

  var S = {
    list: [],
    slug: null,
    song: null,
    level: lsGet(KEY.level) === 'all' ? 'all' : 'one',
    pmode: MODES.indexOf(lsGet(KEY.pmode)) >= 0 ? lsGet(KEY.pmode) : 'read',
    wait: lsBool(KEY.wait, true),
    furigana: lsBool(KEY.furigana, true),
    sound: lsBool(KEY.sound, true),
    mode: 'text', // media: 'video' | 'text'
    player: null,
    playerReady: false,
    unsub: null,
    mediaToken: 0,
    phase: 'idle', // 'idle' | 'running' | 'ended'
    seed: 1,
    L: {}, // line index -> { visited, misses, gaps: [{ pi, status, judgement, retry }] }
    total: 0,
    firstGapLine: -1,
    lastGapLine: -1,
    cur: -1,
    textOrder: [],
    textPos: 0,
    active: null, // { li, gap, piece, choices, since }
    waiting: false,
    resumeAfterCard: false,
    countdown: 0,
    replaying: false,
    replayId: 0,
    autoLine: -1,
    review: null, // { ids, pos, choices, picked, correct, ok, timer, got }
    cdTimer: 0,
    paused: false,
    reveal: null, // { choices, picked, ok, timer } while the buttons show right / wrong
    card: null, // { piece, ok, retry, n, timer }
    cardCount: 0,
    run: G.newRun(),
    missedIds: {}, // wordId -> true while a word waits to come back
    wordLog: {}, // wordId -> { piece, got }
    wordOrder: [],
    shareBefore: 0,
    status: null, // { text, kind } (read out loud only)
    end: null,
    kept: {},
    pendingFx: [],
  };

  var $ = function (id) {
    return document.getElementById(id);
  };
  function reduced() {
    return Shared.prefersReducedMotion();
  }
  function glyphs(text) {
    return Array.from(String(text || '')).length;
  }

  // ---- sound (WebAudio, synthesised; master volume low so it sits under the music) ----

  var AC = null;
  var master = null;

  /** Create or resume the AudioContext. Chrome blocks it until a user gesture, so this runs on every first click / key too. */
  function audioWake() {
    if (AC) {
      if (AC.state === 'suspended') AC.resume();
      return;
    }
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      AC = new Ctor();
      master = AC.createGain();
      master.gain.value = 0.5;
      master.connect(AC.destination);
    } catch (e) {
      AC = null;
    }
  }

  function tone(freq, delay, dur, type, peak, endFreq) {
    if (!S.sound || !AC || !master) return;
    if (AC.state === 'suspended') AC.resume();
    var t = AC.currentTime + delay;
    var osc = AC.createOscillator();
    var gain = AC.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function soundHit(combo, fever) {
    var f = G.hitFrequency(combo);
    tone(f, 0, 0.16, 'sine', 1);
    tone(f * 2, 0, 0.1, 'sine', 0.25);
    if (fever) {
      // brighter in Fever: a triangle octave-and-fifth on top and a short high sparkle after
      tone(f * 3, 0, 0.14, 'triangle', 0.4);
      tone(f * 4, 0.05, 0.12, 'sine', 0.3);
      tone(f * 6, 0.1, 0.09, 'sine', 0.18);
    }
  }
  function soundMiss() {
    tone(110, 0, 0.22, 'triangle', 0.9, 70);
  }
  function soundClear() {
    [0, 4, 7].forEach(function (semi, n) {
      tone(523.25 * Math.pow(2, semi / 12), n * 0.075, 0.2, 'sine', 0.8);
    });
  }
  function soundTick(go) {
    tone(go ? 880 : 440, 0, go ? 0.22 : 0.12, 'sine', 0.7);
  }

  // ---- gaps and lines ----

  function clearTimers() {
    if (S.cdTimer) clearTimeout(S.cdTimer);
    S.cdTimer = 0;
    S.countdown = 0;
    if (S.reveal && S.reveal.timer) clearTimeout(S.reveal.timer);
    S.reveal = null;
    if (S.card && S.card.timer) clearTimeout(S.card.timer);
    S.card = null;
    if (S.review && S.review.timer) clearTimeout(S.review.timer);
    S.review = null;
    S.replaying = false;
    S.replayId += 1;
    S.autoLine = -1;
    S.resumeAfterCard = false;
    S.paused = false;
  }

  function prepare(seed) {
    clearTimers();
    S.seed = seed;
    var know = Shared.knowledge();
    var map = G.chooseGaps(S.song, know, { level: S.level, seed: seed });
    S.L = {};
    S.total = 0;
    S.firstGapLine = -1;
    S.lastGapLine = -1;
    Object.keys(map)
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      })
      .forEach(function (li) {
        S.L[li] = {
          visited: false,
          misses: 0,
          gaps: map[li].map(function (pi) {
            return { pi: pi, status: null, judgement: null, retry: false };
          }),
          frozen: null,
          replayed: false,
        };
        S.total += map[li].length;
        if (S.firstGapLine < 0) S.firstGapLine = li;
        S.lastGapLine = li;
      });
    S.active = null;
    S.waiting = false;
    S.cur = S.firstGapLine;
    S.run = G.newRun();
    S.missedIds = {};
    S.wordLog = {};
    S.wordOrder = [];
    S.kept = {};
    S.end = null;
    S.pendingFx = [];
    S.status = null;
  }

  function hasOpen(li) {
    var L = S.L[li];
    return !!L && L.visited && L.gaps.some(function (g) {
      return g.status === null;
    });
  }

  function lineOpen(li) {
    var L = S.L[li];
    return !!L && L.gaps.some(function (g) {
      return g.status === null;
    });
  }

  /** First visit of a line: a word missed earlier that is in this line becomes its gap (docs: a missed word comes back). */
  function visit(li) {
    var L = S.L[li];
    if (!L || L.visited) return;
    L.visited = true;
    var planned = L.gaps.map(function (g) {
      return g.pi;
    });
    var next = G.retryGaps(S.song, li, planned, S.missedIds, S.level);
    if (next.join(',') !== planned.join(',')) {
      S.total += next.length - planned.length;
      L.gaps = next.map(function (pi) {
        return { pi: pi, status: null, judgement: null, retry: planned.indexOf(pi) < 0 };
      });
    }
  }

  function refreshActive() {
    S.active = null;
    if (S.phase !== 'running' || S.cur < 0) return;
    var L = S.L[S.cur];
    if (!L || !L.visited) return;
    for (var n = 0; n < L.gaps.length; n++) {
      if (L.gaps[n].status === null) {
        var gap = L.gaps[n];
        var piece = S.song.lines[S.cur].pieces[gap.pi];
        S.active = {
          li: S.cur,
          gap: gap,
          piece: piece,
          choices: G.choicesFor(S.song, piece, S.seed + ':' + S.cur + ':' + gap.pi),
          since: Date.now(),
        };
        return;
      }
    }
  }

  function recordWord(piece, got) {
    var id = piece.wordId;
    if (!S.wordLog[id]) {
      S.wordLog[id] = { piece: piece, got: got, slow: false, reviewed: false };
      S.wordOrder.push(id);
    } else {
      S.wordLog[id].got = got;
    }
  }

  function noteMiss(li, gap, why) {
    var piece = S.song.lines[li].pieces[gap.pi];
    gap.status = why;
    S.L[li].misses += 1;
    G.recordMiss(S.run);
    S.missedIds[piece.wordId] = true;
    recordWord(piece, false);
  }

  /** The line is over: every gap still open is let go (grey). */
  function leaveLine(li) {
    var L = S.L[li];
    if (!L) return;
    var any = false;
    L.gaps.forEach(function (g) {
      if (g.status === null) {
        noteMiss(li, g, 'late');
        any = true;
      }
    });
    if (any) {
      soundMiss();
      S.status = { text: 'Missed', kind: 'miss' };
      S.pendingFx.push({ type: 'late' });
    }
  }

  // ---- the word card (every answer teaches) ----

  function showCard(piece, ok, retry, holdMs) {
    if (S.card && S.card.timer) clearTimeout(S.card.timer);
    S.cardCount += 1;
    var card = { piece: piece, ok: ok, retry: !!retry, n: S.cardCount, timer: 0 };
    card.timer = setTimeout(function () {
      if (S.card === card) dismissCard();
    }, 1600 + (holdMs || 0));
    S.card = card;
  }

  function dismissCard() {
    if (!S.card) return;
    if (S.card.timer) clearTimeout(S.card.timer);
    S.card = null;
    if (S.resumeAfterCard) finishWait();
    renderAll();
  }

  // ---- answering ----

  /** Listen: the buttons appear at the pause, after the line was sung once. Everything else: from the line's start. */
  function choicesVisible() {
    return !!S.active && (S.pmode !== 'listen' || S.mode !== 'video' || S.waiting);
  }

  function fractionNow(li) {
    if (S.mode !== 'video' || !S.player) return (Date.now() - S.active.since) / 10000;
    var line = S.song.lines[li];
    var end = G.lineEnd(S.song, li);
    var lyric = SP.lyricTime(S.player.time(), SP.offset(S.slug));
    if (end == null || !(end > line.t)) return 1;
    return (lyric - line.t) / (end - line.t);
  }

  function answer(n) {
    if (S.phase === 'review') {
      reviewAnswer(n);
      return;
    }
    if (S.phase !== 'running' || !S.active || S.reveal || !choicesVisible()) return;
    var a = S.active;
    var choice = a.choices[n];
    if (!choice) return;
    var li = a.li;
    var gap = a.gap;
    var L = S.L[li];
    var fromEl = document.querySelector('#choices [data-choice="' + n + '"] .word');
    var from = null;
    if (fromEl) {
      var r = fromEl.getBoundingClientRect();
      from = { left: r.left, top: r.top, width: r.width, height: r.height, html: fromEl.innerHTML };
    }
    var correctIdx = a.choices.findIndex(function (c) {
      return c.correct;
    });
    if (choice.correct) {
      var frac = L.frozen != null ? L.frozen : fractionNow(li);
      var judgement = G.judge(frac, S.waiting);
      var pts = G.recordHit(S.run, judgement);
      gap.status = 'right';
      gap.judgement = judgement;
      delete S.missedIds[a.piece.wordId];
      recordWord(a.piece, true);
      if (judgement === 'good' && !S.waiting && S.wordLog[a.piece.wordId]) S.wordLog[a.piece.wordId].slow = true;
      if (Shared.knowledge()(a.piece.wordId) === 'new') Shared.setTap(a.piece.wordId, 'learning');
      S.status = { text: G.JUDGE_NAMES[judgement] + ' · +' + pts, kind: 'right' };
      soundHit(S.run.combo, S.run.combo >= G.FEVER_AT);
      S.pendingFx.push({ type: 'hit', li: li, pi: gap.pi, judgement: judgement, from: from });
    } else {
      noteMiss(li, gap, 'miss');
      S.status = { text: 'Missed · ' + a.piece.surface, kind: 'miss' };
      soundMiss();
      S.pendingFx.push({ type: 'miss', li: li, pi: gap.pi });
    }
    // the buttons show right / wrong for a moment (the same buttons, so the keys cannot hit the next gap by mistake)
    var holdMs = choice.correct ? (reduced() ? 0 : 320) : 650;
    if (holdMs) {
      var reveal = { choices: a.choices, picked: n, correct: correctIdx, ok: choice.correct, timer: 0 };
      reveal.timer = setTimeout(function () {
        if (S.reveal === reveal) {
          S.reveal = null;
          renderChoices();
        }
      }, holdMs);
      S.reveal = reveal;
    }
    showCard(a.piece, choice.correct, gap.retry, holdMs);
    var rest = L.gaps.some(function (g) {
      return g.status === null;
    });
    if (!rest && L.misses === 0) {
      soundClear();
      S.pendingFx.push({ type: 'clear' });
    }
    refreshActive();
    if (!rest && S.waiting) S.resumeAfterCard = true;
    renderAll();
  }

  function resume() {
    S.waiting = false;
    S.resumeAfterCard = false;
    if (S.player) S.player.play();
  }

  // ---- video clock ----

  /** Wait for me is on, or the mode needs it: in Listen the song must wait so the line can be answered after it was heard. */
  function waitOn() {
    return S.wait || (S.pmode === 'listen' && S.mode === 'video');
  }

  function onTick(videoSec) {
    if (S.phase !== 'running' || S.waiting || S.replaying || S.countdown > 0 || S.mode !== 'video') return;
    var lyric = SP.lyricTime(videoSec, SP.offset(S.slug));
    var li = SP.lineAt(S.song, lyric);
    var changed = false;
    var holding = false;
    if (S.cur >= 0 && hasOpen(S.cur)) {
      if (waitOn()) {
        // the line stays up until it has been fully sung: pause point = its end + grace (c-gaps.js pausePoint)
        var point = G.pausePoint(S.song, S.cur);
        if (point != null && lyric >= point) {
          S.waiting = true;
          S.player.pause();
          S.status = { text: 'Your turn', kind: 'info' };
          if (S.L[S.cur]) S.L[S.cur].sung = true;
          renderAll();
          return;
        }
        holding = li >= S.cur;
      } else {
        var end = G.lineEnd(S.song, S.cur);
        if (end != null && lyric >= end) {
          leaveLine(S.cur);
          S.active = null;
          changed = true;
        }
      }
    }
    if (li !== S.cur && !holding) {
      if (S.cur >= 0 && hasOpen(S.cur)) leaveLine(S.cur);
      S.cur = li;
      if (li >= 0) visit(li);
      refreshActive();
      changed = true;
    }
    if (S.lastGapLine >= 0 && S.L[S.lastGapLine].visited && !hasOpen(S.lastGapLine)) {
      var lastEnd = G.lineEnd(S.song, S.lastGapLine);
      if (lastEnd != null && lyric >= lastEnd) {
        finish();
        return;
      }
    }
    if (changed) renderAll();
  }

  // ---- replay: the current line again, as often as wanted ----

  /** Plays the line (0.4 s before it to its pause point) and pauses; `done` runs when it ended. Needs the video. */
  function playRange(li, done) {
    var range = G.replayRange(S.song, li);
    if (!range || !S.player) {
      if (done) done();
      return;
    }
    var off = SP.offset(S.slug);
    S.replaying = true;
    S.paused = false;
    S.replayId += 1;
    var id = S.replayId;
    renderAll();
    S.player.playClip(SP.videoTime(range.from, off), SP.videoTime(range.to, off)).then(function () {
      if (id !== S.replayId || S.phase !== 'running') return;
      S.replaying = false;
      if (done) done();
      renderAll();
    });
  }

  /** The button / key R: no answer, no points, the combo stays. The speed of the first pass is frozen, so a replay is free. */
  function replay() {
    if (S.phase !== 'running' || S.mode !== 'video' || !S.player || S.countdown > 0 || S.replaying || S.cur < 0) return;
    var li = S.cur;
    var L = S.L[li];
    if (L && !S.waiting && L.frozen == null && hasOpen(li)) L.frozen = fractionNow(li);
    if (S.card) {
      if (S.card.timer) clearTimeout(S.card.timer);
      S.card = null;
    }
    playRange(li, function () {
      if (hasOpen(li)) {
        S.waiting = true;
        S.status = { text: 'Your turn', kind: 'info' };
      } else {
        resume();
      }
    });
  }

  /** The last gap of a waiting line was answered and the card is gone: after a miss, hear the full line once, then go on. */
  function finishWait() {
    var li = S.cur;
    var L = S.L[li];
    if (L && L.misses > 0 && !L.replayed && S.mode === 'video' && S.player && S.phase === 'running') {
      L.replayed = true;
      S.resumeAfterCard = false;
      S.autoLine = li;
      playRange(li, function () {
        S.autoLine = -1;
        resume();
      });
      return;
    }
    resume();
  }

  // ---- text mode ----

  function nextLine() {
    if (S.phase !== 'running' || S.mode !== 'text') return;
    if (hasOpen(S.cur)) return;
    S.textPos += 1;
    if (S.textPos >= S.textOrder.length) {
      finish();
      return;
    }
    S.cur = S.textOrder[S.textPos];
    visit(S.cur);
    S.status = null;
    refreshActive();
    renderAll();
  }

  function skipLine() {
    if (S.phase !== 'running' || S.mode !== 'text' || !hasOpen(S.cur)) return;
    leaveLine(S.cur);
    S.active = null;
    renderAll();
  }

  // ---- start and finish ----

  function canStart() {
    return !!S.song && S.total > 0 && (S.mode === 'text' || S.playerReady);
  }

  function runCountdown(n) {
    S.countdown = n;
    renderOverlays();
    if (n > 0) {
      soundTick(false);
      S.cdTimer = setTimeout(function () {
        runCountdown(n - 1);
      }, 800);
      return;
    }
    S.cdTimer = 0;
    soundTick(true);
    if (S.player) {
      S.player.seek(0);
      S.player.play();
    }
    renderAll();
  }

  function start() {
    if (!canStart()) return;
    if (S.cdTimer) clearTimeout(S.cdTimer);
    audioWake();
    S.shareBefore = G.readableShare(S.song, Shared.knowledge());
    prepare(Date.now() % 1000000000);
    S.phase = 'running';
    setScore(0, true);
    if (S.mode === 'video' && S.player) {
      S.cur = -1;
      S.player.pause();
      refreshActive();
      renderAll();
      runCountdown(3);
      return;
    }
    S.textOrder = Object.keys(S.L)
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      });
    S.textPos = 0;
    S.cur = S.textOrder[0];
    visit(S.cur);
    refreshActive();
    renderAll();
  }

  /** Back to the start screen (a changed song or level, or a restart that stops first). */
  function stopGame() {
    if (S.player && S.phase === 'running') S.player.pause();
    S.phase = 'idle';
    prepare(1);
    setScore(0, true);
    renderAll();
  }

  function readBest(level) {
    var v = parseInt(lsGet(KEY.best + S.slug + level), 10);
    return isFinite(v) ? v : 0;
  }

  function finish() {
    if (S.phase !== 'running') return;
    if (S.player) S.player.pause();
    var run = S.run;
    var previous = readBest(S.level);
    var isBest = G.isNewBest(run.score, previous);
    if (isBest) lsSet(KEY.best + S.slug + S.level, run.score);
    clearTimers();
    S.waiting = false;
    S.active = null;
    S.end = {
      perfectRun: run.miss === 0,
      rank: G.rank(run),
      accuracy: G.accuracy(run),
      best: isBest ? run.score : previous,
      isBest: isBest,
      shareBefore: S.shareBefore,
      shareAfter: 0,
    };
    S.status = null;
    var ids = reviewIds();
    if (ids.length) startReview(ids);
    else showEnd();
  }

  function showEnd() {
    S.end.shareAfter = G.readableShare(S.song, Shared.knowledge());
    S.phase = 'ended';
    renderAll();
    renderEnd(true);
  }

  // ---- quick review: missed (or slow) words once more, Meaning style, 3 choices, no audio, no timer ----

  function reviewIds() {
    return S.wordOrder
      .filter(function (id) {
        var w = S.wordLog[id];
        return !w.got || w.slow;
      })
      .slice(0, 10);
  }

  function buildReviewQuestion() {
    var r = S.review;
    var piece = S.wordLog[r.ids[r.pos]].piece;
    r.choices = G.choicesFor(S.song, piece, 'rv:' + S.seed + ':' + piece.wordId, 3);
    r.picked = null;
    r.ok = false;
    r.correct = r.choices.findIndex(function (c) {
      return c.correct;
    });
  }

  function startReview(ids) {
    S.phase = 'review';
    S.review = { ids: ids, pos: 0, choices: [], picked: null, correct: 0, ok: false, timer: 0 };
    buildReviewQuestion();
    renderAll();
  }

  function reviewHtml() {
    var r = S.review;
    var piece = S.wordLog[r.ids[r.pos]].piece;
    return (
      '<div class="rev"><p class="revHead">Quick review <span>' + (r.pos + 1) + ' / ' + r.ids.length + '</span></p>' +
      '<p class="revClue">' + E(G.shortGloss(piece.gloss, 40)) + '</p></div>'
    );
  }

  function reviewAnswer(n) {
    var r = S.review;
    if (S.phase !== 'review' || !r || r.picked != null || !r.choices[n]) return;
    r.picked = n;
    r.ok = !!r.choices[n].correct;
    var w = S.wordLog[r.ids[r.pos]];
    if (r.ok) {
      w.reviewed = true;
      soundHit(1, false);
    } else {
      soundMiss();
    }
    renderChoices();
    r.timer = setTimeout(function () {
      if (S.review !== r) return;
      r.pos += 1;
      if (r.pos >= r.ids.length) {
        S.review = null;
        showEnd();
        return;
      }
      buildReviewQuestion();
      renderAll();
    }, r.ok ? 700 : 1300);
  }

  // ---- rendering: pieces and lines ----

  function wordHtml(piece) {
    return Shared.furiganaHtml(piece, S.furigana);
  }

  /** Choices always show furigana over kanji, whatever the Furigana toggle says. */
  function choiceHtml(c) {
    var furi = c.furigana;
    if ((!furi || !furi.length) && c.reading && G.scriptOf(c.surface) === 'kanji') furi = [{ text: c.surface, reading: c.reading }];
    return Shared.furiganaHtml({ surface: c.surface, furigana: furi }, true);
  }

  /** A piece with its tiny English gloss under it (a finished line); pieces without a gloss keep the same box. */
  function withGloss(inner, piece) {
    var gloss = (piece.kind === 'word' || piece.kind === 'grammar') && piece.gloss ? G.shortGloss(piece.gloss, 16) : '';
    return '<span class="pw"><span class="pt">' + inner + '</span><span class="pg' + (piece.kind === 'grammar' ? ' gram' : '') + '">' + (gloss ? E(gloss) : '&nbsp;') + '</span></span>';
  }

  /** Listen (with the video): the line's text stays hidden until all its gaps are answered. */
  function listenHidden(li, role) {
    return S.pmode === 'listen' && S.mode === 'video' && lineOpen(li) && (role === 'cur' || role === 'next');
  }

  function lineHtml(li, role) {
    var line = S.song.lines[li];
    if (!line) return '';
    var L = S.L[li];
    if (line.jp === false || !line.pieces || !line.pieces.length) return E(line.text);
    var map = {};
    if (L) {
      L.gaps.forEach(function (g) {
        map[g.pi] = g;
      });
    }
    if (!L) {
      var joined = line.pieces
        .map(function (p) {
          return p.surface;
        })
        .join('');
      if (joined !== line.text) return E(line.text);
    }
    var activeGap = role === 'cur' && S.phase === 'running' && S.active && S.active.li === li ? S.active.gap : null;
    var open = !!L && lineOpen(li);
    var complete = !!L && !open && role !== 'next';
    var hide = listenHidden(li, role);
    return line.pieces
      .map(function (p, pi) {
        var g = map[pi];
        var inner;
        if (g && g.status) {
          inner = '<span class="gap done ' + g.status + (g.status === 'miss' && S.autoLine === li ? ' hl' : '') + '" data-gap="' + li + ':' + pi + '">' + wordHtml(p) + '</span>';
        } else if (g && role !== 'prev') {
          var clue = S.pmode === 'meaning' && role === 'cur' && p.gloss ? '<span class="clue">' + E(G.shortGloss(p.gloss, 18)) + '</span>' : '';
          inner =
            '<span class="gap open' + (g === activeGap ? ' active' : '') + (hide ? ' bar' : '') + '" style="--n:' + glyphs(p.surface) + '" role="img" aria-label="blank">' + clue + '</span>';
        } else if (hide) {
          // Listen: a soft bar per word; grammar and punctuation stay faintly there so the rhythm shows
          inner =
            p.kind === 'word' && p.wordId != null
              ? '<span class="soft" style="--n:' + glyphs(p.surface) + '" aria-hidden="true"></span>'
              : '<span class="faint" style="--n:' + glyphs(p.surface) + '" aria-hidden="true">•</span>';
        } else {
          inner = wordHtml(p);
        }
        return complete ? withGloss(inner, p) : inner;
      })
      .join('');
  }

  var lastLyrHtml = '';
  function sweepPercent() {
    if (reduced() || S.phase !== 'running' || S.mode !== 'video' || !S.player || S.cur < 0 || (S.waiting && !S.replaying) || S.countdown > 0) return 100;
    var line = S.song.lines[S.cur];
    var end = G.lineEnd(S.song, S.cur);
    if (!line || typeof line.t !== 'number' || end == null || !(end > line.t)) return 100;
    var lyric = SP.lyricTime(S.player.time(), SP.offset(S.slug));
    return Math.max(0, Math.min(1, (lyric - line.t) / (end - line.t))) * 100;
  }

  /** The bright layer (#curOver) is clipped to the sung part: line fragments are filled one after the other. */
  function applySweep() {
    var over = $('curOver');
    var base = $('curText');
    if (!over || !base) return;
    var p = sweepPercent();
    if (p >= 99.9) {
      over.style.clipPath = 'none';
      return;
    }
    var box = over.parentNode.getBoundingClientRect();
    var rects = base.getClientRects();
    var total = 0;
    var n;
    for (n = 0; n < rects.length; n++) total += rects[n].width > 1 ? rects[n].width : 0;
    var target = (total * p) / 100;
    var acc = 0;
    var d = '';
    for (n = 0; n < rects.length; n++) {
      var r = rects[n];
      if (r.width <= 1) continue;
      var f = Math.max(0, Math.min(r.width, target - acc));
      acc += r.width;
      if (f > 0) {
        d += 'M' + (r.left - box.left).toFixed(1) + ' ' + (r.top - box.top - r.height * 0.6).toFixed(1) + 'h' + f.toFixed(1) + 'v' + (r.height * 1.8).toFixed(1) + 'h-' + f.toFixed(1) + 'z';
      }
    }
    over.style.clipPath = d ? "path('" + d + "')" : 'inset(0 100% 0 0)';
  }

  function sweepLoop() {
    requestAnimationFrame(sweepLoop);
    if (S.phase === 'running' && S.mode === 'video' && !reduced()) applySweep();
  }

  function idleHtml() {
    var html = '<div class="idle">';
    if (S.song) {
      html += '<p class="idleTitle">' + E(S.song.title || S.slug) + '</p>';
      html += '<p class="idleNote">' + (S.total ? S.total + (S.total === 1 ? ' gap' : ' gaps') + ' · ' + E(MODE_NOTE[S.pmode]) : 'No gaps in this song') + '</p>';
    }
    html += '<button type="button" class="btn primary huge" id="start2"' + (canStart() ? '' : ' disabled') + '>Start</button>';
    var hint = '';
    if (S.song && S.total > 0 && !canStart()) hint = S.mode === 'video' ? 'Loading the video' : '';
    html += '<p class="idleHint">' + (hint || 'Enter') + '</p>';
    html += '</div>';
    return html;
  }

  function renderLyrics() {
    var cur = S.cur;
    var n = S.song ? S.song.lines.length : 0;
    var html;
    if (S.phase === 'idle') {
      html = idleHtml();
    } else if (S.phase === 'review' && S.review) {
      html = reviewHtml();
    } else {
      var prev = cur > 0 ? cur - 1 : -1;
      var next = cur + 1 < n ? cur + 1 : -1;
      if (cur < 0 && n) next = 0;
      var complete = cur >= 0 && !!S.L[cur] && !lineOpen(cur);
      var plain = complete || (cur >= 0 && !!S.L[cur] && listenHidden(cur, 'cur'));
      html = '<p class="line prev" lang="ja">' + (prev >= 0 ? lineHtml(prev, 'prev') : '') + '</p>';
      html += '<div class="line cur" id="curLine" lang="ja"><span class="flash" aria-hidden="true"></span>';
      if (cur >= 0) {
        var inner = lineHtml(cur, 'cur');
        html += '<span class="swWrap"><span class="swBase' + (plain ? ' full' : '') + '" id="curText">' + inner + '</span>';
        if (!plain) html += '<span class="swOver" id="curOver" aria-hidden="true">' + inner + '</span>';
        html += '</span>';
      } else html += '<span class="dots" aria-hidden="true">…</span>';
      html += '</div>';
      html += '<p class="line next" lang="ja">' + (next >= 0 ? lineHtml(next, 'next') : '') + '</p>';
    }
    var host = $('lyr');
    if (html !== lastLyrHtml) {
      host.innerHTML = html;
      lastLyrHtml = html;
    }
    applySweep();
    var st = S.status;
    $('status').textContent = st ? st.text : '';
  }

  var lastChoicesHtml = '';
  /** Under the lines: the buttons (with right / wrong for a moment), then the word card in their place, then the buttons again. */
  function renderChoices() {
    if (S.card && S.active && !S.reveal && choicesVisible()) {
      // the next gap is here: the card gives way to its buttons
      if (S.card.timer) clearTimeout(S.card.timer);
      S.card = null;
      if (S.resumeAfterCard) finishWait();
    }
    var src = null;
    if (S.phase === 'review' && S.review) src = S.review;
    else if (S.phase === 'running' && S.reveal) src = S.reveal;
    else if (S.phase === 'running' && choicesVisible()) src = { choices: S.active.choices };
    var html = '';
    if (src) {
      src.choices.forEach(function (c, k) {
        var cls = 'choice';
        if ((S.reveal && src === S.reveal) || (S.review && src === S.review && src.picked != null)) {
          if (k === src.picked) cls += src.ok ? ' right' : ' wrong';
          else if (k === src.correct && !src.ok) cls += ' lit';
          else cls += ' dim';
        }
        html +=
          '<button type="button" class="' + cls + '" data-choice="' + k + '" aria-keyshortcuts="' + (k + 1) + '"' + (S.reveal ? ' tabindex="-1"' : '') + '>' +
          '<span class="num">' + (k + 1) + '</span>' +
          '<span class="word" lang="ja">' + choiceHtml(c) + '</span></button>';
      });
      html = '<div class="grid' + (src.choices.length === 3 ? ' g3' : '') + '">' + html + '</div>';
    } else if (S.phase === 'running' && S.card) {
      var c2 = S.card;
      var p = c2.piece;
      html =
        '<div class="wcard ' + (c2.ok ? 'ok' : 'miss') + '" data-n="' + c2.n + '">' +
        '<div class="wcJp" lang="ja">' + Shared.furiganaHtml(p, true) + '</div>' +
        '<div class="wcMeta"><span class="wcRead" lang="ja">' + E(p.reading || '') + '</span>' +
        '<span class="wcGloss">' + E(G.shortGloss(p.gloss, 60)) + '</span>' +
        (c2.retry ? '<span class="wcTag">Back again</span>' : '') +
        '</div></div>';
    } else if (S.phase === 'running' && S.mode === 'text') {
      if (hasOpen(S.cur)) html += '<button type="button" class="btn big" id="skip">Skip line</button>';
      else html += '<button type="button" class="btn primary big" id="next">Next line</button>';
    }
    if (html !== lastChoicesHtml) {
      $('choices').innerHTML = html;
      lastChoicesHtml = html;
    }
  }

  function renderOverlays() {
    var cd = $('cdown');
    var showCd = S.phase === 'running' && S.countdown > 0;
    cd.hidden = !showCd;
    if (showCd) {
      cd.textContent = String(S.countdown);
      if (!reduced() && cd.animate) {
        cd.animate([{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.3 }, { transform: 'scale(0.92)', opacity: 0.85 }], {
          duration: 780,
          easing: 'ease-out',
        });
      }
    }
    $('paused').hidden = !(S.phase === 'running' && S.paused && !S.waiting && !(S.countdown > 0));
  }

  // ---- rendering: end screen ----

  function wordRowsHtml() {
    var know = Shared.knowledge();
    var ids = S.wordOrder.slice().sort(function (a, b) {
      return (S.wordLog[a].got ? 1 : 0) - (S.wordLog[b].got ? 1 : 0);
    });
    var html = '';
    ids.forEach(function (id) {
      var w = S.wordLog[id];
      var p = w.piece;
      var kept = S.kept[id] || know(p.wordId) !== 'new';
      html +=
        '<li class="wc ' + (w.got ? 'got' : 'lost') + '">' +
        '<span class="mark" role="img" aria-label="' + (w.got ? 'Got it' : 'Missed') + '"></span>' +
        '<span class="mw" lang="ja">' + Shared.furiganaHtml(p, true) + '</span>' +
        '<span class="mr" lang="ja">' + E(p.reading || '') + '</span>' +
        '<span class="mg">' + E(G.shortGloss(p.gloss, 40)) + (w.reviewed ? ' <span class="rvTick" role="img" aria-label="Right in the review">&#10003;</span>' : '') + '</span>' +
        '<button type="button" class="btn small" data-keep="' + E(p.wordId) + '"' + (kept ? ' disabled' : '') + '>' + (kept ? 'Kept' : 'Keep') + '</button></li>';
    });
    return html;
  }

  function anyKeepable() {
    var know = Shared.knowledge();
    return S.wordOrder.some(function (id) {
      return know(S.wordLog[id].piece.wordId) === 'new';
    });
  }

  /** `first`: the stamp, the score and the readable share count in; later renders (Keep) only update the list. */
  function renderEnd(first) {
    var e = S.end;
    var run = S.run;
    var phrase = e.perfectRun ? 'よくできました' : 'がんばりました';
    var en = e.perfectRun ? 'Well done' : 'Good effort';
    var half = Math.ceil(phrase.length / 2);
    var shareNow = G.readableShare(S.song, Shared.knowledge());
    var shareFrom = first ? e.shareBefore : e.shareAfter;
    var html = '<div class="end">';
    html += '<div class="endHero">';
    html += '<div class="seal' + (first ? '' : ' still') + '" role="img" aria-label="Stamp: ' + E(en) + '"><div class="sealIn" lang="ja"><span>' + E(phrase.slice(0, half)) + '</span><span>' + E(phrase.slice(half)) + '</span></div></div>';
    html += '<div class="rank r' + E(e.rank) + (first ? '' : ' still') + '"><span class="rankLetter">' + E(e.rank) + '</span></div>';
    html += '</div>';
    html += '<div class="endScore"><span id="endScore" class="endScoreN">' + (first ? '0' : E(run.score.toLocaleString('en-US'))) + '</span>';
    if (e.isBest) html += '<span class="newBest">New best</span>';
    else html += '<span class="bestOld">Best ' + E(e.best.toLocaleString('en-US')) + '</span>';
    html += '</div>';
    html += '<dl class="stats">';
    html += '<div><dt>Max combo</dt><dd>x' + E(run.maxCombo) + '</dd></div>';
    html += '<div><dt>Accuracy</dt><dd>' + E(e.accuracy) + '%</dd></div>';
    html += '<div><dt>Readable</dt><dd><span id="shareFrom">' + E(e.shareBefore) + '%</span><span class="arrow" aria-hidden="true"> → </span><span id="shareTo">' + E(shareFrom) + '%</span></dd></div>';
    html += '</dl>';
    html += '<p class="counts"><span class="cPerfect">Perfect ' + run.perfect + '</span><span class="cGreat">Great ' + run.great + '</span><span class="cGood">Good ' + run.good + '</span><span class="cMiss">Miss ' + run.miss + '</span></p>';
    html += '<button type="button" class="btn primary huge" id="again">Again</button>';
    if (S.wordOrder.length) {
      html += '<div class="wordsHead"><h2 class="h2">Words from this song</h2>';
      html += '<button type="button" class="btn small" id="keepAll"' + (anyKeepable() ? '' : ' disabled') + '>Keep all</button></div>';
      html += '<ul class="words">' + wordRowsHtml() + '</ul>';
    }
    html += '</div>';
    var host = $('end');
    var scroll = host.scrollTop;
    host.innerHTML = html;
    host.scrollTop = scroll;
    if (first) {
      countTo($('endScore'), 0, run.score, 1000);
      countTo($('shareTo'), e.shareBefore, shareNow, 1100, '%');
      e.shareAfter = shareNow;
    } else {
      var from = e.shareAfter;
      e.shareAfter = shareNow;
      if (from !== shareNow) countTo($('shareTo'), from, shareNow, 700, '%');
      else $('shareTo').textContent = shareNow + '%';
    }
  }

  var countRaf = {};
  function countTo(el, from, to, ms, suffix) {
    if (!el) return;
    var sfx = suffix || '';
    var key = el.id;
    cancelAnimationFrame(countRaf[key] || 0);
    function paint(v) {
      el.textContent = (sfx ? String(v) : v.toLocaleString('en-US')) + sfx;
    }
    if (reduced() || from === to) {
      paint(to);
      return;
    }
    paint(from);
    var t0 = performance.now();
    function step(now) {
      var k = Math.min(1, (now - t0) / ms);
      var eased = 1 - Math.pow(1 - k, 3);
      paint(Math.round(from + (to - from) * eased));
      if (k < 1) countRaf[key] = requestAnimationFrame(step);
    }
    countRaf[key] = requestAnimationFrame(step);
  }

  // ---- rendering: hud, controls, all ----

  var shownScore = 0;
  var scoreRaf = 0;
  function paintScore() {
    $('score').textContent = shownScore.toLocaleString('en-US');
  }
  function setScore(target, instant) {
    cancelAnimationFrame(scoreRaf);
    if (instant || reduced() || target === shownScore) {
      shownScore = target;
      paintScore();
      return;
    }
    var from = shownScore;
    var t0 = performance.now();
    function step(now) {
      var k = Math.min(1, (now - t0) / 350);
      shownScore = Math.round(from + (target - from) * k);
      paintScore();
      if (k < 1) scoreRaf = requestAnimationFrame(step);
    }
    scoreRaf = requestAnimationFrame(step);
  }

  var lastCombo = 0;
  function renderHud() {
    var run = S.run;
    var fever = S.phase === 'running' && run.combo >= G.FEVER_AT;
    $('stage').classList.toggle('fever', fever);
    $('stage').setAttribute('data-phase', S.phase);
    $('comboN').textContent = 'x' + run.combo;
    $('comboLine').style.visibility = run.combo > 0 && S.phase === 'running' ? 'visible' : 'hidden';
    $('feverTag').hidden = !fever;
    $('feverTag').textContent = 'Fever x' + G.multiplier(run.combo);
    setScore(run.score, false);
    if (run.combo > lastCombo && !reduced() && $('comboN').animate) {
      $('comboN').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' });
    }
    lastCombo = run.combo;
  }

  function setPressed(id, on) {
    $(id).setAttribute('aria-checked', on ? 'true' : 'false');
  }

  function renderControls() {
    setPressed('wait', S.wait);
    setPressed('furi', S.furigana);
    setPressed('sound', S.sound);
    Array.prototype.forEach.call(document.querySelectorAll('[data-level]'), function (b) {
      b.setAttribute('aria-checked', b.getAttribute('data-level') === S.level ? 'true' : 'false');
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pmode]'), function (b) {
      b.setAttribute('aria-checked', b.getAttribute('data-pmode') === S.pmode ? 'true' : 'false');
    });
    var start = $('start');
    start.textContent = S.phase === 'running' ? 'Restart' : 'Start';
    start.disabled = !canStart();
    start.classList.toggle('primary', S.phase !== 'ended');
  }

  function renderAll() {
    renderControls();
    renderHud();
    var ended = S.phase === 'ended';
    $('end').hidden = !ended;
    var rb = $('replay');
    rb.hidden = !(S.phase === 'running' && S.mode === 'video' && S.cur >= 0 && !(S.countdown > 0));
    rb.disabled = S.replaying;
    if (!ended) {
      renderLyrics();
      renderChoices();
    }
    renderOverlays();
    runFx();
  }

  // ---- juice ----

  function stageBox() {
    return $('stage').getBoundingClientRect();
  }

  /** The judgement, big, centred over the stage: pops in, floats up, fades (600 ms). */
  function popJudge(kind, text) {
    var el = document.createElement('div');
    el.className = 'judge ' + kind;
    el.textContent = text;
    $('fx').appendChild(el);
    if (reduced() || !el.animate) {
      setTimeout(function () {
        el.remove();
      }, 700);
      return;
    }
    var anim = el.animate(
      [
        { transform: 'translate(-50%,-50%) scale(0.4)', opacity: 0, offset: 0 },
        { transform: 'translate(-50%,-50%) scale(1.22)', opacity: 1, offset: 0.22 },
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.5 },
        { transform: 'translate(-50%,-150%) scale(1)', opacity: 0, offset: 1 },
      ],
      { duration: 600, easing: 'ease-out' },
    );
    anim.onfinish = function () {
      el.remove();
    };
  }

  /** The chosen word flies from its button into the gap (300 ms). */
  function flyWord(from, gapEl) {
    if (!from || !gapEl || !gapEl.animate) return;
    var to = gapEl.getBoundingClientRect();
    var fly = document.createElement('div');
    fly.className = 'flyer';
    fly.setAttribute('lang', 'ja');
    fly.innerHTML = from.html;
    fly.style.left = from.left + 'px';
    fly.style.top = from.top + 'px';
    fly.style.width = from.width + 'px';
    fly.style.height = from.height + 'px';
    document.body.appendChild(fly);
    var twins = document.querySelectorAll('#lyr [data-gap="' + gapEl.getAttribute('data-gap') + '"]');
    Array.prototype.forEach.call(twins, function (t) {
      t.classList.add('landing');
    });
    var dx = to.left + to.width / 2 - (from.left + from.width / 2);
    var dy = to.top + to.height / 2 - (from.top + from.height / 2);
    var sc = Math.max(1, (parseFloat(window.getComputedStyle(gapEl).fontSize) || 24) / 24);
    var anim = fly.animate(
      [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sc + ')', opacity: 1 },
      ],
      { duration: 300, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' },
    );
    anim.onfinish = function () {
      fly.remove();
      Array.prototype.forEach.call(twins, function (t) {
        t.classList.remove('landing');
      });
      if (gapEl.animate) gapEl.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 200, easing: 'ease-out' });
    };
  }

  function runFx() {
    var list = S.pendingFx;
    S.pendingFx = [];
    if (!list.length) return;
    var motion = !reduced();
    list.forEach(function (fx) {
      if (fx.type === 'clear') {
        var flash = document.querySelector('#curLine .flash');
        if (motion && flash && flash.animate) flash.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' });
        return;
      }
      if (fx.type === 'hit') popJudge(fx.judgement, G.JUDGE_NAMES[fx.judgement]);
      else popJudge('miss', 'Miss');
      if (!motion || (fx.type !== 'hit' && fx.type !== 'miss')) return;
      var all = document.querySelectorAll('#lyr [data-gap="' + fx.li + ':' + fx.pi + '"]');
      var el = all[0];
      if (!el || !el.animate) return;
      if (fx.type === 'hit') {
        flyWord(fx.from, el);
        var box = stageBox();
        var r = el.getBoundingClientRect();
        burst(r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top);
      } else {
        el.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 320 });
      }
    });
  }

  function burst(x, y) {
    var count = 12;
    for (var k = 0; k < count; k++) {
      var dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.left = x - 3 + 'px';
      dot.style.top = y - 3 + 'px';
      $('fx').appendChild(dot);
      var angle = (k / count) * Math.PI * 2 + Math.random() * 0.5;
      var dist = 40 + Math.random() * 46;
      var anim = dot.animate(
        [
          { transform: 'translate(0,0) scale(1)', opacity: 1 },
          { transform: 'translate(' + Math.cos(angle) * dist + 'px,' + Math.sin(angle) * dist + 'px) scale(0.4)', opacity: 0 },
        ],
        { duration: 520, easing: 'cubic-bezier(.2,.7,.3,1)' },
      );
      anim.onfinish = (function (d) {
        return function () {
          d.remove();
        };
      })(dot);
    }
  }

  // ---- media: video, link, text mode ----

  function mountPart(host, part) {
    if (!part) return;
    if (part.nodeType) host.appendChild(part);
    else host.appendChild(document.createTextNode(String(part)));
  }

  function destroyPlayer() {
    S.mediaToken += 1;
    if (S.unsub) S.unsub();
    S.unsub = null;
    if (S.player) {
      try {
        S.player.destroy();
      } catch (e) {
        /* already gone */
      }
    }
    S.player = null;
    S.playerReady = false;
  }

  function quietBox(box, text, withLink) {
    box.innerHTML = '';
    $('offset').innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'quiet';
    if (text) {
      var p = document.createElement('p');
      p.textContent = text;
      wrap.appendChild(p);
    }
    if (withLink && SP && SP.linkField) {
      mountPart(
        wrap,
        SP.linkField(S.slug, function () {
          if (S.phase !== 'idle') stopGame();
          setupMedia();
        }),
      );
    }
    box.appendChild(wrap);
  }

  function onPlayerState(token, state) {
    if (token !== S.mediaToken) return;
    if (state === 0 && S.phase === 'running') {
      finish();
      return;
    }
    if (S.phase !== 'running') return;
    if (state === 2 && !S.waiting && !S.replaying && !(S.countdown > 0)) {
      S.paused = true;
      renderOverlays();
    } else if (state === 1 && S.paused) {
      S.paused = false;
      renderOverlays();
    }
  }

  function setupMedia() {
    destroyPlayer();
    var box = $('videoBox');
    var offsetHost = $('offset');
    box.innerHTML = '';
    offsetHost.innerHTML = '';
    S.mode = 'text';
    if (!SP) {
      quietBox(box, 'Text mode', false);
      renderAll();
      return;
    }
    if (!SP.available()) {
      quietBox(box, '', false);
      mountPart(box.firstChild, SP.notServedNote());
      renderAll();
      return;
    }
    var id = SP.videoFor(S.slug);
    if (!id) {
      quietBox(box, 'Text mode', true);
      renderAll();
      return;
    }
    S.mode = 'video';
    var token = S.mediaToken;
    var holder = document.createElement('div');
    holder.className = 'videoHost';
    box.appendChild(holder);
    SP.mount(holder, id, {
      onState: function (state) {
        onPlayerState(token, state);
      },
      onError: function (code) {
        if (token !== S.mediaToken) return;
        destroyPlayer();
        if (S.phase === 'running') stopGame();
        quietBox(box, code === 'no-embed' ? 'This video cannot be embedded.' : 'The video did not load.', true);
        S.mode = 'text';
        renderAll();
      },
    }).then(function (player) {
      if (token !== S.mediaToken) {
        player.destroy();
        return;
      }
      S.player = player;
      S.unsub = player.onTime(onTick);
      S.playerReady = true;
      syncVolume();
      renderAll();
    }).catch(function () {
      if (token !== S.mediaToken) return;
      destroyPlayer();
      quietBox(box, 'The video did not load.', true);
      S.mode = 'text';
      renderAll();
    });
    mountPart(
      offsetHost,
      SP.offsetControls(
        S.slug,
        function () {
          return S.player;
        },
        function () {
          return S.song;
        },
        function () {
          return S.cur;
        },
      ),
    );
    var details = document.createElement('details');
    details.className = 'linkMore';
    var summary = document.createElement('summary');
    summary.textContent = 'Video link';
    details.appendChild(summary);
    mountPart(
      details,
      SP.linkField(S.slug, function () {
        if (S.phase !== 'idle') stopGame();
        setupMedia();
      }),
    );
    offsetHost.appendChild(details);
    renderAll();
  }

  // ---- loading a song ----

  function loadSongBySlug(slug) {
    stopPlayerOnly();
    S.slug = slug;
    lsSet(KEY.song, slug);
    return Shared.loadSong(slug).then(
      function (song) {
        if (S.slug !== slug) return;
        S.song = song;
        S.phase = 'idle';
        prepare(1);
        setScore(0, true);
        setupMedia();
      },
      function (err) {
        $('lyr').innerHTML = '<p class="status miss">' + E(err && err.message ? err.message : 'Could not load the song') + '</p>';
        lastLyrHtml = '';
      },
    );
  }

  function stopPlayerOnly() {
    if (S.player && S.phase === 'running') S.player.pause();
    S.phase = 'idle';
    clearTimers();
  }

  // ---- shell ----

  function shell() {
    $('app').innerHTML =
      '<header class="bar">' +
      '<label class="field"><span>Song</span><select id="song"></select></label>' +
      '<div class="grp"><span class="lab">Level</span><div class="seg" role="radiogroup" aria-label="Level">' +
      '<button type="button" role="radio" data-level="one" aria-keyshortcuts="L">One</button>' +
      '<button type="button" role="radio" data-level="all" aria-keyshortcuts="L">All</button></div></div>' +
      '<div class="grp"><span class="lab">Mode</span><div class="seg" role="radiogroup" aria-label="Mode">' +
      '<button type="button" role="radio" data-pmode="read" aria-keyshortcuts="M">Read</button>' +
      '<button type="button" role="radio" data-pmode="meaning" aria-keyshortcuts="M">Meaning</button>' +
      '<button type="button" role="radio" data-pmode="listen" aria-keyshortcuts="M">Listen</button></div></div>' +
      '<div class="grp">' +
      '<button type="button" class="tog" id="wait" role="switch" aria-keyshortcuts="W"><span class="box"></span>Wait for me</button>' +
      '<button type="button" class="tog" id="furi" role="switch" aria-keyshortcuts="F"><span class="box"></span>Furigana</button>' +
      '<button type="button" class="tog" id="sound" role="switch" aria-keyshortcuts="S"><span class="box"></span>Sound effects</button>' +
      '<label class="vol"><span>Video volume</span><input type="range" id="vol" min="0" max="100" step="1" aria-label="Video volume"></label></div>' +
      '<button type="button" class="btn primary" id="start" aria-keyshortcuts="Enter">Start</button>' +
      '<button type="button" class="link" id="reset">Reset</button>' +
      '<details class="keys"><summary>Keys</summary><p>1–4 answer · R replay · Space pause · Enter start, next or skip the card · → next line · ↓ skip line · M mode · W wait · F furigana · L level · S sound effects</p></details>' +
      '</header>' +
      '<div class="cols">' +
      '<section class="left"><div class="videoWrap"><div id="videoBox" class="videoBox"></div><div id="cdown" class="cdown" hidden aria-live="assertive"></div></div><div id="offset" class="offsetBox"></div></section>' +
      '<section class="stage" id="stage" data-phase="idle">' +
      '<div class="hud"><div class="hudL"><span id="feverTag" class="feverTag" hidden>Fever</span></div>' +
      '<div class="hudR"><div class="score" id="score">0</div><div class="comboLine" id="comboLine"><span id="comboN" class="comboN">x0</span> combo</div></div></div>' +
      '<div class="mid"><div class="lyr" id="lyr"></div><div class="under" id="choices"></div>' +
      '<button type="button" class="btn big replay" id="replay" hidden aria-keyshortcuts="R">Replay line <kbd>R</kbd></button></div>' +
      '<div class="endHost" id="end" hidden></div>' +
      '<div class="fx" id="fx" aria-hidden="true"></div>' +
      '<div class="ov pausedOv" id="paused" hidden><span class="pausedWord">Paused</span><span class="pausedHint">Space</span></div>' +
      '<p class="sr" id="status" role="status"></p>' +
      '</section></div>';
  }

  function toggle(name) {
    if (name === 'wait') {
      S.wait = !S.wait;
      lsSet(KEY.wait, S.wait ? '1' : '0');
      if (!waitOn() && S.waiting && S.phase === 'running' && !S.replaying) {
        leaveLine(S.cur);
        S.active = null;
        if (S.card && S.card.timer) clearTimeout(S.card.timer);
        S.card = null;
        resume();
      }
    } else if (name === 'furi') {
      S.furigana = !S.furigana;
      lsSet(KEY.furigana, S.furigana ? '1' : '0');
    } else if (name === 'sound') {
      S.sound = !S.sound;
      lsSet(KEY.sound, S.sound ? '1' : '0');
      audioWake();
      if (S.sound) {
        soundTick(true);
        soundHit(1, false);
      }
    }
    renderAll();
  }

  function setLevel(level) {
    if (level === S.level) return;
    S.level = level;
    lsSet(KEY.level, level);
    stopGame();
  }

  function setPmode(mode) {
    if (MODES.indexOf(mode) < 0 || mode === S.pmode) return;
    S.pmode = mode;
    lsSet(KEY.pmode, mode);
    renderAll();
  }

  function resetTaps() {
    if (!window.confirm('Clear every word you kept here and in the other prototypes?')) return;
    Shared.reset();
    stopGame();
  }

  function keepAll() {
    var know = Shared.knowledge();
    S.wordOrder.forEach(function (id) {
      var p = S.wordLog[id].piece;
      if (know(p.wordId) === 'new') {
        Shared.setTap(p.wordId, 'learning');
        S.kept[id] = true;
      }
    });
    renderEnd(false);
  }

  function bind() {
    $('song').addEventListener('change', function (e) {
      loadSongBySlug(e.target.value);
    });
    $('app').addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      var mouse = e.detail > 0;
      if (t.hasAttribute('data-choice')) answer(Number(t.getAttribute('data-choice')));
      else if (t.hasAttribute('data-level')) setLevel(t.getAttribute('data-level'));
      else if (t.hasAttribute('data-pmode')) setPmode(t.getAttribute('data-pmode'));
      else if (t.id === 'wait' || t.id === 'furi' || t.id === 'sound') toggle(t.id);
      else if (t.id === 'start' || t.id === 'start2' || t.id === 'again') {
        start();
        if (mouse) t.blur();
      } else if (t.id === 'reset') resetTaps();
      else if (t.id === 'replay') {
        replay();
        if (mouse) t.blur();
      }
      else if (t.id === 'next') nextLine();
      else if (t.id === 'skip') skipLine();
      else if (t.id === 'keepAll') keepAll();
      else if (t.hasAttribute('data-keep')) {
        var id = t.getAttribute('data-keep');
        Shared.setTap(Number(id), 'learning');
        S.kept[id] = true;
        renderEnd(false);
      }
    });
    document.addEventListener('keydown', onKey);
    // Chrome starts an AudioContext only after a gesture: wake it on the first click or key, anywhere
    ['pointerdown', 'keydown'].forEach(function (name) {
      document.addEventListener(name, audioWake, true);
    });
    $('app').addEventListener('input', function (e) {
      if (e.target.id !== 'vol') return;
      var v = Number(e.target.value);
      if (S.player && S.player.setVolume) S.player.setVolume(v);
      if (v > 0) lsSet(KEY.volume, v);
    });
    $('app').addEventListener('change', function (e) {
      if (e.target.id === 'vol') e.target.blur();
    });
  }

  /** The saved volume (songsproto.v1.volume), 20 when there is none; never the YouTube default of 100. */
  function savedVolume() {
    var saved = parseInt(lsGet(KEY.volume), 10);
    return saved > 0 && saved <= 100 ? saved : 20;
  }

  /** The slider shows the saved volume, even before the player exists; with a player it is applied to it too. */
  function syncVolume() {
    var v = savedVolume();
    var el = $('vol');
    if (el) el.value = String(v);
    if (S.player && S.player.setVolume) S.player.setVolume(v);
  }

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    var key = e.key;
    var big = e.target && e.target.id;
    var onOtherButton =
      (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') &&
      !(e.target.classList && e.target.classList.contains('choice')) &&
      big !== 'start' && big !== 'start2' && big !== 'next' && big !== 'skip' && big !== 'again';
    if (key.length === 1 && key >= '1' && key <= '4') {
      if (S.phase === 'review') reviewAnswer(Number(key) - 1);
      else if (S.active && !S.reveal && choicesVisible()) answer(Number(key) - 1);
      else if (S.card) dismissCard();
      e.preventDefault();
    } else if (key === ' ') {
      if (onOtherButton) return;
      e.preventDefault();
      if (S.card && S.phase === 'running') {
        dismissCard();
        return;
      }
      if (S.phase === 'running' && S.mode === 'video' && S.player && !S.waiting && !S.replaying && !(S.countdown > 0)) {
        if (S.player.isPlaying()) S.player.pause();
        else S.player.play();
      }
    } else if (key === 'Enter') {
      if (onOtherButton) return;
      e.preventDefault();
      if (S.phase === 'review') return;
      if (S.card && S.phase === 'running') dismissCard();
      else if (S.phase !== 'running') start();
      else if (S.mode === 'text') nextLine();
    } else if (key === 'ArrowRight') {
      if (S.mode === 'text' && S.phase === 'running') {
        e.preventDefault();
        nextLine();
      }
    } else if (key === 'ArrowDown') {
      if (S.mode === 'text' && S.phase === 'running') {
        e.preventDefault();
        skipLine();
      }
    } else if (key === 'w' || key === 'W') toggle('wait');
    else if (key === 'f' || key === 'F') toggle('furi');
    else if (key === 's' || key === 'S') toggle('sound');
    else if (key === 'l' || key === 'L') setLevel(S.level === 'one' ? 'all' : 'one');
    else if (key === 'r' || key === 'R') replay();
    else if (key === 'm' || key === 'M') setPmode(MODES[(MODES.indexOf(S.pmode) + 1) % MODES.length]);
  }

  function init() {
    Shared.injectBaseCss();
    shell();
    bind();
    requestAnimationFrame(sweepLoop);
    syncVolume();
    Shared.loadList().then(
      function (list) {
        S.list = list || [];
        var select = $('song');
        if (!S.list.length) {
          select.innerHTML = '<option>No songs</option>';
          $('lyr').innerHTML = '<p class="status">No songs found</p>';
          renderControls();
          return;
        }
        select.innerHTML = S.list
          .map(function (s) {
            return '<option value="' + E(s.slug) + '">' + E(s.title) + '</option>';
          })
          .join('');
        var saved = lsGet(KEY.song);
        var slug = S.list.some(function (s) {
          return s.slug === saved;
        })
          ? saved
          : S.list[0].slug;
        select.value = slug;
        loadSongBySlug(slug);
      },
      function (err) {
        $('lyr').innerHTML = '<p class="status miss">' + E(err && err.message ? err.message : 'Could not load the songs') + '</p>';
      },
    );
    renderControls();
  }

  init();
})();
