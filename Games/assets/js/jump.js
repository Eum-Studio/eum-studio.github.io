/* ==========================================================================
   하루이음 — assets/js/jump.js
   동적 게임 ③ 한 칸 점프 (장애물 넘기)
   --------------------------------------------------------------------------
   * 다가오는 장애물을 뛰어넘습니다. 버틴 거리(m)가 기록(클수록 좋음).
   * 시간이 갈수록 빨라지고 장애물 간격이 좁아집니다. 부딪히면 한 판이 끝납니다.
   * 조작: 화면 탭 · 클릭 · Space/Enter
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("jumpStage");
  if (!board) return;

  var view = new HKX.Stage("jumpCanvas");
  var overlay = document.getElementById("jumpOverlay");
  var startBtn = document.getElementById("jumpStart");
  var stopBtn = document.getElementById("jumpStop");
  var hudScore = document.getElementById("jumpScore");
  var hudSpeed = document.getElementById("jumpSpeed");

  var S = {
    phase: "idle",   /* idle → running → over */
    elapsed: 0,
    meters: 0,
    speed: 0,
    y: 0,            /* 지면에서 떠 있는 높이(px) */
    vy: 0,
    air: false,
    obstacles: [],
    spawnIn: 1.0,
    ground: 0,
    jumpV: 0,
    gravity: 0,
    playerW: 0,
    playerH: 0,
    stars: []
  };
  var rafId = 0;
  var lastFrame = 0;

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function metrics() {
    var w = view.w;
    var h = view.h;
    S.ground = h * 0.80;
    S.playerW = HKX.clamp(h * 0.115, 18, 42);
    S.playerH = S.playerW * 1.2;
    S.gravity = h * 4.3;
    S.jumpV = -h * 1.62;
    return { w: w, h: h };
  }

  function makeStars() {
    S.stars = [];
    var n = 26;
    for (var i = 0; i < n; i++) {
      S.stars.push({
        x: Math.random(),
        y: Math.random() * 0.5,
        r: 0.7 + Math.random() * 1.5,
        a: 0.2 + Math.random() * 0.5
      });
    }
  }

  function startRun() {
    metrics();
    makeStars();
    S.elapsed = 0;
    S.meters = 0;
    S.y = 0;
    S.vy = 0;
    S.air = false;
    S.obstacles = [];
    S.spawnIn = 0.9;
    S.speed = view.w * 0.52;
    lastFrame = HKX.now();
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "jump" });
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function updateHud() {
    if (hudScore) hudScore.textContent = Math.round(S.meters) + "m";
    if (hudSpeed) hudSpeed.textContent = (1 + S.elapsed * 0.03).toFixed(1) + "×";
    board.setAttribute("data-score", String(Math.round(S.meters)));
  }

  function jump() {
    if (S.phase === "idle" || S.phase === "over") { startRun(); return; }
    if (S.phase !== "running" || S.air) return;
    S.vy = S.jumpV;
    S.air = true;
    HK.sound.play("tap");
  }

  function spawn() {
    var h = view.h;
    var heights = [0.11, 0.155, 0.2];
    var oh = h * heights[Math.floor(Math.random() * heights.length)];
    var ow = HKX.clamp(view.w * 0.032, 12, 30);
    S.obstacles.push({ x: view.w + ow, w: ow, h: oh });
  }

  function hit(p, o) {
    var px = view.w * 0.18;
    var pw = S.playerW;
    var ph = S.playerH;
    var py = S.ground - S.y - ph;
    var ox = o.x;
    var oy = S.ground - o.h;
    var pad = 2;
    return px + pw - pad > ox && px + pad < ox + o.w && py + ph - pad > oy;
  }

  function endRun(crashed) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    var meters = Math.max(0, Math.round(S.meters));
    var res = HKX.submit("jump", meters, "max");
    var t = HK.today();
    var grade = meters >= 400 ? "S" : meters >= 280 ? "A" : meters >= 170 ? "B" : meters >= 80 ? "C" : "D";
    HKX.finish({
      gameId: "jump",
      title: (crashed ? "부딪혔어요 · " : "기록 ") + meters + "m",
      emoji: "🏁 " + grade + " · " + meters + "m",
      line: "버틴 거리 " + meters + "m · 등급 " + grade +
        (res.record ? " · 최고 기록 갱신!" : " · 최고 " + HKX.format("jump", res.best)),
      share: "하루이음 한 칸 점프 #" + t.number + " — " + meters + "m (" + grade + ")\n" +
        "최고 " + HKX.format("jump", res.best) + "\n" +
        "https://prize7777777.github.io/Games/jump.html",
      replay: startRun,
      sound: crashed ? "wrong" : "win"
    });
    draw(HKX.now());
  }

  /* ------------------------------------------------------------------ 그리기 */
  function draw(t) {
    var ctx = view.ctx;
    var w = view.w;
    var h = view.h;
    if (!ctx) return;
    metrics();

    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#131530");
    sky.addColorStop(0.46, "#242557");
    sky.addColorStop(0.8, "#3b4c86");
    sky.addColorStop(1, "#22305c");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    /* 별 */
    for (var i = 0; i < S.stars.length; i++) {
      var st = S.stars[i];
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + st.a + ")";
      ctx.fill();
    }

    /* 달빛 */
    var moonX = w * 0.82;
    var moonY = h * 0.2;
    var halo = ctx.createRadialGradient(moonX, moonY, 2, moonX, moonY, h * 0.28);
    halo.addColorStop(0, "rgba(255,244,214,.55)");
    halo.addColorStop(1, "rgba(255,244,214,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(moonX, moonY, Math.min(22, h * 0.055), 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,248,226,.92)";
    ctx.fill();

    /* 능선 */
    var shift = (S.meters * 2.2) % (w || 1);
    ctx.fillStyle = "rgba(18,20,45,.55)";
    ctx.beginPath();
    ctx.moveTo(-shift, S.ground);
    for (var x = -shift; x <= w + 120; x += 120) {
      ctx.quadraticCurveTo(x + 40, S.ground - h * 0.16, x + 100, S.ground);
    }
    ctx.lineTo(w + 200, S.ground);
    ctx.lineTo(-shift, S.ground);
    ctx.fill();

    ctx.fillStyle = "rgba(12,14,34,.75)";
    ctx.beginPath();
    ctx.moveTo(-shift * 1.8, S.ground);
    for (var x2 = -shift * 1.8; x2 <= w + 90; x2 += 90) {
      ctx.quadraticCurveTo(x2 + 28, S.ground - h * 0.09, x2 + 76, S.ground);
    }
    ctx.lineTo(w + 200, S.ground);
    ctx.lineTo(-shift * 1.8, S.ground);
    ctx.fill();

    /* 지면 */
    ctx.fillStyle = "#0c0e24";
    ctx.fillRect(0, S.ground, w, h - S.ground);
    ctx.strokeStyle = "rgba(34,224,208,.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, S.ground);
    ctx.lineTo(w, S.ground);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,.14)";
    ctx.lineWidth = 1;
    var dashGap = 42;
    var offset = (S.meters * 6) % dashGap;
    for (var dx = -offset; dx < w; dx += dashGap) {
      ctx.beginPath();
      ctx.moveTo(dx, S.ground + (h - S.ground) * 0.45);
      ctx.lineTo(dx + 18, S.ground + (h - S.ground) * 0.45);
      ctx.stroke();
    }

    /* 장애물 */
    for (var oi = 0; oi < S.obstacles.length; oi++) {
      var o = S.obstacles[oi];
      var oy = S.ground - o.h;
      var og = ctx.createLinearGradient(o.x, oy, o.x + o.w, S.ground);
      og.addColorStop(0, "#ffb08a");
      og.addColorStop(1, "#ff6f4d");
      HKX.roundRect(ctx, o.x, oy, o.w, o.h, 5);
      ctx.fillStyle = og;
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,.18)";
      HKX.roundRect(ctx, o.x, oy, o.w, Math.min(6, o.h * 0.18), 3);
      ctx.fill();
    }

    /* 캐릭터 */
    var px = w * 0.18;
    var py = S.ground - S.y - S.playerH;
    if (S.air) {
      ctx.fillStyle = "rgba(34,224,208,.18)";
      HKX.roundRect(ctx, px - 10, py + S.playerH * 0.35, S.playerW * 0.9, S.playerH * 0.4, 8);
      ctx.fill();
    }
    var pg = ctx.createLinearGradient(px, py, px + S.playerW, py + S.playerH);
    pg.addColorStop(0, "#22e0d0");
    pg.addColorStop(1, "#7c5cf7");
    ctx.save();
    ctx.shadowColor = "rgba(34,224,208,.45)";
    ctx.shadowBlur = 14;
    HKX.roundRect(ctx, px, py, S.playerW, S.playerH, S.playerW * 0.34);
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(px + S.playerW * 0.66, py + S.playerH * 0.3, Math.max(1.8, S.playerW * 0.09), 0, Math.PI * 2);
    ctx.fillStyle = "#101229";
    ctx.fill();

    /* 하단 안내 */
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(255,255,255,.42)";
    ctx.font = HKX.font(Math.min(12.5, w * 0.034), 600);
    ctx.fillText("탭 · Space · Enter 로 점프", w / 2, h - Math.max(8, h * 0.026));
  }

  function loop() {
    var t = HKX.now();
    var dt = Math.min(0.05, (t - lastFrame) / 1000);
    lastFrame = t;

    if (S.phase === "running") {
      S.elapsed += dt;
      S.speed = view.w * (0.52 + Math.min(0.95, S.elapsed * 0.024));
      S.meters += dt * (5.5 + S.elapsed * 1.15);

      /* 점프 물리 */
      if (S.air) {
        S.vy += S.gravity * dt;
        S.y -= S.vy * dt;
        if (S.y <= 0) { S.y = 0; S.vy = 0; S.air = false; }
      }

      /* 장애물 */
      S.spawnIn -= dt;
      if (S.spawnIn <= 0) {
        spawn();
        S.spawnIn = Math.max(0.66, 1.28 - S.elapsed * 0.021) + Math.random() * 0.22;
      }
      for (var i = S.obstacles.length - 1; i >= 0; i--) {
        var o = S.obstacles[i];
        o.x -= S.speed * dt;
        if (o.x + o.w < -20) { S.obstacles.splice(i, 1); continue; }
        if (hit(null, o)) { endRun(true); return; }
      }
      updateHud();
    }

    draw(t);
    rafId = requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------ 조작 */
  board.addEventListener("pointerdown", function (e) {
    if (S.phase !== "running") return;
    if (e.cancelable) e.preventDefault();
    jump();
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (e.key !== " " && e.key !== "Enter") return;
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    if (S.phase !== "running") return;
    e.preventDefault();
    jump();
  });

  if (startBtn) startBtn.addEventListener("click", function () {
    startRun();
    if (!rafId) rafId = requestAnimationFrame(loop);
  });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase !== "running") return;
    endRun(false);
  });

  view.onResize.push(function () { draw(HKX.now()); });
  draw(HKX.now());
})();
