/* ==========================================================================
   하루이음 — assets/js/flip.js
   동적 게임 ⑳ 한 줄 뒤집기 (중력 뒤집기 러너)
   --------------------------------------------------------------------------
   * 좌우로 달리는 공이 화면 탭(또는 Space) 때마다 중력을 뒤집어 천장과 바닥
     사이를 오갑니다. 바닥이나 천장에서 숫은 장애물을 피해 버틴 거리(m)가
     기록(클수록 좋음)입니다.
   * 장애물이 막은 면의 반대쪽(바닥 장애물 → 천장, 천장 장애물 → 바닥)에 붙어
     있어야 통과합니다. 통과한 장애물 자리(필요한 면)에 놓인 별을 먹으면 +4m.
   * 조작: 화면 탭/클릭(뒤집기) · Space/Enter(뒤집기) · ↑/↓(뒤집기)
   * 기존 19종(핀볼·벽돌깨기·퍼팅·뱀·두더지·블록·리듬·사격·추적·색맞춤·쌓기·
     기억·균형·받기·회피·도약·반응·타이밍·점프)과 겹치지 않는 '중력 뒤집기'
     메커니즘입니다.
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("flipStage");
  if (!board) return;

  var view = new HKX.Stage("flipCanvas");
  var overlay = document.getElementById("flipOverlay");
  var startBtn = document.getElementById("flipStart");
  var stopBtn = document.getElementById("flipStop");
  var hudScore = document.getElementById("flipScore");
  var hudSpeed = document.getElementById("flipSpeed");

  var ACC = 46;               /* 중력 가속도(정규화 좌표/s²) — 반대 면까지 약 0.30초 */
  var FIRST_SPAWN = 0.55;     /* 첫 장애물이 나오기까지(초) */
  var OBSTACLE_MIN = 0.58;    /* 장애물이 막는 면의 비율(최소) */
  var OBSTACLE_MAX = 0.68;    /* 장애물이 막는 면의 비율(최대) */
  var ORB_BONUS = 4;          /* 별을 먹으면 더하는 거리(m) */
  var TAU = Math.PI * 2;

  var S = {
    phase: "idle",           /* idle → running → over */
    elapsed: 0,
    meters: 0,
    speed: 0,
    scroll: 0,
    g: 1,                    /* 1 = 아래(바닥)로, -1 = 위(천장)로 */
    p: 1,                    /* 정규화 위치: -1 천장 · +1 바닥 */
    pv: 0,
    flips: 0,
    passed: 0,
    orbsGot: 0,
    spawned: 0,
    lastSide: "",
    sameCount: 0,
    spawnIn: 0,
    obstacles: [],
    orbs: [],
    particles: [],
    texts: [],
    trail: [],
    shake: 0,
    flash: 0,
    stars: [],
    corridor: { top: 0, bottom: 0, h: 0 },
    r: 0,
    x: 0,
    restCeil: 0,
    restFloor: 0,
    midY: 0,
    half: 0,
    shownMeters: -1,
    shownSpeed: -1
  };
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    S.corridor.top = h * 0.085;
    S.corridor.bottom = h * 0.915;
    S.corridor.h = S.corridor.bottom - S.corridor.top;
    S.r = HKX.clamp(h * 0.048, 12, 28);
    S.x = w * 0.20;
    S.restCeil = S.corridor.top + S.r;
    S.restFloor = S.corridor.bottom - S.r;
    S.midY = (S.restCeil + S.restFloor) / 2;
    S.half = (S.restFloor - S.restCeil) / 2;
  }

  function makeStars() {
    S.stars = [];
    for (var i = 0; i < 34; i++) {
      S.stars.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.7 + Math.random() * 1.5,
        a: 0.18 + Math.random() * 0.42,
        ph: Math.random() * TAU
      });
    }
  }

  function playerY() {
    return S.midY + S.p * S.half;
  }

  function obstacleRect(o) {
    var oh = S.corridor.h * o.oh;
    if (o.side === "ceiling") {
      return { x: o.x, w: o.w, top: S.corridor.top, bottom: S.corridor.top + oh };
    }
    return { x: o.x, w: o.w, top: S.corridor.bottom - oh, bottom: S.corridor.bottom };
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud(force) {
    var m = Math.round(S.meters);
    var sp = Math.round((1 + Math.min(0.68, S.elapsed * 0.016) / 0.40) * 10) / 10;
    if (force || m !== S.shownMeters) {
      S.shownMeters = m;
      if (hudScore) hudScore.textContent = m + "m";
      board.setAttribute("data-score", String(m));
    }
    if (force || sp !== S.shownSpeed) {
      S.shownSpeed = sp;
      if (hudSpeed) hudSpeed.textContent = sp.toFixed(1) + "×";
    }
    board.setAttribute("data-flips", String(S.flips));
  }

  /* ---------------------------------------------------------------- 시작·종료 */
  function startRun() {
    metrics();
    S.elapsed = 0;
    S.meters = 0;
    S.speed = view.w * 0.40;
    S.scroll = 0;
    S.g = 1;
    S.p = 1;
    S.pv = 0;
    S.flips = 0;
    S.passed = 0;
    S.orbsGot = 0;
    S.spawned = 0;
    S.lastSide = "";
    S.sameCount = 0;
    S.spawnIn = FIRST_SPAWN;
    S.obstacles = [];
    S.orbs = [];
    S.particles = [];
    S.texts = [];
    S.trail = [];
    S.shake = 0;
    S.flash = 0;
    S.shownMeters = -1;
    S.shownSpeed = -1;
    S.lastW = view.w;
    makeStars();
    setPhase("running");
    updateHud(true);
    HKX.track("game_start", { game: "flip" });
    if (startBtn && startBtn.blur) startBtn.blur();
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function gradeOf(n) {
    if (n >= 300) return "S";
    if (n >= 200) return "A";
    if (n >= 125) return "B";
    if (n >= 60) return "C";
    return "D";
  }

  function finishRun(crashed) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    var n = Math.round(S.meters);
    var grade = gradeOf(n);
    var res = HKX.submit("flip", n, "max");
    HKX.finish({
      gameId: "flip",
      title: (crashed ? "부딪혔어요 · " : "기록 ") + n + "m",
      emoji: "🔄 " + grade + " · " + n + "m",
      line: "버틴 거리 " + n + "m · 뒤집기 " + S.flips + "번 · 장애물 " + S.passed + "개 돌파 · 별 " + S.orbsGot + "개 · 등급 " + grade +
        (res.record && n > 0 ? " · 최고 기록 갱신!" : (res.best ? " · 최고 " + HKX.format("flip", res.best) : "")),
      share: HK.shareLine("한 줄 뒤집기", n + "m", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: crashed ? "wrong" : (res.record && n > 0 ? "win" : "ok")
    });
    draw(HKX.now());
  }

  /* ---------------------------------------------------------------- 효과 */
  function burst(x, y, count, color, spread) {
    var sp0 = spread || 1;
    for (var i = 0; i < count; i++) {
      var a = Math.random() * TAU;
      var sp = (0.25 + Math.random() * 0.9) * sp0;
      S.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 1.4 + Math.random() * 2.4,
        color: color,
        age: 0,
        life: 0.32 + Math.random() * 0.28
      });
    }
    if (S.particles.length > 160) S.particles.splice(0, S.particles.length - 160);
  }

  /* ---------------------------------------------------------------- 조작 */
  function flip() {
    if (S.phase !== "running") return;
    S.g = -S.g;
    S.flips += 1;
    S.shake = Math.min(1, S.shake + 0.16);
    burst(S.x, playerY(), 6, "#9ff6ec", 0.9);
    HK.sound.play("tap");
  }

  function spawnObstacle() {
    var w = view.w;
    var side;
    if (S.spawned === 0) {
      side = "floor";                       /* 첫 장애물은 바닥을 막아 뒤집기를 유도 */
    } else {
      side = Math.random() < 0.5 ? "floor" : "ceiling";
      if (side === S.lastSide) S.sameCount += 1;
      else S.sameCount = 1;
      if (S.sameCount >= 2) {
        side = side === "floor" ? "ceiling" : "floor";
        S.sameCount = 1;
      }
    }
    S.lastSide = side;
    S.spawned += 1;
    var ow = HKX.clamp(w * 0.034, 16, 36);
    var oh = OBSTACLE_MIN + Math.random() * (OBSTACLE_MAX - OBSTACLE_MIN);
    var o = { x: w + ow * 0.5, w: ow, oh: oh, side: side, scored: false };
    S.obstacles.push(o);

    /* 별 — 통과해야 하는 면(장애물 반대쪽)의 공 경로 위 */
    var or = HKX.clamp(view.h * 0.024, 6.5, 13);
    var oy = side === "floor" ? S.restCeil : S.restFloor;
    S.orbs.push({ x: o.x + ow * 0.5, baseY: oy, r: or, got: false, ph: Math.random() * TAU });
  }

  function hitObstacle(o) {
    var rc = obstacleRect(o);
    var py = playerY();
    var rr = S.r * 0.80;
    var cx = HKX.clamp(S.x, rc.x, rc.x + rc.w);
    var cy = HKX.clamp(py, rc.top, rc.bottom);
    var dx = S.x - cx;
    var dy = py - cy;
    return dx * dx + dy * dy < rr * rr;
  }

  function step(dt) {
    var w = view.w;
    var t = HKX.now();
    S.elapsed += dt;
    S.speed = w * (0.40 + Math.min(0.68, S.elapsed * 0.016));
    S.scroll += S.speed * dt;
    S.meters += dt * (4.8 + Math.min(7.5, S.elapsed * 0.55));
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 3.4);
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 3.0);

    /* 중력 뒤집기 물리 */
    var rest = (S.p >= 1 && S.g > 0) || (S.p <= -1 && S.g < 0);
    if (!rest) {
      S.pv += S.g * ACC * dt;
      S.p += S.pv * dt;
      if (S.p >= 1) { S.p = 1; S.pv = 0; }
      else if (S.p <= -1) { S.p = -1; S.pv = 0; }
    }

    /* 궤적 */
    S.trail.push({ x: S.x, y: playerY(), life: 0.24, max: 0.24 });
    if (S.trail.length > 16) S.trail.shift();

    /* 장애물 */
    for (var i = S.obstacles.length - 1; i >= 0; i--) {
      var o = S.obstacles[i];
      o.x -= S.speed * dt;
      if (!o.scored) {
        if (hitObstacle(o)) { finishRun(true); return; }
        if (o.x + o.w < S.x - S.r) {
          o.scored = true;
          S.passed += 1;
        }
      }
      if (o.x + o.w < -50) S.obstacles.splice(i, 1);
    }

    /* 별 */
    var py = playerY();
    for (var j = S.orbs.length - 1; j >= 0; j--) {
      var orb = S.orbs[j];
      orb.x -= S.speed * dt;
      if (!orb.got) {
        if (Math.abs(orb.x - S.x) < S.r + orb.r * 0.95 &&
            Math.abs(orb.baseY - py) < S.r + orb.r * 0.95) {
          orb.got = true;
          S.orbsGot += 1;
          S.meters += ORB_BONUS;
          S.flash = Math.min(1, S.flash + 0.4);
          burst(orb.x, orb.baseY, 12, "#ffe28a", 1.1);
          S.texts.push({
            x: orb.x, y: orb.baseY - S.r * 0.6,
            text: "+" + ORB_BONUS + "m", color: "#ffe28a",
            age: 0, life: 0.7, max: 0.7
          });
          HK.sound.play("ok");
        }
      }
      if (orb.x < -40) S.orbs.splice(j, 1);
    }

    /* 새 장애물 */
    S.spawnIn -= dt;
    if (S.spawnIn <= 0) {
      spawnObstacle();
      S.spawnIn = Math.max(0.64, 1.10 - S.elapsed * 0.011) + Math.random() * 0.16;
    }

    /* 효과 */
    for (var p = S.particles.length - 1; p >= 0; p--) {
      var pt = S.particles[p];
      pt.age += dt;
      if (pt.age >= pt.life) { S.particles.splice(p, 1); continue; }
      pt.x += pt.vx * dt * 60;
      pt.y += pt.vy * dt * 60;
      pt.vy += dt * 1.6;
    }
    for (var x = S.texts.length - 1; x >= 0; x--) {
      S.texts[x].age += dt;
      if (S.texts[x].age >= S.texts[x].life) S.texts.splice(x, 1);
    }
    for (var k = S.trail.length - 1; k >= 0; k--) {
      S.trail[k].life -= dt;
      if (S.trail[k].life <= 0) S.trail.splice(k, 1);
    }

    updateHud(false);
  }

  /* ---------------------------------------------------------------- 그리기 */
  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;
    var C = S.corridor;

    ctx.save();
    if (S.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 6 * S.shake, (Math.random() - 0.5) * 6 * S.shake);
    }

    /* 배경 */
    var bg = ctx.createLinearGradient(0, 0, w * 0.2, h);
    bg.addColorStop(0, "#0d1030");
    bg.addColorStop(0.5, "#1a1f4d");
    bg.addColorStop(1, "#0a0c22");
    ctx.fillStyle = bg;
    ctx.fillRect(-16, -16, w + 32, h + 32);

    /* 별 */
    for (var i = 0; i < S.stars.length; i++) {
      var st = S.stars[i];
      var sx = st.x * w - ((S.scroll * 0.05 * (0.4 + st.a)) % w);
      if (sx < 0) sx += w;
      var tw = st.a * (0.7 + 0.3 * Math.sin(t * 0.002 + st.ph));
      ctx.beginPath();
      ctx.arc(sx, st.y * h, st.r, 0, TAU);
      ctx.fillStyle = "rgba(255,255,255," + tw.toFixed(3) + ")";
      ctx.fill();
    }

    /* 가운데 통로 은은한 빛 */
    var midGlow = ctx.createLinearGradient(0, C.top, 0, C.bottom);
    midGlow.addColorStop(0, "rgba(109, 94, 252, .16)");
    midGlow.addColorStop(0.5, "rgba(34, 184, 207, .07)");
    midGlow.addColorStop(1, "rgba(34, 184, 207, .16)");
    ctx.fillStyle = midGlow;
    ctx.fillRect(0, C.top, w, C.h);

    /* 천장·바닥 벽 띠 */
    ctx.fillStyle = "rgba(6, 8, 24, .92)";
    ctx.fillRect(0, 0, w, C.top);
    ctx.fillRect(0, C.bottom, w, h - C.bottom);

    /* 벽 눈금(스크롤) */
    var gap = Math.max(34, Math.round(w / 22));
    var off = S.scroll % gap;
    ctx.save();
    ctx.strokeStyle = "rgba(164, 176, 255, .22)";
    ctx.lineWidth = Math.max(1, h * 0.004);
    for (var tx = -off; tx < w + gap; tx += gap) {
      ctx.beginPath();
      ctx.moveTo(tx, 4);
      ctx.lineTo(tx, C.top - 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tx, C.bottom + 3);
      ctx.lineTo(tx, h - 4);
      ctx.stroke();
    }
    ctx.restore();

    /* 벽 경계 네온 라인 */
    ctx.save();
    ctx.shadowColor = "rgba(34, 224, 208, .6)";
    ctx.shadowBlur = 10;
    ctx.strokeStyle = "rgba(34, 224, 208, .85)";
    ctx.lineWidth = Math.max(1.8, h * 0.006);
    ctx.beginPath(); ctx.moveTo(0, C.top); ctx.lineTo(w, C.top); ctx.stroke();
    ctx.strokeStyle = "rgba(124, 140, 247, .85)";
    ctx.shadowColor = "rgba(124, 140, 247, .6)";
    ctx.beginPath(); ctx.moveTo(0, C.bottom); ctx.lineTo(w, C.bottom); ctx.stroke();
    ctx.restore();

    /* 장애물 */
    for (var oi = 0; oi < S.obstacles.length; oi++) {
      var o = S.obstacles[oi];
      var rc = obstacleRect(o);
      var rad = Math.min(8, o.w * 0.35, (rc.bottom - rc.top) * 0.15);
      ctx.save();
      ctx.shadowColor = "rgba(255, 138, 91, .5)";
      ctx.shadowBlur = 12;
      var og = ctx.createLinearGradient(0, rc.top, 0, rc.bottom);
      if (o.side === "ceiling") {
        og.addColorStop(0, "#ff6f4d");
        og.addColorStop(1, "#ffb08a");
      } else {
        og.addColorStop(0, "#ffb08a");
        og.addColorStop(1, "#ff6f4d");
      }
      HKX.roundRect(ctx, rc.x, rc.top, rc.w, rc.bottom - rc.top, rad);
      ctx.fillStyle = og;
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      /* 끝단 밝은 띠 */
      var tipY = o.side === "ceiling" ? rc.bottom - Math.min(10, (rc.bottom - rc.top) * 0.12) : rc.top;
      HKX.roundRect(ctx, rc.x, tipY, rc.w, Math.min(10, (rc.bottom - rc.top) * 0.12), rad * 0.6);
      ctx.fillStyle = "rgba(255, 240, 220, .55)";
      ctx.fill();
      ctx.restore();
    }

    /* 별(먹는 별) */
    for (var bi = 0; bi < S.orbs.length; bi++) {
      var orb = S.orbs[bi];
      if (orb.got) continue;
      var oy = orb.baseY + Math.sin(t * 0.004 + orb.ph) * 3;
      drawDiamond(ctx, orb.x, oy, orb.r, t);
    }

    /* 궤적 */
    for (var ti = 0; ti < S.trail.length; ti++) {
      var tr = S.trail[ti];
      var tk = tr.life / tr.max;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, S.r * (0.35 + 0.55 * tk), 0, TAU);
      ctx.fillStyle = "rgba(159, 246, 236," + (0.18 * tk).toFixed(3) + ")";
      ctx.fill();
    }

    /* 공 */ 
    var py = playerY();
    drawPlayer(ctx, S.x, py, S.r, S.g, S.p);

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
      ctx.font = HKX.font(HKX.clamp(h * 0.062, 15, 34), 900);
      ctx.shadowColor = "rgba(0,0,0,.5)";
      ctx.shadowBlur = 4;
      ctx.fillText(txt.text, txt.x, txt.y - xk * h * 0.07);
      ctx.restore();
    }

    /* 첫 안내 */
    if (S.phase === "running" && S.flips === 0 && S.elapsed < 2.6) {
      ctx.save();
      var hint = "탭 또는 Space로 뒤집기";
      var hf = HKX.clamp(h * 0.045, 12, 20);
      ctx.font = HKX.font(hf, 700);
      var hw = ctx.measureText(hint).width + 26;
      var hh = hf * 1.95;
      var hx = w / 2 - hw / 2;
      var hy = C.top + C.h * 0.5 - hh / 2;
      HKX.roundRect(ctx, hx, hy, hw, hh, hh / 2);
      ctx.fillStyle = "rgba(8, 12, 36, .78)";
      ctx.fill();
      ctx.strokeStyle = "rgba(159, 246, 236, .35)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,.88)";
      ctx.fillText(hint, w / 2, hy + hh / 2 + 0.5);
      ctx.restore();
    }

    /* 먹은 별 번쩍임 */
    if (S.flash > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(255, 236, 170," + (0.10 * S.flash).toFixed(3) + ")";
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawDiamond(ctx, x, y, r, t) {
    ctx.save();
    var pulse = 0.9 + 0.1 * Math.sin(t * 0.006);
    ctx.shadowColor = "rgba(255, 209, 102, .85)";
    ctx.shadowBlur = 14;
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    var s = r * pulse;
    var g = ctx.createLinearGradient(-s, -s, s, s);
    g.addColorStop(0, "#fff3c4");
    g.addColorStop(0.55, "#ffd166");
    g.addColorStop(1, "#f59f00");
    HKX.roundRect(ctx, -s, -s, s * 2, s * 2, s * 0.34);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  function drawPlayer(ctx, x, y, r, gravity, p) {
    /* 발밑(또는 천장) 그림자 */
    ctx.save();
    var surfY = gravity > 0 ? S.corridor.bottom : S.corridor.top;
    var gapToSurf = Math.abs(surfY - (y + gravity * r));
    var sa = Math.max(0, 0.28 - gapToSurf * 0.0022);
    if (sa > 0.01) {
      ctx.beginPath();
      ctx.ellipse(x, surfY, r * 1.05, r * 0.34, 0, 0, TAU);
      ctx.fillStyle = "rgba(0,0,0," + sa.toFixed(3) + ")";
      ctx.fill();
    }
    ctx.restore();

    /* 몸통 */
    ctx.save();
    ctx.shadowColor = "rgba(34, 224, 208, .72)";
    ctx.shadowBlur = 16;
    var g = ctx.createRadialGradient(x - r * 0.36, y - r * 0.4, r * 0.15, x, y, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.5, "#9ff6ec");
    g.addColorStop(1, "#22b8cf");
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    /* 눈 — 진행 방향(오른쪽)을 본다 */
    ctx.save();
    ctx.fillStyle = "#0d1830";
    var ex = x + r * 0.30;
    var ey = y - r * 0.14;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(1.6, r * 0.17), 0, TAU);
    ctx.fill();
    ctx.restore();

    /* 중력 방향 표시 — 몸 옆의 작은 화살표 */
    ctx.save();
    ctx.translate(x - r * 1.75, y + gravity * r * 2.2);
    ctx.strokeStyle = gravity > 0 ? "rgba(124, 140, 247, .7)" : "rgba(34, 224, 208, .7)";
    ctx.lineWidth = Math.max(1.5, r * 0.16);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.55 * gravity);
    ctx.lineTo(0, r * 0.55 * gravity);
    ctx.moveTo(-r * 0.36, r * 0.18 * gravity);
    ctx.lineTo(0, r * 0.58 * gravity);
    ctx.lineTo(r * 0.36, r * 0.18 * gravity);
    ctx.stroke();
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
    if (S.phase === "running") flip();
    else startRun();
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    var key = e.key;
    if (key === " " || key === "Enter" || key === "ArrowUp" || key === "ArrowDown" || key === "w" || key === "W" || key === "s" || key === "S") {
      if (S.phase === "running") {
        e.preventDefault();
        if (e.repeat) return;
        flip();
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

  /* 창 크기 변화: 통로·공·장애물 위치를 새 무대 비율(폭)에 맞춰 다시 잡는다 */
  view.onResize.push(function () {
    var sx = (S.lastW && S.lastW > 0) ? view.w / S.lastW : 1;
    metrics();
    for (var i = 0; i < S.obstacles.length; i++) {
      S.obstacles[i].x *= sx;
      S.obstacles[i].w *= sx;
    }
    for (var j = 0; j < S.orbs.length; j++) S.orbs[j].x *= sx;
    S.trail = [];
    S.lastW = view.w;
    draw(HKX.now());
  });

  /* 초기 화면(대기) */
  metrics();
  S.lastW = view.w;
  makeStars();
  S.speed = view.w * 0.40;
  updateHud(true);
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    var obs = [];
    for (var i = 0; i < S.obstacles.length; i++) {
      var o = S.obstacles[i];
      var rc = obstacleRect(o);
      obs.push({
        x: o.x, w: o.w, top: rc.top, bottom: rc.bottom,
        side: o.side, req: o.side === "floor" ? -1 : 1, scored: o.scored
      });
    }
    var orbs = [];
    for (var j = 0; j < S.orbs.length; j++) {
      orbs.push({ x: S.orbs[j].x, y: S.orbs[j].baseY, r: S.orbs[j].r, got: S.orbs[j].got });
    }
    return {
      phase: S.phase,
      elapsed: S.elapsed,
      meters: S.meters,
      speed: S.speed,
      g: S.g,
      p: S.p,
      pv: S.pv,
      flips: S.flips,
      passed: S.passed,
      orbsGot: S.orbsGot,
      spawned: S.spawned,
      spawnIn: S.spawnIn,
      player: { x: S.x, y: playerY(), r: S.r },
      corridor: { top: S.corridor.top, bottom: S.corridor.bottom, h: S.corridor.h },
      obstacles: obs,
      orbs: orbs,
      view: { w: view.w, h: view.h }
    };
  };
})();
