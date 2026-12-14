/* ==========================================================================
   하루이음 — assets/js/return-banner.js
   기출이음 CBT 결과 화면에서 넘어온 경우에만 복귀 배너를 띄웁니다.
   --------------------------------------------------------------------------
   * 조건: 주소에 ?from=cbt 가 있을 때. 확인한 뒤에는 이 탭 세션에 표시를 남겨
     사이트 안에서 다른 페이지로 옮겨 다녀도 배너가 유지됩니다.
   * 일반 접속(허브·검색·직접 입력)에서는 DOM에 아무것도 만들지 않습니다.
     배너 요소 자체가 생성되지 않으므로 화면·검색 노출에 영향이 없습니다.
   * 닫기(×)를 누르면 이 탭 세션 동안 다시 뜨지 않습니다. 새 탭에서 다시
     들어오면 다시 표시됩니다.
   ========================================================================== */
(function () {
  "use strict";

  var FLAG_KEY = "hk.fromCbt";          // ?from=cbt 로 들어온 세션 표시
  var DISMISS_KEY = "hk.returnDismissed";
  var CBT_HOME = "https://prize7777777.github.io/Prize/";

  function read(key) {
    try { return window.sessionStorage.getItem(key); } catch (e) { return null; }
  }
  function write(key, value) {
    try { window.sessionStorage.setItem(key, value); } catch (e) { /* 저장 불가 환경은 무시 */ }
  }
  function remove(key) {
    try { window.sessionStorage.removeItem(key); } catch (e) { /* 무시 */ }
  }

  /* --- 1. 들어온 경로 확인 ------------------------------------------------ */
  var from = null;
  try {
    from = new URLSearchParams(window.location.search).get("from");
  } catch (e) { from = null; }

  var arrived = (from === "cbt");
  if (arrived) {
    write(FLAG_KEY, "1");
    remove(DISMISS_KEY);            // CBT에서 새로 들어오면 닫음 상태를 풉니다
  }

  // 일반 접속(허브·검색·직접 입력)이면 아무것도 만들지 않고 끝냅니다.
  // (sessionStorage를 쓸 수 없는 환경에서도 ?from=cbt 로 들어온 이 페이지에서는 표시)
  if (!arrived && read(FLAG_KEY) !== "1") return;
  if (!arrived && read(DISMISS_KEY) === "1") return;

  /* --- 2. 배너 만들기 ---------------------------------------------------- */
  function render() {
    if (document.querySelector(".return-banner")) return;

    var bar = document.createElement("div");
    bar.className = "return-banner";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "공부 이어가기 안내");

    var wrap = document.createElement("div");
    wrap.className = "wrap return-banner-row";

    var text = document.createElement("p");
    text.className = "return-banner-text";
    var emoji = document.createElement("span");
    emoji.className = "return-banner-emoji";
    emoji.setAttribute("aria-hidden", "true");
    emoji.textContent = "☕";
    var copy = document.createElement("span");
    copy.textContent = "머리를 충분히 식히셨나요? 언제든 다시 공부를 이어갈 수 있습니다.";
    text.appendChild(emoji);
    text.appendChild(copy);

    var actions = document.createElement("div");
    actions.className = "return-banner-actions";

    var go = document.createElement("a");
    go.className = "btn btn-sm return-banner-go";
    go.href = CBT_HOME;
    go.textContent = "📚 기출이음 CBT로 돌아가기 ↗";

    var close = document.createElement("button");
    close.type = "button";
    close.className = "return-banner-close";
    close.setAttribute("aria-label", "안내 닫기");
    close.textContent = "×";
    close.addEventListener("click", function () {
      write(DISMISS_KEY, "1");
      bar.parentNode && bar.parentNode.removeChild(bar);
    });

    actions.appendChild(go);
    actions.appendChild(close);
    wrap.appendChild(text);
    wrap.appendChild(actions);
    bar.appendChild(wrap);

    var header = document.querySelector(".site-header");
    if (header && header.parentNode) header.parentNode.insertBefore(bar, header);
    else document.body.insertBefore(bar, document.body.firstChild);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", render);
  } else {
    render();
  }
})();
