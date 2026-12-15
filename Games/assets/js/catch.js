/* ==========================================================================
   하루이음 — assets/js/catch.js
   동적 게임 ④ 한 줄 받기 (바운스 패들 캐치)
   --------------------------------------------------------------------------
   * 아래에서 좌우로 움직이는 받침대로 떨어지는 공을 튕겨 올립니다.
     공을 놓치면 한 판이 끝나고, 받아낸 개수가 기록(클수록 좋음)입니다.
   * 받아낼 때마다 공이 조금씩 빨라집니다. 받침대의 어느 쪽에 맞았는지에 따라
     공이 나가는 각도가 달라집니다.
   * 조작: 화면 위 드래그·포인터 이동 · ←/→ (A/D)
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("catchStage");
  if (!board) return;

  var view = new HKX.Stage("catchCanvas");
  var overlay = document.getElementById("catchOverlay");
  var startBtn = document.getElementById("catchStart");
  var stopBtn = document.getElementById("catchStop");
  var hudCatches = document.getElementById("catchCatches");
  var hudCombo = document.getElementById("catchCombo");
  var hudSpeed = document.getElementById("catchSpeed");

  var BASE = 0;    /* 처음 공 속도(px/s) */
  var MAX = 0;     /* 최고 속도 상한 */

  var S = {
    phase: "idle",   /* idle → running → over */
    catches: 0,
    combo: 0,
    bestCombo: 0,
    speed: 0,
    elapsed: 0,
    paddle: { x: 0, w: 0, h: 0, y: 0 },
    ball: { x: 0, y: 0, vx: 0, vy: 0, r: 0 },
    trail: [],
    hitAt: -9999,
    keyL: false,
    keyR: false,
    dragging: false
  };
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    var p = S.paddle;
    p.w = HKX.clamp(w * 0.24, 56, 132);
    p.h = HKX.clamp(h * 0.034, 8, 13);
    p.y = h - Math.max(20, h * 0.09);
    if (!p.x) p.x = w / 2;
    p.x = HKX.clamp(p.x, p.w / 2, Math.max(p.w / 2, w - p.w / 2));
    S.ball.r = HKX.clamp(Math.min(w, h) * 0.028, 5, 9);
    BASE = Math.max(120, h * 0.80);
    MAX = BASE * 2.1;
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
    board.setAttribute("data-catches", String(S.catches));
  }

  function updateHud() {
    if (hudCatches) hudCatches.textContent = S.catches + "개";
    if (hudCombo) hudCombo.textContent = S.combo > 1 ? S.combo + "연속" : "—";
    if (hudSpeed) hudSpeed.textContent = (S.speed / BASE).toFixed(1) + "×";
    board.setAttribute("data-catches", String(S.catches));
  }

  /* ------------------------------------------------------------------ 진행 */
  function startRun() {
    metrics();
    S.catches = 0;
    S.combo = 0;
    S.bestCombo = 0;
    S.speed = BASE;
    S.elapsed = 0;
    S.trail = [];
    S.paddle.x = view.w / 2;
    S.ball.x = view.w * 0.5;
    S.ball.y = view.h * 0.52;
    S.ball.vx = S.speed * 0.34 * (Math.random() < 0.5 ? -1 : 1);
    S.ball.vy = -S.speed * 0.94;
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "catch" });
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function bounce(xAt) {
    var ball = S.ball;
    var off = HKX.clamp((xAt - S.paddle.x) / (S.paddle.w / 2), -1, 1);
    var angle = off * 1.02;                       /* 위쪽 기준 좌우 각도(rad) */
    S.catches += 1;
    S.combo += 1;
    if (S.combo > S.bestCombo) S.bestCombo = S.combo;
    S.speed = Math.min(MAX, S.speed * 1.028 + 4);
    ball.x = HKX.clamp(xAt, ball.r, view.w - ball.r);
    ball.y = S.paddle.y - ball.r - 0.5;
    ball.vx = S.speed * Math.sin(angle);
    ball.vy = -S.speed * Math.cos(angle);
    S.hitAt = HKX.now();
    HK.sound.play("ok");
    updateHud();
  }

  function step(dt) {
    var ball = S.ball;
    var p = S.paddle;
    var w = view.w;
    var h = view.h;
    var r = ball.r;

    S.elapsed += dt;

    /* 받침대: 키보드 이동 */
    if (S.keyL || S.keyR) {
      var vx = w * 1.45 * dt;
      if (S.keyL) p.x -= vx;
      if (S.keyR) p.x += vx;
      p.x = HKX.clamp(p.x, p.w / 2, w - p.w / 2);
    }

    var prevX = ball.x;
    var prevY = ball.y;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    /* 좌우 벽 */
    if (ball.x - r < 0) { ball.x = r; ball.vx = Math.abs(ball.vx); }
    if (ball.x + r > w) { ball.x = w - r; ball.vx = -Math.abs(ball.vx); }

    /* 천장 */
    if (ball.y - r < 0) {
      ball.y = r;
      ball.vy = Math.abs(ball.vy);
      S.combo = 0;
      updateHud();
    }

    /* 받침대와의 충돌: 이번 프레임에 윗면을 지나갔는지로 판정 */
    if (ball.vy > 0 && prevY + r <= p.y && ball.y + r >= p.y) {
      var span = ball.y - prevY;
      var tHit = span > 0.0001 ? (p.y - r - prevY) / span : 1;
      var xAt = prevX + (ball.x - prevX) * HKX.clamp(tHit, 0, 1);
      if (Math.abs(xAt - p.x) <= p.w / 2 + r * 0.7) {
        bounce(xAt);
      }
    }

    /* 놓침 */
    if (ball.y - r > h + 2) { endRun(); return; }

    S.trail.push({ x: ball.x, y: ball.y });
    if (S.trail.length > 11) S.trail.shift();
  }

  function gradeOf(n) {
    if (n >= 24) return "S";
    if (n >= 17) return "A";
    if (n >= 11) return "B";
    if (n >= 6) return "C";
    return "D";
  }

  function endRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    var n = S.catches;
    var grade = gradeOf(n);
    var res = HKX.submit("catch", n, "max");
    var t = HK.today();
    if (startBtn) startBtn.disabled = false;
    HKX.finish({
      gameId: "catch",
      title: "받아낸 공 " + n + "개",
      emoji: "🏓 " + grade + " · " + n + "개",
      line: "받아낸 공 " + n + "개 · 최고 연속 " + S.bestCombo + "회 · 등급 " + grade +
        (res.record ? " · 최고 기록 갱신!" : " · 최고 " + HKX.format("catch", res.best)),
      share: "하루이음 한 줄 받기 #" + t.number + " — " + n + "개 (최고 연속 " + S.bestCombo + "회, " + grade + ")\n" +
        "최고 " + HKX.format("catch", res.best) + "\n" +
        "https://eum-studio.github.io/Games/catch.html",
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
    var p = S.paddle;
    var ball = S.ball;

    var bg = ctx.createLinearGradient(0, 0, w * 0.6, h);
    bg.addColorStop(0, "#131533");
    bg.addColorStop(0.52, "#1a1d47");
    bg.addColorStop(1, "#0d1030");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* 은은한 격자 */
    ctx.strokeStyle = "rgba(255,255,255,.045)";
    ctx.lineWidth = 1;
    var grid = Math.max(26, Math.round(w / 11));
    for (var gx = grid; gx < w; gx += grid) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    }
    for (var gy = grid; gy < h; gy += grid) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }

    /* 받침대 아래 조명 */
    var glow = ctx.createRadialGradient(p.x, p.y + 8, 4, p.x, p.y + 8, Math.max(p.w, w * 0.32));
    glow.addColorStop(0, "rgba(34,224,208,.30)");
    glow.addColorStop(1, "rgba(34,224,208,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, p.y - h * 0.34, w, h * 0.34 + (h - p.y));

    /* 놓침 기준선 */
    ctx.save();
    ctx.setLineDash([5, 7]);
    ctx.strokeStyle = "rgba(255,255,255,.14)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, h - 3);
    ctx.lineTo(w, h - 3);
    ctx.stroke();
    ctx.restore();

    /* 공 궤적 */
    for (var i = 0; i < S.trail.length; i++) {
      var tr = S.trail[i];
      var a = (i + 1) / S.trail.length;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, ball.r * (0.35 + a * 0.62), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(124,140,247," + (0.05 + a * 0.2) + ")";
      ctx.fill();
    }

    /* 공 */
    if (S.phase !== "idle") {
      var bg2 = ctx.createRadialGradient(ball.x - ball.r * 0.35, ball.y - ball.r * 0.4, ball.r * 0.2, ball.x, ball.y, ball.r);
      bg2.addColorStop(0, "#ffffff");
      bg2.addColorStop(0.45, "#8ff6ec");
      bg2.addColorStop(1, "#22b8cf");
      ctx.save();
      ctx.shadowColor = "rgba(34,224,208,.65)";
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fillStyle = bg2;
      ctx.fill();
      ctx.restore();
    }

    /* 받침대 */
    var fresh = (t - S.hitAt) < 220;
    var pg = ctx.createLinearGradient(p.x - p.w / 2, 0, p.x + p.w / 2, 0);
    pg.addColorStop(0, "#7c8cf7");
    pg.addColorStop(0.5, fresh ? "#ffffff" : "#22e0d0");
    pg.addColorStop(1, "#22b8cf");
    ctx.save();
    ctx.shadowColor = fresh ? "rgba(255,255,255,.75)" : "rgba(34,224,208,.55)";
    ctx.shadowBlur = fresh ? 24 : 14;
    HKX.roundRect(ctx, p.x - p.w / 2, p.y, p.w, p.h, p.h / 2);
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.restore();

    /* 가운데 안내(대기 화면은 HTML 오버레이가 담당) */
    if (S.phase === "running") {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.font = HKX.font(Math.min(30, w * 0.08), 900);
      ctx.fillText(String(S.catches), w / 2, h * 0.14);
      ctx.fillStyle = "rgba(255,255,255,.38)";
      ctx.font = HKX.font(Math.min(11.5, w * 0.032), 700);
      ctx.fillText("받아낸 공", w / 2, h * 0.14 + Math.min(20, w * 0.05));
    }

    /* 하단 안내 */
    if (h >= 240) {
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "rgba(255,255,255,.34)";
      ctx.font = HKX.font(Math.min(12, w * 0.033), 600);
      ctx.fillText("드래그 또는 ←/→ 로 받침대를 움직입니다", w / 2, h - 8);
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
  function pointerX(e) {
    var rect = view.canvas.getBoundingClientRect();
    if (!rect.width) return S.paddle.x;
    return (e.clientX - rect.left) / rect.width * view.w;
  }

  function movePaddle(e) {
    metrics();
    var x = pointerX(e);
    S.paddle.x = HKX.clamp(x, S.paddle.w / 2, view.w - S.paddle.w / 2);
  }

  board.addEventListener("pointerdown", function (e) {
    if (e.cancelable) e.preventDefault();
    S.dragging = true;
    movePaddle(e);
    if (S.phase === "idle" || S.phase === "over") startRun();
  }, { passive: false });

  board.addEventListener("pointermove", function (e) {
    if (S.phase !== "running") return;
    if (e.pointerType === "mouse" || S.dragging) {
      if (S.dragging && e.cancelable) e.preventDefault();
      movePaddle(e);
    }
  }, { passive: false });

  window.addEventListener("pointerup", function () { S.dragging = false; });
  window.addEventListener("pointercancel", function () { S.dragging = false; });

  document.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { S.keyL = true; }
    else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { S.keyR = true; }
    else if ((e.key === " " || e.key === "Enter") && !document.body.classList.contains("is-locked")) {
      if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
      e.preventDefault();
      if (S.phase !== "running") startRun();
    }
  });
  document.addEventListener("keyup", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") S.keyL = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") S.keyR = false;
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
      catches: S.catches,
      combo: S.combo,
      speed: S.speed,
      ball: { x: S.ball.x, y: S.ball.y, r: S.ball.r },
      paddle: { x: S.paddle.x, y: S.paddle.y, w: S.paddle.w, h: S.paddle.h },
      view: { w: view.w, h: view.h }
    };
  };
})();
