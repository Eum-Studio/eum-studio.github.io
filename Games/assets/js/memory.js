/* ==========================================================================
   하루이음 — assets/js/memory.js
   동적 게임 ⑧ 아홉 칸 기억 (순서 기억 터치)
   --------------------------------------------------------------------------
   * 3×3 격자의 칸이 정해진 순서로 하나씩 켜집니다. 같은 순서로 다시 탭하면
     단계가 하나 오르고, 다음에는 한 칸이 더 길어집니다.
   * 순서를 틀리면 한 판이 끝납니다. 통과한 단계 수가 기록(클수록 좋음)입니다.
   * 조작: 화면 탭 · 클릭 (칸을 순서대로) · 1~9 키
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("memoryStage");
  if (!board) return;

  var view = new HKX.Stage("memoryCanvas");
  var overlay = document.getElementById("memoryOverlay");
  var startBtn = document.getElementById("memoryStart");
  var stopBtn = document.getElementById("memoryStop");
  var hudStep = document.getElementById("memoryStep");
  var hudLength = document.getElementById("memoryLength");
  var hudBest = document.getElementById("memoryBest");

  var S = {
    phase: "idle",   /* idle → show → input → wait → over */
    step: 0,         /* 통과한 단계 */
    seq: [],
    showIndex: 0,
    lit: -1,
    litT: 0,
    inputIndex: 0,
    waitT: 0,
    flash: {},       /* 칸 index → 남은 반짝임(초) */
    errCell: -1,
    lastCell: -1
  };
  var CELLS = [];
  var CELL = 0, GAP = 0;
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w, h = view.h;
    var headerH = h * 0.12;      /* 단계 숫자 자리 */
    var footerH = 22;            /* 점 표시·안내 자리 */
    var avail = h - headerH - footerH;
    var side = Math.min(w * 0.86, avail);
    GAP = side * 0.045;
    CELL = (side - GAP * 2) / 3;
    var gx = (w - side) / 2;
    var gy = headerH + (avail - side) / 2;
    CELLS = [];
    for (var i = 0; i < 9; i++) {
      var r = Math.floor(i / 3), c = i % 3;
      CELLS.push({ x: gx + c * (CELL + GAP), y: gy + r * (CELL + GAP), w: CELL, h: CELL });
    }
  }

  function litDur() { return Math.max(0.26, 0.44 - S.step * 0.012); }
  function gapDur() { return Math.max(0.09, 0.16 - S.step * 0.004); }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    board.setAttribute("data-step", String(S.step));
    if (overlay) overlay.classList.toggle("is-hidden", phase !== "idle");
    if (stopBtn) stopBtn.disabled = (phase !== "show" && phase !== "input" && phase !== "wait");
  }

  function updateHud() {
    if (hudStep) hudStep.textContent = S.phase === "idle" ? "—" : S.step + "단계";
    if (hudLength) hudLength.textContent = (S.phase !== "idle" && S.seq.length) ? S.seq.length + "칸" : "—";
    if (hudBest) hudBest.textContent = HKX.best("memory") === null ? "—" : HKX.format("memory", HKX.best("memory"));
    board.setAttribute("data-step", String(S.step));
  }

  /* ------------------------------------------------------------------ 진행 */
  function newCell() {
    var c = Math.floor(Math.random() * 9);
    if (c === S.lastCell) c = (c + 1 + Math.floor(Math.random() * 8)) % 9;
    S.lastCell = c;
    return c;
  }

  function startRun() {
    metrics();
    S.step = 0;
    S.seq = [newCell(), newCell(), newCell()];
    S.flash = {};
    S.errCell = -1;
    setPhase("show");
    S.showIndex = 0;
    S.lit = -1;
    S.litT = 0;
    S.inputIndex = 0;
    updateHud();
    HKX.track("game_start", { game: "memory" });
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function beginInput() {
    S.inputIndex = 0;
    setPhase("input");
    updateHud();
  }

  function roundDone() {
    S.step += 1;
    updateHud();
    HK.sound.play("win");
    S.seq = S.seq.concat([newCell()]);
    setPhase("wait");
    S.waitT = 0.55;
  }

  function tapCell(idx) {
    if (S.phase !== "input") return;
    S.flash[idx] = 0.28;
    if (idx === S.seq[S.inputIndex]) {
      S.inputIndex += 1;
      HK.sound.play("type");
      if (S.inputIndex >= S.seq.length) roundDone();
    } else {
      S.errCell = idx;
      S.flash[idx] = 0.6;
      HK.sound.play("wrong");
      endRun();
    }
  }

  function gradeOf(n) {
    if (n >= 7) return "S";
    if (n >= 5) return "A";
    if (n >= 3) return "B";
    if (n >= 2) return "C";
    return "D";
  }

  function endRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    var n = S.step;
    var grade = gradeOf(n);
    var res = HKX.submit("memory", n, "max");
    if (startBtn) startBtn.disabled = false;
    HKX.finish({
      gameId: "memory",
      title: S.step + "단계 통과",
      emoji: "🧠 " + grade + " · " + n + "단계",
      line: "통과 " + n + "단계 · 마지막 순서 " + S.seq.length + "칸 · 등급 " + grade +
        (res.record ? " · 최고 기록 갱신!" : " · 최고 " + HKX.format("memory", res.best)),
      share: HK.shareLine("아홉 칸 기억", n + "단계", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: res.record ? "win" : "ok"
    });
    updateHud();
    draw(HKX.now());
  }

  function step(dt) {
    for (var k in S.flash) {
      if (!Object.prototype.hasOwnProperty.call(S.flash, k)) continue;
      S.flash[k] -= dt;
      if (S.flash[k] <= 0) delete S.flash[k];
    }

    if (S.phase === "wait") {
      S.waitT -= dt;
      if (S.waitT <= 0) {
        S.showIndex = 0;
        S.lit = -1;
        S.litT = 0;
        setPhase("show");
      }
      return;
    }

    if (S.phase !== "show") return;

    if (S.lit < 0) {
      S.litT += dt;
      if (S.litT >= gapDur()) {
        if (S.showIndex >= S.seq.length) { beginInput(); return; }
        S.lit = S.seq[S.showIndex];
        S.litT = 0;
        S.flash[S.lit] = 0.02;
        HK.sound.play("type");
      }
    } else {
      S.litT += dt;
      if (S.litT >= litDur()) {
        S.lit = -1;
        S.showIndex += 1;
        S.litT = 0;
      }
    }
  }

  /* ------------------------------------------------------------------ 그리기 */
  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w, h = view.h;

    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#0d1030");
    bg.addColorStop(0.5, "#171a46");
    bg.addColorStop(1, "#0a0c26");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    var glow = ctx.createRadialGradient(w / 2, h * 0.42, 10, w / 2, h * 0.42, Math.max(w, h) * 0.7);
    glow.addColorStop(0, "rgba(124,92,247,.20)");
    glow.addColorStop(1, "rgba(10,12,38,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    for (var i = 0; i < CELLS.length; i++) {
      var c = CELLS[i];
      var lit = (S.phase === "show" && S.lit === i);
      var fl = S.flash[i] || 0;
      var on = lit || fl > 0;

      ctx.save();
      if (on) {
        ctx.shadowColor = (i === S.errCell) ? "rgba(255,95,109,.75)" : "rgba(34,224,208,.7)";
        ctx.shadowBlur = 22;
      }
      var g = ctx.createLinearGradient(c.x, c.y, c.x + c.w, c.y + c.h);
      if (i === S.errCell && fl > 0) {
        g.addColorStop(0, "#ffb4a2");
        g.addColorStop(1, "#ff5f6d");
      } else if (on) {
        g.addColorStop(0, "#c9fef7");
        g.addColorStop(1, "#22b8cf");
      } else {
        g.addColorStop(0, "rgba(255,255,255,.10)");
        g.addColorStop(1, "rgba(255,255,255,.045)");
      }
      ctx.fillStyle = g;
      HKX.roundRect(ctx, c.x, c.y, c.w, c.h, c.w * 0.18);
      ctx.fill();
      ctx.strokeStyle = on ? "rgba(255,255,255,.75)" : "rgba(255,255,255,.14)";
      ctx.lineWidth = on ? 2 : 1;
      ctx.stroke();
      ctx.restore();
    }

    /* 진행 표시 */
    var headerH = h * 0.12;
    var headerY = headerH * 0.36;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.font = HKX.font(Math.min(w * 0.058, 24), 900);
    ctx.fillText(String(S.step), w / 2, headerY);
    ctx.fillStyle = "rgba(255,255,255,.42)";
    ctx.font = HKX.font(Math.min(11, w * 0.03), 700);
    ctx.fillText("단계", w / 2, headerY + headerH * 0.42);

    if (S.phase === "input") {
      var dots = S.seq.length;
      var dx = w / 2 - ((dots - 1) * 10) / 2;
      for (var d = 0; d < dots; d++) {
        ctx.beginPath();
        ctx.arc(dx + d * 10, h - 11, 3, 0, Math.PI * 2);
        ctx.fillStyle = d < S.inputIndex ? "#22e0d0" : "rgba(255,255,255,.22)";
        ctx.fill();
      }
    } else if (S.phase === "show") {
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "rgba(255,255,255,.4)";
      ctx.font = HKX.font(Math.min(11, w * 0.03), 700);
      ctx.fillText("순서를 기억하세요", w / 2, h - 6);
    }
  }

  function loop() {
    var t = HKX.now();
    var dt = Math.min(0.05, (t - lastFrame) / 1000);
    lastFrame = t;
    if (S.phase !== "idle" && S.phase !== "over") step(dt);
    draw(t);
    if (S.phase === "over") { if (rafId) cancelAnimationFrame(rafId); rafId = 0; return; }
    rafId = requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------ 조작 */
  function cellAt(clientX, clientY) {
    var canvas = view.canvas;
    if (!canvas) return -1;
    var r = canvas.getBoundingClientRect();
    var x = clientX - r.left;
    var y = clientY - r.top;
    for (var i = 0; i < CELLS.length; i++) {
      var c = CELLS[i];
      if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return i;
    }
    return -1;
  }

  board.addEventListener("pointerdown", function (e) {
    if (e.cancelable) e.preventDefault();
    if (S.phase === "idle" || S.phase === "over") { startRun(); return; }
    var idx = cellAt(e.clientX, e.clientY);
    if (idx >= 0) tapCell(idx);
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (e.key === " " || e.key === "Enter") {
      if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
      e.preventDefault();
      if (S.phase === "idle" || S.phase === "over") startRun();
      return;
    }
    if (e.key >= "1" && e.key <= "9") {
      var idx = parseInt(e.key, 10) - 1;
      if (S.phase === "idle" || S.phase === "over") startRun();
      else tapCell(idx);
    }
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase !== "idle" && S.phase !== "over") endRun();
  });

  view.onResize.push(function () { metrics(); draw(HKX.now()); });
  metrics();
  setPhase("idle");
  updateHud();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    return {
      phase: S.phase,
      step: S.step,
      seq: S.seq.slice(),
      index: S.inputIndex,
      lit: S.lit,
      cells: CELLS.map(function (c) { return { x: c.x, y: c.y, w: c.w, h: c.h }; }),
      litDur: litDur(),
      view: { w: view.w, h: view.h }
    };
  };
})();
