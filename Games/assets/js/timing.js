/* ==========================================================================
   하루이음 — assets/js/timing.js
   동적 게임 ② 한 칸 멈춤 (타이밍 스톱)
   --------------------------------------------------------------------------
   * 좌우로 오가는 막대를 가운데 목표 구간에서 멈춥니다. 10회 합산 점수(클수록 좋음).
   * 회차가 늘수록 빨라지고 목표 구간이 좁아집니다. 가운데에 가까울수록 점수가 큽니다.
   * 조작: 화면 탭 · 클릭 · Space/Enter
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("timingStage");
  if (!board) return;

  var view = new HKX.Stage("timingCanvas");
  var overlay = document.getElementById("timingOverlay");
  var startBtn = document.getElementById("timingStart");
  var hudRound = document.getElementById("timingRound");
  var hudScore = document.getElementById("timingScore");
  var hudLast = document.getElementById("timingLast");

  var ROUNDS = 10;
  var MAX_SCORE = ROUNDS * 150;
  var S = {
    phase: "idle",   /* idle → moving → stopped → done */
    round: 0,
    pos: 0.5,
    dir: 1,
    speed: 0.6,
    zone: 0.15,
    score: 0,
    lastGain: 0,
    note: "",
    perfects: 0,
    nextAt: 0,
    flashAt: 0
  };
  var rafId = 0;
  var lastFrame = 0;

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    board.setAttribute("data-round", String(S.round));
    if (overlay) overlay.classList.toggle("is-hidden", phase !== "idle" && phase !== "done");
  }

  function zoneOf(round) {
    return Math.max(0.045, 0.15 - (round - 1) * 0.0115);
  }

  function speedOf(round) {
    return 0.55 + (round - 1) * 0.075;
  }

  function updateHud() {
    if (hudRound) hudRound.textContent = S.round + " / " + ROUNDS;
    if (hudScore) hudScore.textContent = S.score + "점";
    if (hudLast) hudLast.textContent = S.lastGain ? "+" + S.lastGain : "—";
    board.setAttribute("data-round", String(S.round));
    board.setAttribute("data-score", String(S.score));
  }

  function nextRound() {
    S.round += 1;
    S.zone = zoneOf(S.round);
    S.speed = speedOf(S.round);
    S.pos = 0.12 + Math.random() * 0.76;
    S.dir = Math.random() < 0.5 ? -1 : 1;
    S.lastGain = 0;
    S.note = "";
    lastFrame = HKX.now();
    setPhase("moving");
    updateHud();
  }

  function startRun() {
    S.round = 0;
    S.score = 0;
    S.lastGain = 0;
    S.note = "";
    S.perfects = 0;
    HKX.track("game_start", { game: "timing" });
    nextRound();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function stop() {
    var t = HKX.now();
    if (S.phase !== "moving") return;
    var err = Math.abs(S.pos - 0.5);
    var base = Math.round(100 * (1 - err / 0.5));
    var inZone = err <= S.zone;
    var perfect = err <= S.zone * 0.3;
    var gain = base + (perfect ? 50 : (inZone ? 25 : 0));
    if (gain < 0) gain = 0;
    S.score += gain;
    S.lastGain = gain;
    S.perfects += perfect ? 1 : 0;
    S.note = perfect ? "PERFECT" : (inZone ? "GOOD" : "MISS");
    S.flashAt = t;
    S.nextAt = t + 780;
    setPhase("stopped");
    HK.sound.play(perfect ? "win" : (inZone ? "ok" : "wrong"));
    if (perfect) HK.sound.play("near");
    updateHud();
  }

  function gradeOf(score) {
    if (score >= 1200) return "S";
    if (score >= 950) return "A";
    if (score >= 700) return "B";
    if (score >= 450) return "C";
    return "D";
  }

  function endRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("done");
    var grade = gradeOf(S.score);
    var res = HKX.submit("timing", S.score, "max");
    var t = HK.today();
    HKX.finish({
      gameId: "timing",
      title: "오늘의 타이밍 " + S.score + "점",
      emoji: "🎯 " + grade + " · " + S.score + "점",
      line: "10회 합산 " + S.score + " / " + MAX_SCORE + "점 · 등급 " + grade +
        " · PERFECT " + S.perfects + "회" +
        (res.record ? " · 최고 기록 갱신!" : " · 최고 " + HKX.format("timing", res.best)),
      share: "하루이음 한 칸 멈춤 #" + t.number + " — " + S.score + "점 (" + grade + ")\n" +
        "PERFECT " + S.perfects + "/10\n" +
        "최고 " + HKX.format("timing", res.best) + "\n" +
        "https://prize7777777.github.io/Games/timing.html",
      replay: startRun,
      sound: res.record ? "win" : "ok"
    });
    draw(HKX.now());
  }

  /* ------------------------------------------------------------------ 그리기 */
  function draw(t) {
    var ctx = view.ctx;
    var w = view.w;
    var h = view.h;
    if (!ctx) return;

    var bg = ctx.createLinearGradient(0, 0, w * 0.4, h);
    bg.addColorStop(0, "#14162f");
    bg.addColorStop(0.6, "#191c3e");
    bg.addColorStop(1, "#0f1230");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    var x0 = w * 0.075;
    var x1 = w * 0.925;
    var trackW = x1 - x0;
    var trackH = Math.max(22, Math.round(h * 0.085));
    var cy = h * 0.54;
    var top = cy - trackH / 2;

    /* 은은한 조명 */
    var glow = ctx.createRadialGradient(w / 2, cy, 10, w / 2, cy, w * 0.55);
    glow.addColorStop(0, "rgba(34,184,207,.20)");
    glow.addColorStop(1, "rgba(20,22,47,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    /* 트랙 */
    HKX.roundRect(ctx, x0, top, trackW, trackH, trackH / 2);
    ctx.fillStyle = "rgba(255,255,255,.07)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.16)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    /* 눈금 */
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1;
    for (var i = 1; i < 10; i++) {
      var tx = x0 + trackW * (i / 10);
      ctx.beginPath();
      ctx.moveTo(tx, top - 6);
      ctx.lineTo(tx, top + trackH + 6);
      ctx.stroke();
    }

    /* 목표 구간 */
    var zoneW = trackW * S.zone * 2;
    var zoneX = x0 + trackW * 0.5 - zoneW / 2;
    var zoneGrad = ctx.createLinearGradient(zoneX, 0, zoneX + zoneW, 0);
    zoneGrad.addColorStop(0, "rgba(34,224,208,.30)");
    zoneGrad.addColorStop(0.5, "rgba(124,92,247,.55)");
    zoneGrad.addColorStop(1, "rgba(34,224,208,.30)");
    HKX.roundRect(ctx, zoneX, top - 3, zoneW, trackH + 6, (trackH + 6) / 2);
    ctx.fillStyle = zoneGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.45)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    /* 가운데 기준선 */
    ctx.beginPath();
    ctx.moveTo(x0 + trackW / 2, top - 14);
    ctx.lineTo(x0 + trackW / 2, top + trackH + 14);
    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    /* 막대 */
    var mx = x0 + trackW * S.pos;
    var barH = trackH * 2.5;
    var barW = Math.max(9, Math.round(w * 0.016));
    var barGrad = ctx.createLinearGradient(mx - barW, 0, mx + barW, 0);
    barGrad.addColorStop(0, "#22e0d0");
    barGrad.addColorStop(0.5, "#ffffff");
    barGrad.addColorStop(1, "#a78bfa");
    ctx.save();
    ctx.shadowColor = "rgba(34,224,208,.65)";
    ctx.shadowBlur = S.phase === "moving" ? 18 : 8;
    HKX.roundRect(ctx, mx - barW / 2, cy - barH / 2, barW, barH, barW / 2);
    ctx.fillStyle = barGrad;
    ctx.fill();
    ctx.restore();

    /* 판정 문구 */
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (S.phase === "stopped" || S.phase === "done") {
      var fade = S.phase === "stopped" ? Math.max(0, 1 - (t - S.flashAt) / 900) : 0.9;
      ctx.globalAlpha = fade;
      ctx.fillStyle = S.note === "PERFECT" ? "#22e0d0" : (S.note === "GOOD" ? "#a78bfa" : "#ff8a5b");
      ctx.font = HKX.font(Math.min(30, w * 0.075), 900);
      ctx.fillText(S.note + "  +" + S.lastGain, w / 2, cy - trackH * 2.1);
      ctx.globalAlpha = 1;
    }

    /* 위쪽 정보 */
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(255,255,255,.55)";
    ctx.font = HKX.font(Math.min(13, w * 0.036), 700);
    ctx.fillText("회차 " + Math.max(1, S.round) + " / " + ROUNDS, x0, Math.max(20, h * 0.10));

    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.font = HKX.font(Math.min(20, w * 0.05), 850);
    ctx.fillText(S.score + "점", x1, Math.max(22, h * 0.10));

    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,.38)";
    ctx.font = HKX.font(Math.min(12.5, w * 0.035), 600);
    ctx.fillText("가운데에 가까울수록 높은 점수 · PERFECT +50", w / 2, h - Math.max(15, h * 0.055));
  }

  function loop() {
    var t = HKX.now();
    var dt = Math.min(0.05, (t - lastFrame) / 1000);
    lastFrame = t;

    if (S.phase === "moving") {
      S.pos += S.dir * S.speed * dt;
      if (S.pos >= 1) { S.pos = 1 - (S.pos - 1); S.dir = -1; }
      if (S.pos <= 0) { S.pos = -S.pos; S.dir = 1; }
    } else if (S.phase === "stopped" && t >= S.nextAt) {
      if (S.round >= ROUNDS) { endRun(); return; }
      nextRound();
    }
    draw(t);
    rafId = requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------ 조작 */
  board.addEventListener("pointerdown", function (e) {
    if (S.phase !== "moving") return;
    if (e.cancelable) e.preventDefault();
    stop();
  }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (e.key !== " " && e.key !== "Enter") return;
    if (document.body.classList.contains("is-locked")) return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    if (S.phase !== "moving") return;
    e.preventDefault();
    stop();
  });

  if (startBtn) startBtn.addEventListener("click", function () {
    startRun();
    if (!rafId) rafId = requestAnimationFrame(loop);
  });

  view.onResize.push(function () { draw(HKX.now()); });
  draw(HKX.now());
})();
