/* ==========================================================================
   하루이음 — assets/js/mole.js
   동적 게임 ⑮ 아홉 굴 두더지 (3×3 두더지 잡기)
   --------------------------------------------------------------------------
   * 3×3 아홉 굴에서 두더지가 불쑥 올라옵니다. 올라와 있는 동안 그 굴을
     탭하면 한 마리를 잡고, 도망가면 놓친 것이 됩니다. 30초 동안 얼마나
     많이 잡는지가 기록(클수록 좋음)입니다.
   * 가끔 나오는 황금 두더지는 세 마리로 칩니다. 빈 굴을 누르면 1초가
     줄어듭니다. 시간이 갈수록 올라오는 간격이 짧아지고 머무는 시간도
     짧아집니다.
   * 조작: 굴 탭 · 1~9 키
   * 실시간 표적 잡기는 기존 13종(리듬·사격·추적·색맞춤·쌓기·기억·균형·
     받기·회피·도약·반응·타이밍·점프)과 겹치지 않습니다.
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("moleStage");
  if (!board) return;

  var view = new HKX.Stage("moleCanvas");
  var overlay = document.getElementById("moleOverlay");
  var startBtn = document.getElementById("moleStart");
  var stopBtn = document.getElementById("moleStop");
  var hudCaught = document.getElementById("moleCaught");
  var hudTime = document.getElementById("moleTime");

  var HOLES = 9;
  var DURATION = 30;       /* 초 */
  var GOLDEN_RATE = 0.11;

  var S = {
    phase: "idle",   /* idle → running → over */
    elapsed: 0,
    timeLeft: DURATION,
    caught: 0,
    missed: 0,
    holes: [],
    spawnIn: 0.55,
    pops: [],
    shake: 0,
    hudAt: -1,
    dots: []
  };
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    var pad = Math.max(10, Math.min(w, h) * 0.058);
    var top = h * 0.12;
    var availW = w - pad * 2;
    var availH = h - top - pad;
    var cellW = availW / 3;
    var cellH = availH / 3;
    var r = Math.max(12, Math.min(cellW, cellH) * 0.34);
    for (var i = 0; i < HOLES; i++) {
      var col = i % 3;
      var row = Math.floor(i / 3);
      var hole = S.holes[i];
      hole.x = Math.round(pad + cellW * (col + 0.5));
      hole.y = Math.round(top + cellH * (row + 0.5));
      hole.r = r;
      hole.tw = cellW * 0.86;
      hole.th = cellH * 0.86;
    }
  }

  function makeHoles() {
    S.holes = [];
    for (var i = 0; i < HOLES; i++) {
      S.holes.push({ x: 0, y: 0, r: 20, tw: 60, th: 60, state: "down", life: 0, maxLife: 1, rise: 0, golden: false, bonk: 0, hitT: 0 });
    }
  }

  function makeDots() {
    S.dots = [];
    for (var i = 0; i < 20; i++) {
      S.dots.push({
        x: Math.random(), y: Math.random(),
        r: 0.8 + Math.random() * 1.8,
        a: 0.06 + Math.random() * 0.18,
        p: Math.random() * 6.28
      });
    }
  }

  function gradeOf(n) {
    if (n >= 22) return "S";
    if (n >= 16) return "A";
    if (n >= 10) return "B";
    if (n >= 5) return "C";
    return "D";
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud() {
    if (hudCaught) hudCaught.textContent = S.caught + "마리";
    if (hudTime) hudTime.textContent = Math.max(0, Math.ceil(S.timeLeft)) + "초";
    board.setAttribute("data-caught", String(S.caught));
    board.setAttribute("data-time", String(Math.max(0, Math.ceil(S.timeLeft))));
  }

  /* ------------------------------------------------------------------ 시작 */
  function startRun() {
    metrics();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    S.elapsed = 0;
    S.timeLeft = DURATION;
    S.caught = 0;
    S.missed = 0;
    S.spawnIn = 0.5;
    S.pops = [];
    S.shake = 0;
    S.hudAt = -1;
    for (var i = 0; i < HOLES; i++) {
      var h = S.holes[i];
      h.state = "down";
      h.life = 0;
      h.maxLife = 1;
      h.rise = 0;
      h.golden = false;
      h.bonk = 0;
      h.hitT = 0;
    }
    makeDots();
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "mole" });
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function finishRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    var n = S.caught;
    var grade = gradeOf(n);
    var res = HKX.submit("mole", n, "max");
    HKX.finish({
      gameId: "mole",
      title: "잡은 두더지 " + n + "마리",
      emoji: "🔨 " + grade + " · " + n + "마리",
      line: "잡은 두더지 " + n + "마리 · 놓친 두더지 " + S.missed + "마리 · 등급 " + grade +
        (res.record && n > 0 ? " · 최고 기록 갱신!" : (res.best ? " · 최고 " + HKX.format("mole", res.best) : "")),
      share: HK.shareLine("아홉 굴 두더지", n + "마리", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: res.record && n > 0 ? "win" : "ok"
    });
    draw(HKX.now());
  }

  /* ------------------------------------------------------------------ 두더지 */
  function upTime() {
    return Math.max(0.60, 1.20 - S.elapsed * 0.018);
  }

  function maxUp() {
    return 1 + (S.elapsed > 7 ? 1 : 0) + (S.elapsed > 16 ? 1 : 0);
  }

  function spawnGap() {
    return Math.max(0.40, 0.92 - S.elapsed * 0.015) * (0.85 + Math.random() * 0.3);
  }

  function trySpawn() {
    var up = 0;
    var free = [];
    for (var i = 0; i < HOLES; i++) {
      if (S.holes[i].state === "up") up++;
      else if (S.holes[i].state === "down") free.push(i);
    }
    if (up >= maxUp() || !free.length) return;
    var idx = free[Math.floor(Math.random() * free.length)];
    var hole = S.holes[idx];
    hole.golden = S.elapsed > 4 && Math.random() < GOLDEN_RATE;
    hole.maxLife = upTime() * (hole.golden ? 0.72 : 1);
    hole.life = hole.maxLife;
    hole.rise = 0;
    hole.state = "up";
    hole.bonk = 0;
  }

  function addPop(x, y, text, color) {
    S.pops.push({ x: x, y: y, text: text, color: color, life: 0.62, max: 0.62 });
  }

  function tapHole(idx) {
    if (S.phase !== "running") return;
    var hole = S.holes[idx];
    if (!hole) return;
    if (hole.state === "up") {
      var gain = hole.golden ? 3 : 1;
      S.caught += gain;
      hole.state = "hit";
      hole.hitT = 0.20;
      addPop(hole.x, hole.y - hole.r * 0.9, "+" + gain, hole.golden ? "#ffe08a" : "#7cf7d8");
      S.shake = Math.min(1, S.shake + 0.35);
      HK.sound.play(hole.golden ? "win" : "ok");
      updateHud();
    } else if (hole.state === "down") {
      hole.bonk = 0.42;
      S.elapsed = Math.min(DURATION, S.elapsed + 1.0);
      S.timeLeft = Math.max(0, DURATION - S.elapsed);
      addPop(hole.x, hole.y - hole.r * 0.6, "헛방 · -1초", "#ff7a8c");
      S.shake = Math.min(1, S.shake + 0.25);
      HK.sound.play("wrong");
      updateHud();
    }
  }

  function hitAt(x, y) {
    var best = -1;
    var bestD = Infinity;
    for (var i = 0; i < HOLES; i++) {
      var h = S.holes[i];
      var d = Math.hypot(x - h.x, y - h.y);
      if (d <= Math.max(h.r * 1.45, Math.min(h.tw, h.th) * 0.48) && d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best !== -1) tapHole(best);
  }

  /* ------------------------------------------------------------------ 진행 */
  function stepFrame(dt) {
    S.elapsed += dt;
    S.timeLeft = Math.max(0, DURATION - S.elapsed);
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 4);
    if (S.elapsed - S.hudAt > 0.1) { S.hudAt = S.elapsed; updateHud(); }

    for (var i = 0; i < HOLES; i++) {
      var h = S.holes[i];
      if (h.bonk > 0) h.bonk = Math.max(0, h.bonk - dt);
      if (h.state === "up") {
        if (h.rise < 1) h.rise = Math.min(1, h.rise + dt * 10);
        h.life -= dt;
        if (h.life <= 0) {
          h.state = "down";
          h.rise = 0;
          S.missed += 1;
        }
      } else if (h.state === "hit") {
        h.hitT -= dt;
        if (h.hitT <= 0) { h.state = "down"; h.rise = 0; }
      }
    }

    S.spawnIn -= dt;
    if (S.spawnIn <= 0) {
      if (S.elapsed > 0.4) trySpawn();
      S.spawnIn = spawnGap();
    }

    for (var p = S.pops.length - 1; p >= 0; p--) {
      S.pops[p].life -= dt;
      if (S.pops[p].life <= 0) S.pops.splice(p, 1);
    }

    if (S.timeLeft <= 0) { finishRun(); return; }
  }

  /* ------------------------------------------------------------------ 그리기 */
  function drawMoleFace(ctx, hole, cx, cy, r, squish) {
    var gold = hole.golden;
    var top = gold ? "#ffeaa3" : "#d7a074";
    var mid = gold ? "#f0bb45" : "#a86a45";
    var low = gold ? "#c98a22" : "#74462c";
    ctx.save();
    if (gold) {
      ctx.shadowColor = "rgba(255,214,102,.8)";
      ctx.shadowBlur = 16;
    }
    var g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.45, r * 0.15, cx, cy, r * 1.15);
    g.addColorStop(0, top);
    g.addColorStop(0.55, mid);
    g.addColorStop(1, low);
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.82 * squish, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    /* 귀 */
    for (var e = -1; e <= 1; e += 2) {
      ctx.beginPath();
      ctx.ellipse(cx + e * r * 0.62, cy - r * 0.68, r * 0.20, r * 0.18, e * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = low;
      ctx.fill();
    }
    /* 볼 하이라이트 */
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.34, cy - r * 0.22, r * 0.22, r * 0.30, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,.18)";
    ctx.fill();

    /* 눈 */
    var er = Math.max(1.6, r * 0.115);
    if (hole.state === "hit") {
      ctx.strokeStyle = "#3a2314";
      ctx.lineWidth = Math.max(1.6, r * 0.07);
      for (var x = -1; x <= 1; x += 2) {
        var ex = cx + x * r * 0.28;
        var ey = cy - r * 0.14;
        ctx.beginPath();
        ctx.moveTo(ex - er, ey - er);
        ctx.lineTo(ex + er, ey + er);
        ctx.moveTo(ex + er, ey - er);
        ctx.lineTo(ex - er, ey + er);
        ctx.stroke();
      }
    } else {
      for (var s = -1; s <= 1; s += 2) {
        var sx = cx + s * r * 0.28;
        var sy = cy - r * 0.14;
        ctx.beginPath();
        ctx.arc(sx, sy, er, 0, Math.PI * 2);
        ctx.fillStyle = "#2a170c";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx - er * 0.3, sy - er * 0.3, er * 0.36, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
      }
    }
    /* 코 */
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.16, r * 0.15, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fillStyle = gold ? "#b06a1e" : "#e0788a";
    ctx.fill();
    /* 금니(황금 두더지) */
    if (gold) {
      ctx.beginPath();
      ctx.arc(cx + r * 0.52, cy - r * 0.52, r * 0.09, 0, Math.PI * 2);
      ctx.fillStyle = "#fffbe6";
      ctx.fill();
    }
  }

  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;
    metrics();

    ctx.save();
    if (S.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 6 * S.shake, (Math.random() - 0.5) * 6 * S.shake);
    }

    /* 배경 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#131530");
    bg.addColorStop(0.5, "#1b2146");
    bg.addColorStop(1, "#0a0c1f");
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    for (var di = 0; di < S.dots.length; di++) {
      var d = S.dots[di];
      var dy = ((d.y * h + Math.sin(t / 3200 + d.p) * 10) + h) % h;
      ctx.beginPath();
      ctx.arc(d.x * w, dy, d.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + d.a.toFixed(3) + ")";
      ctx.fill();
    }

    /* 남은 시간 막대 */
    var barPad = Math.max(12, w * 0.045);
    var barW = w - barPad * 2 - 54;
    var barY = Math.max(10, h * 0.045);
    var barH = HKX.clamp(h * 0.024, 7, 13);
    var frac = Math.max(0, Math.min(1, S.timeLeft / DURATION));
    HKX.roundRect(ctx, barPad, barY, barW, barH, barH / 2);
    ctx.fillStyle = "rgba(255,255,255,.10)";
    ctx.fill();
    if (frac > 0) {
      var barGrad = ctx.createLinearGradient(barPad, 0, barPad + barW, 0);
      var colA = frac > 0.4 ? "#34e7d4" : (frac > 0.18 ? "#ffd166" : "#ff6b7f");
      var colB = frac > 0.4 ? "#8b9cff" : (frac > 0.18 ? "#ff9d5b" : "#ff8aa0");
      barGrad.addColorStop(0, colA);
      barGrad.addColorStop(1, colB);
      HKX.roundRect(ctx, barPad, barY, Math.max(barH, barW * frac), barH, barH / 2);
      ctx.fillStyle = barGrad;
      ctx.fill();
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,.82)";
    ctx.font = HKX.font(HKX.clamp(h * 0.032, 11, 16), 800);
    ctx.fillText(Math.max(0, Math.ceil(S.timeLeft)) + "초", w - barPad, barY + barH / 2 + 1);

    /* 아홉 굴 */
    for (var i = 0; i < HOLES; i++) {
      var hole = S.holes[i];
      if (!hole.tw) continue;
      var tx = hole.x - hole.tw / 2;
      var ty = hole.y - hole.th / 2;

      /* 굴 타일 */
      var tg = ctx.createLinearGradient(0, ty, 0, ty + hole.th);
      tg.addColorStop(0, "rgba(255,255,255,.075)");
      tg.addColorStop(1, "rgba(255,255,255,.025)");
      HKX.roundRect(ctx, tx, ty, hole.tw, hole.th, hole.tw * 0.24);
      ctx.fillStyle = tg;
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.09)";
      ctx.lineWidth = 1;
      ctx.stroke();

      /* 굴 구멍 */
      ctx.save();
      HKX.roundRect(ctx, tx, ty, hole.tw, hole.th, hole.tw * 0.24);
      ctx.clip();
      ctx.beginPath();
      ctx.ellipse(hole.x, hole.y + hole.r * 0.30, hole.r * 1.02, hole.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(4,5,16,.86)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.10)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      /* 두더지 */
      if (hole.state === "up" || hole.state === "hit") {
        var riseK = hole.state === "hit" ? Math.max(0, hole.hitT / 0.20) : hole.rise;
        var ease = 1 - Math.pow(1 - riseK, 3);
        var my = hole.y + (1 - ease) * hole.r * 1.5;
        var squish = 1 + (1 - ease) * 0.18;
        if (hole.state === "hit") {
          ctx.globalAlpha = 0.35 + 0.65 * riseK;
          my += (1 - riseK) * hole.r * 0.5;
        }
        drawMoleFace(ctx, hole, hole.x, my, hole.r, squish);
        ctx.globalAlpha = 1;
      }

      /* 헛방 표시 */
      if (hole.bonk > 0) {
        ctx.globalAlpha = Math.min(1, hole.bonk * 2.4);
        ctx.strokeStyle = "#ff7a8c";
        ctx.lineWidth = 2.4;
        var br = hole.r * 0.62;
        ctx.beginPath();
        ctx.moveTo(hole.x - br * 0.7, hole.y - br * 0.7);
        ctx.lineTo(hole.x + br * 0.7, hole.y + br * 0.7);
        ctx.moveTo(hole.x + br * 0.7, hole.y - br * 0.7);
        ctx.lineTo(hole.x - br * 0.7, hole.y + br * 0.7);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      /* 숫자 키 안내 (작게) */
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = "rgba(255,255,255,.26)";
      ctx.font = HKX.font(HKX.clamp(h * 0.026, 9, 12), 700);
      ctx.fillText(String(i + 1), tx + 8, ty + 6);
    }

    /* 떠오르는 글자 */
    for (var p = 0; p < S.pops.length; p++) {
      var pop = S.pops[p];
      var k = pop.life / pop.max;
      var py = pop.y - (1 - k) * 22;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = HKX.font(HKX.clamp(h * 0.048, 15, 24), 900);
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(6,8,22,.65)";
      ctx.strokeText(pop.text, pop.x, py);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, py);
      ctx.restore();
    }

    /* 잡은 수 알약 */
    if (S.phase !== "idle") {
      var label = S.caught + "마리";
      var fs = HKX.clamp(Math.min(w, h) * 0.056, 12, 20);
      ctx.font = HKX.font(fs, 900);
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,.92)";
      ctx.fillText(label, barPad, barY + barH + fs * 0.95);
    }

    if (h >= 240) {
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "rgba(255,255,255,.34)";
      ctx.font = HKX.font(Math.min(12, w * 0.032), 600);
      ctx.fillText("두더지가 올라오면 그 굴을 탭 · 1~9", w / 2, h - 8);
    }

    ctx.restore();
  }

  function loop() {
    var t = HKX.now();
    var dt = Math.min(0.05, (t - lastFrame) / 1000);
    lastFrame = t;
    if (S.phase === "running") {
      stepFrame(dt);
      if (S.phase !== "running") { draw(t); return; }
    }
    draw(t);
    rafId = requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------ 조작 */
  board.addEventListener("pointerdown", function (e) {
    if (e.target && e.target.closest && e.target.closest("button, a")) return;
    if (S.phase !== "running") return;
    if (e.cancelable) e.preventDefault();
    var rect = view.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var x = (e.clientX - rect.left) / rect.width * view.w;
    var y = (e.clientY - rect.top) / rect.height * view.h;
    hitAt(x, y);
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === "BUTTON" && (e.key === " " || e.key === "Enter")) return;
    if (S.phase === "idle" || S.phase === "over") {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); startRun(); }
      return;
    }
    if (S.phase !== "running") return;
    var k = e.key;
    if (k >= "1" && k <= "9") {
      e.preventDefault();
      tapHole(parseInt(k, 10) - 1);
    }
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") finishRun();
  });

  view.onResize.push(function () { metrics(); draw(HKX.now()); });
  makeHoles();
  metrics();
  makeDots();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    metrics();
    return {
      phase: S.phase,
      caught: S.caught,
      missed: S.missed,
      timeLeft: S.timeLeft,
      duration: DURATION,
      elapsed: S.elapsed,
      holes: S.holes.map(function (h) {
        return {
          x: h.x, y: h.y, r: h.r,
          up: h.state === "up",
          hit: h.state === "hit",
          golden: h.golden,
          state: h.state,
          life: h.life
        };
      }),
      view: { w: view.w, h: view.h }
    };
  };
})();
