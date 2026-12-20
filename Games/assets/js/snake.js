/* ==========================================================================
   하루이음 — assets/js/snake.js
   동적 게임 ⑭ 한 칸 뱀 (격자 뱀 키우기)
   --------------------------------------------------------------------------
   * 15×15 격자 위의 뱀을 위·아래·왼쪽·오른쪽으로 방향을 바꿔 열매까지
     몰고 갑니다. 열매를 먹으면 몸이 한 칸 길어지고 이동 속도가 조금씩
     빨라집니다. 벽이나 자기 몸에 부딪히면 한 판이 끝나고, 먹은 열매 수가
     기록(클수록 좋음)입니다.
   * 조작: 화면 쓸기(스와이프) · 방향키 / WASD
   * 격자 이동·방향 전환은 기존 13종(리듬·사격·추적·색맞춤·쌓기·기억·균형·
     받기·회피·도약·반응·타이밍·점프)과 겹치지 않습니다.
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("snakeStage");
  if (!board) return;

  var view = new HKX.Stage("snakeCanvas");
  var overlay = document.getElementById("snakeOverlay");
  var startBtn = document.getElementById("snakeStart");
  var stopBtn = document.getElementById("snakeStop");
  var hudEaten = document.getElementById("snakeEaten");
  var hudLength = document.getElementById("snakeLength");

  var COLS = 15;
  var ROWS = 15;
  var START_LEN = 3;
  var HEAD_COLOR = "#5df2df";
  var MID_COLOR = "#7fe3e0";
  var TAIL_COLOR = "#7c5cf7";

  var S = {
    phase: "idle",   /* idle → running → over */
    snake: [],
    dir: { x: 1, y: 0 },
    queue: [],
    food: { x: 0, y: 0 },
    eaten: 0,
    elapsed: 0,
    stepTimer: 0,
    pop: 0,
    shake: 0,
    cell: 20,
    ox: 0,
    oy: 0,
    topPad: 0,
    pillSide: false,
    particles: [],
    dragFrom: null,
    dragStart: null,
    dots: []
  };
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    var pad = Math.max(4, Math.min(w, h) * 0.022);
    var full = Math.floor(Math.min((w - pad * 2) / COLS, (h - pad * 2) / ROWS));
    var topPad = Math.max(26, h * 0.095);   /* 점수 알약 자리 */
    var withTop = Math.floor(Math.min((w - pad * 2) / COLS, (h - topPad - pad) / ROWS));
    /* 좌우 여백이 넉넉하면(PC) 점수 알약을 옆에 두고 격자를 화면 높이 가득 키웁니다 */
    S.pillSide = (w - full * COLS) >= 120;
    if (S.pillSide) {
      S.cell = Math.max(8, full);
      S.topPad = pad;
    } else {
      S.cell = Math.max(8, withTop);
      S.topPad = topPad;
    }
    S.ox = Math.round((w - S.cell * COLS) / 2);
    S.oy = Math.round(S.topPad + (h - S.topPad - pad - S.cell * ROWS) / 2);
  }

  function cellCenter(cx, cy) {
    return {
      x: S.ox + (cx + 0.5) * S.cell,
      y: S.oy + (cy + 0.5) * S.cell
    };
  }

  function stepSec() {
    return Math.max(0.115, 0.235 - S.eaten * 0.008);
  }

  function gradeOf(n) {
    if (n >= 15) return "S";
    if (n >= 10) return "A";
    if (n >= 6) return "B";
    if (n >= 3) return "C";
    return "D";
  }

  function makeDots() {
    S.dots = [];
    for (var i = 0; i < 26; i++) {
      S.dots.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.6 + Math.random() * 1.6,
        a: 0.10 + Math.random() * 0.28,
        p: Math.random() * 6.28
      });
    }
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud() {
    if (hudEaten) hudEaten.textContent = S.eaten + "개";
    if (hudLength) hudLength.textContent = S.snake.length + "칸";
    board.setAttribute("data-score", String(S.eaten));
    board.setAttribute("data-length", String(S.snake.length));
  }

  /* ------------------------------------------------------------------ 열매 */
  function placeFood() {
    var used = {};
    for (var i = 0; i < S.snake.length; i++) used[S.snake[i].x + "," + S.snake[i].y] = true;
    var free = [];
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        if (!used[x + "," + y]) free.push({ x: x, y: y });
      }
    }
    if (!free.length) return false;
    S.food = free[Math.floor(Math.random() * free.length)];
    return true;
  }

  function burst(cx, cy, count, color) {
    var c = cellCenter(cx, cy);
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = S.cell * (1.2 + Math.random() * 2.6);
      S.particles.push({
        x: c.x, y: c.y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        r: Math.max(1.5, S.cell * (0.06 + Math.random() * 0.07)),
        life: 0.45, max: 0.45,
        color: color
      });
    }
  }

  /* ------------------------------------------------------------------ 시작 */
  function startRun() {
    metrics();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    var cy = Math.floor(ROWS / 2);
    var cx = Math.floor(COLS / 2);
    S.snake = [];
    for (var i = 0; i < START_LEN; i++) S.snake.push({ x: cx - i, y: cy });
    S.dir = { x: 1, y: 0 };
    S.queue = [];
    S.eaten = 0;
    S.elapsed = 0;
    S.stepTimer = 0;
    S.pop = 0;
    S.shake = 0;
    S.particles = [];
    S.dragFrom = null;
    S.dragStart = null;
    makeDots();
    placeFood();
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "snake" });
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function finishRun(crashed) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (crashed) S.shake = 1;
    setPhase("over");
    var n = S.eaten;
    var grade = gradeOf(n);
    var res = HKX.submit("snake", n, "max");
    HKX.finish({
      gameId: "snake",
      title: (crashed ? "부딪혔어요 · " : "먹은 열매 ") + n + "개",
      emoji: "🐍 " + grade + " · " + n + "개",
      line: "먹은 열매 " + n + "개 · 길이 " + S.snake.length + "칸 · 등급 " + grade +
        (res.record && n > 0 ? " · 최고 기록 갱신!" : (res.best ? " · 최고 " + HKX.format("snake", res.best) : "")),
      share: HK.shareLine("한 칸 뱀", n + "개", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: crashed ? "wrong" : (res.record ? "win" : "ok")
    });
    draw(HKX.now());
  }

  /* ------------------------------------------------------------------ 방향 */
  function setDir(dx, dy) {
    if (S.phase !== "running") return;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return;
    var last = S.queue.length ? S.queue[S.queue.length - 1] : S.dir;
    if (dx === -last.x && dy === -last.y) return;   /* 바로 뒤로 꺾기 금지 */
    if (dx === last.x && dy === last.y) return;     /* 같은 방향 중복 무시 */
    if (S.queue.length >= 2) return;
    S.queue.push({ x: dx, y: dy });
  }

  /* ------------------------------------------------------------------ 한 칸 */
  function step() {
    if (S.queue.length) {
      var nd = S.queue.shift();
      if (!(nd.x === -S.dir.x && nd.y === -S.dir.y)) S.dir = nd;
    }
    var head = S.snake[0];
    var nx = head.x + S.dir.x;
    var ny = head.y + S.dir.y;

    /* 벽 */
    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) {
      burst(head.x, head.y, 14, "#ff6b7f");
      finishRun(true);
      return;
    }

    var grow = (nx === S.food.x && ny === S.food.y);
    /* 자기 몸 (꼬리는 이번 한 칸에서 빠지므로 제외) */
    var limit = grow ? S.snake.length : S.snake.length - 1;
    for (var i = 0; i < limit; i++) {
      if (S.snake[i].x === nx && S.snake[i].y === ny) {
        burst(head.x, head.y, 14, "#ff6b7f");
        finishRun(true);
        return;
      }
    }

    S.snake.unshift({ x: nx, y: ny });
    if (grow) {
      S.eaten += 1;
      S.pop = 1;
      burst(nx, ny, 12, "#ffd166");
      HK.sound.play("ok");
      updateHud();
      if (!placeFood()) {
        finishRun(false);
        return;
      }
    } else {
      S.snake.pop();
      updateHud();
    }
  }

  /* ------------------------------------------------------------------ 그리기 */
  function mixColor(a, b, t) {
    var ar = parseInt(a.slice(1, 3), 16), ag = parseInt(a.slice(3, 5), 16), ab = parseInt(a.slice(5, 7), 16);
    var br = parseInt(b.slice(1, 3), 16), bg = parseInt(b.slice(3, 5), 16), bb = parseInt(b.slice(5, 7), 16);
    return "rgb(" + Math.round(ar + (br - ar) * t) + "," +
      Math.round(ag + (bg - ag) * t) + "," + Math.round(ab + (bb - ab) * t) + ")";
  }

  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;
    metrics();
    var cell = S.cell;

    ctx.save();
    if (S.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 9 * S.shake, (Math.random() - 0.5) * 9 * S.shake);
    }

    /* 배경 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#0f1230");
    bg.addColorStop(0.52, "#1a2152");
    bg.addColorStop(1, "#090b20");
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    /* 은은한 점 */
    for (var di = 0; di < S.dots.length; di++) {
      var d = S.dots[di];
      var dy = ((d.y * h + Math.sin(t / 3000 + d.p) * 12) + h) % h;
      ctx.beginPath();
      ctx.arc(d.x * w, dy, d.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + d.a.toFixed(3) + ")";
      ctx.fill();
    }

    /* 격자 판 */
    var gx = S.ox;
    var gy = S.oy;
    var gw = cell * COLS;
    var gh = cell * ROWS;
    ctx.save();
    ctx.shadowColor = "rgba(52,231,212,.20)";
    ctx.shadowBlur = 26;
    HKX.roundRect(ctx, gx - 6, gy - 6, gw + 12, gh + 12, 16);
    ctx.fillStyle = "rgba(8,10,28,.62)";
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1.2;
    HKX.roundRect(ctx, gx - 6, gy - 6, gw + 12, gh + 12, 16);
    ctx.stroke();

    /* 체크 무늬 + 칸 선 */
    for (var ry = 0; ry < ROWS; ry++) {
      for (var rx = 0; rx < COLS; rx++) {
        if ((rx + ry) % 2 === 0) {
          ctx.fillStyle = "rgba(255,255,255,.022)";
          ctx.fillRect(gx + rx * cell, gy + ry * cell, cell, cell);
        }
      }
    }
    ctx.strokeStyle = "rgba(255,255,255,.045)";
    ctx.lineWidth = 1;
    for (var lx = 1; lx < COLS; lx++) {
      ctx.beginPath();
      ctx.moveTo(gx + lx * cell, gy);
      ctx.lineTo(gx + lx * cell, gy + gh);
      ctx.stroke();
    }
    for (var ly = 1; ly < ROWS; ly++) {
      ctx.beginPath();
      ctx.moveTo(gx, gy + ly * cell);
      ctx.lineTo(gx + gw, gy + ly * cell);
      ctx.stroke();
    }

    /* 열매 */
    if (S.phase !== "idle" && S.food) {
      var fc = cellCenter(S.food.x, S.food.y);
      var pulse = 0.86 + 0.14 * Math.sin(t / 220);
      var fr = cell * 0.30 * pulse;
      ctx.save();
      ctx.shadowColor = "rgba(255,111,97,.85)";
      ctx.shadowBlur = 16;
      var fg = ctx.createRadialGradient(fc.x - fr * 0.35, fc.y - fr * 0.4, fr * 0.15, fc.x, fc.y, fr * 1.15);
      fg.addColorStop(0, "#ffe1b8");
      fg.addColorStop(0.5, "#ff7a6b");
      fg.addColorStop(1, "#e0455f");
      ctx.beginPath();
      ctx.arc(fc.x, fc.y, fr, 0, Math.PI * 2);
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(fc.x, fc.y, cell * 0.42, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,122,107," + (0.18 + 0.16 * pulse).toFixed(3) + ")";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      /* 잎 */ 
      ctx.beginPath();
      ctx.ellipse(fc.x + fr * 0.30, fc.y - fr * 0.92, fr * 0.34, fr * 0.16, -0.6, 0, Math.PI * 2);
      ctx.fillStyle = "#8ef0a8";
      ctx.fill();
    }

    /* 뱀 — 꼬리부터 그려 머리가 맨 위에 오게 */
    if (S.phase !== "idle" && S.snake.length) {
      var n = S.snake.length;
      for (var si = n - 1; si >= 0; si--) {
        var seg = S.snake[si];
        var sc = cellCenter(seg.x, seg.y);
        var k = n <= 1 ? 0 : si / (n - 1);
        var col = k < 0.5 ? mixColor(HEAD_COLOR, MID_COLOR, k / 0.5)
          : mixColor(MID_COLOR, TAIL_COLOR, (k - 0.5) / 0.5);
        var inset = si === 0 ? cell * 0.055 : cell * (0.10 + k * 0.05);
        var sz = cell - inset * 2;
        ctx.save();
        if (si === 0) {
          ctx.shadowColor = "rgba(93,242,223,.9)";
          ctx.shadowBlur = 18;
        } else if (si < 3) {
          ctx.shadowColor = "rgba(127,227,224,.45)";
          ctx.shadowBlur = 8;
        }
        HKX.roundRect(ctx, sc.x - sz / 2, sc.y - sz / 2, sz, sz, sz * 0.34);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.restore();
        /* 윗면 하이라이트 */
        ctx.fillStyle = "rgba(255,255,255,.20)";
        HKX.roundRect(ctx, sc.x - sz * 0.32, sc.y - sz * 0.38, sz * 0.64, Math.max(1.5, sz * 0.16), sz * 0.08);
        ctx.fill();
      }

      /* 머리 눈 */
      var hc = cellCenter(S.snake[0].x, S.snake[0].y);
      var er = Math.max(1.6, cell * 0.09);
      var perp = { x: -S.dir.y, y: S.dir.x };
      for (var e = -1; e <= 1; e += 2) {
        var ex = hc.x + S.dir.x * cell * 0.17 + perp.x * e * cell * 0.17;
        var ey = hc.y + S.dir.y * cell * 0.17 + perp.y * e * cell * 0.17;
        ctx.beginPath();
        ctx.arc(ex, ey, er, 0, Math.PI * 2);
        ctx.fillStyle = "#0c1730";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + S.dir.x * er * 0.35, ey + S.dir.y * er * 0.35, er * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
      }
    }

    /* 열매 먹은 파동 */
    if (S.pop > 0 && S.snake.length) {
      var pc = cellCenter(S.snake[0].x, S.snake[0].y);
      var q = 1 - S.pop;
      ctx.save();
      ctx.globalAlpha = Math.max(0, S.pop) * 0.7;
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, cell * (0.45 + q * 1.5), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    /* 파편 */
    for (var pi = 0; pi < S.particles.length; pi++) {
      var p = S.particles[pi];
      var pk = p.life / p.max;
      ctx.globalAlpha = Math.max(0, pk);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.5 + pk * 0.6), 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 점수 알약 — 좌우 여백이 넓으면(PC) 격자 왼쪽에, 좁으면 격자 위에 둡니다 */
    if (S.phase !== "idle") {
      var label = S.eaten + "개 · " + S.snake.length + "칸";
      var fs = S.pillSide ? HKX.clamp(Math.min(w, h) * 0.06, 14, 24)
        : HKX.clamp(Math.min(w, h) * 0.052, 12, 22);
      ctx.font = HKX.font(fs, 900);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var tw = ctx.measureText(label).width;
      var pillW = tw + fs * 1.3;
      var pillH = fs * 1.6;
      var px, py;
      if (S.pillSide) {
        px = Math.max(6, S.ox / 2 - pillW / 2);
        py = h * 0.5 - pillH / 2;
      } else {
        px = w / 2 - pillW / 2;
        py = Math.max(2, S.oy - pillH - 4);
      }
      HKX.roundRect(ctx, px, py, pillW, pillH, pillH / 2);
      ctx.fillStyle = "rgba(8,10,30,.68)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.10)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.95)";
      ctx.fillText(label, px + pillW / 2, py + pillH / 2 + 0.5);
    }

    ctx.restore();
  }

  /* ------------------------------------------------------------------ 진행 */
  function stepFrame(dt) {
    S.elapsed += dt;
    if (S.pop > 0) S.pop = Math.max(0, S.pop - dt * 2.6);
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 3.2);
    for (var i = S.particles.length - 1; i >= 0; i--) {
      var p = S.particles[i];
      p.life -= dt;
      if (p.life <= 0) { S.particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy = p.vy * 0.92 + 90 * dt;
    }
    S.stepTimer += dt;
    var guard = 0;
    while (S.phase === "running" && S.stepTimer >= stepSec() && guard < 3) {
      S.stepTimer -= stepSec();
      step();
      guard++;
    }
    if (S.phase !== "running") return;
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
  function swipeFrom(dx, dy) {
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    if (Math.abs(dx) >= Math.abs(dy)) setDir(dx > 0 ? 1 : -1, 0);
    else setDir(0, dy > 0 ? 1 : -1);
  }

  board.addEventListener("pointerdown", function (e) {
    if (e.target && e.target.closest && e.target.closest("button, a")) return;
    if (e.cancelable) e.preventDefault();
    S.dragFrom = { x: e.clientX, y: e.clientY };
    S.dragStart = { x: e.clientX, y: e.clientY };
  }, { passive: false });

  board.addEventListener("pointermove", function (e) {
    if (!S.dragFrom || S.phase !== "running") return;
    if (e.cancelable) e.preventDefault();
    var dx = e.clientX - S.dragFrom.x;
    var dy = e.clientY - S.dragFrom.y;
    var th = Math.max(16, Math.min(view.w, view.h) * 0.055);
    if (Math.hypot(dx, dy) < th) return;
    swipeFrom(dx, dy);
    S.dragFrom = { x: e.clientX, y: e.clientY };
  }, { passive: false });

  function endSwipe(e) {
    if (S.dragFrom && S.phase === "running" && e) {
      var dx = e.clientX - S.dragFrom.x;
      var dy = e.clientY - S.dragFrom.y;
      var th = Math.max(16, Math.min(view.w, view.h) * 0.055);
      if (Math.hypot(dx, dy) >= th) swipeFrom(dx, dy);
    }
    S.dragFrom = null;
    S.dragStart = null;
  }
  window.addEventListener("pointerup", endSwipe);
  window.addEventListener("pointercancel", function () { S.dragFrom = null; S.dragStart = null; });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === "BUTTON" && (e.key === " " || e.key === "Enter")) return;
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    var dirKey = null;
    if (k === "ArrowUp" || k === "w") dirKey = [0, -1];
    else if (k === "ArrowDown" || k === "s") dirKey = [0, 1];
    else if (k === "ArrowLeft" || k === "a") dirKey = [-1, 0];
    else if (k === "ArrowRight" || k === "d") dirKey = [1, 0];
    if (dirKey) {
      if (S.phase === "running") {
        e.preventDefault();
        setDir(dirKey[0], dirKey[1]);
      }
      return;
    }
    if (e.key === " " || e.key === "Enter") {
      if (S.phase === "idle" || S.phase === "over") { e.preventDefault(); startRun(); }
    }
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") finishRun(false);
  });

  view.onResize.push(function () { metrics(); draw(HKX.now()); });
  metrics();
  makeDots();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    metrics();
    return {
      phase: S.phase,
      cols: COLS,
      rows: ROWS,
      cell: S.cell,
      ox: S.ox,
      oy: S.oy,
      snake: S.snake.map(function (s) { return { x: s.x, y: s.y }; }),
      dir: { x: S.dir.x, y: S.dir.y },
      food: { x: S.food.x, y: S.food.y },
      eaten: S.eaten,
      length: S.snake.length,
      stepSec: stepSec(),
      elapsed: S.elapsed,
      view: { w: view.w, h: view.h }
    };
  };
})();
