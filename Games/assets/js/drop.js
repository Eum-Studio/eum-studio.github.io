/* ==========================================================================
   하루이음 — assets/js/drop.js
   동적 게임 ⑲ 한 줄 떨구기 (핀볼 떨구기 · 플링코)
   --------------------------------------------------------------------------
   * 보드 위쪽을 좌우로 오가는 런처를 탭(또는 Space)해 공을 떨굽니다.
     공은 중력으로 떨어지며 핀(원형 못)에 부딪혀 튕기고, 아래 다섯 점수 칸
     (30 · 60 · 150 · 60 · 30) 중 한 곳에 들어가 점수가 됩니다.
   * 한 판에 공 12개(S.ballsLeft). 핀에 한 번 맞을 때마다 +2점, 가운데 150점
     칸이 가장 높습니다. 12개의 공이 모두 들어가면 한 판이 끝나고, 점수가
     기록(클수록 좋음)입니다.
   * 조작: 화면 탭/클릭(떨구기) · Space/Enter(떨구기) · ←/→(A/D)(런처 직접 이동,
     누르는 동안 자동 왕복이 멈춥니다)
   * 기존 18종(벽돌깨기·퍼팅·뱀·두더지·블록·리듬·사격·추적·색맞춤·쌓기·기억·
     균형·받기·회피·도약·반응·타이밍·점프)과 겹치지 않는 '핀 사이로 공을
     떨구는' 메커니즘입니다.
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("dropStage");
  if (!board) return;

  var view = new HKX.Stage("dropCanvas");
  var overlay = document.getElementById("dropOverlay");
  var startBtn = document.getElementById("dropStart");
  var stopBtn = document.getElementById("dropStop");
  var hudScore = document.getElementById("dropScore");
  var hudBalls = document.getElementById("dropBalls");

  var BALLS = 12;
  var VALUES = [30, 60, 150, 60, 30];
  var PEG_POINTS = 2;
  var G_RATIO = 3.0;          /* 중력 = 3.0 × 보드 높이(px/s²) */
  var PEG_E = 0.62;           /* 핀 반발 계수 */
  var PEG_FRIC = 0.90;        /* 핀 접선 마찰(작을수록 미끄러짐) */
  var WALL_E = 0.55;          /* 좌우 벽 반발 계수 */
  var SUBSTEP = 0.003;        /* 물리 세분화(초) — 핀을 뚫지 않게 */
  var RELOAD = 0.40;          /* 공이 들어간 뒤 다음 공까지(초) */
  var END_DELAY = 0.80;       /* 마지막 공 뒤 결과 카드까지(초) */
  var LAUNCH_RATIO = 0.52;    /* 런처 왕복 속도 = 0.52 × 보드 너비(px/s) */
  var KEY_RATIO = 0.78;       /* ←/→ 직접 이동 속도 = 0.78 × 보드 너비(px/s) */
  var MAX_AGE = 8.0;          /* 이 시간을 넘긴 공은 아래 칸으로 떨어뜨림(안전장치) */

  var S = {
    phase: "idle",       /* idle → running → over */
    score: 0,
    ballsLeft: BALLS,
    dropped: 0,
    landed: 0,
    centerHits: 0,
    pegHits: 0,
    reload: 0,
    endDelay: 0,
    board: { x: 0, y: 0, w: 0, h: 0 },
    railH: 24,
    bucketH: 48,
    bucketTop: 0,
    pegTop: 0,
    pegBottom: 0,
    pegR: 9,
    ballR: 6.5,
    pegs: [],
    buckets: [],
    launcher: { x: 0, y: 0, w: 36, h: 18, dir: 1 },
    ball: { active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, stall: 0, trail: [], hit: {} },
    particles: [],
    texts: [],
    shake: 0,
    keyL: false,
    keyR: false
  };
  var rafId = 0;
  var lastFrame = 0;
  var lastPegSound = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    var m = HKX.clamp(Math.min(w, h) * 0.035, 8, 16);
    var bh = Math.max(120, h - m * 2);
    var bw = Math.min(Math.max(160, w - m * 2), bh * 1.12);
    S.board = { x: (w - bw) / 2, y: m, w: bw, h: bh };
    var B = S.board;

    S.railH = HKX.clamp(B.h * 0.085, 24, 44);
    S.bucketH = HKX.clamp(B.h * 0.19, 46, 100);
    S.bucketTop = B.y + B.h - S.bucketH;
    S.pegTop = B.y + S.railH + B.h * 0.045;
    S.pegBottom = S.bucketTop - B.h * 0.055;

    S.launcher.w = HKX.clamp(B.w * 0.13, 30, 56);
    S.launcher.h = HKX.clamp(S.railH * 0.60, 15, 26);
    S.launcher.y = B.y + S.railH * 0.52;

    buildPegs();
    buildBuckets();

    if (!S.launcher.x) S.launcher.x = B.x + B.w / 2;
    clampLauncher();
  }

  function clampLauncher() {
    var B = S.board;
    var lo = B.x + S.launcher.w / 2 + 2;
    var hi = Math.max(lo, B.x + B.w - S.launcher.w / 2 - 2);
    S.launcher.x = HKX.clamp(S.launcher.x, lo, hi);
  }

  function buildPegs() {
    var B = S.board;
    var cols = Math.round(HKX.clamp(B.w / 68, 5, 9));
    var rows = Math.round(HKX.clamp((S.pegBottom - S.pegTop) / ((B.w / cols) * 0.82), 4, 7));
    var spacing = B.w / cols;
    var pr = HKX.clamp(spacing * 0.16, 5.5, 10.5);
    var pegs = [];
    for (var r = 0; r < rows; r++) {
      var y = rows > 1 ? S.pegTop + (S.pegBottom - S.pegTop) * (r / (rows - 1)) : (S.pegTop + S.pegBottom) / 2;
      if (r % 2 === 0) {
        for (var i = 0; i < cols; i++) {
          pegs.push({ x: B.x + (i + 0.5) * spacing, y: y, r: pr, hitAt: -9999 });
        }
      } else {
        for (var j = 0; j < cols - 1; j++) {
          pegs.push({ x: B.x + (j + 1) * spacing, y: y, r: pr, hitAt: -9999 });
        }
      }
    }
    S.pegs = pegs;
    S.pegR = pr;
    S.ballR = HKX.clamp(spacing * 0.115, 5.0, 9.5);
  }

  function buildBuckets() {
    var B = S.board;
    var slotW = B.w / 5;
    var buckets = [];
    for (var i = 0; i < 5; i++) {
      buckets.push({
        x: B.x + i * slotW,
        w: slotW,
        value: VALUES[i],
        hits: 0,
        flashAt: -9999
      });
    }
    S.buckets = buckets;
  }

  function canDrop() {
    return S.phase === "running" && !S.ball.active && S.ballsLeft > 0 && S.reload <= 0 && S.endDelay <= 0;
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud() {
    var score = Math.round(S.score);
    if (hudScore) hudScore.textContent = score + "점";
    if (hudBalls) hudBalls.textContent = Math.max(0, S.ballsLeft) + "개";
    board.setAttribute("data-score", String(score));
    board.setAttribute("data-balls", String(Math.max(0, S.ballsLeft)));
  }

  /* ---------------------------------------------------------------- 시작·종료 */
  function startRun() {
    metrics();
    S.score = 0;
    S.ballsLeft = BALLS;
    S.dropped = 0;
    S.landed = 0;
    S.centerHits = 0;
    S.pegHits = 0;
    S.reload = 0;
    S.endDelay = 0;
    S.particles = [];
    S.texts = [];
    S.shake = 0;
    for (var i = 0; i < S.buckets.length; i++) {
      S.buckets[i].hits = 0;
      S.buckets[i].flashAt = -9999;
    }
    for (var p = 0; p < S.pegs.length; p++) S.pegs[p].hitAt = -9999;
    S.ball.active = false;
    S.ball.age = 0;
    S.ball.stall = 0;
    S.ball.trail = [];
    S.ball.hit = {};
    S.launcher.x = S.board.x + S.board.w / 2;
    S.launcher.dir = 1;
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "drop" });
    if (startBtn && startBtn.blur) startBtn.blur();
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function gradeOf(n) {
    if (n >= 1150) return "S";
    if (n >= 980) return "A";
    if (n >= 820) return "B";
    if (n >= 600) return "C";
    return "D";
  }

  function finishRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    S.ball.active = false;
    setPhase("over");
    var n = Math.round(S.score);
    var grade = gradeOf(n);
    var res = HKX.submit("drop", n, "max");
    HKX.finish({
      gameId: "drop",
      title: n + "점",
      emoji: "🎯 " + grade + " · " + n + "점",
      line: "점수 " + n + "점 · 가운데 칸 " + S.centerHits + "번 · 핀 맞힘 " + S.pegHits + "번 · 등급 " + grade +
        (res.record && n > 0 ? " · 최고 기록 갱신!" : (res.best ? " · 최고 " + HKX.format("drop", res.best) : "")),
      share: HK.shareLine("한 줄 떨구기", n + "점", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: res.record && n > 0 ? "win" : "ok"
    });
    draw(HKX.now());
  }

  /* ---------------------------------------------------------------- 효과 */
  function burst(x, y, count, color) {
    for (var i = 0; i < count; i++) {
      var a = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.15;
      var sp = 0.35 + Math.random() * 0.95;
      S.particles.push({
        x: x + (Math.random() - 0.5) * S.board.w * 0.05,
        y: y + (Math.random() - 0.5) * S.board.h * 0.02,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 1.5 + Math.random() * 2.6,
        color: color,
        age: 0,
        life: 0.42 + Math.random() * 0.28,
        max: 0.70
      });
    }
    if (S.particles.length > 160) S.particles.splice(0, S.particles.length - 160);
  }

  /* ---------------------------------------------------------------- 놓기·넣기 */
  function dropBall() {
    if (!canDrop()) return;
    var B = S.board;
    var b = S.ball;
    S.ballsLeft -= 1;
    S.dropped += 1;
    b.active = true;
    b.x = S.launcher.x;
    b.y = S.launcher.y + S.launcher.h * 0.5 + S.ballR + 1;
    b.vx = (Math.random() - 0.5) * 0.04 * B.w;
    b.vy = 0.10 * B.h;
    b.age = 0;
    b.stall = 0;
    b.trail = [];
    b.hit = {};
    HK.sound.play("tap");
    updateHud();
  }

  function landBall(idx) {
    var now = HKX.now();
    var slot = S.buckets[idx];
    var value = slot.value;
    var isCenter = idx === 2;
    S.score += value;
    slot.hits += 1;
    slot.flashAt = now;
    S.landed += 1;
    if (isCenter) S.centerHits += 1;
    S.ball.active = false;
    S.ball.trail = [];
    S.shake = Math.min(1, S.shake + (isCenter ? 0.55 : 0.22));
    burst(slot.x + slot.w / 2, S.bucketTop + S.bucketH * 0.40, isCenter ? 22 : 10, isCenter ? "#ffd166" : "#9ff6ec");
    S.texts.push({
      x: slot.x + slot.w / 2,
      y: S.bucketTop + S.bucketH * 0.26,
      text: "+" + value,
      color: isCenter ? "#ffe28a" : "#ffffff",
      age: 0, life: 0.85, max: 0.85
    });
    HK.sound.play(isCenter ? "ok" : "tap");
    updateHud();
    if (S.ballsLeft <= 0) S.endDelay = END_DELAY;
    else S.reload = RELOAD;
  }

  /* ---------------------------------------------------------------- 물리 */
  function stepBall(h, now) {
    var b = S.ball;
    var B = S.board;
    var r = S.ballR;

    b.age += h;
    b.vy += G_RATIO * B.h * h;
    b.x += b.vx * h;
    b.y += b.vy * h;

    /* 좌우 벽·천장 */
    if (b.x - r < B.x) { b.x = B.x + r; b.vx = Math.abs(b.vx) * WALL_E; }
    else if (b.x + r > B.x + B.w) { b.x = B.x + B.w - r; b.vx = -Math.abs(b.vx) * WALL_E; }
    if (b.y - r < B.y) { b.y = B.y + r; b.vy = Math.abs(b.vy) * 0.5; }

    /* 핀 */
    var span = r + S.pegR;
    for (var i = 0; i < S.pegs.length; i++) {
      var p = S.pegs[i];
      var dx = b.x - p.x;
      var dy = b.y - p.y;
      var d2 = dx * dx + dy * dy;
      if (d2 >= span * span) continue;
      var d = Math.sqrt(d2) || 0.000001;
      var nx = dx / d;
      var ny = dy / d;
      b.x = p.x + nx * (span + 0.4);
      b.y = p.y + ny * (span + 0.4);
      var vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= (1 + PEG_E) * vn * nx;
        b.vy -= (1 + PEG_E) * vn * ny;
        var tx = -ny;
        var ty = nx;
        var vt = b.vx * tx + b.vy * ty;
        b.vx -= vt * (1 - PEG_FRIC) * tx;
        b.vy -= vt * (1 - PEG_FRIC) * ty;
      }
      /* 핀에 정수리로 떨어져 제자리에 멈추지 않도록 살짝 옆으로 흘림 */
      if (Math.abs(nx) < 0.12) {
        b.vx += (Math.random() < 0.5 ? -1 : 1) * 0.18 * B.h;
      }
      p.hitAt = now;
      if (!b.hit[i]) {
        b.hit[i] = true;
        S.score += PEG_POINTS;
        S.pegHits += 1;
        updateHud();
        if (now - lastPegSound > 45) {
          lastPegSound = now;
          HK.sound.play("type");
        }
      }
    }

    /* 속도 상한 */
    var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    var cap = 2.6 * B.h;
    if (sp > cap) { b.vx *= cap / sp; b.vy *= cap / sp; }

    /* 궤적 */
    if (!b.trail.length || Math.hypot(b.x - b.trail[b.trail.length - 1].x, b.y - b.trail[b.trail.length - 1].y) > r * 0.9) {
      b.trail.push({ x: b.x, y: b.y, life: 0.22, max: 0.22, r: r * 0.8 });
      if (b.trail.length > 12) b.trail.shift();
    }

    /* 점수 칸에 들어감 */
    var capY = S.bucketTop + S.bucketH * 0.42;
    if (sp < 0.05 * B.h) b.stall += h; else b.stall = 0;
    if (b.y + r >= capY || b.age > MAX_AGE || b.stall > 0.45) {
      var idx = HKX.clamp(Math.floor((b.x - B.x) / (B.w / 5)), 0, 4);
      landBall(idx);
      return true;
    }
    return false;
  }

  function stepFx(dt) {
    for (var i = S.particles.length - 1; i >= 0; i--) {
      var pt = S.particles[i];
      pt.age += dt;
      if (pt.age >= pt.life) { S.particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt * 60;
      pt.y += pt.vy * dt * 60;
      pt.vy += dt * 2.4;
    }
    for (var j = S.texts.length - 1; j >= 0; j--) {
      S.texts[j].age += dt;
      if (S.texts[j].age >= S.texts[j].life) S.texts.splice(j, 1);
    }
    var trail = S.ball.trail;
    for (var k = trail.length - 1; k >= 0; k--) {
      trail[k].life -= dt;
      if (trail[k].life <= 0) trail.splice(k, 1);
    }
  }

  function step(dt) {
    var now = HKX.now();
    var B = S.board;
    var L = S.launcher;
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 4);

    /* 런처: ←/→를 누르는 동안은 직접 이동, 아니면 자동 왕복 */
    if (S.keyL || S.keyR) {
      var kv = B.w * KEY_RATIO * dt;
      if (S.keyL) L.x -= kv;
      if (S.keyR) L.x += kv;
      L.dir = S.keyL ? -1 : 1;
    } else {
      L.x += L.dir * B.w * LAUNCH_RATIO * dt;
    }
    clampLauncher();
    if (L.x <= B.x + L.w / 2 + 2.01) L.dir = 1;
    else if (L.x >= B.x + B.w - L.w / 2 - 2.01) L.dir = -1;

    if (S.reload > 0) S.reload = Math.max(0, S.reload - dt);

    if (S.endDelay > 0) {
      S.endDelay -= dt;
      stepFx(dt);
      if (S.endDelay <= 0) finishRun();
      return;
    }

    if (S.ball.active) {
      var steps = Math.max(1, Math.ceil(dt / SUBSTEP));
      var hstep = dt / steps;
      for (var i = 0; i < steps; i++) {
        if (stepBall(hstep, now)) break;
        if (S.phase !== "running") return;
      }
    }
    stepFx(dt);
  }

  /* ---------------------------------------------------------------- 그리기 */
  function drawBall(ctx, x, y, r) {
    ctx.save();
    ctx.shadowColor = "rgba(34,224,208,.7)";
    ctx.shadowBlur = 12;
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.5, "#9ff6ec");
    g.addColorStop(1, "#22b8cf");
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  function drawBuckets(ctx, t) {
    var B = S.board;
    var top = S.bucketTop;
    var bottom = B.y + B.h - 2;
    var gap = HKX.clamp(B.w * 0.012, 3, 6);
    for (var i = 0; i < S.buckets.length; i++) {
      var b = S.buckets[i];
      var x = b.x + gap;
      var w = b.w - gap * 2;
      var h = bottom - top;
      var isCenter = i === 2;
      var isInner = i === 1 || i === 3;
      var flash = b.flashAt > 0 ? Math.max(0, 1 - (t - b.flashAt) / 420) : 0;
      var r = Math.min(w * 0.22, h * 0.3);
      var g = ctx.createLinearGradient(x, top, x, bottom);
      if (isCenter) {
        g.addColorStop(0, "rgba(255, 209, 102, .92)");
        g.addColorStop(1, "rgba(150, 100, 16, .92)");
      } else if (isInner) {
        g.addColorStop(0, "rgba(34, 184, 207, .78)");
        g.addColorStop(1, "rgba(14, 74, 96, .9)");
      } else {
        g.addColorStop(0, "rgba(96, 110, 190, .62)");
        g.addColorStop(1, "rgba(38, 48, 96, .9)");
      }
      ctx.save();
      HKX.roundRect(ctx, x, top, w, h, r);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = isCenter ? "rgba(255, 240, 190, .55)" : "rgba(255,255,255,.20)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (flash > 0) {
        HKX.roundRect(ctx, x, top, w, h, r);
        ctx.fillStyle = "rgba(255,255,255," + (0.5 * flash).toFixed(3) + ")";
        ctx.fill();
      }
      /* 점수 숫자 */
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = isCenter ? "#2b1a00" : "rgba(255,255,255,.94)";
      ctx.font = HKX.font(HKX.clamp(B.w * 0.048, 13, 27), 900);
      ctx.shadowColor = isCenter ? "rgba(255,255,255,.35)" : "rgba(0,0,0,.35)";
      ctx.shadowBlur = 3;
      ctx.fillText(String(b.value), x + w / 2, top + h * 0.64);
      ctx.shadowBlur = 0;
      /* 칸 이름(작게) */
      ctx.fillStyle = isCenter ? "rgba(60, 38, 0, .8)" : "rgba(255,255,255,.55)";
      ctx.font = HKX.font(HKX.clamp(B.w * 0.026, 9, 13), 800);
      ctx.fillText(isCenter ? "가운데" : (isInner ? "안쪽" : "바깥"), x + w / 2, top + h * 0.26);
      /* 맞은 횟수 작은 표시 */
      if (b.hits > 0) {
        ctx.fillStyle = isCenter ? "rgba(60, 38, 0, .72)" : "rgba(255,255,255,.7)";
        ctx.font = HKX.font(HKX.clamp(B.w * 0.024, 8.5, 12), 800);
        ctx.fillText("×" + b.hits, x + w / 2, top + h * 0.9);
      }
      ctx.restore();
    }
    /* 칸 구분선 */
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,.16)";
    ctx.lineWidth = Math.max(1, B.w * 0.003);
    for (var k = 1; k < 5; k++) {
      var dx = B.x + (B.w / 5) * k;
      ctx.beginPath();
      ctx.moveTo(dx, top - B.h * 0.02);
      ctx.lineTo(dx, bottom);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPegs(ctx, t) {
    for (var i = 0; i < S.pegs.length; i++) {
      var p = S.pegs[i];
      var hit = p.hitAt > 0 ? Math.max(0, 1 - (t - p.hitAt) / 260) : 0;
      var r = p.r * (1 + hit * 0.38);
      ctx.save();
      ctx.shadowColor = hit > 0 ? "rgba(255, 236, 170, .95)" : "rgba(124, 199, 255, .55)";
      ctx.shadowBlur = 6 + hit * 16;
      var g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.55, hit > 0 ? "#ffe9a8" : "#bfe3ff");
      g.addColorStop(1, hit > 0 ? "#ffd166" : "#4f7cc7");
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
      if (hit > 0) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 238, 180," + (0.65 * hit).toFixed(3) + ")";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 3 + (1 - hit) * 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawLauncher(ctx, t) {
    var B = S.board;
    var L = S.launcher;
    var x = L.x - L.w / 2;
    var y = L.y - L.h / 2;
    var ready = canDrop();

    /* 레일 */
    ctx.save();
    ctx.strokeStyle = "rgba(164,176,255,.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(B.x + 6, L.y);
    ctx.lineTo(B.x + B.w - 6, L.y);
    ctx.stroke();
    ctx.restore();

    /* 아래로 내려가는 안내선 */
    if (ready) {
      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = "rgba(159, 246, 236, .34)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(L.x, y + L.h + 2);
      ctx.lineTo(L.x, B.y + B.h * 0.30);
      ctx.stroke();
      ctx.restore();
    }

    /* 발광 */
    ctx.save();
    var glow = ctx.createRadialGradient(L.x, L.y, 2, L.x, L.y, L.w * 0.95);
    glow.addColorStop(0, ready ? "rgba(34,224,208,.34)" : "rgba(124,140,247,.18)");
    glow.addColorStop(1, "rgba(34,224,208,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(L.x - L.w * 1.1, L.y - L.w * 0.55, L.w * 2.2, L.w * 1.1);
    ctx.restore();

    /* 몸통 */
    ctx.save();
    var g = ctx.createLinearGradient(x, 0, x + L.w, 0);
    g.addColorStop(0, "#7c8cf7");
    g.addColorStop(0.5, ready ? "#22e0d0" : "#55639a");
    g.addColorStop(1, "#22b8cf");
    ctx.shadowColor = ready ? "rgba(34,224,208,.55)" : "rgba(0,0,0,.35)";
    ctx.shadowBlur = ready ? 12 : 4;
    HKX.roundRect(ctx, x, y, L.w, L.h, L.h * 0.42);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    /* 윗면 하이라이트 */
    HKX.roundRect(ctx, x + L.h * 0.35, y + L.h * 0.16, L.w - L.h * 0.7, L.h * 0.26, L.h * 0.13);
    ctx.fillStyle = "rgba(255,255,255,.42)";
    ctx.fill();
    /* 아래쪽 입구 */
    HKX.roundRect(ctx, L.x - L.w * 0.16, y + L.h * 0.72, L.w * 0.32, L.h * 0.26, 3);
    ctx.fillStyle = "rgba(8, 12, 36, .55)";
    ctx.fill();
    ctx.restore();

    /* 기다리는 공 */
    if (ready) drawBall(ctx, L.x, L.y + L.h * 0.5 + S.ballR * 0.55, S.ballR * 0.95);
  }

  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;
    var B = S.board;

    ctx.save();
    if (S.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 5 * S.shake, (Math.random() - 0.5) * 5 * S.shake);
    }

    /* 배경 */
    var bg = ctx.createLinearGradient(0, 0, w * 0.4, h);
    bg.addColorStop(0, "#111433");
    bg.addColorStop(0.52, "#191d45");
    bg.addColorStop(1, "#0b0e26");
    ctx.fillStyle = bg;
    ctx.fillRect(-12, -12, w + 24, h + 24);

    /* 위쪽에서 내려오는 은은한 빛 */
    var spot = ctx.createRadialGradient(w / 2, 0, 8, w / 2, 0, h * 0.95);
    spot.addColorStop(0, "rgba(124, 140, 247, .20)");
    spot.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, w, h);

    /* 은은한 격자 — 보드 바깥 좌우 여백도 배경으로 마무리 */
    var grid = Math.max(24, Math.round(w / 12));
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,.035)";
    ctx.lineWidth = 1;
    for (var gx = grid; gx < w; gx += grid) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    }
    for (var gy = grid; gy < h; gy += grid) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }
    ctx.restore();

    /* 보드 판 */
    var radius = Math.min(20, B.h * 0.045);
    ctx.save();
    HKX.roundRect(ctx, B.x, B.y, B.w, B.h, radius);
    ctx.fillStyle = "rgba(7, 9, 28, .48)";
    ctx.fill();
    ctx.clip();
    var glow = ctx.createRadialGradient(B.x + B.w / 2, B.y, 8, B.x + B.w / 2, B.y, B.h * 0.95);
    glow.addColorStop(0, "rgba(124, 140, 247, .16)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(B.x, B.y, B.w, B.h);
    ctx.restore();

    /* 보드 테두리 */
    ctx.save();
    ctx.shadowColor = "rgba(124, 140, 247, .32)";
    ctx.shadowBlur = 10;
    HKX.roundRect(ctx, B.x, B.y, B.w, B.h, radius);
    ctx.strokeStyle = "rgba(164, 176, 255, .32)";
    ctx.lineWidth = Math.max(1.6, h * 0.005);
    ctx.stroke();
    ctx.restore();

    /* 점수 칸이 놓일 아래 띠의 어두운 바탕 */
    ctx.save();
    ctx.fillStyle = "rgba(4, 6, 20, .35)";
    ctx.fillRect(B.x + 1, S.bucketTop - B.h * 0.02, B.w - 2, B.h - (S.bucketTop - B.y) + 1);
    ctx.restore();

    drawBuckets(ctx, t);
    drawPegs(ctx, t);

    /* 공 궤적 */
    for (var ti = 0; ti < S.ball.trail.length; ti++) {
      var tr = S.ball.trail[ti];
      var tk = tr.life / tr.max;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r * (0.45 + 0.55 * tk), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(159, 246, 236," + (0.26 * tk).toFixed(3) + ")";
      ctx.fill();
    }

    drawLauncher(ctx, t);
    if (S.ball.active) drawBall(ctx, S.ball.x, S.ball.y, S.ballR);

    /* 파편 */
    for (var pi = 0; pi < S.particles.length; pi++) {
      var pt = S.particles[pi];
      var pk = pt.age / pt.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - pk);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1 - pk * 0.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* 점수 문구 */
    for (var xi = 0; xi < S.texts.length; xi++) {
      var tx = S.texts[xi];
      var xk = tx.age / tx.life;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - xk) * 1.7);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = tx.color;
      ctx.font = HKX.font(HKX.clamp(B.w * 0.062, 15, 34), 900);
      ctx.shadowColor = "rgba(0,0,0,.5)";
      ctx.shadowBlur = 4;
      ctx.fillText(tx.text, tx.x, tx.y - xk * B.h * 0.07);
      ctx.restore();
    }

    /* 첫 공 안내 */
    if (S.phase === "running" && S.dropped === 0 && S.ball.active === false) {
      ctx.save();
      var hint = "탭 또는 Space로 떨구기";
      var hf = HKX.clamp(B.w * 0.036, 11, 16);
      ctx.font = HKX.font(hf, 700);
      var hw = ctx.measureText(hint).width + 22;
      var hh = hf * 1.9;
      var hy = S.launcher.y + S.launcher.h + S.ballR * 2.2 + hh * 0.2;
      HKX.roundRect(ctx, B.x + B.w / 2 - hw / 2, hy, hw, hh, hh / 2);
      ctx.fillStyle = "rgba(8, 12, 36, .78)";
      ctx.fill();
      ctx.strokeStyle = "rgba(159, 246, 236, .35)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,.86)";
      ctx.fillText(hint, B.x + B.w / 2, hy + hh / 2 + 0.5);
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
    if (S.phase === "running") {
      dropBall();
    } else {
      startRun();
    }
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      S.keyL = true;
      if (S.phase === "running") e.preventDefault();
      return;
    }
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      S.keyR = true;
      if (S.phase === "running") e.preventDefault();
      return;
    }
    if (e.key === " " || e.key === "Enter") {
      if (S.phase === "running") {
        e.preventDefault();
        if (e.repeat) return;
        dropBall();
      } else {
        e.preventDefault();
        if (e.repeat) return;
        startRun();
      }
    }
  });

  document.addEventListener("keyup", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") S.keyL = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") S.keyR = false;
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") {
      if (stopBtn.blur) stopBtn.blur();
      finishRun();
    }
  });

  /* 창 크기 변화: 보드·핀·칸·런처·공 위치를 새 무대 비율(4:3·16:10)에 맞춰 다시 잡는다 */
  view.onResize.push(function () {
    var oldB = { x: S.board.x, y: S.board.y, w: S.board.w, h: S.board.h };
    var u = oldB.w > 0 ? (S.launcher.x - oldB.x) / oldB.w : 0.5;
    var oldBall = { x: S.ball.x, y: S.ball.y, vx: S.ball.vx, vy: S.ball.vy };
    var oldPegHit = [];
    var oldBucketHits = [];
    var oldBucketFlash = [];
    for (var i = 0; i < S.pegs.length; i++) oldPegHit.push(S.pegs[i].hitAt);
    for (var j = 0; j < S.buckets.length; j++) {
      oldBucketHits.push(S.buckets[j].hits);
      oldBucketFlash.push(S.buckets[j].flashAt);
    }
    metrics();
    for (var p = 0; p < S.pegs.length; p++) S.pegs[p].hitAt = p < oldPegHit.length ? oldPegHit[p] : -9999;
    for (var b = 0; b < S.buckets.length; b++) {
      S.buckets[b].hits = b < oldBucketHits.length ? oldBucketHits[b] : 0;
      S.buckets[b].flashAt = b < oldBucketFlash.length ? oldBucketFlash[b] : -9999;
    }
    S.launcher.x = S.board.x + u * S.board.w;
    clampLauncher();
    if (oldB.w > 0 && oldB.h > 0) {
      var sx = S.board.w / oldB.w;
      var sy = S.board.h / oldB.h;
      if (S.ball.active) {
        S.ball.x = S.board.x + (oldBall.x - oldB.x) * sx;
        S.ball.y = S.board.y + (oldBall.y - oldB.y) * sy;
        S.ball.vx *= sy;
        S.ball.vy *= sy;
      }
      S.ball.trail = [];
    }
    draw(HKX.now());
  });

  /* 초기 화면(대기) — 보드와 핀을 그려 둔다 */
  metrics();
  S.launcher.x = S.board.x + S.board.w / 2;
  updateHud();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    var pegs = [];
    for (var i = 0; i < S.pegs.length; i++) pegs.push({ x: S.pegs[i].x, y: S.pegs[i].y, r: S.pegs[i].r });
    var buckets = [];
    for (var j = 0; j < S.buckets.length; j++) {
      buckets.push({ x: S.buckets[j].x, w: S.buckets[j].w, value: S.buckets[j].value, hits: S.buckets[j].hits });
    }
    return {
      phase: S.phase,
      score: S.score,
      ballsLeft: S.ballsLeft,
      dropped: S.dropped,
      landed: S.landed,
      centerHits: S.centerHits,
      pegHits: S.pegHits,
      reload: S.reload,
      endDelay: S.endDelay,
      launcher: { x: S.launcher.x, y: S.launcher.y, w: S.launcher.w, h: S.launcher.h, dir: S.launcher.dir },
      ball: { active: S.ball.active, x: S.ball.x, y: S.ball.y, vx: S.ball.vx, vy: S.ball.vy, r: S.ballR, age: S.ball.age },
      board: { x: S.board.x, y: S.board.y, w: S.board.w, h: S.board.h },
      bucketTop: S.bucketTop,
      bucketH: S.bucketH,
      pegR: S.pegR,
      ballR: S.ballR,
      pegs: pegs,
      buckets: buckets,
      view: { w: view.w, h: view.h }
    };
  };
})();
