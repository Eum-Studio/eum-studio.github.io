/* ==========================================================================
   하루이음 — assets/js/reflex.js
   동적 게임 ① 눈치 반응 (반응속도 터치)
   --------------------------------------------------------------------------
   * 무작위 지연 뒤 신호가 켜지면 화면을 탭합니다. 5회 평균이 기록(작을수록 좋음).
   * 너무 빨리 누르면 그 회차는 600ms 패널티로 기록됩니다.
   * 조작: 화면 탭 · 클릭 · Space/Enter
   ========================================================================== */
(function () {
  "use strict";

  var board = document.getElementById("reflexStage");
  if (!board) return;

  var view = new HKX.Stage("reflexCanvas");
  var overlay = document.getElementById("reflexOverlay");
  var startBtn = document.getElementById("reflexStart");
  var hudRound = document.getElementById("reflexRound");
  var hudLast = document.getElementById("reflexLast");
  var hudAvg = document.getElementById("reflexAvg");

  var ROUNDS = 5;
  var PENALTY = 600;
  var S = {
    phase: "idle",   /* idle → wait → signal → shown → done */
    round: 0,
    times: [],
    signalAt: 0,
    last: 0,
    note: "",
    nextAt: 0
  };
  var rafId = 0;

  var PHASE_LABEL = {
    idle: ["준비", "아래 시작 버튼을 누르세요"],
    wait: ["기다리세요", "신호가 켜지면 바로 탭"],
    signal: ["지금!", "화면을 탭하세요"],
    shown: ["", ""],
    done: ["완료", "결과 카드를 확인하세요"]
  };

  function setPhase(phase) {
    S.phase = phase;
    board.setAttribute("data-phase", phase);
    board.setAttribute("data-round", String(S.round));
    if (overlay) overlay.classList.toggle("is-hidden", phase !== "idle" && phase !== "done");
  }

  function completed() {
    var out = [];
    for (var i = 0; i < S.times.length; i++) {
      if (typeof S.times[i] === "number") out.push(S.times[i]);
    }
    return out;
  }

  function average() {
    var list = completed();
    if (!list.length) return null;
    var sum = 0;
    for (var i = 0; i < list.length; i++) sum += list[i];
    return Math.round(sum / list.length);
  }

  function gradeOf(ms) {
    if (ms <= 230) return "S";
    if (ms <= 280) return "A";
    if (ms <= 340) return "B";
    if (ms <= 430) return "C";
    return "D";
  }

  function updateHud() {
    if (hudRound) hudRound.textContent = S.round + " / " + ROUNDS;
    if (hudLast) hudLast.textContent = S.last ? HKX.format("reflex", S.last) : "—";
    var avg = average();
    if (hudAvg) hudAvg.textContent = avg ? avg + "ms" : "—";
    board.setAttribute("data-round", String(S.round));
  }

  function nextRound() {
    S.round += 1;
    S.times[S.round - 1] = null;
    S.last = 0;
    S.note = "";
    S.signalAt = HKX.now() + 700 + Math.random() * 1700;
    setPhase("wait");
    updateHud();
  }

  function startRun() {
    S.round = 0;
    S.times = [];
    S.last = 0;
    S.note = "";
    if (startBtn) startBtn.disabled = true;
    HKX.track("game_start", { game: "reflex" });
    nextRound();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function tap() {
    var t = HKX.now();
    if (S.phase === "wait") {
      if (S.round < 1) return;
      S.times[S.round - 1] = PENALTY;
      S.last = PENALTY;
      S.note = "너무 빨랐어요";
      S.nextAt = t + 950;
      setPhase("shown");
      HK.sound.play("wrong");
      updateHud();
      return;
    }
    if (S.phase === "signal") {
      var ms = HKX.clamp(Math.round(t - S.signalAt), 90, 2000);
      S.times[S.round - 1] = ms;
      S.last = ms;
      S.note = ms <= 230 ? "빠릅니다" : (ms <= 340 ? "좋아요" : "조금 늦었어요");
      S.nextAt = t + 820;
      setPhase("shown");
      HK.sound.play("ok");
      updateHud();
    }
  }

  function endRun() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    setPhase("done");
    var list = completed();
    var avg = average() || PENALTY;
    var grade = gradeOf(avg);
    var res = HKX.submit("reflex", avg, "min");
    var t = HK.today();
    var rounds = list.map(function (v) { return HKX.format("reflex", v); }).join(" · ");

    if (startBtn) startBtn.disabled = false;

    HKX.finish({
      gameId: "reflex",
      title: "오늘의 반응 속도 " + avg + "ms",
      emoji: "⚡ " + grade + " · " + avg + "ms",
      line: "5회 평균 " + avg + "ms · 등급 " + grade + (res.record ? " · 최고 기록 갱신!" : " · 최고 " + HKX.format("reflex", res.best)),
      share: "하루이음 눈치 반응 #" + t.number + " — 평균 " + avg + "ms (" + grade + ")\n" +
        "회차 " + rounds + "\n" +
        "최고 " + HKX.format("reflex", res.best) + "\n" +
        "https://prize7777777.github.io/Games/reflex.html",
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

    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#14162f");
    bg.addColorStop(0.55, "#1b1e46");
    bg.addColorStop(1, "#111433");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    var cx = w / 2;
    var cy = h * 0.53;
    var R = Math.min(w, h) * 0.225;
    var pulse = 0.5 + 0.5 * Math.sin(t / 420);
    var accent = S.phase === "signal" ? "#22e0d0" : (S.phase === "shown" ? "#a78bfa" : "#7c8cf7");

    /* 배경 글로우 */
    var glow = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 2.6);
    glow.addColorStop(0, "rgba(124,92,247," + (S.phase === "signal" ? 0.42 : 0.20) + ")");
    glow.addColorStop(1, "rgba(20,22,47,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    /* 회차 점 */
    var dotY = Math.max(22, h * 0.09);
    var gap = Math.min(26, w * 0.05);
    var startX = cx - gap * (ROUNDS - 1) / 2;
    for (var i = 0; i < ROUNDS; i++) {
      ctx.beginPath();
      ctx.arc(startX + gap * i, dotY, i === S.round - 1 && S.phase !== "done" ? 5.5 : 4, 0, Math.PI * 2);
      var filled = typeof S.times[i] === "number";
      ctx.fillStyle = filled ? accent : "rgba(255,255,255,.22)";
      ctx.fill();
      ctx.closePath();
    }

    /* 바깥 파동 */
    for (var k = 0; k < 2; k++) {
      var rr = R * (1.16 + 0.1 * k) + pulse * R * 0.06;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255," + (0.10 - 0.035 * k) + ")";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    /* 원판 */
    var disc = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    if (S.phase === "signal") {
      disc.addColorStop(0, "#22e0d0");
      disc.addColorStop(0.55, "#3fb8ff");
      disc.addColorStop(1, "#7c5cf7");
    } else if (S.phase === "shown") {
      disc.addColorStop(0, "rgba(124,92,247,.55)");
      disc.addColorStop(1, "rgba(34,184,207,.35)");
    } else {
      disc.addColorStop(0, "rgba(124,92,247,.20)");
      disc.addColorStop(1, "rgba(34,184,207,.12)");
    }
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = disc;
    ctx.fill();
    ctx.lineWidth = S.phase === "signal" ? 3 : 1.6;
    ctx.strokeStyle = S.phase === "signal" ? "rgba(255,255,255,.85)" : "rgba(255,255,255,.22)";
    ctx.stroke();

    /* 가운데 글자 (시작 안내는 HTML 오버레이가 담당하므로 idle에서는 그리지 않음) */
    if (S.phase !== "idle") {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var main = "";
      if (S.phase === "shown") main = HKX.format("reflex", S.last);
      else if (S.phase === "signal") main = "지금!";
      else main = PHASE_LABEL[S.phase] ? PHASE_LABEL[S.phase][0] : "";

      ctx.save();
      ctx.fillStyle = S.phase === "signal" ? "#ffffff" : "rgba(255,255,255,.94)";
      ctx.shadowColor = "rgba(8,10,28,.45)";
      ctx.shadowBlur = 10;
      ctx.font = HKX.font(Math.min(R * 0.5, w * 0.13), 900);
      ctx.fillText(main, cx, cy - R * 0.06);
      ctx.restore();

      var sub = "";
      if (S.phase === "shown") sub = S.note;
      else if (S.phase === "done") sub = "결과 카드를 확인하세요";
      else sub = PHASE_LABEL[S.phase] ? PHASE_LABEL[S.phase][1] : "";
      ctx.fillStyle = "rgba(255,255,255,.66)";
      ctx.font = HKX.font(Math.min(13, w * 0.038), 700);
      ctx.fillText(sub, cx, cy + R + 16);
    }

    /* 하단 안내 (높이가 넉넉할 때만) */
    if (h >= 300) {
      ctx.fillStyle = "rgba(255,255,255,.4)";
      ctx.font = HKX.font(Math.min(13, w * 0.036), 600);
      ctx.fillText("5회 평균이 오늘의 기록입니다 · 너무 빨리 누르면 +0.6초", cx, h - Math.max(16, h * 0.06));
    }
  }

  function loop() {
    var t = HKX.now();
    if (S.phase === "wait" && t >= S.signalAt) {
      S.signalAt = t;
      setPhase("signal");
      HK.sound.play("tap");
    } else if (S.phase === "shown" && t >= S.nextAt) {
      if (S.round >= ROUNDS) { endRun(); return; }
      nextRound();
    }
    draw(t);
    rafId = requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------ 조작 */
  function onPointer(e) {
    if (S.phase !== "wait" && S.phase !== "signal") return;
    if (e && e.cancelable) e.preventDefault();
    tap();
  }

  board.addEventListener("pointerdown", onPointer, { passive: false });
  board.addEventListener("keydown", function (e) {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (S.phase === "idle" || S.phase === "done") startRun();
      else tap();
    }
  });

  document.addEventListener("keydown", function (e) {
    if (document.body.classList.contains("is-locked")) return;
    if (e.key !== " " && e.key !== "Enter") return;
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    if (S.phase === "idle" || S.phase === "done") return;
    e.preventDefault();
    tap();
  });

  if (startBtn) startBtn.addEventListener("click", function () { startRun(); });

  view.onResize.push(function () { draw(HKX.now()); });
  draw(HKX.now());

  /* 처음에도 살아 있는 느낌이 나도록 신호 대기 중에만 프레임을 돌립니다 */
  board.addEventListener("pointerdown", function () {
    if (S.phase === "idle" && !rafId) rafId = requestAnimationFrame(loop);
  });
  if (startBtn) startBtn.addEventListener("click", function () {
    if (!rafId) rafId = requestAnimationFrame(loop);
  });
})();
