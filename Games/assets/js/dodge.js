/* ==========================================================================
   하루이음 — assets/js/dodge.js
   동적 게임 ⑤ 세 길 피하기 (레인 회피)
   --------------------------------------------------------------------------
   * 세 갈래 길로 내려오는 벽을 좌우로 자리를 옮겨 피합니다. 벽에 부딪히면
     한 판이 끝나고, 버틴 거리가 기록(클수록 좋음)입니다.
   * 길 위의 빛구슬을 먹으면 거리가 조금 늘어납니다. 시간이 갈수록 빨라지고
     두 길을 동시에 막는 벽이 늘어납니다.
   * 조작: 좌우 탭·드래그 · ←/→ (A/D)
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("dodgeStage");
  if (!board) return;

  var view = new HKX.Stage("dodgeCanvas");
  var overlay = document.getElementById("dodgeOverlay");
  var startBtn = document.getElementById("dodgeStart");
  var stopBtn = document.getElementById("dodgeStop");
  var hudMeters = document.getElementById("dodgeMeters");
  var hudPassed = document.getElementById("dodgePassed");
  var hudSpeed = document.getElementById("dodgeSpeed");

  var LANES = 3;
  var BASE_SPEED = 0.55;   /* 화면 높이 대비 배율(초당) */

  var S = {
    phase: "idle",   /* idle → running → over */
    elapsed: 0,
    meters: 0,
    speed: 0,
    lane: 1,
    laneX: 0,
    player: { w: 0, h: 0, y: 0 },
    laneW: 0,
    obstacles: [],
    orbs: [],
    spawnIn: 0.8,
    lastWaveAt: -9,
    lastBlocked: 1,
    passed: 0,
    orbsGot: 0,
    scroll: 0,
    hudAt: -1,
    hitAt: -9999,
    dragging: false,
    stars: []
  };
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    S.laneW = w / LANES;
    S.player.w = HKX.clamp(S.laneW * 0.44, 20, 48);
    S.player.h = S.player.w * 1.06;
    S.player.y = h * 0.79;
    if (!S.laneX) S.laneX = S.laneW * (S.lane + 0.5);
    for (var i = 0; i < S.obstacles.length; i++) S.obstacles[i].w = S.laneW * 0.64;
  }

  function makeStars() {
    S.stars = [];
    for (var i = 0; i < 22; i++) {
      S.stars.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.6 + Math.random() * 1.4,
        a: 0.12 + Math.random() * 0.3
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
    if (hudMeters) hudMeters.textContent = Math.round(S.meters) + "m";
    if (hudPassed) hudPassed.textContent = S.passed + "개";
    if (hudSpeed) hudSpeed.textContent = (S.speed / (view.h * BASE_SPEED)).toFixed(1) + "×";
    board.setAttribute("data-meters", String(Math.round(S.meters)));
    board.setAttribute("data-lane", String(S.lane));
  }

  /* ------------------------------------------------------------------ 진행 */
  function startRun() {
    metrics();
    makeStars();
    S.elapsed = 0;
    S.meters = 0;
    S.lane = 1;
    S.laneX = S.laneW * 1.5;
    S.obstacles = [];
    S.orbs = [];
    S.spawnIn = 0.75;
    S.lastWaveAt = -9;
    S.lastBlocked = 1;
    S.passed = 0;
    S.orbsGot = 0;
    S.scroll = 0;
    S.speed = view.h * BASE_SPEED;
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "dodge" });
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function laneCenter(i) { return S.laneW * (i + 0.5); }

  function wave() {
    var h = view.h;
    var gapFromLast = S.elapsed - S.lastWaveAt;
    var two = S.elapsed > 7 &&
      Math.random() < Math.min(0.58, 0.12 + S.elapsed * 0.013) &&
      !(S.lastBlocked === 2 && gapFromLast < 0.9);
    var order = [0, 1, 2];
    for (var i = order.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }
    var count = two ? 2 : 1;
    var blocked = order.slice(0, count);
    var oh = HKX.clamp(h * (0.075 + Math.random() * 0.05), 14, 40);
    var ow = S.laneW * 0.64;
    for (var b = 0; b < blocked.length; b++) {
      S.obstacles.push({
        lane: blocked[b],
        x: laneCenter(blocked[b]) - ow / 2,
        w: ow,
        y: -oh - (b === 1 ? oh * 0.35 : 0),
        h: oh
      });
    }
    var free = order.slice(count);
    if (free.length && Math.random() < 0.5) {
      var fl = free[Math.floor(Math.random() * free.length)];
      S.orbs.push({
        lane: fl,
        x: laneCenter(fl),
        y: -oh - 22,
        r: HKX.clamp(S.laneW * 0.12, 7, 13),
        got: false
      });
    }
    S.lastWaveAt = S.elapsed;
    S.lastBlocked = count;
  }

  function playerBox() {
    return {
      x: S.laneX - S.player.w / 2,
      y: S.player.y - S.player.h / 2,
      w: S.player.w,
      h: S.player.h
    };
  }

  function step(dt) {
    var h = view.h;
    S.elapsed += dt;
    S.speed = h * (BASE_SPEED + Math.min(0.92, S.elapsed * 0.0135));
    S.meters += dt * (5 + S.elapsed * 0.13);
    S.scroll = (S.scroll + S.speed * dt) % 1000;
    if (S.elapsed - S.hudAt > 0.2) { S.hudAt = S.elapsed; updateHud(); }

    /* 차선 이동(부드럽게) */
    var target = laneCenter(S.lane);
    var k = Math.min(1, dt * 15);
    S.laneX += (target - S.laneX) * k;
    if (Math.abs(target - S.laneX) < 0.4) S.laneX = target;

    /* 벽·구슬 생성 */
    S.spawnIn -= dt;
    if (S.spawnIn <= 0) {
      wave();
      S.spawnIn = Math.max(0.52, 1.05 - S.elapsed * 0.0085) + Math.random() * 0.14;
    }

    var pb = playerBox();
    var i;

    /* 벽 */
    for (i = S.obstacles.length - 1; i >= 0; i--) {
      var o = S.obstacles[i];
      o.y += S.speed * dt;
      o.x = laneCenter(o.lane) - o.w / 2;
      if (o.y > h + o.h) {
        S.obstacles.splice(i, 1);
        S.passed += 1;
        continue;
      }
      if (pb.x < o.x + o.w - 3 && pb.x + pb.w > o.x + 3 && pb.y < o.y + o.h && pb.y + pb.h > o.y) {
        S.hitAt = HKX.now();
        endRun(true);
        return;
      }
    }

    /* 빛구슬 */
    for (i = S.orbs.length - 1; i >= 0; i--) {
      var b2 = S.orbs[i];
      b2.y += S.speed * dt;
      if (b2.y - b2.r > h + 12) { S.orbs.splice(i, 1); continue; }
      if (Math.abs(b2.x - S.laneX) < S.player.w / 2 + b2.r * 0.6 &&
          Math.abs(b2.y - S.player.y) < S.player.h / 2 + b2.r * 0.8) {
        S.orbs.splice(i, 1);
        S.orbsGot += 1;
        S.meters += 3;
        HK.sound.play("near");
      }
    }
  }

  function gradeOf(m) {
    if (m >= 330) return "S";
    if (m >= 230) return "A";
    if (m >= 150) return "B";
    if (m >= 90) return "C";
    return "D";
  }

  function endRun(crashed) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    var m = Math.max(0, Math.round(S.meters));
    updateHud();
    var grade = gradeOf(m);
    var res = HKX.submit("dodge", m, "max");
    var t = HK.today();
    if (startBtn) startBtn.disabled = false;
    HKX.finish({
      gameId: "dodge",
      title: (crashed ? "부딪혔어요 · " : "기록 ") + m + "m",
      emoji: "🛣️ " + grade + " · " + m + "m",
      line: "버틴 거리 " + m + "m · 벽 " + S.passed + "개 통과 · 등급 " + grade +
        (res.record ? " · 최고 기록 갱신!" : " · 최고 " + HKX.format("dodge", res.best)),
      share: "하루이음 세 길 피하기 #" + t.number + " — " + m + "m (" + grade + ")\n" +
        "벽 " + S.passed + "개 통과 · 빛구슬 " + S.orbsGot + "개\n" +
        "최고 " + HKX.format("dodge", res.best) + "\n" +
        "https://eum-studio.github.io/Games/dodge.html",
      replay: startRun,
      sound: crashed ? "wrong" : "win"
    });
    draw(HKX.now());
  }

  /* ------------------------------------------------------------------ 그리기 */
  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;
    var laneW = S.laneW;

    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#141634");
    bg.addColorStop(0.45, "#1c1f4a");
    bg.addColorStop(1, "#0b0e27");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* 별 */
    for (var s = 0; s < S.stars.length; s++) {
      var st = S.stars[s];
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + st.a + ")";
      ctx.fill();
    }

    /* 길 바닥 */
    var road = ctx.createLinearGradient(0, 0, 0, h);
    road.addColorStop(0, "rgba(255,255,255,.02)");
    road.addColorStop(1, "rgba(34,184,207,.07)");
    ctx.fillStyle = road;
    ctx.fillRect(0, 0, w, h);

    /* 차선 경계 */
    ctx.strokeStyle = "rgba(255,255,255,.13)";
    ctx.lineWidth = 1.4;
    for (var i = 1; i < LANES; i++) {
      ctx.beginPath();
      ctx.moveTo(laneW * i, 0);
      ctx.lineTo(laneW * i, h);
      ctx.stroke();
    }

    /* 흐르는 점선 */
    var gap = 54;
    var off = S.scroll % gap;
    ctx.strokeStyle = "rgba(124,140,247,.5)";
    ctx.lineWidth = 2.4;
    ctx.setLineDash([16, gap - 16]);
    ctx.lineDashOffset = -off;
    for (var l = 1; l < LANES; l++) {
      ctx.beginPath();
      ctx.moveTo(laneW * l, 0);
      ctx.lineTo(laneW * l, h);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;

    /* 벽 */
    for (var oi = 0; oi < S.obstacles.length; oi++) {
      var o = S.obstacles[oi];
      var og = ctx.createLinearGradient(o.x, o.y, o.x, o.y + o.h);
      og.addColorStop(0, "#ffc7a8");
      og.addColorStop(1, "#ff5f6d");
      ctx.save();
      ctx.shadowColor = "rgba(255,111,77,.35)";
      ctx.shadowBlur = 12;
      HKX.roundRect(ctx, o.x, o.y, o.w, o.h, Math.min(9, o.h * 0.34));
      ctx.fillStyle = og;
      ctx.fill();
      ctx.restore();
    }

    /* 빛구슬 */
    for (var bi = 0; bi < S.orbs.length; bi++) {
      var b2 = S.orbs[bi];
      var pulse = 0.72 + 0.28 * Math.sin(t / 260 + bi);
      ctx.save();
      ctx.shadowColor = "rgba(34,224,208,.7)";
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(b2.x, b2.y, b2.r * pulse, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(159,248,238,.95)";
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(b2.x, b2.y, b2.r * 1.9, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(34,224,208," + (0.16 + 0.16 * pulse) + ")";
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    /* 플레이어 */
    if (S.phase !== "idle") {
      var px = S.laneX;
      var py = S.player.y;
      var pw = S.player.w;
      var ph = S.player.h;
      ctx.save();
      ctx.shadowColor = "rgba(34,224,208,.6)";
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(px, py - ph * 0.62);
      ctx.lineTo(px + pw * 0.5, py + ph * 0.44);
      ctx.lineTo(px + pw * 0.2, py + ph * 0.28);
      ctx.lineTo(px, py + ph * 0.5);
      ctx.lineTo(px - pw * 0.2, py + ph * 0.28);
      ctx.lineTo(px - pw * 0.5, py + ph * 0.44);
      ctx.closePath();
      var pgrad = ctx.createLinearGradient(px - pw / 2, py - ph / 2, px + pw / 2, py + ph / 2);
      pgrad.addColorStop(0, "#9ff8ee");
      pgrad.addColorStop(0.55, "#22e0d0");
      pgrad.addColorStop(1, "#7c5cf7");
      ctx.fillStyle = pgrad;
      ctx.fill();
      ctx.restore();
    }

    /* 거리 */
    if (S.phase !== "idle") {
      var label = Math.round(S.meters) + "m";
      var fs = Math.min(24, w * 0.066);
      ctx.font = HKX.font(fs, 900);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var tw = ctx.measureText(label).width;
      var pillW = tw + fs * 1.15;
      var pillH = fs * 1.55;
      HKX.roundRect(ctx, w / 2 - pillW / 2, h * 0.115 - pillH / 2, pillW, pillH, pillH / 2);
      ctx.fillStyle = "rgba(10,12,36,.62)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.10)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.94)";
      ctx.fillText(label, w / 2, h * 0.115);
    }

    if (h >= 240) {
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "rgba(255,255,255,.32)";
      ctx.font = HKX.font(Math.min(12, w * 0.033), 600);
      ctx.fillText("좌우를 눌러 자리를 옮깁니다 · 빛구슬 +3m", w / 2, h - 8);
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
  function laneFromEvent(e) {
    var rect = view.canvas.getBoundingClientRect();
    if (!rect.width) return S.lane;
    var x = (e.clientX - rect.left) / rect.width * view.w;
    return HKX.clamp(Math.floor(x / S.laneW), 0, LANES - 1);
  }

  function moveTo(lane) {
    var next = HKX.clamp(lane, 0, LANES - 1);
    if (next === S.lane) return;
    S.lane = next;
    HK.sound.play("tap");
    updateHud();
  }

  board.addEventListener("pointerdown", function (e) {
    if (e.cancelable) e.preventDefault();
    S.dragging = true;
    if (S.phase === "idle" || S.phase === "over") { startRun(); return; }
    moveTo(laneFromEvent(e));
  }, { passive: false });

  board.addEventListener("pointermove", function (e) {
    if (!S.dragging || S.phase !== "running") return;
    if (e.cancelable) e.preventDefault();
    moveTo(laneFromEvent(e));
  }, { passive: false });

  window.addEventListener("pointerup", function () { S.dragging = false; });
  window.addEventListener("pointercancel", function () { S.dragging = false; });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      e.preventDefault();
      if (S.phase === "running") moveTo(S.lane - 1);
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      e.preventDefault();
      if (S.phase === "running") moveTo(S.lane + 1);
    } else if (e.key === " " || e.key === "Enter") {
      if (S.phase !== "running") { e.preventDefault(); startRun(); }
    }
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") endRun(false);
  });

  view.onResize.push(function () { metrics(); draw(HKX.now()); });
  metrics();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    return {
      phase: S.phase,
      meters: Math.round(S.meters),
      lane: S.lane,
      laneX: Math.round(S.laneX),
      speed: S.speed,
      passed: S.passed,
      orbs: S.orbsGot,
      obstacles: S.obstacles.map(function (o) { return { lane: o.lane, y: o.y, h: o.h }; }),
      playerY: S.player.y,
      playerH: S.player.h,
      view: { w: view.w, h: view.h }
    };
  };
})();
