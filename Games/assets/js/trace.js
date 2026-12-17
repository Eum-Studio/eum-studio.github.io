/* ==========================================================================
   하루이음 — assets/js/trace.js
   동적 게임 ⑪ 한 줄 따라가기 (연속 추적 아케이드)
   --------------------------------------------------------------------------
   * 구불구불한 빛의 길이 아래로 흘러 내려갑니다. 화면 아래쪽의 점을
     드래그(또는 마우스·←/→)로 움직여 길 안쪽에 머무릅니다.
   * 시간이 갈수록 길이 좁아지고 굽이와 속도가 커집니다. 길 벽에 닿으면 끝.
   * 따라간 거리(m)가 기록(클수록 좋음)입니다.
   * 조작: 드래그 · 마우스 이동 · ←/→(A/D)
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("traceStage");
  if (!board) return;

  var view = new HKX.Stage("traceCanvas");
  var overlay = document.getElementById("traceOverlay");
  var startBtn = document.getElementById("traceStart");
  var stopBtn = document.getElementById("traceStop");
  var hudScore = document.getElementById("traceScore");
  var hudSpeed = document.getElementById("traceSpeed");

  var STEP = 24;
  var DUST = (function () {
    var a = [];
    for (var i = 0; i < 34; i++) {
      a.push({
        x: Math.random(), y: Math.random(),
        r: 0.6 + Math.random() * 1.6,
        a: 0.05 + Math.random() * 0.16,
        p: Math.random() * 6.28
      });
    }
    return a;
  })();

  var S = {
    phase: "idle",   /* idle → running → over */
    elapsed: 0,
    meters: 0,
    scrolled: 0,
    nodes: [],
    slope: 0,
    dotX: 0,
    targetX: 0,
    playerY: 0,
    dotR: 0,
    keys: { left: false, right: false },
    trail: [],
    shake: 0,
    flash: 0,
    crashed: false
  };
  var rafId = 0;
  var lastFrame = 0;
  var hudAt = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var h = view.h;
    S.playerY = h * 0.70;
    S.dotR = HKX.clamp(h * 0.026, 7, 14);
    STEP = Math.max(16, Math.round(h * 0.072));
  }

  function maxHalf() { return Math.min(view.w * 0.20, view.h * 0.26); }
  function minHalf() { return Math.min(view.w * 0.085, view.h * 0.11); }

  function halfNow() {
    var mh = maxHalf();
    var nh = minHalf();
    return Math.max(nh, mh - (mh - nh) * Math.min(1, S.elapsed / 28));
  }

  function maxSlope() {
    return 0.62 + Math.min(0.55, S.elapsed * 0.022);
  }

  function scrollSpeed() {
    return view.h * (0.42 + Math.min(0.35, S.elapsed * 0.009));
  }

  function speedMul() {
    return scrollSpeed() / (view.h * 0.42);
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud() {
    if (hudScore) hudScore.textContent = Math.round(S.meters) + "m";
    if (hudSpeed) hudSpeed.textContent = speedMul().toFixed(1) + "×";
    board.setAttribute("data-score", String(Math.round(S.meters)));
  }

  /* ------------------------------------------------------------------ 길 생성 */
  function addNode() {
    var w = view.w;
    var h = view.h;
    var prev = S.nodes[S.nodes.length - 1];
    var half = halfNow();
    var margin = half + Math.max(8, h * 0.03);
    var s, cx;
    if (!prev) {
      s = 0;
      cx = w / 2;
      S.slope = 0;
    } else {
      s = prev.s + STEP;
      var curve = (Math.random() - 0.5) * (0.20 + Math.min(0.22, S.elapsed * 0.008));
      S.slope += curve + ((w / 2 - prev.cx) / w) * 0.05;
      var ms = maxSlope();
      if (S.slope > ms) S.slope = ms;
      if (S.slope < -ms) S.slope = -ms;
      cx = prev.cx + S.slope * STEP;
      if (cx < margin) { cx = margin + (margin - cx) * 0.5; S.slope = Math.abs(S.slope) * 0.8; }
      if (cx > w - margin) { cx = (w - margin) - (cx - (w - margin)) * 0.5; S.slope = -Math.abs(S.slope) * 0.8; }
      cx = HKX.clamp(cx, margin, w - margin);
    }
    S.nodes.push({ s: s, cx: cx, half: half });
  }

  function ensureNodes() {
    var need = S.scrolled + view.h + STEP * 4;
    if (!S.nodes.length) addNode();
    var guard = 0;
    while (S.nodes[S.nodes.length - 1].s < need && guard++ < 600) addNode();
    /* 화면 위로 지나간 노드 정리(보간용으로 하나는 남김) */
    while (S.nodes.length > 4 && S.nodes[1].s < S.scrolled - STEP) S.nodes.shift();
  }

  function corridorAt(ws) {
    var nodes = S.nodes;
    if (!nodes.length) return { cx: view.w / 2, half: maxHalf() };
    if (ws <= nodes[0].s) return { cx: nodes[0].cx, half: nodes[0].half };
    for (var i = 0; i < nodes.length - 1; i++) {
      var a = nodes[i];
      var b = nodes[i + 1];
      if (ws <= b.s) {
        var t = (ws - a.s) / (b.s - a.s || 1);
        return {
          cx: a.cx + (b.cx - a.cx) * t,
          half: a.half + (b.half - a.half) * t
        };
      }
    }
    var last = nodes[nodes.length - 1];
    return { cx: last.cx, half: last.half };
  }

  /* ------------------------------------------------------------------ 시작 */
  function startRun() {
    metrics();
    S.elapsed = 0;
    S.meters = 0;
    S.scrolled = 0;
    S.nodes = [];
    S.slope = 0;
    S.trail = [];
    S.shake = 0;
    S.flash = 0;
    S.crashed = false;
    S.keys.left = false;
    S.keys.right = false;
    ensureNodes();
    var c = corridorAt(S.playerY);
    S.dotX = c.cx;
    S.targetX = c.cx;
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "trace" });
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------ 진행 */
  function gradeOf(m) {
    if (m >= 300) return "S";
    if (m >= 220) return "A";
    if (m >= 140) return "B";
    if (m >= 70) return "C";
    return "D";
  }

  function endRun(crashed) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    S.crashed = !!crashed;
    if (crashed) S.shake = 1;
    setPhase("over");
    var meters = Math.max(0, Math.round(S.meters));
    var grade = gradeOf(meters);
    var res = HKX.submit("trace", meters, "max");
    HKX.finish({
      gameId: "trace",
      title: (crashed ? "길을 벗어났어요 · " : "기록 ") + meters + "m",
      emoji: "🛤️ " + grade + " · " + meters + "m",
      line: "따라간 거리 " + meters + "m · 등급 " + grade +
        (res.record ? " · 최고 기록 갱신!" : " · 최고 " + HKX.format("trace", res.best)),
      share: HK.shareLine("한 줄 따라가기", meters + "m", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: crashed ? "wrong" : "win"
    });
    draw(HKX.now());
  }

  function step(dt) {
    S.elapsed += dt;
    S.scrolled += scrollSpeed() * dt;
    S.meters += dt * (5 + Math.min(18, S.elapsed * 0.4));
    ensureNodes();

    /* 키보드 좌우 */
    if (S.keys.left) S.targetX -= view.w * 1.15 * dt;
    if (S.keys.right) S.targetX += view.w * 1.15 * dt;
    S.targetX = HKX.clamp(S.targetX, S.dotR, view.w - S.dotR);

    /* 점을 목표 쪽으로 최대 속도만큼 이동 */
    var maxV = Math.max(view.w, view.h) * 2.4;
    var dx = S.targetX - S.dotX;
    var stepPx = maxV * dt;
    if (Math.abs(dx) <= stepPx) S.dotX = S.targetX;
    else S.dotX += (dx < 0 ? -1 : 1) * stepPx;

    /* 꼬리 */
    S.trail.push({ x: S.dotX, y: S.playerY });
    if (S.trail.length > 13) S.trail.shift();

    /* 충돌: 길 벽에 닿으면 끝 */
    var c = corridorAt(S.scrolled + S.playerY);
    if (Math.abs(S.dotX - c.cx) > c.half - S.dotR * 0.55) {
      endRun(true);
      return;
    }

    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 1.8);
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 3);
    if (S.elapsed - hudAt > 0.12) { hudAt = S.elapsed; updateHud(); }
  }

  /* ------------------------------------------------------------------ 그리기 */
  function drawRibbon(ctx, w, h) {
    var left = [];
    var right = [];
    var centers = [];
    for (var y = -16; y <= h + 16; y += 8) {
      var c = corridorAt(S.scrolled + y);
      left.push({ x: c.cx - c.half, y: y });
      right.push({ x: c.cx + c.half, y: y });
      centers.push({ x: c.cx, y: y });
    }

    /* 길 안쪽 채우기 */
    var fill = ctx.createLinearGradient(0, 0, 0, h);
    fill.addColorStop(0, "rgba(34,224,208,.16)");
    fill.addColorStop(0.5, "rgba(99,102,241,.18)");
    fill.addColorStop(1, "rgba(34,224,208,.14)");
    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (var i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
    for (var j = right.length - 1; j >= 0; j--) ctx.lineTo(right[j].x, right[j].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    /* 양쪽 벽 */
    ctx.save();
    ctx.shadowColor = "rgba(94,234,212,.6)";
    ctx.shadowBlur = 10;
    ctx.strokeStyle = "rgba(125,241,227,.88)";
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (var li = 1; li < left.length; li++) ctx.lineTo(left[li].x, left[li].y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(right[0].x, right[0].y);
    for (var ri = 1; ri < right.length; ri++) ctx.lineTo(right[ri].x, right[ri].y);
    ctx.stroke();
    ctx.restore();

    /* 가운데 점선 */
    ctx.save();
    ctx.setLineDash([9, 11]);
    ctx.lineDashOffset = -S.scrolled * 0.5;
    ctx.strokeStyle = "rgba(255,255,255,.22)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(centers[0].x, centers[0].y);
    for (var ci = 1; ci < centers.length; ci++) ctx.lineTo(centers[ci].x, centers[ci].y);
    ctx.stroke();
    ctx.restore();
  }

  function drawChevrons(ctx, w, h) {
    var gap = Math.max(110, view.h * 0.30);
    var first = Math.ceil(S.scrolled / gap) * gap;
    ctx.strokeStyle = "rgba(255,255,255,.22)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (var s = first; s < S.scrolled + h + gap; s += gap) {
      var y = s - S.scrolled;
      var c = corridorAt(s);
      var sz = HKX.clamp(view.h * 0.028, 6, 12);
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin((y / h) * Math.PI);
      ctx.beginPath();
      ctx.moveTo(c.cx - sz, y + sz * 0.5);
      ctx.lineTo(c.cx, y - sz * 0.5);
      ctx.lineTo(c.cx + sz, y + sz * 0.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;

    ctx.save();
    if (S.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 10 * S.shake, (Math.random() - 0.5) * 10 * S.shake);
    }

    /* 배경 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#061826");
    bg.addColorStop(0.5, "#0b1638");
    bg.addColorStop(1, "#070b22");
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    /* 떠다니는 먼지(아래로 흐름) */
    for (var i = 0; i < DUST.length; i++) {
      var d = DUST[i];
      var yy = ((d.y * h + S.scrolled * 0.35) % (h + 20)) - 10;
      var al = d.a * (0.6 + 0.4 * Math.sin(t / 800 + d.p));
      ctx.beginPath();
      ctx.arc(d.x * w, yy, d.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(180,240,255," + al.toFixed(3) + ")";
      ctx.fill();
    }

    /* 길 */
    drawRibbon(ctx, w, h);
    if (S.phase === "running") drawChevrons(ctx, w, h);

    /* 점 꼬리 */
    var dotR = S.dotR;
    for (var ti = 0; ti < S.trail.length; ti++) {
      var tr = S.trail[ti];
      var k = (ti + 1) / S.trail.length;
      ctx.globalAlpha = 0.06 + k * 0.20;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, dotR * (0.35 + k * 0.6), 0, Math.PI * 2);
      ctx.fillStyle = "#5eead4";
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 플레이어 점 */
    var px = S.dotX;
    var py = S.playerY;
    var danger = false;
    if (S.phase === "running") {
      var cNow = corridorAt(S.scrolled + S.playerY);
      danger = Math.abs(S.dotX - cNow.cx) > cNow.half - dotR * 1.6;
    }
    var glow = ctx.createRadialGradient(px, py, dotR * 0.4, px, py, dotR * 3.2);
    glow.addColorStop(0, S.crashed ? "rgba(255,107,107,.55)" : (danger ? "rgba(255,180,91,.5)" : "rgba(94,234,212,.5)"));
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, dotR * 3.2, 0, Math.PI * 2);
    ctx.fill();

    var orb = ctx.createRadialGradient(px - dotR * 0.35, py - dotR * 0.4, 1, px, py, dotR);
    if (S.crashed || danger) {
      orb.addColorStop(0, "#fff7ed");
      orb.addColorStop(0.55, "#ffb45b");
      orb.addColorStop(1, "#ff6b4a");
    } else {
      orb.addColorStop(0, "#f0fdfa");
      orb.addColorStop(0.55, "#5eead4");
      orb.addColorStop(1, "#4f46e5");
    }
    ctx.beginPath();
    ctx.arc(px, py, dotR, 0, Math.PI * 2);
    ctx.fillStyle = orb;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.88)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    /* 하단 안내 */
    if (S.phase === "running") {
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "rgba(255,255,255,.4)";
      ctx.font = HKX.font(Math.min(12, w * 0.033), 600);
      ctx.fillText("드래그 · 마우스 · ←/→ 로 길 안쪽 유지", w / 2, h - Math.max(8, h * 0.026));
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
  function localX(e) {
    var r = view.canvas.getBoundingClientRect();
    var x = (e.clientX - r.left) * (view.w / (r.width || 1));
    return HKX.clamp(x, 0, view.w);
  }

  board.addEventListener("pointerdown", function (e) {
    if (S.phase !== "running") return;
    if (e.cancelable) e.preventDefault();
    S.targetX = HKX.clamp(localX(e), S.dotR, view.w - S.dotR);
  }, { passive: false });

  board.addEventListener("pointermove", function (e) {
    if (S.phase !== "running") return;
    if (e.pointerType === "touch" && !(e.buttons & 1)) return;
    S.targetX = HKX.clamp(localX(e), S.dotR, view.w - S.dotR);
  });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      if (S.phase === "running") { S.keys.left = true; e.preventDefault(); }
      return;
    }
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      if (S.phase === "running") { S.keys.right = true; e.preventDefault(); }
      return;
    }
    if (e.key === " " || e.key === "Enter") {
      if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
      if (S.phase === "idle" || S.phase === "over") { e.preventDefault(); startRun(); }
    }
  });

  document.addEventListener("keyup", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") S.keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") S.keys.right = false;
  });
  window.addEventListener("blur", function () { S.keys.left = false; S.keys.right = false; });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") endRun(false);
  });

  view.onResize.push(function () { metrics(); draw(HKX.now()); });
  metrics();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    var c = corridorAt(S.scrolled + S.playerY);
    return {
      phase: S.phase,
      meters: S.meters,
      elapsed: S.elapsed,
      playerY: S.playerY,
      dot: { x: S.dotX, y: S.playerY, r: S.dotR },
      center: c.cx,
      half: c.half,
      scrolled: S.scrolled,
      speed: scrollSpeed(),
      view: { w: view.w, h: view.h }
    };
  };
})();
