/* ==========================================================================
   하루이음 — assets/js/putt.js
   동적 게임 ⑰ 한 홀 퍼팅 (끌어서 방향·세기 퍼팅 아케이드)
   --------------------------------------------------------------------------
   * 초록 필드 아래쪽 공을 화면에서 원하는 방향으로 끌고 놓으면, 그 방향과
     끈 길이에 맞는 세기로 공이 굴러갑니다. 공은 마찰로 점차 멈추고 가장자리
     쿠션과 원형 기둥에 튕기며, 홀 안(중심 반경)에 들어가면 한 홀 성공입니다.
   * 한 판은 60초. 홀에 넣을 때마다 +1홀, 다음 홀은 더 멀어지고 작아지며,
     세 홀째부터 원형 기둥이 놓입니다. 넣은 홀 수가 기록(클수록 좋음)입니다.
   * 조작: 화면 끌기(방향·세기) · ←/→ 방향 · Space(누르고 떼기) 세기
   * 기존 16종(리듬·사격·추적·색맞춤·쌓기·기억·균형·받기·회피·도약·반응·
     타이밍·점프·뱀·두더지·블록)과 겹치지 않는 '끌어서 세기를 정하는 퍼팅'
     메커니즘입니다.
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("puttStage");
  if (!board) return;

  var view = new HKX.Stage("puttCanvas");
  var overlay = document.getElementById("puttOverlay");
  var startBtn = document.getElementById("puttStart");
  var stopBtn = document.getElementById("puttStop");
  var hudHoles = document.getElementById("puttHoles");
  var hudTime = document.getElementById("puttTime");

  var DURATION = 60;          /* 한 판 시간(초) */
  var K = 2.0;                /* 감속 계수(1/s) — 지수 마찰 */
  var STOP_RATIO = 0.035;     /* 이 속도 아래면 멈춤 */
  var MAX_SPEED_RATIO = 3.0;  /* 최대 속도 = 3.0 × 무대 높이 */
  var DRAG_RATIO = 0.42;      /* 최대 끌기 길이 = 0.42 × 무대 높이 */
  var MIN_POWER = 0.07;       /* 이보다 짧게 끌면 퍼트하지 않음 */
  var CHARGE_PERIOD = 1.25;   /* Space 세기 왕복 주기(초) */
  var CAPTURE = 0.82;         /* 홀 반지름 대비 캡처 반경 */
  var TRAVEL_EFF = 1 - STOP_RATIO; /* 최대 이동 거리 보정 */
  var WALL_DAMP = 0.9;
  var POST_DAMP = 0.9;

  var PAL = {
    accent: "#5df2df",
    gold: "#ffd166",
    coral: "#ff7a6b",
    mint: "rgba(126, 255, 222,"
  };

  var S = {
    phase: "idle",   /* idle → running → over */
    timeLeft: DURATION,
    holes: 0,
    putts: 0,
    level: 1,
    ball: { x: 0, y: 0, vx: 0, vy: 0, moving: false },
    hole: { x: 0, y: 0, r: 0 },
    posts: [],
    tee: { x: 0, y: 0 },
    field: { x: 0, y: 0, w: 0, h: 0 },
    ballR: 9,
    holeBaseR: 20,
    postR: 13,
    dragMax: 190,
    maxSpeed: 1400,
    stopV: 50,
    aim: { active: false, mode: "pointer", angle: -Math.PI / 2, power: 0 },
    keyAngle: -Math.PI / 2,
    drag: { down: false, id: null, sx: 0, sy: 0 },
    charging: false,
    chargeT: 0,
    sunkTimer: 0,
    sunkFlash: 0,
    flagPop: 0,
    trail: [],
    lastTrail: null,
    bursts: [],
    texts: [],
    ripples: [],
    shake: 0,
    swing: 0,
    lastBounceAt: 0
  };
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    var m = Math.max(8, Math.min(w, h) * 0.028);
    S.field = { x: m, y: m, w: Math.max(40, w - m * 2), h: Math.max(40, h - m * 2) };
    S.ballR = HKX.clamp(h * 0.021, 6, 11);
    S.holeBaseR = HKX.clamp(h * 0.047, 13, 24);
    S.postR = HKX.clamp(h * 0.030, 7.5, 15);
    S.dragMax = h * DRAG_RATIO;
    S.maxSpeed = h * MAX_SPEED_RATIO;
    S.stopV = S.maxSpeed * STOP_RATIO;
    S.tee = { x: S.field.x + S.field.w / 2, y: S.field.y + S.field.h * 0.885 };
  }

  function holeRadiusFor(level) {
    return S.holeBaseR * Math.max(0.66, 1 - 0.032 * (level - 1));
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud() {
    if (hudHoles) hudHoles.textContent = S.holes + "홀";
    if (hudTime) hudTime.textContent = Math.ceil(Math.max(0, S.timeLeft)) + "초";
    board.setAttribute("data-holes", String(S.holes));
    board.setAttribute("data-time", String(Math.ceil(Math.max(0, S.timeLeft))));
  }

  /* ------------------------------------------------------------------ 홀 배치 */
  function setupHole() {
    var F = S.field;
    S.level = S.holes + 1;
    S.ball.x = S.tee.x;
    S.ball.y = S.tee.y;
    S.ball.vx = 0;
    S.ball.vy = 0;
    S.ball.moving = false;
    S.lastTrail = null;
    S.trail = [];

    var hr = holeRadiusFor(S.level);
    var pad = hr + S.ballR + 8;
    var dMin = Math.min(F.h * 0.66, (0.33 + 0.012 * Math.min(S.level - 1, 6)) * F.h);
    var dMax = Math.min(F.h * 0.95, (0.46 + 0.055 * (S.level - 1)) * F.h);
    if (dMax < dMin + F.h * 0.06) dMax = dMin + F.h * 0.06;

    var placed = null;
    for (var i = 0; i < 90; i++) {
      var x = F.x + pad + Math.random() * Math.max(1, F.w - pad * 2);
      var y = F.y + pad + Math.random() * Math.max(1, F.h - pad * 2);
      if (y > S.tee.y - F.h * 0.22) continue;
      var d = Math.hypot(x - S.tee.x, y - S.tee.y);
      if (d < dMin || d > dMax) continue;
      placed = { x: x, y: y };
      break;
    }
    if (!placed) {
      var dFallback = (dMin + dMax) / 2;
      placed = {
        x: HKX.clamp(S.tee.x + (Math.random() - 0.5) * F.w * 0.25, F.x + pad, F.x + F.w - pad),
        y: HKX.clamp(S.tee.y - dFallback, F.y + pad, F.y + F.h - pad)
      };
    }
    S.hole = { x: placed.x, y: placed.y, r: hr };

    /* 원형 기둥: 세 홀째부터 하나씩, 최대 4개 */
    S.posts = [];
    var count = S.level >= 3 ? Math.min(4, 1 + Math.floor((S.level - 3) / 2)) : 0;
    var pr = S.postR;
    var ldx = S.hole.x - S.tee.x;
    var ldy = S.hole.y - S.tee.y;
    var segLen = Math.max(1, Math.hypot(ldx, ldy));
    var ux = ldx / segLen;
    var uy = ldy / segLen;
    for (var p = 0; p < count; p++) {
      for (var t = 0; t < 140; t++) {
        var px = F.x + pr + 6 + Math.random() * Math.max(1, F.w - pr * 2 - 12);
        var py = F.y + pr + 6 + Math.random() * Math.max(1, F.h - pr * 2 - 12);
        if (Math.hypot(px - S.tee.x, py - S.tee.y) < pr + S.ballR + F.h * 0.13) continue;
        if (Math.hypot(px - S.hole.x, py - S.hole.y) < pr + hr + F.h * 0.13) continue;
        var clash = false;
        for (var q = 0; q < S.posts.length; q++) {
          if (Math.hypot(px - S.posts[q].x, py - S.posts[q].y) < pr * 2 + 10) { clash = true; break; }
        }
        if (clash) continue;
        /* 다섯 홀까지는 티→홀 직선 통로를 비워 둔다 */
        if (S.level <= 5) {
          var cross = Math.abs((px - S.tee.x) * uy - (py - S.tee.y) * ux);
          if (cross < pr + S.ballR + F.h * 0.03) continue;
        }
        S.posts.push({ x: px, y: py, r: pr, hit: 0 });
        break;
      }
    }
  }

  /* ---------------------------------------------------------------- 시작·종료 */
  function startRun() {
    metrics();
    S.timeLeft = DURATION;
    S.holes = 0;
    S.putts = 0;
    S.level = 1;
    S.sunkTimer = 0;
    S.sunkFlash = 0;
    S.flagPop = 0;
    S.bursts = [];
    S.texts = [];
    S.ripples = [];
    S.shake = 0;
    S.swing = 0;
    S.aim.active = false;
    S.aim.power = 0;
    S.aim.angle = -Math.PI / 2;
    S.keyAngle = -Math.PI / 2;
    S.charging = false;
    S.chargeT = 0;
    S.drag.down = false;
    S.drag.id = null;
    S.lastBounceAt = 0;
    setupHole();
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "putt" });
    if (startBtn && startBtn.blur) startBtn.blur();
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function gradeOf(n) {
    if (n >= 8) return "S";
    if (n >= 5) return "A";
    if (n >= 3) return "B";
    if (n >= 1) return "C";
    return "D";
  }

  function finishRun(timedOut) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    S.charging = false;
    S.aim.active = false;
    S.drag.down = false;
    setPhase("over");
    var n = S.holes;
    var grade = gradeOf(n);
    var res = HKX.submit("putt", n, "max");
    HKX.finish({
      gameId: "putt",
      title: n + "홀",
      emoji: "⛳ " + grade + " · " + n + "홀",
      line: "넣은 홀 " + n + "홀 · 퍼트 " + S.putts + "번 · 등급 " + grade +
        (res.record && n > 0 ? " · 최고 기록 갱신!" : (res.best ? " · 최고 " + HKX.format("putt", res.best) : "")),
      share: HK.shareLine("한 홀 퍼팅", n + "홀", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: timedOut ? "ok" : (res.record && n > 0 ? "win" : "ok")
    });
    draw(HKX.now());
  }

  /* ------------------------------------------------------------------ 퍼트 */
  function shoot(angle, power) {
    var speed = HKX.clamp(power, 0, 1) * S.maxSpeed;
    S.ball.vx = Math.cos(angle) * speed;
    S.ball.vy = Math.sin(angle) * speed;
    S.ball.moving = true;
    S.putts += 1;
    S.aim.active = false;
    S.aim.power = 0;
    S.charging = false;
    S.swing = 1;
    S.lastTrail = null;
    S.lastBounceAt = 0;
    HK.sound.play("tap");
    updateHud();
  }

  function onBounce(x, y, color) {
    var t = HKX.now();
    if (t - S.lastBounceAt > 90) {
      S.lastBounceAt = t;
      HK.sound.play("tap");
    }
    S.ripples.push({
      x: x, y: y, age: 0, life: 0.32, max: 0.32,
      r0: S.ballR * 0.8, r1: S.ballR * 2.6,
      color: color || "rgba(190, 255, 240,"
    });
  }

  function sinkBall() {
    var b = S.ball;
    b.moving = false;
    b.vx = 0;
    b.vy = 0;
    b.x = S.hole.x;
    b.y = S.hole.y;
    S.lastTrail = null;
    S.holes += 1;
    S.sunkTimer = 0.5;
    S.sunkFlash = 1;
    S.flagPop = 1;
    S.shake = 0.6;
    S.bursts.push({
      x: S.hole.x, y: S.hole.y, age: 0, life: 0.5, max: 0.5,
      r0: S.hole.r * 0.9, r1: S.hole.r * 3.6
    });
    S.texts.push({
      x: S.hole.x, y: S.hole.y - S.hole.r * 2.1, age: 0, life: 0.85, max: 0.85,
      text: "IN! +1홀", color: PAL.gold
    });
    HK.sound.play("ok");
    updateHud();
  }

  function nextHole() {
    S.sunkFlash = 0;
    setupHole();
    S.aim.active = false;
    S.aim.power = 0;
    S.charging = false;
    S.chargeT = 0;
    S.keyAngle = -Math.PI / 2;
    S.aim.angle = -Math.PI / 2;
    updateHud();
  }

  /* ------------------------------------------------------------------ 물리 */
  function physics(h) {
    var b = S.ball;
    var F = S.field;
    var r = S.ballR;
    var decay = Math.exp(-K * h);

    b.x += b.vx * h;
    b.y += b.vy * h;
    b.vx *= decay;
    b.vy *= decay;

    /* 가장자리 쿠션 */
    var left = F.x + r;
    var right = F.x + F.w - r;
    var top = F.y + r;
    var bottom = F.y + F.h - r;
    var hitWall = false;
    if (b.x < left) { b.x = left + (left - b.x); b.vx = Math.abs(b.vx) * WALL_DAMP; hitWall = true; }
    else if (b.x > right) { b.x = right - (b.x - right); b.vx = -Math.abs(b.vx) * WALL_DAMP; hitWall = true; }
    if (b.y < top) { b.y = top + (top - b.y); b.vy = Math.abs(b.vy) * WALL_DAMP; hitWall = true; }
    else if (b.y > bottom) { b.y = bottom - (b.y - bottom); b.vy = -Math.abs(b.vy) * WALL_DAMP; hitWall = true; }
    if (hitWall) onBounce(b.x, b.y);

    /* 원형 기둥 */
    for (var i = 0; i < S.posts.length; i++) {
      var p = S.posts[i];
      var ddx = b.x - p.x;
      var ddy = b.y - p.y;
      var dd = Math.hypot(ddx, ddy);
      var minD = p.r + r;
      if (dd < minD && dd > 0.0001) {
        var nx = ddx / dd;
        var ny = ddy / dd;
        b.x = p.x + nx * minD;
        b.y = p.y + ny * minD;
        var vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= 1.9 * vn * nx;
          b.vy -= 1.9 * vn * ny;
          b.vx *= POST_DAMP;
          b.vy *= POST_DAMP;
          p.hit = 1;
          onBounce(p.x + nx * p.r, p.y + ny * p.r, "rgba(255, 209, 102,");
        }
      }
    }

    /* 공 궤적 */
    if (!S.lastTrail || Math.hypot(b.x - S.lastTrail.x, b.y - S.lastTrail.y) > r * 0.9) {
      S.trail.push({ x: b.x, y: b.y, life: 0.3, max: 0.3, r: r * 0.72 });
      if (S.trail.length > 26) S.trail.shift();
      S.lastTrail = { x: b.x, y: b.y };
    }

    /* 홀 캡처 */
    if (Math.hypot(b.x - S.hole.x, b.y - S.hole.y) < S.hole.r * CAPTURE) {
      sinkBall();
      return true;
    }

    /* 멈춤 */
    if (Math.hypot(b.vx, b.vy) < S.stopV) {
      b.vx = 0;
      b.vy = 0;
      b.moving = false;
      S.lastTrail = null;
      S.ripples.push({
        x: b.x, y: b.y, age: 0, life: 0.36, max: 0.36,
        r0: r, r1: r * 2.1, color: "rgba(255, 255, 255,"
      });
    }
    return false;
  }

  /* ------------------------------------------------------------------ 진행 */
  function step(dt) {
    S.timeLeft -= dt;
    if (S.timeLeft <= 0) {
      S.timeLeft = 0;
      updateHud();
      finishRun(true);
      return;
    }

    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 4);
    if (S.swing > 0) S.swing = Math.max(0, S.swing - dt * 6);
    if (S.sunkFlash > 0) S.sunkFlash = Math.max(0, S.sunkFlash - dt * 1.6);
    if (S.flagPop > 0) S.flagPop = Math.max(0, S.flagPop - dt * 4);
    for (var pi = 0; pi < S.posts.length; pi++) {
      if (S.posts[pi].hit > 0) S.posts[pi].hit = Math.max(0, S.posts[pi].hit - dt * 4);
    }

    if (S.charging) {
      S.chargeT += dt;
      var q = (S.chargeT % CHARGE_PERIOD) / CHARGE_PERIOD;
      S.aim.power = 1 - Math.abs(q * 2 - 1);
      S.aim.angle = S.keyAngle;
      S.aim.active = true;
    }

    if (S.sunkTimer > 0) {
      S.sunkTimer -= dt;
      if (S.sunkTimer <= 0) nextHole();
    }

    if (S.ball.moving && S.sunkTimer <= 0) {
      var steps = Math.max(1, Math.ceil(dt / 0.007));
      var hstep = dt / steps;
      for (var i = 0; i < steps; i++) {
        if (physics(hstep)) break;
      }
    }

    for (var ti = S.trail.length - 1; ti >= 0; ti--) {
      S.trail[ti].life -= dt;
      if (S.trail[ti].life <= 0) S.trail.splice(ti, 1);
    }
    for (var bi = S.bursts.length - 1; bi >= 0; bi--) {
      S.bursts[bi].age += dt;
      if (S.bursts[bi].age >= S.bursts[bi].life) S.bursts.splice(bi, 1);
    }
    for (var xi = S.texts.length - 1; xi >= 0; xi--) {
      S.texts[xi].age += dt;
      if (S.texts[xi].age >= S.texts[xi].life) S.texts.splice(xi, 1);
    }
    for (var ri = S.ripples.length - 1; ri >= 0; ri--) {
      S.ripples[ri].age += dt;
      if (S.ripples[ri].age >= S.ripples[ri].life) S.ripples.splice(ri, 1);
    }
  }

  /* ------------------------------------------------------------------ 그리기 */
  function drawTimerBar(ctx, w, h) {
    var F = S.field;
    var bw = F.w - 16;
    var bh = HKX.clamp(h * 0.011, 4, 6);
    var bx = F.x + 8;
    var by = F.y + 7;
    var frac = HKX.clamp(S.timeLeft / DURATION, 0, 1);
    ctx.save();
    HKX.roundRect(ctx, bx, by, bw, bh, bh / 2);
    ctx.fillStyle = "rgba(2, 16, 14, .48)";
    ctx.fill();
    if (frac > 0) {
      var col = frac > 0.33 ? "rgba(93, 242, 223, .85)" : (frac > 0.16 ? "rgba(255, 209, 102, .9)" : "rgba(255, 122, 107, .95)");
      HKX.roundRect(ctx, bx, by, Math.max(bh, bw * frac), bh, bh / 2);
      ctx.fillStyle = col;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHole(ctx, t, h) {
    var hx = S.hole.x;
    var hy = S.hole.y;
    var hr = S.hole.r;

    /* 바깥 그림자 */
    ctx.save();
    var rg = ctx.createRadialGradient(hx, hy, hr * 0.9, hx, hy, hr * 1.5);
    rg.addColorStop(0, "rgba(0,0,0,.45)");
    rg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.beginPath();
    ctx.arc(hx, hy, hr * 1.5, 0, Math.PI * 2);
    ctx.fillStyle = rg;
    ctx.fill();

    /* 홀 */
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    var hg = ctx.createRadialGradient(hx - hr * 0.22, hy - hr * 0.24, hr * 0.08, hx, hy, hr);
    hg.addColorStop(0, "#010605");
    hg.addColorStop(0.65, "#020c0a");
    hg.addColorStop(1, "#062018");
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = "rgba(214, 255, 242, .55)";
    ctx.lineWidth = Math.max(1.5, hr * 0.085);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx, hy, hr * 0.82, Math.PI * 0.12, Math.PI * 0.88);
    ctx.strokeStyle = "rgba(120, 255, 220, .18)";
    ctx.lineWidth = Math.max(1, hr * 0.08);
    ctx.stroke();

    /* 성공 파동 */
    if (S.sunkFlash > 0) {
      ctx.beginPath();
      ctx.arc(hx, hy, hr * (1 + (1 - S.sunkFlash) * 1.8), 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 209, 102," + (0.65 * S.sunkFlash).toFixed(3) + ")";
      ctx.lineWidth = 3 * S.sunkFlash + 1;
      ctx.stroke();
    }

    /* 깃대와 깃발 */
    var poleH = HKX.clamp(h * 0.14, 26, 68) * (1 + S.flagPop * 0.06);
    var fw = HKX.clamp(h * 0.078, 15, 38);
    var fh = HKX.clamp(h * 0.05, 10, 24);
    var wave = Math.sin(t / 260) * fh * 0.14;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.35)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.strokeStyle = "rgba(232, 255, 248, .92)";
    ctx.lineWidth = Math.max(2, h * 0.007);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx, hy - poleH);
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(hx, hy - poleH);
    ctx.quadraticCurveTo(hx + fw * 0.55, hy - poleH - fh * 0.26 + wave, hx + fw, hy - poleH + fh * 0.5 + wave);
    ctx.quadraticCurveTo(hx + fw * 0.55, hy - poleH + fh * 0.78 - wave, hx, hy - poleH + fh);
    ctx.closePath();
    var flg = ctx.createLinearGradient(hx, hy - poleH, hx + fw, hy - poleH + fh);
    flg.addColorStop(0, "#ff9a5b");
    flg.addColorStop(1, "#ff5c7a");
    ctx.fillStyle = flg;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(hx, hy - poleH, Math.max(2, h * 0.008), 0, Math.PI * 2);
    ctx.fillStyle = "#fff7e0";
    ctx.fill();
    ctx.restore();
  }

  function drawPost(ctx, p) {
    var pr = p.r;
    var bounce = p.hit || 0;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(p.x + pr * 0.16, p.y + pr * 0.32, pr * 1.02, pr * 0.84, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,.30)";
    ctx.fill();
    var pg = ctx.createRadialGradient(p.x - pr * 0.35, p.y - pr * 0.4, pr * 0.12, p.x, p.y, pr * 1.05);
    pg.addColorStop(0, "#6a8a93");
    pg.addColorStop(0.55, "#33494f");
    pg.addColorStop(1, "#14242a");
    ctx.beginPath();
    ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.strokeStyle = "rgba(150, 232, 220," + (0.34 + bounce * 0.6).toFixed(3) + ")";
    ctx.lineWidth = Math.max(1.4, pr * 0.14);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x - pr * 0.32, p.y - pr * 0.36, pr * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,.34)";
    ctx.fill();
    if (bounce > 0) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr * (1.04 + (1 - bounce) * 0.7), 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 209, 102," + (0.55 * bounce).toFixed(3) + ")";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawAim(ctx, h) {
    var b = S.ball;
    var r = S.ballR;
    var ang = S.aim.angle;
    var pw = S.aim.power;
    var len = Math.max(r * 1.8, pw * S.maxSpeed / K * TRAVEL_EFF);
    var ex = b.x + Math.cos(ang) * len;
    var ey = b.y + Math.sin(ang) * len;

    ctx.save();
    HKX.roundRect(ctx, S.field.x, S.field.y, S.field.w, S.field.h, Math.min(18, h * 0.045));
    ctx.clip();

    var lg = ctx.createLinearGradient(b.x, b.y, ex, ey);
    lg.addColorStop(0, "rgba(255,255,255,.10)");
    lg.addColorStop(0.55, "rgba(255, 236, 150,.60)");
    lg.addColorStop(1, "rgba(255, 122, 107,.92)");
    ctx.strokeStyle = lg;
    ctx.lineWidth = Math.max(3, h * 0.009);
    ctx.lineCap = "round";
    ctx.setLineDash([Math.max(6, h * 0.022), Math.max(5, h * 0.016)]);
    ctx.beginPath();
    ctx.moveTo(b.x + Math.cos(ang) * (r + 3), b.y + Math.sin(ang) * (r + 3));
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);

    if (pw > 0.02) {
      ctx.beginPath();
      ctx.arc(ex, ey, r * 1.5, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 200, 120, .88)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(2, r * 0.5), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 209, 102, .9)";
      ctx.fill();
    }
    ctx.restore();

    /* 세기 막대 — 필드 아래쪽 가운데 */
    var bw = HKX.clamp(S.field.w * 0.32, 110, 240);
    var bh = HKX.clamp(h * 0.016, 6, 9);
    var bx = S.field.x + (S.field.w - bw) / 2;
    var by = S.field.y + S.field.h - h * 0.065;
    ctx.save();
    HKX.roundRect(ctx, bx, by, bw, bh, bh / 2);
    ctx.fillStyle = "rgba(3, 20, 18, .66)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.16)";
    ctx.lineWidth = 1;
    ctx.stroke();
    if (pw > 0.01) {
      var fillG = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      fillG.addColorStop(0, "#5df2df");
      fillG.addColorStop(0.55, "#ffd166");
      fillG.addColorStop(1, "#ff6b6b");
      HKX.roundRect(ctx, bx, by, Math.max(bh, bw * pw), bh, bh / 2);
      ctx.fillStyle = fillG;
      ctx.fill();
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,.55)";
    ctx.font = HKX.font(HKX.clamp(h * 0.027, 9, 12), 750);
    ctx.fillText("세기", bx - 8, by + bh / 2);
    ctx.restore();
  }

  function drawBall(ctx) {
    var b = S.ball;
    var r = S.ballR;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(b.x + r * 0.26, b.y + r * 0.44, r * 1.02, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,.34)";
    ctx.fill();
    var bgd = ctx.createRadialGradient(b.x - r * 0.35, b.y - r * 0.4, r * 0.1, b.x, b.y, r * 1.05);
    bgd.addColorStop(0, "#ffffff");
    bgd.addColorStop(0.55, "#f1f6f4");
    bgd.addColorStop(1, "#b4c6c1");
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.fillStyle = bgd;
    ctx.fill();
    ctx.strokeStyle = "rgba(8, 44, 43, .35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(b.x - r * 0.32, b.y - r * 0.36, r * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,.95)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x + r * 0.24, b.y + r * 0.26, r * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(120, 150, 144, .35)";
    ctx.fill();
    ctx.restore();
  }

  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;
    metrics();
    var F = S.field;
    var r = S.ballR;

    ctx.save();
    if (S.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 6 * S.shake, (Math.random() - 0.5) * 6 * S.shake);
    }

    /* 배경 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#0a2c27");
    bg.addColorStop(0.55, "#0c3a33");
    bg.addColorStop(1, "#05191b");
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    /* 필드 */
    var radius = Math.min(18, h * 0.045);
    ctx.save();
    HKX.roundRect(ctx, F.x, F.y, F.w, F.h, radius);
    ctx.clip();

    var fg = ctx.createLinearGradient(F.x, F.y, F.x, F.y + F.h);
    fg.addColorStop(0, "#104b3e");
    fg.addColorStop(0.5, "#0d4138");
    fg.addColorStop(1, "#082c2b");
    ctx.fillStyle = fg;
    ctx.fillRect(F.x, F.y, F.w, F.h);

    /* 잔디 결 (기울어진 밝은 띠) */
    var stripeW = Math.max(26, h * 0.085);
    ctx.save();
    ctx.translate(F.x, F.y);
    ctx.rotate(-0.16);
    for (var k = -h; k < F.w + h; k += stripeW * 2) {
      ctx.fillStyle = "rgba(255,255,255,.026)";
      ctx.fillRect(k, -h, stripeW, F.h + h * 2);
    }
    ctx.restore();

    /* 중앙 은은한 빛 */
    var glow = ctx.createRadialGradient(F.x + F.w * 0.5, F.y + F.h * 0.35, 10,
      F.x + F.w * 0.5, F.y + F.h * 0.35, Math.max(F.w, F.h) * 0.75);
    glow.addColorStop(0, "rgba(94, 255, 205, .10)");
    glow.addColorStop(1, "rgba(0,0,0,.30)");
    ctx.fillStyle = glow;
    ctx.fillRect(F.x, F.y, F.w, F.h);

    /* 비네트 */
    var vg = ctx.createRadialGradient(F.x + F.w / 2, F.y + F.h / 2, Math.min(F.w, F.h) * 0.25,
      F.x + F.w / 2, F.y + F.h / 2, Math.max(F.w, F.h) * 0.72);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,.42)");
    ctx.fillStyle = vg;
    ctx.fillRect(F.x, F.y, F.w, F.h);
    ctx.restore();

    /* 쿠션 테두리 */
    ctx.save();
    ctx.shadowColor = "rgba(93, 242, 223, .32)";
    ctx.shadowBlur = 10;
    HKX.roundRect(ctx, F.x, F.y, F.w, F.h, radius);
    ctx.strokeStyle = "rgba(126, 255, 222, .34)";
    ctx.lineWidth = Math.max(2, h * 0.006);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    HKX.roundRect(ctx, F.x + 4, F.y + 4, F.w - 8, F.h - 8, Math.max(4, radius - 4));
    ctx.strokeStyle = "rgba(255,255,255,.05)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    /* 티 자리 */
    ctx.beginPath();
    ctx.arc(S.tee.x, S.tee.y, r * 1.55, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,.14)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawHole(ctx, t, h);

    for (var i = 0; i < S.posts.length; i++) drawPost(ctx, S.posts[i]);

    /* 공 궤적 */
    for (var j = 0; j < S.trail.length; j++) {
      var tr = S.trail[j];
      var tk = tr.life / tr.max;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r * (0.5 + 0.5 * tk), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255," + (0.14 * tk).toFixed(3) + ")";
      ctx.fill();
    }

    /* 튕김·정지 파동 */
    for (var ri = 0; ri < S.ripples.length; ri++) {
      var rp = S.ripples[ri];
      var rk = rp.age / rp.life;
      var rr = rp.r0 + (rp.r1 - rp.r0) * rk;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rr, 0, Math.PI * 2);
      ctx.strokeStyle = rp.color + (0.5 * (1 - rk)).toFixed(3) + ")";
      ctx.lineWidth = 2 * (1 - rk) + 0.6;
      ctx.stroke();
    }

    /* 조준선 */
    if (S.aim.active && !S.ball.moving && S.sunkTimer <= 0) drawAim(ctx, h);

    /* 공 (홀에 들어가는 동안은 숨김) */
    if (S.sunkTimer <= 0) drawBall(ctx);

    /* 성공 파동·문구 */
    for (var bi = 0; bi < S.bursts.length; bi++) {
      var bu = S.bursts[bi];
      var bk = bu.age / bu.life;
      ctx.beginPath();
      ctx.arc(bu.x, bu.y, bu.r0 + (bu.r1 - bu.r0) * bk, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 209, 102," + (0.7 * (1 - bk)).toFixed(3) + ")";
      ctx.lineWidth = 3 * (1 - bk) + 1;
      ctx.stroke();
    }
    for (var xi = 0; xi < S.texts.length; xi++) {
      var tx = S.texts[xi];
      var xk = tx.age / tx.life;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - xk) * 1.6);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = tx.color;
      ctx.font = HKX.font(HKX.clamp(h * 0.052, 14, 24), 900);
      ctx.fillText(tx.text, tx.x, tx.y - xk * h * 0.055);
      ctx.restore();
    }

    drawTimerBar(ctx, w, h);

    /* 왼쪽 위 남은 시간이 얼마 없을 때 안내 */
    if (S.phase === "running" && S.timeLeft <= 10) {
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255, 176, 150, .85)";
      ctx.font = HKX.font(HKX.clamp(h * 0.026, 9, 12), 750);
      ctx.fillText(S.timeLeft <= 5 ? "서두르세요!" : "곧 끝나요", 14, F.y + 22);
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
  function localPoint(e) {
    var rect = view.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    return {
      x: (e.clientX - rect.left) * (view.w / rect.width),
      y: (e.clientY - rect.top) * (view.h / rect.height)
    };
  }

  function canAim() {
    return S.phase === "running" && !S.ball.moving && S.sunkTimer <= 0;
  }

  view.canvas.addEventListener("pointerdown", function (e) {
    if (!canAim()) return;
    if (e.button != null && e.button > 0) return;
    if (e.cancelable) e.preventDefault();
    var p = localPoint(e);
    S.drag.down = true;
    S.drag.id = (e.pointerId != null) ? e.pointerId : null;
    S.drag.sx = p.x;
    S.drag.sy = p.y;
    S.charging = false;
    S.aim.active = true;
    S.aim.mode = "pointer";
    S.aim.angle = S.keyAngle;
    S.aim.power = 0;
    try {
      if (view.canvas.setPointerCapture && e.pointerId != null) view.canvas.setPointerCapture(e.pointerId);
    } catch (err) {}
  }, { passive: false });

  view.canvas.addEventListener("pointermove", function (e) {
    if (!S.drag.down) return;
    if (S.drag.id != null && e.pointerId != null && e.pointerId !== S.drag.id) return;
    if (S.phase !== "running") return;
    var p = localPoint(e);
    var dx = p.x - S.drag.sx;
    var dy = p.y - S.drag.sy;
    var len = Math.hypot(dx, dy);
    if (len > 4) {
      S.aim.angle = Math.atan2(dy, dx);
      S.aim.power = HKX.clamp(len / S.dragMax, 0, 1);
      S.aim.active = true;
    }
    if (e.cancelable) e.preventDefault();
  }, { passive: false });

  function endDrag(e, cancelled) {
    if (!S.drag.down) return;
    if (e && S.drag.id != null && e.pointerId != null && e.pointerId !== S.drag.id) return;
    S.drag.down = false;
    S.drag.id = null;
    if (cancelled || !canAim()) {
      S.aim.active = false;
      S.aim.power = 0;
      return;
    }
    if (S.aim.power >= MIN_POWER) shoot(S.aim.angle, S.aim.power);
    else {
      S.aim.active = false;
      S.aim.power = 0;
    }
  }

  view.canvas.addEventListener("pointerup", function (e) { endDrag(e, false); });
  view.canvas.addEventListener("pointercancel", function (e) { endDrag(e, true); });
  window.addEventListener("pointerup", function (e) { if (S.drag.down) endDrag(e, false); });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    if (S.phase === "idle" || S.phase === "over") {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); startRun(); }
      return;
    }
    if (S.phase !== "running") return;
    if (!canAim()) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      S.keyAngle += (e.key === "ArrowLeft" ? -0.07 : 0.07);
      S.keyAngle = HKX.clamp(S.keyAngle, -Math.PI + 0.07, -0.07);
      if (!S.charging) {
        S.aim.active = true;
        S.aim.mode = "key";
        S.aim.angle = S.keyAngle;
        S.aim.power = 0;
      }
      return;
    }
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (e.repeat) return;
      if (!S.charging) {
        S.charging = true;
        S.chargeT = 0;
        S.drag.down = false;
        S.aim.active = true;
        S.aim.mode = "key";
        S.aim.angle = S.keyAngle;
      }
    }
  });

  document.addEventListener("keyup", function (e) {
    if (e.key !== " " && e.key !== "Enter") return;
    if (!S.charging) return;
    S.charging = false;
    if (S.phase === "running" && canAim() && S.aim.power >= MIN_POWER) {
      shoot(S.keyAngle, S.aim.power);
    } else {
      S.aim.active = false;
      S.aim.power = 0;
    }
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") {
      if (stopBtn.blur) stopBtn.blur();
      finishRun(false);
    }
  });

  /* 창 크기 변화: 무대 비율(4:3·16:9)에 맞춰 좌표를 다시 맞춘다 */
  view.onResize.push(function () {
    var oldField = { x: S.field.x, y: S.field.y, w: S.field.w, h: S.field.h };
    var oldTee = { x: S.tee.x, y: S.tee.y };
    var oldBall = { x: S.ball.x, y: S.ball.y };
    var oldHole = { x: S.hole.x, y: S.hole.y };
    var oldPosts = [];
    for (var i = 0; i < S.posts.length; i++) {
      oldPosts.push({ x: S.posts[i].x, y: S.posts[i].y, hit: S.posts[i].hit });
    }
    metrics();
    if (oldField.w > 0 && oldField.h > 0) {
      var sx = S.field.w / oldField.w;
      var sy = S.field.h / oldField.h;
      function mx(x) { return S.field.x + (x - oldField.x) * sx; }
      function my(y) { return S.field.y + (y - oldField.y) * sy; }
      S.tee = { x: mx(oldTee.x), y: my(oldTee.y) };
      S.ball.x = mx(oldBall.x);
      S.ball.y = my(oldBall.y);
      S.ball.vx *= sx;
      S.ball.vy *= sy;
      S.hole.x = mx(oldHole.x);
      S.hole.y = my(oldHole.y);
      S.hole.r = holeRadiusFor(S.level);
      S.posts = [];
      for (var p = 0; p < oldPosts.length; p++) {
        S.posts.push({ x: mx(oldPosts[p].x), y: my(oldPosts[p].y), r: S.postR, hit: oldPosts[p].hit });
      }
      S.trail = [];
      S.lastTrail = null;
    }
    draw(HKX.now());
  });

  /* 초기 화면(대기) — 뒤에 필드 한 판을 그려 둔다 */
  metrics();
  setupHole();
  updateHud();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    metrics();
    var posts = [];
    for (var i = 0; i < S.posts.length; i++) {
      posts.push({ x: S.posts[i].x, y: S.posts[i].y, r: S.posts[i].r });
    }
    return {
      phase: S.phase,
      holes: S.holes,
      putts: S.putts,
      level: S.level,
      timeLeft: S.timeLeft,
      duration: DURATION,
      ball: { x: S.ball.x, y: S.ball.y, vx: S.ball.vx, vy: S.ball.vy, moving: S.ball.moving },
      tee: { x: S.tee.x, y: S.tee.y },
      hole: { x: S.hole.x, y: S.hole.y, r: S.hole.r },
      posts: posts,
      field: { x: S.field.x, y: S.field.y, w: S.field.w, h: S.field.h },
      aim: { active: S.aim.active, mode: S.aim.mode, angle: S.aim.angle, power: S.aim.power, charging: S.charging },
      keyAngle: S.keyAngle,
      dragMax: S.dragMax,
      maxSpeed: S.maxSpeed,
      friction: K,
      stopV: S.stopV,
      travelFull: (S.maxSpeed / K) * TRAVEL_EFF,
      sunkTimer: S.sunkTimer,
      view: { w: view.w, h: view.h }
    };
  };
})();
