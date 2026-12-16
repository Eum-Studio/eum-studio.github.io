/* ==========================================================================
   하루이음 — assets/js/core.js
   공통: 한국 시간 기준 날짜/퍼즐 번호, 결정론적 난수, 연속 기록, 사운드, 공유
   - 외부 라이브러리 0. file:// 로 열어도 그대로 동작합니다.
   ========================================================================== */
(function () {
  "use strict";

  var EPOCH = Date.UTC(2026, 0, 1); // 퍼즐 #1 = 2026-01-01 (KST)
  var DAY_MS = 86400000;

  /* ---------------------------------------------------------------- 날짜 */
  function kstOf(date) {
    var t = date ? date.getTime() : Date.now();
    var shifted = new Date(t + 9 * 3600000); // KST = UTC+9 (서머타임 없음)
    var y = shifted.getUTCFullYear();
    var m = shifted.getUTCMonth();
    var d = shifted.getUTCDate();
    var hh = shifted.getUTCHours();
    var mm = shifted.getUTCMinutes();
    var dayMs = Date.UTC(y, m, d);
    var idx = Math.round((dayMs - EPOCH) / DAY_MS);
    return {
      y: y, m: m + 1, d: d, hh: hh, mm: mm,
      key: y + "-" + pad(m + 1) + "-" + pad(d),
      dayIndex: idx,
      number: idx + 1,
      label: y + "년 " + (m + 1) + "월 " + d + "일",
      labelShort: (m + 1) + "월 " + d + "일",
      weekday: "일월화수목금토".charAt(shifted.getUTCDay())
    };
  }

  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  /* ------------------------------------------------------------ 난수/셔플 */
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedOf(dayIndex, salt) {
    var x = (dayIndex + 1) * 2654435761 + (salt || 0) * 40503;
    return x >>> 0;
  }

  function shuffle(list, rnd) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* --------------------------------------------------------------- 저장소 */
  var KEY_PROGRESS = "hk.progress.v1";
  var KEY_SOUND = "hk.sound.v1";

  function readJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v && typeof v === "object" ? v : fallback;
    } catch (e) { return fallback; }
  }

  function writeJSON(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }

  var emptyProgress = { days: {}, count: 0, best: 0, last: "" };

  var progress = readJSON(KEY_PROGRESS, emptyProgress);
  if (!progress.days || typeof progress.days !== "object") progress.days = {};
  if (typeof progress.count !== "number") progress.count = 0;
  if (typeof progress.best !== "number") progress.best = 0;
  if (typeof progress.last !== "string") progress.last = "";

  function saveProgress() { writeJSON(KEY_PROGRESS, progress); }

  function dayBefore(key) {
    var p = key.split("-");
    var t = Date.UTC(+p[0], +p[1] - 1, +p[2]) - DAY_MS;
    var d = new Date(t);
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
  }

  function gamesOn(key) {
    var list = progress.days[key];
    return Array.isArray(list) ? list : [];
  }

  /* 오늘 퍼즐 하나를 끝냈을 때 호출. 연속 기록은 하루 1회만 늘어납니다. */
  function markDone(gameId, todayKey) {
    var key = todayKey || kstOf().key;
    var list = gamesOn(key);
    var isFirstToday = list.length === 0;
    var newRecord = false;

    if (list.indexOf(gameId) === -1) {
      list = list.concat([gameId]);
      progress.days[key] = list;
    }

    if (isFirstToday) {
      if (progress.last === key) {
        /* 같은 날짜 재계산 방지 */
      } else if (progress.last === dayBefore(key)) {
        progress.count = (progress.count || 0) + 1;
      } else {
        progress.count = 1;
      }
      progress.last = key;
      if (progress.count > progress.best) { progress.best = progress.count; newRecord = true; }
    }

    saveProgress();
    return {
      streak: progress.count || 0,
      best: progress.best || 0,
      doneToday: list.length,
      totalToday: 3,
      newRecord: newRecord,
      games: list
    };
  }

  function stats(todayKey) {
    var key = todayKey || kstOf().key;
    return {
      streak: progress.count || 0,
      best: progress.best || 0,
      days: progress.days,
      games: gamesOn(key),
      doneToday: gamesOn(key).length,
      totalToday: 3
    };
  }

  /* 최근 7일: 오늘부터 거꾸로, 하루라도 퍼즐을 끝냈으면 채운 칸 */
  function lastWeek(todayKey) {
    var key = todayKey || kstOf().key;
    var out = [];
    var cursor = key;
    for (var i = 0; i < 7; i++) {
      out.unshift({ key: cursor, done: gamesOn(cursor).length > 0, count: gamesOn(cursor).length });
      cursor = dayBefore(cursor);
    }
    return out;
  }

  /* --------------------------------------------------------------- 사운드 */
  var soundOn = (function () {
    try {
      var v = window.localStorage.getItem(KEY_SOUND);
      return v === null ? true : v === "1";
    } catch (e) { return true; }
  })();

  var audioCtx = null;

  function ctx() {
    if (audioCtx) return audioCtx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { audioCtx = new AC(); } catch (e) { audioCtx = null; }
    return audioCtx;
  }

  var NOTES = {
    tap: [[520, 0.045, "sine", 0.05]],
    type: [[380, 0.03, "sine", 0.03]],
    wrong: [[196, 0.12, "square", 0.05], [165, 0.14, "square", 0.04]],
    near: [[440, 0.07, "triangle", 0.05], [554, 0.09, "triangle", 0.045]],
    ok: [[523, 0.08, "sine", 0.06], [659, 0.1, "sine", 0.055]],
    win: [[523, 0.11, "triangle", 0.06], [659, 0.11, "triangle", 0.06], [784, 0.13, "triangle", 0.06], [1047, 0.2, "triangle", 0.05]]
  };

  function play(name) {
    if (!soundOn) return;
    var seq = NOTES[name] || NOTES.tap;
    var c = ctx();
    if (!c) return;
    if (c.state === "suspended" && c.resume) { try { c.resume(); } catch (e) {} }
    var t0 = c.currentTime + 0.01;
    var t = t0;
    for (var i = 0; i < seq.length; i++) {
      var freq = seq[i][0], dur = seq[i][1], type = seq[i][2], vol = seq[i][3];
      var osc = c.createOscillator();
      var gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain); gain.connect(c.destination);
      osc.start(t); osc.stop(t + dur + 0.02);
      t += dur + (i === seq.length - 1 ? 0 : 0.02);
    }
  }

  function soundEnabled() { return soundOn; }

  function setSound(on) {
    soundOn = !!on;
    try { window.localStorage.setItem(KEY_SOUND, soundOn ? "1" : "0"); } catch (e) {}
    syncSoundButtons();
    if (soundOn) play("ok");
  }

  function syncSoundButtons() {
    var btns = document.querySelectorAll("[data-sound-toggle]");
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      b.setAttribute("aria-pressed", soundOn ? "true" : "false");
      b.setAttribute("aria-label", soundOn ? "효과음 끄기" : "효과음 켜기");
      b.innerHTML = soundOn
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6.5 9H3v6h3.5L11 19V5Z"/><path d="M15.5 8.6a4.6 4.6 0 0 1 0 6.8"/><path d="M18.4 6a8.4 8.4 0 0 1 0 12"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6.5 9H3v6h3.5L11 19V5Z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/></svg>';
    }
  }

  /* ----------------------------------------------------------------- 복사 */
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }

  /* ------------------------------------------------------- 결과 한 줄 공유 */
  var SHARE_SITE = "https://eum-studio.github.io/Games/";

  /* 결과 한 줄: `하루이음 · 게임명 기록 🟩🟩🟩 https://…/Games/`
     어느 게임에서 복사해도 같은 모양이 되도록 문구를 한곳에서 만듭니다. */
  function shareLine(game, record, blocks) {
    var line = "하루이음 · " + game;
    if (record) line += " " + record;
    if (blocks) line += " " + blocks;
    return line + " " + SHARE_SITE;
  }

  /* 등급(S~D)을 다섯 칸 블록으로 — 받은 사람이 한눈에 기록을 알아봅니다. */
  function gradeBlocks(grade) {
    var filled = { S: 5, A: 4, B: 3, C: 2, D: 1 }[grade];
    if (typeof filled !== "number") filled = 3;
    var out = "";
    for (var i = 0; i < 5; i++) out += i < filled ? "🟩" : "⬜";
    return out;
  }

  var toastTimer = null;
  function toast(message) {
    var el = document.getElementById("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.className = "toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add("is-on");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("is-on"); }, 2600);
  }

  /* --------------------------------------------------------------- 모달 */
  var openModalEl = null;
  var lastFocus = null;

  function openModal(el) {
    if (!el) return;
    lastFocus = document.activeElement;
    openModalEl = el;
    el.hidden = false;
    el.classList.add("is-open");
    document.body.classList.add("is-locked");
    var focusTarget = el.querySelector("[data-modal-focus]") || el.querySelector("button, a");
    if (focusTarget) focusTarget.focus();
  }

  function closeModal(el) {
    var target = el || openModalEl;
    if (!target) return;
    target.classList.remove("is-open");
    target.hidden = true;
    document.body.classList.remove("is-locked");
    openModalEl = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && openModalEl) closeModal(openModalEl);
  });

  /* ------------------------------------------------------------ 공통 초기화 */
  function setupModeSwitch() {
    var params = new URLSearchParams(window.location.search);
    if (params.get("mode") !== "practice") return;
    var sw = document.querySelector(".mode-switch");
    if (!sw) return;
    var label = sw.querySelector("[data-mode-label]");
    if (label) label.textContent = "자유 연습";
    var links = sw.querySelectorAll("a");
    for (var i = 0; i < links.length; i++) {
      links[i].textContent = "오늘의 퍼즐";
      links[i].setAttribute("href", links[i].getAttribute("href").split("?")[0]);
    }
  }

  function bindReloadButtons() {
    var btns = document.querySelectorAll("[data-reload]");
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener("click", function () { window.location.reload(); });
    }
  }

  /* 연속 기록·오늘 완료 수·최근 7일 요약을 화면에 다시 그립니다.
     동적 게임이 한 판을 마친 뒤(HK.refresh)에도 같은 함수를 씁니다. */
  function refreshSummary() {
    var t = kstOf();
    var s = stats(t.key);

    var streakEls = document.querySelectorAll("[data-streak-count]");
    for (var i = 0; i < streakEls.length; i++) streakEls[i].textContent = String(s.streak);
    var bestEls = document.querySelectorAll("[data-streak-best]");
    for (var j = 0; j < bestEls.length; j++) bestEls[j].textContent = String(s.best);
    var doneEls = document.querySelectorAll("[data-done-today]");
    for (var k = 0; k < doneEls.length; k++) doneEls[k].textContent = String(s.doneToday);

    var weekEl = document.querySelector("[data-week]");
    if (weekEl) {
      var week = lastWeek(t.key);
      var html = "";
      for (var w = 0; w < week.length; w++) {
        var day = week[w];
        var dot = week[w].key === t.key ? "오늘" : (Number(week[w].key.slice(5, 7)) + "/" + Number(week[w].key.slice(8, 10)));
        html += '<li class="week-item' + (day.done ? " is-done" : "") + (week[w].key === t.key ? " is-today" : "") + '">' +
          '<span class="week-dot" aria-hidden="true">' + (day.done ? "✓" : "") + "</span>" +
          '<span class="week-label">' + dot + "</span></li>";
      }
      weekEl.innerHTML = html;
    }

    /* 카드 상태 (홈) */
    var cards = document.querySelectorAll("[data-game-card]");
    for (var g = 0; g < cards.length; g++) {
      var id = cards[g].getAttribute("data-game-card");
      var done = s.games.indexOf(id) !== -1;
      cards[g].setAttribute("data-state", done ? "done" : "todo");
      var pill = cards[g].querySelector("[data-state-pill]");
      if (pill) pill.textContent = done ? "오늘 완료" : "아직 안 했어요";
      var btn = cards[g].querySelector("[data-card-cta]");
      if (btn) btn.textContent = done ? "결과 다시 보기" : "하러 가기";
    }

    window.HK_PROGRESS = progress;
    return s;
  }

  function initCommon() {
    setupModeSwitch();
    bindReloadButtons();
    syncSoundButtons();
    var toggles = document.querySelectorAll("[data-sound-toggle]");
    for (var i = 0; i < toggles.length; i++) {
      toggles[i].addEventListener("click", function () { setSound(!soundOn); });
    }

    /* 오늘 날짜 표시 */
    var t = kstOf();
    var dateEls = document.querySelectorAll("[data-today-label]");
    for (var d = 0; d < dateEls.length; d++) dateEls[d].textContent = t.label + " (" + t.weekday + ")";
    var numEls = document.querySelectorAll("[data-puzzle-number]");
    for (var n = 0; n < numEls.length; n++) numEls[n].textContent = "#" + t.number;

    /* 모달 닫기 버튼/배경 */
    var closers = document.querySelectorAll("[data-modal-close]");
    for (var c = 0; c < closers.length; c++) {
      closers[c].addEventListener("click", function () { closeModal(this.closest(".modal")); });
    }
    var backdrops = document.querySelectorAll(".modal-backdrop");
    for (var b = 0; b < backdrops.length; b++) {
      backdrops[b].addEventListener("click", function () { closeModal(this.closest(".modal")); });
    }

    /* 연속 기록 요약 (홈) */
    refreshSummary();
  }

  window.HK = {
    kst: kstOf,
    today: kstOf,
    rng: mulberry32,
    seedOf: seedOf,
    shuffle: shuffle,
    stats: stats,
    markDone: markDone,
    refresh: refreshSummary,
    lastWeek: lastWeek,
    dayBefore: dayBefore,
    sound: { play: play, enabled: soundEnabled, set: setSound },
    copy: copy,
    shareLine: shareLine,
    gradeBlocks: gradeBlocks,
    site: SHARE_SITE,
    toast: toast,
    modal: { open: openModal, close: closeModal },
    initCommon: initCommon
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCommon);
  } else {
    initCommon();
  }
})();
