/* ==========================================================================
   하루이음 — assets/js/stack.js
   동적 게임 ⑦ 한 칸 쌓기 (블록 쌓기 아케이드)
   --------------------------------------------------------------------------
   * 아래에 탑이 있고, 위에서 블록이 좌우로 오갑니다. 가운데쯤 왔을 때 탭하면
     그 자리에 블록이 내려앉습니다. 겹치지 않은 부분은 잘려 나가 다음 블록이
     좁아지고, 완전히 어긋나면 한 판이 끝납니다.
   * 정확히 맞히면(가운데 4px 이내) 블록이 조금 넓어지고 '정확'이 올라갑니다.
   * 쌓은 층수가 기록(클수록 좋음)입니다. 층이 늘수록 블록이 빨라집니다.
   * 조작: 화면 탭 · 클릭 · Space/Enter
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("stackStage");
  if (!board) return;

  var view = new HKX.Stage("stackCanvas");
  var overlay = document.getElementById("stackOverlay");
  var startBtn = document.getElementById("stackStart");
  var stopBtn = document.getElementById("stackStop");
  var hudHeight = document.getElementById("stackHeight");
  var hudPerfect = document.getElementById("stackPerfect");
  var hudSpeed = document.getElementById("stackSpeed");

  var S = {
    phase: "idle",   /* idle → running → over */
    blocks: [],      /* 아래부터 차곡차곡: { x, w } */
    moving: null,    /* 움직이는 블록: { x, w, dir, speed } */
    height: 0,       /* 쌓은 층수(맨 아래 받침 제외) */
    perfect: 0,
    elapsed: 0,
    camY: 0,
    flash: 0,
    flashText: "",
    miss: null,
    hudAt: -1
  };
  var rafId = 0;
  var lastFrame = 0;
  var BH = 18, BOTTOM = 0, BASE_W = 0;
  var STARS = (function () {
    var a = [];
    for (var i = 0; i < 44; i++) {
      a.push({
        x: Math.random(), y: Math.random(),
        r: 0.5 + Math.random() * 1.4,
        a: 0.05 + Math.random() * 0.22,
        p: Math.random() * 6.28
      });
    }
    return a;
  })();

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var h = view.h;
    BH = HKX.clamp(Math.round(h * 0.062), 12, 26);
    BOTTOM = h - Math.max(16, h * 0.045);
    BASE_W = Math.max(60, view.w * 0.46);
    for (var i = 0; i < S.blocks.length; i++) {
      if (i === 0 && S.blocks[i].base) {
        S.blocks[i].w = BASE_W;
        if (S.blocks[i].w > view.w) S.blocks[i].w = view.w;
      }
    }
    S.camY = cameraY();
  }

  function cameraY() {
    return Math.max(0, S.blocks.length * BH - view.h * 0.66);
  }

  function speedNow() {
    return view.w * (0.32 + Math.min(0.62, S.height * 0.012));
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud() {
    if (hudHeight) hudHeight.textContent = S.height + "층";
    if (hudPerfect) hudPerfect.textContent = S.perfect + "회";
    if (hudSpeed) hudSpeed.textContent = (speedNow() / (view.w * 0.32)).toFixed(1) + "×";
    board.setAttribute("data-height", String(S.height));
    board.setAttribute("data-perfect", String(S.perfect));
  }

  function top() {
    return S.blocks[S.blocks.length - 1];
  }

  function spawn(side) {
    var t = top();
    var w = t ? t.w : BASE_W;
    var dir = side < 0 ? -1 : 1;
    S.moving = {
      x: side < 0 ? Math.max(0, view.w - w) : 0,
      w: w,
      dir: dir,
      speed: speedNow()
    };
  }

  /* ------------------------------------------------------------------ 진행 */
  function startRun() {
    metrics();
    S.blocks = [{ x: Math.max(0, (view.w - BASE_W) / 2), w: Math.min(BASE_W, view.w), base: true }];
    S.height = 0;
    S.perfect = 0;
    S.elapsed = 0;
    S.camY = 0;
    S.flash = 0;
    S.flashText = "";
    S.miss = null;
    spawn(Math.random() < 0.5 ? -1 : 1);
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "stack" });
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function drop() {
    if (S.phase !== "running" || !S.moving) return;
    var m = S.moving;
    var t = top();
    var left = Math.max(m.x, t.x);
    var right = Math.min(m.x + m.w, t.x + t.w);
    var overlap = right - left;
    m.speed = speedNow();

    if (overlap <= 2.5) {
      /* 완전히 어긋남 — 떨어진 블록을 그대로 떨어뜨리고 한 판 끝 */
      S.miss = { x: m.x, y: BOTTOM - (S.blocks.length + 1) * BH + S.camY, w: m.w, vy: 0, rot: 0 };
      endRun();
      return;
    }

    var dx = (m.x + m.w / 2) - (t.x + t.w / 2);
    var nx = left, nw = overlap;
    var perfectWin = Math.min(7, Math.max(4, t.w * 0.06));
    if (Math.abs(dx) <= perfectWin) {
      var grow = Math.min(t.w * 0.07, view.w * 0.03);
      nx = Math.max(0, left - grow / 2);
      nw = Math.min(view.w - nx, overlap + grow);
      S.perfect += 1;
      S.flash = 1;
      S.flashText = "정확 +";
      HK.sound.play("win");
    } else {
      HK.sound.play("ok");
    }

    S.blocks.push({ x: nx, w: nw });
    S.height += 1;
    S.camY = cameraY();
    /* 다음 블록은 반대쪽에서 출발해 지나가는 거리를 만든다 */
    spawn(m.dir > 0 ? 1 : -1);
    updateHud();
  }

  function gradeOf(n) {
    if (n >= 30) return "S";
    if (n >= 22) return "A";
    if (n >= 15) return "B";
    if (n >= 9) return "C";
    return "D";
  }

  function endRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    S.moving = null;
    updateHud();
    var n = S.height;
    var grade = gradeOf(n);
    var res = HKX.submit("stack", n, "max");
    if (startBtn) startBtn.disabled = false;
    HKX.finish({
      gameId: "stack",
      title: "쌓은 블록 " + n + "층",
      emoji: "🧱 " + grade + " · " + n + "층",
      line: "쌓은 층 " + n + " · 정확 " + S.perfect + "회 · 등급 " + grade +
        (res.record ? " · 최고 기록 갱신!" : " · 최고 " + HKX.format("stack", res.best)),
      share: HK.shareLine("한 칸 쌓기", n + "층", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: res.record ? "win" : "ok"
    });
    draw(HKX.now());
  }

  function step(dt) {
    S.elapsed += dt;
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 1.6);
    var m = S.moving;
    if (!m) return;
    m.speed = speedNow();
    m.x += m.dir * m.speed * dt;
    if (m.x <= 0) { m.x = 0; m.dir = 1; }
    var maxX = Math.max(0, view.w - m.w);
    if (m.x >= maxX) { m.x = maxX; m.dir = -1; }
    if (S.elapsed - S.hudAt > 0.25) { S.hudAt = S.elapsed; updateHud(); }
  }

  /* ------------------------------------------------------------------ 그리기 */
  function blockFill(ctx, x, y, w, h, i) {
    var g = ctx.createLinearGradient(x, y, x + w, y + h);
    if (i % 3 === 0) {
      g.addColorStop(0, "#5eead4");
      g.addColorStop(1, "#22b8cf");
    } else if (i % 3 === 1) {
      g.addColorStop(0, "#a5b4fc");
      g.addColorStop(1, "#6366f1");
    } else {
      g.addColorStop(0, "#fbcfe8");
      g.addColorStop(1, "#a78bfa");
    }
    ctx.fillStyle = g;
    HKX.roundRect(ctx, x, y, w, h, Math.min(7, h * 0.32));
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;

    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#0b1230");
    bg.addColorStop(0.55, "#131a42");
    bg.addColorStop(1, "#080b22");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    for (var si = 0; si < STARS.length; si++) {
      var st = STARS[si];
      var al = st.a * (0.7 + 0.3 * Math.sin(t / 1000 + st.p));
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + al.toFixed(3) + ")";
      ctx.fill();
    }

    /* 바닥 */
    ctx.fillStyle = "rgba(255,255,255,.04)";
    ctx.fillRect(0, BOTTOM + S.camY, w, h);

    /* 탑 */
    for (var i = 0; i < S.blocks.length; i++) {
      var b = S.blocks[i];
      var y = BOTTOM - (i + 1) * BH + S.camY;
      if (y > h || y + BH < 0) continue;
      blockFill(ctx, b.x, y, b.w, BH - 2, i);
    }

    var tp = top();
    if (tp && S.phase !== "idle") {
      var ty = BOTTOM - S.blocks.length * BH + S.camY;
      /* 다음 블록이 내려앉을 자리 */
      ctx.fillStyle = "rgba(34,224,208,.10)";
      HKX.roundRect(ctx, tp.x, ty - BH, tp.w, BH - 2, Math.min(7, BH * 0.32));
      ctx.fill();
      ctx.strokeStyle = "rgba(34,224,208,.35)";
      ctx.lineWidth = 1;
      ctx.stroke();
      /* 중심 안내선 */
      var cx = tp.x + tp.w / 2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(cx, ty - BH * 1.6);
      ctx.lineTo(cx, ty);
      ctx.strokeStyle = "rgba(255,255,255,.28)";
      ctx.stroke();
      ctx.setLineDash([]);
    }

    /* 움직이는 블록 */
    if (S.moving) {
      var m = S.moving;
      var my = BOTTOM - (S.blocks.length + 1) * BH + S.camY;
      ctx.save();
      ctx.shadowColor = "rgba(34,224,208,.55)";
      ctx.shadowBlur = 16;
      var mg = ctx.createLinearGradient(m.x, my, m.x + m.w, my + BH);
      mg.addColorStop(0, "#f0fdfa");
      mg.addColorStop(0.5, "#5eead4");
      mg.addColorStop(1, "#22b8cf");
      ctx.fillStyle = mg;
      HKX.roundRect(ctx, m.x, my, m.w, BH - 2, Math.min(7, BH * 0.32));
      ctx.fill();
      ctx.restore();
    }

    /* 떨어진 블록(마지막 순간) */
    if (S.miss) {
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = "#ff8a5b";
      HKX.roundRect(ctx, S.miss.x, S.miss.y, S.miss.w, BH - 2, 6);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    /* 큰 층수 표시 */
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,.92)";
    ctx.font = HKX.font(Math.min(w * 0.14, 46), 900);
    ctx.fillText(String(S.height), w / 2, h * 0.115);
    ctx.fillStyle = "rgba(255,255,255,.42)";
    ctx.font = HKX.font(Math.min(11, w * 0.03), 700);
    ctx.fillText("층", w / 2, h * 0.115 + Math.min(w * 0.10, 34));

    if (S.flash > 0) {
      ctx.globalAlpha = Math.min(1, S.flash);
      ctx.fillStyle = "#a7f3d0";
      ctx.font = HKX.font(Math.min(18, w * 0.05), 900);
      ctx.fillText(S.flashText, w / 2, h * 0.29);
      ctx.globalAlpha = 1;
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
  board.addEventListener("pointerdown", function (e) {
    if (e.cancelable) e.preventDefault();
    if (S.phase === "idle" || S.phase === "over") { startRun(); return; }
    drop();
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (e.key !== " " && e.key !== "Enter") return;
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    e.preventDefault();
    if (S.phase === "idle" || S.phase === "over") startRun();
    else drop();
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
    var tp = top();
    return {
      phase: S.phase,
      height: S.height,
      perfect: S.perfect,
      elapsed: S.elapsed,
      block: S.moving ? { x: S.moving.x, w: S.moving.w, dir: S.moving.dir, speed: S.moving.speed } : null,
      top: tp ? { x: tp.x, w: tp.w } : null,
      camY: S.camY,
      view: { w: view.w, h: view.h }
    };
  };
})();
