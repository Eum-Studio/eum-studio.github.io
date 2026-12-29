/* ==========================================================================
   하루이음 — assets/js/match.js
   동적 게임 ㉒ 여섯 칸 맞추기 (세 알 맞바꾸기)
   --------------------------------------------------------------------------
   * 8×6 격자(여섯 줄) 판에서 이웃한 두 알을 탭(또는 쓸기)으로 바꿔, 같은 알
     세 개 이상이 가로나 세로로 이어지면 사라지고 점수가 됩니다. 위에 있던
     알이 떨어져 내려오고 새 알이 채워지며, 연달아 터지면 연쇄 배수가 오릅니다.
   * 한 판은 60초. 맞지 않는 바꾸기는 되돌아가고, 점수(점)가 기록(클수록 좋음)입니다.
   * 조작: 알 탭 → 이웃한 알 탭(또는 이웃한 알로 쓸기) · 방향키/WASD 커서 +
     Space/Enter(고르기·맞바꾸기)
   * 기존 21종(줄넘기·뒤집기·핀볼·벽돌깨기·퍼팅·뱀·두더지·블록·리듬·사격·추적·
     색맞춤·쌓기·기억·균형·받기·회피·도약·반응·타이밍·점프)과 겹치지 않는
     '세 알 맞바꾸기' 메커니즘입니다.
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("matchStage");
  if (!board) return;

  var view = new HKX.Stage("matchCanvas");
  var overlay = document.getElementById("matchOverlay");
  var startBtn = document.getElementById("matchStart");
  var stopBtn = document.getElementById("matchStop");
  var hudScore = document.getElementById("matchScore");
  var hudTime = document.getElementById("matchTime");

  var COLS = 8;                 /* 가로 여덟 칸 */
  var ROWS = 6;                 /* 세로 여섯 줄 */
  var COLORS = 5;               /* 알 색깔 수 */
  var DURATION = 60;            /* 한 판 시간(초) */
  var HINT_AFTER = 3.2;         /* 이 시간 동안 가만히 있으면 힌트를 보여 줍니다 */
  var TAU = Math.PI * 2;

  /* 알 색·모양 — 색만으로 구분하지 않도록 모양도 함께 다릅니다. */
  var GEM = [
    { a: "#ff9aa8", b: "#e2456a", shape: "circle" },
    { a: "#ffe08a", b: "#d99a1a", shape: "diamond" },
    { a: "#7ff0e2", b: "#109a94", shape: "square" },
    { a: "#a9b3ff", b: "#4b57d6", shape: "triangle" },
    { a: "#f7a6ea", b: "#b23ea6", shape: "hex" }
  ];

  var S = {
    phase: "idle",            /* idle → running → over */
    board: [],
    timeLeft: DURATION,
    score: 0,
    moves: 0,
    cleared: 0,
    chain: 0,                 /* 마지막 수의 연쇄 수 */
    chainBest: 0,
    sel: null,                /* 고른 알 {r, c} */
    cursor: { r: 0, c: 0 },   /* 방향키 커서 */
    idle: 0,
    hint: null,               /* {r, c, r2, c2} */
    shake: 0,
    flash: 0,
    particles: [],
    texts: [],
    ox: 0, oy: 0, cell: 0, bw: 0, bh: 0,
    shownScore: -1,
    shownTime: -1,
    stars: []
  };
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    var topPad = Math.max(22, h * 0.085);
    var bottomPad = Math.max(8, h * 0.035);
    var sidePad = Math.max(8, w * 0.03);
    var cell = Math.floor(Math.min((w - sidePad * 2) / COLS, (h - topPad - bottomPad) / ROWS));
    S.cell = Math.max(12, cell);
    S.bw = S.cell * COLS;
    S.bh = S.cell * ROWS;
    S.ox = Math.round((w - S.bw) / 2);
    S.oy = Math.round(topPad + (h - topPad - bottomPad - S.bh) / 2);
  }

  function makeStars() {
    S.stars = [];
    for (var i = 0; i < 26; i++) {
      S.stars.push({
        x: Math.random(), y: Math.random(),
        r: 0.7 + Math.random() * 1.5,
        a: 0.10 + Math.random() * 0.28,
        ph: Math.random() * TAU
      });
    }
  }

  function cellX(c) { return S.ox + (c + 0.5) * S.cell; }
  function cellY(r) { return S.oy + (r + 0.5) * S.cell; }

  /* ---------------------------------------------------------------- 격자 규칙 */
  function randColor() { return Math.floor(Math.random() * COLORS); }

  function inBounds(p) {
    return p && p.r >= 0 && p.r < ROWS && p.c >= 0 && p.c < COLS;
  }

  function isAdjacent(a, b) {
    return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
  }

  function swapCells(a, b) {
    var t = S.board[a.r][a.c];
    S.board[a.r][a.c] = S.board[b.r][b.c];
    S.board[b.r][b.c] = t;
  }

  /* 같은 알이 가로·세로로 3개 이상 이어진 칸 목록 */
  function findMatched(b) {
    var mark = [];
    var r, c, k;
    for (r = 0; r < ROWS; r++) {
      mark.push([]);
      for (c = 0; c < COLS; c++) mark[r].push(false);
    }
    /* 가로 */
    for (r = 0; r < ROWS; r++) {
      var start = 0;
      for (c = 1; c <= COLS; c++) {
        if (c < COLS && b[r][c] === b[r][start] && b[r][c] !== -1) continue;
        if (c - start >= 3) {
          for (k = start; k < c; k++) mark[r][k] = true;
        }
        start = c;
      }
    }
    /* 세로 */
    for (c = 0; c < COLS; c++) {
      var s = 0;
      for (r = 1; r <= ROWS; r++) {
        if (r < ROWS && b[r][c] === b[s][c] && b[r][c] !== -1) continue;
        if (r - s >= 3) {
          for (k = s; k < r; k++) mark[k][c] = true;
        }
        s = r;
      }
    }
    var out = [];
    for (r = 0; r < ROWS; r++) {
      for (c = 0; c < COLS; c++) {
        if (mark[r][c]) out.push({ r: r, c: c });
      }
    }
    return out;
  }

  /* (r, c)를 지나는 가로·세로 줄 중 3개 이상 이어지는 것이 있는지 */
  function matchAt(b, r, c) {
    var color = b[r][c];
    if (color === -1) return false;
    var n = 1, k;
    for (k = c - 1; k >= 0 && b[r][k] === color; k--) n++;
    for (k = c + 1; k < COLS && b[r][k] === color; k++) n++;
    if (n >= 3) return true;
    n = 1;
    for (k = r - 1; k >= 0 && b[k][c] === color; k--) n++;
    for (k = r + 1; k < ROWS && b[k][c] === color; k++) n++;
    return n >= 3;
  }

  function hasMatch(b) {
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        if (b[r][c] !== -1 && matchAt(b, r, c)) return true;
      }
    }
    return false;
  }

  /* 지금 판에서 점수가 되는 맞바꾸기 목록 */
  function findMoves(b) {
    var out = [];
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var pairs = [[r, c, r, c + 1], [r, c, r + 1, c]];
        for (var p = 0; p < pairs.length; p++) {
          var r1 = pairs[p][0], c1 = pairs[p][1], r2 = pairs[p][2], c2 = pairs[p][3];
          if (r2 >= ROWS || c2 >= COLS) continue;
          if (b[r1][c1] === b[r2][c2]) continue;
          var t = b[r1][c1]; b[r1][c1] = b[r2][c2]; b[r2][c2] = t;
          var ok = matchAt(b, r1, c1) || matchAt(b, r2, c2);
          t = b[r1][c1]; b[r1][c1] = b[r2][c2]; b[r2][c2] = t;
          if (ok) out.push({ r: r1, c: c1, r2: r2, c2: c2 });
        }
      }
    }
    return out;
  }

  function buildBoard() {
    for (var attempt = 0; attempt < 40; attempt++) {
      var b = [];
      for (var r = 0; r < ROWS; r++) {
        var row = [];
        for (var c = 0; c < COLS; c++) {
          var color = randColor();
          var guard = 0;
          while (guard < 40 && (
            (c >= 2 && row[c - 1] === color && row[c - 2] === color) ||
            (r >= 2 && b[r - 1][c] === color && b[r - 2][c] === color))) {
            color = randColor();
            guard++;
          }
          row.push(color);
        }
        b.push(row);
      }
      S.board = b;
      if (!hasMatch(b) && findMoves(b).length) return;
    }
  }

  /* ---------------------------------------------------------------- 상태·HUD */
  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud(force) {
    var sc = Math.round(S.score);
    var sec = Math.max(0, Math.ceil(S.timeLeft));
    if (force || sc !== S.shownScore) {
      S.shownScore = sc;
      if (hudScore) hudScore.textContent = sc + "점";
      board.setAttribute("data-score", String(sc));
    }
    if (force || sec !== S.shownTime) {
      S.shownTime = sec;
      if (hudTime) hudTime.textContent = sec + "초";
      board.setAttribute("data-time", String(sec));
    }
  }

  /* ---------------------------------------------------------------- 시작·종료 */
  function startRun() {
    metrics();
    S.timeLeft = DURATION;
    S.score = 0;
    S.moves = 0;
    S.cleared = 0;
    S.chain = 0;
    S.chainBest = 0;
    S.sel = null;
    S.cursor = { r: Math.floor(ROWS / 2), c: Math.floor(COLS / 2) };
    S.idle = 0;
    S.hint = null;
    S.shake = 0;
    S.flash = 0;
    S.particles = [];
    S.texts = [];
    S.shownScore = -1;
    S.shownTime = -1;
    buildBoard();
    makeStars();
    setPhase("running");
    updateHud(true);
    HKX.track("game_start", { game: "match" });
    if (startBtn && startBtn.blur) startBtn.blur();
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function gradeOf(n) {
    if (n >= 1200) return "S";
    if (n >= 850) return "A";
    if (n >= 550) return "B";
    if (n >= 300) return "C";
    return "D";
  }

  function finishRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    S.sel = null;
    S.hint = null;
    var n = Math.round(S.score);
    var grade = gradeOf(n);
    var res = HKX.submit("match", n, "max");
    HKX.finish({
      gameId: "match",
      title: n + "점",
      emoji: "🧩 " + grade + " · " + n + "점",
      line: "점수 " + n + "점 · 맞바꾸기 " + S.moves + "번 · 지운 알 " + S.cleared + "개 · 최대 연쇄 ×" + Math.max(1, S.chainBest) + " · 등급 " + grade +
        (res.record && n > 0 ? " · 최고 기록 갱신!" : (res.best ? " · 최고 " + HKX.format("match", res.best) : "")),
      share: HK.shareLine("여섯 칸 맞추기", n + "점", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: res.record && n > 0 ? "win" : "ok"
    });
    draw(HKX.now());
  }

  /* ---------------------------------------------------------------- 효과 */
  function burst(x, y, color, count) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * TAU;
      var sp = 0.3 + Math.random() * 1.0;
      S.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        size: 1.3 + Math.random() * 2.3,
        color: color,
        age: 0, life: 0.34 + Math.random() * 0.26
      });
    }
    if (S.particles.length > 200) S.particles.splice(0, S.particles.length - 200);
  }

  function addText(x, y, text, color, life) {
    S.texts.push({ x: x, y: y, text: text, color: color, age: 0, life: life || 0.7, max: life || 0.7 });
  }

  /* ---------------------------------------------------------------- 수 처리 */
  function dropAndFill() {
    for (var c = 0; c < COLS; c++) {
      var write = ROWS - 1;
      for (var r = ROWS - 1; r >= 0; r--) {
        if (S.board[r][c] !== -1) {
          S.board[write][c] = S.board[r][c];
          write--;
        }
      }
      for (; write >= 0; write--) S.board[write][c] = randColor();
    }
  }

  function reshuffle() {
    var vals = [];
    var r, c;
    for (r = 0; r < ROWS; r++) {
      for (c = 0; c < COLS; c++) vals.push(S.board[r][c]);
    }
    for (var tries = 0; tries < 60; tries++) {
      for (var i = vals.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = vals[i]; vals[i] = vals[j]; vals[j] = t;
      }
      var b = [];
      for (r = 0; r < ROWS; r++) b.push(vals.slice(r * COLS, (r + 1) * COLS));
      if (!hasMatch(b) && findMoves(b).length) {
        S.board = b;
        addText(view.w / 2, S.oy - S.cell * 0.55, "판을 섞었어요", "#ffe28a", 0.9);
        return;
      }
    }
    buildBoard();
  }

  function resolveChains() {
    var chain = 0;
    while (S.phase === "running") {
      var cells = findMatched(S.board);
      if (!cells.length) break;
      chain += 1;
      var gained = cells.length * 10 * chain;
      S.score += gained;
      S.cleared += cells.length;
      var sx = 0, sy = 0;
      for (var i = 0; i < cells.length; i++) {
        var cell = cells[i];
        var color = S.board[cell.r][cell.c];
        var px = cellX(cell.c);
        var py = cellY(cell.r);
        sx += px; sy += py;
        burst(px, py, GEM[color].a, 5);
        S.board[cell.r][cell.c] = -1;
      }
      addText(sx / cells.length, sy / cells.length,
        "+" + gained, chain > 1 ? "#ffe28a" : "#ffffff", chain > 1 ? 0.95 : 0.7);
      if (chain > 1) {
        addText(sx / cells.length, sy / cells.length - S.cell * 0.62,
          "연쇄 ×" + chain + "!", "#ffe28a", 0.95);
      }
      dropAndFill();
      S.flash = Math.min(1, S.flash + 0.16 * chain);
    }
    S.chain = chain;
    if (chain >= 1) {
      if (chain > S.chainBest) S.chainBest = chain;
      HK.sound.play(chain >= 3 ? "win" : (chain === 2 ? "near" : "ok"));
    }
    if (!findMoves(S.board).length) reshuffle();
    return chain;
  }

  function attemptSwap(a, b) {
    if (S.phase !== "running") return false;
    if (!inBounds(a) || !inBounds(b) || !isAdjacent(a, b)) return false;
    swapCells(a, b);
    if (!hasMatch(S.board)) {
      swapCells(a, b);
      S.shake = Math.min(1, S.shake + 0.7);
      HK.sound.play("wrong");
      return false;
    }
    S.moves += 1;
    S.idle = 0;
    S.hint = null;
    resolveChains();
    updateHud(false);
    return true;
  }

  function tapCell(cell) {
    if (!inBounds(cell)) return;
    S.cursor = { r: cell.r, c: cell.c };
    if (S.sel && S.sel.r === cell.r && S.sel.c === cell.c) {
      S.sel = null;
      HK.sound.play("tap");
      return;
    }
    if (S.sel && isAdjacent(S.sel, cell)) {
      var a = S.sel;
      S.sel = null;
      attemptSwap(a, cell);
      return;
    }
    S.sel = { r: cell.r, c: cell.c };
    HK.sound.play("tap");
  }

  /* ---------------------------------------------------------------- 진행 */
  function step(dt, t) {
    S.timeLeft -= dt;
    S.idle += dt;
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 3.4);
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 2.6);

    for (var p = S.particles.length - 1; p >= 0; p--) {
      var pt = S.particles[p];
      pt.age += dt;
      if (pt.age >= pt.life) { S.particles.splice(p, 1); continue; }
      pt.x += pt.vx * dt * 60;
      pt.y += pt.vy * dt * 60;
      pt.vy += dt * 2.0;
    }
    for (var x = S.texts.length - 1; x >= 0; x--) {
      S.texts[x].age += dt;
      if (S.texts[x].age >= S.texts[x].life) S.texts.splice(x, 1);
    }

    if (S.idle > HINT_AFTER && !S.hint) {
      var mv = findMoves(S.board);
      if (mv.length) S.hint = mv[Math.floor(Math.random() * mv.length)];
    }

    updateHud(false);
    if (S.timeLeft <= 0) {
      S.timeLeft = 0;
      updateHud(true);
      finishRun();
    }
  }

  /* ---------------------------------------------------------------- 그리기 */
  function gemPath(ctx, shape, cx, cy, r) {
    ctx.beginPath();
    if (shape === "circle") {
      ctx.arc(cx, cy, r * 0.88, 0, TAU);
    } else if (shape === "diamond") {
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r * 0.92, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r * 0.92, cy);
      ctx.closePath();
    } else if (shape === "square") {
      HKX.roundRect(ctx, cx - r * 0.80, cy - r * 0.80, r * 1.60, r * 1.60, r * 0.34);
    } else if (shape === "triangle") {
      ctx.moveTo(cx, cy - r * 0.92);
      ctx.lineTo(cx + r * 0.92, cy + r * 0.72);
      ctx.lineTo(cx - r * 0.92, cy + r * 0.72);
      ctx.closePath();
    } else {
      for (var i = 0; i < 6; i++) {
        var a = -Math.PI / 2 + i * Math.PI / 3;
        var px = cx + Math.cos(a) * r * 0.92;
        var py = cy + Math.sin(a) * r * 0.92;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
  }

  function drawGem(ctx, color, cx, cy, r) {
    var g = GEM[color];
    if (!g) return;
    var lg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    lg.addColorStop(0, g.a);
    lg.addColorStop(1, g.b);
    ctx.save();
    ctx.shadowColor = g.b;
    ctx.shadowBlur = r * 0.55;
    gemPath(ctx, g.shape, cx, cy, r);
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.shadowBlur = 0;
    if (g.shape === "triangle") {
      ctx.lineJoin = "round";
      ctx.lineWidth = r * 0.24;
      ctx.strokeStyle = lg;
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,255,255,.36)";
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.26, cy - r * 0.32, r * 0.24, r * 0.13, -0.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;
    var cell = S.cell;
    var r, c;

    ctx.save();
    if (S.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 6 * S.shake, (Math.random() - 0.5) * 6 * S.shake);
    }

    /* 배경 — 깊은 남색 보랏빛 */
    var bg = ctx.createLinearGradient(0, 0, w * 0.3, h);
    bg.addColorStop(0, "#121033");
    bg.addColorStop(0.55, "#1b1846");
    bg.addColorStop(1, "#0b0920");
    ctx.fillStyle = bg;
    ctx.fillRect(-16, -16, w + 32, h + 32);

    var glow = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
    glow.addColorStop(0, "rgba(109, 94, 252, .16)");
    glow.addColorStop(1, "rgba(109, 94, 252, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    for (var i = 0; i < S.stars.length; i++) {
      var st = S.stars[i];
      var tw = st.a * (0.7 + 0.3 * Math.sin(t * 0.002 + st.ph));
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, TAU);
      ctx.fillStyle = "rgba(255,255,255," + tw.toFixed(3) + ")";
      ctx.fill();
    }

    /* 남은 시간 막대 — 판 위 */
    var frac = HKX.clamp(S.timeLeft / DURATION, 0, 1);
    var barH = Math.max(6, Math.round(cell * 0.16));
    var barY = Math.max(6, S.oy - barH - Math.max(8, cell * 0.26));
    HKX.roundRect(ctx, S.ox, barY, S.bw, barH, barH / 2);
    ctx.fillStyle = "rgba(255,255,255,.10)";
    ctx.fill();
    if (frac > 0) {
      ctx.save();
      HKX.roundRect(ctx, S.ox, barY, Math.max(barH, S.bw * frac), barH, barH / 2);
      var barG = ctx.createLinearGradient(S.ox, 0, S.ox + S.bw, 0);
      if (frac <= 0.18 || (S.phase === "running" && S.timeLeft <= 10)) {
        barG.addColorStop(0, "#ff8a9a");
        barG.addColorStop(1, "#ff5c7a");
      } else {
        barG.addColorStop(0, "#34e7d4");
        barG.addColorStop(1, "#8b9cff");
      }
      ctx.fillStyle = barG;
      ctx.fill();
      ctx.restore();
    }

    /* 판 */
    var pad = Math.max(3, Math.round(cell * 0.08));
    HKX.roundRect(ctx, S.ox - pad, S.oy - pad, S.bw + pad * 2, S.bh + pad * 2, cell * 0.26);
    ctx.fillStyle = "rgba(8, 7, 28, .74)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.09)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    /* 칸·알 */
    var inset = cell * 0.07;
    var rad = cell * 0.20;
    for (r = 0; r < ROWS; r++) {
      for (c = 0; c < COLS; c++) {
        var x = S.ox + c * cell;
        var y = S.oy + r * cell;
        HKX.roundRect(ctx, x + inset, y + inset, cell - inset * 2, cell - inset * 2, rad);
        ctx.fillStyle = (r + c) % 2 === 0 ? "rgba(255,255,255,.05)" : "rgba(255,255,255,.025)";
        ctx.fill();
        drawGem(ctx, S.board[r] ? S.board[r][c] : -1, x + cell / 2, y + cell / 2, cell * 0.36);
      }
    }

    /* 고른 알 테두리 */
    if (S.sel && S.phase === "running") {
      var sx = S.ox + S.sel.c * cell;
      var sy = S.oy + S.sel.r * cell;
      var pulse = 0.65 + 0.35 * Math.sin(t * 0.012);
      ctx.save();
      ctx.shadowColor = "rgba(255,255,255,.8)";
      ctx.shadowBlur = 12 * pulse;
      HKX.roundRect(ctx, sx + inset, sy + inset, cell - inset * 2, cell - inset * 2, rad);
      ctx.strokeStyle = "rgba(255,255,255," + (0.72 + 0.24 * pulse).toFixed(3) + ")";
      ctx.lineWidth = Math.max(2, cell * 0.07);
      ctx.stroke();
      ctx.restore();
    }

    /* 방향키 커서 — 고른 알이 없을 때만 옅게 */
    if (S.phase === "running" && !S.sel) {
      var kx = S.ox + S.cursor.c * cell;
      var ky = S.oy + S.cursor.r * cell;
      HKX.roundRect(ctx, kx + inset, ky + inset, cell - inset * 2, cell - inset * 2, rad);
      ctx.strokeStyle = "rgba(255,255,255,.34)";
      ctx.lineWidth = Math.max(1.5, cell * 0.035);
      ctx.stroke();
    }

    /* 힌트 — 한동안 가만히 있으면 되는 맞바꾸기 두 칸을 깜빡입니다 */
    if (S.hint && S.phase === "running" && S.idle > HINT_AFTER) {
      var hp = 0.5 + 0.5 * Math.sin(t * 0.008);
      var hc = [S.hint, { r: S.hint.r2, c: S.hint.c2 }];
      ctx.save();
      for (var q = 0; q < 2; q++) {
        var hx = S.ox + hc[q].c * cell;
        var hy = S.oy + hc[q].r * cell;
        HKX.roundRect(ctx, hx + inset, hy + inset, cell - inset * 2, cell - inset * 2, rad);
        ctx.strokeStyle = "rgba(255, 226, 138," + (0.30 + 0.55 * hp).toFixed(3) + ")";
        ctx.lineWidth = Math.max(2, cell * 0.06);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* 떠오르는 점수 글자 */
    for (var x2 = 0; x2 < S.texts.length; x2++) {
      var tx = S.texts[x2];
      var k = tx.age / tx.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      ctx.fillStyle = tx.color;
      ctx.font = HKX.font(Math.max(13, cell * 0.5), 800);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,.5)";
      ctx.shadowBlur = 6;
      ctx.fillText(tx.text, tx.x, tx.y - k * cell * 0.7);
      ctx.restore();
    }

    /* 터지는 알 조각 */
    for (var p = 0; p < S.particles.length; p++) {
      var pt = S.particles[p];
      var pk = pt.age / pt.life;
      ctx.globalAlpha = Math.max(0, 1 - pk);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1 - pk * 0.5), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 번쩍임 */
    if (S.flash > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(190, 200, 255," + (0.10 * S.flash).toFixed(3) + ")";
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
      step(dt, t);
      if (S.phase !== "running") { draw(t); return; }
    }
    draw(t);
    rafId = requestAnimationFrame(loop);
  }

  /* ---------------------------------------------------------------- 조작 */
  function localPoint(e) {
    var rect = view.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function cellAt(x, y) {
    var c = Math.floor((x - S.ox) / S.cell);
    var r = Math.floor((y - S.oy) / S.cell);
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return null;
    return { r: r, c: c };
  }

  var drag = null;

  view.canvas.addEventListener("pointerdown", function (e) {
    if (e.button != null && e.button > 0) return;
    if (e.cancelable) e.preventDefault();
    if (S.phase !== "running") { startRun(); return; }
    var pt = localPoint(e);
    var cell = cellAt(pt.x, pt.y);
    if (!cell) return;
    drag = { r: cell.r, c: cell.c, x: e.clientX, y: e.clientY, done: false };
    var movesBefore = S.moves;
    tapCell(cell);
    if (S.moves !== movesBefore) drag.done = true;
  }, { passive: false });

  view.canvas.addEventListener("pointermove", function (e) {
    if (S.phase !== "running" || !drag || drag.done) return;
    var dx = e.clientX - drag.x;
    var dy = e.clientY - drag.y;
    var th = Math.max(10, S.cell * 0.42);
    if (Math.sqrt(dx * dx + dy * dy) < th) return;
    var to;
    if (Math.abs(dx) >= Math.abs(dy)) to = { r: drag.r, c: drag.c + (dx > 0 ? 1 : -1) };
    else to = { r: drag.r + (dy > 0 ? 1 : -1), c: drag.c };
    drag.done = true;
    var from = { r: drag.r, c: drag.c };
    S.sel = null;
    if (inBounds(to)) attemptSwap(from, to);
  }, { passive: false });

  function endDrag() { drag = null; }
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    var k = e.key;
    var d = null;
    if (k === "ArrowLeft" || k === "a" || k === "A") d = [0, -1];
    else if (k === "ArrowRight" || k === "d" || k === "D") d = [0, 1];
    else if (k === "ArrowUp" || k === "w" || k === "W") d = [-1, 0];
    else if (k === "ArrowDown" || k === "s" || k === "S") d = [1, 0];
    if (d) {
      if (S.phase !== "running") return;
      e.preventDefault();
      if (S.sel) {
        var from = { r: S.sel.r, c: S.sel.c };
        var to = {
          r: HKX.clamp(from.r + d[0], 0, ROWS - 1),
          c: HKX.clamp(from.c + d[1], 0, COLS - 1)
        };
        S.sel = null;
        S.cursor = { r: to.r, c: to.c };
        if (to.r !== from.r || to.c !== from.c) attemptSwap(from, to);
      } else {
        S.cursor = {
          r: HKX.clamp(S.cursor.r + d[0], 0, ROWS - 1),
          c: HKX.clamp(S.cursor.c + d[1], 0, COLS - 1)
        };
        HK.sound.play("tap");
      }
      return;
    }
    if (k === " " || k === "Enter") {
      e.preventDefault();
      if (e.repeat) return;
      if (S.phase !== "running") { startRun(); return; }
      var cur = { r: S.cursor.r, c: S.cursor.c };
      if (S.sel && isAdjacent(S.sel, cur)) {
        var f = S.sel;
        S.sel = null;
        attemptSwap(f, cur);
      } else if (S.sel && S.sel.r === cur.r && S.sel.c === cur.c) {
        S.sel = null;
        HK.sound.play("tap");
      } else {
        S.sel = cur;
        HK.sound.play("tap");
      }
      return;
    }
    if (k === "Escape") S.sel = null;
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") {
      if (stopBtn.blur) stopBtn.blur();
      finishRun();
    }
  });

  view.onResize.push(function () {
    metrics();
    S.particles = [];
    draw(HKX.now());
  });

  /* 초기 화면(대기) */
  metrics();
  buildBoard();
  makeStars();
  updateHud(true);
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    var mv = findMoves(S.board);
    return {
      phase: S.phase,
      score: Math.round(S.score),
      timeLeft: S.timeLeft,
      moves: S.moves,
      cleared: S.cleared,
      chain: S.chain,
      chainBest: S.chainBest,
      sel: S.sel ? { r: S.sel.r, c: S.sel.c } : null,
      cursor: { r: S.cursor.r, c: S.cursor.c },
      board: S.board.map(function (row) { return row.slice(); }),
      movesAvailable: mv.slice(0, 12),
      moveCount: mv.length,
      cols: COLS,
      rows: ROWS,
      cell: S.cell,
      bw: S.bw,
      bh: S.bh,
      ox: S.ox,
      oy: S.oy,
      hint: S.hint ? { r: S.hint.r, c: S.hint.c, r2: S.hint.r2, c2: S.hint.c2 } : null,
      idle: S.idle,
      view: { w: view.w, h: view.h }
    };
  };
})();
