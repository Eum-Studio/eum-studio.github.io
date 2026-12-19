/* ==========================================================================
   하루이음 — assets/js/block.js
   동적 게임 ⑯ 네 칸 블록 (네 칸 조각 낙하·줄 지우기)
   --------------------------------------------------------------------------
   * 네 칸짜리 조각(테트로미노 7종)이 위에서 한 칸씩 내려옵니다. 좌우로
     옮기고 돌려서 바닥에 쌓고, 한 줄을 가득 채우면 그 줄이 지워집니다.
     지운 줄 수가 기록(클수록 좋음)이고, 조각이 꼭대기까지 차면 한 판이
     끝납니다. 지운 줄이 늘수록 떨어지는 속도가 빨라집니다.
   * 조작: 화면 왼쪽 탭(왼쪽 이동) · 가운데 탭(회전) · 오른쪽 탭(오른쪽 이동)
           · 아래로 쓸면 바로 내리기 · ←/→ · ↑ · ↓ · Space
   * 조각 낙하·줄 지우기는 기존 13종(리듬·사격·추적·색맞춤·쌓기·기억·균형·
     받기·회피·도약·반응·타이밍·점프)과 겹치지 않습니다.
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("blockStage");
  if (!board) return;

  var view = new HKX.Stage("blockCanvas");
  var overlay = document.getElementById("blockOverlay");
  var startBtn = document.getElementById("blockStart");
  var stopBtn = document.getElementById("blockStop");
  var hudLines = document.getElementById("blockLines");
  var hudPieces = document.getElementById("blockPieces");

  var COLS = 10;
  var ROWS = 12;

  var PIECES = {
    I: { color: "#34e7d4", hi: "#b8fbf2", cells: [[1, 1, 1, 1]] },
    O: { color: "#ffd166", hi: "#fff2c2", cells: [[1, 1], [1, 1]] },
    T: { color: "#a78bfa", hi: "#e8dcff", cells: [[0, 1, 0], [1, 1, 1]] },
    S: { color: "#34d399", hi: "#c5f7e2", cells: [[0, 1, 1], [1, 1, 0]] },
    Z: { color: "#fb7185", hi: "#ffd4da", cells: [[1, 1, 0], [0, 1, 1]] },
    J: { color: "#8b9cff", hi: "#dfe5ff", cells: [[1, 0, 0], [1, 1, 1]] },
    L: { color: "#ff8a5b", hi: "#ffe0cc", cells: [[0, 0, 1], [1, 1, 1]] }
  };
  var TYPES = ["I", "O", "T", "S", "Z", "J", "L"];

  var S = {
    phase: "idle",   /* idle → running → over */
    board: [],
    piece: null,
    nextType: null,
    bag: [],
    lines: 0,
    pieces: 0,
    elapsed: 0,
    dropTimer: 0,
    flash: 0,
    shake: 0,
    pops: [],
    cell: 20,
    bx: 0, by: 0, bw: 0, bh: 0,
    pointer: null
  };
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 도구 */
  function shade(hex, amt) {
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    if (amt < 0) {
      r = Math.round(r * (1 + amt)); g = Math.round(g * (1 + amt)); b = Math.round(b * (1 + amt));
    } else {
      r = Math.round(r + (255 - r) * amt); g = Math.round(g + (255 - g) * amt); b = Math.round(b + (255 - b) * amt);
    }
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  function emptyBoard() {
    var b = [];
    for (var y = 0; y < ROWS; y++) {
      var row = [];
      for (var x = 0; x < COLS; x++) row.push(null);
      b.push(row);
    }
    return b;
  }

  function rotateCW(m) {
    var rows = m.length;
    var cols = m[0].length;
    var out = [];
    for (var c = 0; c < cols; c++) {
      var row = [];
      for (var r = rows - 1; r >= 0; r--) row.push(m[r][c]);
      out.push(row);
    }
    return out;
  }

  function cloneMatrix(m) {
    return m.map(function (row) { return row.slice(); });
  }

  function collide(m, x, y) {
    for (var r = 0; r < m.length; r++) {
      for (var c = 0; c < m[r].length; c++) {
        if (!m[r][c]) continue;
        var bx = x + c;
        var by = y + r;
        if (bx < 0 || bx >= COLS || by >= ROWS) return true;
        if (by >= 0 && S.board[by][bx]) return true;
      }
    }
    return false;
  }

  function dropEvery() {
    return Math.max(0.13, 0.80 - S.lines * 0.045 - S.elapsed * 0.0022);
  }

  function gradeOf(n) {
    if (n >= 10) return "S";
    if (n >= 7) return "A";
    if (n >= 4) return "B";
    if (n >= 2) return "C";
    return "D";
  }

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    var pad = Math.max(6, Math.min(w, h) * 0.028);
    var cell = Math.floor(Math.min((w - pad * 2) / COLS, (h - pad * 2) / ROWS));
    S.cell = Math.max(10, cell);
    S.bw = S.cell * COLS;
    S.bh = S.cell * ROWS;
    S.bx = Math.round((w - S.bw) / 2);
    S.by = Math.round((h - S.bh) / 2);
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud() {
    if (hudLines) hudLines.textContent = S.lines + "줄";
    if (hudPieces) hudPieces.textContent = S.pieces + "개";
    board.setAttribute("data-lines", String(S.lines));
    board.setAttribute("data-pieces", String(S.pieces));
  }

  /* ------------------------------------------------------------------ 조각 */
  function nextFromBag() {
    if (!S.bag.length) {
      S.bag = TYPES.slice();
      for (var i = S.bag.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = S.bag[i];
        S.bag[i] = S.bag[j];
        S.bag[j] = tmp;
      }
    }
    return S.bag.pop();
  }

  function spawnPiece() {
    var type = S.nextType || nextFromBag();
    S.nextType = nextFromBag();
    var m = cloneMatrix(PIECES[type].cells);
    var x = Math.floor((COLS - m[0].length) / 2);
    S.piece = { type: type, m: m, x: x, y: 0, rot: 0 };
    S.dropTimer = 0;
    if (collide(m, x, 0)) {
      S.piece = null;
      finishRun(true);
      return false;
    }
    return true;
  }

  function move(dx) {
    if (S.phase !== "running" || !S.piece) return false;
    if (collide(S.piece.m, S.piece.x + dx, S.piece.y)) return false;
    S.piece.x += dx;
    HK.sound.play("tap");
    return true;
  }

  function rotate() {
    if (S.phase !== "running" || !S.piece) return false;
    var p = S.piece;
    var nm = rotateCW(p.m);
    var kicks = [0, -1, 1, -2, 2];
    for (var i = 0; i < kicks.length; i++) {
      if (!collide(nm, p.x + kicks[i], p.y)) {
        p.m = nm;
        p.x += kicks[i];
        p.rot = (p.rot + 1) % 4;
        HK.sound.play("tap");
        return true;
      }
    }
    return false;
  }

  function lockPiece() {
    var p = S.piece;
    if (!p) return;
    var topOut = false;
    for (var r = 0; r < p.m.length; r++) {
      for (var c = 0; c < p.m[r].length; c++) {
        if (!p.m[r][c]) continue;
        var bx = p.x + c;
        var by = p.y + r;
        if (by < 0) { topOut = true; continue; }
        S.board[by][bx] = p.type;
      }
    }
    S.piece = null;
    S.pieces += 1;
    if (topOut) { finishRun(true); return; }

    /* 한 줄 가득 차면 지우기 */
    var cleared = 0;
    for (var y = ROWS - 1; y >= 0; y--) {
      var full = true;
      for (var x = 0; x < COLS; x++) {
        if (!S.board[y][x]) { full = false; break; }
      }
      if (full) {
        S.board.splice(y, 1);
        var empty = [];
        for (var e = 0; e < COLS; e++) empty.push(null);
        S.board.unshift(empty);
        cleared += 1;
        y += 1;
      }
    }
    if (cleared > 0) {
      S.lines += cleared;
      S.flash = 1;
      S.pops.push({ text: "+" + cleared + "줄", life: 0.85, max: 0.85 });
      HK.sound.play("win");
    } else {
      HK.sound.play("near");
    }
    updateHud();
    spawnPiece();
  }

  function softStep() {
    if (S.phase !== "running" || !S.piece) return;
    if (!collide(S.piece.m, S.piece.x, S.piece.y + 1)) S.piece.y += 1;
    else lockPiece();
  }

  function hardDrop() {
    if (S.phase !== "running" || !S.piece) return;
    var guard = 0;
    while (S.piece && !collide(S.piece.m, S.piece.x, S.piece.y + 1) && guard < ROWS + 4) {
      S.piece.y += 1;
      guard++;
    }
    HK.sound.play("tap");
    lockPiece();
  }

  /* ------------------------------------------------------------------ 시작 */
  function startRun() {
    metrics();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    S.board = emptyBoard();
    S.bag = [];
    S.nextType = nextFromBag();
    S.piece = null;
    S.lines = 0;
    S.pieces = 0;
    S.elapsed = 0;
    S.dropTimer = 0;
    S.flash = 0;
    S.shake = 0;
    S.pops = [];
    S.pointer = null;
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "block" });
    spawnPiece();
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function finishRun(topped) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (topped) S.shake = 1;
    setPhase("over");
    var n = S.lines;
    var grade = gradeOf(n);
    var res = HKX.submit("block", n, "max");
    HKX.finish({
      gameId: "block",
      title: (topped ? "쌓였어요 · " : "지운 줄 ") + n + "줄",
      emoji: "🧱 " + grade + " · " + n + "줄",
      line: "지운 줄 " + n + "줄 · 놓은 조각 " + S.pieces + "개 · 등급 " + grade +
        (res.record && n > 0 ? " · 최고 기록 갱신!" : (res.best ? " · 최고 " + HKX.format("block", res.best) : "")),
      share: HK.shareLine("네 칸 블록", n + "줄", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: topped ? "wrong" : (res.record && n > 0 ? "win" : "ok")
    });
    draw(HKX.now());
  }

  /* ------------------------------------------------------------------ 그리기 */
  function blockAt(ctx, px, py, size, type, alpha) {
    var def = PIECES[type];
    if (!def) return;
    var inset = Math.max(1, size * 0.065);
    var r = Math.max(2, size * 0.20);
    var g = ctx.createLinearGradient(px, py, px, py + size);
    g.addColorStop(0, def.hi);
    g.addColorStop(0.36, def.color);
    g.addColorStop(1, shade(def.color, -0.32));
    ctx.save();
    if (alpha != null) ctx.globalAlpha = alpha;
    HKX.roundRect(ctx, px + inset, py + inset, size - inset * 2, size - inset * 2, r);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.22)";
    ctx.lineWidth = Math.max(1, size * 0.028);
    ctx.stroke();
    ctx.restore();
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
      ctx.translate((Math.random() - 0.5) * 8 * S.shake, (Math.random() - 0.5) * 8 * S.shake);
    }

    /* 배경 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#121433");
    bg.addColorStop(0.5, "#1c204c");
    bg.addColorStop(1, "#090b1f");
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    /* 판 바탕 */
    ctx.save();
    ctx.shadowColor = "rgba(52,231,212,.16)";
    ctx.shadowBlur = 24;
    HKX.roundRect(ctx, S.bx - 5, S.by - 5, S.bw + 10, S.bh + 10, 13);
    ctx.fillStyle = "rgba(7,9,24,.70)";
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1.2;
    HKX.roundRect(ctx, S.bx - 5, S.by - 5, S.bw + 10, S.bh + 10, 13);
    ctx.stroke();

    /* 칸 선 */
    ctx.strokeStyle = "rgba(255,255,255,.045)";
    ctx.lineWidth = 1;
    for (var c = 1; c < COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(S.bx + c * cell, S.by);
      ctx.lineTo(S.bx + c * cell, S.by + S.bh);
      ctx.stroke();
    }
    for (var r = 1; r < ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(S.bx, S.by + r * cell);
      ctx.lineTo(S.bx + S.bw, S.by + r * cell);
      ctx.stroke();
    }

    /* 쌓인 블록 */
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var type = S.board[y][x];
        if (!type) continue;
        blockAt(ctx, S.bx + x * cell, S.by + y * cell, cell, type, null);
      }
    }

    /* 현재 조각 + 착지 미리보기 */
    if (S.piece) {
      var p = S.piece;
      var gy = p.y;
      while (!collide(p.m, p.x, gy + 1) && gy < ROWS + 2) gy += 1;
      /* 미리보기(점선 윤곽) */
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,.28)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      for (var gr = 0; gr < p.m.length; gr++) {
        for (var gc = 0; gc < p.m[gr].length; gc++) {
          if (!p.m[gr][gc]) continue;
          var gyy = gy + gr;
          if (gyy < 0) continue;
          HKX.roundRect(ctx, S.bx + (p.x + gc) * cell + 3, S.by + gyy * cell + 3, cell - 6, cell - 6, Math.max(2, cell * 0.18));
          ctx.stroke();
        }
      }
      ctx.restore();
      /* 조각 본체 */
      for (var pr = 0; pr < p.m.length; pr++) {
        for (var pc = 0; pc < p.m[pr].length; pc++) {
          if (!p.m[pr][pc]) continue;
          var pyy = p.y + pr;
          if (pyy < 0) continue;
          blockAt(ctx, S.bx + (p.x + pc) * cell, S.by + pyy * cell, cell, p.type, null);
        }
      }
    }

    /* 줄 지우기 번쩍임 */
    if (S.flash > 0) {
      ctx.fillStyle = "rgba(255,255,255," + (S.flash * 0.14).toFixed(3) + ")";
      HKX.roundRect(ctx, S.bx, S.by, S.bw, S.bh, 8);
      ctx.fill();
    }

    /* 옆 공간: 다음 조각 · 지운 줄 (넓은 화면) */
    if (S.bx >= 74 && S.nextType) {
      var nm = PIECES[S.nextType].cells;
      var pc2 = Math.round(cell * 0.62);
      var pw = nm[0].length * pc2;
      var ph = nm.length * pc2;
      var pxx = Math.round(S.bx / 2 - pw / 2);
      var py0 = Math.round(S.by + cell * 2.4);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,.45)";
      ctx.font = HKX.font(Math.min(13, Math.max(10, cell * 0.44)), 800);
      ctx.fillText("다음", S.bx / 2, S.by + cell * 1.5);
      for (var nr = 0; nr < nm.length; nr++) {
        for (var nc = 0; nc < nm[nr].length; nc++) {
          if (!nm[nr][nc]) continue;
          blockAt(ctx, pxx + nc * pc2, py0 + nr * pc2, pc2, S.nextType, null);
        }
      }
    }
    var sideR = w - (S.bx + S.bw);
    if (sideR >= 74) {
      var rx = S.bx + S.bw + sideR / 2;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,.45)";
      ctx.font = HKX.font(Math.min(13, Math.max(10, cell * 0.44)), 800);
      ctx.fillText("지운 줄", rx, S.by + cell * 1.5);
      ctx.fillStyle = "rgba(255,255,255,.92)";
      ctx.font = HKX.font(Math.max(18, cell * 0.86), 900);
      ctx.fillText(String(S.lines), rx, S.by + cell * 2.7);
      ctx.fillStyle = "rgba(255,255,255,.42)";
      ctx.font = HKX.font(Math.min(12, Math.max(9, cell * 0.38)), 700);
      ctx.fillText("놓은 조각", rx, S.by + cell * 4.1);
      ctx.fillStyle = "rgba(255,255,255,.78)";
      ctx.font = HKX.font(Math.max(14, cell * 0.62), 800);
      ctx.fillText(String(S.pieces), rx, S.by + cell * 5.0);
    }

    /* +N줄 글자 */
    for (var pi = 0; pi < S.pops.length; pi++) {
      var pop = S.pops[pi];
      var k = pop.life / pop.max;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.7);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = HKX.font(HKX.clamp(cell * 1.25, 20, 44), 900);
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(6,8,22,.6)";
      ctx.strokeText(pop.text, w / 2, S.by + S.bh * 0.28 - (1 - k) * 26);
      ctx.fillStyle = "#ffd166";
      ctx.fillText(pop.text, w / 2, S.by + S.bh * 0.28 - (1 - k) * 26);
      ctx.restore();
    }

    ctx.restore();
  }

  /* ------------------------------------------------------------------ 진행 */
  function stepFrame(dt) {
    S.elapsed += dt;
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 3.4);
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 3.4);
    for (var i = S.pops.length - 1; i >= 0; i--) {
      S.pops[i].life -= dt;
      if (S.pops[i].life <= 0) S.pops.splice(i, 1);
    }
    if (S.piece) {
      S.dropTimer += dt;
      var guard = 0;
      while (S.phase === "running" && S.piece && S.dropTimer >= dropEvery() && guard < 3) {
        S.dropTimer -= dropEvery();
        if (!collide(S.piece.m, S.piece.x, S.piece.y + 1)) S.piece.y += 1;
        else lockPiece();
        guard++;
      }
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
  board.addEventListener("pointerdown", function (e) {
    if (e.target && e.target.closest && e.target.closest("button, a")) return;
    if (S.phase !== "running") return;
    if (e.cancelable) e.preventDefault();
    S.pointer = { sx: e.clientX, sy: e.clientY, moved: false };
  }, { passive: false });

  board.addEventListener("pointermove", function (e) {
    if (!S.pointer || S.phase !== "running") return;
    if (e.cancelable) e.preventDefault();
    var dx = e.clientX - S.pointer.sx;
    var dy = e.clientY - S.pointer.sy;
    if (dy > Math.max(26, view.h * 0.07) && dy > Math.abs(dx) * 1.2) {
      S.pointer.moved = true;
      S.pointer = null;
      hardDrop();
    }
  }, { passive: false });

  function endPointer(e) {
    if (!S.pointer || S.phase !== "running" || !e) { S.pointer = null; return; }
    var dx = e.clientX - S.pointer.sx;
    var dy = e.clientY - S.pointer.sy;
    if (dy > Math.max(26, view.h * 0.07) && dy > Math.abs(dx) * 1.2) {
      S.pointer = null;
      hardDrop();
      return;
    }
    if (Math.hypot(dx, dy) < 26) {
      var rect = view.canvas.getBoundingClientRect();
      if (rect.width) {
        var u = (e.clientX - rect.left) / rect.width;
        if (u < 0.30) move(-1);
        else if (u > 0.70) move(1);
        else rotate();
      }
    }
    S.pointer = null;
  }
  board.addEventListener("pointerup", endPointer);
  board.addEventListener("pointercancel", function () { S.pointer = null; });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === "BUTTON" && (e.key === " " || e.key === "Enter")) return;
    if (S.phase === "idle" || S.phase === "over") {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); startRun(); }
      return;
    }
    if (S.phase !== "running") return;
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === "ArrowLeft" || k === "a") { e.preventDefault(); move(-1); }
    else if (k === "ArrowRight" || k === "d") { e.preventDefault(); move(1); }
    else if (k === "ArrowUp" || k === "w") { e.preventDefault(); rotate(); }
    else if (k === "ArrowDown" || k === "s") { e.preventDefault(); softStep(); S.dropTimer = 0; }
    else if (e.key === " ") { e.preventDefault(); hardDrop(); }
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") finishRun(false);
  });

  view.onResize.push(function () { metrics(); draw(HKX.now()); });
  S.board = emptyBoard();
  S.nextType = nextFromBag();
  metrics();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    metrics();
    return {
      phase: S.phase,
      cols: COLS,
      rows: ROWS,
      cell: S.cell,
      bx: S.bx, by: S.by, bw: S.bw, bh: S.bh,
      board: S.board.map(function (row) {
        return row.map(function (c) { return c ? 1 : 0; });
      }),
      piece: S.piece ? {
        type: S.piece.type,
        m: cloneMatrix(S.piece.m),
        x: S.piece.x,
        y: S.piece.y,
        rot: S.piece.rot
      } : null,
      next: S.nextType,
      lines: S.lines,
      pieces: S.pieces,
      elapsed: S.elapsed,
      dropEvery: dropEvery(),
      view: { w: view.w, h: view.h }
    };
  };
})();
