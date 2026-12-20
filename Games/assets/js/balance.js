/* ==========================================================================
   하루이음 — assets/js/balance.js
   동적 게임 ⑨ 한 줄 균형 (시소 위 공 균형 잡기)
   --------------------------------------------------------------------------
   * 가운데가 받쳐진 막대 위에 공이 놓여 있습니다. 막대는 누르는 쪽으로
     기울어 공이 굴러갑니다. 좌우로 기울기를 바꿔 공을 가운데에 붙잡아 두세요.
   * 가끔 바람이 불어 공을 밀어냅니다. 바람은 시간이 갈수록 세집니다.
   * 공이 막대 끝을 넘어 떨어지면 한 판이 끝나고, 버틴 시간이 기록(클수록 좋음)입니다.
   * 조작: 무대 위 포인터(좌우) · ←/→ (A/D)
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("balanceStage");
  if (!board) return;

  var view = new HKX.Stage("balanceCanvas");
  var overlay = document.getElementById("balanceOverlay");
  var startBtn = document.getElementById("balanceStart");
  var stopBtn = document.getElementById("balanceStop");
  var hudTime = document.getElementById("balanceTime");
  var hudTilt = document.getElementById("balanceTilt");
  var hudBest = document.getElementById("balanceBest");

  var S = {
    phase: "idle",   /* idle → running → over */
    elapsed: 0,
    s: 0,            /* 막대 위 공 위치(중심 기준 px, +는 오른쪽) */
    v: 0,            /* 공 속도(px/s) */
    u: 0,            /* 조작값 -1~1 (+는 오른쪽 끝이 내려감) */
    uS: 0,           /* 부드럽게 따라가는 조작값 */
    angle: 0,
    gustT: 1.8,
    gustLife: 0,
    gustDir: 1,
    gustAmp: 0,
    fell: false,
    fallT: 0,
    hudAt: 0
  };
  var rafId = 0;
  var lastFrame = 0;
  var CX = 0, BASE_Y = 0, L = 0, BALL_R = 8, PLANK_T = 10;
  var G = 700;          /* 중력 계수(px/s²) */
  var DAMP = 1.2;       /* 막대 마찰(1/s) */
  var MAX_ANGLE = 0.42; /* 최대 기울기(rad, 약 24도) */
  var keyL = false, keyR = false;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w, h = view.h;
    CX = w / 2;
    BASE_Y = h * 0.58;
    L = Math.min(w * 0.42, h * 0.50, 200);
    BALL_R = HKX.clamp(Math.min(w, h) * 0.042, 9, 16);
    PLANK_T = HKX.clamp(h * 0.036, 10, 18);
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running" || phase === "over");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud() {
    if (hudTime) hudTime.textContent = S.phase === "idle" ? "—" : S.elapsed.toFixed(1) + "초";
    if (hudTilt) hudTilt.textContent = S.phase === "idle" ? "—" : (S.angle * 180 / Math.PI).toFixed(0) + "°";
    if (hudBest) hudBest.textContent = HKX.best("balance") === null ? "—" : HKX.format("balance", HKX.best("balance"));
    board.setAttribute("data-time", S.elapsed.toFixed(1));
  }

  /* ------------------------------------------------------------------ 진행 */
  function startRun() {
    metrics();
    S.elapsed = 0;
    S.s = 0;
    S.v = 0;
    S.u = 0;
    S.uS = 0;
    S.angle = 0;
    S.gustT = 1.8;
    S.gustLife = 0;
    S.fell = false;
    S.fallT = 0;
    S.hudAt = 0;
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "balance" });
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function gradeOf(sec) {
    if (sec >= 40) return "S";
    if (sec >= 28) return "A";
    if (sec >= 18) return "B";
    if (sec >= 10) return "C";
    return "D";
  }

  function endRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    var sec = Math.max(0, Math.round(S.elapsed * 10) / 10);
    setPhase("over");
    updateHud();
    var grade = gradeOf(sec);
    var res = HKX.submit("balance", sec, "max");
    if (startBtn) startBtn.disabled = false;
    HKX.finish({
      gameId: "balance",
      title: sec.toFixed(1) + "초 버팀",
      emoji: "⚖️ " + grade + " · " + sec.toFixed(1) + "초",
      line: "버틴 시간 " + sec.toFixed(1) + "초 · 등급 " + grade +
        (res.record ? " · 최고 기록 갱신!" : " · 최고 " + HKX.format("balance", res.best)),
      share: HK.shareLine("한 줄 균형", sec.toFixed(1) + "초", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: res.record ? "win" : "ok"
    });
    draw(HKX.now());
  }

  function step(dt) {
    S.elapsed += dt;

    /* 조작값: 포인터/키 → 천천히 따라가는 기울기 */
    var target = S.u;
    if (keyL && !keyR) target = -0.9;
    else if (keyR && !keyL) target = 0.9;
    S.uS += (target - S.uS) * Math.min(1, dt * 11);
    S.angle = S.uS * MAX_ANGLE;

    /* 바람 — 시간이 갈수록 세진다 */
    S.gustT -= dt;
    if (S.gustT <= 0) {
      S.gustAmp = Math.min(190, 42 + S.elapsed * 4.2);
      S.gustDir = Math.random() < 0.5 ? -1 : 1;
      S.gustLife = 0.45;
      S.gustT = 1.3 + Math.random() * 1.5;
      HK.sound.play("near");
    }
    var gust = 0;
    if (S.gustLife > 0) {
      S.gustLife -= dt;
      gust = S.gustDir * S.gustAmp;
    }

    /* 막대 위 공: 기울어진 방향으로 가속, 마찰로 감속 */
    S.v += (G * Math.sin(S.angle) + gust) * dt;
    S.v *= Math.max(0, 1 - DAMP * dt);
    S.s += S.v * dt;

    if (Math.abs(S.s) > L - BALL_R * 0.35) {
      S.fell = true;
      S.fallT = 0;
      endRun();
      return;
    }

    if (S.elapsed - S.hudAt > 0.1) { S.hudAt = S.elapsed; updateHud(); }
  }

  /* ------------------------------------------------------------------ 그리기 */
  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w, h = view.h;

    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#0a1030");
    bg.addColorStop(0.6, "#141a46");
    bg.addColorStop(1, "#070a20");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* 바람 화살표 */
    if (S.phase === "running" && S.gustLife > 0) {
      var ax = w / 2 + S.gustDir * w * 0.30;
      var ay = h * 0.16;
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = "#a5b4fc";
      ctx.fillStyle = "#a5b4fc";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ax - S.gustDir * 16, ay);
      ctx.lineTo(ax + S.gustDir * 16, ay);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ax + S.gustDir * 20, ay);
      ctx.lineTo(ax + S.gustDir * 10, ay - 6);
      ctx.lineTo(ax + S.gustDir * 10, ay + 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    /* 중심 받침 */
    ctx.beginPath();
    ctx.moveTo(CX, BASE_Y + PLANK_T * 0.2);
    ctx.lineTo(CX - Math.max(10, w * 0.035), BASE_Y + Math.max(24, h * 0.09));
    ctx.lineTo(CX + Math.max(10, w * 0.035), BASE_Y + Math.max(24, h * 0.09));
    ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,.14)";
    ctx.fill();

    /* 바닥선 */
    ctx.strokeStyle = "rgba(255,255,255,.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.1, BASE_Y + Math.max(24, h * 0.09));
    ctx.lineTo(w * 0.9, BASE_Y + Math.max(24, h * 0.09));
    ctx.stroke();

    var ca = Math.cos(S.angle), sa = Math.sin(S.angle);

    /* 막대 */
    ctx.save();
    ctx.translate(CX, BASE_Y);
    ctx.rotate(S.angle);
    var pg = ctx.createLinearGradient(-L, 0, L, 0);
    pg.addColorStop(0, "#22b8cf");
    pg.addColorStop(0.5, "#a5b4fc");
    pg.addColorStop(1, "#7c5cf7");
    ctx.fillStyle = pg;
    HKX.roundRect(ctx, -L, -PLANK_T / 2, L * 2, PLANK_T, PLANK_T / 2);
    ctx.fill();
    /* 가운데 목표 띠 */
    ctx.fillStyle = "rgba(255,255,255,.55)";
    ctx.fillRect(-Math.max(6, L * 0.06), -PLANK_T / 2, Math.max(12, L * 0.12), PLANK_T);
    ctx.strokeStyle = "rgba(255,255,255,.35)";
    ctx.lineWidth = 1;
    HKX.roundRect(ctx, -L, -PLANK_T / 2, L * 2, PLANK_T, PLANK_T / 2);
    ctx.stroke();
    ctx.restore();

    /* 공 */
    var bx = CX + S.s * ca;
    var by = BASE_Y + S.s * sa - BALL_R - PLANK_T / 2;
    if (S.fell) { by += 16; }
    ctx.save();
    ctx.shadowColor = "rgba(34,224,208,.7)";
    ctx.shadowBlur = 18;
    var bg2 = ctx.createRadialGradient(bx - BALL_R * 0.35, by - BALL_R * 0.35, BALL_R * 0.2, bx, by, BALL_R);
    bg2.addColorStop(0, "#ffffff");
    bg2.addColorStop(0.55, "#a7f3d0");
    bg2.addColorStop(1, "#22b8cf");
    ctx.beginPath();
    ctx.arc(bx, by, BALL_R, 0, Math.PI * 2);
    ctx.fillStyle = bg2;
    ctx.fill();
    ctx.restore();

    /* 버틴 시간 */
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,.92)";
    ctx.font = HKX.font(Math.min(w * 0.12, 44), 900);
    ctx.fillText(S.elapsed.toFixed(1), w / 2, h * 0.24);
    ctx.fillStyle = "rgba(255,255,255,.42)";
    ctx.font = HKX.font(Math.min(11, w * 0.03), 700);
    ctx.fillText("초", w / 2, h * 0.24 + Math.min(w * 0.085, 32));

    if (h >= 240) {
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "rgba(255,255,255,.34)";
      ctx.font = HKX.font(Math.min(12, w * 0.033), 600);
      ctx.fillText("누르는 쪽으로 막대가 기웁니다 · 공을 가운데로", w / 2, h - 8);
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
  function pointerU(clientX) {
    var canvas = view.canvas;
    if (!canvas) return 0;
    var r = canvas.getBoundingClientRect();
    if (r.width <= 0) return 0;
    var x = clientX - r.left;
    return HKX.clamp((x - CX) / (L * 0.9), -1, 1);
  }

  function onMove(e) {
    if (S.phase !== "running") return;
    S.u = pointerU(e.clientX);
  }

  board.addEventListener("pointerdown", function (e) {
    if (e.cancelable) e.preventDefault();
    if (S.phase === "idle" || S.phase === "over") { startRun(); return; }
    onMove(e);
  }, { passive: false });
  board.addEventListener("pointermove", function (e) { onMove(e); }, { passive: true });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (e.key === " " || e.key === "Enter") {
      if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
      e.preventDefault();
      if (S.phase === "idle" || S.phase === "over") startRun();
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { keyL = true; e.preventDefault(); }
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { keyR = true; e.preventDefault(); }
  });
  document.addEventListener("keyup", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keyL = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keyR = false;
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") endRun();
  });

  view.onResize.push(function () { metrics(); draw(HKX.now()); });
  metrics();
  updateHud();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    return {
      phase: S.phase,
      elapsed: S.elapsed,
      s: S.s,
      v: S.v,
      u: S.u,
      uS: S.uS,
      angle: S.angle,
      L: L,
      ballR: BALL_R,
      cx: CX,
      gust: S.gustLife > 0 ? S.gustDir * S.gustAmp : 0,
      view: { w: view.w, h: view.h }
    };
  };
})();
