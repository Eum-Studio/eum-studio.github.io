/* ==========================================================================
   하루이음 — assets/js/ads.js
   수익화: Google AdSense + 쿠팡 파트너스 다이나믹 배너
   --------------------------------------------------------------------------
   원칙
   * 게임 보드·입력 영역은 광고로 가리지 않습니다. 슬롯은
     (1) 결과 모달 하단 (2) 게임 화면 우측 사이드바 하단(모바일은 보드·입력 아래)
     (3) 허브 홈 (4) 게임 외 안내 페이지에만 있습니다.
   * 모든 슬롯은 CSS에서 높이(--ad-h)를 미리 예약해 레이아웃 이동(CLS)이 0입니다.
   * 광고 단위 ID가 아직 없으면(애드센스 심사 전) 예약 높이를 유지한 채
     조용한 안내 상자로 남습니다. 비어 있는 구멍이나 빈 공간이 생기지 않습니다.
   * 쿠팡 파트너스는 대가성 문구를 항상 함께 표시합니다.
   ========================================================================== */
window.HK_AD_CONFIG = {
  enabled: true,

  /* 1) Google AdSense ---------------------------------------------------- */
  adsense: {
    client: "ca-pub-4659740942773066",
    slots: {
      home: "",    // 홈: 게임 카드 아래
      modal: "",   // 결과 모달 하단
      side: "",    // 게임 화면: 데스크톱 우측 사이드바 하단 / 모바일 보드 아래
      info: ""     // 안내 페이지 본문 아래
    }
  },

  /* 2) 쿠팡 파트너스 ----------------------------------------------------- */
  coupang: {
    enabled: true,
    partnersId: "AF4000158",
    widget: {
      id: "1066289",
      trackingCode: "AF4000158",
      template: "carousel",
      height: 140
    },
    disclosure: "이 사이트는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다."
  },

  /* 3) 동작 -------------------------------------------------------------- */
  options: {
    lazyMargin: "500px"
  }
};

(function () {
  "use strict";

  var CFG = window.HK_AD_CONFIG || {};
  var state = { scriptLoaded: false, counter: 0 };

  function qsa(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function loadAdsense() {
    if (state.scriptLoaded) return;
    state.scriptLoaded = true;
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" +
      encodeURIComponent(CFG.adsense.client);
    s.crossOrigin = "anonymous";
    document.head.appendChild(s);
  }

  function fillAdsense(box, slotKey) {
    var slot = (CFG.adsense.slots || {})[slotKey];
    if (!slot) { box.setAttribute("data-ad-state", "unconfigured"); return false; }
    loadAdsense();
    box.innerHTML = "";
    var ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "block";
    ins.style.width = "100%";
    ins.style.height = "100%";
    ins.setAttribute("data-ad-client", CFG.adsense.client);
    ins.setAttribute("data-ad-slot", slot);
    ins.setAttribute("data-ad-format", "auto");
    ins.setAttribute("data-full-width-responsive", "true");
    box.appendChild(ins);
    (window.adsbygoogle = window.adsbygoogle || []).push({});
    box.setAttribute("data-ad-state", "filled");
    return true;
  }

  /* ---------------------------------------------------------- 쿠팡 배너 */
  function widgetSrc(widget, width, height) {
    return "https://ads-partners.coupang.com/widgets.html" +
      "?id=" + encodeURIComponent(widget.id) +
      "&template=" + encodeURIComponent(widget.template || "carousel") +
      "&trackingCode=" + encodeURIComponent(widget.trackingCode) +
      "&subId=" +
      "&width=" + encodeURIComponent(width) +
      "&height=" + encodeURIComponent(height) +
      "&tsource=";
  }

  function renderCoupang(box) {
    var widget = (CFG.coupang || {}).widget;
    if (!widget || !widget.id || !widget.trackingCode) return false;
    var height = parseInt(widget.height, 10) || 140;
    var width = Math.round(box.clientWidth || 720);
    width = Math.max(280, Math.min(760, width));
    if (window.innerWidth <= 420) width = Math.min(width, 320);
    var frame = document.createElement("iframe");
    frame.src = widgetSrc(widget, width, height);
    frame.width = String(width);
    frame.height = String(height);
    frame.title = "쿠팡 파트너스 추천 상품";
    frame.setAttribute("frameborder", "0");
    frame.setAttribute("scrolling", "no");
    frame.setAttribute("referrerpolicy", "unsafe-url");
    frame.setAttribute("loading", "lazy");
    frame.style.width = "100%";
    frame.style.height = height + "px";
    frame.style.border = "0";
    frame.style.display = "block";
    frame.style.background = "#ffffff";
    box.appendChild(frame);
    box.setAttribute("data-loaded", "1");
    return true;
  }

  /* ---------------------------------------------------- 광고 단위 발급 전 안내 */
  var HOUSE = {
    home: {
      eyebrow: "하루 안내",
      title: "오늘 게임을 다 즐겼다면",
      text: "자유 연습에서 새 낱말·숫자·연결 문제를 무제한으로 풀 수 있어요.",
      label: "연습 모드 열기",
      href: "word.html?mode=practice"
    },
    modal: {
      eyebrow: "하루 더",
      title: "연습 모드는 지금도 열려 있어요",
      text: "오늘 게임을 마쳤다면, 새 문제를 무제한으로 풀 수 있습니다.",
      label: "연습 모드 열기",
      href: "index.html#todayTitle"
    },
    side: {
      eyebrow: "다른 칸도 가볍게",
      title: "숫자 24와 연결 찾기도 열려 있어요",
      text: "오늘 문제는 모두에게 같습니다. 세 칸 중 하나만 풀어도 기록이 남습니다.",
      label: "다른 게임 보기",
      href: "index.html#todayTitle"
    },
    info: {
      eyebrow: "오늘의 퍼즐",
      title: "새 게임은 매일 새로 열립니다",
      text: "낱말·숫자·연결 세 문제를 오늘 날짜로 만들고, 모두에게 같은 문제를 냅니다.",
      label: "오늘의 퍼즐로",
      href: "index.html"
    }
  };

  function renderHouse(box, slotKey) {
    var data = HOUSE[slotKey] || HOUSE.home;
    box.innerHTML = '<div class="ad-house">' +
      '<p class="ad-house-eyebrow">' + data.eyebrow + "</p>" +
      '<p class="ad-house-title">' + data.title + "</p>" +
      '<p class="ad-house-text">' + data.text + "</p>" +
      '<a class="btn btn-ghost btn-sm" href="' + data.href + '">' + data.label + "</a>" +
      "</div>";
    var block = box.closest(".ad-block");
    if (block) block.classList.add("is-house");
  }

  function init() {
    if (!CFG.enabled) return;
    var boxes = qsa(".ad-slot");

    function renderSlot(box) {
      if (box.getAttribute("data-ad-state") === "filled") return;
      var slotKey = box.getAttribute("data-slot") || "home";
      if (fillAdsense(box, slotKey)) return;
      box.setAttribute("data-ad-state", "unconfigured");
      renderHouse(box, slotKey);
    }

    if (!("IntersectionObserver" in window)) {
      boxes.forEach(renderSlot);
      qsa("[data-coupang-widget]").forEach(renderCoupang);
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        if (el.hasAttribute("data-coupang-widget")) renderCoupang(el);
        else renderSlot(el);
        io.unobserve(el);
      });
    }, { rootMargin: CFG.options.lazyMargin || "500px" });

    boxes.forEach(function (b) { io.observe(b); });
    qsa("[data-coupang-widget]").forEach(function (b) { io.observe(b); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
