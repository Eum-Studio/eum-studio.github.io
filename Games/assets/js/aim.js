/* ==========================================================================
   하루이음 — assets/js/aim.js
   동적 게임 ⑩ 한 칸 사격 (조준·사격 아케이드)
   --------------------------------------------------------------------------
   * 아래 포대에서 움직이는 목표물을 향해 탭해 발사합니다. 탄은 날아가는
     시간이 있어 움직이는 목표는 앞자리를 노려야 맞습니다.
   * 세 번 빗나가면 한 판이 끝나고, 맞힌 목표 수가 기록(클수록 좋음)입니다.
   * 시간이 갈수록 목표가 빨라지고, 12개를 넘기면 목표가 세 개까지 늘어납니다.
   * 조작: 화면 탭·클릭 · Space/Enter · 방향키 조준
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("aimStage");
  if (!board) return;

  var view = new HKX.Stage("aimCanvas");
  var overlay = document.getElementById("aimOverlay");
  var startBtn = document.getElementById("aimStart");
  var stopBtn = document.getElementById("aimStop");
  var hudHits = document.getElementById("aimHits");
  var hudMisses = document.getElementById("aimMisses");
  var hudSpeed = document.getElementById("aimSpeed");

  var MAX_MISSES = 3;
  var HUES = [
    { ring: "#ffb45b", core: "#ff8a5b", halo: "rgba(255,180,91,.55)" },
    { ring: "#5eead4", core: "#22e0d0", halo: "rgba(34,224,208,.55)" },
    { ring: "#f9a8d4", core: "#f472b6", halo: "rgba(244,114,182,.55)" }
  ];
  var STARS = (function () {
    var a = [];
    for (var i = 0; i < 42; i++) {
      a.push({
        x: Math.random(), y: Math.random(),
        r: 0.5 + Math.random() * 1.4,
        a: 0.06 + Math.random() * 0.24,
        p: Math.random() * 6.28
      });
    }
    return a;
  })();

  var S = {
    phase: "idle",   /* idle → running → over */
    elapsed: 0,
    hits: 0,
    misses: 0,
    cooldown: 0,
    spawnTimer: 0,
    shootFx: 0,
    shake: 0,
    turretR: 0,
    targets: [],
    shots: [],
    bursts: [],
    popups: [],
    aim: { x: 0, y: 0 },
    turret: { x: 0, y: 0 }
  };
  var rafId = 0;
  var lastFrame = 0;
  var hudAt = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    S.turret.x = w * 0.5;
    S.turret.y = h * 0.90;
    S.turretR = HKX.clamp(h * 0.075, 17, 38);
    if (!S.aim.x && !S.aim.y) { S.aim.x = w * 0.5; S.aim.y = h * 0.25; }
    S.aim.x = HKX.clamp(S.aim.x, 0, w);
    S.aim.y = HKX.clamp(S.aim.y, 0, h);
  }

  function targetR() {
    return HKX.clamp(view.h * 0.085, 17, 46);
  }

  function spanNow() {
    /* 가로로 넓어진 무대에서도 목표물이 지나가는 시간이 비슷하도록 기하평균을 씁니다 */
    return Math.sqrt(view.w * view.h);
  }

  function shotSpeed() {
    return Math.max(view.w, view.h) * 2.0;
  }

  function speedMul() {
    return 1 + Math.min(1.15, S.elapsed * 0.032);
  }

  function maxTargets() {
    return S.hits >= 12 ? 3 : 2;
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud() {
    if (hudHits) hudHits.textContent = S.hits + "개";
    if (hudMisses) hudMisses.textContent = S.misses + " / " + MAX_MISSES;
    if (hudSpeed) hudSpeed.textContent = speedMul().toFixed(1) + "×";
    board.setAttribute("data-hits", String(S.hits));
    board.setAttribute("data-misses", String(S.misses));
  }

  /* ------------------------------------------------------------------ 시작 */
  function spawnTarget(initial) {
    var r = targetR();
    var w = view.w;
    var h = view.h;
    var top = h * 0.09 + r;
    var bottom = h * 0.60 - r;
    var y = top + Math.random() * Math.max(1, bottom - top);
    var sp = spanNow() * (0.155 + Math.random() * 0.10) * speedMul();
    var fromLeft = Math.random() < 0.5;
    var x = initial ? w * (0.18 + Math.random() * 0.64) : (fromLeft ? r : w - r);
    var vx = initial ? (Math.random() < 0.5 ? -sp : sp) : (fromLeft ? sp : -sp);
    S.targets.push({
      x: x, y: y, r: r, vx: vx,
      hue: Math.floor(Math.random() * HUES.length),
      ring: 0
    });
  }

  function startRun() {
    metrics();
    S.elapsed = 0;
    S.hits = 0;
    S.misses = 0;
    S.cooldown = 0;
    S.spawnTimer = 0.5;
    S.shootFx = 0;
    S.shake = 0;
    S.targets = [];
    S.shots = [];
    S.bursts = [];
    S.popups = [];
    S.aim.x = view.w * 0.5;
    S.aim.y = view.h * 0.26;
    spawnTarget(true);
    spawnTarget(true);
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "aim" });
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------ 발사 */
  function fire() {
    if (S.phase !== "running" || S.cooldown > 0) return;
    var tx = S.turret.x;
    var ty = S.turret.y;
    var dx = S.aim.x - tx;
    var dy = S.aim.y - ty;
    var d = Math.sqrt(dx * dx + dy * dy) || 1;
    var sp = shotSpeed();
    var off = S.turretR + 5;
    S.shots.push({
      x: tx + (dx / d) * off,
      y: ty + (dy / d) * off,
      vx: (dx / d) * sp,
      vy: (dy / d) * sp,
      life: 0
    });
    S.cooldown = 0.24;
    S.shootFx = 1;
    HK.sound.play("tap");
  }

  function burst(x, y, color) {
    for (var i = 0; i < 14; i++) {
      var a = Math.random() * Math.PI * 2;
      var v = view.h * (0.25 + Math.random() * 0.65);
      S.bursts.push({
        x: x, y: y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.42 + Math.random() * 0.24,
        age: 0,
        r: 1.6 + Math.random() * 2.4,
        color: color
      });
    }
  }

  function popup(x, y, text, color) {
    S.popups.push({ x: x, y: y, text: text, color: color, age: 0 });
  }

  function gradeOf(n) {
    if (n >= 28) return "S";
    if (n >= 20) return "A";
    if (n >= 13) return "B";
    if (n >= 6) return "C";
    return "D";
  }

  function endRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    var n = S.hits;
    var grade = gradeOf(n);
    var res = HKX.submit("aim", n, "max");
    HKX.finish({
      gameId: "aim",
      title: "명중 " + n + "개",
      emoji: "🎯 " + grade + " · " + n + "개",
      line: "명중 " + n + "개 · 빗나감 " + S.misses + "회 · 등급 " + grade +
        (res.record ? " · 최고 기록 갱신!" : " · 최고 " + HKX.format("aim", res.best)),
      share: HK.shareLine("한 칸 사격", n + "개", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: res.record ? "win" : "ok"
    });
    draw(HKX.now());
  }

  /* ------------------------------------------------------------------ 진행 */
  function step(dt) {
    S.elapsed += dt;
    if (S.cooldown > 0) S.cooldown = Math.max(0, S.cooldown - dt);
    if (S.shootFx > 0) S.shootFx = Math.max(0, S.shootFx - dt * 5);
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 3.4);

    var w = view.w;
    var h = view.h;

    /* 목표물 이동 (좌우 반사) */
    var speedNow = h * (0.16 + 0.10) * speedMul();
    for (var ti = 0; ti < S.targets.length; ti++) {
      var t = S.targets[ti];
      t.x += t.vx * dt;
      if (t.x < t.r) { t.x = t.r; t.vx = Math.abs(t.vx); }
      if (t.x > w - t.r) { t.x = w - t.r; t.vx = -Math.abs(t.vx); }
      /* 너무 느린 목표는 최소 속도까지 가속해 멈춰 서지 않게 한다 */
      var minSp = spanNow() * 0.125 * speedMul();
      if (Math.abs(t.vx) < minSp) t.vx = (t.vx < 0 ? -1 : 1) * minSp;
      if (t.ring > 0) t.ring = Math.max(0, t.ring - dt * 3);
    }

    /* 목표 보충 */
    S.spawnTimer -= dt;
    if (S.targets.length < maxTargets() && S.spawnTimer <= 0) {
      spawnTarget(false);
      S.spawnTimer = Math.max(0.35, 0.85 - S.elapsed * 0.02);
    }

    /* 탄 이동·명중 판정 */
    for (var si = S.shots.length - 1; si >= 0; si--) {
      var p = S.shots[si];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life += dt;
      var hitIdx = -1;
      for (var k = 0; k < S.targets.length; k++) {
        var tg = S.targets[k];
        var ddx = p.x - tg.x;
        var ddy = p.y - tg.y;
        var rr = tg.r + Math.max(6, tg.r * 0.4);
        if (ddx * ddx + ddy * ddy <= rr * rr) { hitIdx = k; break; }
      }
      if (hitIdx !== -1) {
        var hitT = S.targets[hitIdx];
        var hue = HUES[hitT.hue];
        burst(hitT.x, hitT.y, hue.ring);
        popup(hitT.x, hitT.y - hitT.r * 0.6, "+1", hue.ring);
        S.targets.splice(hitIdx, 1);
        S.shots.splice(si, 1);
        S.hits += 1;
        S.spawnTimer = Math.min(S.spawnTimer, 0.18);
        HK.sound.play(S.hits % 5 === 0 ? "win" : "ok");
        updateHud();
        continue;
      }
      if (p.x < -26 || p.x > w + 26 || p.y < -26 || p.y > h + 26 || p.life > 2.4) {
        S.shots.splice(si, 1);
        S.misses += 1;
        S.shake = 1;
        popup(HKX.clamp(p.x, 20, w - 20), HKX.clamp(p.y, 20, h - 20), "X", "#ff8a8a");
        HK.sound.play("wrong");
        updateHud();
        if (S.misses >= MAX_MISSES) { endRun(); return; }
      }
    }

    /* 파편·표시 갱신 */
    for (var bi = S.bursts.length - 1; bi >= 0; bi--) {
      var b = S.bursts[bi];
      b.age += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 0.96;
      b.vy *= 0.96;
      if (b.age >= b.life) S.bursts.splice(bi, 1);
    }
    for (var pi = S.popups.length - 1; pi >= 0; pi--) {
      var pp = S.popups[pi];
      pp.age += dt;
      pp.y -= h * 0.10 * dt;
      if (pp.age > 0.7) S.popups.splice(pi, 1);
    }

    if (S.elapsed - hudAt > 0.2) { hudAt = S.elapsed; updateHud(); }
    /* 사용하지 않는 변수 경고 방지용 참조 */
    if (speedNow < 0) speedNow = 0;
  }

  /* ------------------------------------------------------------------ 그리기 */
  function drawTarget(ctx, t, time) {
    var hue = HUES[t.hue];
    var pulse = 0.5 + 0.5 * Math.sin(time / 260 + t.x * 0.05);
    /* 바깥 글로우 */
    var halo = ctx.createRadialGradient(t.x, t.y, t.r * 0.4, t.x, t.y, t.r * 2.1);
    halo.addColorStop(0, hue.halo);
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    /* 궤도 링 */
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r + 4 + pulse * 2.5, 0, Math.PI * 2);
    ctx.strokeStyle = hue.ring;
    ctx.globalAlpha = 0.28 + pulse * 0.18;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.globalAlpha = 1;

    /* 표적 원 */
    var g = ctx.createRadialGradient(t.x - t.r * 0.3, t.y - t.r * 0.35, 1, t.x, t.y, t.r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.35, hue.ring);
    g.addColorStop(1, hue.core);
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.72)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    /* 과녁 고리 */
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r * 0.56, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(16,18,48,.55)";
    ctx.lineWidth = Math.max(1.6, t.r * 0.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(16,18,48,.7)";
    ctx.fill();
  }

  function drawTurret(ctx, w, h) {
    var tx = S.turret.x;
    var ty = S.turret.y;
    var ang = Math.atan2(S.aim.y - ty, S.aim.x - tx);
    var len = S.turretR * 1.55;

    /* 포신 */
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(ang);
    var bg = ctx.createLinearGradient(0, -S.turretR * 0.4, len, S.turretR * 0.4);
    bg.addColorStop(0, "#a5b4fc");
    bg.addColorStop(1, "#22e0d0");
    ctx.fillStyle = bg;
    HKX.roundRect(ctx, 0, -S.turretR * 0.34, len, S.turretR * 0.68, S.turretR * 0.3);
    ctx.fill();
    if (S.shootFx > 0) {
      ctx.globalAlpha = S.shootFx;
      ctx.fillStyle = "#fef9c3";
      ctx.beginPath();
      ctx.arc(len + 3, 0, S.turretR * 0.42 * S.shootFx + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    /* 받침 */
    var base = ctx.createLinearGradient(tx, ty - S.turretR, tx, ty + S.turretR);
    base.addColorStop(0, "#7c5cf7");
    base.addColorStop(1, "#4f46e5");
    ctx.save();
    ctx.shadowColor = "rgba(124,92,247,.5)";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(tx, ty, S.turretR, Math.PI, 0, false);
    ctx.lineTo(tx + S.turretR * 1.25, ty + S.turretR * 0.5);
    ctx.lineTo(tx - S.turretR * 1.25, ty + S.turretR * 0.5);
    ctx.closePath();
    ctx.fillStyle = base;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(tx, ty - S.turretR * 0.12, S.turretR * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = "#e0e7ff";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tx, ty - S.turretR * 0.12, S.turretR * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = "#22e0d0";
    ctx.fill();
  }

  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;
    metrics();

    ctx.save();
    if (S.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 8 * S.shake, (Math.random() - 0.5) * 8 * S.shake);
    }

    /* 배경 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#101431");
    bg.addColorStop(0.55, "#1b1a4a");
    bg.addColorStop(1, "#0a0d26");
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    /* 별 */
    for (var i = 0; i < STARS.length; i++) {
      var st = STARS[i];
      var al = st.a * (0.65 + 0.35 * Math.sin(t / 900 + st.p));
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + al.toFixed(3) + ")";
      ctx.fill();
    }

    /* 사격장 안내선 */
    ctx.strokeStyle = "rgba(255,255,255,.05)";
    ctx.lineWidth = 1;
    for (var gy = 1; gy <= 4; gy++) {
      var yy = h * (0.12 + gy * 0.13);
      ctx.beginPath();
      ctx.moveTo(w * 0.06, yy);
      ctx.lineTo(w * 0.94, yy);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.06);
    ctx.lineTo(w * 0.5, h * 0.80);
    ctx.strokeStyle = "rgba(255,255,255,.04)";
    ctx.stroke();

    /* 포대 뒤 은은한 빛 */
    var glow = ctx.createRadialGradient(w * 0.5, h * 0.94, 4, w * 0.5, h * 0.94, h * 0.55);
    glow.addColorStop(0, "rgba(79,70,229,.28)");
    glow.addColorStop(1, "rgba(79,70,229,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, h * 0.35, w, h * 0.65);

    /* 목표물 */
    for (var ti = 0; ti < S.targets.length; ti++) drawTarget(ctx, S.targets[ti], t);

    /* 탄 */
    for (var si = 0; si < S.shots.length; si++) {
      var p = S.shots[si];
      var tx2 = p.x - p.vx * 0.024;
      var ty2 = p.y - p.vy * 0.024;
      var lg = ctx.createLinearGradient(tx2, ty2, p.x, p.y);
      lg.addColorStop(0, "rgba(34,224,208,0)");
      lg.addColorStop(1, "#fef9c3");
      ctx.strokeStyle = lg;
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(tx2, ty2);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }

    /* 파편 */
    for (var bi = 0; bi < S.bursts.length; bi++) {
      var b = S.bursts[bi];
      var k = 1 - b.age / b.life;
      ctx.globalAlpha = Math.max(0, k);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * (0.6 + k * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 포대 */
    drawTurret(ctx, w, h);

    /* 조준선·십자선 */
    if (S.phase === "running") {
      ctx.save();
      ctx.strokeStyle = "rgba(34,224,208,.22)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(S.turret.x, S.turret.y);
      ctx.lineTo(S.aim.x, S.aim.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      var ax = S.aim.x;
      var ay = S.aim.y;
      var cr = Math.min(18, Math.max(11, h * 0.036));
      ctx.strokeStyle = "rgba(255,255,255,.88)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(ax, ay, cr * 0.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ax - cr, ay); ctx.lineTo(ax - cr * 0.3, ay);
      ctx.moveTo(ax + cr * 0.3, ay); ctx.lineTo(ax + cr, ay);
      ctx.moveTo(ax, ay - cr); ctx.lineTo(ax, ay - cr * 0.3);
      ctx.moveTo(ax, ay + cr * 0.3); ctx.lineTo(ax, ay + cr);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ax, ay, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = "#22e0d0";
      ctx.fill();
    }

    /* +1 / X 표시 */
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (var pi = 0; pi < S.popups.length; pi++) {
      var pp = S.popups[pi];
      var pk = 1 - pp.age / 0.7;
      ctx.globalAlpha = Math.max(0, pk);
      ctx.fillStyle = pp.color;
      ctx.font = HKX.font(Math.min(22, w * 0.06), 900);
      ctx.fillText(pp.text, pp.x, pp.y);
    }
    ctx.globalAlpha = 1;

    /* 가운데 위 명중 수 */
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.font = HKX.font(Math.min(w * 0.10, 38), 900);
    ctx.fillText(String(S.hits), w * 0.5, h * 0.055);
    ctx.fillStyle = "rgba(255,255,255,.4)";
    ctx.font = HKX.font(Math.min(10.5, w * 0.03), 700);
    ctx.fillText("명중", w * 0.5, h * 0.055 + Math.min(w * 0.072, 28));

    /* 빗나감 표시 (오른쪽 위) */
    var dotR = Math.max(4, Math.min(7, w * 0.017));
    for (var mi = 0; mi < MAX_MISSES; mi++) {
      var mx = w - 16 - (MAX_MISSES - 1 - mi) * (dotR * 2 + 5);
      var my = 16 + dotR;
      ctx.beginPath();
      ctx.arc(mx, my, dotR, 0, Math.PI * 2);
      ctx.fillStyle = mi < S.misses ? "#ff6b6b" : "rgba(255,255,255,.16)";
      ctx.fill();
    }

    /* 하단 안내 */
    if (S.phase === "running") {
      ctx.fillStyle = "rgba(255,255,255,.38)";
      ctx.font = HKX.font(Math.min(11.5, w * 0.032), 600);
      ctx.fillText("목표를 탭해 발사 · Space", w / 2, h - Math.max(8, h * 0.026));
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
    var r = view.canvas.getBoundingClientRect();
    var x = (e.clientX - r.left) * (view.w / (r.width || 1));
    var y = (e.clientY - r.top) * (view.h / (r.height || 1));
    return { x: HKX.clamp(x, 0, view.w), y: HKX.clamp(y, 0, view.h) };
  }

  board.addEventListener("pointermove", function (e) {
    if (S.phase !== "running") return;
    var p = localPoint(e);
    S.aim.x = p.x;
    S.aim.y = p.y;
  });

  board.addEventListener("pointerdown", function (e) {
    if (S.phase !== "running") return;
    if (e.cancelable) e.preventDefault();
    var p = localPoint(e);
    S.aim.x = p.x;
    S.aim.y = p.y;
    fire();
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    if (S.phase === "idle" || S.phase === "over") {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); startRun(); }
      return;
    }
    if (S.phase !== "running") return;
    var stepPx = view.w * 0.06;
    if (e.key === "ArrowLeft") { S.aim.x = HKX.clamp(S.aim.x - stepPx, 0, view.w); e.preventDefault(); }
    else if (e.key === "ArrowRight") { S.aim.x = HKX.clamp(S.aim.x + stepPx, 0, view.w); e.preventDefault(); }
    else if (e.key === "ArrowUp") { S.aim.y = HKX.clamp(S.aim.y - stepPx, 0, view.h); e.preventDefault(); }
    else if (e.key === "ArrowDown") { S.aim.y = HKX.clamp(S.aim.y + stepPx, 0, view.h); e.preventDefault(); }
    else if (e.key === " " || e.key === "Enter") { e.preventDefault(); fire(); }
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
    var tgs = [];
    for (var i = 0; i < S.targets.length; i++) {
      var t = S.targets[i];
      tgs.push({ x: t.x, y: t.y, r: t.r, vx: t.vx, vy: 0, hue: t.hue });
    }
    return {
      phase: S.phase,
      hits: S.hits,
      misses: S.misses,
      elapsed: S.elapsed,
      cooldown: S.cooldown,
      shotSpeed: shotSpeed(),
      turret: { x: S.turret.x, y: S.turret.y },
      aim: { x: S.aim.x, y: S.aim.y },
      targets: tgs,
      shots: S.shots.length,
      view: { w: view.w, h: view.h }
    };
  };
})();
