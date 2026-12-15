/* ==========================================================================
   하루이음 — assets/js/orbit.js
   동적 게임 ⑥ 한 바퀴 도약 (궤도 회전 도약)
   --------------------------------------------------------------------------
   * 작은 별이 중심핵 둘레를 일정한 속도로 돕니다. 궤도 위로 다가오는 벽은
     그대로 지나가면 부딪힙니다. 벽이 발밑에 오기 전에 탭해 바깥 궤도로
     도약하면 벽 위를 넘어갑니다. 내려앉는 자리에 벽이 있으면 한 판이 끝납니다.
   * 넘어간 벽의 수가 기록(클수록 좋음)입니다. 시간이 갈수록 빨라지고
     벽 사이의 간격이 좁아집니다.
   * 조작: 화면 탭 · 클릭 · Space/Enter
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("orbitStage");
  if (!board) return;

  var view = new HKX.Stage("orbitCanvas");
  var overlay = document.getElementById("orbitOverlay");
  var startBtn = document.getElementById("orbitStart");
  var stopBtn = document.getElementById("orbitStop");
  var hudPassed = document.getElementById("orbitPassed");
  var hudTime = document.getElementById("orbitTime");
  var hudSpin = document.getElementById("orbitSpin");

  var S = {
    phase: "idle",   /* idle → running → over */
    theta: 0,
    omega: 0,
    r: 0,
    elapsed: 0,
    hopping: false,
    hopT: 0,
    hopDur: 0.42,
    blocks: [],
    nextA0: null,
    passed: 0,
    trail: [],
    lastHopAt: -9999,
    hudAt: -1,
    hitAt: -9999
  };
  var rafId = 0;
  var lastFrame = 0;
  var CX = 0, CY = 0, R1 = 0, R2 = 0, PR = 0;
  /* 넓은 화면에서 궤도 바깥이 비어 보이지 않도록 깔아 두는 옅은 별 */
  var STARS = (function () {
    var a = [];
    for (var i = 0; i < 52; i++) {
      a.push({
        x: Math.random(), y: Math.random(),
        r: 0.55 + Math.random() * 1.5,
        a: 0.08 + Math.random() * 0.3,
        p: Math.random() * 6.28
      });
    }
    return a;
  })();

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    CX = w / 2;
    PR = 7;
    CY = h * 0.5;
    var room = Math.min(CY, h - CY) - PR * 2.6;
    R2 = Math.max(40, room);
    R1 = R2 / 1.36;
    PR = HKX.clamp(R1 * 0.085, 4.2, 8);
    S.r = S.hopping ? S.r : R1;
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud() {
    if (hudPassed) hudPassed.textContent = S.passed + "개";
    if (hudTime) hudTime.textContent = Math.floor(S.elapsed) + "초";
    if (hudSpin) hudSpin.textContent = (S.omega / 1.15).toFixed(1) + "×";
    board.setAttribute("data-passed", String(S.passed));
    board.setAttribute("data-hops", S.hopping ? "1" : "0");
  }

  /* ------------------------------------------------------------------ 진행 */
  function startRun() {
    metrics();
    S.theta = -Math.PI / 2;
    S.omega = 1.15;
    S.elapsed = 0;
    S.hopping = false;
    S.hopT = 0;
    S.r = R1;
    S.blocks = [];
    S.nextA0 = null;
    S.passed = 0;
    S.trail = [];
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "orbit" });
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function hop() {
    if (S.phase !== "running" || S.hopping) return;
    S.hopping = true;
    S.hopT = 0;
    S.lastHopAt = HKX.now();
    HK.sound.play("tap");
  }

  function maybeSpawn() {
    var gap = Math.max(1.35, 2.4 - S.elapsed * 0.016);
    var width = Math.max(0.16, 0.19 - S.elapsed * 0.0005);
    if (S.nextA0 === null) S.nextA0 = S.theta + 2.2;
    if (S.nextA0 < S.theta + 0.9) S.nextA0 = S.theta + 1.6;
    while (S.nextA0 < S.theta + 2.8) {
      S.blocks.push({ a0: S.nextA0, a1: S.nextA0 + width });
      S.nextA0 += gap;
    }
  }

  function insideBlock(a) {
    for (var i = 0; i < S.blocks.length; i++) {
      if (a > S.blocks[i].a0 - 0.035 && a < S.blocks[i].a1 + 0.035) return true;
    }
    return false;
  }

  function step(dt) {
    S.elapsed += dt;
    S.omega = 1.15 + Math.min(1.45, S.elapsed * 0.023);
    S.theta += S.omega * dt;

    if (S.hopping) {
      S.hopT += dt;
      var u = Math.min(1, S.hopT / S.hopDur);
      S.r = R1 + (R2 - R1) * Math.sin(Math.PI * u);
      if (u >= 1) { S.hopping = false; S.r = R1; }
    } else {
      S.r = R1;
    }

    maybeSpawn();

    /* 넘어간 벽 정리 */
    for (var i = S.blocks.length - 1; i >= 0; i--) {
      if (S.theta > S.blocks[i].a1 + 0.35) {
        S.blocks.splice(i, 1);
        S.passed += 1;
        HK.sound.play("near");
        updateHud();
      }
    }

    /* 부딪힘: 궤도 높이까지 내려온 상태에서 벽 구간에 있으면 끝 */
    if (S.r < R1 + (R2 - R1) * 0.32 && insideBlock(S.theta)) {
      S.hitAt = HKX.now();
      endRun();
      return;
    }

    var px = CX + Math.cos(S.theta) * S.r;
    var py = CY + Math.sin(S.theta) * S.r;
    S.trail.push({ x: px, y: py });
    if (S.trail.length > 13) S.trail.shift();
    if (S.elapsed - S.hudAt > 0.2) { S.hudAt = S.elapsed; updateHud(); }
  }

  function gradeOf(n) {
    if (n >= 28) return "S";
    if (n >= 20) return "A";
    if (n >= 13) return "B";
    if (n >= 7) return "C";
    return "D";
  }

  function endRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    updateHud();
    var n = S.passed;
    var grade = gradeOf(n);
    var res = HKX.submit("orbit", n, "max");
    var t = HK.today();
    if (startBtn) startBtn.disabled = false;
    HKX.finish({
      gameId: "orbit",
      title: "넘어간 벽 " + n + "개",
      emoji: "🪐 " + grade + " · " + n + "개",
      line: "넘어간 벽 " + n + "개 · " + Math.floor(S.elapsed) + "초 버팀 · 등급 " + grade +
        (res.record ? " · 최고 기록 갱신!" : " · 최고 " + HKX.format("orbit", res.best)),
      share: "하루이음 한 바퀴 도약 #" + t.number + " — " + n + "개 (" + grade + ", " + Math.floor(S.elapsed) + "초)\n" +
        "최고 " + HKX.format("orbit", res.best) + "\n" +
        "https://eum-studio.github.io/Games/orbit.html",
      replay: startRun,
      sound: res.record ? "win" : "ok"
    });
    draw(HKX.now());
  }

  /* ------------------------------------------------------------------ 그리기 */
  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;

    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#101233");
    bg.addColorStop(0.5, "#181b44");
    bg.addColorStop(1, "#0a0c24");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* 옅은 별 */
    for (var si = 0; si < STARS.length; si++) {
      var st = STARS[si];
      var al = st.a * (0.68 + 0.32 * Math.sin(t / 900 + st.p));
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + al.toFixed(3) + ")";
      ctx.fill();
    }

    /* 중심 빛 */
    var core = ctx.createRadialGradient(CX, CY, R1 * 0.1, CX, CY, R2 * 1.9);
    core.addColorStop(0, "rgba(124,92,247,.32)");
    core.addColorStop(0.45, "rgba(34,184,207,.10)");
    core.addColorStop(1, "rgba(10,12,36,0)");
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, w, h);

    /* 바깥 궤도(도약 지점) */
    ctx.beginPath();
    ctx.arc(CX, CY, R2, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,.07)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    /* 궤도 */
    ctx.beginPath();
    ctx.arc(CX, CY, R1, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,.14)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    /* 궤도 눈금 */
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1;
    for (var d = 0; d < 12; d++) {
      var a = (d / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(CX + Math.cos(a) * (R1 - 4), CY + Math.sin(a) * (R1 - 4));
      ctx.lineTo(CX + Math.cos(a) * (R1 + 4), CY + Math.sin(a) * (R1 + 4));
      ctx.stroke();
    }

    /* 벽 */
    var thick = HKX.clamp(R1 * 0.17, 8, 20);
    for (var i = 0; i < S.blocks.length; i++) {
      var b = S.blocks[i];
      ctx.save();
      ctx.shadowColor = "rgba(255,111,77,.45)";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(CX, CY, R1, b.a0, b.a1);
      var bg2 = ctx.createLinearGradient(CX - R1, CY - R1, CX + R1, CY + R1);
      bg2.addColorStop(0, "#ffc7a8");
      bg2.addColorStop(0.5, "#ff8a5b");
      bg2.addColorStop(1, "#ff5f6d");
      ctx.strokeStyle = bg2;
      ctx.lineWidth = thick;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();
    }

    /* 중심핵 */
    var pulse = 0.5 + 0.5 * Math.sin(t / 520);
    var cr = R1 * 0.52;
    var cg = ctx.createRadialGradient(CX - cr * 0.3, CY - cr * 0.3, cr * 0.15, CX, CY, cr);
    cg.addColorStop(0, "rgba(159,248,238,.95)");
    cg.addColorStop(0.45, "rgba(79,70,229,.85)");
    cg.addColorStop(1, "rgba(30,27,75,.9)");
    ctx.beginPath();
    ctx.arc(CX, CY, cr, 0, Math.PI * 2);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255," + (0.18 + pulse * 0.2) + ")";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    /* 중심 숫자 */
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,.92)";
    ctx.font = HKX.font(Math.min(cr * 0.9, w * 0.1), 900);
    ctx.fillText(String(S.passed), CX, CY - cr * 0.04);
    ctx.fillStyle = "rgba(255,255,255,.5)";
    ctx.font = HKX.font(Math.min(10.5, w * 0.028), 700);
    ctx.fillText("넘은 벽", CX, CY + cr * 0.46);

    /* 플레이어 */
    if (S.phase !== "idle") {
      var px = CX + Math.cos(S.theta) * S.r;
      var py = CY + Math.sin(S.theta) * S.r;
      for (var ti = 0; ti < S.trail.length; ti++) {
        var tr = S.trail[ti];
        var al = (ti + 1) / S.trail.length;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, PR * (0.3 + al * 0.6), 0, Math.PI * 2);
        ctx.fillStyle = "rgba(34,224,208," + (0.04 + al * 0.22) + ")";
        ctx.fill();
      }
      /* 도약 중이면 궤도에서 바깥으로 이어지는 빛줄기 */
      if (S.hopping) {
        ctx.beginPath();
        ctx.moveTo(CX + Math.cos(S.theta) * R1, CY + Math.sin(S.theta) * R1);
        ctx.lineTo(px, py);
        ctx.strokeStyle = "rgba(34,224,208,.35)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.save();
      ctx.shadowColor = "rgba(34,224,208,.75)";
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(px, py, PR, 0, Math.PI * 2);
      ctx.fillStyle = "#c9fef7";
      ctx.fill();
      ctx.restore();
    }

    if (h >= 240) {
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "rgba(255,255,255,.34)";
      ctx.font = HKX.font(Math.min(12, w * 0.033), 600);
      ctx.fillText("벽이 오기 전에 탭해 바깥 궤도로 도약합니다", w / 2, h - 8);
    }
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
    if (e.cancelable) e.preventDefault();
    if (S.phase === "idle" || S.phase === "over") { startRun(); return; }
    hop();
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (e.key !== " " && e.key !== "Enter") return;
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    e.preventDefault();
    if (S.phase === "idle" || S.phase === "over") startRun();
    else hop();
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") endRun();
  });

  view.onResize.push(function () { metrics(); draw(HKX.now()); });
  metrics();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    return {
      phase: S.phase,
      theta: S.theta,
      omega: S.omega,
      r: S.r,
      R1: R1,
      R2: R2,
      hopping: S.hopping,
      passed: S.passed,
      elapsed: S.elapsed,
      blocks: S.blocks.map(function (b) { return { a0: b.a0, a1: b.a1 }; }),
      view: { w: view.w, h: view.h }
    };
  };
})();
