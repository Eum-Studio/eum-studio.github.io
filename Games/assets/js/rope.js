/* ==========================================================================
   하루이음 — assets/js/rope.js
   동적 게임 ㉑ 한 줄 줄넘기 (리듬 줄넘기)
   --------------------------------------------------------------------------
   * 좌우 손잡이를 잡고 줄이 발밑을 지나는 순간 화면 탭(또는 Space·↑)으로
     뛰어넘습니다. 넘은 줄 수(번)가 기록(클수록 좋음)입니다.
   * 줄은 일정한 박자(period)로 한 바퀴씩 돌고, 발밑을 지나는 순간에 공중에
     떠 있어야 넘어갑니다. 넘을수록 박자가 빨라지며, 세 번 걸리면 한 판이
     끝납니다. 줄이 발밑을 지나가는 가운데 구간에서 뛰면 '완벽' 판정.
   * 조작: 화면 탭/클릭(점프) · Space/Enter(점프) · ↑(점프)
   * 기존 20종(뒤집기·핀볼·벽돌깨기·퍼팅·뱀·두더지·블록·리듬·사격·추적·
     색맞춤·쌓기·기억·균형·받기·회피·도약·반응·타이밍·점프)과 겹치지 않는
     '줄넘기 리듬 점프' 메커니즘입니다.
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("ropeStage");
  if (!board) return;

  var view = new HKX.Stage("ropeCanvas");
  var overlay = document.getElementById("ropeOverlay");
  var startBtn = document.getElementById("ropeStart");
  var stopBtn = document.getElementById("ropeStop");
  var hudJumps = document.getElementById("ropeJumps");
  var hudMiss = document.getElementById("ropeMiss");

  var MAX_MISS = 3;
  var BASE_PERIOD = 0.98;     /* 처음 줄 한 바퀴(초) */
  var MIN_PERIOD = 0.52;      /* 가장 빨라졌을 때 한 바퀴(초) */
  var TAU = Math.PI * 2;

  var S = {
    phase: "idle",            /* idle → running → over */
    theta: 0,                 /* 줄 각도(rad) — 2π 배수가 발밑 통과 순간 */
    turns: 0,
    period: BASE_PERIOD,
    grace: 0,                 /* 걸린 뒤 잠깐 멈춤(초) */
    jumps: 0,
    perfect: 0,
    misses: 0,
    air: false,
    y: 0,                     /* 지면에서 떠 있는 높이(px) */
    vy: 0,
    jumpT: 0,                 /* 점프한 뒤 지난 시간(초) */
    shake: 0,
    flash: 0,
    ring: null,               /* 발밑 통과 물결 */
    particles: [],
    texts: [],
    ground: 0,
    cx: 0,
    ch: 0,
    cw: 0,
    ropeCy: 0,
    ropeR: 0,
    rx: 0,
    shownJumps: -1,
    shownMiss: -1,
    stars: [],
    lastW: 0
  };
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    S.ground = h * 0.80;
    S.ch = HKX.clamp(h * 0.17, 34, 100);
    S.cw = S.ch * 0.74;
    S.cx = w * 0.5;
    S.ropeCy = S.ground - S.ch * 0.80;
    S.ropeR = S.ch * 0.80 + 4;
    S.rx = S.cw * 1.35;
  }

  function makeStars() {
    S.stars = [];
    for (var i = 0; i < 30; i++) {
      S.stars.push({
        x: Math.random(), y: Math.random() * 0.72,
        r: 0.7 + Math.random() * 1.4,
        a: 0.14 + Math.random() * 0.34,
        ph: Math.random() * TAU
      });
    }
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud(force) {
    if (force || S.jumps !== S.shownJumps) {
      S.shownJumps = S.jumps;
      if (hudJumps) hudJumps.textContent = S.jumps + "번";
      board.setAttribute("data-score", String(S.jumps));
    }
    if (force || S.misses !== S.shownMiss) {
      S.shownMiss = S.misses;
      if (hudMiss) hudMiss.textContent = S.misses + "/" + MAX_MISS;
      board.setAttribute("data-misses", String(S.misses));
    }
  }

  function currentPeriod() {
    return Math.max(MIN_PERIOD, BASE_PERIOD - S.jumps * 0.026);
  }

  /* ---------------------------------------------------------------- 시작·종료 */
  function startRun() {
    metrics();
    S.theta = TAU * 0.15;     /* 첫 통과까지 약 0.85초 + 유예 0.25초 */
    S.turns = 0;
    S.period = BASE_PERIOD;
    S.grace = 0.25;
    S.jumps = 0;
    S.perfect = 0;
    S.misses = 0;
    S.air = false;
    S.y = 0;
    S.vy = 0;
    S.jumpT = 0;
    S.shake = 0;
    S.flash = 0;
    S.ring = null;
    S.particles = [];
    S.texts = [];
    S.shownJumps = -1;
    S.shownMiss = -1;
    S.lastW = view.w;
    makeStars();
    setPhase("running");
    updateHud(true);
    HKX.track("game_start", { game: "rope" });
    if (startBtn && startBtn.blur) startBtn.blur();
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function gradeOf(n) {
    if (n >= 45) return "S";
    if (n >= 32) return "A";
    if (n >= 22) return "B";
    if (n >= 12) return "C";
    return "D";
  }

  function finishRun(stumbled) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    var n = S.jumps;
    var grade = gradeOf(n);
    var res = HKX.submit("rope", n, "max");
    HKX.finish({
      gameId: "rope",
      title: n + "번",
      emoji: "🪢 " + grade + " · " + n + "번",
      line: "넘은 줄 " + n + "번 · 완벽 " + S.perfect + "번 · 걸림 " + S.misses + "번 · 등급 " + grade +
        (res.record && n > 0 ? " · 최고 기록 갱신!" : (res.best ? " · 최고 " + HKX.format("rope", res.best) : "")),
      share: HK.shareLine("한 줄 줄넘기", n + "번", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: stumbled ? "wrong" : (res.record && n > 0 ? "win" : "ok")
    });
    draw(HKX.now());
  }

  /* ---------------------------------------------------------------- 효과 */
  function burst(x, y, count, color) {
    for (var i = 0; i < count; i++) {
      var a = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.3;
      var sp = 0.35 + Math.random() * 1.1;
      S.particles.push({
        x: x + (Math.random() - 0.5) * S.cw * 0.5,
        y: y + (Math.random() - 0.5) * S.ch * 0.1,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 1.4 + Math.random() * 2.4,
        color: color,
        age: 0,
        life: 0.32 + Math.random() * 0.26
      });
    }
    if (S.particles.length > 160) S.particles.splice(0, S.particles.length - 160);
  }

  /* ---------------------------------------------------------------- 조작 */
  function jump() {
    if (S.phase !== "running") return;
    if (S.y > 0.5) return;            /* 공중에서는 두 번 뛰지 않습니다 */
    S.vy = view.h * 0.95;
    S.air = true;
    S.jumpT = 0;
    HK.sound.play("tap");
  }

  function onPass() {
    var feetY = S.ground - S.y;
    if (S.air && S.y > S.ch * 0.22) {
      S.jumps += 1;
      S.period = currentPeriod();
      var perfect = S.jumpT >= 0.07 && S.jumpT <= 0.31;
      if (perfect) S.perfect += 1;
      S.ring = { age: 0, life: 0.42, x: S.cx, y: S.ground };
      S.flash = Math.min(1, S.flash + (perfect ? 0.5 : 0.28));
      burst(S.cx, feetY - 4, perfect ? 14 : 8, perfect ? "#ffe28a" : "#9ff6ec");
      S.texts.push({
        x: S.cx, y: S.ground - S.ch * 1.7, text: perfect ? "완벽!" : "좋아!",
        color: perfect ? "#ffe28a" : "#9ff6ec", age: 0, life: 0.62, max: 0.62
      });
      HK.sound.play(perfect ? "ok" : "tap");
    } else {
      S.misses += 1;
      S.shake = 1;
      S.flash = Math.min(1, S.flash + 0.6);
      S.grace = 0.62;
      S.ring = { age: 0, life: 0.42, x: S.cx, y: S.ground, bad: true };
      S.texts.push({
        x: S.cx, y: S.ground - S.ch * 1.7, text: "걸림",
        color: "#ff9a9a", age: 0, life: 0.7, max: 0.7
      });
      HK.sound.play("wrong");
      updateHud(false);
      if (S.misses >= MAX_MISS) { finishRun(true); return; }
      return;
    }
    updateHud(false);
  }

  function step(dt) {
    var t = HKX.now();
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 3.2);
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 2.8);
    if (S.ring) {
      S.ring.age += dt;
      if (S.ring.age >= S.ring.life) S.ring = null;
    }

    /* 점프 물리 */
    if (S.air) {
      S.jumpT += dt;
      S.vy -= view.h * 5.0 * dt;
      S.y += S.vy * dt;
      if (S.y <= 0) { S.y = 0; S.vy = 0; S.air = false; }
    }

    /* 줄 회전 */
    if (S.grace > 0) {
      S.grace = Math.max(0, S.grace - dt);
    } else {
      var omega = TAU / S.period;
      S.theta += omega * dt;
      var turns = Math.floor(S.theta / TAU);
      if (turns > S.turns) {
        S.turns = turns;
        onPass();
        if (S.phase !== "running") return;
      }
    }

    /* 효과 */
    for (var p = S.particles.length - 1; p >= 0; p--) {
      var pt = S.particles[p];
      pt.age += dt;
      if (pt.age >= pt.life) { S.particles.splice(p, 1); continue; }
      pt.x += pt.vx * dt * 60;
      pt.y += pt.vy * dt * 60;
      pt.vy += dt * 2.2;
    }
    for (var x = S.texts.length - 1; x >= 0; x--) {
      S.texts[x].age += dt;
      if (S.texts[x].age >= S.texts[x].life) S.texts.splice(x, 1);
    }
  }

  /* ---------------------------------------------------------------- 그리기 */
  function playerShape(ctx, t) {
    var cx = S.cx;
    var baseY = S.ground - S.y;
    var ch = S.ch;
    var cw = S.cw;
    var top = baseY - ch;

    /* 그림자 */
    var sh = Math.max(0.08, 0.30 - S.y / (S.ch * 3));
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, S.ground + 3, cw * 0.62 * (1 - S.y / (S.ch * 5)), cw * 0.16, 0, 0, TAU);
    ctx.fillStyle = "rgba(10, 6, 26," + sh.toFixed(3) + ")";
    ctx.fill();
    ctx.restore();

    /* 다리(짧게) */
    ctx.save();
    ctx.strokeStyle = "#22b8cf";
    ctx.lineWidth = Math.max(3, cw * 0.16);
    ctx.lineCap = "round";
    var spread = S.air ? cw * 0.20 : cw * 0.14;
    ctx.beginPath();
    ctx.moveTo(cx - cw * 0.18, baseY - ch * 0.20);
    ctx.lineTo(cx - cw * 0.18 - spread * 0.4, baseY - 1);
    ctx.moveTo(cx + cw * 0.18, baseY - ch * 0.20);
    ctx.lineTo(cx + cw * 0.18 + spread * 0.4, baseY - 1);
    ctx.stroke();
    ctx.restore();

    /* 팔(손잡이까지) */
    var handY = baseY - ch * 0.60;
    var hxL = cx - S.rx;
    var hxR = cx + S.rx;
    ctx.save();
    ctx.strokeStyle = "#22b8cf";
    ctx.lineWidth = Math.max(3, cw * 0.15);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - cw * 0.36, baseY - ch * 0.58);
    ctx.lineTo(hxL, handY);
    ctx.moveTo(cx + cw * 0.36, baseY - ch * 0.58);
    ctx.lineTo(hxR, handY);
    ctx.stroke();
    ctx.restore();

    /* 몸통 */
    ctx.save();
    var stretch = S.air ? 1.06 : 1.0;
    ctx.translate(cx, baseY);
    ctx.scale(1 / Math.sqrt(stretch), stretch);
    ctx.shadowColor = "rgba(34, 224, 208, .5)";
    ctx.shadowBlur = 14;
    var bg = ctx.createLinearGradient(-cw / 2, -ch, cw / 2, 0);
    bg.addColorStop(0, "#a9f7ea");
    bg.addColorStop(0.55, "#38d6c9");
    bg.addColorStop(1, "#1496b8");
    HKX.roundRect(ctx, -cw / 2, -ch, cw, ch * 0.84, cw * 0.42);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    /* 얼굴 */
    ctx.fillStyle = "#0d1830";
    ctx.beginPath();
    ctx.arc(-cw * 0.17, -ch * 0.62, Math.max(1.8, cw * 0.075), 0, TAU);
    ctx.arc(cw * 0.17, -ch * 0.62, Math.max(1.8, cw * 0.075), 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#0d1830";
    ctx.lineWidth = Math.max(1.4, cw * 0.05);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, -ch * 0.50, cw * 0.14, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
    /* 볼 */
    ctx.fillStyle = "rgba(255, 138, 171, .55)";
    ctx.beginPath();
    ctx.arc(-cw * 0.32, -ch * 0.47, cw * 0.08, 0, TAU);
    ctx.arc(cw * 0.32, -ch * 0.47, cw * 0.08, 0, TAU);
    ctx.fill();
    ctx.restore();

    return { handY: handY, hxL: hxL, hxR: hxR };
  }

  function drawRope(ctx, handY, hxL, hxR, t) {
    var baseBottom = S.ground + 4 - S.y * 0.9;
    var topY = S.ground - S.ch * 1.62;
    var midY = (baseBottom + topY) / 2;
    var R = (baseBottom - topY) / 2;
    var yMid = midY + R * Math.cos(S.theta);
    var rx = S.rx;
    var lw = HKX.clamp(view.h * 0.014, 2.6, 6);

    ctx.save();
    ctx.shadowColor = "rgba(255, 209, 102, .65)";
    ctx.shadowBlur = 12;
    var g = ctx.createLinearGradient(hxL, 0, hxR, 0);
    g.addColorStop(0, "#ffe28a");
    g.addColorStop(0.5, "#ffd166");
    g.addColorStop(1, "#f59f00");
    ctx.strokeStyle = g;
    ctx.lineWidth = lw;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(hxL, handY);
    ctx.bezierCurveTo(hxL + rx * 0.28, yMid, S.cx - rx * 0.42, yMid, S.cx, yMid);
    ctx.bezierCurveTo(S.cx + rx * 0.42, yMid, hxR - rx * 0.28, yMid, hxR, handY);
    ctx.stroke();
    ctx.restore();

    /* 줄 가운데 빛점(발밑 통과 지점) */
    ctx.save();
    ctx.shadowColor = "rgba(255, 236, 170, .9)";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(S.cx, yMid, lw * 1.35, 0, TAU);
    ctx.fillStyle = "#fff6d6";
    ctx.fill();
    ctx.restore();

    /* 손잡이 */
    for (var i = 0; i < 2; i++) {
      var hx = i === 0 ? hxL : hxR;
      ctx.save();
      ctx.shadowColor = "rgba(255, 209, 102, .7)";
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(hx, handY, lw * 1.28, 0, TAU);
      ctx.fillStyle = "#f59f00";
      ctx.fill();
      ctx.restore();
    }

    /* 박자 고리 — 다음 통과까지 차오르는 원 */
    var frac = (((S.theta % TAU) + TAU) % TAU) / TAU;
    ctx.save();
    ctx.strokeStyle = "rgba(255, 209, 102, .16)";
    ctx.lineWidth = Math.max(2, lw * 0.7);
    ctx.beginPath();
    ctx.arc(S.cx, S.ground - S.ch * 0.5, S.ch * 0.98, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 209, 102, .64)";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(S.cx, S.ground - S.ch * 0.5, S.ch * 0.98, -Math.PI / 2, -Math.PI / 2 + TAU * frac);
    ctx.stroke();
    ctx.restore();
  }

  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;

    ctx.save();
    if (S.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 7 * S.shake, (Math.random() - 0.5) * 7 * S.shake);
    }

    /* 배경 — 노을 운동장 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#1b1036");
    bg.addColorStop(0.52, "#3a1a4f");
    bg.addColorStop(0.8, "#74305a");
    bg.addColorStop(1, "#251236");
    ctx.fillStyle = bg;
    ctx.fillRect(-16, -16, w + 32, h + 32);

    /* 별 */
    for (var i = 0; i < S.stars.length; i++) {
      var st = S.stars[i];
      var tw = st.a * (0.7 + 0.3 * Math.sin(t * 0.002 + st.ph));
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, TAU);
      ctx.fillStyle = "rgba(255,255,255," + tw.toFixed(3) + ")";
      ctx.fill();
    }

    /* 해 */
    var sunX = w * 0.80;
    var sunY = h * 0.24;
    var halo = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, h * 0.34);
    halo.addColorStop(0, "rgba(255, 196, 120, .38)");
    halo.addColorStop(1, "rgba(255, 196, 120, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(sunX, sunY, Math.min(34, h * 0.075), 0, TAU);
    ctx.fillStyle = "rgba(255, 214, 150, .78)";
    ctx.fill();

    /* 바닥 */
    var floorG = ctx.createLinearGradient(0, S.ground, 0, h);
    floorG.addColorStop(0, "#3a1c4a");
    floorG.addColorStop(1, "#1c0e2c");
    ctx.fillStyle = floorG;
    ctx.fillRect(0, S.ground, w, h - S.ground);
    ctx.save();
    ctx.shadowColor = "rgba(255, 209, 102, .55)";
    ctx.shadowBlur = 10;
    ctx.strokeStyle = "rgba(255, 209, 102, .8)";
    ctx.lineWidth = Math.max(1.8, h * 0.006);
    ctx.beginPath();
    ctx.moveTo(0, S.ground);
    ctx.lineTo(w, S.ground);
    ctx.stroke();
    ctx.restore();

    /* 바닥 눈금 */
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1;
    var gap = Math.max(40, Math.round(w / 18));
    for (var gx = gap * 0.5; gx < w; gx += gap) {
      ctx.beginPath();
      ctx.moveTo(gx, S.ground + (h - S.ground) * 0.28);
      ctx.lineTo(gx + gap * 0.4, S.ground + (h - S.ground) * 0.28);
      ctx.stroke();
    }
    ctx.restore();

    /* 발밑 물결 */
    if (S.ring) {
      var rk = S.ring.age / S.ring.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - rk) * 0.75;
      ctx.strokeStyle = S.ring.bad ? "#ff8a8a" : "#ffe28a";
      ctx.lineWidth = Math.max(2, h * 0.008) * (1 - rk * 0.5);
      ctx.beginPath();
      ctx.ellipse(S.ring.x, S.ring.y, S.cw * (0.7 + rk * 1.5), S.cw * (0.22 + rk * 0.5), 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    /* 줄·캐릭터 */
    var parts = playerShape(ctx, t);
    drawRope(ctx, parts.handY, parts.hxL, parts.hxR, t);

    /* 파편 */
    for (var pi = 0; pi < S.particles.length; pi++) {
      var pt = S.particles[pi];
      var pk = pt.age / pt.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - pk);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1 - pk * 0.6), 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    /* 문구 */
    for (var xi = 0; xi < S.texts.length; xi++) {
      var txt = S.texts[xi];
      var xk = txt.age / txt.life;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - xk) * 1.7);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = txt.color;
      ctx.font = HKX.font(HKX.clamp(h * 0.065, 16, 36), 900);
      ctx.shadowColor = "rgba(0,0,0,.5)";
      ctx.shadowBlur = 4;
      ctx.fillText(txt.text, txt.x, txt.y - xk * h * 0.08);
      ctx.restore();
    }

    /* 첫 안내 */
    if (S.phase === "running" && S.jumps === 0 && S.misses === 0 && S.theta < TAU * 0.55) {
      ctx.save();
      var hint = "줄이 발밑에 오면 탭!";
      var hf = HKX.clamp(h * 0.045, 12, 20);
      ctx.font = HKX.font(hf, 700);
      var hw = ctx.measureText(hint).width + 26;
      var hh = hf * 1.95;
      var hx = w / 2 - hw / 2;
      var hy = S.ground - S.ch * 2.35 - hh / 2;
      HKX.roundRect(ctx, hx, hy, hw, hh, hh / 2);
      ctx.fillStyle = "rgba(14, 8, 34, .78)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 209, 102, .42)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.fillText(hint, w / 2, hy + hh / 2 + 0.5);
      ctx.restore();
    }

    /* 번쩍임 */
    if (S.flash > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(255, 236, 170," + (0.12 * S.flash).toFixed(3) + ")";
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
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

  /* ---------------------------------------------------------------- 조작 */
  view.canvas.addEventListener("pointerdown", function (e) {
    if (e.button != null && e.button > 0) return;
    if (e.cancelable) e.preventDefault();
    if (S.phase === "running") jump();
    else startRun();
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    var key = e.key;
    if (key === " " || key === "Enter" || key === "ArrowUp" || key === "w" || key === "W") {
      if (S.phase === "running") {
        e.preventDefault();
        if (e.repeat) return;
        jump();
      } else if (key === " " || key === "Enter") {
        e.preventDefault();
        if (e.repeat) return;
        startRun();
      }
    }
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") {
      if (stopBtn.blur) stopBtn.blur();
      finishRun(false);
    }
  });

  view.onResize.push(function () {
    metrics();
    S.lastW = view.w;
    S.particles = [];
    draw(HKX.now());
  });

  /* 초기 화면(대기) */
  metrics();
  S.lastW = view.w;
  makeStars();
  updateHud(true);
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    var frac = (((S.theta % TAU) + TAU) % TAU) / TAU;
    var period = currentPeriod();
    var passIn = (S.grace > 0 ? S.grace : 0) + (1 - frac) * period;
    return {
      phase: S.phase,
      theta: frac * TAU,
      turns: S.turns,
      period: period,
      grace: S.grace,
      passIn: passIn,
      jumps: S.jumps,
      perfect: S.perfect,
      misses: S.misses,
      maxMisses: MAX_MISS,
      player: { x: S.cx, y: S.y, vy: S.vy, air: S.air, jumpT: S.jumpT, w: S.cw, h: S.ch },
      rope: {
        cx: S.cx, cy: S.ropeCy, R: S.ropeR, rx: S.rx,
        baseBottom: S.ground + 4 - S.y * 0.9,
        bottomY: ((S.ground + 4 - S.y * 0.9) + (S.ground - S.ch * 1.62)) / 2 +
          ((S.ground + 4 - S.y * 0.9) - (S.ground - S.ch * 1.62)) / 2 * Math.cos(S.theta)
      },
      ground: S.ground,
      view: { w: view.w, h: view.h }
    };
  };
})();
