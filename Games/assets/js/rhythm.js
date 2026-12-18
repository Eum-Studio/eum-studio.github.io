/* ==========================================================================
   하루이음 — assets/js/rhythm.js
   동적 게임 ⑬ 네 줄 리듬 (리듬 탭 아케이드)
   --------------------------------------------------------------------------
   * 네 개의 세로 줄 위로 음표가 박자에 맞춰 하나씩(가끔 둘씩) 내려옵니다.
     음표가 아래 판정선에 닿는 순간 그 줄을 탭하면 PERFECT/GOOD으로 처리되고,
     판정선을 지나쳐 버리면 MISS가 됩니다. MISS 세 번이면 한 판이 끝나고,
     점수가 기록(클수록 좋음)입니다. 시간이 갈수록 박자가 빨라집니다.
   * 조작: 화면 탭(줄 위치) · 1~4 · D F J K
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("rhythmStage");
  if (!board) return;

  var view = new HKX.Stage("rhythmCanvas");
  var overlay = document.getElementById("rhythmOverlay");
  var startBtn = document.getElementById("rhythmStart");
  var stopBtn = document.getElementById("rhythmStop");
  var hudScore = document.getElementById("rhythmScore");
  var hudCombo = document.getElementById("rhythmCombo");

  var LANES = 4;
  var LIVES = 3;
  var LANE_COLORS = [
    { fill: "#34e7d4", hi: "#c9fdf7", glow: "rgba(52,231,212," },
    { fill: "#8b9cff", hi: "#e0e6ff", glow: "rgba(139,156,255," },
    { fill: "#ffd166", hi: "#fff3cc", glow: "rgba(255,209,102," },
    { fill: "#ff86b3", hi: "#ffe1ed", glow: "rgba(255,134,179," }
  ];

  var BOKEH = (function () {
    var a = [];
    for (var i = 0; i < 22; i++) {
      a.push({
        x: Math.random(), y: Math.random(),
        r: 4 + Math.random() * 16,
        a: 0.03 + Math.random() * 0.05,
        p: Math.random() * 6.28,
        hue: Math.floor(Math.random() * LANES)
      });
    }
    return a;
  })();

  var S = {
    phase: "idle",   /* idle → running → over */
    elapsed: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    perfects: 0,
    goods: 0,
    misses: 0,
    notes: [],
    bursts: [],
    laneFlash: [0, 0, 0, 0],
    feedback: null,
    nextBeatAt: 0,
    lastLane: -1,
    hitPop: 0,
    shake: 0,
    lineY: 0,
    laneW: 0,
    noteW: 0,
    noteH: 0,
    goodWin: 0,
    perfectWin: 0
  };
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    S.lineY = h * 0.80;
    S.laneW = w / LANES;
    S.noteH = HKX.clamp(h * 0.046, 14, 26);
    S.noteW = Math.min(S.laneW * 0.62, S.noteH * 3.4);
    S.goodWin = Math.max(24, h * 0.085);
    S.perfectWin = Math.max(10, h * 0.036);
  }

  function bpmAt(t) {
    return Math.min(160, 104 + Math.floor(t / 10) * 4);
  }

  function beatSec() {
    return 60 / bpmAt(S.elapsed);
  }

  function noteSpeed() {
    return S.lineY / (beatSec() * 4);
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud() {
    if (hudScore) hudScore.textContent = S.score + "점";
    if (hudCombo) hudCombo.textContent = String(S.combo);
    board.setAttribute("data-score", String(S.score));
    board.setAttribute("data-combo", String(S.combo));
    board.setAttribute("data-misses", String(S.misses));
    board.setAttribute("data-hits", String(S.hits));
  }

  /* ------------------------------------------------------------------ 음표 */
  function addNote(lane) {
    S.notes.push({ lane: lane, y: -S.noteH, hit: false, missed: false, fade: 1 });
  }

  function pickLane() {
    var lane = Math.floor(Math.random() * LANES);
    if (lane === S.lastLane && Math.random() < 0.65) {
      lane = (lane + 1 + Math.floor(Math.random() * (LANES - 1))) % LANES;
    }
    return lane;
  }

  function spawnBeat() {
    /* 18초 뒤부터 가끔 쉬어 가는 한 박자 */
    if (S.elapsed > 18 && Math.random() < 0.10) return;
    var lane = pickLane();
    addNote(lane);
    /* 14초 뒤부터 가끔 두 줄 동시에 음표가 내려온다 */
    if (S.elapsed > 14 && Math.random() < 0.22) {
      var lane2 = (lane + 1 + Math.floor(Math.random() * (LANES - 1))) % LANES;
      addNote(lane2);
    }
    S.lastLane = lane;
  }

  /* ------------------------------------------------------------------ 시작 */
  function startRun() {
    metrics();
    S.elapsed = 0;
    S.score = 0;
    S.combo = 0;
    S.maxCombo = 0;
    S.hits = 0;
    S.perfects = 0;
    S.goods = 0;
    S.misses = 0;
    S.notes = [];
    S.bursts = [];
    S.laneFlash = [0, 0, 0, 0];
    S.feedback = null;
    S.lastLane = -1;
    S.hitPop = 0;
    S.shake = 0;
    spawnBeat();
    S.nextBeatAt = beatSec();
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "rhythm" });
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function gradeOf(n) {
    if (n >= 4500) return "S";
    if (n >= 2800) return "A";
    if (n >= 1400) return "B";
    if (n >= 600) return "C";
    return "D";
  }

  function finishRun(missedOut) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (missedOut) S.shake = 1;
    setPhase("over");
    var n = S.score;
    var grade = gradeOf(n);
    var res = HKX.submit("rhythm", n, "max");
    HKX.finish({
      gameId: "rhythm",
      title: "점수 " + n + "점",
      emoji: "🎵 " + grade + " · " + n + "점",
      line: "점수 " + n + "점 · 최대 콤보 " + S.maxCombo + " · 등급 " + grade +
        (res.record && n > 0 ? " · 최고 기록 갱신!" : (res.best ? " · 최고 " + HKX.format("rhythm", res.best) : "")),
      share: HK.shareLine("네 줄 리듬", n + "점", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: missedOut ? "wrong" : (res.record ? "win" : "ok")
    });
    draw(HKX.now());
  }

  /* ------------------------------------------------------------------ 판정 */
  function tapLane(lane) {
    if (S.phase !== "running") return;
    S.laneFlash[lane] = 1;
    var best = null;
    var bestD = Infinity;
    for (var i = 0; i < S.notes.length; i++) {
      var n = S.notes[i];
      if (n.hit || n.missed || n.lane !== lane) continue;
      var d = Math.abs(n.y - S.lineY);
      if (d < bestD) { bestD = d; best = n; }
    }
    if (!best || bestD > S.goodWin) return;

    var perfect = bestD <= S.perfectWin;
    best.hit = true;
    S.hits += 1;
    if (perfect) S.perfects += 1; else S.goods += 1;
    S.combo += 1;
    if (S.combo > S.maxCombo) S.maxCombo = S.combo;
    var gain = (perfect ? 100 : 60) + (S.combo % 10 === 0 ? 50 : 0);
    S.score += gain;
    S.hitPop = 1;
    S.feedback = {
      text: perfect ? "PERFECT" : "GOOD",
      color: perfect ? "#7cf7d8" : "#ffd166",
      life: 0.7, max: 0.7
    };
    S.bursts.push({ lane: lane, age: 0, life: 0.42, color: LANE_COLORS[lane].fill });
    HK.sound.play(perfect ? "ok" : "tap");
    updateHud();
  }

  /* ------------------------------------------------------------------ 진행 */
  function step(dt) {
    S.elapsed += dt;
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 3.5);
    if (S.hitPop > 0) S.hitPop = Math.max(0, S.hitPop - dt * 5);
    for (var f = 0; f < LANES; f++) {
      if (S.laneFlash[f] > 0) S.laneFlash[f] = Math.max(0, S.laneFlash[f] - dt * 5);
    }

    var speed = noteSpeed();
    var guard = 0;
    while (S.elapsed >= S.nextBeatAt && guard < 4) {
      spawnBeat();
      S.nextBeatAt += beatSec();
      guard++;
    }

    for (var i = S.notes.length - 1; i >= 0; i--) {
      var n = S.notes[i];
      if (n.hit) {
        n.fade -= dt * 5;
        if (n.fade <= 0) S.notes.splice(i, 1);
        continue;
      }
      if (n.missed) {
        n.y += speed * dt * 0.5;
        if (n.y > view.h + S.noteH) S.notes.splice(i, 1);
        continue;
      }
      n.y += speed * dt;
      if (n.y > S.lineY + S.goodWin) {
        n.missed = true;
        n.fade = 0.55;
        S.misses += 1;
        S.combo = 0;
        S.feedback = { text: "MISS", color: "#ff6b7f", life: 0.75, max: 0.75 };
        S.shake = 1;
        HK.sound.play("wrong");
        updateHud();
        if (S.misses >= LIVES) { finishRun(true); return; }
      }
    }

    for (var b = S.bursts.length - 1; b >= 0; b--) {
      S.bursts[b].age += dt;
      if (S.bursts[b].age >= S.bursts[b].life) S.bursts.splice(b, 1);
    }
    if (S.feedback) {
      S.feedback.life -= dt;
      if (S.feedback.life <= 0) S.feedback = null;
    }
  }

  /* ------------------------------------------------------------------ 그리기 */
  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;
    metrics();

    ctx.save();
    if (S.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 8 * S.shake, (Math.random() - 0.5) * 8 * S.shake);
    }

    /* 배경 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#130f30");
    bg.addColorStop(0.55, "#1e1650");
    bg.addColorStop(1, "#0a0d24");
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    /* 은은한 보케 */
    for (var bi = 0; bi < BOKEH.length; bi++) {
      var bk = BOKEH[bi];
      var yy = ((bk.y * h + Math.sin(t / 2600 + bk.p) * 16) + h) % h;
      ctx.beginPath();
      ctx.arc(bk.x * w, yy, bk.r, 0, Math.PI * 2);
      ctx.fillStyle = LANE_COLORS[bk.hue].fill;
      ctx.globalAlpha = bk.a;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 네 줄 바탕 */
    for (var li = 0; li < LANES; li++) {
      var lx = li * S.laneW;
      var col = LANE_COLORS[li];
      var colGrad = ctx.createLinearGradient(0, 0, 0, S.lineY);
      colGrad.addColorStop(0, col.glow + "0)");
      colGrad.addColorStop(1, col.glow + (0.05 + S.laneFlash[li] * 0.20).toFixed(3) + ")");
      ctx.fillStyle = colGrad;
      ctx.fillRect(lx + 2, 0, S.laneW - 4, S.lineY + 6);
      if (li > 0) {
        ctx.strokeStyle = "rgba(255,255,255,.07)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, S.lineY);
        ctx.stroke();
      }
      /* 줄이 눌렸을 때 판정선 위 반짝임 */
      if (S.laneFlash[li] > 0) {
        ctx.fillStyle = col.glow + (0.22 * S.laneFlash[li]).toFixed(3) + ")";
        ctx.fillRect(lx + 5, S.lineY - 5, S.laneW - 10, 10);
      }
    }

    /* 박자 펄스 */
    var beatPulse = 0;
    if (S.phase === "running") {
      var bp = (S.elapsed % beatSec()) / beatSec();
      beatPulse = Math.exp(-bp * 5);
    }

    /* 판정선 */
    ctx.save();
    ctx.shadowColor = "rgba(139,156,255,.9)";
    ctx.shadowBlur = 12 + beatPulse * 18;
    ctx.fillStyle = "rgba(255,255,255," + (0.72 + beatPulse * 0.28).toFixed(3) + ")";
    HKX.roundRect(ctx, w * 0.035, S.lineY - 2, w * 0.93, 4, 2);
    ctx.fill();
    ctx.restore();

    /* 줄마다 판정 자리 표시 */
    var pr = S.noteH * 0.62;
    for (var pi = 0; pi < LANES; pi++) {
      var pcx = pi * S.laneW + S.laneW / 2;
      ctx.beginPath();
      ctx.arc(pcx, S.lineY, pr + beatPulse * 2, 0, Math.PI * 2);
      ctx.strokeStyle = LANE_COLORS[pi].glow + (0.35 + S.laneFlash[pi] * 0.5).toFixed(3) + ")";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    /* 콤보 큰 숫자(배경 워터마크) */
    if (S.combo >= 2 && S.phase === "running") {
      ctx.save();
      ctx.globalAlpha = 0.20 + S.hitPop * 0.10;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.font = HKX.font(HKX.clamp(h * 0.16, 34, 84), 900);
      ctx.fillText(String(S.combo), w * 0.5, h * 0.30);
      ctx.font = HKX.font(HKX.clamp(h * 0.034, 10, 16), 800);
      ctx.fillText("COMBO", w * 0.5, h * 0.30 + HKX.clamp(h * 0.10, 22, 50));
      ctx.restore();
    }

    /* 음표 */
    for (var ni = 0; ni < S.notes.length; ni++) {
      var n = S.notes[ni];
      var ncx = n.lane * S.laneW + S.laneW / 2;
      var nc = LANE_COLORS[n.lane];
      if (n.y < -S.noteH * 2 || n.y > h + S.noteH * 2) continue;
      ctx.save();
      if (n.hit) {
        ctx.globalAlpha = Math.max(0, n.fade);
      } else if (n.missed) {
        ctx.globalAlpha = Math.max(0, Math.min(0.34, n.fade));
      }
      ctx.shadowColor = nc.fill;
      ctx.shadowBlur = n.hit ? 24 : 12;
      var ng = ctx.createLinearGradient(0, n.y - S.noteH / 2, 0, n.y + S.noteH / 2);
      ng.addColorStop(0, nc.hi);
      ng.addColorStop(0.5, n.missed ? "#b0465e" : nc.fill);
      ng.addColorStop(1, n.missed ? "#8a2f45" : nc.fill);
      HKX.roundRect(ctx, ncx - S.noteW / 2, n.y - S.noteH / 2, S.noteW, S.noteH, S.noteH * 0.42);
      ctx.fillStyle = ng;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,255,255,.55)";
      HKX.roundRect(ctx, ncx - S.noteW * 0.30, n.y - S.noteH * 0.26, S.noteW * 0.60, Math.max(1.5, S.noteH * 0.14), S.noteH * 0.07);
      ctx.fill();
      ctx.restore();
    }

    /* 판정 파동 */
    for (var bj = 0; bj < S.bursts.length; bj++) {
      var bu = S.bursts[bj];
      var k = bu.age / bu.life;
      var bx = bu.lane * S.laneW + S.laneW / 2;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.strokeStyle = bu.color;
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(bx, S.lineY, S.noteH * (0.7 + k * 1.9), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    /* 판정 문구 */
    if (S.feedback) {
      var fk = S.feedback.life / S.feedback.max;
      ctx.save();
      ctx.globalAlpha = Math.min(1, fk * 1.7);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = S.feedback.color;
      ctx.font = HKX.font(HKX.clamp(w * 0.058, 17, 28), 900);
      ctx.fillText(S.feedback.text, w * 0.5, S.lineY - S.noteH * 3.4 - (1 - fk) * 16);
      ctx.restore();
    }

    /* 남은 기회(하트) — 오른쪽 위 */
    var hr = HKX.clamp(h * 0.020, 5.5, 9);
    for (var hi = 0; hi < LIVES; hi++) {
      var hx = w - 18 - (LIVES - 1 - hi) * (hr * 2.7);
      var hy = 20 + hr;
      var alive = hi < LIVES - S.misses;
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
      ctx.fillStyle = alive ? "#ff7aa8" : "rgba(255,255,255,.16)";
      ctx.fill();
      if (alive) {
        ctx.beginPath();
        ctx.arc(hx - hr * 0.3, hy - hr * 0.3, hr * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,.55)";
        ctx.fill();
      }
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,.5)";
    ctx.font = HKX.font(HKX.clamp(h * 0.026, 9, 12), 700);
    ctx.fillText("기회", w - 18 - LIVES * (hr * 2.7), 20 + hr);

    /* 왼쪽 위 박자 표시 */
    if (S.phase === "running") {
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,.52)";
      ctx.font = HKX.font(HKX.clamp(h * 0.028, 10, 13), 750);
      ctx.fillText("♩ " + bpmAt(S.elapsed) + " BPM", 14, 20 + hr);
    }

    /* 하단 안내 */
    if (S.phase === "running") {
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "rgba(255,255,255,.40)";
      ctx.font = HKX.font(Math.min(12, w * 0.032), 600);
      ctx.fillText("음표가 판정선에 닿을 때 그 줄을 탭", w / 2, h - Math.max(8, h * 0.026));
    }

    ctx.restore();
  }

  function loop() {
    var t = HKX.now();
    var dt = Math.min(0.05, (t - lastFrame) / 1000);
    lastFrame = t;
    if (S.phase === "running") {
      step(dt);
      if (S.phase !== "running") { draw(t); return; }
    }
    draw(t);
    rafId = requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------ 조작 */
  board.addEventListener("pointerdown", function (e) {
    if (S.phase !== "running") return;
    if (e.target && e.target.closest && e.target.closest("button, a")) return;
    if (e.cancelable) e.preventDefault();
    var rect = view.canvas.getBoundingClientRect();
    if (!rect.width) return;
    var lane = Math.floor(((e.clientX - rect.left) / rect.width) * LANES);
    lane = HKX.clamp(lane, 0, LANES - 1);
    tapLane(lane);
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    if (S.phase === "idle" || S.phase === "over") {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); startRun(); }
      return;
    }
    if (S.phase !== "running") return;
    var key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    var lane = -1;
    if (key === "1" || key === "d") lane = 0;
    else if (key === "2" || key === "f") lane = 1;
    else if (key === "3" || key === "j") lane = 2;
    else if (key === "4" || key === "k") lane = 3;
    if (lane !== -1) { e.preventDefault(); tapLane(lane); }
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") finishRun(false);
  });

  view.onResize.push(function () { metrics(); draw(HKX.now()); });
  metrics();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    metrics();
    var notes = [];
    for (var i = 0; i < S.notes.length; i++) {
      notes.push({ lane: S.notes[i].lane, y: S.notes[i].y, hit: S.notes[i].hit, missed: S.notes[i].missed });
    }
    return {
      phase: S.phase,
      score: S.score,
      combo: S.combo,
      maxCombo: S.maxCombo,
      hits: S.hits,
      perfects: S.perfects,
      goods: S.goods,
      misses: S.misses,
      lives: LIVES - S.misses,
      notes: notes,
      lineY: S.lineY,
      playerY: S.lineY,
      goodWindow: S.goodWin,
      perfectWindow: S.perfectWin,
      laneW: S.laneW,
      speed: noteSpeed(),
      elapsed: S.elapsed,
      bpm: bpmAt(S.elapsed),
      view: { w: view.w, h: view.h }
    };
  };
})();
