/* ==========================================================================
   하루이음 — assets/js/color.js
   동적 게임 ⑫ 한 줄 색맞춤 (색 전환 관문 아케이드)
   --------------------------------------------------------------------------
   * 세 가지 색(민트·노랑·분홍)의 관문이 위에서 내려옵니다. 아래 공은
     탭할 때마다 민트 → 노랑 → 분홍 → 민트 순으로 색이 바뀝니다.
   * 관문이 공에 닿는 순간 두 색이 같아야 통과합니다. 다르면 한 판이 끝나고,
   * 통과한 관문 수가 기록(클수록 좋음)입니다. 시간이 갈수록 빨라지고 촘촘해집니다.
   * 조작: 화면 탭 · 클릭 · Space/Enter(색 바꾸기) · 1~3(색 고르기)
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("colorStage");
  if (!board) return;

  var view = new HKX.Stage("colorCanvas");
  var overlay = document.getElementById("colorOverlay");
  var startBtn = document.getElementById("colorStart");
  var stopBtn = document.getElementById("colorStop");
  var hudPassed = document.getElementById("colorPassed");
  var hudSpeed = document.getElementById("colorSpeed");

  var COLORS = [
    { name: "민트", fill: "#22e0d0", hi: "#c8fbf5", glyph: "circle" },
    { name: "노랑", fill: "#ffd166", hi: "#fff4cc", glyph: "triangle" },
    { name: "분홍", fill: "#ff7aa8", hi: "#ffe0ec", glyph: "square" }
  ];

  var BOKEH = (function () {
    var a = [];
    for (var i = 0; i < 26; i++) {
      a.push({
        x: Math.random(), y: Math.random(),
        r: 3 + Math.random() * 16,
        a: 0.03 + Math.random() * 0.07,
        p: Math.random() * 6.28,
        hue: Math.floor(Math.random() * 3)
      });
    }
    return a;
  })();

  var S = {
    phase: "idle",   /* idle → running → over */
    elapsed: 0,
    passed: 0,
    pColor: 0,
    lastColor: 1,
    gates: [],
    playerY: 0,
    playerR: 0,
    gateH: 0,
    gapW: 0,
    spark: [],
    flash: 0,
    flashText: "",
    shake: 0,
    cycleFx: 0,
    crashGate: null
  };
  var rafId = 0;
  var lastFrame = 0;
  var hudAt = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var h = view.h;
    S.playerY = h * 0.78;
    S.playerR = HKX.clamp(h * 0.082, 18, 42);
    S.gateH = HKX.clamp(h * 0.048, 13, 24);
    S.gapW = S.playerR * 2.8;
  }

  function gateSpeed() {
    return view.h * (0.24 + Math.min(0.22, S.elapsed * 0.006));
  }

  function speedMul() {
    return gateSpeed() / (view.h * 0.24);
  }

  function gapDist() {
    return view.h * Math.max(0.36, 0.62 - S.elapsed * 0.008);
  }

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud() {
    if (hudPassed) hudPassed.textContent = S.passed + "개";
    if (hudSpeed) hudSpeed.textContent = speedMul().toFixed(1) + "×";
    board.setAttribute("data-passed", String(S.passed));
    board.setAttribute("data-color", String(S.pColor));
  }

  function nextGateColor() {
    var choices = [];
    for (var i = 0; i < COLORS.length; i++) {
      if (i !== S.lastColor) choices.push(i);
    }
    var c = choices[Math.floor(Math.random() * choices.length)];
    S.lastColor = c;
    return c;
  }

  /* ------------------------------------------------------------------ 시작 */
  function startRun() {
    metrics();
    S.elapsed = 0;
    S.passed = 0;
    S.pColor = 0;
    S.lastColor = 1;
    S.gates = [];
    S.spark = [];
    S.flash = 0;
    S.flashText = "";
    S.shake = 0;
    S.cycleFx = 0;
    S.crashGate = null;
    /* 첫 관문은 화면 안쪽에서 출발해 바로 시작할 수 있게 한다 */
    S.gates.push({ y: S.playerY - view.h * 0.52, color: nextGateColor(), scored: false });
    setPhase("running");
    updateHud();
    HKX.track("game_start", { game: "color" });
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function cycleColor() {
    if (S.phase !== "running") return;
    S.pColor = (S.pColor + 1) % COLORS.length;
    S.cycleFx = 1;
    board.setAttribute("data-color", String(S.pColor));
    HK.sound.play("tap");
  }

  function spark(x, y, color) {
    for (var i = 0; i < 16; i++) {
      var a = Math.random() * Math.PI * 2;
      var v = view.h * (0.22 + Math.random() * 0.6);
      S.spark.push({
        x: x, y: y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.4 + Math.random() * 0.25,
        age: 0,
        r: 1.5 + Math.random() * 2.3,
        color: color
      });
    }
  }

  function gradeOf(n) {
    if (n >= 25) return "S";
    if (n >= 18) return "A";
    if (n >= 11) return "B";
    if (n >= 5) return "C";
    return "D";
  }

  function finishRun(crashed) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (crashed) S.shake = 1;
    setPhase("over");
    var n = S.passed;
    var grade = gradeOf(n);
    var res = HKX.submit("color", n, "max");
    HKX.finish({
      gameId: "color",
      title: "통과한 관문 " + n + "개",
      emoji: "🎨 " + grade + " · " + n + "개",
      line: "통과한 관문 " + n + "개 · 등급 " + grade +
        (res.record ? " · 최고 기록 갱신!" : " · 최고 " + HKX.format("color", res.best)),
      share: HK.shareLine("한 줄 색맞춤", n + "개", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: crashed ? "wrong" : (res.record ? "win" : "ok")
    });
    draw(HKX.now());
  }

  /* ------------------------------------------------------------------ 진행 */
  function step(dt) {
    S.elapsed += dt;
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 1.8);
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 3);
    if (S.cycleFx > 0) S.cycleFx = Math.max(0, S.cycleFx - dt * 5);

    var sp = gateSpeed();
    for (var i = S.gates.length - 1; i >= 0; i--) {
      var g = S.gates[i];
      g.y += sp * dt;
      if (!g.scored && g.y >= S.playerY) {
        g.scored = true;
        if (g.color === S.pColor) {
          S.passed += 1;
          S.flash = 1;
          S.flashText = "통과 +1";
          spark(view.w * 0.5, S.playerY, COLORS[g.color].hi);
          HK.sound.play(S.passed % 5 === 0 ? "win" : "ok");
          updateHud();
        } else {
          S.crashGate = { y: g.y, color: g.color };
          finishRun(true);
          return;
        }
      }
      if (g.y > view.h + S.gateH * 2) S.gates.splice(i, 1);
    }

    /* 다음 관문은 가장 최근 관문이 gapDist 만큼 내려오면 위에서 등장 */
    var newest = S.gates.length ? S.gates[S.gates.length - 1] : null;
    if (!newest || newest.y >= -S.gateH + gapDist()) {
      S.gates.push({ y: -S.gateH, color: nextGateColor(), scored: false });
    }

    for (var si = S.spark.length - 1; si >= 0; si--) {
      var s = S.spark[si];
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.95;
      s.vy *= 0.95;
      if (s.age >= s.life) S.spark.splice(si, 1);
    }

    if (S.elapsed - hudAt > 0.15) { hudAt = S.elapsed; updateHud(); }
  }

  /* ------------------------------------------------------------------ 그리기 */
  function drawGlyph(ctx, kind, x, y, r, color) {
    ctx.fillStyle = color;
    if (kind === "circle") {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === "triangle") {
      ctx.beginPath();
      ctx.moveTo(x, y - r * 1.12);
      ctx.lineTo(x + r * 1.05, y + r * 0.82);
      ctx.lineTo(x - r * 1.05, y + r * 0.82);
      ctx.closePath();
      ctx.fill();
    } else {
      HKX.roundRect(ctx, x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76, r * 0.3);
      ctx.fill();
    }
  }

  function drawGate(ctx, g, w, h, scored) {
    var col = COLORS[g.color];
    var gh = S.gateH;
    var cx = w * 0.5;
    var xL = w * 0.055;
    var xR = w * 0.945;
    var gap = S.gapW;
    var y = g.y - gh / 2;
    if (g.y < -gh * 2 || g.y > h + gh * 2) return;

    ctx.save();
    ctx.globalAlpha = scored ? 0.42 : 1;
    ctx.shadowColor = col.fill;
    ctx.shadowBlur = scored ? 0 : 12;

    var grad = ctx.createLinearGradient(0, y, 0, y + gh);
    grad.addColorStop(0, col.hi);
    grad.addColorStop(0.45, col.fill);
    grad.addColorStop(1, col.fill);

    /* 왼쪽·오른쪽 막대 */
    HKX.roundRect(ctx, xL, y, (cx - gap / 2) - xL, gh, gh * 0.45);
    ctx.fillStyle = grad;
    ctx.fill();
    HKX.roundRect(ctx, cx + gap / 2, y, xR - (cx + gap / 2), gh, gh * 0.45);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowBlur = 0;

    /* 가운데 틈 양 끝의 색 표식(모양) */
    var gr = gh * 0.55;
    drawGlyph(ctx, col.glyph, cx - gap / 2 - gr * 1.5, g.y, gr, "rgba(255,255,255,.92)");
    drawGlyph(ctx, col.glyph, cx + gap / 2 + gr * 1.5, g.y, gr, "rgba(255,255,255,.92)");
    ctx.restore();
  }

  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;
    metrics();

    ctx.save();
    if (S.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 10 * S.shake, (Math.random() - 0.5) * 10 * S.shake);
    }

    /* 배경 */
    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#1a0f33");
    bg.addColorStop(0.55, "#27144f");
    bg.addColorStop(1, "#0d0f2a");
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    /* 은은한 보케 */
    for (var i = 0; i < BOKEH.length; i++) {
      var bk = BOKEH[i];
      var yy = ((bk.y * h + Math.sin(t / 2600 + bk.p) * 16) + h) % h;
      ctx.beginPath();
      ctx.arc(bk.x * w, yy, bk.r, 0, Math.PI * 2);
      ctx.fillStyle = COLORS[bk.hue].fill;
      ctx.globalAlpha = bk.a;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 공이 지나갈 세로 빛줄기 */
    var beam = ctx.createLinearGradient(0, 0, 0, S.playerY);
    beam.addColorStop(0, "rgba(255,255,255,0)");
    beam.addColorStop(0.75, "rgba(255,255,255,.05)");
    beam.addColorStop(1, "rgba(255,255,255,.10)");
    ctx.fillStyle = beam;
    ctx.fillRect(w * 0.5 - S.gapW * 0.62, 0, S.gapW * 1.24, S.playerY);

    /* 통과한 관문(옅게) → 다가오는 관문 */
    for (var gi = 0; gi < S.gates.length; gi++) {
      var g = S.gates[gi];
      if (g.scored) drawGate(ctx, g, w, h, true);
    }

    /* 플레이어 공 */
    var px = w * 0.5;
    var py = S.playerY;
    var pr = S.playerR;
    var pc = COLORS[S.pColor];

    /* 다음 관문 색 안내 링 */
    var nearest = null;
    for (var ni = 0; ni < S.gates.length; ni++) {
      var ng = S.gates[ni];
      if (ng.scored) continue;
      if (!nearest || ng.y > nearest.y) nearest = ng;
    }
    if (S.phase === "running" && nearest && nearest.y > S.playerY - h * 0.34) {
      var want = COLORS[nearest.color];
      var pulse = 0.5 + 0.5 * Math.sin(t / 130);
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, pr * 1.55 + pulse * 3, 0, Math.PI * 2);
      ctx.strokeStyle = want.fill;
      ctx.globalAlpha = nearest.color === S.pColor ? 0.22 : 0.45 + pulse * 0.35;
      ctx.lineWidth = 2.4;
      ctx.setLineDash(nearest.color === S.pColor ? [] : [5, 5]);
      ctx.stroke();
      ctx.restore();
    }

    var glow = ctx.createRadialGradient(px, py, pr * 0.4, px, py, pr * 3.2);
    glow.addColorStop(0, pc.fill);
    glow.addColorStop(0.4, "rgba(0,0,0,0)");
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, pr * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    var orb = ctx.createRadialGradient(px - pr * 0.35, py - pr * 0.4, 1, px, py, pr);
    orb.addColorStop(0, "#ffffff");
    orb.addColorStop(0.35, pc.hi);
    orb.addColorStop(1, pc.fill);
    ctx.save();
    ctx.shadowColor = pc.fill;
    ctx.shadowBlur = 18 + S.cycleFx * 14;
    ctx.beginPath();
    ctx.arc(px, py, pr * (1 + S.cycleFx * 0.10), 0, Math.PI * 2);
    ctx.fillStyle = orb;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,.88)";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    /* 공 안의 모양 표식 */
    drawGlyph(ctx, pc.glyph, px, py, pr * 0.42, "rgba(16,18,48,.78)");

    /* 다가오는 관문은 공 앞에? 공과 겹칠 때 색이 보이도록 관문을 공 위에 그린다 */
    for (var gj = 0; gj < S.gates.length; gj++) {
      var g2 = S.gates[gj];
      if (!g2.scored) drawGate(ctx, g2, w, h, false);
    }

    /* 파편 */
    for (var si = 0; si < S.spark.length; si++) {
      var sp = S.spark[si];
      var k = 1 - sp.age / sp.life;
      ctx.globalAlpha = Math.max(0, k);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * (0.6 + k * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* +1 표시 */
    if (S.flash > 0) {
      ctx.globalAlpha = Math.min(1, S.flash);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.font = HKX.font(Math.min(20, w * 0.055), 900);
      ctx.fillText(S.flashText, w * 0.5, S.playerY - S.playerR * 2.4);
      ctx.globalAlpha = 1;
    }

    /* 하단 색 순서 점 + 안내 */
    var dr = HKX.clamp(h * 0.018, 5, 8);
    for (var ci = 0; ci < COLORS.length; ci++) {
      var dx = 18 + ci * (dr * 2 + 8);
      var dy = h - 16;
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fillStyle = COLORS[ci].fill;
      ctx.globalAlpha = ci === S.pColor ? 1 : 0.3;
      ctx.fill();
      if (ci === S.pColor) {
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(dx, dy, dr + 3, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255,.85)";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    if (S.phase === "running") {
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "rgba(255,255,255,.42)";
      ctx.font = HKX.font(Math.min(12, w * 0.033), 600);
      ctx.fillText("탭 · Space 로 색 바꿈", w / 2, h - Math.max(8, h * 0.026));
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
  board.addEventListener("pointerdown", function (e) {
    if (S.phase !== "running") return;
    if (e.cancelable) e.preventDefault();
    cycleColor();
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    if (S.phase === "idle" || S.phase === "over") {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); startRun(); }
      return;
    }
    if (S.phase !== "running") return;
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); cycleColor(); return; }
    if (e.key === "1" || e.key === "2" || e.key === "3") {
      S.pColor = Number(e.key) - 1;
      S.cycleFx = 1;
      board.setAttribute("data-color", String(S.pColor));
      HK.sound.play("tap");
      e.preventDefault();
    }
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });
  if (stopBtn) stopBtn.addEventListener("click", function () {
    if (S.phase === "running") finishRun(false);
  });

  view.onResize.push(function () { metrics(); draw(HKX.now()); });
  metrics();
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    var gates = [];
    for (var i = 0; i < S.gates.length; i++) {
      gates.push({ y: S.gates[i].y, color: S.gates[i].color, scored: S.gates[i].scored });
    }
    return {
      phase: S.phase,
      passed: S.passed,
      elapsed: S.elapsed,
      playerColor: S.pColor,
      playerY: S.playerY,
      playerR: S.playerR,
      gates: gates,
      speed: gateSpeed(),
      view: { w: view.w, h: view.h }
    };
  };
})();
