/* ==========================================================================
   하루이음 — assets/js/brick.js
   동적 게임 ⑱ 한 줄 깨기 (패들 벽돌 깨기 · 브레이크아웃)
   --------------------------------------------------------------------------
   * 아래 패들을 좌우로 움직여 공을 튕겨 위쪽 벽돌을 깹니다. 공이 패들에
     맞은 위치에 따라 나가는 각도가 달라지고, 벽돌을 연달아 깨면 콤보가
     쌓여 점수 배수가 올라갑니다(최대 5배).
   * 한 판에 공이 세 번(S.lives) 주어집니다. 벽돌을 모두 깨면 단계 클리어
     보너스를 받고 다음 단계로 넘어가며, 단계마다 배치가 바뀌고 공이
     조금씩 빨라집니다. 점수가 기록(클수록 좋음)입니다.
   * 조작: 화면 드래그·마우스 이동(패들) · 탭/Space(발사) · ←/→(A/D)
   * 기존 17종(퍼팅·뱀·두더지·블록·리듬·사격·추적·색맞춤·쌓기·기억·균형·
     받기·회피·도약·반응·타이밍·점프)과 겹치지 않는 '패들로 공을 튕겨
     벽돌을 깨는' 메커니즘입니다.
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("brickStage");
  if (!board) return;

  var view = new HKX.Stage("brickCanvas");
  var overlay = document.getElementById("brickOverlay");
  var startBtn = document.getElementById("brickStart");
  var stopBtn = document.getElementById("brickStop");
  var hudScore = document.getElementById("brickScore");
  var hudLives = document.getElementById("brickLives");
  var hudLevel = document.getElementById("brickLevel");

  var START_LIVES = 3;
  var MAX_MULT = 5;
  var SERVE_DELAY = 1.0;      /* 공이 패들 위에서 기다리는 시간(초) */
  var LOSE_DELAY = 0.9;       /* 공을 흘린 뒤 다음 공까지(초) */
  var LEVEL_DELAY = 0.9;      /* 단계 클리어 뒤 다음 단계까지(초) */
  var SPEED_RATIO = 1.02;     /* 기본 공 속도 = 1.02 × 필드 높이(px/s) */
  var PADDLE_ANGLE = 1.02;    /* 패들 끝에 맞을 때 최대 각도(rad, 위쪽 기준) */
  var SUBSTEP = 0.004;        /* 물리 세분화(초) — 벽돌을 뚫지 않게 */
  var BRICK_COLORS = ["#ff8f8f", "#ffb86b", "#ffe066", "#7bf1c4", "#7cc7ff", "#c4a1ff"];

  var S = {
    phase: "idle",       /* idle → running → over */
    score: 0,
    lives: START_LIVES,
    level: 1,
    combo: 0,
    bestMult: 1,
    broken: 0,           /* 이번 단계에서 깬 벽돌 */
    brokenTotal: 0,      /* 한 판 전체에서 깬 벽돌 */
    bricks: [],
    cols: 6,
    rows: 4,
    field: { x: 0, y: 0, w: 0, h: 0 },
    paddle: { x: 0, y: 0, w: 0, h: 0, hitAt: -9999 },
    ball: { x: 0, y: 0, vx: 0, vy: 0, r: 6, stuck: true },
    serveDelay: 0,
    levelClear: 0,
    shake: 0,
    particles: [],
    texts: [],
    trail: [],
    lastTrail: null,
    keyL: false,
    keyR: false,
    dragging: false,
    baseSpeed: 0,
    speed: 0
  };
  var rafId = 0;
  var lastFrame = 0;
  var lastHitSound = 0;

  /* ------------------------------------------------------------------ 배치 */
  function currentSpeed() {
    var f = 1 + 0.07 * (S.level - 1) + Math.min(0.35, S.brokenTotal * 0.004);
    return S.baseSpeed * Math.min(1.75, f);
  }

  function clampPaddle() {
    var F = S.field;
    S.paddle.x = HKX.clamp(S.paddle.x, F.x + S.paddle.w / 2, Math.max(F.x + S.paddle.w / 2, F.x + F.w - S.paddle.w / 2));
  }

  function metrics() {
    var w = view.w;
    var h = view.h;
    var m = Math.max(8, Math.min(w, h) * 0.03);
    S.field = { x: m, y: m, w: Math.max(60, w - m * 2), h: Math.max(60, h - m * 2) };
    var F = S.field;
    S.paddle.w = HKX.clamp(F.w * 0.26, 68, 150);
    S.paddle.h = HKX.clamp(F.h * 0.030, 9, 15);
    S.paddle.y = F.y + F.h - S.paddle.h - Math.max(4, F.h * 0.04);
    if (!S.paddle.x) S.paddle.x = F.x + F.w / 2;
    clampPaddle();
    S.ball.r = HKX.clamp(Math.min(F.w, F.h) * 0.026, 5.5, 10);
    S.baseSpeed = F.h * SPEED_RATIO;
    S.speed = currentSpeed();
  }

  function gridMetrics() {
    var F = S.field;
    var pad = Math.max(4, F.w * 0.02);
    var gap = HKX.clamp(F.w * 0.013, 4, 7);
    var cols = HKX.clamp(Math.round((F.w - pad * 2) / 70), 6, 9);
    var rows = Math.min(6, 3 + S.level);
    var bw = (F.w - pad * 2 - gap * (cols - 1)) / cols;
    var bh = HKX.clamp(F.h * 0.062, 16, 28);
    var top = F.y + F.h * 0.085;
    return { pad: pad, gap: gap, cols: cols, rows: rows, bw: bw, bh: bh, top: top };
  }

  function buildLevel() {
    var F = S.field;
    var g = gridMetrics();
    S.cols = g.cols;
    S.rows = g.rows;
    var pattern = (S.level - 1) % 5;
    var bricks = [];
    for (var r = 0; r < g.rows; r++) {
      for (var c = 0; c < g.cols; c++) {
        var on = true;
        if (pattern === 1) on = ((r + c) % 2 === 0);                                  /* 체커 */
        else if (pattern === 2) on = (Math.abs(c - (g.cols - 1) / 2) + Math.abs(r - (g.rows - 1) / 2) * 0.75 <= (g.cols - 1) / 2 + 0.1); /* 다이아몬드 */
        else if (pattern === 3) on = (c % 2 === 0) || r === 0;                         /* 기둥 + 윗줄 */
        else if (pattern === 4) on = ((r + c) % 3 !== 0);                              /* 대각선 */
        if (!on) continue;
        var hp = 1;
        if (S.level >= 2 && ((r * 7 + c * 5 + S.level * 3) % 9 === 0)) hp = 2;
        bricks.push({
          x: F.x + g.pad + c * (g.bw + g.gap),
          y: g.top + r * (g.bh + g.gap),
          w: g.bw,
          h: g.bh,
          hp: hp,
          maxHp: hp,
          alive: true,
          color: BRICK_COLORS[(r + S.level) % BRICK_COLORS.length],
          hitAt: 0
        });
      }
    }
    S.bricks = bricks;
    S.broken = 0;
  }

  function remainingBricks() {
    var n = 0;
    for (var i = 0; i < S.bricks.length; i++) if (S.bricks[i].alive) n++;
    return n;
  }

  function multiplier() {
    var n = 1 + Math.floor(Math.max(0, S.combo - 1) / 2);
    return Math.min(MAX_MULT, n);
  }

  function resetBall() {
    S.ball.stuck = true;
    S.ball.x = S.paddle.x;
    S.ball.y = S.paddle.y - S.ball.r - 1;
    S.ball.vx = 0;
    S.ball.vy = 0;
    S.trail = [];
    S.lastTrail = null;
  }

  function launchBall() {
    if (S.phase !== "running" || !S.ball.stuck || S.levelClear > 0) return;
    var ang = Math.random() * 0.7 - 0.35;   /* 위쪽 기준 ±20도 안팎 */
    S.ball.vx = Math.sin(ang) * S.speed;
    S.ball.vy = -Math.cos(ang) * S.speed;
    S.ball.stuck = false;
    S.serveDelay = 0;
    S.lastTrail = null;
    HK.sound.play("type");
  }

  function syncSpeed() {
    var sp = currentSpeed();
    S.speed = sp;
    if (!S.ball.stuck) {
      var mag = Math.hypot(S.ball.vx, S.ball.vy) || 1;
      S.ball.vx = S.ball.vx / mag * sp;
      S.ball.vy = S.ball.vy / mag * sp;
    }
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
    if (hudLives) hudLives.textContent = Math.max(0, S.lives) + "번";
    if (hudLevel) hudLevel.textContent = S.level + "단계";
    board.setAttribute("data-score", String(score));
    board.setAttribute("data-lives", String(Math.max(0, S.lives)));
    board.setAttribute("data-level", String(S.level));
  }

  /* ---------------------------------------------------------------- 시작·종료 */
  function startRun() {
    metrics();
    S.score = 0;
    S.lives = START_LIVES;
    S.level = 1;
    S.combo = 0;
    S.bestMult = 1;
    S.broken = 0;
    S.brokenTotal = 0;
    S.particles = [];
    S.texts = [];
    S.trail = [];
    S.lastTrail = null;
    S.shake = 0;
    S.levelClear = 0;
    S.paddle.x = S.field.x + S.field.w / 2;
    S.paddle.hitAt = -9999;
    buildLevel();
    S.speed = currentSpeed();
    resetBall();
    S.serveDelay = SERVE_DELAY;
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "brick" });
    if (startBtn && startBtn.blur) startBtn.blur();
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function gradeOf(n) {
    if (n >= 1500) return "S";
    if (n >= 800) return "A";
    if (n >= 400) return "B";
    if (n >= 100) return "C";
    return "D";
  }

  function finishRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    var n = Math.round(S.score);
    var grade = gradeOf(n);
    var res = HKX.submit("brick", n, "max");
    HKX.finish({
      gameId: "brick",
      title: n + "점",
      emoji: "🧱 " + grade + " · " + n + "점",
      line: "점수 " + n + "점 · 깬 벽돌 " + S.brokenTotal + "개 · 최고 콤보 x" + S.bestMult + " · 등급 " + grade +
        (res.record && n > 0 ? " · 최고 기록 갱신!" : (res.best ? " · 최고 " + HKX.format("brick", res.best) : "")),
      share: HK.shareLine("한 줄 깨기", n + "점", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: res.record && n > 0 ? "win" : "ok"
    });
    draw(HKX.now());
  }

  /* ---------------------------------------------------------------- 효과 */
  function burst(k, now, count) {
    var cx = k.x + k.w / 2;
    var cy = k.y + k.h / 2;
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = (0.4 + Math.random() * 0.9);
      S.particles.push({
        x: cx + (Math.random() - 0.5) * k.w * 0.5,
        y: cy + (Math.random() - 0.5) * k.h * 0.5,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.25,
        size: 1.4 + Math.random() * 2.6,
        color: k.color,
        age: 0,
        life: 0.42 + Math.random() * 0.22,
        max: 0.64
      });
    }
    if (S.particles.length > 160) S.particles.splice(0, S.particles.length - 160);
  }

  function wallFx(x, y, axis) {
    var now = HKX.now();
    if (now - lastHitSound > 60) {
      lastHitSound = now;
      HK.sound.play("type");
    }
    for (var i = 0; i < 3; i++) {
      S.particles.push({
        x: x, y: y,
        vx: (Math.random() - 0.5) * 0.5,
        vy: (axis === "h" ? 0.4 : (Math.random() - 0.5) * 0.5),
        size: 1.3 + Math.random() * 1.2,
        color: "rgba(190, 205, 255, 0.9)",
        age: 0, life: 0.24, max: 0.24
      });
    }
  }

  /* ---------------------------------------------------------------- 물리 */
  function hitBrick(k, now) {
    k.hp -= 1;
    k.hitAt = now;
    S.combo += 1;
    var mult = multiplier();
    if (mult > S.bestMult) S.bestMult = mult;
    if (k.hp <= 0) {
      k.alive = false;
      var base = k.maxHp >= 2 ? 20 : 10;
      var gain = base * mult;
      S.score += gain;
      S.broken += 1;
      S.brokenTotal += 1;
      S.shake = Math.min(1, S.shake + 0.28);
      burst(k, now, 13);
      S.texts.push({
        x: k.x + k.w / 2, y: k.y + k.h / 2,
        text: (mult > 1 ? "x" + mult + " " : "") + "+" + gain,
        color: "#fff3c4", age: 0, life: 0.7, max: 0.7
      });
      if (now - lastHitSound > 45) { lastHitSound = now; HK.sound.play("tap"); }
    } else {
      var part = 5 * mult;
      S.score += part;
      burst(k, now, 5);
      if (now - lastHitSound > 45) { lastHitSound = now; HK.sound.play("type"); }
    }
    syncSpeed();
    updateHud();
    if (remainingBricks() === 0) beginLevelClear();
  }

  function beginLevelClear() {
    var bonus = 100 * S.level;
    S.score += bonus;
    S.levelClear = LEVEL_DELAY;
    S.texts.push({
      x: S.field.x + S.field.w / 2, y: S.field.y + S.field.h * 0.46,
      text: "단계 클리어 +" + bonus, color: "#ffe066", age: 0, life: 0.95, max: 0.95
    });
    S.ball.stuck = true;
    S.ball.vx = 0;
    S.ball.vy = 0;
    S.ball.x = S.paddle.x;
    S.ball.y = S.paddle.y - S.ball.r - 1;
    S.trail = [];
    S.lastTrail = null;
    HK.sound.play("ok");
    updateHud();
  }

  function nextLevel() {
    S.levelClear = 0;
    S.level += 1;
    buildLevel();
    syncSpeed();
    resetBall();
    S.serveDelay = SERVE_DELAY;
    updateHud();
  }

  function loseLife() {
    S.combo = 0;
    S.lives -= 1;
    S.shake = 1;
    S.trail = [];
    S.lastTrail = null;
    if (S.lives <= 0) {
      S.lives = 0;
      finishRun();
      return;
    }
    HK.sound.play("wrong");
    resetBall();
    S.serveDelay = LOSE_DELAY;
    updateHud();
  }

  function physics(h, now) {
    var b = S.ball;
    var F = S.field;
    var r = b.r;
    var p = S.paddle;
    var prevY = b.y;

    b.x += b.vx * h;
    b.y += b.vy * h;

    /* 좌우 벽·천장 */
    if (b.x - r < F.x) { b.x = F.x + r; b.vx = Math.abs(b.vx); wallFx(b.x, b.y, "v"); }
    else if (b.x + r > F.x + F.w) { b.x = F.x + F.w - r; b.vx = -Math.abs(b.vx); wallFx(b.x, b.y, "v"); }
    if (b.y - r < F.y) { b.y = F.y + r; b.vy = Math.abs(b.vy); wallFx(b.x, b.y, "h"); }

    /* 패들: 이번 세부 단계에서 윗면을 위에서 아래로 지나갔는지 */
    if (b.vy > 0 && prevY + r <= p.y + 0.01 && b.y + r >= p.y) {
      if (Math.abs(b.x - p.x) <= p.w / 2 + r * 0.85) {
        var off = HKX.clamp((b.x - p.x) / (p.w / 2), -1, 1);
        var ang = off * PADDLE_ANGLE;
        if (Math.abs(off) < 0.06) ang = (Math.random() < 0.5 ? -1 : 1) * 0.09; /* 한가운데 맞아도 살짝 비껴가게 */
        b.y = p.y - r - 0.5;
        b.vx = Math.sin(ang) * S.speed;
        b.vy = -Math.cos(ang) * S.speed;
        p.hitAt = now;
        S.trail = [];
        S.lastTrail = null;
        HK.sound.play("tap");
        return false;
      }
    }

    /* 벽돌 */
    for (var i = 0; i < S.bricks.length; i++) {
      var k = S.bricks[i];
      if (!k.alive) continue;
      var cx = HKX.clamp(b.x, k.x, k.x + k.w);
      var cy = HKX.clamp(b.y, k.y, k.y + k.h);
      var dx = b.x - cx;
      var dy = b.y - cy;
      if (dx * dx + dy * dy > r * r) continue;
      var oL = (b.x + r) - k.x;
      var oR = (k.x + k.w) - (b.x - r);
      var oT = (b.y + r) - k.y;
      var oB = (k.y + k.h) - (b.y - r);
      var mX = Math.min(oL, oR);
      var mY = Math.min(oT, oB);
      if (mX < mY) {
        if (oL < oR) { b.x = k.x - r; b.vx = -Math.abs(b.vx); }
        else { b.x = k.x + k.w + r; b.vx = Math.abs(b.vx); }
      } else {
        if (oT < oB) { b.y = k.y - r; b.vy = -Math.abs(b.vy); }
        else { b.y = k.y + k.h + r; b.vy = Math.abs(b.vy); }
      }
      hitBrick(k, now);
      break;
    }
    if (S.phase !== "running" || S.levelClear > 0) return false;

    /* 공을 놓침 */
    if (b.y - r > F.y + F.h + 1) {
      loseLife();
      return true;
    }

    /* 궤적 */
    if (!S.lastTrail || Math.hypot(b.x - S.lastTrail.x, b.y - S.lastTrail.y) > r * 0.9) {
      S.trail.push({ x: b.x, y: b.y, life: 0.28, max: 0.28, r: r * 0.78 });
      if (S.trail.length > 14) S.trail.shift();
      S.lastTrail = { x: b.x, y: b.y };
    }
    return false;
  }

  /* ---------------------------------------------------------------- 진행 */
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
    for (var k = S.trail.length - 1; k >= 0; k--) {
      S.trail[k].life -= dt;
      if (S.trail[k].life <= 0) S.trail.splice(k, 1);
    }
  }

  function step(dt) {
    var now = HKX.now();
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 4);

    /* 키보드 패들 */
    if (S.keyL || S.keyR) {
      var vx = S.field.w * 1.35 * dt;
      if (S.keyL) S.paddle.x -= vx;
      if (S.keyR) S.paddle.x += vx;
      clampPaddle();
    }

    if (S.levelClear > 0) {
      S.levelClear -= dt;
      S.ball.x = S.paddle.x;
      S.ball.y = S.paddle.y - S.ball.r - 1;
      stepFx(dt);
      if (S.levelClear <= 0) nextLevel();
      return;
    }

    if (S.ball.stuck) {
      S.ball.x = S.paddle.x;
      S.ball.y = S.paddle.y - S.ball.r - 1;
      if (S.serveDelay > 0) {
        S.serveDelay -= dt;
        if (S.serveDelay <= 0) launchBall();
      }
      stepFx(dt);
      return;
    }

    var steps = Math.max(1, Math.ceil(dt / SUBSTEP));
    var hstep = dt / steps;
    for (var i = 0; i < steps; i++) {
      if (physics(hstep, now)) break;
      if (S.phase !== "running") return;
    }
    stepFx(dt);
  }

  /* ---------------------------------------------------------------- 그리기 */
  function drawBrick(ctx, k, t) {
    if (!k.alive) return;
    var r = Math.min(6, k.h * 0.32);
    var pulse = k.hitAt > 0 ? Math.max(0, 1 - (t - k.hitAt) / 150) : 0;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.35)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    HKX.roundRect(ctx, k.x, k.y, k.w, k.h, r);
    ctx.fillStyle = k.color;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    /* 윗면 광택 + 아래 그늘 */
    var gl = ctx.createLinearGradient(k.x, k.y, k.x, k.y + k.h);
    gl.addColorStop(0, "rgba(255,255,255,.42)");
    gl.addColorStop(0.45, "rgba(255,255,255,.05)");
    gl.addColorStop(1, "rgba(0,0,0,.24)");
    HKX.roundRect(ctx, k.x, k.y, k.w, k.h, r);
    ctx.fillStyle = gl;
    ctx.fill();

    /* 단단한 벽돌(두 번 맞혀야 깨짐) */
    if (k.maxHp >= 2) {
      ctx.save();
      HKX.roundRect(ctx, k.x + 1.5, k.y + 1.5, k.w - 3, k.h - 3, Math.max(2, r - 1));
      ctx.strokeStyle = "rgba(255,255,255,.7)";
      ctx.lineWidth = Math.max(1.2, k.h * 0.07);
      ctx.stroke();
      if (k.hp < k.maxHp) {
        ctx.beginPath();
        ctx.moveTo(k.x + k.w * 0.28, k.y + k.h * 0.12);
        ctx.lineTo(k.x + k.w * 0.5, k.y + k.h * 0.55);
        ctx.lineTo(k.x + k.w * 0.42, k.y + k.h * 0.9);
        ctx.moveTo(k.x + k.w * 0.5, k.y + k.h * 0.55);
        ctx.lineTo(k.x + k.w * 0.75, k.y + k.h * 0.32);
        ctx.strokeStyle = "rgba(20, 20, 44, .55)";
        ctx.lineWidth = Math.max(1, k.h * 0.06);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* 맞은 순간 번쩍임 */
    if (pulse > 0) {
      HKX.roundRect(ctx, k.x, k.y, k.w, k.h, r);
      ctx.fillStyle = "rgba(255,255,255," + (0.65 * pulse).toFixed(3) + ")";
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPaddle(ctx, t, h) {
    var p = S.paddle;
    var fresh = (t - p.hitAt) < 200;
    var x = p.x - p.w / 2;
    ctx.save();
    /* 패들 아래 은은한 빛 */
    var glow = ctx.createRadialGradient(p.x, p.y + p.h / 2, 2, p.x, p.y + p.h / 2, p.w * 0.72);
    glow.addColorStop(0, fresh ? "rgba(255,255,255,.34)" : "rgba(34,224,208,.26)");
    glow.addColorStop(1, "rgba(34,224,208,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - p.w, p.y - p.h * 0.8, p.w * 2, p.h * 2.6);

    var pg = ctx.createLinearGradient(x, 0, x + p.w, 0);
    pg.addColorStop(0, "#7c8cf7");
    pg.addColorStop(0.5, fresh ? "#ffffff" : "#22e0d0");
    pg.addColorStop(1, "#22b8cf");
    ctx.shadowColor = fresh ? "rgba(255,255,255,.75)" : "rgba(34,224,208,.55)";
    ctx.shadowBlur = fresh ? 22 : 12;
    HKX.roundRect(ctx, x, p.y, p.w, p.h, p.h / 2);
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    /* 윗면 하이라이트 */
    HKX.roundRect(ctx, x + p.h * 0.4, p.y + p.h * 0.18, p.w - p.h * 0.8, p.h * 0.28, p.h * 0.14);
    ctx.fillStyle = "rgba(255,255,255,.42)";
    ctx.fill();
    ctx.restore();
  }

  function drawBall(ctx) {
    var b = S.ball;
    var r = b.r;
    ctx.save();
    ctx.shadowColor = "rgba(34,224,208,.7)";
    ctx.shadowBlur = 14;
    var bg = ctx.createRadialGradient(b.x - r * 0.35, b.y - r * 0.4, r * 0.15, b.x, b.y, r);
    bg.addColorStop(0, "#ffffff");
    bg.addColorStop(0.5, "#9ff6ec");
    bg.addColorStop(1, "#22b8cf");
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();
  }

  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;
    var F = S.field;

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

    /* 은은한 격자 */
    var grid = Math.max(26, Math.round(w / 10));
    ctx.strokeStyle = "rgba(255,255,255,.038)";
    ctx.lineWidth = 1;
    for (var gx = grid; gx < w; gx += grid) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    }
    for (var gy = grid; gy < h; gy += grid) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }

    /* 필드 판 */
    var radius = Math.min(18, h * 0.04);
    ctx.save();
    HKX.roundRect(ctx, F.x, F.y, F.w, F.h, radius);
    ctx.fillStyle = "rgba(7, 9, 28, .42)";
    ctx.fill();
    ctx.clip();
    var glow = ctx.createRadialGradient(F.x + F.w / 2, F.y, 8, F.x + F.w / 2, F.y, F.h * 0.9);
    glow.addColorStop(0, "rgba(124, 140, 247, .17)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(F.x, F.y, F.w, F.h);
    ctx.restore();

    /* 필드 테두리 */
    ctx.save();
    ctx.shadowColor = "rgba(124, 140, 247, .32)";
    ctx.shadowBlur = 10;
    HKX.roundRect(ctx, F.x, F.y, F.w, F.h, radius);
    ctx.strokeStyle = "rgba(164, 176, 255, .32)";
    ctx.lineWidth = Math.max(1.6, h * 0.005);
    ctx.stroke();
    ctx.restore();

    /* 벽돌 */
    for (var i = 0; i < S.bricks.length; i++) drawBrick(ctx, S.bricks[i], t);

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

    /* 공 궤적 */
    for (var ti = 0; ti < S.trail.length; ti++) {
      var tr = S.trail[ti];
      var tk = tr.life / tr.max;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r * (0.45 + 0.55 * tk), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(159, 246, 236," + (0.26 * tk).toFixed(3) + ")";
      ctx.fill();
    }

    drawPaddle(ctx, t, h);
    drawBall(ctx);

    /* 점수·콤보 문구 */
    for (var xi = 0; xi < S.texts.length; xi++) {
      var tx = S.texts[xi];
      var xk = tx.age / tx.life;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - xk) * 1.7);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = tx.color;
      ctx.font = HKX.font(HKX.clamp(h * 0.05, 13, 23), 900);
      ctx.shadowColor = "rgba(0,0,0,.5)";
      ctx.shadowBlur = 4;
      ctx.fillText(tx.text, tx.x, tx.y - xk * h * 0.06);
      ctx.restore();
    }

    /* 콤보 배지(3콤보 이상일 때 필드 왼쪽 아래 — 벽돌 영역을 가리지 않게) */
    if (S.phase === "running" && S.combo >= 3) {
      var mult = multiplier();
      var label = "콤보 " + S.combo + " · x" + mult;
      ctx.save();
      ctx.font = HKX.font(HKX.clamp(h * 0.03, 10, 13), 800);
      var tw = ctx.measureText(label).width + 18;
      var bhTag = HKX.clamp(h * 0.05, 18, 24);
      var bx = F.x + 10;
      var by = F.y + F.h - bhTag - 8;
      HKX.roundRect(ctx, bx, by, tw, bhTag, 9);
      ctx.fillStyle = "rgba(255, 209, 102, .16)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 209, 102, .5)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#ffe28a";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, bx + 9, by + bhTag / 2 + 0.5);
      ctx.restore();
    }

    /* 발사 안내(공이 패들 위에서 기다릴 때) */
    if (S.phase === "running" && S.ball.stuck && S.levelClear <= 0) {
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,.62)";
      ctx.font = HKX.font(HKX.clamp(h * 0.028, 10, 13), 700);
      ctx.fillText("탭 또는 Space로 발사", F.x + F.w / 2, S.paddle.y - S.ball.r * 3.4);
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
  function localPoint(e) {
    var rect = view.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    return {
      x: (e.clientX - rect.left) * (view.w / rect.width),
      y: (e.clientY - rect.top) * (view.h / rect.height)
    };
  }

  function movePaddleTo(x) {
    S.paddle.x = x;
    clampPaddle();
    if (S.ball.stuck) {
      S.ball.x = S.paddle.x;
      S.ball.y = S.paddle.y - S.ball.r - 1;
    }
  }

  view.canvas.addEventListener("pointerdown", function (e) {
    if (e.button != null && e.button > 0) return;
    if (e.cancelable) e.preventDefault();
    S.dragging = true;
    var p = localPoint(e);
    if (S.phase === "running" && S.levelClear <= 0) {
      movePaddleTo(p.x);
      if (S.ball.stuck) launchBall();
    } else {
      startRun();
    }
    try {
      if (view.canvas.setPointerCapture && e.pointerId != null) view.canvas.setPointerCapture(e.pointerId);
    } catch (err) {}
  }, { passive: false });

  view.canvas.addEventListener("pointermove", function (e) {
    if (S.phase !== "running") return;
    if (e.pointerType !== "mouse" && !S.dragging) return;
    if (S.dragging && e.cancelable) e.preventDefault();
    movePaddleTo(localPoint(e).x);
  }, { passive: false });

  window.addEventListener("pointerup", function () { S.dragging = false; });
  window.addEventListener("pointercancel", function () { S.dragging = false; });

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
        if (S.ball.stuck && S.levelClear <= 0) launchBall();
      } else {
        e.preventDefault();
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

  /* 창 크기 변화: 필드·벽돌·패들·공 위치를 새 무대 비율(4:3·16:10)에 맞춰 다시 잡는다 */
  view.onResize.push(function () {
    var oldF = { x: S.field.x, y: S.field.y, w: S.field.w, h: S.field.h };
    var oldPaddleX = S.paddle.x;
    var oldBall = { x: S.ball.x, y: S.ball.y };
    metrics();
    if (oldF.w > 0 && oldF.h > 0) {
      var sx = S.field.w / oldF.w;
      var sy = S.field.h / oldF.h;
      for (var i = 0; i < S.bricks.length; i++) {
        var k = S.bricks[i];
        k.x = S.field.x + (k.x - oldF.x) * sx;
        k.y = S.field.y + (k.y - oldF.y) * sy;
        k.w *= sx;
        k.h *= sy;
      }
      S.paddle.x = S.field.x + (oldPaddleX - oldF.x) * sx;
      clampPaddle();
      if (S.ball.stuck) {
        S.ball.x = S.paddle.x;
        S.ball.y = S.paddle.y - S.ball.r - 1;
      } else {
        S.ball.x = S.field.x + (oldBall.x - oldF.x) * sx;
        S.ball.y = S.field.y + (oldBall.y - oldF.y) * sy;
        syncSpeed();
      }
      S.trail = [];
      S.lastTrail = null;
    }
    draw(HKX.now());
  });

  /* 초기 화면(대기) — 뒤에 1단계 벽돌 한 판을 그려 둔다 */
  metrics();
  buildLevel();
  S.paddle.x = S.field.x + S.field.w / 2;
  resetBall();
  updateHud();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    var bricks = [];
    for (var i = 0; i < S.bricks.length; i++) {
      var k = S.bricks[i];
      if (k.alive) bricks.push({ x: k.x, y: k.y, w: k.w, h: k.h, hp: k.hp, maxHp: k.maxHp });
    }
    return {
      phase: S.phase,
      score: S.score,
      lives: S.lives,
      level: S.level,
      combo: S.combo,
      mult: multiplier(),
      broken: S.broken,
      brokenTotal: S.brokenTotal,
      remaining: bricks.length,
      ball: { x: S.ball.x, y: S.ball.y, vx: S.ball.vx, vy: S.ball.vy, r: S.ball.r, stuck: S.ball.stuck },
      paddle: { x: S.paddle.x, y: S.paddle.y, w: S.paddle.w, h: S.paddle.h },
      bricks: bricks,
      speed: S.speed,
      serveDelay: S.serveDelay,
      levelClear: S.levelClear,
      view: { w: view.w, h: view.h },
      field: { x: S.field.x, y: S.field.y, w: S.field.w, h: S.field.h }
    };
  };
})();
