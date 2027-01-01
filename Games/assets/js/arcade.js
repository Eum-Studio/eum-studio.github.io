/* ==========================================================================
   하루이음 — assets/js/arcade.js
   동적 아케이드 게임 공통 엔진
   --------------------------------------------------------------------------
   * 캔버스 크기·해상도(레티나) 맞춤, 최고 기록 저장(localStorage), 결과 카드,
     효과음 연결을 한곳에서 처리합니다. 게임 파일은 규칙과 그리기에만 집중합니다.
   * 외부 라이브러리 0. file:// 로 열어도 그대로 동작합니다.
   ========================================================================== */
window.HKX = (function () {
  "use strict";

  var KEY = "hk.arcade.v1";
  var store = load();
  var FORMAT = {
    reflex: function (v) { return Math.round(v) + "ms"; },
    timing: function (v) { return Math.round(v) + "점"; },
    jump: function (v) { return Math.round(v) + "m"; },
    catch: function (v) { return Math.round(v) + "개"; },
    dodge: function (v) { return Math.round(v) + "m"; },
    orbit: function (v) { return Math.round(v) + "개"; },
    stack: function (v) { return Math.round(v) + "층"; },
    memory: function (v) { return Math.round(v) + "단계"; },
    balance: function (v) { return Math.round(v) + "초"; },
    aim: function (v) { return Math.round(v) + "개"; },
    trace: function (v) { return Math.round(v) + "m"; },
    color: function (v) { return Math.round(v) + "개"; },
    rhythm: function (v) { return Math.round(v) + "점"; },
    snake: function (v) { return Math.round(v) + "개"; },
    mole: function (v) { return Math.round(v) + "마리"; },
    block: function (v) { return Math.round(v) + "줄"; },
    putt: function (v) { return Math.round(v) + "홀"; },
    brick: function (v) { return Math.round(v) + "점"; },
    drop: function (v) { return Math.round(v) + "점"; },
    flip: function (v) { return Math.round(v) + "m"; },
    rope: function (v) { return Math.round(v) + "번"; },
    match: function (v) { return Math.round(v) + "점"; },
    tug: function (v) { return Math.round(v) + "판"; },
    cup: function (v) { return Math.round(v) + "판"; }
  };
  var reduced = false;
  try {
    reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) { reduced = false; }

  function load() {
    try {
      var raw = window.localStorage.getItem(KEY);
      var v = raw ? JSON.parse(raw) : null;
      return v && typeof v === "object" ? v : {};
    } catch (e) { return {}; }
  }

  function persist() {
    try { window.localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {}
  }

  function best(id) {
    var v = store[id];
    return typeof v === "number" && isFinite(v) ? v : null;
  }

  function format(id, value) {
    var f = FORMAT[id] || function (v) { return String(Math.round(v)); };
    return f(value);
  }

  function paintBest(id) {
    var value = best(id);
    var els = document.querySelectorAll('[data-arcade-best="' + id + '"]');
    for (var i = 0; i < els.length; i++) {
      els[i].textContent = value === null ? "—" : format(id, value);
    }
  }

  /* 최고 기록 갱신. mode: "min"(작을수록 좋음) / "max"(클수록 좋음) */
  function submit(id, value, mode) {
    var prev = best(id);
    var record = prev === null || (mode === "min" ? value < prev : value > prev);
    if (record) { store[id] = value; persist(); }
    paintBest(id);
    return { best: store[id], record: record };
  }

  /* ----------------------------------------------------------- 캔버스 맞춤 */
  function Stage(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.onResize = [];
    this.fit();
    var self = this;
    var timer = null;
    window.addEventListener("resize", function () {
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        self.fit();
        for (var i = 0; i < self.onResize.length; i++) self.onResize[i](self);
      }, 120);
    });
  }

  Stage.prototype.fit = function () {
    var canvas = this.canvas;
    if (!canvas) return;
    var box = canvas.parentNode;
    var w = Math.max(1, Math.round((box && box.clientWidth) || canvas.clientWidth || 320));
    var h = Math.max(1, Math.round((box && box.clientHeight) || canvas.clientHeight || Math.round(w * 0.72)));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w;
    this.h = h;
    this.dpr = dpr;
  };

  /* ------------------------------------------------------------------ 도구 */
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.arcTo(x + w, y, x + w, y + radius, radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
    ctx.lineTo(x + radius, y + h);
    ctx.arcTo(x, y + h, x, y + h - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
    ctx.closePath();
  }

  function font(size, weight) {
    return (weight || 800) + " " + Math.round(size) + 'px "Pretendard", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  }

  function now() {
    return (window.performance && window.performance.now) ? window.performance.now() : Date.now();
  }

  function track(name, params) {
    try {
      if (typeof window.gtag === "function") window.gtag("event", name, params || {});
    } catch (e) {}
  }

  /* ------------------------------------------------------------- 결과 카드 */
  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function finish(cfg) {
    var modal = document.getElementById("resultModal");
    var mark = null;
    try { mark = HK.markDone(cfg.gameId); } catch (e) { mark = null; }
    try { HK.refresh(); } catch (e) {}

    setText("resultEyebrow", cfg.eyebrow || "하루이음 · 동적 게임");
    setText("resultTitle", cfg.title);
    setText("resultEmoji", cfg.emoji || "");
    setText("resultLine", cfg.line || "");

    var shareBtn = document.getElementById("shareBtn");
    if (shareBtn) {
      shareBtn.onclick = function () {
        var text = typeof cfg.share === "function" ? cfg.share() : String(cfg.share || "");
        HK.copy(text).then(function (ok) {
          HK.toast(ok ? "복사됨 — 붙여넣어 공유하세요" : "복사가 막혔어요. 길게 눌러 복사해 주세요");
        });
      };
    }
    var replayBtn = document.getElementById("replayBtn");
    if (replayBtn) {
      replayBtn.onclick = function () {
        HK.modal.close(modal);
        if (cfg.replay) cfg.replay();
      };
    }
    track("game_end", { game: cfg.gameId, streak: mark ? mark.streak : 0 });
    HK.sound.play(cfg.sound || "win");
    if (modal) HK.modal.open(modal);
    return mark;
  }

  var ids = Object.keys(FORMAT);
  function paintAll() {
    for (var i = 0; i < ids.length; i++) paintBest(ids[i]);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", paintAll);
  } else {
    paintAll();
  }

  return {
    best: best,
    submit: submit,
    format: format,
    paintBest: paintBest,
    Stage: Stage,
    finish: finish,
    track: track,
    clamp: clamp,
    roundRect: roundRect,
    font: font,
    now: now,
    reduced: reduced
  };
})();
