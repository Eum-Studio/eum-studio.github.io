/* ==========================================================================
   하루이음 — assets/js/tug.js
   동적 게임 ㉓ 한 줄 줄다리기 (번갈아 누르기 줄다리기)
   --------------------------------------------------------------------------
   * 줄 가운데 매듭을 두고 왼쪽(나)과 오른쪽(상대)이 당깁니다. 화면 왼쪽·오른쪽
     (또는 ←/→·A/D)을 번갈아 누를 때마다 내 쪽으로 줄이 한 칸씩 당겨집니다.
     같은 쪽을 연달아 누르면 당겨지지 않습니다(번갈아 눌러야 힘이 실립니다).
   * 상대는 판마다 더 세게 당기며(×1.0 → ×1.2 …), 매듭이 왼쪽 끝에 닿으면
     한 판 승리 → 다음 판, 오른쪽 끝에 닿으면 한 판이 끝납니다. 이긴 판 수(판)가
     기록(클수록 좋음)입니다.
   * 조작: 화면 왼쪽/오른쪽 번갈아 탭 · ←/→(A/D) 번갈아 · Space/Enter 시작
   * 기존 22종(세 알 맞바꾸기·줄넘기·뒤집기·핀볼·벽돌깨기·퍼팅·뱀·두더지·블록·
     리듬·사격·추적·색맞춤·쌓기·기억·균형·받기·회피·도약·반응·타이밍·점프)과
     겹치지 않는 '번갈아 누르기 줄다리기' 메커니즘입니다.
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("tugStage");
  if (!board) return;

  var view = new HKX.Stage("tugCanvas");
  var overlay = document.getElementById("tugOverlay");
  var startBtn = document.getElementById("tugStart");
  var stopBtn = document.getElementById("tugStop");
  var hudWins = document.getElementById("tugWins");
  var hudForce = document.getElementById("tugForce");

  var PULL = 0.125;            /* 번갈아 누를 때마다 매듭이 내 쪽으로 움직이는 양 */
  var BASE_OPP = 0.28;         /* 1판 상대의 당기는 힘(초당) */
  var OPP_STEP = 0.065;        /* 판마다 늘어나는 상대의 힘 */
  var OPP_MAX = 2.0;           /* 상대 힘 상한 */
  var PAUSE = 0.95;            /* 한 판을 이긴 뒤 다음 판까지 쉬는 시간(초) */
  var TAU = Math.PI * 2;

  var S = {
    phase: "idle",             /* idle → running → over */
    p: 0,                      /* 매듭 위치: -1 나 승리 · 0 가운데 · +1 상대 승리 */
    wins: 0,
    round: 1,
    oppRate: BASE_OPP,
    next: "",                  /* 이번에 눌러야 하는 쪽: ""(아무 쪽) · "left" · "right" */
    taps: 0,
    wrong: 0,
    pause: 0,
    shake: 0,
    flash: 0,
    lean: 0,                   /* 방금 누른 손맛(캐릭터 기울임) */
    lastWrongAt: -9,
    particles: [],
    texts: [],
    stars: [],
    groundY: 0,
    ropeY: 0,
    leftX: 0,
    rightX: 0,
    midX: 0,
    knotR: 0,
    ch: 0,                     /* 캐릭터 키 */
    padH: 0,
    padY: 0,
    shownWins: -1,
    shownRound: -1,
    shownForce: ""
  };
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    S.groundY = h * 0.73;
    S.ropeY = h * 0.60;
    S.leftX = w * 0.15;
    S.rightX = w * 0.85;
    S.midX = w * 0.5;
    S.knotR = HKX.clamp(h * 0.052, 12, 30);
    S.ch = HKX.clamp(h * 0.21, 40, 118);
    S.padH = HKX.clamp(h * 0.155, 30, 78);
    S.padY = h - S.padH - Math.max(6, h * 0.025);
  }

  function makeStars() {
    S.stars = [];
    for (var i = 0; i < 28; i++) {
      S.stars.push({
        x: Math.random(), y: Math.random() * 0.55,
        r: 0.7 + Math.random() * 1.4,
        a: 0.12 + Math.random() * 0.32,
        ph: Math.random() * TAU
      });
    }
  }

  function oppRateFor(round) {
    return Math.min(OPP_MAX, BASE_OPP + (round - 1) * OPP_STEP);
  }

  function forceLabel() {
    return "×" + (S.oppRate / BASE_OPP).toFixed(1);
  }

  function knotX() {
    return S.midX + S.p * (S.rightX - S.leftX) / 2;
  }

  /* ---------------------------------------------------------------- 상태·HUD */
  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    if (overlay) overlay.classList.toggle("is-hidden", phase === "running");
    if (stopBtn) stopBtn.disabled = phase !== "running";
  }

  function updateHud(force) {
    if (force || S.wins !== S.shownWins) {
      S.shownWins = S.wins;
      if (hudWins) hudWins.textContent = S.wins + "판";
      board.setAttribute("data-score", String(S.wins));
    }
    var fl = forceLabel();
    if (force || fl !== S.shownForce) {
      S.shownForce = fl;
      if (hudForce) hudForce.textContent = fl;
    }
    if (force || S.round !== S.shownRound) {
      S.shownRound = S.round;
      board.setAttribute("data-round", String(S.round));
    }
  }

  /* ---------------------------------------------------------------- 시작·종료 */
  function startRun() {
    metrics();
    S.p = 0;
    S.wins = 0;
    S.round = 1;
    S.oppRate = oppRateFor(1);
    S.next = "";
    S.taps = 0;
    S.wrong = 0;
    S.pause = 0;
    S.shake = 0;
    S.flash = 0;
    S.lean = 0;
    S.lastWrongAt = -9;
    S.particles = [];
    S.texts = [];
    S.shownWins = -1;
    S.shownRound = -1;
    S.shownForce = "";
    makeStars();
    setPhase("running");
    updateHud(true);
    HKX.track("game_start", { game: "tug" });
    if (startBtn && startBtn.blur) startBtn.blur();
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function gradeOf(n) {
    if (n >= 12) return "S";
    if (n >= 8) return "A";
    if (n >= 5) return "B";
    if (n >= 3) return "C";
    return "D";
  }

  function finishRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    var n = S.wins;
    var grade = gradeOf(n);
    var res = HKX.submit("tug", n, "max");
    HKX.finish({
      gameId: "tug",
      title: n + "판",
      emoji: "🪢 " + grade + " · " + n + "판",
      line: "이긴 판 " + n + "판 · 번갈아 누르기 " + S.taps + "번 · 등급 " + grade +
        (res.record && n > 0 ? " · 최고 기록 갱신!" : (res.best ? " · 최고 " + HKX.format("tug", res.best) : "")),
      share: HK.shareLine("한 줄 줄다리기", n + "판", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: n > 0 ? (res.record ? "win" : "ok") : "wrong"
    });
    draw(HKX.now());
  }

  /* ---------------------------------------------------------------- 효과 */
  function burst(x, y, color, count, dir) {
    for (var i = 0; i < count; i++) {
      var a = (dir ? (dir > 0 ? 0 : Math.PI) : Math.random() * TAU) + (Math.random() - 0.5) * 1.6;
      var sp = 0.4 + Math.random() * 1.2;
      S.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.3,
        size: 1.3 + Math.random() * 2.2,
        color: color,
        age: 0, life: 0.32 + Math.random() * 0.26
      });
    }
    if (S.particles.length > 180) S.particles.splice(0, S.particles.length - 180);
  }

  function addText(text, color, life, dy) {
    S.texts.push({
      x: S.midX, y: S.ropeY - S.knotR * 2.2 + (dy || 0),
      text: text, color: color, age: 0, life: life || 0.75, max: life || 0.75
    });
  }

  /* ---------------------------------------------------------------- 조작 */
  function pull(side) {
    if (S.phase !== "running" || S.pause > 0) return;
    if (S.next && S.next !== side) {
      S.wrong += 1;
      S.shake = Math.min(1, S.shake + 0.45);
      var nowT = HKX.now() / 1000;
      if (nowT - S.lastWrongAt > 0.35) {
        S.lastWrongAt = nowT;
        addText("번갈아!", "#ffb0b0", 0.5, -S.knotR * 0.6);
      }
      return;
    }
    S.next = side === "left" ? "right" : "left";
    S.taps += 1;
    S.p -= PULL;
    S.lean = Math.min(1, S.lean + 0.6);
    S.flash = Math.min(1, S.flash + 0.14);
    burst(knotX(), S.ropeY, side === "left" ? "#7ff0e2" : "#ffb287", 5, side === "left" ? -1 : 1);
    HK.sound.play("tap");
    if (S.p <= -1) {
      winRound();
      return;
    }
    updateHud(false);
  }

  function winRound() {
    S.p = -1;
    S.wins += 1;
    S.pause = PAUSE;
    S.next = "";
    S.flash = 1;
    S.shake = Math.min(1, S.shake + 0.4);
    addText("판 승리!", "#9ff6ec", 0.95, 0);
    burst(knotX(), S.ropeY, "#ffe28a", 22, -1);
    HK.sound.play("win");
    updateHud(true);
  }

  function nextRound() {
    S.round += 1;
    S.oppRate = oppRateFor(S.round);
    S.p = 0;
    S.next = "";
    S.lean = 0;
    addText("제 " + S.round + "판", "#ffffff", 0.9, -S.knotR * 1.1);
    updateHud(true);
  }

  /* ---------------------------------------------------------------- 진행 */
  function step(dt) {
    var t = HKX.now();
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 3.4);
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 2.8);
    if (S.lean > 0) S.lean = Math.max(0, S.lean - dt * 4.2);

    for (var p = S.particles.length - 1; p >= 0; p--) {
      var pt = S.particles[p];
      pt.age += dt;
      if (pt.age >= pt.life) { S.particles.splice(p, 1); continue; }
      pt.x += pt.vx * dt * 60;
      pt.y += pt.vy * dt * 60;
      pt.vy += dt * 1.8;
    }
    for (var x = S.texts.length - 1; x >= 0; x--) {
      S.texts[x].age += dt;
      if (S.texts[x].age >= S.texts[x].life) S.texts.splice(x, 1);
    }

    if (S.pause > 0) {
      S.pause -= dt;
      if (S.pause <= 0) {
        S.pause = 0;
        nextRound();
      }
      return;
    }

    /* 상대가 일정한 힘으로 오른쪽으로 당깁니다 */
    S.p += S.oppRate * dt;
    if (S.p >= 1) {
      S.p = 1;
      S.shake = 1;
      finishRun();
      return;
    }
    updateHud(false);
  }

  /* ---------------------------------------------------------------- 그리기 */
  function drawPuller(ctx, anchorX, dir, colorA, colorB, glow, t) {
    /* dir: -1 나(왼쪽) · +1 상대(오른쪽) */
    var ch = S.ch;
    var footY = S.groundY;
    var cx = anchorX + dir * ch * 0.42;
    var angle = S.p * 0.20 + dir * S.lean * 0.12;

    /* 그림자 */
    ctx.save();
    ctx.fillStyle = "rgba(6, 4, 18, .45)";
    ctx.beginPath();
    ctx.ellipse(cx, footY + 3, ch * 0.36, ch * 0.09, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, footY);
    ctx.rotate(angle);

    /* 몸통(둥근 캡슐) */
    var bw = ch * 0.62;
    var bh = ch * 0.92;
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = 16;
    var g = ctx.createLinearGradient(-bw / 2, -bh, bw / 2, 0);
    g.addColorStop(0, colorA);
    g.addColorStop(1, colorB);
    HKX.roundRect(ctx, -bw / 2, -bh, bw, bh, bw * 0.46);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    /* 얼굴 */
    var ey = -bh * 0.66;
    ctx.fillStyle = "#0d1026";
    ctx.beginPath();
    ctx.arc(-bw * 0.17 - dir * bw * 0.06, ey, Math.max(1.8, bw * 0.085), 0, TAU);
    ctx.arc(bw * 0.17 - dir * bw * 0.06, ey, Math.max(1.8, bw * 0.085), 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#0d1026";
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1.4, bw * 0.055);
    ctx.beginPath();
    if (S.p * dir < -0.15) {
      /* 밀리는 쪽은 찡그린 입 */
      ctx.arc(0, -bh * 0.44, bw * 0.15, 1.15 * Math.PI, 1.85 * Math.PI);
    } else {
      ctx.arc(0, -bh * 0.48, bw * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
    }
    ctx.stroke();

    /* 팔 — 줄 쪽으로 뻗음 */
    ctx.strokeStyle = colorB;
    ctx.lineWidth = Math.max(2.4, bw * 0.16);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-dir * bw * 0.30, -bh * 0.55);
    ctx.lineTo(-dir * bw * 0.98, -bh * 0.47);
    ctx.stroke();

    ctx.restore();
  }

  function drawPad(ctx, x, w, label, arrow, active, t, side) {
    var y = S.padY;
    var h = S.padH;
    var r = Math.min(h * 0.34, 26);
    ctx.save();
    if (active) {
      var pulse = 0.6 + 0.4 * Math.sin(t * 0.012);
      ctx.shadowColor = side === "left" ? "rgba(52, 231, 212, .8)" : "rgba(255, 150, 120, .8)";
      ctx.shadowBlur = 10 + 10 * pulse;
    }
    HKX.roundRect(ctx, x, y, w, h, r);
    if (active) {
      var g = ctx.createLinearGradient(x, y, x + w, y + h);
      if (side === "left") { g.addColorStop(0, "rgba(52,231,212,.34)"); g.addColorStop(1, "rgba(34,120,200,.30)"); }
      else { g.addColorStop(0, "rgba(255,150,120,.34)"); g.addColorStop(1, "rgba(220,70,120,.30)"); }
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = "rgba(255,255,255,.06)";
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = active ? "rgba(255,255,255,.70)" : "rgba(255,255,255,.14)";
    ctx.lineWidth = active ? 2.4 : 1.4;
    ctx.stroke();
    ctx.fillStyle = active ? "#ffffff" : "rgba(255,255,255,.52)";
    ctx.font = HKX.font(Math.max(12, Math.min(h * 0.42, w * 0.13)), 800);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(arrow + " " + label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
  }

  function draw(t) {
    var ctx = view.ctx;
    if (!ctx) return;
    var w = view.w;
    var h = view.h;
    var i;

    ctx.save();
    if (S.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 6 * S.shake, (Math.random() - 0.5) * 5 * S.shake);
    }

    /* 배경 — 해 질 녘 운동장 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#1a1036");
    bg.addColorStop(0.55, "#33204f");
    bg.addColorStop(1, "#180d2b");
    ctx.fillStyle = bg;
    ctx.fillRect(-16, -16, w + 32, h + 32);

    /* 먼 별 */
    for (i = 0; i < S.stars.length; i++) {
      var st = S.stars[i];
      var tw = st.a * (0.7 + 0.3 * Math.sin(t * 0.002 + st.ph));
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, TAU);
      ctx.fillStyle = "rgba(255,255,255," + tw.toFixed(3) + ")";
      ctx.fill();
    }

    /* 가운데 빛무리 */
    var glow = ctx.createRadialGradient(S.midX, S.ropeY, 8, S.midX, S.ropeY, w * 0.42);
    glow.addColorStop(0, "rgba(255, 209, 102, .14)");
    glow.addColorStop(1, "rgba(255, 209, 102, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    /* 땅 */
    var ground = ctx.createLinearGradient(0, S.groundY, 0, h);
    ground.addColorStop(0, "#3b2352");
    ground.addColorStop(0.22, "#271539");
    ground.addColorStop(1, "#150b24");
    ctx.fillStyle = ground;
    ctx.fillRect(0, S.groundY, w, h - S.groundY);
    ctx.fillStyle = "rgba(255,255,255,.10)";
    ctx.fillRect(0, S.groundY - 1.5, w, 3);

    /* 가운데 선 */
    ctx.save();
    ctx.setLineDash([Math.max(5, h * 0.02), Math.max(5, h * 0.02)]);
    ctx.strokeStyle = "rgba(255,255,255,.18)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(S.midX, h * 0.22);
    ctx.lineTo(S.midX, S.padY - 6);
    ctx.stroke();
    ctx.restore();

    /* 승리 지점 기둥(왼쪽=나, 오른쪽=상대) */
    var postW = Math.max(5, w * 0.011);
    var postTop = S.ropeY - S.ch * 0.55;
    var postBot = S.groundY + 2;
    var postG = ctx.createLinearGradient(0, postTop, 0, postBot);
    postG.addColorStop(0, "rgba(127, 240, 226, .9)");
    postG.addColorStop(1, "rgba(52, 231, 212, .25)");
    HKX.roundRect(ctx, S.leftX - postW / 2, postTop, postW, postBot - postTop, postW / 2);
    ctx.fillStyle = postG;
    ctx.fill();
    var postG2 = ctx.createLinearGradient(0, postTop, 0, postBot);
    postG2.addColorStop(0, "rgba(255, 170, 140, .9)");
    postG2.addColorStop(1, "rgba(230, 90, 130, .25)");
    HKX.roundRect(ctx, S.rightX - postW / 2, postTop, postW, postBot - postTop, postW / 2);
    ctx.fillStyle = postG2;
    ctx.fill();

    /* 줄 */
    var kx = knotX();
    var ropeW = HKX.clamp(h * 0.022, 3.4, 8);
    ctx.save();
    ctx.shadowColor = "rgba(255, 209, 102, .45)";
    ctx.shadowBlur = 8;
    var rope = ctx.createLinearGradient(S.leftX, 0, S.rightX, 0);
    rope.addColorStop(0, "#ffe9a8");
    rope.addColorStop(0.5, "#ffd166");
    rope.addColorStop(1, "#f2a33c");
    ctx.strokeStyle = rope;
    ctx.lineWidth = ropeW;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(S.leftX, S.ropeY);
    ctx.quadraticCurveTo(kx, S.ropeY + ropeW * 0.9, S.rightX, S.ropeY);
    ctx.stroke();
    /* 줄 감긴 결 */
    ctx.strokeStyle = "rgba(120, 70, 10, .28)";
    ctx.lineWidth = Math.max(1, ropeW * 0.3);
    for (i = 0; i < 14; i++) {
      var rx = S.leftX + (S.rightX - S.leftX) * (i + 0.5) / 14;
      ctx.beginPath();
      ctx.moveTo(rx - ropeW * 0.35, S.ropeY - ropeW * 0.3);
      ctx.lineTo(rx + ropeW * 0.35, S.ropeY + ropeW * 0.4);
      ctx.stroke();
    }
    ctx.restore();

    /* 양쪽 캐릭터 */
    drawPuller(ctx, S.leftX, -1, "#a9f7ea", "#1496b8", "rgba(34, 224, 208, .55)", t);
    drawPuller(ctx, S.rightX, 1, "#ffc3a8", "#d13c6a", "rgba(255, 120, 120, .5)", t);

    /* 매듭 */
    ctx.save();
    ctx.shadowColor = "rgba(255, 226, 138, .85)";
    ctx.shadowBlur = 16;
    var kr = S.knotR;
    var kg = ctx.createRadialGradient(kx - kr * 0.3, S.ropeY - kr * 0.4, kr * 0.15, kx, S.ropeY, kr);
    kg.addColorStop(0, "#fff7dc");
    kg.addColorStop(0.55, "#ffd166");
    kg.addColorStop(1, "#e08a1e");
    ctx.beginPath();
    ctx.arc(kx, S.ropeY + ropeW * 0.45, kr, 0, TAU);
    ctx.fillStyle = kg;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(120, 70, 10, .45)";
    ctx.lineWidth = Math.max(1.4, kr * 0.14);
    ctx.beginPath();
    ctx.arc(kx, S.ropeY + ropeW * 0.45, kr * 0.55, 0.15 * Math.PI, 1.4 * Math.PI);
    ctx.stroke();
    ctx.restore();

    /* 위쪽 — 판 수와 기울기 막대 */
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,.92)";
    ctx.font = HKX.font(Math.max(12, Math.min(h * 0.062, 24)), 800);
    ctx.fillText("제 " + S.round + "판", S.midX, Math.max(16, h * 0.075));

    var barH = Math.max(6, Math.round(h * 0.02));
    var barY = Math.max(26, h * 0.135);
    var barX = S.leftX;
    var barW = S.rightX - S.leftX;
    HKX.roundRect(ctx, barX, barY, barW, barH, barH / 2);
    ctx.fillStyle = "rgba(255,255,255,.12)";
    ctx.fill();
    var frac = (S.p + 1) / 2;
    ctx.save();
    HKX.roundRect(ctx, barX, barY, Math.max(barH, barW * frac), barH, barH / 2);
    var mg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    mg.addColorStop(0, "#34e7d4");
    mg.addColorStop(0.5, "#ffd166");
    mg.addColorStop(1, "#ff6b81");
    ctx.fillStyle = mg;
    ctx.fill();
    ctx.restore();
    /* 매듭 표시 */
    ctx.beginPath();
    ctx.arc(barX + barW * frac, barY + barH / 2, Math.max(4.5, barH * 0.95), 0, TAU);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "rgba(20, 12, 40, .7)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    /* 누를 곳 — 아래 두 판 */
    var gap = w * 0.03;
    var padW = (w - gap * 3) / 2;
    var nextLeft = S.next === "left";
    var nextRight = S.next === "right";
    var live = S.phase === "running" && S.pause <= 0;
    drawPad(ctx, gap, padW, "왼쪽", "◀", live && nextLeft, t, "left");
    drawPad(ctx, gap * 2 + padW, padW, "오른쪽", "▶", live && nextRight, t, "right");

    /* 떠오르는 글자 */
    for (var q = 0; q < S.texts.length; q++) {
      var tx = S.texts[q];
      var k = tx.age / tx.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      ctx.fillStyle = tx.color;
      ctx.font = HKX.font(Math.max(14, Math.min(h * 0.075, 30)), 800);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,.55)";
      ctx.shadowBlur = 6;
      ctx.fillText(tx.text, tx.x, tx.y - k * S.knotR * 1.2);
      ctx.restore();
    }

    /* 조각 */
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
      ctx.fillStyle = "rgba(255, 240, 200," + (0.12 * S.flash).toFixed(3) + ")";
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
    if (S.phase !== "running") { startRun(); return; }
    var rect = view.canvas.getBoundingClientRect();
    var x = e.clientX - rect.left;
    pull(x < view.w / 2 ? "left" : "right");
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    var k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") {
      if (S.phase === "running") {
        e.preventDefault();
        if (e.repeat) return;
        pull("left");
      }
      return;
    }
    if (k === "ArrowRight" || k === "d" || k === "D") {
      if (S.phase === "running") {
        e.preventDefault();
        if (e.repeat) return;
        pull("right");
      }
      return;
    }
    if (k === " " || k === "Enter") {
      e.preventDefault();
      if (e.repeat) return;
      if (S.phase !== "running") startRun();
    }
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
  makeStars();
  updateHud(true);
  draw(HKX.now());

  /* 검증(verify.py)에서 읽는 상태 — 화면에는 쓰지 않습니다. */
  window.HK_DEBUG_STATE = function () {
    return {
      phase: S.phase,
      p: S.p,
      wins: S.wins,
      round: S.round,
      oppRate: S.oppRate,
      next: S.next,
      taps: S.taps,
      wrong: S.wrong,
      pause: S.pause,
      lean: S.lean,
      knotX: knotX(),
      leftX: S.leftX,
      rightX: S.rightX,
      midX: S.midX,
      ropeY: S.ropeY,
      view: { w: view.w, h: view.h }
    };
  };
})();
