/* ==========================================================================
   하루이음 — assets/js/cup.js
   동적 게임 ㉔ 한 줄 컵 찾기 (컵 추적 셸 게임)
   --------------------------------------------------------------------------
   * 세 개의 컵 가운데 하나에 공을 넣어 잠깐 보여 준 뒤 컵들이 자리를 바꿉니다.
     섞기가 끝나고 "고르세요"가 뜨면 공이 든 컵을 탭해 맞힙니다. 맞히면 한 판
     성공 → 판이 올라가고, 섞는 횟수와 컵이 바뀌는 속도가 함께 빨라집니다.
     틀리거나 제한 시간(2.4초) 안에 고르지 못하면 한 판이 끝나고, 맞힌 판 수(판)가
     기록(클수록 좋음)입니다.
   * 조작: 컵을 탭·클릭 · ←/↓/→(A/S/D) · 1/2/3 · Space/Enter 시작
   * 기존 23종(세 알 맞바꾸기·줄다리기·줄넘기·뒤집기·핀볼·벽돌깨기·퍼팅·뱀·두더지·
     블록·리듬·사격·추적·색맞춤·쌓기·기억·균형·받기·회피·도약·반응·타이밍·점프)과
     겹치지 않는 '컵 추적(셸 게임)' 메커니즘입니다.
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("cupStage");
  if (!board) return;

  var view = new HKX.Stage("cupCanvas");
  var overlay = document.getElementById("cupOverlay");
  var startBtn = document.getElementById("cupStart");
  var stopBtn = document.getElementById("cupStop");
  var hudWins = document.getElementById("cupWins");
  var hudTime = document.getElementById("cupTime");

  var SHOW_T = 0.70;           /* 공을 보여 주는 시간(초) */
  var GUESS_T = 2.4;           /* 공이 든 컵을 고르는 제한 시간(초) */
  var BASE_SWAP = 0.30;        /* 1판 컵 한 번 맞바꾸는 시간(초) */
  var MIN_SWAP = 0.20;         /* 아무리 빨라도 이보다 짧게는 안 줄어듦 */
  var STEP_DOWN = 0.02;        /* 판마다 짧아지는 맞바꾸기 시간 */
  var PAUSE = 0.55;            /* 판을 맞힌 뒤 다음 판까지 쉬는 시간(초) */
  var TAU = Math.PI * 2;

  var S = {
    phase: "idle",             /* idle → running → over */
    step: "show",              /* show(공 보여주기) → shuffle(섞기) → guess(고르기) → pause(맞힘 뒤) */
    wins: 0,
    round: 1,
    ballCup: 0,                /* 공이 든 컵 번호(0..2) */
    at: [0, 1, 2],             /* at[칸] = 그 칸에 지금 놓인 컵 번호 */
    lastPair: "",
    swap: null,                /* 진행 중인 맞바꾸기 {a, b, t} — 칸 a↔b */
    swapDur: BASE_SWAP,
    swapsLeft: 0,
    timer: 0,                  /* 현재 단계에 남은 시간(초) */
    picked: -1,
    hitSlot: -1,               /* 정답을 맞힌 칸(강조 표시) */
    shake: 0,
    flash: 0,
    hit: 0,
    particles: [],
    texts: [],
    stars: [],
    slotX: [0, 0, 0],
    tableY: 0,
    cupW: 0,
    cupH: 0,
    ballR: 0,
    shownWins: -1,
    shownTime: ""
  };
  var rafId = 0;
  var lastFrame = 0;

  /* ------------------------------------------------------------------ 배치 */
  function metrics() {
    var w = view.w;
    var h = view.h;
    S.slotX = [w * 0.21, w * 0.5, w * 0.79];
    S.cupW = Math.min(w * 0.215, h * 0.29);
    S.cupH = S.cupW * 1.02;
    S.tableY = h * 0.62;
    S.ballR = S.cupW * 0.19;
  }

  function makeStars() {
    S.stars = [];
    for (var i = 0; i < 26; i++) {
      S.stars.push({
        x: Math.random(), y: Math.random() * 0.55,
        r: 0.7 + Math.random() * 1.4,
        a: 0.12 + Math.random() * 0.32,
        ph: Math.random() * TAU
      });
    }
  }

  function ballSlot() {
    return S.at.indexOf(S.ballCup);
  }

  function ease(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function cupX(slot) {
    if (S.swap) {
      var a = S.swap.a, b = S.swap.b, k = ease(Math.min(1, S.swap.t));
      if (slot === a) return S.slotX[a] + (S.slotX[b] - S.slotX[a]) * k;
      if (slot === b) return S.slotX[b] + (S.slotX[a] - S.slotX[b]) * k;
    }
    return S.slotX[slot];
  }

  function swapDurFor(round) {
    return Math.max(MIN_SWAP, BASE_SWAP - (round - 1) * STEP_DOWN);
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
    board.setAttribute("data-round", String(S.round));
    var tm = (S.phase === "running" && S.step === "guess") ? (Math.max(0, S.timer).toFixed(1) + "초") : "—";
    if (force || tm !== S.shownTime) {
      S.shownTime = tm;
      if (hudTime) hudTime.textContent = tm;
    }
  }

  /* ---------------------------------------------------------------- 시작·종료 */
  function startRun() {
    metrics();
    S.wins = 0;
    S.round = 1;
    S.picked = -1;
    S.hitSlot = -1;
    S.swap = null;
    S.shake = 0;
    S.flash = 0;
    S.hit = 0;
    S.particles = [];
    S.texts = [];
    S.shownWins = -1;
    S.shownTime = "";
    makeStars();
    setPhase("running");
    setupRound();
    HKX.track("game_start", { game: "cup" });
    if (startBtn && startBtn.blur) startBtn.blur();
    lastFrame = HKX.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function setupRound() {
    S.at = [0, 1, 2];
    S.ballCup = Math.floor(Math.random() * 3);
    S.lastPair = "";
    S.swap = null;
    S.picked = -1;
    S.hitSlot = -1;
    S.swapDur = swapDurFor(S.round);
    S.swapsLeft = 3 + S.round;
    S.step = "show";
    S.timer = SHOW_T;
    updateHud(true);
  }

  function gradeOf(n) {
    if (n >= 12) return "S";
    if (n >= 8) return "A";
    if (n >= 5) return "B";
    if (n >= 3) return "C";
    return "D";
  }

  function finishRun() {
    if (S.swap) {
      /* 섞는 도중에 끝나도 공의 자리를 정확히 맞춰 둡니다 */
      var a = S.swap.a, b = S.swap.b, tmp = S.at[a];
      S.at[a] = S.at[b]; S.at[b] = tmp; S.swap = null;
    }
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("over");
    var n = S.wins;
    var grade = gradeOf(n);
    var res = HKX.submit("cup", n, "max");
    HKX.finish({
      gameId: "cup",
      title: n + "판",
      emoji: "🥤 " + grade + " · " + n + "판",
      line: "맞힌 판 " + n + "판 · 등급 " + grade +
        (res.record && n > 0 ? " · 최고 기록 갱신!" : (res.best ? " · 최고 " + HKX.format("cup", res.best) : "")),
      share: HK.shareLine("한 줄 컵 찾기", n + "판", HK.gradeBlocks(grade)),
      replay: startRun,
      sound: n > 0 ? (res.record ? "win" : "ok") : "wrong"
    });
    draw(HKX.now());
  }

  /* ---------------------------------------------------------------- 효과 */
  function burst(x, y, color, count) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * TAU;
      var sp = 0.4 + Math.random() * 1.3;
      S.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.3,
        size: 1.3 + Math.random() * 2.2,
        color: color,
        age: 0, life: 0.32 + Math.random() * 0.26
      });
    }
    if (S.particles.length > 160) S.particles.splice(0, S.particles.length - 160);
  }

  function addText(text, color, life) {
    S.texts.push({
      x: view.w * 0.5, y: view.h * 0.30,
      text: text, color: color, age: 0, life: life || 0.75, max: life || 0.75
    });
  }

  /* ---------------------------------------------------------------- 조작 */
  function beginSwap() {
    var pairs = [[0, 1], [1, 2], [0, 2]];
    var cand = [];
    for (var i = 0; i < pairs.length; i++) {
      if (pairs[i].join("-") !== S.lastPair) cand.push(pairs[i]);
    }
    var p = cand[Math.floor(Math.random() * cand.length)];
    S.lastPair = p.join("-");
    S.swap = { a: p[0], b: p[1], t: 0 };
  }

  function pick(slot) {
    if (S.phase !== "running" || S.step !== "guess") return;
    if (slot < 0 || slot > 2) return;
    S.picked = slot;
    if (slot === ballSlot()) {
      winRound(slot);
    } else {
      S.shake = 1;
      addText("아쉬워요!", "#ffb0b0", 0.6);
      HK.sound.play("wrong");
      finishRun();
    }
  }

  function winRound(slot) {
    S.wins += 1;
    S.hitSlot = slot;
    S.hit = 1;
    S.flash = Math.min(1, S.flash + 0.7);
    S.step = "pause";
    S.timer = PAUSE;
    addText("정답!", "#9ff6ec", 0.85);
    burst(S.slotX[slot], S.tableY - S.cupH * 0.5, "#ffe28a", 16);
    HK.sound.play("win");
    updateHud(true);
  }

  /* ---------------------------------------------------------------- 진행 */
  function step(dt) {
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 3.4);
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 2.6);
    if (S.hit > 0) S.hit = Math.max(0, S.hit - dt * 3.0);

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

    if (S.step === "pause") {
      S.timer -= dt;
      if (S.timer <= 0) {
        S.round += 1;
        setupRound();
      }
      return;
    }

    if (S.step === "show") {
      S.timer -= dt;
      if (S.timer <= 0) {
        S.step = "shuffle";
        S.swapsLeft = 3 + S.round;
        S.swap = null;
        beginSwap();
      }
      return;
    }

    if (S.step === "shuffle") {
      if (!S.swap) { beginSwap(); return; }
      S.swap.t += dt / S.swapDur;
      if (S.swap.t >= 1) {
        var a = S.swap.a, b = S.swap.b;
        var tmp = S.at[a]; S.at[a] = S.at[b]; S.at[b] = tmp;
        S.swap = null;
        S.swapsLeft -= 1;
        if (S.swapsLeft <= 0) {
          S.step = "guess";
          S.timer = GUESS_T;
        } else {
          beginSwap();
        }
      }
      return;
    }

    if (S.step === "guess") {
      S.timer -= dt;
      if (S.timer <= 0) {
        S.timer = 0;
        addText("시간 초과!", "#ffb0b0", 0.7);
        HK.sound.play("wrong");
        finishRun();
        return;
      }
      updateHud(false);
      return;
    }
  }

  /* ---------------------------------------------------------------- 그리기 */
  function drawCup(ctx, x, lift, glow) {
    var cw = S.cupW;
    var ch = S.cupH;
    var bottom = S.tableY - lift;
    var top = bottom - ch;
    var topW = cw;                 /* 컵 입구(위)가 넓고 바닥이 좁은 사다리꼴 */
    var botW = cw * 0.74;

    ctx.save();
    ctx.shadowColor = glow || "rgba(52, 231, 212, .35)";
    ctx.shadowBlur = lift > 0 ? 22 : 12;

    /* 컵 몸통 */
    var g = ctx.createLinearGradient(x - topW / 2, top, x + topW / 2, bottom);
    g.addColorStop(0, "#eafcff");
    g.addColorStop(0.35, "#a5e9f5");
    g.addColorStop(0.8, "#3ea9cf");
    g.addColorStop(1, "#1e6e98");
    ctx.beginPath();
    ctx.moveTo(x - topW / 2, top);
    ctx.lineTo(x + topW / 2, top);
    ctx.lineTo(x + botW / 2, bottom - botW * 0.10);
    ctx.quadraticCurveTo(x + botW / 2, bottom, x + botW / 2 - botW * 0.12, bottom);
    ctx.lineTo(x - botW / 2 + botW * 0.12, bottom);
    ctx.quadraticCurveTo(x - botW / 2, bottom, x - botW / 2, bottom - botW * 0.10);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;

    /* 몸통 아래 그늘 */
    var sh = ctx.createLinearGradient(0, top + ch * 0.45, 0, bottom);
    sh.addColorStop(0, "rgba(12, 40, 70, 0)");
    sh.addColorStop(1, "rgba(12, 40, 70, .42)");
    ctx.fillStyle = sh;
    ctx.fill();

    /* 오른쪽 세로 광택 */
    ctx.beginPath();
    ctx.moveTo(x + topW * 0.20, top + ch * 0.10);
    ctx.lineTo(x + topW * 0.31, top + ch * 0.10);
    ctx.lineTo(x + botW * 0.20, bottom - ch * 0.08);
    ctx.lineTo(x + botW * 0.10, bottom - ch * 0.08);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 255, 255, .28)";
    ctx.fill();

    /* 입구 테두리(타원) */
    ctx.beginPath();
    ctx.ellipse(x, top, topW / 2, Math.max(4, topW * 0.13), 0, 0, TAU);
    var rim = ctx.createLinearGradient(x - topW / 2, top, x + topW / 2, top);
    rim.addColorStop(0, "#d8fbff");
    rim.addColorStop(0.5, "#7fd6ef");
    rim.addColorStop(1, "#2f92bd");
    ctx.fillStyle = rim;
    ctx.fill();
    ctx.strokeStyle = "rgba(12, 40, 70, .35)";
    ctx.lineWidth = Math.max(1.2, topW * 0.025);
    ctx.stroke();

    /* 입구 안쪽 그늘 */
    ctx.beginPath();
    ctx.ellipse(x, top + topW * 0.014, topW * 0.40, Math.max(2.4, topW * 0.085), 0, 0, TAU);
    ctx.fillStyle = "rgba(10, 38, 66, .55)";
    ctx.fill();

    /* 컵 띠 */
    ctx.fillStyle = "rgba(255, 255, 255, .30)";
    ctx.fillRect(x - topW * 0.44, top + ch * 0.40, topW * 0.88, Math.max(3, ch * 0.06));
    ctx.restore();
  }

  function drawBall(ctx, x, lift) {
    var r = S.ballR;
    var cy = S.tableY - lift - S.cupH * 0.30;
    ctx.save();
    ctx.shadowColor = "rgba(255, 226, 138, .9)";
    ctx.shadowBlur = 16;
    var g = ctx.createRadialGradient(x - r * 0.3, cy - r * 0.4, r * 0.15, x, cy, r);
    g.addColorStop(0, "#fffbe6");
    g.addColorStop(0.55, "#ffd166");
    g.addColorStop(1, "#e08a1e");
    ctx.beginPath();
    ctx.arc(x, cy, r, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255, 255, 255, .8)";
    ctx.beginPath();
    ctx.arc(x - r * 0.32, cy - r * 0.34, Math.max(1.2, r * 0.24), 0, TAU);
    ctx.fill();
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

    /* 배경 — 밤빛 탁자 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#0f1f3a");
    bg.addColorStop(0.55, "#193755");
    bg.addColorStop(1, "#0c1930");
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
    var glow = ctx.createRadialGradient(w * 0.5, S.tableY - S.cupH * 0.4, 8, w * 0.5, S.tableY - S.cupH * 0.4, w * 0.46);
    glow.addColorStop(0, "rgba(52, 231, 212, .13)");
    glow.addColorStop(1, "rgba(52, 231, 212, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    /* 탁자 */
    var tableTop = S.tableY - S.cupH * 0.06;
    var tb = ctx.createLinearGradient(0, tableTop, 0, h);
    tb.addColorStop(0, "#2b4a68");
    tb.addColorStop(0.25, "#1a3350");
    tb.addColorStop(1, "#0d1d33");
    ctx.fillStyle = tb;
    ctx.fillRect(0, tableTop + S.cupH * 0.20, w, h - tableTop);
    ctx.fillStyle = "rgba(160, 230, 255, .22)";
    ctx.fillRect(0, S.tableY + S.cupH * 0.08, w, Math.max(1.4, h * 0.006));

    /* 위쪽 — 판 수와 남은 시간 막대 */
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,.92)";
    ctx.font = HKX.font(Math.max(12, Math.min(h * 0.062, 24)), 800);
    ctx.fillText("제 " + S.round + "판", w * 0.5, Math.max(16, h * 0.075));

    var barH = Math.max(6, Math.round(h * 0.02));
    var barY = Math.max(26, h * 0.135);
    var barX = w * 0.18;
    var barW = w * 0.64;
    HKX.roundRect(ctx, barX, barY, barW, barH, barH / 2);
    ctx.fillStyle = "rgba(255,255,255,.12)";
    ctx.fill();
    if (S.phase === "running" && S.step === "guess") {
      var frac = Math.max(0, S.timer / GUESS_T);
      ctx.save();
      HKX.roundRect(ctx, barX, barY, Math.max(barH, barW * frac), barH, barH / 2);
      var mg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      mg.addColorStop(0, "#34e7d4");
      mg.addColorStop(1, "#ffd166");
      ctx.fillStyle = mg;
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    /* 컵·공 */
    var liftBall = 0;
    var ballIsShown = false;
    if (S.phase === "idle" || S.phase === "over") {
      ballIsShown = S.phase === "over";
    } else if (S.step === "show") {
      var k = 1 - Math.max(0, S.timer) / SHOW_T;
      liftBall = Math.sin(Math.min(1, k * 1.6) * Math.PI / 2) * S.cupH * 0.42;
      if (k > 0.86) liftBall *= Math.max(0, (1 - k) / 0.14);
      ballIsShown = true;
    } else if (S.step === "pause") {
      liftBall = S.hitSlot >= 0 ? S.cupH * 0.34 : 0;
      ballIsShown = true;
    }

    var bs = ballSlot();
    for (var s = 0; s < 3; s++) {
      var x = cupX(s);
      var lift = 0;
      if (S.phase === "running" && S.step === "show" && s === bs) lift = liftBall;
      if (S.phase === "running" && S.step === "pause" && s === S.hitSlot) lift = liftBall;
      var isBallHere = ballIsShown && s === bs;
      if (isBallHere) drawBall(ctx, x, lift);
      drawCup(ctx, x, lift, (S.hitSlot === s && S.hit > 0) ? "rgba(255, 226, 138, .85)" : null);
    }

    /* 고르세요 안내 */
    if (S.phase === "running" && S.step === "guess") {
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255, 255, 255, .9)";
      ctx.font = HKX.font(Math.max(13, Math.min(h * 0.075, 28)), 800);
      ctx.shadowColor = "rgba(0,0,0,.5)";
      ctx.shadowBlur = 6;
      ctx.fillText("공이 든 컵을 고르세요!", w * 0.5, S.tableY + S.cupH * 0.30 > h - 14 ? h - 16 : S.tableY + S.cupH * 0.30);
      ctx.restore();
    }

    /* 떠오르는 글자 */
    for (var q = 0; q < S.texts.length; q++) {
      var tx = S.texts[q];
      var kk = tx.age / tx.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - kk * kk);
      ctx.fillStyle = tx.color;
      ctx.font = HKX.font(Math.max(14, Math.min(h * 0.075, 30)), 800);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,.55)";
      ctx.shadowBlur = 6;
      ctx.fillText(tx.text, tx.x, tx.y - kk * S.cupH * 0.35);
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
      ctx.fillStyle = "rgba(200, 255, 255," + (0.12 * S.flash).toFixed(3) + ")";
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
  function slotFromX(x) {
    if (x < view.w * 0.36) return 0;
    if (x < view.w * 0.64) return 1;
    return 2;
  }

  view.canvas.addEventListener("pointerdown", function (e) {
    if (e.button != null && e.button > 0) return;
    if (e.cancelable) e.preventDefault();
    if (S.phase !== "running") { startRun(); return; }
    var rect = view.canvas.getBoundingClientRect();
    var x = (e.clientX - rect.left) * (view.w / Math.max(1, rect.width));
    pick(slotFromX(x));
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    var k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A" || k === "1") {
      if (S.phase === "running") { e.preventDefault(); if (!e.repeat) pick(0); }
      return;
    }
    if (k === "ArrowDown" || k === "s" || k === "S" || k === "2") {
      if (S.phase === "running") { e.preventDefault(); if (!e.repeat) pick(1); }
      return;
    }
    if (k === "ArrowRight" || k === "d" || k === "D" || k === "3") {
      if (S.phase === "running") { e.preventDefault(); if (!e.repeat) pick(2); }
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
      step: S.step,
      wins: S.wins,
      round: S.round,
      ballCup: S.ballCup,
      ballSlot: ballSlot(),
      at: S.at.slice(),
      slots: S.slotX.slice(),
      swapsLeft: S.swapsLeft,
      timer: S.timer,
      swapDur: S.swapDur,
      picked: S.picked,
      tableY: S.tableY,
      cupH: S.cupH,
      view: { w: view.w, h: view.h }
    };
  };
})();
